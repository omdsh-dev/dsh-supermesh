import type { Context } from '@deepseek-ai/cordis'
import type { ChannelId } from '@/channel/_shared/types'
import type { LatestRejectedTrigger } from '@/database/models/trigger-disposition'
import type { ChannelConnection, ChannelDrop, ChannelKind, ChannelView } from '@/service/channel.types'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { getServerContext } from 'dsh-h3/utils'
import {
  chatPlatformOf,
  getChatDriver,
  isChatChannelId,
  listDriverCapabilities,
  normalizeChatConfig,
  resolveGroupPolicy,
} from '@/channel/chat'
import { isDsBotAvailable, listDsBots, listMeshRooms } from '@/channel/ds-bot/driver'
import { meshRoomProject } from '@/channel/ds-bot/room'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { server } from '@/server'
import { chat } from '@/service/chat'
import { noreplyEmail } from '@/utils/git-identity'
import { defineService } from '@/utils/service'

const presets = [
  { id: 'github', name: 'GitHub' },
  { id: 'gitlab', name: 'GitLab' },
  { id: 'feishu', name: '飞书' },
  { id: 'qq', name: 'QQ' },
  { id: 'wechat', name: '微信' },
  { id: 'ds-bot', name: 'DS Bot' },
] as const

let writing: Promise<unknown> = Promise.resolve()

