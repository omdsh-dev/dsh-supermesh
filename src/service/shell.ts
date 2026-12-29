import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-shell-env'
import type { SubprocessHandle, SubprocessSpawnSpec, SubprocessTerminalHandle, SubprocessTerminalSpawnSpec } from '@deepseek-ai/dsh-subprocess'
import type {} from '@deepseek-ai/dsh-tools'
import type { GitProvider } from '@/channel/git'
import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash } from 'node:crypto'
import { access, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { delimiter, join, resolve } from 'node:path'
import process from 'node:process'
import { getServerContext } from 'dsh-h3/utils'
import { escapeRegex } from '@/channel/_shared/primitives'
import { channelProxyEnvironment } from '@/channel/_shared/proxy'
import { hasGitCapability, listGitProviders } from '@/channel/git'
import { DSH_PLUGIN_HOME } from '@/config/paths'
import { db } from '@/database'
import { server } from '@/server'
import { git } from '@/service/git'
import { session } from '@/service/session'
import { buildGitConfigCountEnv, checkUnsafeGitPush, publishesOrAccounts, writesAuthentication } from '@/utils/git-guard'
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
  'GIT_CONFIG_PARAMETERS',
  'SSH_ASKPASS',
  'GIT_AUTHOR_NAME',
  'GIT_AUTHOR_EMAIL',
  'GIT_COMMITTER_NAME',
  'GIT_COMMITTER_EMAIL',
]
const HOST_DEFAULT_UNSET = ['GH_CONFIG_DIR', 'GH_HOST', ...tokens]
const ROLE_MARKER = 'DSH_SUPERMESH_ROLE'
const AUTO_MERGE_REJECT = 'gh-default only allows auto-merge: pr merge --auto --merge --match-head-commit SHA --repo OWNER/REPO, or pr merge --disable-auto. Publish with the bot gh.'
const ROLE_ENV_REJECT = 'Supermesh role environment unavailable; refusing to fall back to host credentials. Use a role shell.'
const SHELL_TOOL_NAMES = new Set(['pwsh', 'bash', 'run_code'])
const RUN_CODE_SPAWN = /\b(?:node:)?child_process\b|\b(?:exec|execSync|execFile|execFileSync|spawn|spawnSync|execa)\s*\(/
interface ActiveRole { role: NonNullable<ReturnType<typeof session.roleOf>>, tool: string, dialect?: 'pwsh' | 'bash' }
let restore: (() => void) | undefined
let writing: Promise<unknown> = Promise.resolve()
let basePath = ''
let roleProviderEnvironment: Record<string, string> = {}
let roleGitConfigEnv: Record<string, string> = {}
let providerReady: Record<string, boolean> = {}
let lastRefreshFingerprint = ''
const directCheckoutWorkers = new Set<string>()
let protectedBranches: string[] = ['main', 'master', 'production', 'release']

function cliNamesPattern(): string {
  const names = listGitProviders().map(provider => escapeRegex(provider.cliName))
  return names.length ? names.join('|') : 'gh|glab'
}

export const shell = defineService({
  async start(): Promise<() => Promise<void>> {
    if (restore)
      throw new Error('shell_already_started')
    basePath = (process.env.PATH ?? '').split(delimiter).filter(path => resolve(path).toLowerCase() !== resolve(bin).toLowerCase()).join(delimiter)
    lastRefreshFingerprint = ''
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
        if (!SHELL_TOOL_NAMES.has(name) || !agent)
          return
        const role = session.roleOf(agent)
        if (!role) {
          if (session.isWorkerHint(agent))
            return 'Supermesh Worker 身份或角色环境尚未恢复；已拒绝执行 Shell 及发布/账号操作，请重新加载插件或重启宿主。'
          return
        }
        if (host)
          return 'Supermesh 机器人身份只在本机 Shell 可用。'
        if (name === 'run_code') {
          const code = args && typeof args === 'object' && 'code' in args && typeof args.code === 'string' ? args.code : undefined
          if (code && spawnsRoleCliInRunCode(code))
            return '角色会话的 run_code 中禁止直接通过子进程调用 git / gh / glab（PTC 隔离环境会清空环境变量导致绕过机器人身份）；请改用 tools.bash / tools.pwsh 执行。'
          return
        }
        const command = args && typeof args === 'object' && 'command' in args && typeof args.command === 'string' ? args.command : undefined
        if (command === undefined)
          return '缺少 Shell 命令。'
        if (writesAuthentication(command, cliNamesPattern()))
          return '禁止持久化 Git 凭据或更改 CLI 登录。认证失败时请上报，不要修改仓库或全局配置。'
        const allowDirectPush = directCheckoutWorkers.has(agent.session.id)
          || Boolean(agent.session.header.parentSession && directCheckoutWorkers.has(agent.session.header.parentSession))
        const unsafePush = checkUnsafeGitPush(command, { allowDirectPush, protectedBranches })
        if (unsafePush)
          return unsafePush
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
      lastRefreshFingerprint = ''
      release?.()
      await writing
    }
  },
  markDirectCheckout(sessionId: string, direct: boolean): void {
    if (direct)
      directCheckoutWorkers.add(sessionId)
    else
      directCheckoutWorkers.delete(sessionId)
  },
  commandEnvironment(): NodeJS.ProcessEnv {
    return { ...process.env }
  },
  hostDefaultCommandEnvironment(): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = { ...process.env }
    for (const key of HOST_DEFAULT_UNSET)
      delete env[key]
    env.PATH = effectiveBasePath()
    return env
  },
  async hostDefaultCli(cli: string): Promise<string | undefined> {
    return nativeCli(cli, effectiveBasePath())
  },
  botCommandEnvironment(): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = { ...process.env }
    for (const key of cleared)
      delete env[key]
    const currentPath = effectiveBasePath()
    env.PATH = currentPath ? [bin, currentPath].join(delimiter) : bin
    env[ROLE_MARKER] = 'worker'
    env.GIT_CONFIG_GLOBAL = gitconfig
    env.GIT_CONFIG_NOSYSTEM = '1'
    env.GIT_ASKPASS = ''
    env.GIT_TERMINAL_PROMPT = '0'
    env.GCM_INTERACTIVE = 'never'
    Object.assign(env, roleProviderEnvironment, roleGitConfigEnv)
    return env
  },
  async internalGitEnvironment(remoteUrl?: string | null): Promise<NodeJS.ProcessEnv> {
    let useBotEnv = false
    if (restore && remoteUrl?.trim()) {
      const resolved = await git.resolveForRemote(remoteUrl.trim()).catch(() => null)
      useBotEnv = Boolean(resolved && providerReady[resolved.provider.id])
    }
    const base: NodeJS.ProcessEnv = useBotEnv
      ? shell.botCommandEnvironment()
      : { ...process.env }
    base.LC_ALL = 'C'
    base.GIT_TERMINAL_PROMPT = '0'
    base.GCM_INTERACTIVE = 'never'
    base.GIT_SSH_COMMAND = 'ssh -oBatchMode=yes -oStrictHostKeyChecking=yes -oConnectTimeout=15'
    if (remoteUrl && /^https?:\/\//i.test(remoteUrl.trim())) {
      try {
        return await channelProxyEnvironment(new URL(remoteUrl.trim()), base)
      }
      catch {}
    }
    return base
  },
  refresh(): Promise<void> {
    if (!restore)
      return Promise.resolve()
    const next = writing.then(refresh)
    writing = next.catch(() => undefined)
    return next
  },
})

