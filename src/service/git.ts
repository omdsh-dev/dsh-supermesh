import type { Context } from '@deepseek-ai/cordis'
import type { Selectable } from 'kysely'
import type { Buffer } from 'node:buffer'
import type { CollectOutcome, DeliveryResult } from '@/channel/_shared/types'
import type {
  GitChannelInstance,
  GitPlatformId,
  GitProvider,
  GitRemoteTarget,
  GitResource,
  GitVerificationRequest,
} from '@/channel/git'
import type { DB } from '@/database/types'
import type { ChannelConfiguration, ChannelConnection, ChannelDrop, ChannelView } from '@/service/channel.types'
import type { ChannelAuthentication } from '@/service/devops.types'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import process from 'node:process'
import { StringDecoder } from 'node:string_decoder'
import { stripVTControlCharacters } from 'node:util'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { createRouteDispatcher } from '@deepseek-ai/dsh-http-proxy'
import { getServerContext } from 'dsh-h3/utils'
import { fetch } from 'undici'
import { pollDue, pollInterval } from '@/channel/_shared/poll'
import { channelProxyEnvironment } from '@/channel/_shared/proxy'
import {
  createGitChannel,
  github,
  githubProvider,
  gitlab,
  gitlabProvider,
} from '@/channel/git'
import {
  getGitProvider,
  hasGitCapability,
  isGitChannelId,
  listGitProviders,
  registerGitProvider,
  resolveGitProviderForRemote,
  resolveGitProviderForResource,
  toChannelGitCapabilities,
} from '@/channel/git/registry'
import { DSH_PLUGIN_HOME } from '@/config/paths'
import { db } from '@/database'
import { server } from '@/server'
import { shell } from '@/service/shell'
import { credentialLocation } from '@/utils/credential-location'
import { removeTree } from '@/utils/remove-tree'
import { defineService } from '@/utils/service'

interface Authentication {
  view: ChannelAuthentication
  provider: GitProvider
  controller: AbortController
  done: Promise<void>
  finishedAt?: number
  origin?: string
  networkTimeout?: boolean
}

const channels = new Map<GitPlatformId, GitChannelInstance>()
const lastCollectedAt = new Map<GitPlatformId, number>()
const authentications = new Map<string, Authentication>()
const activeAuths = new Map<string, Authentication>()
const AUTH_LIFETIME_MS = 10 * 60 * 1000
let writing: Promise<unknown> = Promise.resolve()
let booted = false

function ensureBooted(): void {
  if (booted)
    return
  booted = true
  if (!getGitProvider(githubProvider.id))
    registerGitProvider(githubProvider)
  if (!getGitProvider(gitlabProvider.id))
    registerGitProvider(gitlabProvider)
  if (!channels.has('github'))
    channels.set('github', github)
  if (!channels.has('gitlab'))
    channels.set('gitlab', gitlab)
}

function serialize<T>(action: () => Promise<T>): Promise<T> {
  const operation = writing.then(action)
  writing = operation.then(() => undefined, () => undefined)
  return operation
}

function requireProvider(id: string): GitProvider {
  ensureBooted()
  const provider = getGitProvider(id)
  if (!provider)
    throw new TypeError('channel_unsupported')
  return provider
}

function getOrCreateChannel(id: GitPlatformId): GitChannelInstance {
  ensureBooted()
  const existing = channels.get(id)
  if (existing)
    return existing
  const provider = requireProvider(id)
  const created = createGitChannel(provider)
  channels.set(id, created)
  return created
}

function credentials() {
  return getServerContext<Context>(server).credentials
}

async function resolveGitCredential(provider: GitProvider) {
  const ref = credentialRef(provider.credentialRef)
  const stored = await credentials().resolve(ref)
  if (stored?.value.trim())
    return { ref, stored }
  if (provider.legacyCredentialRef) {
    const legacy = credentialRef(provider.legacyCredentialRef)
    const fallback = await credentials().resolve(legacy)
    if (fallback)
      return { ref: legacy, stored: fallback }
  }
  return { ref, stored: undefined }
}

