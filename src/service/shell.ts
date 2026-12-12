import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-shell-env'
import type {} from '@deepseek-ai/dsh-tools'
import { AsyncLocalStorage } from 'node:async_hooks'
import { access, mkdir, rename, writeFile } from 'node:fs/promises'
import { delimiter, join, resolve } from 'node:path'
import process from 'node:process'
import { getServerContext } from 'dsh-h3/utils'
import { DSH_PLUGIN_HOME } from '@/config/paths'
import { db } from '@/database'
import { server } from '@/server'
import { channel } from '@/service/channel'
import { session } from '@/service/session'
import { defineService } from '@/utils/service'

const directory = join(DSH_PLUGIN_HOME, 'role-cli')
const bin = join(directory, 'bin')
const gitconfig = join(directory, 'gitconfig')
const tokens = [
  'GH_TOKEN',
  'GITHUB_TOKEN',
  'GH_ENTERPRISE_TOKEN',
  'GITHUB_ENTERPRISE_TOKEN',
  'GITLAB_TOKEN',
  'GLAB_TOKEN',
  'OAUTH_TOKEN',
  'CI_JOB_TOKEN',
]
const cleared = [
  ...tokens,
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_PREFIX',
  'GIT_COMMON_DIR',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_NAMESPACE',
  'GIT_CONFIG',
  'GIT_CONFIG_COUNT',
  'GIT_CONFIG_PARAMETERS',
  'SSH_ASKPASS',
  'GIT_AUTHOR_NAME',
  'GIT_AUTHOR_EMAIL',
  'GIT_COMMITTER_NAME',
  'GIT_COMMITTER_EMAIL',
]
/** 角色会话标记：由 `ctx.shellEnv` 按调用会话注入，shim 只在这个变量存在时才切到 bot 身份。 */
const ROLE_MARKER = 'DSH_SUPERMESH_ROLE'
/** `gh-default` 只接受自动合并的两条命令，其它子命令一律拒绝。 */
const AUTO_MERGE_REJECT = 'gh-default only allows auto-merge: pr merge --auto --merge --match-head-commit SHA --repo OWNER/REPO, or pr merge --disable-auto. Publish with the bot gh.'
let restore: (() => void) | undefined
let writing: Promise<unknown> = Promise.resolve()
let basePath = ''

