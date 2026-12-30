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
import type {
  GitAccountSource,
  GitAuthDiagnostics,
  GitHostDefaultStatus,
  GitHubAccountPoolView,
  GitMergeIdentityMode,
  GitPoolAccount,
  GitTokenKind,
} from '@/types/git'
import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import process from 'node:process'
import { StringDecoder } from 'node:string_decoder'
import { promisify, stripVTControlCharacters } from 'node:util'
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
import { githubRateLimit } from '@/channel/git/github/rate-limit'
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
import { setting } from '@/service/setting'
import { shell } from '@/service/shell'
import { credentialLocation } from '@/utils/credential-location'
import { detectGitHubTokenKind, missingGithubScopes } from '@/utils/github-rate-limit'
import { removeTree } from '@/utils/remove-tree'
import { defineService } from '@/utils/service'

const execute = promisify(execFile)

interface Authentication {
  view: ChannelAuthentication
  provider: GitProvider
  controller: AbortController
  done: Promise<void>
  finishedAt?: number
  origin?: string
  networkTimeout?: boolean
}

interface StoredGitHubAccount {
  id: string
  login: string
  providerId: string
  source: GitAccountSource
  tokenKind: GitTokenKind
  oauthScopes: string | null
  commitName: string
  commitEmail: string
  credentialRef: string
  createdAt: string
  updatedAt: string
}

interface StoredGitHubPool {
  accounts: StoredGitHubAccount[]
  botAccountId: string | null
  monitorAccountId: string | null
  mergeMode: GitMergeIdentityMode
  mergeAccountId: string | null
}

export interface ResolvedGitRoleCredential {
  token?: string
  login?: string
  mode: GitMergeIdentityMode
  accountId?: string
}

export interface ProjectMonitorAccountResolution {
  accountId: string | null
  login: string | null
  source: 'project' | 'group' | 'global' | 'none'
  sourceProjectId?: string
  sourceProjectName?: string
}

const channels = new Map<GitPlatformId, GitChannelInstance>()
const lastCollectedAt = new Map<GitPlatformId, number>()
const authentications = new Map<string, Authentication>()
const activeAuths = new Map<string, Authentication>()
const AUTH_LIFETIME_MS = 10 * 60 * 1000
const HOST_DEFAULT_TTL_MS = 5 * 60 * 1000
const POOL_STATE_NAME = 'account_pool'
let cachedHostDefault: { at: number, status: GitHostDefaultStatus } | null = null
let hostDefaultProbe: Promise<GitHostDefaultStatus> | null = null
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

function poolCredentialRef(providerId: string): string {
  const safe = providerId.replace(/\W/g, '_') || 'default'
  return `SUPERMESH_GITHUB_ACCOUNT_${safe}`
}

async function resolveStoredRef(refName: string) {
  const ref = credentialRef(refName)
  const stored = await credentials().resolve(ref).catch(() => undefined)
  if (stored?.value.trim())
    return { ref, value: stored.value, source: stored.source }
  return { ref, value: undefined, source: stored?.source }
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

function parseStoredPool(raw: string | undefined): StoredGitHubPool | null {
  if (!raw)
    return null
  try {
    const parsed = JSON.parse(raw) as Partial<StoredGitHubPool>
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.accounts))
      return null
    const accounts: StoredGitHubAccount[] = parsed.accounts
      .filter((item): item is StoredGitHubAccount => Boolean(
        item
        && typeof item === 'object'
        && typeof item.id === 'string'
        && typeof item.login === 'string'
        && typeof item.credentialRef === 'string',
      ))
      .map(item => ({
        id: item.id,
        login: item.login,
        providerId: typeof item.providerId === 'string' ? item.providerId : '',
        source: item.source === 'device' || item.source === 'host_gh' ? item.source : 'token',
        tokenKind: item.tokenKind === 'oauth' || item.tokenKind === 'classic_pat' || item.tokenKind === 'fine_grained_pat' ? item.tokenKind : 'unknown',
        oauthScopes: typeof item.oauthScopes === 'string' ? item.oauthScopes : null,
        commitName: typeof item.commitName === 'string' ? item.commitName : item.login,
        commitEmail: typeof item.commitEmail === 'string' ? item.commitEmail : '',
        credentialRef: item.credentialRef,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : '',
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '',
      }))
    const mergeMode: GitMergeIdentityMode = parsed.mergeMode === 'account' || parsed.mergeMode === 'host_default' ? parsed.mergeMode : 'bot'
    return {
      accounts,
      botAccountId: typeof parsed.botAccountId === 'string' ? parsed.botAccountId : null,
      monitorAccountId: typeof parsed.monitorAccountId === 'string' ? parsed.monitorAccountId : null,
      mergeMode,
      mergeAccountId: typeof parsed.mergeAccountId === 'string' ? parsed.mergeAccountId : null,
    }
  }
  catch {
    return null
  }
}