function readMetadata(raw: string | undefined): { commitName: string, commitEmail: string, providerId: string } {
  if (!raw)
    return { commitName: '', commitEmail: '', providerId: '' }
  const value: unknown = JSON.parse(raw)
  if (!value || typeof value !== 'object' || !('commitName' in value) || !('commitEmail' in value) || typeof value.commitName !== 'string' || typeof value.commitEmail !== 'string' || ('providerId' in value && value.providerId !== undefined && typeof value.providerId !== 'string'))
    throw new Error('invalid_channel_metadata')
  return {
    commitName: value.commitName,
    commitEmail: value.commitEmail,
    providerId: 'providerId' in value && typeof value.providerId === 'string' ? value.providerId : '',
  }
}

export const git = defineService({
  getChannel(id: GitPlatformId): GitChannelInstance {
    return getOrCreateChannel(id)
  },
  listChannels(): GitChannelInstance[] {
    ensureBooted()
    return listGitProviders().map(provider => getOrCreateChannel(provider.id))
  },
  isGitChannel(id: string): id is GitPlatformId {
    return isGitChannelId(id)
  },
  async resolveForRemote(
    url: string | null,
    host?: string,
  ): Promise<{ provider: GitProvider, channel: GitChannelInstance, target: GitRemoteTarget } | null> {
    ensureBooted()
    const resolved = await resolveGitProviderForRemote(url, host)
    if (!resolved)
      return null
    return { ...resolved, channel: getOrCreateChannel(resolved.provider.id) }
  },
  async resolveForResource(
    value: string,
    host?: string,
  ): Promise<{ provider: GitProvider, channel: GitChannelInstance, resource: GitResource } | null> {
    ensureBooted()
    const resolved = await resolveGitProviderForResource(value, host)
    if (!resolved)
      return null
    return { ...resolved, channel: getOrCreateChannel(resolved.provider.id) }
  },
  async harvestChannel(
    id: GitPlatformId,
    configuredIntervalSeconds: number,
    signal?: AbortSignal,
    beforeHarvest?: () => Promise<void>,
  ): Promise<CollectOutcome[] | null> {
    const instance = getOrCreateChannel(id)
    const last = lastCollectedAt.get(id) ?? 0
    if (!pollDue(last, Math.max(configuredIntervalSeconds, instance.pollIntervalSeconds())))
      return null
    if (hasGitCapability(instance.provider.capabilities, 'poll_interval')) {
      const interval = pollInterval(configuredIntervalSeconds, await instance.pollInterval(signal))
      if (!pollDue(last, interval))
        return null
    }
    try {
      if (beforeHarvest)
        await beforeHarvest()
      return await instance.harvest(signal)
    }
    finally {
      // Measure next interval from harvest end so slow harvests never immediately re-trigger.
      lastCollectedAt.set(id, Date.now())
    }
  },
  async harvestDue(
    configuredIntervalSeconds: number,
    signal?: AbortSignal,
    options?: { beforeHarvest?: (id: GitPlatformId) => Promise<void> },
  ): Promise<{ channelId: GitPlatformId, outcomes: CollectOutcome[] }[]> {
    const results: { channelId: GitPlatformId, outcomes: CollectOutcome[] }[] = []
    for (const instance of git.listChannels()) {
      const outcomes = await git.harvestChannel(
        instance.id,
        configuredIntervalSeconds,
        signal,
        options?.beforeHarvest ? () => options.beforeHarvest!(instance.id) : undefined,
      )
      if (outcomes)
        results.push({ channelId: instance.id, outcomes })
    }
    return results
  },
  async flushAll(signal?: AbortSignal): Promise<({ channelId: GitPlatformId, id: string } & DeliveryResult)[]> {
    const all = await Promise.all(
      git.listChannels().map(async instance =>
        (await instance.flush(signal)).map(entry => ({ channelId: instance.id, ...entry })),
      ),
    )
    return all.flat()
  },
  collectProject(id: GitPlatformId, projectId: string, branch?: string, signal?: AbortSignal): Promise<CollectOutcome> {
    return getOrCreateChannel(id).collect(projectId, branch, signal)
  },
  connection(id: GitPlatformId): Promise<ChannelConnection> {
    const provider = requireProvider(id)
    return serialize(async () => {
      const row = await db.channel.findById(id)
      const token = await git.resolveCredential(id)
      const defaultHost = hasGitCapability(provider.capabilities, 'custom_host') ? provider.defaultHost : null
      return Object.freeze({ host: row?.host ?? defaultHost, token, enabled: Boolean(row?.enabled) })
    })
  },
  async resolveCredential(id: GitPlatformId): Promise<string | undefined> {
    return (await resolveGitCredential(requireProvider(id))).stored?.value
  },
  async storeCredential(id: GitPlatformId, token: string): Promise<string | undefined> {
    const provider = requireProvider(id)
    const ref = credentialRef(provider.credentialRef)
    const previous = await credentials().resolve(ref)
    await credentials().set(ref, token)
    return previous?.value
  },
  async clearCredential(id: GitPlatformId): Promise<string | undefined> {
    const provider = requireProvider(id)
    const ref = credentialRef(provider.credentialRef)
    const previous = await credentials().resolve(ref)
    await credentials().unset(ref)
    return previous?.value
  },
  verificationRequest(id: GitPlatformId, site: URL, token: string): GitVerificationRequest {
    return requireProvider(id).verificationRequest(site, token)
  },
  async buildChannelView(
    id: GitPlatformId,
    rows: readonly Selectable<DB['channel']>[],
    accounts: readonly Selectable<DB['channel_account']>[],
  ): Promise<ChannelView> {
    const provider = requireProvider(id)
    const row = rows.find(item => item.id === id)
    const members = accounts
      .filter(account => account.channelId === id)
      .map(({ id: accountId, channelId, role, name, avatar, status, createdAt }) => ({
        id: accountId,
        channelId,
        role,
        name,
        avatar,
        status,
        createdAt,
      }))
    const [credential, stored, rejected, scopeState] = await Promise.all([
      resolveGitCredential(provider),
      db.sourceState.find(id, 'configuration'),
      db.triggerDisposition.latestRejected(id),
      id === 'github' ? db.sourceState.find(id, 'token_scopes') : Promise.resolve(undefined),
    ])
    const hasCredential = Boolean(credential.stored?.value.trim())
    const enabled = Boolean(row?.enabled)
    const configured = hasCredential || members.length > 0 || Boolean(stored)
    const metadata = readMetadata(stored?.value)
    const bot = members.find(account => account.role === 'bot')
    const defaultHost = hasGitCapability(provider.capabilities, 'custom_host') ? provider.defaultHost : null
    const suggestion = bot ? provider.noreplyEmail(bot.name, metadata.providerId, row?.host ?? provider.defaultHost) : ''
    const missingScopes = id === 'github' && hasCredential ? missingGithubScopes(scopeState?.value) : []
    const lastDrop: ChannelDrop | null = rejected
      ? { reason: rejected.outcome, actor: rejected.actorName?.trim() || 'unknown', at: rejected.at }
      : null
    return {
      id: provider.id,
      kind: provider.id,
      category: 'git',
      mainAgentId: null,
      name: row?.name ?? provider.name,
      host: row?.host ?? defaultHost,
      enabled,
      createdAt: row?.createdAt ?? '',
      accounts: members,
      configured,
      supported: true,
      hasCredential,
      credentialLocations: [credentialLocation(credential.ref, credential.stored?.source)],
      status: !configured
        ? 'unconfigured'
        : !enabled
            ? 'disabled'
            : members.some(account => account.role === 'bot' && account.status === 'online')
              ? 'online'
              : 'offline',
      commitName: metadata.commitName,
      commitEmail: metadata.commitEmail,
      commitEmailSuggestion: suggestion,
      providerId: metadata.providerId,
      lastDrop,
      authMethods: [...provider.authMethods],
      defaultHost: provider.defaultHost,
      supportsMultiInstance: false,
      gitCapabilities: toChannelGitCapabilities(provider),
      ...(missingScopes.length ? { missingScopes } : {}),
    }
  },
  async startAuth(id: GitPlatformId, host?: string): Promise<ChannelAuthentication> {
    const provider = requireProvider(id)
    const customHost = hasGitCapability(provider.capabilities, 'custom_host')
    const origin = host !== undefined ? provider.normalizeSite(host) : customHost ? undefined : provider.defaultHost
    const pending = activeAuths.get(id)
    if (pending) {
      if (origin && pending.origin && origin !== pending.origin)
        throw new Error('channel_auth_in_progress')
      return snapshot(pending)
    }
    pruneAuths()
    const task: Authentication = {
      view: {
        id: randomUUID(),
        channelId: id,
        status: 'pending',
        output: id === 'github' ? 'Waiting for GitHub authorization.' : `Waiting for ${provider.name} device authorization.`,
      },
      provider,
      origin,
      controller: new AbortController(),
      done: Promise.resolve(),
    }
    const ctx = getServerContext<Context>(server)
    const dispose = ctx.effect(() => () => cancelTask(task), 'supermesh:git')
    authentications.set(task.view.id, task)
    activeAuths.set(id, task)
    task.done = Promise.resolve().then(() => authenticate(task)).finally(() => {
      activeAuths.delete(id)
      task.finishedAt = Date.now()
    })
    void task.done.then(() => dispose())
    return snapshot(task)
  },
  lookupAuth(id: GitPlatformId, authenticationId: string): ChannelAuthentication | null {
    pruneAuths()
    const task = authentications.get(authenticationId)
    return task?.view.channelId === id ? snapshot(task) : null
  },
  async cancelAuth(id: GitPlatformId): Promise<void> {
    requireProvider(id)
    const pending = activeAuths.get(id)
    if (pending)
      await cancelTask(pending)
  },
  async cleanup(): Promise<void> {
    await Promise.all([...activeAuths.values()].map(cancelTask))
  },
  save(id: GitPlatformId, patch: ChannelConfiguration): Promise<ChannelView> {
    return serialize(() => saveConfiguration(id, patch)).then(async (view) => {
      await shell.refresh()
      return view
    })
  },
  removeCredentials(id: GitPlatformId): Promise<ChannelView> {
    return serialize(() => clearConfigurationCredentials(id)).then(async (view) => {
      await shell.refresh()
      return view
    })
  },
})