export const shell = defineService({
  async start(): Promise<() => Promise<void>> {
    if (restore)
      throw new Error('shell_already_started')
    basePath = (process.env.PATH ?? '').split(delimiter).filter(path => resolve(path).toLowerCase() !== resolve(bin).toLowerCase()).join(delimiter)
    await refresh()
    const ctx = getServerContext<Context>(server)
    const active = new AsyncLocalStorage<'pwsh' | 'bash'>()
    const disposers = [ctx.shellEnv.register({
      name: 'supermesh-role',
      variables: { DSH_SUPERMESH_ROLE: { description: 'Supermesh 角色会话标记。' } },
      resolve: (execution) => {
        const agent = execution.agent
        const role = agent ? session.roleOf(agent) : null
        return role ? { DSH_SUPERMESH_ROLE: role } : {}
      },
    })]
    const dispose = () => {
      for (const remove of disposers.reverse())
        remove()
      active.disable()
    }
    try {
      disposers.push(ctx.tools.guard(({ agent, name, arguments: args, host }) => {
        if ((name !== 'pwsh' && name !== 'bash' && name !== 'run_code') || !agent || !session.roleOf(agent))
          return
        if (name === 'run_code') {
          if (args && typeof args === 'object' && 'code' in args && typeof args.code === 'string' && /\b(?:execFile|spawn)(?:Sync)?\s*\(\s*['"`](?:git|gh|glab)(?:\.exe)?['"`]/i.test(args.code))
            return '请通过本机 Shell 工具执行 Git 和平台 CLI，直接启动子进程没有机器人环境。'
          return
        }
        if (host)
          return 'Supermesh 机器人身份只在本机 Shell 可用。'
        if (!args || typeof args !== 'object' || !('command' in args) || typeof args.command !== 'string')
          return '缺少 Shell 命令。'
        if (writesAuthentication(args.command))
          return '禁止持久化 Git 凭据或更改 CLI 登录。认证失败时请上报，不要修改仓库或全局配置。'
      }))
      disposers.push(ctx.on('tools/execute', ({ name, agent }, next) => {
        if ((name === 'pwsh' || name === 'bash') && agent && session.roleOf(agent))
          return active.run(name, next)
        return next()
      }))
      // shellEnv 仅接受 DSH_*，普通变量在官方工具解析本次请求时交给执行器，保留原有沙箱与任务生命周期。
      disposers.push(ctx.on('internal/get', (_ctx, key, _error, next) => {
        const dialect = key === 'shell' && active.getStore()
        if (!dialect)
          return next()
        const executor: Context['shell'] = next()
        return roleShell(executor, dialect)
      }))
      restore = dispose
    }
    catch (error) {
      dispose()
      throw error
    }
    return async () => {
      const release = restore
      restore = undefined
      release?.()
      await writing
    }
  },
  commandEnvironment(): NodeJS.ProcessEnv {
    return { ...process.env }
  },
  refresh(): Promise<void> {
    if (!restore)
      return Promise.resolve()
    const next = writing.then(refresh)
    writing = next.catch(() => undefined)
    return next
  },
})

function roleShell(executor: Context['shell'], dialect: 'pwsh' | 'bash'): Context['shell'] {
  const resolveRequest: Context['shell']['resolve'] = (request) => {
    if (!request.dshEnv?.DSH_SUPERMESH_ROLE)
      return executor.resolve(request)
    return executor.resolve({
      ...request,
      command: initialization(dialect) + request.command,
      env: {
        ...request.env,
        PATH: [bin, basePath].join(delimiter),
        GIT_CONFIG_GLOBAL: gitconfig,
        GIT_CONFIG_NOSYSTEM: '1',
        GIT_ASKPASS: '',
        GIT_TERMINAL_PROMPT: '0',
        GH_CONFIG_DIR: join(directory, 'gh'),
        GLAB_CONFIG_DIR: join(directory, 'glab'),
        GLAB_USE_KEYRING: 'false',
      },
    })
  }
  return new Proxy(executor, {
    get(target, property) {
      if (property === 'resolve')
        return resolveRequest
      if (property === 'execute')
        return target.execute.bind(target)
      return Reflect.get(target, property)
    },
  })
}

function writesAuthentication(command: string): boolean {
  return command.replaceAll(/["'`]/g, '').split(/[;&|\n]/).some((part) => {
    if (/\b(?:gh|glab)(?:\.exe|\.cmd)?\s+auth\s+(?:setup-git|login|logout|switch|refresh)\b/i.test(part))
      return true
    const words = part.toLowerCase().trim().split(/\s+/)
    const git = words.findIndex(word => /(?:^|[\\/])git(?:\.exe)?$/.test(word))
    const config = words.indexOf('config', git + 1)
    if (git < 0 || config < 0)
      return false
    for (const word of words.slice(config + 1)) {
      if (/^(?:--get(?:-all|-regexp|-urlmatch)?|--list|get|list)$/.test(word))
        return false
      if (/^(?:credential\.|http\..*extraheader|include(?:if)?\.)/.test(word))
        return true
    }
    return false
  })
}

async function refresh(): Promise<void> {
  const [github, gitlab, views, projects] = await Promise.all([channel.connection('github'), channel.connection('gitlab'), channel.list(), db.project.listAll()])
  await Promise.all([bin, join(directory, 'gh'), join(directory, 'glab')].map(path => mkdir(path, { recursive: true, mode: 0o700 })))
  const gitlabSite = new URL(gitlab.host ?? 'https://gitlab.com')
  const gitlabHost = gitlabSite.host
  const bot = (kind: string) => views.find(view => view.id === kind)?.accounts.find(account => account.role === 'bot')?.name ?? ''
  await own(join(directory, 'gh', 'hosts.yml'), JSON.stringify(github.enabled && github.token ? { 'github.com': { oauth_token: github.token, user: bot('github'), git_protocol: 'https' } } : {}))
  // glab 的 git_protocol 只接受 ssh|https，纯 HTTP 站点靠下面的 gitconfig insteadOf 落到实际协议。
  await own(join(directory, 'glab', 'config.yml'), JSON.stringify({ git_protocol: 'https', hosts: gitlab.enabled && gitlab.token ? { [gitlabHost]: { token: gitlab.token, user: bot('gitlab'), api_protocol: gitlabSite.protocol.slice(0, -1), git_protocol: 'https' } } : {} }))
  const shellPath = shellPathOf(basePath)
  for (const cli of ['gh', 'glab'] as const) {
    const connection = cli === 'gh' ? github : gitlab
    if (!connection.enabled || !connection.token) {
      await own(join(bin, cli), `#!/bin/sh\necho '${cli} bot is disabled' >&2\nexit 1\n`, 0o700)
      await own(join(bin, `${cli}.cmd`), `@echo off\r\necho ${cli} bot is disabled 1>&2\r\nexit /b 1\r\n`, 0o700)
      continue
    }
    const executable = await nativeCli(cli)
    const configKey = cli === 'gh' ? 'GH_CONFIG_DIR' : 'GLAB_CONFIG_DIR'
    const hostKey = cli === 'gh' ? 'GH_HOST' : 'GITLAB_HOST'
    const host = cli === 'gh' ? 'github.com' : gitlabHost
    // glab 的 keyring 不理会 GLAB_CONFIG_DIR，会读到系统里的个人 token；
    // 强制文件存储，保证包装器只认本目录下这份 bot 凭据。
    const keyringKeys = cli === 'glab' ? ['GLAB_USE_KEYRING'] : []
    const botEnv = [
      ...tokens.map(key => `unset ${key}`),
      `export PATH=${quote(shellPath)}`,
      `export ${configKey}=${quote(join(directory, cli).replaceAll('\\', '/'))}`,
      `export ${hostKey}=${quote(host)}`,
      ...keyringKeys.map(key => `export ${key}=false`),
    ]
    await own(join(bin, cli), ['#!/bin/sh', `if [ -z "$${ROLE_MARKER}" ]; then exec ${executable ? quote(executable.replaceAll('\\', '/')) : 'exit 127'} "$@"; fi`, ...botEnv, executable ? `exec ${quote(executable.replaceAll('\\', '/'))} "$@"` : `echo '${cli} is not installed' >&2; exit 127`, ''].join('\n'), 0o700)
    const cmd = (value: string) => value.replaceAll('%', '%%')
    const botCmd = [
      ...tokens.map(key => `set "${key}="`),
      `set "PATH=${cmd(basePath)}"`,
      `set "${configKey}=${cmd(join(directory, cli))}"`,
      `set "${hostKey}=${host}"`,
      ...keyringKeys.map(key => `set "${key}=false"`),
    ]
    await own(join(bin, `${cli}.cmd`), ['@echo off', 'setlocal', `if not defined ${ROLE_MARKER} goto plain`, ...botCmd, executable ? `"${cmd(executable)}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`, 'exit /b %errorlevel%', ':plain', executable ? `"${cmd(executable)}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`, 'exit /b %errorlevel%', ''].join('\r\n'), 0o700)
  }
  const nativeGh = await nativeCli('gh')
  const escaping = ['GH_CONFIG_DIR', 'GH_HOST', ...tokens]
  // 自动合并是唯一允许走宿主默认登录的入口：其它子命令（pr create、repo fork、auth 等）
  // 在这里就拒绝，Worker 不会因为一次误用就把人类账号带进发布链。
  const shGuard = [
    'gh_allowed=',
    'if [ "$1" = pr ] && [ "$2" = merge ]; then',
    '  gh_auto=; gh_merge=; gh_match=; gh_disable=',
    '  for gh_arg in "$@"; do',
    '    case "$gh_arg" in',
    '      --auto) gh_auto=1 ;;',
    '      --merge) gh_merge=1 ;;',
    '      --match-head-commit) gh_match=1 ;;',
    '      --disable-auto) gh_disable=1 ;;',
    '    esac',
    '  done',
    '  if [ -n "$gh_disable" ] || { [ -n "$gh_auto" ] && [ -n "$gh_merge" ] && [ -n "$gh_match" ]; }; then gh_allowed=1; fi',
    'fi',
    `if [ -z "$gh_allowed" ]; then echo ${quote(AUTO_MERGE_REJECT)} >&2; exit 1; fi`,
  ]
  const cmdGuard = [
    'if /I not "%~1"=="pr" goto reject',
    'if /I not "%~2"=="merge" goto reject',
    'set "GH_AUTO="',
    'set "GH_MERGE="',
    'set "GH_MATCH="',
    'set "GH_DISABLE="',
    ':guard',
    'if "%~1"=="" goto guard_done',
    'if /I "%~1"=="--auto" set "GH_AUTO=1"',
    'if /I "%~1"=="--merge" set "GH_MERGE=1"',
    'if /I "%~1"=="--match-head-commit" set "GH_MATCH=1"',
    'if /I "%~1"=="--disable-auto" set "GH_DISABLE=1"',
    'shift',
    'goto guard',
    ':guard_done',
    'if defined GH_DISABLE goto allow',
    'if defined GH_AUTO if defined GH_MERGE if defined GH_MATCH goto allow',
    ':reject',
    `echo ${AUTO_MERGE_REJECT} 1>&2`,
    'exit /b 1',
    ':allow',
  ]
  await own(join(bin, 'gh-default'), ['#!/bin/sh', `if [ -z "$${ROLE_MARKER}" ]; then exec ${nativeGh ? quote(nativeGh.replaceAll('\\', '/')) : 'exit 127'} "$@"; fi`, ...shGuard, ...escaping.map(key => `unset ${key}`), `export PATH=${quote(shellPath)}`, nativeGh ? `exec ${quote(nativeGh.replaceAll('\\', '/'))} "$@"` : 'echo gh is not installed >&2; exit 127', ''].join('\n'), 0o700)
  await own(join(bin, 'gh-default.cmd'), ['@echo off', 'setlocal', `if not defined ${ROLE_MARKER} goto plain`, ...cmdGuard, ...escaping.map(key => `set "${key}="`), `set "PATH=${basePath.replaceAll('%', '%%')}"`, nativeGh ? `"${nativeGh.replaceAll('%', '%%')}" %*` : 'echo gh is not installed 1>&2 & exit /b 127', 'exit /b %errorlevel%', ':plain', nativeGh ? `"${nativeGh.replaceAll('%', '%%')}" %*` : 'echo gh is not installed 1>&2 & exit /b 127', 'exit /b %errorlevel%', ''].join('\r\n'), 0o700)
  const gitQuote = (value: string) => JSON.stringify(value)
  const cliPath = (cli: string) => quote(join(bin, cli).replaceAll('\\', '/'))
  const lines = [
    '[user]',
    '\tuseConfigOnly = true',
    '[credential]',
    '\thelper =',
    '[credential "https://github.com"]',
    `\thelper = ${gitQuote(`!${cliPath('gh')} auth git-credential`)}`,
    `[credential "${gitlabSite.origin}"]`,
    `\thelper = ${gitQuote(`!f() { if test "$1" = get; then token=$( ${cliPath('glab')} config get token --host ${quote(gitlabHost)} ) || exit; test -n "$token" || exit; printf 'username=oauth2\\npassword=%s\\n' "$token"; fi; }; f`)}`,
    '[url "https://github.com/"]',
    '\tinsteadOf = git@github.com:',
    '\tinsteadOf = ssh://git@github.com/',
    `[url "${gitlabSite.origin}/"]`,
    `\tinsteadOf = git@${gitlabHost}:`,
    `\tinsteadOf = ssh://git@${gitlabHost}/`,
    '[filter "lfs"]',
    '\tclean = git-lfs clean -- %f',
    '\tsmudge = git-lfs smudge -- %f',
    '\tprocess = git-lfs filter-process',
    '\trequired = true',
  ]
  for (const project of projects) {
    if (!project.remoteUrl)
      continue
    const metadata = views.find(view => view.id === (/github\.com[:/]/i.test(project.remoteUrl!) ? 'github' : 'gitlab'))
    if (!metadata?.commitName || !metadata.commitEmail)
      continue
    const identity = join(directory, `${project.id}.gitconfig`)
    await own(identity, `[user]\n\tname = ${gitQuote(metadata.commitName)}\n\temail = ${gitQuote(metadata.commitEmail)}\n`)
    const repositoryGitdir = join(project.directory, '.git').replaceAll('\\', '/')
    for (const pattern of [repositoryGitdir, `${repositoryGitdir}/`])
      lines.push(`[includeIf ${gitQuote(`gitdir/i:${pattern}`)}]`, `\tpath = ${gitQuote(identity)}`)
  }
  await own(gitconfig, `${lines.join('\n')}\n`)
}

function initialization(dialect: 'pwsh' | 'bash'): string {
  const check = String.raw`git config --show-scope --name-only --get-regexp '^(credential\..*|http\..*extraheader)$'`
  const conflict = 'Supermesh: cannot verify isolated credentials; check local/worktree Git configuration.'
  if (dialect === 'pwsh') {
    return [
      ...cleared.map(key => `$env:${key} = $null`),
      `$supermeshScopes = ${check}`,
      `if ($LASTEXITCODE -ne 0 -or $supermeshScopes -match '^(local|worktree)\\s') { throw '${conflict}' }`,
      '',
    ].join('\r\n')
  }
  return [
    `unset ${cleared.join(' ')}`,
    `supermesh_scopes=$(${check}) || exit 1`,
    `if [[ $supermesh_scopes =~ (^|[[:space:]])(local|worktree)[[:space:]] ]]; then echo '${conflict}' >&2; exit 1; fi`,
    '',
  ].join('\n')
}

function shellPathOf(value: string): string {
  if (process.platform !== 'win32')
    return value
  return value.split(delimiter).map(path => path.replaceAll('\\', '/').replace(/^([a-z]):/i, (_, drive: string) => `/${drive.toLowerCase()}`)).join(':')
}

async function nativeCli(cli: string): Promise<string | undefined> {
  for (const folder of basePath.split(delimiter)) {
    if (!folder)
      continue
    const executable = join(folder, process.platform === 'win32' ? `${cli}.exe` : cli)
    try {
      await access(executable)
      return executable
    }
    catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT')
        throw error
    }
  }
}

async function own(path: string, content: string, mode = 0o600): Promise<void> {
  const temporary = `${path}.${process.pid}.tmp`
  await writeFile(temporary, content, { mode })
  await rename(temporary, path)
}

function quote(value: string): string {
  return `'${value.replaceAll('\'', '\'\\\'\'')}'`
}