async function loadGitHubPool(): Promise<StoredGitHubPool> {
  const [poolRow, configRow, scopeRow, accounts] = await Promise.all([
    db.sourceState.find('github', POOL_STATE_NAME),
    db.sourceState.find('github', 'configuration'),
    db.sourceState.find('github', 'token_scopes'),
    db.channelAccount.findByChannel('github'),
  ])
  const parsed = parseStoredPool(poolRow?.value)
  if (parsed && (parsed.accounts.length > 0 || !accounts.some(acc => acc.role === 'bot')))
    return parsed

  const bot = accounts.find(acc => acc.role === 'bot')
  const metadata = readMetadata(configRow?.value)
  if (bot) {
    const legacy = await resolveGitCredential(githubProvider).catch(() => ({ ref: credentialRef(githubProvider.credentialRef), stored: undefined }))
    const token = legacy.stored?.value
    const id = metadata.providerId ? `github:${metadata.providerId}` : `github:${bot.name.toLowerCase()}`
    const email = metadata.commitEmail || githubProvider.noreplyEmail(bot.name, metadata.providerId) || `${bot.name}@users.noreply.github.com`
    const hydrated: StoredGitHubAccount = {
      id,
      login: bot.name,
      providerId: metadata.providerId,
      source: 'token',
      tokenKind: detectGitHubTokenKind(token),
      oauthScopes: scopeRow?.value ?? null,
      commitName: metadata.commitName || bot.name,
      commitEmail: email,
      credentialRef: githubProvider.credentialRef,
      createdAt: bot.createdAt,
      updatedAt: bot.createdAt,
    }
    return {
      accounts: [hydrated],
      botAccountId: hydrated.id,
      monitorAccountId: null,
      mergeMode: parsed?.mergeMode ?? 'host_default',
      mergeAccountId: null,
    }
  }
  return {
    accounts: [],
    botAccountId: null,
    monitorAccountId: null,
    mergeMode: parsed?.mergeMode ?? 'host_default',
    mergeAccountId: null,
  }
}

async function saveGitHubPool(pool: StoredGitHubPool): Promise<void> {
  const nowIso = new Date().toISOString()
  await db
    .insertInto('channel')
    .values({
      id: 'github',
      kind: 'github',
      name: githubProvider.name,
      host: null,
      enabled: 0,
      mainAgentId: null,
      createdAt: nowIso,
    })
    .onConflict(oc => oc.column('id').doNothing())
    .execute()
  await db.sourceState.set('github', POOL_STATE_NAME, JSON.stringify(pool), nowIso)
}

async function resolvePoolAccountToken(account: StoredGitHubAccount): Promise<string | undefined> {
  if (account.credentialRef === githubProvider.credentialRef) {
    const primary = await resolveGitCredential(githubProvider).catch(() => undefined)
    return primary?.stored?.value.trim() || undefined
  }
  const direct = await resolveStoredRef(account.credentialRef)
  return direct.value?.trim() || undefined
}

async function migrateLegacyPoolCredentials(pool: StoredGitHubPool): Promise<StoredGitHubPool> {
  let changed = false
  const migratedAccounts = await Promise.all(pool.accounts.map(async (acc) => {
    if (acc.credentialRef !== githubProvider.credentialRef)
      return acc
    const token = await resolvePoolAccountToken(acc)
    const dedicatedRef = poolCredentialRef(acc.providerId || acc.login)
    if (token)
      await credentials().set(credentialRef(dedicatedRef), token)
    changed = true
    return { ...acc, credentialRef: dedicatedRef }
  }))
  return changed ? { ...pool, accounts: migratedAccounts } : pool
}

async function reconcileGitHubBotIdentity(providerId: string, login: string): Promise<void> {
  getOrCreateChannel('github').invalidateIdentity()
  githubRateLimit.reset()
  if (!providerId || !login)
    return
  const nowIso = new Date().toISOString()
  const rows = await db.sourceState.listByChannel('github').catch(() => [])
  for (const row of rows) {
    if (!row.name.endsWith(':verified_environment'))
      continue
    try {
      const parsed = JSON.parse(row.value) as Record<string, unknown>
      if (parsed && typeof parsed === 'object' && parsed.providerId !== providerId) {
        const next = { ...parsed, providerId, login }
        await db.sourceState.set('github', row.name, JSON.stringify(next), nowIso)
      }
    }
    catch {}
  }
}