async function currentView(id: GitPlatformId): Promise<ChannelView> {
  const [rows, accounts] = await Promise.all([db.channel.listAll(), db.channelAccount.listAll()])
  return git.buildChannelView(id, rows, accounts)
}

async function clearConfigurationCredentials(id: GitPlatformId): Promise<ChannelView> {
  requireProvider(id)
  const previous = await git.clearCredential(id)
  try {
    await db.channel.removeCredentials(id)
    if (id === 'github')
      await db.sourceState.remove(id, 'token_scopes').catch(() => undefined)
  }
  catch {
    if (previous)
      await git.storeCredential(id, previous)
    throw new Error('channel_credentials_delete_failed')
  }
  return currentView(id)
}

async function saveConfiguration(id: GitPlatformId, patch: ChannelConfiguration): Promise<ChannelView> {
  const provider = requireProvider(id)
  if (
    !patch
    || typeof patch !== 'object'
    || Array.isArray(patch)
    || Object.keys(patch).some(key => !['host', 'enabled', 'commitName', 'commitEmail', 'token'].includes(key))
    || (patch.enabled !== undefined && typeof patch.enabled !== 'boolean')
    || ['host', 'commitName', 'commitEmail', 'token'].some(key => patch[key as keyof ChannelConfiguration] !== undefined && typeof patch[key as keyof ChannelConfiguration] !== 'string')
  ) {
    throw new TypeError('invalid_channel_config')
  }
  if (patch.token !== undefined && (!patch.token.trim() || patch.token.length > 8192 || /[\r\n]/.test(patch.token)))
    throw new TypeError('invalid_channel_token')
  if ((patch.commitName?.length ?? 0) > 200 || (patch.commitEmail?.length ?? 0) > 254 || /[\r\n]/.test((patch.commitName ?? '') + (patch.commitEmail ?? '')) || (patch.commitEmail && !/^[^\s@]+@[^\s@][^\s.@]*\.[^\s@]+$/.test(patch.commitEmail.trim())))
    throw new TypeError('invalid_commit_identity')
  const current = await currentView(id)
  const customHost = hasGitCapability(provider.capabilities, 'custom_host')
  const origin = provider.normalizeSite(patch.host ?? current.host ?? provider.defaultHost)
  const url = new URL(origin)
  const hostChanged = customHost && url.origin !== new URL(current.host ?? provider.defaultHost).origin
  const token = patch.token?.trim()
  let account: { name: string, avatar: string | null, providerId: string, oauthScopes?: string | null } | undefined
  if (hostChanged && (current.hasCredential || current.accounts.length > 0) && !token)
    throw new TypeError('channel_account_required')
  if (token)
    account = await verifyToken(provider, url, token)
  const enabled = patch.enabled ?? (Boolean(account) || current.enabled)
  if (enabled && !account && !current.accounts.some(member => member.role === 'bot' && member.status === 'online'))
    throw new TypeError('channel_account_required')
  let identity = account
  if (!identity && !current.providerId && (patch.commitName !== undefined || patch.commitEmail !== undefined)) {
    const stored = await git.resolveCredential(id)
    if (stored)
      identity = await verifyToken(provider, url, stored).catch(() => undefined)
  }
  const providerId = identity?.providerId ?? current.providerId
  const login = identity?.name ?? current.accounts.find(member => member.role === 'bot')?.name ?? ''
  const requestedName = patch.commitName !== undefined ? patch.commitName.trim() : current.commitName.trim()
  const commitName = requestedName || login
  const requested = patch.commitEmail !== undefined ? patch.commitEmail.trim() : current.commitEmail.trim()
  const commitEmail = requested || provider.noreplyEmail(login, providerId, url.origin) || (login ? `${login}@users.noreply.${url.hostname}` : '')
  const previous = token ? await git.storeCredential(id, token) : undefined
  try {
    await db.channel.saveConfiguration(
      id,
      current.name,
      customHost ? url.origin : null,
      enabled,
      { commitName, commitEmail, providerId },
      account,
      ...(hostChanged ? [true] as const : []),
    )
    if (id === 'github' && account) {
      if (account.oauthScopes !== undefined && account.oauthScopes !== null)
        await db.sourceState.set('github', 'token_scopes', account.oauthScopes, new Date().toISOString()).catch(() => undefined)
      else
        await db.sourceState.remove('github', 'token_scopes').catch(() => undefined)
    }
  }
  catch {
    if (token) {
      if (previous)
        await git.storeCredential(id, previous)
      else
        await git.clearCredential(id)
    }
    throw new Error('channel_save_failed')
  }
  return currentView(id)
}