export const channel = defineService({
  async list(only?: ChannelId | string, mainAgentId?: string): Promise<ChannelView[]> {
    const [rows, accounts] = await Promise.all([db.channel.listAll(), db.channelAccount.listAll()])
    const presetIds = new Set<string>(presets.map(item => item.id))
    const customChatRows = rows.filter(row => !presetIds.has(row.id) && isChatChannelId(row.id))
    const allTargets: { id: string, kind: ChannelKind, name: string }[] = [
      ...presets.map(item => ({ id: item.id, kind: item.id as ChannelKind, name: item.name })),
      ...customChatRows.map((row) => {
        const kind = (row.kind && isChatChannelId(row.kind) ? row.kind : chatPlatformOf(row.id)) as ChannelKind
        return { id: row.id, kind, name: row.name }
      }),
    ]
    const selected = only ? allTargets.filter(item => item.id === only) : allTargets
    const views = await Promise.all(selected.map(async (target): Promise<ChannelView> => {
      const row = rows.find(item => item.id === target.id)
      const members = accounts
        .filter(account => account.channelId === target.id)
        .map(({ id, channelId, role, name, avatar, status, createdAt }) => ({ id, channelId, role, name, avatar, status, createdAt }))

      if (isChatChannelId(target.id)) {
        const platform = chatPlatformOf(target.id)!
        const native = platform === 'ds-bot'
        const mesh = native ? await channel.meshBot() : undefined
        const [credSummary, chatConfig, stored, rejected] = await Promise.all([
          mesh ?? chat.getCredentialsSummary(target.id),
          chat.loadConfig(target.id).catch(() => normalizeChatConfig(null)),
          native ? undefined : db.sourceState.find(target.id, 'configuration'),
          db.triggerDisposition.latestRejected(target.id),
        ])
        const knownRooms = !native && credSummary.hasCredential
          ? await chat.listKnownGroups(target.id).catch(() => [])
          : []
        const driverStatus = chat.statusOf(target.id)
        const driver = getChatDriver(target.id)
        const enabled = Boolean(row?.enabled) && (!mesh || mesh.hasCredential)
        const configured = mesh?.configured ?? (credSummary.hasCredential || members.length > 0 || Boolean(stored))
        const metadata = readMetadata(stored?.value)
        const isOnline = driverStatus.status === 'connected' || (!native && members.some(account => account.role === 'bot' && account.status === 'online'))
        const lastDrop = await dropOf(target.id, rejected)
        const chatAccounts = mesh
          ? members.filter(member => mesh.hasCredential && member.role === 'bot').map(member => ({ ...member, name: mesh.botName ?? member.name }))
          : members
        const meshRoomList = mesh?.dsBotAvailable && mesh.appId ? listMeshRooms(mesh.appId) : undefined
        const workspaceDirectories = meshRoomList?.length
          ? getServerContext<Context>(server).workspaceRegistry.list().map(item => item.path)
          : []
        const meshRooms = meshRoomList
          ? (await Promise.all(meshRoomList.map(async room => meshRoomProject(
              room.chatId,
              resolveGroupPolicy(chatConfig, room.chatId).defaultProjectId,
              workspaceDirectories,
            )))).flatMap(room => room ? [room] : [])
          : undefined
        return {
          id: target.id,
          kind: platform,
          category: 'chat',
          mainAgentId: row?.mainAgentId ?? DEFAULT_MAIN_AGENT_ID,
          name: row?.name ?? target.name,
          host: row?.host ?? null,
          enabled,
          createdAt: row?.createdAt ?? '',
          accounts: chatAccounts,
          configured,
          supported: true,
          hasCredential: credSummary.hasCredential,
          status: !configured || (mesh && !mesh.hasCredential) ? 'unconfigured' : !enabled ? 'disabled' : isOnline ? 'online' : 'offline',
          commitName: metadata.commitName,
          commitEmail: metadata.commitEmail,
          commitEmailSuggestion: '',
          providerId: native ? credSummary.appId : metadata.providerId || driverStatus.botId || credSummary.appId,
          lastDrop: mesh && lastDrop?.senderId !== `ds-bot:${mesh.appId}:user` && !lastDrop?.senderId?.startsWith(`ds-bot:${mesh.appId}:bot:`) ? null : lastDrop,
          capabilities: driver ? listDriverCapabilities(driver) : [],
          appId: credSummary.appId,
          ...(mesh ? { dsBotAvailable: mesh.dsBotAvailable } : {}),
          ...(meshRooms ? { meshRooms } : {}),
          ...(knownRooms.length > 0 ? { knownRooms } : {}),
          chatConfig,
          connectionStatus: mesh && !enabled ? 'disconnected' : driverStatus.status,
          connectionError: mesh && !enabled ? null : driverStatus.lastError ?? null,
        }
      }

      const forgeId = target.kind as 'github' | 'gitlab'
      const [hasCredential, stored, rejected] = await Promise.all([
        credentials().resolve(ref(forgeId)).then(async current => Boolean(current?.value?.trim() || (await credentials().resolve(legacyRef(forgeId)))?.value?.trim())),
        db.sourceState.find(forgeId, 'configuration'),
        db.triggerDisposition.latestRejected(forgeId),
      ])
      const enabled = Boolean(row?.enabled)
      const configured = hasCredential || members.length > 0 || Boolean(stored)
      const metadata = readMetadata(stored?.value)
      const bot = members.find(account => account.role === 'bot')
      const suggestion = bot ? noreplyEmail(forgeId, bot.name, metadata.providerId, row?.host ?? (forgeId === 'gitlab' ? 'https://gitlab.com' : 'https://github.com')) : ''
      return {
        id: target.id,
        kind: forgeId,
        category: 'forge',
        mainAgentId: null,
        name: row?.name ?? target.name,
        host: row?.host ?? (forgeId === 'gitlab' ? 'https://gitlab.com' : null),
        enabled,
        createdAt: row?.createdAt ?? '',
        accounts: members,
        configured,
        supported: true,
        hasCredential,
        status: !configured ? 'unconfigured' : !enabled ? 'disabled' : members.some(account => account.role === 'bot' && account.status === 'online') ? 'online' : 'offline',
        commitName: metadata.commitName,
        commitEmail: metadata.commitEmail,
        commitEmailSuggestion: suggestion,
        providerId: metadata.providerId,
        lastDrop: await dropOf(forgeId, rejected),
      }
    }))
    if (!mainAgentId)
      return views
    return views.filter(item => item.category === 'forge' || item.mainAgentId === mainAgentId)
  },
  async meshBot() {
    const stored = await db.sourceState.find('ds-bot', 'configuration')
    const metadata = readMetadata(stored?.value)
    const providerId = metadata.meshBot ? metadata.providerId : ''
    const dsBotAvailable = isDsBotAvailable()
    const bot = providerId && dsBotAvailable ? listDsBots().find(item => item.botId === providerId) : undefined
    const appId = dsBotAvailable ? bot?.botId ?? '' : providerId
    return { configured: Boolean(providerId), dsBotAvailable, appId, hasCredential: Boolean(appId), botName: bot?.botName }
  },
  serialize<T>(action: () => Promise<T>): Promise<T> {
    const operation = writing.then(action)
    writing = operation.then(() => undefined, () => undefined)
    return operation
  },
  connection(kind: ChannelKind): Promise<ChannelConnection> {
    return channel.serialize(async () => {
      const row = await db.channel.findById(kind)
      const token = isChatChannelId(kind) ? undefined : await channel.resolveCredential(kind)
      return Object.freeze({ host: row?.host ?? (kind === 'gitlab' ? 'https://gitlab.com' : null), token, enabled: Boolean(row?.enabled) })
    })
  },
  async resolveCredential(kind: ChannelKind): Promise<string | undefined> {
    if (isChatChannelId(kind))
      return undefined
    const stored = await credentials().resolve(ref(kind))
    if (stored?.value?.trim())
      return stored.value
    return (await credentials().resolve(legacyRef(kind)))?.value
  },
  async storeCredential(kind: 'github' | 'gitlab', token: string): Promise<string | undefined> {
    const previous = await credentials().resolve(ref(kind))
    await credentials().set(ref(kind), token)
    return previous?.value
  },
  async clearCredential(kind: 'github' | 'gitlab'): Promise<string | undefined> {
    const previous = await credentials().resolve(ref(kind))
    await credentials().unset(ref(kind))
    return previous?.value
  },
})

