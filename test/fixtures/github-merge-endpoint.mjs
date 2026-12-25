import { execFile } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer as createHttpServer } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { connect } from 'node:net'
import { join } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'

const execute = promisify(execFile)

const pullRequestFields = [
  'id',
  'number',
  'title',
  'state',
  'url',
  'mergedAt',
  'mergeable',
  'headRefName',
  'baseRefName',
  'headRepository',
  'baseRepository',
  'isCrossRepository',
  'headRepositoryOwner',
  'repository',
  'mergeQueueEntry',
  'autoMergeRequest',
  'mergeStateStatus',
  'reviewDecision',
]

async function opensslPath() {
  const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files'
  const candidates = [
    process.env.OPENSSL,
    process.platform === 'win32' ? join(programFiles, 'Git', 'usr', 'bin', 'openssl.exe') : undefined,
    process.platform === 'win32' ? join(programFiles, 'Git', 'mingw64', 'bin', 'openssl.exe') : undefined,
    'openssl',
  ].filter(Boolean)
  for (const candidate of candidates) {
    try {
      await execute(candidate, ['version'], { windowsHide: true })
      return candidate
    }
    catch {}
  }
  throw new Error('openssl is required to create the isolated GitHub merge certificate')
}

export async function writeHostGithubLogin(home, token, login, host = 'github.com') {
  const content = `${host}:\n    oauth_token: ${token}\n    user: ${login}\n    git_protocol: https\n`
  for (const folder of [join(home, '.config', 'gh'), join(home, 'AppData', 'Roaming', 'GitHub CLI')]) {
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'hosts.yml'), content, { mode: 0o600 })
  }
}

export async function startGithubMergeEndpoint(options) {
  const { directory, hostToken, hostLogin, botToken, botLogin, botMayMerge = false, owner = 'owner', repo = 'repo', prNumber = 1 } = options
  const certificateDir = join(directory, 'certificate')
  await mkdir(certificateDir, { recursive: true })
  const openssl = await opensslPath()
  const config = join(certificateDir, 'openssl.cnf')
  await writeFile(config, [
    '[req]',
    'distinguished_name = dn',
    'x509_extensions = v3',
    'prompt = no',
    '[dn]',
    'CN = github.com',
    '[v3]',
    'basicConstraints = critical,CA:TRUE',
    'keyUsage = critical,digitalSignature,keyEncipherment,keyCertSign',
    'extendedKeyUsage = serverAuth',
    'subjectAltName = DNS:github.com,DNS:api.github.com',
    '',
  ].join('\n'))
  await execute(openssl, [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-keyout',
    join(certificateDir, 'key.pem'),
    '-out',
    join(certificateDir, 'cert.pem'),
    '-days',
    '1',
    '-config',
    config,
  ], { windowsHide: true })
  const tokenOwners = new Map([
    [hostToken, { login: hostLogin, canMerge: true }],
    [botToken, { login: botLogin, canMerge: botMayMerge }],
  ])
  const attempts = []
  const httpsServer = createHttpsServer({
    key: await readFile(join(certificateDir, 'key.pem')),
    cert: await readFile(join(certificateDir, 'cert.pem')),
  }, (req, res) => {
    let body = ''
    req.on('data', chunk => body += chunk)
    req.on('end', () => {
      const payload = JSON.parse(body)
      const query = String(payload.query ?? '')
      const authorization = String(req.headers.authorization ?? '')
      const token = authorization.replace(/^(?:token|bearer)\s+/i, '')
      res.writeHead(200, { 'content-type': 'application/json' })
      if (query.includes('WorkflowRun: __type')) {
        res.end(JSON.stringify({ data: { WorkflowRun: { fields: [{ name: 'databaseId' }, { name: 'status' }, { name: 'conclusion' }] } } }))
        return
      }
      if (query.includes('PullRequest: __type')) {
        res.end(JSON.stringify({
          data: {
            PullRequest: { fields: pullRequestFields.map(name => ({ name })) },
            StatusCheckRollupContextConnection: { fields: [] },
          },
        }))
        return
      }
      if (query.includes('PullRequestByNumber')) {
        res.end(JSON.stringify({
          data: {
            repository: {
              pullRequest: {
                id: 'PR_kwDOtest',
                number: prNumber,
                state: 'OPEN',
                title: 'Isolated merge verification',
                commits: { nodes: [{ commit: { oid: 'deadbeef' } }] },
                mergeStateStatus: 'CLEAN',
                headRefName: 'dsh/route-ui-merge-via-host-gh',
                baseRefName: 'main',
                headRefOid: 'deadbeef',
                isCrossRepository: false,
              },
            },
          },
        }))
        return
      }
      if (query.includes('PullRequestMerge')) {
        const ownerIdentity = tokenOwners.get(token)
        const attempt = {
          token,
          login: ownerIdentity?.login ?? null,
          allowed: Boolean(ownerIdentity?.canMerge),
          input: payload.variables?.input ?? null,
        }
        attempts.push(attempt)
        if (attempt.allowed) {
          res.end(JSON.stringify({ data: { mergePullRequest: { clientMutationId: null } } }))
          return
        }
        const login = ownerIdentity?.login ?? 'unknown'
        res.end(JSON.stringify({
          errors: [{
            type: 'FORBIDDEN',
            message: `${login} does not have the correct permissions to execute \`MergePullRequest\``,
          }],
        }))
        return
      }
      res.end(JSON.stringify({ data: {} }))
    })
  })
  await new Promise(resolve => httpsServer.listen(0, '127.0.0.1', resolve))
  const upstreamPort = httpsServer.address().port
  const proxy = createHttpServer((_req, res) => {
    res.writeHead(405)
    res.end()
  })
  proxy.on('connect', (_req, clientSocket, head) => {
    const upstream = connect(upstreamPort, '127.0.0.1', () => {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if (head.length)
        upstream.write(head)
      upstream.pipe(clientSocket)
      clientSocket.pipe(upstream)
    })
    upstream.on('error', () => clientSocket.destroy())
    clientSocket.on('error', () => upstream.destroy())
  })
  await new Promise(resolve => proxy.listen(0, '127.0.0.1', resolve))
  return {
    url: `https://github.com/${owner}/${repo}/pull/${prNumber}`,
    proxyUrl: `http://127.0.0.1:${proxy.address().port}`,
    caFile: join(certificateDir, 'cert.pem'),
    attempts,
    async close() {
      await new Promise(resolve => proxy.close(resolve))
      await new Promise(resolve => httpsServer.close(resolve))
    },
  }
}