function missingGithubScopes(raw: string | undefined): string[] {
  if (!raw?.trim())
    return []
  const scopes = new Set(raw.split(',').map(item => item.trim().toLowerCase()).filter(Boolean))
  if (scopes.size === 0)
    return []
  return scopes.has('workflow') ? [] : ['workflow']
}

async function verifyToken(provider: GitProvider, url: URL, token: string): Promise<{ name: string, avatar: string | null, providerId: string, oauthScopes?: string | null }> {
  const { endpoint, headers } = provider.verificationRequest(url, token)
  const env = await channelProxyEnvironment(endpoint, process.env)
  const dispatcher = await createRouteDispatcher({ get: name => env[name] === undefined ? undefined : { value: env[name] } }, { allowH2: false })
  try {
    let response: Awaited<ReturnType<typeof fetch>>
    try {
      response = await fetch(endpoint, { dispatcher, headers, signal: AbortSignal.timeout(15000), redirect: 'error' })
    }
    catch {
      throw new Error('channel_verification_failed')
    }
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error(response.status === 401 ? 'channel_auth_failed' : 'channel_verification_failed')
    }
    let body: unknown
    try {
      body = await response.json()
    }
    catch {
      throw new Error('channel_verification_failed')
    }
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw new Error('channel_verification_failed')
    try {
      const verified = provider.parseIdentity(body as Record<string, unknown>)
      const login = verified.login.trim()
      if (!login || login.length > 200 || /[\r\n]/.test(login) || !/^\d+$/.test(verified.providerId))
        throw new Error('channel_verification_failed')
      const oauthScopes = provider.id === 'github' ? response.headers.get('x-oauth-scopes') : null
      return { name: login, avatar: null, providerId: verified.providerId, oauthScopes }
    }
    catch {
      throw new Error('channel_verification_failed')
    }
  }
  finally {
    await dispatcher.close()
  }
}