function credentials() {
  return getServerContext<Context>(server).credentials
}

function ref(kind: 'github' | 'gitlab') {
  return credentialRef(kind === 'github' ? 'SUPERMESH_GITHUB_TOKEN' : 'SUPERMESH_GITLAB_TOKEN')
}

function legacyRef(kind: 'github' | 'gitlab') {
  return credentialRef(kind === 'github' ? 'NEXUS_GITHUB_TOKEN' : 'NEXUS_GITLAB_TOKEN')
}

function readMetadata(raw: string | undefined): { commitName: string, commitEmail: string, providerId: string, meshBot?: boolean } {
  if (!raw)
    return { commitName: '', commitEmail: '', providerId: '' }
  const value: unknown = JSON.parse(raw)
  if (!value || typeof value !== 'object' || !('commitName' in value) || !('commitEmail' in value) || typeof value.commitName !== 'string' || typeof value.commitEmail !== 'string' || ('providerId' in value && value.providerId !== undefined && typeof value.providerId !== 'string'))
    throw new Error('invalid_channel_metadata')
  return {
    commitName: value.commitName,
    commitEmail: value.commitEmail,
    providerId: 'providerId' in value && typeof value.providerId === 'string' ? value.providerId : '',
    meshBot: 'meshBot' in value && value.meshBot === true,
  }
}

async function dropOf(channelId: string, rejected: LatestRejectedTrigger | undefined): Promise<ChannelDrop | null> {
  if (!rejected)
    return null
  let senderId: string | undefined
  if (isChatChannelId(channelId)) {
    const meta = await db.sourceState.find(channelId, `trigger_meta:${rejected.triggerId}`)
    if (meta) {
      try {
        const parsed: unknown = JSON.parse(meta.value)
        if (parsed && typeof parsed === 'object' && 'senderId' in parsed && typeof parsed.senderId === 'string' && parsed.senderId.trim())
          senderId = parsed.senderId.trim()
      }
      catch {}
    }
  }
  return {
    reason: rejected.outcome,
    actor: rejected.actorName?.trim() || 'unknown',
    ...(senderId ? { senderId } : {}),
    at: rejected.at,
  }
}
