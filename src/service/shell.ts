import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-shell-env'
import type { SubprocessHandle, SubprocessSpawnSpec, SubprocessTerminalHandle, SubprocessTerminalSpawnSpec } from '@deepseek-ai/dsh-subprocess'
import type {} from '@deepseek-ai/dsh-tools'
import type { GitProvider } from '@/channel/git'
import { AsyncLocalStorage } from 'node:async_hooks'
import { access, mkdir, rename, rm, writeFile } from 'node:fs/promises'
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
const pctBin = join(directory, 'pct-bin')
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
const ROLE_ENV_REJECT = 'Supermesh role environment unavailable; refusing to fall back to host credentials. Use a role shell.'
const IDENTITY_REJECT = '禁止覆盖 GIT_AUTHOR_NAME / GIT_AUTHOR_EMAIL / GIT_COMMITTER_*、Git 身份配置或 Supermesh 角色环境变量；提交和发布身份由角色环境中的机器人配置决定，贡献者请使用 Co-authored-by。'
const SHELL_TOOL_NAMES = new Set(['pwsh', 'bash', 'run_code'])
const PROTECTED_ENV_NAMES = [
  'GIT_(?:AUTHOR|COMMITTER)_(?:NAME|EMAIL)',
  'DSH_SUPERMESH_ROLE',
  'GIT_CONFIG(?:_GLOBAL|_COUNT|_PARAMETERS|_NOSYSTEM)?',
  'GIT_CONFIG_(?:KEY|VALUE)_\\d+',
  'GH_CONFIG_DIR',
  'GH_HOST',
  'GLAB_CONFIG_DIR',
  'GITLAB_HOST',
  'GLAB_USE_KEYRING',
  'GIT_ASKPASS',
  'GIT_TERMINAL_PROMPT',
].join('|')
const PROTECTED_ASSIGNMENT = new RegExp(`(?:^|[\\s;&|(.\\x22\\x27\\x60]|\\$env:)(?:(?:export|set|declare(?:\\s+-\\w+)*|typeset(?:\\s+-\\w+)*|readonly)\\s+)?(?:${PROTECTED_ENV_NAMES})\\s*=`, 'i')
const PROTECTED_PROPERTY = new RegExp(`(?:${PROTECTED_ENV_NAMES})\\s*:`, 'i')
const PROTECTED_CLEAR = new RegExp(`(?:^|[\\s;&|(.\\x22\\x27\\x60])(?:unset|env\\s+(?:-u|--unset))[^\\n;&|]{0,120}(?:${PROTECTED_ENV_NAMES})\\b|(?:Remove-Item|Set-Item|Clear-Item|SetEnvironmentVariable)[^\\n;&|]{0,120}(?:${PROTECTED_ENV_NAMES})\\b`, 'i')
const GIT_CONFIGURATION_OVERRIDE = /(?<![\w-])git(?![\w-])[^\n;&|]*?\s(?:-c|--config-env)(?:\s+|=)['"]?(?:user\.(?:name|email)|author\.|committer\.|credential\.|http\.[^\s'"]*extraheader|include(?:if)?\.)/i
const GIT_IDENTITY_CONFIG_WRITE = /(?<![\w-])git(?![\w-])[^\n;&|]+?config(?![\w-])[^\n;&|]+?(?:user\.(?:name|email)|author\.(?:name|email)|committer\.(?:name|email))\s+\S+/i
const GIT_IDENTITY_ASSIGNMENT = /\b(?:GIT_(?:AUTHOR|COMMITTER)_(?:NAME|EMAIL)|user\.(?:name|email)|author\.(?:name|email)|committer\.(?:name|email))\s*[:=]/i
const GIT_PUSH = /(?<![\w-])git(?:\s+(?:-c\s+\S+|--[\w-]+(?:=\S+)?))*\s+push\b/i
const GIT_SPAWN_PUSH = /\b(?:execFile|execFileSync|exec|execSync|spawn|spawnSync|execa)\s*\(\s*['"`]git['"`][^\n]*?['"`]push['"`]/i
const CLI_CALL = /(?<![\w-])(?:gh|glab)(?![\w-])/i
const CLI_PUBLISH_OPERATION = /(?:^|[\s'"`(,[\]])(?:pr\s+(?:create|merge|edit|close|comment|review)|mr\s+(?:create|merge|edit|close|note|approve)|api(?=[\s'"`),\]&|;]|$)|repo\s+(?:create|delete|edit|fork)|release\s+create|issue\s+create|auth\s+(?:login|logout|refresh|switch|setup-git))/i
const DIRECT_CLI_SPAWN = /\b(?:execFile|execFileSync|spawn|spawnSync)\s*\(\s*['"`](?:git|gh|glab|gh-default)(?:\.exe|\.cmd)?['"`]/i
const PATH_ASSIGNMENT = /(?:^|[\s;&|(]|\$env:)(?:(?:export|set|declare(?:\s+-\w+)*)\s+)?PATH\s*=/i
interface ActiveRole { role: NonNullable<ReturnType<typeof session.roleOf>>, tool: string, dialect?: 'pwsh' | 'bash' }
const CLI_SPAWN_PUBLISH = /\b(?:execFile|execFileSync|exec|execSync|spawn|spawnSync|execa)\s*\(\s*['"`](?:gh|glab)['"`][^\n]*?['"`](?:api|create|merge|auth|repo)['"`]/i
let restore: (() => void) | undefined
let writing: Promise<unknown> = Promise.resolve()
let basePath = ''
let roleProviderEnvironment: Record<string, string> = {}
let providerReady: Record<string, boolean> = {}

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
    const active = new AsyncLocalStorage<ActiveRole>()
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
        if (!SHELL_TOOL_NAMES.has(name) || !agent || !session.roleOf(agent))
          return
        if (host)
          return 'Supermesh 机器人身份只在本机 Shell 可用。'
        const command = name === 'run_code'
          ? (args && typeof args === 'object' && 'code' in args && typeof args.code === 'string' ? args.code : undefined)
          : (args && typeof args === 'object' && 'command' in args && typeof args.command === 'string' ? args.command : undefined)
        if (command === undefined)
          return '缺少 Shell 命令。'
        if (name === 'run_code' && DIRECT_CLI_SPAWN.test(command))
          return 'run_code 里请用 execSync 等 Shell 命令或 tools.bash / tools.pwsh 执行 Git 和平台 CLI；直接 execFile / spawn 不会经过角色包装器。'
        if (writesAuthentication(command))
          return '禁止持久化 Git 凭据或更改 CLI 登录。认证失败时请上报，不要修改仓库或全局配置。'
        if (manipulatesIdentity(command))
          return IDENTITY_REJECT
        if (publishesOrAccounts(command) && PATH_ASSIGNMENT.test(command))
          return '禁止在角色 Shell 中改写 PATH 后执行 Git 或平台 CLI 发布、账号命令；请保留角色 PATH。'
        const unavailable = unavailablePublishIdentity(command)
        if (unavailable)
          return unavailable
      }))
      disposers.push(ctx.on('tools/execute', ({ name, agent }, next) => {
        if (!SHELL_TOOL_NAMES.has(name) || !agent)
          return next()
        const role = session.roleOf(agent)
        if (!role)
          return next()
        const dialect = name === 'pwsh' ? 'pwsh' : name === 'bash' ? 'bash' : undefined
        return active.run({ role, tool: name, ...(dialect ? { dialect } : {}) }, next)
      }))
      disposers.push(ctx.on('internal/get', (_ctx, key, _error, next) => {
        const current = key === 'shell' ? active.getStore() : undefined
        if (!current?.dialect)
          return next()
        const executor: Context['shell'] = next()
        return roleShell(executor, current.dialect, current.role)
      }))
      const restoreSubprocess = patchSubprocess(active)
      if (restoreSubprocess)
        disposers.push(restoreSubprocess)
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
    Object.assign(env, roleProviderEnvironment)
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

function roleEnvironment(role: NonNullable<ReturnType<typeof session.roleOf>>, currentPath = basePath, includePctBin = false): Record<string, string> {
  return {
    [ROLE_MARKER]: role,
    PATH: rolePath(currentPath, includePctBin),
    GIT_CONFIG_GLOBAL: gitconfig,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_ASKPASS: '',
    GIT_TERMINAL_PROMPT: '0',
    ...roleProviderEnvironment,
  }
}

function rolePath(currentPath: string, includePctBin = false): string {
  const prefixes = includePctBin ? [pctBin, bin] : [bin]
  const generated = new Set(prefixes.map(path => resolve(path).toLowerCase()))
  return [...prefixes, ...currentPath.split(delimiter).filter(path => path && !generated.has(resolve(path).toLowerCase()))].join(delimiter)
}

function patchSubprocess(active: AsyncLocalStorage<ActiveRole>): (() => void) | undefined {
  const ctx = getServerContext<Context>(server)
  const service = ctx.get('subprocess')
  if (!service)
    return undefined
  const original = (service as unknown as Record<symbol, unknown>)[Symbol.for('cordis.original')]
  const raw = (original && typeof original === 'object' ? original : service) as unknown as {
    spawn?: (spec: SubprocessSpawnSpec) => SubprocessHandle
    spawnTerminal?: (spec: SubprocessTerminalSpawnSpec) => Promise<SubprocessTerminalHandle>
  }
  const restores: (() => void)[] = []
  const spawnOriginal = raw.spawn
  if (typeof spawnOriginal === 'function') {
    const hadOwn = Object.hasOwn(raw, 'spawn')
    raw.spawn = (spec: SubprocessSpawnSpec): SubprocessHandle => {
      const current = active.getStore()
      return spawnOriginal.call(raw, current ? applyRoleSpawnEnvironment(spec, current) : spec)
    }
    restores.push(() => {
      if (hadOwn)
        raw.spawn = spawnOriginal
      else
        Reflect.deleteProperty(raw, 'spawn')
    })
  }
  const terminalOriginal = raw.spawnTerminal
  if (typeof terminalOriginal === 'function') {
    const hadOwn = Object.hasOwn(raw, 'spawnTerminal')
    raw.spawnTerminal = (spec: SubprocessTerminalSpawnSpec): Promise<SubprocessTerminalHandle> => {
      const current = active.getStore()
      return terminalOriginal.call(raw, current ? applyRoleTerminalEnvironment(spec, current) : spec)
    }
    restores.push(() => {
      if (hadOwn)
        raw.spawnTerminal = terminalOriginal
      else
        Reflect.deleteProperty(raw, 'spawnTerminal')
    })
  }
  return () => {
    for (const restoreMethod of restores.reverse())
      restoreMethod()
  }
}

function applyRoleSpawnEnvironment(spec: SubprocessSpawnSpec, current: ActiveRole): SubprocessSpawnSpec {
  const env = spec.env ?? {}
  const currentPath = readEnvironment(env, 'PATH') ?? basePath
  const overrides: NodeJS.ProcessEnv = { ...roleEnvironment(current.role, currentPath, current.tool === 'run_code') }
  for (const key of tokens)
    overrides[key] = undefined
  for (const key of cleared)
    overrides[key] = undefined
  return { ...spec, env: mergeEnvironment(env, overrides) }
}

function applyRoleTerminalEnvironment(spec: SubprocessTerminalSpawnSpec, current: ActiveRole): SubprocessTerminalSpawnSpec {
  const env = spec.env ?? {}
  const currentPath = readEnvironment(env, 'PATH') ?? basePath
  return {
    ...spec,
    env: mergeEnvironment(env, roleEnvironment(current.role, currentPath, current.tool === 'run_code')) as Record<string, string>,
  }
}

function readEnvironment(env: NodeJS.ProcessEnv, name: string): string | undefined {
  if (Object.hasOwn(env, name))
    return env[name]
  if (process.platform !== 'win32')
    return undefined
  const key = Object.keys(env).find(item => item.toLowerCase() === name.toLowerCase())
  return key ? env[key] : undefined
}

function mergeEnvironment(base: NodeJS.ProcessEnv, overrides: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const result: NodeJS.ProcessEnv = { ...base }
  for (const [key, value] of Object.entries(overrides)) {
    if (process.platform === 'win32') {
      for (const existing of Object.keys(result)) {
        if (existing !== key && existing.toLowerCase() === key.toLowerCase())
          delete result[existing]
      }
    }
    result[key] = value
  }
  return result
}

function roleShell(executor: Context['shell'], dialect: 'pwsh' | 'bash', role: NonNullable<ReturnType<typeof session.roleOf>>): Context['shell'] {
  const resolveRequest: Context['shell']['resolve'] = (request) => {
    const env: Record<string, string> = { ...request.env }
    for (const key of tokens)
      delete env[key]
    return executor.resolve({
      ...request,
      command: initialization(dialect) + request.command,
      env: {
        ...env,
        ...roleEnvironment(role, env.PATH ?? basePath),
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

function manipulatesIdentity(command: string): boolean {
  return PROTECTED_ASSIGNMENT.test(command)
    || PROTECTED_PROPERTY.test(command)
    || PROTECTED_CLEAR.test(command)
    || GIT_CONFIGURATION_OVERRIDE.test(command)
    || GIT_IDENTITY_CONFIG_WRITE.test(command)
    || GIT_IDENTITY_ASSIGNMENT.test(command)
    || /(?:^|[\s;&|(])env\s+(?:-\S+\s+)*(?:-i|--ignore-environment)\b/i.test(command)
}

function publishesOrAccounts(command: string): boolean {
  return GIT_PUSH.test(command)
    || GIT_SPAWN_PUSH.test(command)
    || (CLI_CALL.test(command) && CLI_PUBLISH_OPERATION.test(command))
    || CLI_SPAWN_PUBLISH.test(command)
}

function unavailablePublishIdentity(command: string): string | undefined {
  if (!publishesOrAccounts(command))
    return undefined
  const usesGh = /(?<![\w-])gh(?![\w-])/.test(command)
  const usesGlab = /(?<![\w-])glab(?![\w-])/.test(command)
  if (usesGh && !providerReady.github)
    return 'GitHub 机器人凭据不可用，禁止在角色会话中发布或调用账号接口；请先连接 GitHub 渠道，不会回退到宿主凭据。'
  if (usesGlab && !providerReady.gitlab)
    return 'GitLab 机器人凭据不可用，禁止在角色会话中发布或调用账号接口；请先连接 GitLab 渠道，不会回退到宿主凭据。'
  if (!usesGh && !usesGlab && !providerReady.github && !providerReady.gitlab)
    return 'GitHub / GitLab 机器人凭据不可用，禁止在角色会话中推送或发布；请先连接渠道，不会回退到宿主凭据。'
  return undefined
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
  await own(join(bin, shim), ['#!/bin/sh', ...wrapperRoleGuardSh(), ...shGuard, ...escaping.map(key => `unset ${key}`), `export PATH=${quote(shellPath)}`, native ? `exec ${quote(native.replaceAll('\\', '/'))} "$@"` : `echo ${cli} is not installed >&2; exit 127`, ''].join('\n'), 0o700)
  await own(join(bin, `${shim}.cmd`), ['@echo off', 'setlocal', ...wrapperRoleGuardCmd(), ...cmdGuard, ...escaping.map(key => `set "${key}="`), `set "PATH=${basePath.replaceAll('%', '%%')}"`, native ? `"${native.replaceAll('%', '%%')}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`, 'exit /b %errorlevel%', ':missing', `echo ${ROLE_ENV_REJECT} 1>&2`, 'exit /b 1', ''].join('\r\n'), 0o700)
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
  await Promise.all([bin, pctBin, ...providers.map(provider => join(directory, provider.cliName))].map(path => mkdir(path, { recursive: true, mode: 0o700 })))
  const shellPath = shellPathOf(basePath)
  const cmd = (value: string) => value.replaceAll('%', '%%')
  const nativeGit = await nativeCli('git')
  if (process.platform === 'win32') {
    await rm(join(pctBin, 'git'), { force: true })
    await own(join(pctBin, 'git.cmd'), [
      '@echo off',
      'setlocal',
      ...[...tokens, ...cleared].map(key => `set "${key}="`),
      `set "${ROLE_MARKER}=worker"`,
      `set "GIT_CONFIG_GLOBAL=${cmd(gitconfig)}"`,
      'set "GIT_CONFIG_NOSYSTEM=1"',
      'set "GIT_ASKPASS="',
      'set "GIT_TERMINAL_PROMPT=0"',
      nativeGit ? `"${cmd(nativeGit)}" %*` : 'echo git is not installed 1>&2 & exit /b 127',
      'exit /b %errorlevel%',
      '',
    ].join('\r\n'), 0o700)
  }
  else {
    await rm(join(pctBin, 'git.cmd'), { force: true })
    await own(join(pctBin, 'git'), [
      '#!/bin/sh',
      ...[...tokens, ...cleared].map(key => `unset ${key}`),
      `export ${ROLE_MARKER}=worker`,
      `export GIT_CONFIG_GLOBAL=${quote(gitconfig)}`,
      'export GIT_CONFIG_NOSYSTEM=1',
      'export GIT_ASKPASS=',
      'export GIT_TERMINAL_PROMPT=0',
      nativeGit ? `exec ${quote(nativeGit)} "$@"` : 'echo git is not installed >&2; exit 127',
      '',
    ].join('\n'), 0o700)
  }
  providerReady = Object.fromEntries(entries.map(entry => [entry.provider.id, Boolean(entry.connection.enabled && entry.connection.token)]))
  roleProviderEnvironment = {}
  for (const { provider, host } of entries) {
    roleProviderEnvironment[provider.cliEnv.configEnv] = join(directory, provider.cliName)
    if (provider.cliEnv.hostEnv)
      roleProviderEnvironment[provider.cliEnv.hostEnv] = host
    for (const [key, value] of Object.entries(provider.cliEnv.keyringEnv ?? {}))
      roleProviderEnvironment[key] = value
  }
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
      await own(join(bin, cli), ['#!/bin/sh', ...wrapperRoleGuardSh(), ...botEnv, executable ? `exec ${quote(executable.replaceAll('\\', '/'))} "$@"` : `echo '${cli} is not installed' >&2; exit 127`, ''].join('\n'), 0o700)
      const botCmd = [
        ...tokens.map(key => `set "${key}="`),
        `set "PATH=${cmd(basePath)}"`,
        `set "${provider.cliEnv.configEnv}=${cmd(join(directory, cli))}"`,
        ...(provider.cliEnv.hostEnv ? [`set "${provider.cliEnv.hostEnv}=${host}"`] : []),
        ...keyringEntries.map(([key, value]) => `set "${key}=${value}"`),
      ]
      await own(join(bin, `${cli}.cmd`), ['@echo off', 'setlocal', ...wrapperRoleGuardCmd(), ...botCmd, executable ? `"${cmd(executable)}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`, 'exit /b %errorlevel%', ':missing', `echo ${ROLE_ENV_REJECT} 1>&2`, 'exit /b 1', ''].join('\r\n'), 0o700)
    }
    if (hasGitCapability(provider.capabilities, 'auto_merge_default_cli'))
      await writeAutoMergeDefaultShim(cli, shellPath)
  }
  const gitQuote = (value: string) => JSON.stringify(value)
  const cliPath = (cli: string) => quote(join(bin, cli).replaceAll('\\', '/'))
  const defaultIdentity = entries.find(entry => entry.provider.id === 'github' && entry.view.commitName && entry.view.commitEmail)
    ?? entries.find(entry => entry.view.commitName && entry.view.commitEmail)
  const lines = [
    '[user]',
    ...(defaultIdentity?.view.commitName && defaultIdentity.view.commitEmail
      ? [`\tname = ${gitQuote(defaultIdentity.view.commitName)}`, `\temail = ${gitQuote(defaultIdentity.view.commitEmail)}`]
      : []),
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

function wrapperRoleGuardSh(): string[] {
  const candidates = [...new Set([pctBin.replaceAll('\\', '/'), shellPathOf(pctBin)])]
  const patterns = candidates.map(value => `*"${value.replaceAll('"', '\\"')}"*`).join('|')
  return [
    'supermesh_role_path=',
    `case "$PATH" in ${patterns}) supermesh_role_path=1 ;; esac`,
    `if [ -z "$${ROLE_MARKER}" ] && [ -z "$supermesh_role_path" ]; then echo ${quote(ROLE_ENV_REJECT)} >&2; exit 1; fi`,
  ]
}

function wrapperRoleGuardCmd(): string[] {
  const value = pctBin.replaceAll('%', '%%')
  return [
    'set "SM_ROLE_PATH="',
    `if /I not "%PATH:${value}=%"=="%PATH%" set "SM_ROLE_PATH=1"`,
    `if not defined ${ROLE_MARKER} if not defined SM_ROLE_PATH goto missing`,
  ]
}