function snapshot(task: Authentication): ChannelAuthentication {
  return { ...task.view, ...(task.view.account ? { account: { ...task.view.account } } : {}) }
}

function pruneAuths(): void {
  for (const [id, task] of authentications) {
    if (task.finishedAt && (Date.now() - task.finishedAt > AUTH_LIFETIME_MS || authentications.size >= 32))
      authentications.delete(id)
  }
}

async function cancelTask(task: Authentication): Promise<void> {
  if (!task.finishedAt)
    task.controller.abort()
  await task.done
}

async function authenticate(task: Authentication): Promise<void> {
  const { provider } = task
  const directory = join(DSH_PLUGIN_HOME, `${provider.id}-auth`, task.view.id)
  let env = Object.fromEntries(
    Object.entries(shell.commandEnvironment()).filter(([key]) =>
      key === 'GITLAB_CLIENT_ID' || !/^(?:GH_|GITHUB_|GLAB_|GITLAB_|OAUTH_TOKEN$|CI_JOB_TOKEN$|GL_HOST$|BROWSER$|API_PROTOCOL$|SKIP_TLS_VERIFY$|NO_PROMPT$|PROMPT_DISABLED$)/i.test(key),
    ),
  )
  env.GH_CONFIG_DIR = directory
  env.GLAB_CONFIG_DIR = directory
  env.GH_HOST = 'github.com'
  env.GH_BROWSER = `"${process.execPath.replaceAll('\\', '/')}" -e "process.exit(0)"`
  env.ELECTRON_RUN_AS_NODE = '1'
  env.GLAB_BROWSER = env.GH_BROWSER
  env.GLAB_CHECK_UPDATE = 'false'
  env.GLAB_SKIP_TLS_VERIFY = 'false'
  env.GLAB_API_PROTOCOL = 'https'
  env.GLAB_USE_KEYRING = 'false'
  env.GH_PAGER = 'cat'
  env.NO_COLOR = '1'
  for (const [key, value] of Object.entries(provider.cliEnv.keyringEnv ?? {}))
    env[key] = value
  const timeout = setTimeout(() => task.controller.abort(), AUTH_LIFETIME_MS)
  timeout.unref()
  try {
    task.controller.signal.throwIfAborted()
    await mkdir(directory, { recursive: true, mode: 0o700 })
    if (!task.origin) {
      const existing = await db.channel.findById(provider.id)
      task.origin = provider.normalizeSite(existing?.host ?? provider.defaultHost)
    }
    env = await channelProxyEnvironment(new URL(task.origin), env)
    if (!hasGitCapability(provider.capabilities, 'device_auth'))
      throw new TypeError(provider.id === 'gitlab' ? 'channel_gitlab_token_only' : 'channel_device_auth_unsupported')
    const hostname = new URL(task.origin).host
    const args = provider.id === 'github'
      ? ['auth', 'login', '--hostname', hostname, '--git-protocol', 'https', '--scopes', 'repo,read:org,workflow', '--web', '--insecure-storage']
      : ['auth', 'login', '--hostname', hostname, '--git-protocol', 'https', '--web', '--insecure-storage']
    await runAuthCommand(task, args, env, true)
    task.controller.signal.throwIfAborted()
    const token = (await runAuthCommand(task, ['auth', 'token', '--hostname', hostname], env, false)).trim()
    if (!token || token.length > 8192 || /[\r\n]/.test(token))
      throw new Error('channel_auth_token_failed')
    task.controller.signal.throwIfAborted()
    const saved = await git.save(provider.id, {
      token,
      ...(hasGitCapability(provider.capabilities, 'custom_host') ? { host: task.origin } : {}),
    })
    const account = saved.accounts.find(member => member.role === 'bot')
    if (!account)
      throw new Error('channel_auth_verification_failed')
    task.view.account = { login: account.name }
    task.view.status = 'succeeded'
  }
  catch (error) {
    task.view.status = 'failed'
    const missing = error instanceof Error && (error as NodeJS.ErrnoException).code === 'ENOENT'
    task.view.error = task.controller.signal.aborted
      ? 'channel_auth_cancelled'
      : missing
        ? `${provider.cliName}_missing`
        : task.networkTimeout
          ? 'channel_auth_network_timeout'
          : 'channel_auth_failed'
    publishAuthOutput(
      task.view,
      missing
        ? `Required CLI is not installed: ${provider.cliName}.`
        : task.controller.signal.aborted
          ? 'Authentication cancelled.'
          : task.networkTimeout
            ? `连接授权服务器超时，尚未完成登录。${env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy ? 'CLI已继承代理配置（宿主或Windows已启用配置），请检查代理连通性及绕过规则。' : 'CLI未收到HTTP(S)代理配置，当前使用直连；请检查宿主或Windows系统代理设置。'}终端可登录不代表宿主子进程使用相同网络路径。`
            : 'Authentication failed. Review the CLI output above.',
    )
  }
  finally {
    clearTimeout(timeout)
    try {
      await removeTree(directory)
    }
    catch {
      if (task.view.status !== 'succeeded')
        task.view.status = 'failed'
      task.view.error = 'channel_auth_cleanup_failed'
    }
  }
}

