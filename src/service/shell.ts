import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-shell-env'
import type {} from '@deepseek-ai/dsh-tools'
import type { GitProvider } from '@/channel/git'
import { AsyncLocalStorage } from 'node:async_hooks'
import { access, mkdir, rename, writeFile } from 'node:fs/promises'
import { delimiter, join, resolve } from 'node:path'
import process from 'node:process'
import { getServerContext } from 'dsh-h3/utils'
import { escapeRegex } from '@/channel/_shared/primitives'
import { hasGitCapability, listGitProviders } from '@/channel/git'
import { DSH_PLUGIN_HOME } from '@/config/paths'
import { db } from '@/database'
import { server } from '@/server'
import { git } from '@/service/git'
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
const ROLE_MARKER = 'DSH_SUPERMESH_ROLE'
const AUTO_MERGE_REJECT = 'gh-default only allows auto-merge: pr merge --auto --merge --match-head-commit SHA --repo OWNER/REPO, or pr merge --disable-auto. Publish with the bot gh.'
let restore: (() => void) | undefined
let writing: Promise<unknown> = Promise.resolve()
let basePath = ''

function cliNamesPattern(): string {
  const names = listGitProviders().map(provider => escapeRegex(provider.cliName))
  return names.length ? names.join('|') : 'gh|glab'
}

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
          const spawnPattern = new RegExp(`\\b(?:execFile|spawn)(?:Sync)?\\s*\\(\\s*['"\`](?:git|${cliNamesPattern()})(?:\\.exe)?['"\`]`, 'i')
          if (args && typeof args === 'object' && 'code' in args && typeof args.code === 'string' && spawnPattern.test(args.code))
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
  botCommandEnvironment(): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = { ...process.env }
    for (const key of tokens)
      delete env[key]
    const currentPath = basePath || (process.env.PATH ?? '').split(delimiter).filter(path => resolve(path).toLowerCase() !== resolve(bin).toLowerCase()).join(delimiter)
    env.PATH = currentPath ? [bin, currentPath].join(delimiter) : bin
    env[ROLE_MARKER] = 'worker'
    env.GIT_CONFIG_GLOBAL = gitconfig
    env.GIT_CONFIG_NOSYSTEM = '1'
    env.GIT_ASKPASS = ''
    env.GIT_TERMINAL_PROMPT = '0'
    for (const provider of listGitProviders()) {
      env[provider.cliEnv.configEnv] = join(directory, provider.cliName)
      for (const [key, value] of Object.entries(provider.cliEnv.keyringEnv ?? {}))
        env[key] = value
    }
    return env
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
    const providerEnv: Record<string, string> = {}
    for (const provider of listGitProviders()) {
      providerEnv[provider.cliEnv.configEnv] = join(directory, provider.cliName)
      for (const [key, value] of Object.entries(provider.cliEnv.keyringEnv ?? {}))
        providerEnv[key] = value
    }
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
        ...providerEnv,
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
  const cliAuthPattern = new RegExp(`\\b(?:${cliNamesPattern()})(?:\\.exe|\\.cmd)?\\s+auth\\s+(?:setup-git|login|logout|switch|refresh)\\b`, 'i')
  return command.replaceAll(/["'`]/g, '').split(/[;&|\n]/).some((part) => {
    if (cliAuthPattern.test(part))
      return true
    const words = part.toLowerCase().trim().split(/\s+/)
    const gitIndex = words.findIndex(word => /(?:^|[\\/])git(?:\.exe)?$/.test(word))
    const config = words.indexOf('config', gitIndex + 1)
    if (gitIndex < 0 || config < 0)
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

async function writeAutoMergeDefaultShim(cli: string, shellPath: string): Promise<void> {
  const native = await nativeCli(cli)
  const escaping = ['GH_CONFIG_DIR', 'GH_HOST', ...tokens]
  // Only allow auto-merge commands on the host default login so Worker never publishes under a human account.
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
  const shim = `${cli}-default`
  await own(join(bin, shim), ['#!/bin/sh', `if [ -z "$${ROLE_MARKER}" ]; then exec ${native ? quote(native.replaceAll('\\', '/')) : 'exit 127'} "$@"; fi`, ...shGuard, ...escaping.map(key => `unset ${key}`), `export PATH=${quote(shellPath)}`, native ? `exec ${quote(native.replaceAll('\\', '/'))} "$@"` : `echo ${cli} is not installed >&2; exit 127`, ''].join('\n'), 0o700)
  await own(join(bin, `${shim}.cmd`), ['@echo off', 'setlocal', `if not defined ${ROLE_MARKER} goto plain`, ...cmdGuard, ...escaping.map(key => `set "${key}="`), `set "PATH=${basePath.replaceAll('%', '%%')}"`, native ? `"${native.replaceAll('%', '%%')}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`, 'exit /b %errorlevel%', ':plain', native ? `"${native.replaceAll('%', '%%')}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`, 'exit /b %errorlevel%', ''].join('\r\n'), 0o700)
}

async function refresh(): Promise<void> {
  const providers = listGitProviders()
  const [channelRows, accountRows, repositories] = await Promise.all([
    db.channel.listAll(),
    db.channelAccount.listAll(),
    db.repository.listAll(),
  ])
  const entries = await Promise.all(providers.map(async (provider) => {
    const [connection, view] = await Promise.all([
      git.connection(provider.id),
      git.buildChannelView(provider.id, channelRows, accountRows),
    ])
    const site = provider.normalizeSite(connection.host ?? provider.defaultHost)
    return { provider, connection, view, site, host: new URL(site).host }
  }))
  await Promise.all([bin, ...providers.map(provider => join(directory, provider.cliName))].map(path => mkdir(path, { recursive: true, mode: 0o700 })))
  const shellPath = shellPathOf(basePath)
  const cmd = (value: string) => value.replaceAll('%', '%%')
  for (const { provider, connection, view, site, host } of entries) {
    const bot = view.accounts.find(account => account.role === 'bot')?.name ?? ''
    if (provider.hostsConfig) {
      const configFile = provider.cliConfigFile ?? 'config.yml'
      const activeToken = connection.enabled && connection.token ? connection.token : ''
      await own(join(directory, provider.cliName, configFile), provider.hostsConfig(site, activeToken, bot))
    }
    const cli = provider.cliName
    if (!connection.enabled || !connection.token) {
      await own(join(bin, cli), `#!/bin/sh\necho '${cli} bot is disabled' >&2\nexit 1\n`, 0o700)
      await own(join(bin, `${cli}.cmd`), `@echo off\r\necho ${cli} bot is disabled 1>&2\r\nexit /b 1\r\n`, 0o700)
    }
    else {
      const executable = await nativeCli(cli)
      const keyringEntries = Object.entries(provider.cliEnv.keyringEnv ?? {})
      const botEnv = [
        ...tokens.map(key => `unset ${key}`),
        `export PATH=${quote(shellPath)}`,
        `export ${provider.cliEnv.configEnv}=${quote(join(directory, cli).replaceAll('\\', '/'))}`,
        ...(provider.cliEnv.hostEnv ? [`export ${provider.cliEnv.hostEnv}=${quote(host)}`] : []),
        ...keyringEntries.map(([key, value]) => `export ${key}=${value}`),
      ]
      await own(join(bin, cli), ['#!/bin/sh', `if [ -z "$${ROLE_MARKER}" ]; then exec ${executable ? quote(executable.replaceAll('\\', '/')) : 'exit 127'} "$@"; fi`, ...botEnv, executable ? `exec ${quote(executable.replaceAll('\\', '/'))} "$@"` : `echo '${cli} is not installed' >&2; exit 127`, ''].join('\n'), 0o700)
      const botCmd = [
        ...tokens.map(key => `set "${key}="`),
        `set "PATH=${cmd(basePath)}"`,
        `set "${provider.cliEnv.configEnv}=${cmd(join(directory, cli))}"`,
        ...(provider.cliEnv.hostEnv ? [`set "${provider.cliEnv.hostEnv}=${host}"`] : []),
        ...keyringEntries.map(([key, value]) => `set "${key}=${value}"`),
      ]
      await own(join(bin, `${cli}.cmd`), ['@echo off', 'setlocal', `if not defined ${ROLE_MARKER} goto plain`, ...botCmd, executable ? `"${cmd(executable)}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`, 'exit /b %errorlevel%', ':plain', executable ? `"${cmd(executable)}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`, 'exit /b %errorlevel%', ''].join('\r\n'), 0o700)
    }
    if (hasGitCapability(provider.capabilities, 'auto_merge_default_cli'))
      await writeAutoMergeDefaultShim(cli, shellPath)
  }
  const gitQuote = (value: string) => JSON.stringify(value)
  const cliPath = (cli: string) => quote(join(bin, cli).replaceAll('\\', '/'))
  const lines = [
    '[user]',
    '\tuseConfigOnly = true',
    '[credential]',
    '\thelper =',
  ]
  for (const { provider, site } of entries) {
    if (provider.gitCredentialHelper) {
      lines.push(
        `[credential "${site}"]`,
        `\thelper = ${gitQuote(provider.gitCredentialHelper(site, cliPath(provider.cliName)))}`,
      )
    }
  }
  for (const { provider, site } of entries) {
    const rules = provider.gitInsteadOf?.(site) ?? []
    const grouped = new Map<string, string[]>()
    for (const [targetUrl, sourceUrl] of rules) {
      const list = grouped.get(targetUrl) ?? []
      list.push(sourceUrl)
      grouped.set(targetUrl, list)
    }
    for (const [targetUrl, sources] of grouped) {
      lines.push(`[url "${targetUrl}"]`, ...sources.map(sourceUrl => `\tinsteadOf = ${sourceUrl}`))
    }
  }
  lines.push(
    '[filter "lfs"]',
    '\tclean = git-lfs clean -- %f',
    '\tsmudge = git-lfs smudge -- %f',
    '\tprocess = git-lfs filter-process',
    '\trequired = true',
  )
  const viewsById = new Map(entries.map(entry => [entry.provider.id, entry.view]))
  const resolveProviderId = async (remoteUrl: string): Promise<GitProvider['id'] | null> => {
    const resolved = await git.resolveForRemote(remoteUrl)
    return resolved?.provider.id ?? null
  }
  for (const repo of repositories) {
    if (!repo.remoteUrl)
      continue
    const providerId = await resolveProviderId(repo.remoteUrl)
    const metadata = providerId ? viewsById.get(providerId) : undefined
    if (!metadata?.commitName || !metadata.commitEmail)
      continue
    const identity = join(directory, `${repo.id}.gitconfig`)
    await own(identity, `[user]\n\tname = ${gitQuote(metadata.commitName)}\n\temail = ${gitQuote(metadata.commitEmail)}\n`)
    const repositoryGitdir = join(repo.directory, '.git').replaceAll('\\', '/')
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