function roleEnvironment(role: NonNullable<ReturnType<typeof session.roleOf>>, currentPath = basePath): Record<string, string> {
  return {
    [ROLE_MARKER]: role,
    PATH: rolePath(currentPath),
    GIT_CONFIG_GLOBAL: gitconfig,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_ASKPASS: '',
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
    ...roleProviderEnvironment,
    ...roleGitConfigEnv,
  }
}

function rolePath(currentPath: string): string {
  const generated = resolve(bin).toLowerCase()
  return [bin, ...currentPath.split(delimiter).filter(path => path && resolve(path).toLowerCase() !== generated)].join(delimiter)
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
  const overrides: NodeJS.ProcessEnv = {}
  for (const key of cleared)
    overrides[key] = undefined
  Object.assign(overrides, roleEnvironment(current.role, currentPath))
  return { ...spec, env: mergeEnvironment(env, overrides) }
}

function applyRoleTerminalEnvironment(spec: SubprocessTerminalSpawnSpec, current: ActiveRole): SubprocessTerminalSpawnSpec {
  const env = spec.env ?? {}
  const currentPath = readEnvironment(env, 'PATH') ?? basePath
  return {
    ...spec,
    env: mergeEnvironment(env, roleEnvironment(current.role, currentPath)) as Record<string, string>,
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
    for (const key of cleared)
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

function spawnsRoleCliInRunCode(code: string): boolean {
  if (!RUN_CODE_SPAWN.test(code))
    return false
  const cliPattern = new RegExp(`(?:^|[\\s'"\`(/\\\\;|&])(?:git|(?:${cliNamesPattern()})(?:-default)?)(?:\\.exe|\\.cmd)?(?=$|[\\s'"\`),;|&])`, 'i')
  return cliPattern.test(code)
}

function unavailablePublishIdentity(command: string): string | undefined {
  if (!publishesOrAccounts(command))
    return undefined
  const usesGh = /(?<![\w-])gh(?![\w-])/.test(command)
  const usesGlab = /(?<![\w-])glab(?![\w-])/.test(command)
  if (usesGh && !providerReady.github)
    return 'GitHub 机器人凭据不可用，禁止在角色会话中发布或调用账号写入接口；请先连接 GitHub 渠道，不会回退到宿主凭据。'
  if (usesGlab && !providerReady.gitlab)
    return 'GitLab 机器人凭据不可用，禁止在角色会话中发布或调用账号写入接口；请先连接 GitLab 渠道，不会回退到宿主凭据。'
  if (!usesGh && !usesGlab && !providerReady.github && !providerReady.gitlab)
    return 'GitHub / GitLab 机器人凭据不可用，禁止在角色会话中推送或发布；请先连接渠道，不会回退到宿主凭据。'
  return undefined
}

async function writeAutoMergeDefaultShim(
  cli: string,
  shellPath: string,
  mergeConfig?: { mode: 'bot' | 'account' | 'host_default', enabled: boolean, token?: string, host?: string },
): Promise<void> {
  const native = await nativeCli(cli)
  const escaping = HOST_DEFAULT_UNSET
  // Only allow auto-merge commands on the merge shim so Worker never publishes under a human account.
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
  const isManagedMode = Boolean(mergeConfig && mergeConfig.mode !== 'host_default')
  const useManagedMergeConfig = Boolean(isManagedMode && mergeConfig!.enabled && mergeConfig!.token)
  const failClosedManaged = isManagedMode && !useManagedMergeConfig
  const mergeConfigDir = join(directory, `${cli}-merge`)
  const mergeHostsFile = join(mergeConfigDir, 'hosts.yml')
  if (useManagedMergeConfig) {
    await mkdir(mergeConfigDir, { recursive: true, mode: 0o700 })
    await own(mergeHostsFile, JSON.stringify({
      [mergeConfig!.host || 'github.com']: {
        oauth_token: mergeConfig!.token,
        git_protocol: 'https',
      },
    }))
  }
  else {
    await rm(mergeHostsFile, { force: true }).catch(() => undefined)
  }
  const shim = `${cli}-default`
  if (failClosedManaged) {
    const disabledMsg = `${cli} merge identity is disabled or missing credentials`
    await own(join(bin, shim), ['#!/bin/sh', ...wrapperRoleGuardSh(), ...shGuard, `echo ${quote(disabledMsg)} >&2`, 'exit 1', ''].join('\n'), 0o700)
    await own(join(bin, `${shim}.cmd`), ['@echo off', 'setlocal', ...wrapperRoleGuardCmd(), ...cmdGuard, `echo ${disabledMsg} 1>&2`, 'exit /b 1', ':missing', `echo ${ROLE_ENV_REJECT} 1>&2`, 'exit /b 1', ''].join('\r\n'), 0o700)
    return
  }
  const shEnvLines = useManagedMergeConfig
    ? [
        ...escaping.map(key => `unset ${key}`),
        `export GH_CONFIG_DIR=${quote(mergeConfigDir.replaceAll('\\', '/'))}`,
        `export GH_HOST=${quote(mergeConfig!.host || 'github.com')}`,
        `export PATH=${quote(shellPath)}`,
      ]
    : [
        ...escaping.map(key => `unset ${key}`),
        `export PATH=${quote(shellPath)}`,
      ]
  const cmdEnvLines = useManagedMergeConfig
    ? [
        ...escaping.map(key => `set "${key}="`),
        `set "GH_CONFIG_DIR=${mergeConfigDir.replaceAll('%', '%%')}"`,
        `set "GH_HOST=${mergeConfig!.host || 'github.com'}"`,
        `set "PATH=${basePath.replaceAll('%', '%%')}"`,
      ]
    : [
        ...escaping.map(key => `set "${key}="`),
        `set "PATH=${basePath.replaceAll('%', '%%')}"`,
      ]
  await own(join(bin, shim), ['#!/bin/sh', ...wrapperRoleGuardSh(), ...shGuard, ...shEnvLines, native ? `exec ${quote(native.replaceAll('\\', '/'))} "$@"` : `echo ${cli} is not installed >&2; exit 127`, ''].join('\n'), 0o700)
  await own(join(bin, `${shim}.cmd`), ['@echo off', 'setlocal', ...wrapperRoleGuardCmd(), ...cmdGuard, ...cmdEnvLines, native ? `"${native.replaceAll('%', '%%')}" %*` : `echo ${cli} is not installed 1>&2 & exit /b 127`, 'exit /b %errorlevel%', ':missing', `echo ${ROLE_ENV_REJECT} 1>&2`, 'exit /b 1', ''].join('\r\n'), 0o700)
}

async function refresh(): Promise<void> {
  const providers = listGitProviders()
  const [channelRows, accountRows, repositories, runningWorkers] = await Promise.all([
    db.channel.listAll(),
    db.channelAccount.listAll(),
    db.repository.listAll(),
    db.worker.listRunning().catch(() => []),
  ])
  directCheckoutWorkers.clear()
  for (const w of runningWorkers) {
    if (w.directCheckout === 1)
      directCheckoutWorkers.add(w.id)
  }
  const branchSet = new Set(['main', 'master', 'production', 'release'])
  for (const repo of repositories) {
    if (repo.defaultBranch?.trim())
      branchSet.add(repo.defaultBranch.trim())
  }
  protectedBranches = [...branchSet]

  const entries = await Promise.all(providers.map(async (provider) => {
    const [connection, view, executable] = await Promise.all([
      git.connection(provider.id),
      git.buildChannelView(provider.id, channelRows, accountRows),
      nativeCli(provider.cliName),
    ])
    const site = provider.normalizeSite(connection.host ?? provider.defaultHost)
    const mergeRole = hasGitCapability(provider.capabilities, 'auto_merge_default_cli')
      ? await git.resolveCredentialForRole(provider.id, 'merge').catch(() => ({ mode: 'bot' as const, token: undefined }))
      : undefined
    return { provider, connection, view, site, host: new URL(site).host, executable, mergeRole }
  }))

  const fingerprint = createHash('sha256').update(JSON.stringify({
    basePath,
    entries: entries.map(entry => ({
      id: entry.provider.id,
      site: entry.site,
      host: entry.host,
      enabled: entry.connection.enabled,
      tokenHash: entry.connection.token ? createHash('sha256').update(entry.connection.token).digest('hex') : '',
      bot: entry.view.accounts.find(acc => acc.role === 'bot')?.name ?? '',
      providerId: entry.view.providerId,
      commitName: entry.view.commitName,
      commitEmail: entry.view.commitEmail,
      commitEmailSuggestion: entry.view.commitEmailSuggestion,
      executable: entry.executable ?? '',
      mergeMode: entry.mergeRole?.mode ?? '',
      mergeTokenHash: entry.mergeRole?.token ? createHash('sha256').update(entry.mergeRole.token).digest('hex') : '',
    })),
    repositories: repositories.map(repo => ({
      id: repo.id,
      directory: repo.directory,
      remoteUrl: repo.remoteUrl ?? '',
    })),
  })).digest('hex')

  const cliPath = (cli: string) => quote(join(bin, cli).replaceAll('\\', '/'))
  providerReady = Object.fromEntries(entries.map(entry => [entry.provider.id, Boolean(entry.connection.enabled && entry.connection.token)]))
  roleProviderEnvironment = {}
  for (const { provider, host } of entries) {
    roleProviderEnvironment[provider.cliEnv.configEnv] = join(directory, provider.cliName)
    if (provider.cliEnv.hostEnv)
      roleProviderEnvironment[provider.cliEnv.hostEnv] = host
    for (const [key, value] of Object.entries(provider.cliEnv.keyringEnv ?? {}))
      roleProviderEnvironment[key] = value
  }
  const gitConfigEntries: [string, string][] = [
    ['credential.helper', ''],
    ['http.extraheader', ''],
  ]
  for (const { provider, site } of entries) {
    gitConfigEntries.push([`http.${site}.extraheader`, ''], [`http.${site}/.extraheader`, ''])
    if (provider.gitCredentialHelper)
      gitConfigEntries.push([`credential.${site}.helper`, provider.gitCredentialHelper(site, cliPath(provider.cliName))])
  }
  roleGitConfigEnv = buildGitConfigCountEnv(gitConfigEntries)

  if (fingerprint === lastRefreshFingerprint)
    return

  await Promise.all([bin, ...providers.map(provider => join(directory, provider.cliName))].map(path => mkdir(path, { recursive: true, mode: 0o700 })))
  const shellPath = shellPathOf(basePath)
  const cmd = (value: string) => value.replaceAll('%', '%%')
  for (const { provider, connection, view, site, host, executable, mergeRole } of entries) {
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
    if (hasGitCapability(provider.capabilities, 'auto_merge_default_cli')) {
      await writeAutoMergeDefaultShim(cli, shellPath, mergeRole
        ? { mode: mergeRole.mode, enabled: connection.enabled, token: mergeRole.token, host }
        : undefined)
    }
  }
  const gitQuote = (value: string) => JSON.stringify(value)
  const effectiveIdentityOf = (entry: (typeof entries)[number]) => {
    const botLogin = entry.view.accounts.find(account => account.role === 'bot')?.name?.trim() ?? ''
    const name = entry.view.commitName.trim() || botLogin
    const email = entry.view.commitEmail.trim()
      || entry.view.commitEmailSuggestion.trim()
      || (botLogin ? `${botLogin}@users.noreply.${entry.host}` : '')
    return name && email ? { name, email } : null
  }
  const defaultEntry = entries.find(entry => entry.provider.id === 'github' && effectiveIdentityOf(entry))
    ?? entries.find(entry => effectiveIdentityOf(entry))
  const defaultIdentity = defaultEntry ? effectiveIdentityOf(defaultEntry) : null
  const lines = [
    '[user]',
    ...(defaultIdentity
      ? [`\tname = ${gitQuote(defaultIdentity.name)}`, `\temail = ${gitQuote(defaultIdentity.email)}`]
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
  const entriesById = new Map(entries.map(entry => [entry.provider.id, entry]))
  const resolveProviderId = async (remoteUrl: string): Promise<GitProvider['id'] | null> => {
    const resolved = await git.resolveForRemote(remoteUrl)
    return resolved?.provider.id ?? null
  }
  for (const repo of repositories) {
    if (!repo.remoteUrl)
      continue
    const providerId = await resolveProviderId(repo.remoteUrl)
    const entry = providerId ? entriesById.get(providerId) : undefined
    const resolvedIdentity = entry ? effectiveIdentityOf(entry) : null
    if (!resolvedIdentity)
      continue
    const identity = join(directory, `${repo.id}.gitconfig`)
    await own(identity, `[user]\n\tname = ${gitQuote(resolvedIdentity.name)}\n\temail = ${gitQuote(resolvedIdentity.email)}\n`)
    const repositoryGitdir = join(repo.directory, '.git').replaceAll('\\', '/')
    for (const pattern of [repositoryGitdir, `${repositoryGitdir}/`])
      lines.push(`[includeIf ${gitQuote(`gitdir/i:${pattern}`)}]`, `\tpath = ${gitQuote(identity)}`)
  }
  await own(gitconfig, `${lines.join('\n')}\n`)
  lastRefreshFingerprint = fingerprint
}

function initialization(dialect: 'pwsh' | 'bash'): string {
  const check = String.raw`git config --show-scope --name-only --get-regexp '^http\..+\.extraheader$'`
  const conflict = 'Supermesh: cannot verify isolated credentials; remove local/worktree http.<url>.extraheader from Git configuration.'
  if (dialect === 'pwsh') {
    return [
      ...cleared.map(key => `$env:${key} = $null`),
      `$supermeshExtra = ${check} 2>$null`,
      `if ($LASTEXITCODE -eq 0 -and $supermeshExtra -match '^(local|worktree)\\s') { throw '${conflict}' }`,
      '',
    ].join('\r\n')
  }
  return [
    `unset ${cleared.join(' ')}`,
    `supermesh_extra=$(${check} 2>/dev/null || true)`,
    `if [[ $supermesh_extra =~ (^|[[:space:]])(local|worktree)[[:space:]] ]]; then echo '${conflict}' >&2; exit 1; fi`,
    '',
  ].join('\n')
}

function shellPathOf(value: string): string {
  if (process.platform !== 'win32')
    return value
  return value.split(delimiter).map(path => path.replaceAll('\\', '/').replace(/^([a-z]):/i, (_, drive: string) => `/${drive.toLowerCase()}`)).join(':')
}

function effectiveBasePath(): string {
  return basePath || (process.env.PATH ?? '').split(delimiter).filter(path => resolve(path).toLowerCase() !== resolve(bin).toLowerCase()).join(delimiter)
}

async function nativeCli(cli: string, searchPath = basePath): Promise<string | undefined> {
  for (const folder of searchPath.split(delimiter)) {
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
  return [
    `if [ -z "$${ROLE_MARKER}" ]; then echo ${quote(ROLE_ENV_REJECT)} >&2; exit 1; fi`,
  ]
}

function wrapperRoleGuardCmd(): string[] {
  return [
    `if not defined ${ROLE_MARKER} goto missing`,
  ]
}