function runAuthCommand(task: Authentication, args: string[], env: NodeJS.ProcessEnv, login: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    task.controller.signal.throwIfAborted()
    const child = spawn(task.provider.cliName, args, {
      env,
      cwd: env[task.provider.cliEnv.configEnv],
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
      signal: task.controller.signal,
    })
    let output = ''
    const stdout = createLineReader(task)
    const stderr = createLineReader(task)
    let failure: Error | undefined
    let force: ReturnType<typeof setTimeout> | undefined
    const abort = () => {
      force = setTimeout(() => child.kill('SIGKILL'), 1000)
      force.unref()
    }
    task.controller.signal.addEventListener('abort', abort, { once: true })
    child.on('error', (error) => {
      failure = error
    })
    child.stdin.on('error', () => {})
    child.stdout.on('data', (chunk: Buffer) => {
      if (login) {
        stdout.write(chunk)
      }
      else {
        output = (output + chunk.toString('utf8')).slice(0, 8193)
        if (output.length > 8192) {
          failure = new Error('channel_auth_output_limit')
          task.controller.abort()
        }
      }
    })
    child.stderr.on('data', (chunk: Buffer) => {
      if (login)
        stderr.write(chunk)
    })
    child.once('close', (code) => {
      clearTimeout(force)
      task.controller.signal.removeEventListener('abort', abort)
      if (login) {
        stdout.end()
        stderr.end()
      }
      if (failure || code !== 0 || task.controller.signal.aborted) {
        if (login && code !== 0 && !task.controller.signal.aborted && !failure)
          publishAuthOutput(task.view, `CLI exited with status ${code ?? 'unknown'}.`)
        reject(failure ?? new Error('channel_auth_process_failed'))
      }
      else {
        resolve(output)
      }
    })
    child.stdin.end(login ? '\n' : undefined)
  })
}