async function probeHostDefaultGh(force = false): Promise<GitHostDefaultStatus> {
  if (!force && cachedHostDefault && Date.now() - cachedHostDefault.at < HOST_DEFAULT_TTL_MS)
    return cachedHostDefault.status
  if (!force && hostDefaultProbe)
    return hostDefaultProbe
  const task = (async (): Promise<GitHostDefaultStatus> => {
    const cli = await shell.hostDefaultCli('gh')
    if (!cli) {
      const status: GitHostDefaultStatus = {
        cliInstalled: false,
        cliVersion: null,
        authenticated: false,
        login: null,
        error: 'gh_missing',
      }
      cachedHostDefault = { at: Date.now(), status }
      return status
    }
    const env = shell.hostDefaultCommandEnvironment()
    const versionRaw = await execute(cli, ['--version'], { env, timeout: 5000, windowsHide: true })
      .then(res => res.stdout.split(/\r?\n/, 1)[0]?.trim() ?? null, () => null)
    const token = await execute(cli, ['auth', 'token', '--hostname', 'github.com'], { env, timeout: 5000, windowsHide: true })
      .then(res => res.stdout.trim(), () => '')
    if (!token) {
      const status: GitHostDefaultStatus = {
        cliInstalled: true,
        cliVersion: versionRaw,
        authenticated: false,
        login: null,
        error: 'not_logged_in',
      }
      cachedHostDefault = { at: Date.now(), status }
      return status
    }
    try {
      const identity = await verifyToken(githubProvider, new URL(githubProvider.defaultHost), token)
      const status: GitHostDefaultStatus = {
        cliInstalled: true,
        cliVersion: versionRaw,
        authenticated: true,
        login: identity.name,
        error: null,
      }
      cachedHostDefault = { at: Date.now(), status }
      return status
    }
    catch (error) {
      const status: GitHostDefaultStatus = {
        cliInstalled: true,
        cliVersion: versionRaw,
        authenticated: false,
        login: null,
        error: error instanceof Error ? error.message : 'channel_verification_failed',
      }
      cachedHostDefault = { at: Date.now(), status }
      return status
    }
  })().finally(() => {
    if (hostDefaultProbe === task)
      hostDefaultProbe = null
  })
  hostDefaultProbe = task
  return task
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
    if (id === 'github') {
      if (githubRateLimit.backoffRemainingMs() > 0) {
        const allProjects = await db.project.listEnabled()
        const hasProjectOverride = allProjects.some(proj => Boolean(proj.monitorEnabled && proj.monitorAccountId?.trim()))
        if (!hasProjectOverride)
          return null
      }
      const status = githubRateLimit.status(configuredIntervalSeconds)
      if (!pollDue(last, Math.max(status.effectiveIntervalSeconds, instance.pollIntervalSeconds())))
        return null
    }
    else {
      if (!pollDue(last, Math.max(configuredIntervalSeconds, instance.pollIntervalSeconds())))
        return null
      if (hasGitCapability(instance.provider.capabilities, 'poll_interval')) {
        const interval = pollInterval(configuredIntervalSeconds, await instance.pollInterval(signal))
        if (!pollDue(last, interval))
          return null
      }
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
    if (id === 'github') {
      const pool = await loadGitHubPool()
      const bot = pool.accounts.find(acc => acc.id === pool.botAccountId)
      if (bot) {
        const token = await resolvePoolAccountToken(bot)
        if (token)
          return token
      }
    }
    return (await resolveGitCredential(requireProvider(id))).stored?.value
  },
  async resolveCredentialForRole(
    id: GitPlatformId,
    role: 'bot' | 'monitor' | 'merge',
    overrideAccountId?: string | null,
  ): Promise<ResolvedGitRoleCredential> {
    if (id !== 'github') {
      const token = await git.resolveCredential(id)
      return { token, mode: 'bot' }
    }
    const pool = await loadGitHubPool()
    const botAccount = pool.accounts.find(acc => acc.id === pool.botAccountId)
    const resolveBot = async (): Promise<ResolvedGitRoleCredential> => {
      const token = botAccount ? await resolvePoolAccountToken(botAccount) : await git.resolveCredential('github')
      return { token, login: botAccount?.login, mode: 'bot', accountId: botAccount?.id }
    }
    if (role === 'bot')
      return resolveBot()
    if (role === 'monitor') {
      const preferredId = overrideAccountId?.trim() || pool.monitorAccountId
      if (preferredId) {
        const monitorAccount = pool.accounts.find(acc => acc.id === preferredId)
        if (monitorAccount) {
          const token = await resolvePoolAccountToken(monitorAccount)
          if (token)
            return { token, login: monitorAccount.login, mode: 'account', accountId: monitorAccount.id }
        }
      }
      return resolveBot()
    }
    if (pool.mergeMode === 'host_default')
      return { mode: 'host_default' }
    if (pool.mergeMode === 'account' && pool.mergeAccountId) {
      const mergeAccount = pool.accounts.find(acc => acc.id === pool.mergeAccountId)
      if (mergeAccount) {
        const token = await resolvePoolAccountToken(mergeAccount)
        if (token)
          return { token, login: mergeAccount.login, mode: 'account', accountId: mergeAccount.id }
      }
    }
    return resolveBot()
  },
  async resolveProjectMonitorAccount(projectId: string): Promise<ProjectMonitorAccountResolution> {
    const [pool, proj] = await Promise.all([loadGitHubPool(), db.project.findById(projectId)])
    const accountById = new Map(pool.accounts.map(acc => [acc.id, acc]))
    if (proj?.monitorAccountId?.trim()) {
      const own = accountById.get(proj.monitorAccountId.trim())
      if (own) {
        return {
          accountId: own.id,
          login: own.login,
          source: 'project',
          sourceProjectId: proj.id,
          sourceProjectName: proj.name,
        }
      }
    }
    if (proj && !proj.isGroup) {
      const repos = await db.repository.listByProject(proj.id)
      for (const repo of repos) {
        const groupIds = await db.repository.listGroupIds(repo.id)
        for (const groupId of groupIds) {
          const group = await db.project.findById(groupId)
          if (!group || !group.enabled || !group.monitorEnabled || !group.monitorAccountId?.trim())
            continue
          const inherited = accountById.get(group.monitorAccountId.trim())
          if (inherited) {
            return {
              accountId: inherited.id,
              login: inherited.login,
              source: 'group',
              sourceProjectId: group.id,
              sourceProjectName: group.name,
            }
          }
        }
      }
    }
    const globalAccount = (pool.monitorAccountId ? accountById.get(pool.monitorAccountId) : undefined)
      ?? (pool.botAccountId ? accountById.get(pool.botAccountId) : undefined)
    if (globalAccount) {
      return {
        accountId: globalAccount.id,
        login: globalAccount.login,
        source: 'global',
      }
    }
    return { accountId: null, login: null, source: 'none' }
  },
  async resolveCommitIdentity(remoteUrl: string | null): Promise<{ name: string, email: string } | null> {
    try {
      const resolved = remoteUrl ? await git.resolveForRemote(remoteUrl) : null
      const id: GitPlatformId = resolved?.provider.id ?? 'github'
      const [rows, accounts] = await Promise.all([db.channel.listAll(), db.channelAccount.listAll()])
      const view = await git.buildChannelView(id, rows, accounts)
      const botLogin = view.accounts.find(member => member.role === 'bot')?.name?.trim() ?? ''
      const name = view.commitName.trim() || botLogin
      const email = view.commitEmail.trim() || view.commitEmailSuggestion.trim()
      if (name && email)
        return { name, email }
      return null
    }
    catch {
      return null
    }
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
    const [credential, stored, rejected, scopeState, settings] = await Promise.all([
      resolveGitCredential(provider),
      db.sourceState.find(id, 'configuration'),
      db.triggerDisposition.latestRejected(id),
      id === 'github' ? db.sourceState.find(id, 'token_scopes') : Promise.resolve(undefined),
      setting.load().catch(() => null),
    ])
    const collectIntervalSeconds = settings?.collectIntervalSeconds ?? 120
    const hasCredential = Boolean(credential.stored?.value.trim())
    const enabled = Boolean(row?.enabled)
    const configured = hasCredential || members.length > 0 || Boolean(stored)
    const metadata = readMetadata(stored?.value)
    const bot = members.find(account => account.role === 'bot')
    const defaultHost = hasGitCapability(provider.capabilities, 'custom_host') ? provider.defaultHost : null
    const suggestion = bot ? provider.noreplyEmail(bot.name, metadata.providerId, row?.host ?? provider.defaultHost) : ''
    const tokenKind = id === 'github' ? detectGitHubTokenKind(credential.stored?.value) : 'unknown'
    const missingScopes = id === 'github' && hasCredential ? missingGithubScopes(scopeState?.value, tokenKind) : []
    const lastDrop: ChannelDrop | null = rejected
      ? { reason: rejected.outcome, actor: rejected.actorName?.trim() || 'unknown', at: rejected.at }
      : null

    let githubPool: GitHubAccountPoolView | undefined
    if (id === 'github') {
      const pool = await loadGitHubPool()
      const poolAccounts: GitPoolAccount[] = await Promise.all(pool.accounts.map(async (acc) => {
        const storedToken = await resolvePoolAccountToken(acc)
        const resolvedKind = acc.tokenKind !== 'unknown' ? acc.tokenKind : detectGitHubTokenKind(storedToken)
        const emailSuggestion = githubProvider.noreplyEmail(acc.login, acc.providerId) || `${acc.login}@users.noreply.github.com`
        return {
          id: acc.id,
          login: acc.login,
          providerId: acc.providerId,
          source: acc.source,
          tokenKind: resolvedKind,
          oauthScopes: acc.oauthScopes,
          missingScopes: storedToken ? missingGithubScopes(acc.oauthScopes, resolvedKind) : [],
          commitName: acc.commitName,
          commitEmail: acc.commitEmail,
          commitEmailSuggestion: emailSuggestion,
          credentialRef: acc.credentialRef,
          hasCredential: Boolean(storedToken),
          createdAt: acc.createdAt,
          updatedAt: acc.updatedAt,
        }
      }))
      if (!cachedHostDefault && !hostDefaultProbe)
        void probeHostDefaultGh(false).catch(() => undefined)
      githubPool = {
        accounts: poolAccounts,
        botAccountId: pool.botAccountId,
        monitorAccountId: pool.monitorAccountId,
        mergeMode: pool.mergeMode,
        mergeAccountId: pool.mergeAccountId,
        hostDefault: cachedHostDefault?.status ?? null,
        rateLimit: githubRateLimit.status(collectIntervalSeconds),
      }
    }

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
      collectIntervalSeconds,
      ...(githubPool ? { githubPool } : {}),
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
  async importHostAccount(id: GitPlatformId): Promise<{ channel: ChannelView, account: { id: string, login: string } }> {
    if (id !== 'github')
      throw new TypeError('channel_unsupported')
    const result = await serialize(async () => {
      const cli = await shell.hostDefaultCli('gh')
      if (!cli)
        throw new Error('gh_missing')
      const env = shell.hostDefaultCommandEnvironment()
      const token = await execute(cli, ['auth', 'token', '--hostname', 'github.com'], { env, timeout: 10000, windowsHide: true })
        .then(res => res.stdout.trim(), () => '')
      if (!token)
        throw new Error('host_gh_not_logged_in')
      const view = await saveConfiguration('github', { token }, 'host_gh')
      const botId = view.githubPool?.botAccountId ?? ''
      const botLogin = view.accounts.find(acc => acc.role === 'bot')?.name ?? ''
      return { channel: view, account: { id: botId, login: botLogin } }
    })
    await shell.refresh()
    void probeHostDefaultGh(true).catch(() => undefined)
    return result
  },
  async removePoolAccount(id: GitPlatformId, accountId: string): Promise<ChannelView> {
    if (id !== 'github')
      throw new TypeError('channel_unsupported')
    const view = await serialize(async () => {
      const pool = await loadGitHubPool()
      const target = pool.accounts.find(acc => acc.id === accountId)
      if (!target)
        throw new TypeError('account_not_found')
      const remaining = pool.accounts.filter(acc => acc.id !== accountId)
      const nextMonitor = pool.monitorAccountId === accountId ? null : pool.monitorAccountId
      let nextMergeMode = pool.mergeMode
      let nextMergeAccount = pool.mergeAccountId
      if (nextMergeAccount === accountId) {
        nextMergeAccount = null
        if (nextMergeMode === 'account')
          nextMergeMode = 'bot'
      }
      let promoted: StoredGitHubAccount | undefined
      if (pool.botAccountId === accountId && remaining.length > 0) {
        for (const candidate of remaining) {
          if (await resolvePoolAccountToken(candidate)) {
            promoted = candidate
            break
          }
        }
        if (!promoted)
          throw new TypeError('channel_account_required')
      }
      if (target.credentialRef !== githubProvider.credentialRef)
        await credentials().unset(credentialRef(target.credentialRef)).catch(() => undefined)
      if (remaining.length === 0) {
        await saveGitHubPool({
          accounts: [],
          botAccountId: null,
          monitorAccountId: null,
          mergeMode: nextMergeMode === 'account' ? 'bot' : nextMergeMode,
          mergeAccountId: null,
        })
        getOrCreateChannel('github').invalidateIdentity()
        githubRateLimit.reset()
        return clearConfigurationCredentials('github')
      }
      const nextBotId = pool.botAccountId === accountId ? promoted!.id : pool.botAccountId
      const nextPool: StoredGitHubPool = {
        accounts: remaining,
        botAccountId: nextBotId,
        monitorAccountId: nextMonitor,
        mergeMode: nextMergeMode,
        mergeAccountId: nextMergeAccount,
      }
      await saveGitHubPool(nextPool)
      if (pool.botAccountId === accountId && promoted)
        await activateGitHubBotAccount(promoted)
      else if (pool.monitorAccountId === accountId)
        githubRateLimit.reset('monitor')
      return currentView('github')
    })
    await shell.refresh()
    return view
  },
  async diagnoseAuth(id: GitPlatformId): Promise<GitAuthDiagnostics> {
    if (id !== 'github')
      throw new TypeError('channel_unsupported')
    const hostDefault = await probeHostDefaultGh(true)
    const probeUrl = new URL('https://api.github.com/rate_limit')
    const env = await channelProxyEnvironment(probeUrl, process.env)
    const proxyConfigured = Boolean(env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy)
    const dispatcher = await createRouteDispatcher({ get: name => env[name] === undefined ? undefined : { value: env[name] } }, { allowH2: false })
    let proxyReachable = false
    let proxyError: string | null = null
    try {
      const response = await fetch(probeUrl, {
        dispatcher,
        method: 'HEAD',
        headers: { 'user-agent': 'dsh-supermesh' },
        signal: AbortSignal.timeout(5000),
        redirect: 'error',
      })
      await response.body?.cancel()
      proxyReachable = response.status < 500
      if (!proxyReachable)
        proxyError = `HTTP ${response.status}`
    }
    catch (error) {
      proxyReachable = false
      proxyError = error instanceof Error ? error.message : String(error)
    }
    finally {
      await dispatcher.close()
    }
    return {
      cliInstalled: hostDefault.cliInstalled,
      cliVersion: hostDefault.cliVersion,
      proxyConfigured,
      proxyReachable,
      proxyError,
      hostDefault,
    }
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

async function activateGitHubBotAccount(account: StoredGitHubAccount, enabledOverride?: boolean): Promise<void> {
  const token = await resolvePoolAccountToken(account)
  if (!token)
    throw new TypeError('channel_account_required')
  await git.storeCredential('github', token)
  const current = await db.channel.findById('github')
  const enabled = enabledOverride ?? Boolean(current?.enabled ?? true)
  await db.channel.saveConfiguration(
    'github',
    current?.name ?? githubProvider.name,
    null,
    enabled,
    { commitName: account.commitName, commitEmail: account.commitEmail, providerId: account.providerId },
    { name: account.login, avatar: null, providerId: account.providerId },
  )
  if (account.oauthScopes !== null)
    await db.sourceState.set('github', 'token_scopes', account.oauthScopes, new Date().toISOString()).catch(() => undefined)
  else
    await db.sourceState.remove('github', 'token_scopes').catch(() => undefined)
  await reconcileGitHubBotIdentity(account.providerId, account.login)
}

async function clearConfigurationCredentials(id: GitPlatformId): Promise<ChannelView> {
  requireProvider(id)
  if (id === 'github') {
    const pool = await loadGitHubPool()
    for (const acc of pool.accounts) {
      if (acc.credentialRef !== githubProvider.credentialRef)
        await credentials().unset(credentialRef(acc.credentialRef)).catch(() => undefined)
    }
    await saveGitHubPool({
      accounts: [],
      botAccountId: null,
      monitorAccountId: null,
      mergeMode: pool.mergeMode === 'host_default' ? 'host_default' : 'bot',
      mergeAccountId: null,
    })
  }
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

const ALLOWED_GIT_PATCH_KEYS = new Set([
  'host',
  'enabled',
  'commitName',
  'commitEmail',
  'token',
  'accountId',
  'botAccountId',
  'monitorAccountId',
  'mergeMode',
  'mergeAccountId',
  'collectIntervalSeconds',
])

async function saveConfiguration(id: GitPlatformId, patch: ChannelConfiguration, tokenSource: GitAccountSource = 'token'): Promise<ChannelView> {
  const provider = requireProvider(id)
  if (
    !patch
    || typeof patch !== 'object'
    || Array.isArray(patch)
    || Object.keys(patch).some(key => !ALLOWED_GIT_PATCH_KEYS.has(key))
    || (patch.enabled !== undefined && typeof patch.enabled !== 'boolean')
    || (patch.collectIntervalSeconds !== undefined && (typeof patch.collectIntervalSeconds !== 'number' || !Number.isInteger(patch.collectIntervalSeconds) || patch.collectIntervalSeconds < 60 || patch.collectIntervalSeconds > 3600))
    || (patch.mergeMode !== undefined && !['bot', 'account', 'host_default'].includes(patch.mergeMode))
    || (patch.botAccountId !== undefined && patch.botAccountId !== null && typeof patch.botAccountId !== 'string')
    || (patch.monitorAccountId !== undefined && patch.monitorAccountId !== null && typeof patch.monitorAccountId !== 'string')
    || (patch.mergeAccountId !== undefined && patch.mergeAccountId !== null && typeof patch.mergeAccountId !== 'string')
    || ['host', 'commitName', 'commitEmail', 'token', 'accountId'].some(key => patch[key as keyof ChannelConfiguration] !== undefined && typeof patch[key as keyof ChannelConfiguration] !== 'string')
  ) {
    throw new TypeError('invalid_channel_config')
  }
  if (patch.token !== undefined && (!patch.token.trim() || patch.token.length > 8192 || /[\r\n]/.test(patch.token)))
    throw new TypeError('invalid_channel_token')
  if ((patch.commitName?.length ?? 0) > 200 || (patch.commitEmail?.length ?? 0) > 254 || /[\r\n]/.test((patch.commitName ?? '') + (patch.commitEmail ?? '')) || (patch.commitEmail && !/^[^\s@]+@[^\s@][^\s.@]*\.[^\s@]+$/.test(patch.commitEmail.trim())))
    throw new TypeError('invalid_commit_identity')

  const hasOnlyCollectInterval = Object.keys(patch).every(key => key === 'collectIntervalSeconds')
  if (hasOnlyCollectInterval) {
    if (patch.collectIntervalSeconds !== undefined)
      await setting.save({ collectIntervalSeconds: patch.collectIntervalSeconds })
    return currentView(id)
  }

  let initialPool: StoredGitHubPool | undefined
  if (id === 'github') {
    initialPool = await loadGitHubPool()
    const hasPoolRoleOnly = patch.token === undefined
      && patch.enabled === undefined
      && patch.commitName === undefined
      && patch.commitEmail === undefined
      && (patch.botAccountId !== undefined || patch.monitorAccountId !== undefined || patch.mergeMode !== undefined || patch.mergeAccountId !== undefined)

    if (hasPoolRoleOnly || patch.botAccountId !== undefined || patch.monitorAccountId !== undefined || patch.mergeMode !== undefined || patch.mergeAccountId !== undefined) {
      const migrated = await migrateLegacyPoolCredentials(initialPool)
      const next: StoredGitHubPool = { ...migrated, accounts: [...migrated.accounts] }
      let switchedBot: StoredGitHubAccount | undefined
      if (patch.botAccountId !== undefined) {
        if (patch.botAccountId === null)
          throw new TypeError('channel_account_required')
        const target = next.accounts.find(acc => acc.id === patch.botAccountId)
        if (!target || !(await resolvePoolAccountToken(target)))
          throw new TypeError('channel_account_required')
        next.botAccountId = target.id
        switchedBot = target
      }
      if (patch.monitorAccountId !== undefined) {
        if (patch.monitorAccountId !== null && !next.accounts.some(acc => acc.id === patch.monitorAccountId))
          throw new TypeError('invalid_channel_config')
        next.monitorAccountId = patch.monitorAccountId
      }
      if (patch.mergeMode !== undefined) {
        next.mergeMode = patch.mergeMode
        if (patch.mergeMode !== 'account')
          next.mergeAccountId = null
      }
      if (patch.mergeAccountId !== undefined) {
        if (patch.mergeAccountId !== null && !next.accounts.some(acc => acc.id === patch.mergeAccountId))
          throw new TypeError('invalid_channel_config')
        next.mergeAccountId = patch.mergeAccountId
        if (patch.mergeAccountId !== null && patch.mergeMode === undefined)
          next.mergeMode = 'account'
      }
      if (hasPoolRoleOnly) {
        if (switchedBot)
          await activateGitHubBotAccount(switchedBot, patch.enabled)
        else if (patch.monitorAccountId !== undefined && patch.monitorAccountId !== initialPool.monitorAccountId)
          githubRateLimit.reset('monitor')
        await saveGitHubPool(next)
        if (patch.collectIntervalSeconds !== undefined)
          await setting.save({ collectIntervalSeconds: patch.collectIntervalSeconds })
        return currentView('github')
      }
      initialPool = next
    }
  }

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
  const isDifferentAccount = Boolean(account && current.providerId && account.providerId !== current.providerId)
  const matchedPoolEntry = id === 'github' && account && initialPool
    ? initialPool.accounts.find(item => item.id === `github:${account.providerId}` || item.login.toLowerCase() === account.name.toLowerCase())
    : undefined
  const fallbackName = isDifferentAccount ? (matchedPoolEntry?.commitName || login) : current.commitName.trim()
  const fallbackEmail = isDifferentAccount ? (matchedPoolEntry?.commitEmail || '') : current.commitEmail.trim()
  const requestedName = patch.commitName !== undefined ? patch.commitName.trim() : fallbackName
  const commitName = requestedName || login
  const requested = patch.commitEmail !== undefined ? patch.commitEmail.trim() : fallbackEmail
  const commitEmail = requested || provider.noreplyEmail(login, providerId, url.origin) || (login ? `${login}@users.noreply.${url.hostname}` : '')

  if (id === 'github' && initialPool)
    initialPool = await migrateLegacyPoolCredentials(initialPool)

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
    if (id === 'github') {
      const pool = initialPool ?? await loadGitHubPool()
      const nowIso = new Date().toISOString()
      if (account && token) {
        const accountId = `github:${account.providerId}`
        const accountCredRef = poolCredentialRef(account.providerId)
        await credentials().set(credentialRef(accountCredRef), token)
        const existingIndex = pool.accounts.findIndex(item => item.id === accountId || item.login.toLowerCase() === account.name.toLowerCase())
        const existingAccount = existingIndex >= 0 ? pool.accounts[existingIndex] : undefined
        const updatedEntry: StoredGitHubAccount = {
          id: accountId,
          login: account.name,
          providerId: account.providerId,
          source: tokenSource,
          tokenKind: detectGitHubTokenKind(token),
          oauthScopes: account.oauthScopes ?? null,
          commitName,
          commitEmail,
          credentialRef: accountCredRef,
          createdAt: existingAccount?.createdAt || nowIso,
          updatedAt: nowIso,
        }
        const accountsNext = [...pool.accounts]
        if (existingIndex >= 0)
          accountsNext[existingIndex] = updatedEntry
        else
          accountsNext.push(updatedEntry)
        const oldId = existingAccount?.id
        const remap = (value: string | null): string | null => oldId && value === oldId ? updatedEntry.id : value
        await saveGitHubPool({
          ...pool,
          accounts: accountsNext,
          botAccountId: updatedEntry.id,
          monitorAccountId: remap(pool.monitorAccountId),
          mergeAccountId: remap(pool.mergeAccountId),
        })
        if (account.oauthScopes !== undefined && account.oauthScopes !== null)
          await db.sourceState.set('github', 'token_scopes', account.oauthScopes, nowIso).catch(() => undefined)
        else
          await db.sourceState.remove('github', 'token_scopes').catch(() => undefined)
        if (isDifferentAccount || pool.botAccountId !== updatedEntry.id)
          await reconcileGitHubBotIdentity(account.providerId, account.name)
      }
      else if (patch.commitName !== undefined || patch.commitEmail !== undefined) {
        const targetId = patch.accountId ?? pool.botAccountId
        const idx = pool.accounts.findIndex(item => item.id === targetId)
        if (idx >= 0) {
          const accountsNext = [...pool.accounts]
          accountsNext[idx] = {
            ...accountsNext[idx]!,
            commitName,
            commitEmail,
            updatedAt: nowIso,
          }
          await saveGitHubPool({ ...pool, accounts: accountsNext })
        }
      }
    }
    if (patch.collectIntervalSeconds !== undefined)
      await setting.save({ collectIntervalSeconds: patch.collectIntervalSeconds })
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
    const saved = await serialize(() => saveConfiguration(
      provider.id,
      {
        token,
        ...(hasGitCapability(provider.capabilities, 'custom_host') ? { host: task.origin } : {}),
      },
      'device',
    )).then(async (view) => {
      await shell.refresh()
      return view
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