function authorizeLine(task: Authentication, raw: string): void {
  const view = task.view
  const content = stripVTControlCharacters(raw)
  const code = /(?:one[- ]time|device|user) code[:\s]+([A-Z0-9]{4}-[A-Z0-9]{4})\b/i.exec(content)
  if (code)
    view.userCode = code[1]!.toUpperCase()
  const allowed = task.provider.authDevicePaths ?? []
  for (const match of content.matchAll(/https:\/\/[^\s'"<>]+/gi)) {
    try {
      const url = new URL(match[0])
      if (url.origin === task.origin && !url.username && !url.password && !url.search && !url.hash && allowed.includes(url.pathname))
        view.verificationUri = url.href
    }
    catch {}
  }
  publishAuthOutput(view, content)
}

function publishAuthOutput(view: ChannelAuthentication, line: string): void {
  view.output = [view.output, line].filter(Boolean).join('\n').slice(-1024)
}

function createLineReader(task: Authentication) {
  const decoder = new StringDecoder('utf8')
  let pending = ''
  let discarded = false
  const allowedPaths = task.provider.authAllowedPaths ?? []
  const complete = () => {
    const line = [...stripVTControlCharacters(pending)].filter(char => char.charCodeAt(0) >= 32 || char === '\t').join('').trim()
    if (!discarded && /(?:dial tcp|connectex|connection|connect|i\/o|TLS handshake|request|context deadline).*(?:timed? out|timeout|deadline exceeded)|(?:timed? out|timeout).*(?:connect|request)/i.test(line))
      task.networkTimeout = true
    if (!discarded && line && !/token|password|authorization|secret|gh[pousr]_|github_pat_|glpat[-_]|Bearer\s|\b[\w=-]{40,}\b/i.test(line)) {
      const safe = line.replace(/https?:\/\/[^\s'"<>]+/gi, (raw) => {
        try {
          const url = new URL(raw)
          if (url.origin === task.origin && !url.username && !url.password && allowedPaths.includes(url.pathname))
            return `${url.origin}${url.pathname}`
        }
        catch {}
        return '[URL omitted]'
      })
      authorizeLine(task, safe)
    }
    pending = ''
    discarded = false
  }
  return {
    write(chunk: Buffer): void {
      const parts = decoder.write(chunk).split('\n')
      for (let index = 0; index < parts.length; index++) {
        if (!discarded) {
          if (pending.length + parts[index]!.length > 4096) {
            pending = ''
            discarded = true
          }
          else {
            pending += parts[index]!
          }
        }
        if (index < parts.length - 1)
          complete()
      }
    },
    end(): void {
      pending += decoder.end()
      complete()
    },
  }
}
