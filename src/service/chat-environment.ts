import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-llm/types'
import type {
  ChatEnvironmentBot,
  ChatEnvironmentCatalog,
  ChatEnvironmentChannel,
  ChatEnvironmentDsBot,
  ChatEnvironmentGroup,
  ChatEnvironmentIdentity,
  ChatEnvironmentMember,
  ChatEnvironmentTarget,
} from '@/service/chat-environment.types'
import type { MessagingChannelId } from '@/types/chat'
import { createHash } from 'node:crypto'
import { isAbsolute, relative } from 'node:path'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { extractBotScopeAndId, isBotChannelId, listBotChannelIds, sanitizeDsBotConfig } from '@/channel/bot'
import { listChatRoomMetas } from '@/channel/chat/archive'
import { extractChatScopeAndId, normalizeChatConfig } from '@/channel/chat/config'
import { isChatChannelId, listChatChannelIds } from '@/channel/chat/registry'
import { db } from '@/database'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { formatChannelName, sanitizeChatTitle } from '@/utils/display'
import { defineService } from '@/utils/service'

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    'supermesh-chat-environment': {
      kind: 'supermesh-chat-environment'
      mode: 'snapshot' | 'diff'
      revision: number
    }
  }
}

const CHAT_ORDER: readonly MessagingChannelId[] = ['ds-bot', 'qq', 'feishu', 'wechat']

interface FullGroup extends ChatEnvironmentGroup {
  key: string
  projectIds: Set<string>
  threadIds: Set<string>
  directories: string[]
  defaultProjectId?: string
  members: ChatEnvironmentMember[] | null
}

interface FullBot extends ChatEnvironmentBot {
  memberGroupKeys: Set<string>
}

interface FullDsBot {
  self: string | null
  admin: string | null
  bots: Map<string, FullBot> | null
  groups: Map<string, FullGroup> | null
  unavailable?: boolean
}

interface FullChannel {
  id: MessagingChannelId
  name: string
  enabled: boolean
  privateOnly: boolean
  dsBot?: FullDsBot
  groups?: Map<string, FullGroup> | null
}

interface FullEnvironment {
  channels: FullChannel[]
}

interface SessionState {
  identityKey: string
  revision: number
  signature: string
  catalog: ChatEnvironmentCatalog
}

const sessionStates = new Map<string, SessionState>()
const workerContexts = new Map<string, { text: string, dispose?: () => void }>()
let fullEnvironment: FullEnvironment | undefined
let fullSignature = ''
let revision = 0
let refreshing: Promise<FullEnvironment> | undefined

function groupKey(channelId: MessagingChannelId, chatId: string): string {
  return `${channelId}:${chatId}`
}

function targetHandle(channelId: MessagingChannelId, type: 'bot' | 'group', id: string): string {
  return `tgt_${type}_${createHash('sha256').update(`${channelId}:${type}:${id}`).digest('hex').slice(0, 12)}`
}

function makeTarget(channelId: MessagingChannelId, type: 'bot' | 'group', id: string, name: string, unavailable = false): ChatEnvironmentTarget {
  return {
    target: targetHandle(channelId, type, id),
    channelId,
    targetType: type,
    targetId: id,
    name,
    ...(unavailable ? { unavailable: true } : {}),
  }
}

function identityKey(identity: ChatEnvironmentIdentity): string {
  return [identity.role, identity.mainAgentId ?? '', identity.projectId ?? '', identity.ticketId ?? ''].join(':')
}

async function readChatConfig(id: MessagingChannelId) {
  if (isBotChannelId(id)) {
    return bot.loadConfig(id).catch(() => sanitizeDsBotConfig(normalizeChatConfig(null)))
  }
  return chat.loadConfig(id).catch(() => normalizeChatConfig(null))
}

function isGeneratedGroupTitle(channelId: MessagingChannelId, value: string | undefined): boolean {
  if (!value)
    return false
  const trimmed = value.trim()
  const label = formatChannelName(channelId)
  return !trimmed || trimmed === label || new RegExp(`^(?:${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})群聊(?:[：:]|$)`).test(trimmed)
}

function groupName(value: string | undefined, channelId: MessagingChannelId): string | undefined {
  if (!value)
    return
  const clean = sanitizeChatTitle(value)
  if (!clean || isGeneratedGroupTitle(channelId, clean))
    return
  return clean
}

export type InternalRole = 'reception' | 'orchestrator' | 'manager' | 'worker'

const INTERNAL_ROLE_ALIASES: ReadonlyMap<string, InternalRole> = new Map([
  ['reception', 'reception'],
  ['前台', 'reception'],
  ['前台接待', 'reception'],
  ['orchestrator', 'orchestrator'],
  ['主编排', 'orchestrator'],
  ['后台主编排', 'orchestrator'],
  ['manager', 'manager'],
  ['项目编排', 'manager'],
  ['worker', 'worker'],
  ['执行会话', 'worker'],
])

export function internalRoleOf(value: string): InternalRole | undefined {
  return INTERNAL_ROLE_ALIASES.get(value.trim().toLowerCase())
}

function botLabel(bot: Pick<ChatEnvironmentBot, 'name' | 'self'>): string {
  return `${bot.name}${bot.self ? ' (self)' : ''}`
}

function describeBot(bot: ChatEnvironmentBot): string {
  return `${botLabel(bot)} target: ${bot.target}`
}

async function buildFullEnvironment(): Promise<FullEnvironment> {
  const [rows, projects, mesh] = await Promise.all([db.channel.listAll(), db.project.listEnabled(), bot.meshBot()])
  const repositories = await db.repository.listByProjectIds(projects.map(project => project.id))
  const channelIds = [...new Set<MessagingChannelId>([...CHAT_ORDER, ...listBotChannelIds(), ...listChatChannelIds()])]
  const channels: FullChannel[] = []
  const threadsByChannel = new Map<MessagingChannelId, Awaited<ReturnType<typeof db.thread.listByChannel>>>()
  const configs = new Map<MessagingChannelId, Awaited<ReturnType<typeof readChatConfig>>>()
  await Promise.all(channelIds.map(async (id) => {
    const [threads, config] = await Promise.all([db.thread.listByChannel(id), readChatConfig(id)])
    threadsByChannel.set(id, threads)
    configs.set(id, config)
  }))

  for (const id of channelIds) {
    const row = rows.find(item => item.id === id)
    const config = configs.get(id)!
    const threads = threadsByChannel.get(id) ?? []
    const isBot = isBotChannelId(id)
    const privateOnly = isChatChannelId(id) && chat.isPrivateChannel(id)
    const enabled = Boolean(row?.enabled) && (!isBot || mesh.configured)
    const channel: FullChannel = {
      id,
      name: row?.name ?? formatChannelName(id),
      enabled,
      privateOnly,
    }
    if (isBot) {
      if (!enabled) {
        channel.dsBot = { self: null, admin: null, bots: new Map(), groups: new Map() }
      }
      else {
        const botId = mesh.appId || (!mesh.configured ? bot.listBots()[0]?.botId : undefined)
        const directory = botId ? bot.readDirectory(botId) : undefined
        if (!directory) {
          channel.dsBot = { self: null, admin: null, bots: null, groups: null, unavailable: true }
        }
        else {
          const bots = new Map<string, FullBot>()
          for (const entry of directory.bots) {
            bots.set(entry.id, {
              ...makeTarget(id, 'bot', entry.id, entry.name),
              targetType: 'bot',
              id: entry.id,
              name: entry.name,
              ...(entry.role ? { role: entry.role } : {}),
              self: entry.self,
              memberGroupKeys: new Set(),
            })
          }
          const groups = new Map<string, FullGroup>()
          for (const group of directory.groups) {
            const key = groupKey(id, group.chatId)
            const target = makeTarget(id, 'group', group.chatId, group.name)
            const members = group.members.map(member => ({
              id: member.id,
              name: member.name,
              ...(member.role ? { role: member.role } : {}),
              self: member.self,
              admin: member.admin,
            }))
            for (const member of members)
              bots.get(member.id)?.memberGroupKeys.add(key)
            groups.set(key, {
              ...target,
              targetType: 'group',
              chatId: group.chatId,
              roomId: group.roomId,
              ...(group.adminId !== undefined ? { adminId: group.adminId } : {}),
              ...(group.adminName !== undefined ? { adminName: group.adminName } : {}),
              members,
              rosterComplete: group.rosterComplete,
              key,
              projectIds: new Set(),
              threadIds: new Set(),
              directories: group.directories,
            })
          }
          channel.dsBot = {
            self: directory.self.name,
            admin: directory.adminName ?? null,
            bots,
            groups,
          }
        }
      }
    }
    else {
      const groups = new Map<string, FullGroup>()
      if (!privateOnly) {
        const names = new Map<string, string | undefined>()
        const defaults = new Map<string, string>()
        for (const group of config.groups) {
          const chatId = group.chatId.trim()
          if (!chatId)
            continue
          names.set(chatId, groupName(group.name, id))
          if (group.defaultProjectId)
            defaults.set(chatId, group.defaultProjectId)
        }
        for (const meta of await listChatRoomMetas(id)) {
          if (meta.scope !== 'group')
            continue
          const clean = groupName(meta.title, id)
          if (clean && !names.get(meta.chatId))
            names.set(meta.chatId, clean)
          else if (!names.has(meta.chatId))
            names.set(meta.chatId, undefined)
        }
        for (const thread of threads) {
          if (thread.kind !== 'chat')
            continue
          const { scope, chatId } = extractChatScopeAndId(id, thread.refId)
          if (scope !== 'group')
            continue
          const clean = groupName(thread.title, id)
          if (clean && !names.get(chatId))
            names.set(chatId, clean)
          else if (!names.has(chatId))
            names.set(chatId, undefined)
        }
        for (const [chatId, name] of names) {
          const key = groupKey(id, chatId)
          const unavailable = !name
          groups.set(key, {
            ...makeTarget(id, 'group', chatId, name ?? 'unavailable', unavailable),
            targetType: 'group',
            chatId,
            name: name ?? 'unavailable',
            ...(unavailable ? { unavailable: true } : {}),
            key,
            projectIds: new Set(),
            threadIds: new Set(),
            directories: [],
            ...(defaults.has(chatId) ? { defaultProjectId: defaults.get(chatId) } : {}),
            members: null,
          })
        }
      }
      channel.groups = groups
    }
    channels.push(channel)
  }

  const allChatThreads = channels.flatMap(channel => (threadsByChannel.get(channel.id) ?? []).filter(thread => thread.kind === 'chat'))
  const linksByThread = new Map<string, Awaited<ReturnType<typeof db.ticketThread.listByThread>>>()
  await Promise.all(allChatThreads.map(async (thread) => {
    linksByThread.set(thread.id, await db.ticketThread.listByThread(thread.id))
  }))
  const ticketIds = [...new Set([...linksByThread.values()].flat().map(link => link.ticketId))]
  const ticketRows = await Promise.all(ticketIds.map(id => db.ticket.findById(id)))
  const ticketProject = new Map<string, string>()
  for (const ticket of ticketRows) {
    if (ticket)
      ticketProject.set(ticket.id, ticket.projectId)
  }

  for (const channel of channels) {
    const groups = channel.dsBot?.groups ?? channel.groups
    if (!groups)
      continue
    const config = configs.get(channel.id)!
    for (const group of groups.values()) {
      if (group.defaultProjectId)
        group.projectIds.add(group.defaultProjectId)
      if (isBotChannelId(channel.id) && group.directories.length) {
        for (const repo of repositories) {
          if (repo.enabled && isAbsolute(repo.directory) && group.directories.some(dir => isAbsolute(dir) && relative(dir, repo.directory) === ''))
            group.projectIds.add(repo.projectId)
        }
      }
      for (const thread of allChatThreads) {
        if (thread.channelId !== channel.id)
          continue
        const { scope, chatId } = isBotChannelId(channel.id)
          ? extractBotScopeAndId(channel.id, thread.refId)
          : extractChatScopeAndId(channel.id, thread.refId)
        if (scope !== 'group' || chatId !== group.chatId)
          continue
        group.threadIds.add(thread.id)
        if (thread.projectId)
          group.projectIds.add(thread.projectId)
        for (const link of linksByThread.get(thread.id) ?? []) {
          const projectId = ticketProject.get(link.ticketId)
          if (projectId)
            group.projectIds.add(projectId)
        }
      }
      const override = config.groups.find(item => item.chatId === group.chatId)
      if (override?.defaultProjectId)
        group.projectIds.add(override.defaultProjectId)
    }
  }

  return { channels }
}

function fullSignatureOf(environment: FullEnvironment): string {
  return JSON.stringify(environment.channels.map(channel => ({
    id: channel.id,
    name: channel.name,
    enabled: channel.enabled,
    privateOnly: channel.privateOnly,
    dsBot: channel.dsBot && {
      self: channel.dsBot.self,
      admin: channel.dsBot.admin,
      unavailable: channel.dsBot.unavailable ?? false,
      bots: channel.dsBot.bots && [...channel.dsBot.bots.values()].map(bot => [bot.id, bot.name, bot.role ?? '', bot.self, bot.target]),
      groups: channel.dsBot.groups && [...channel.dsBot.groups.values()].map(group => [
        group.key,
        group.name,
        group.target,
        group.unavailable ?? false,
        group.adminId ?? '',
        group.adminName ?? '',
        group.rosterComplete ?? true,
        (group.members ?? []).map(member => [member.id, member.name, member.role ?? '', member.self, member.admin]),
        [...group.projectIds].sort(),
        [...group.threadIds].sort(),
        group.defaultProjectId ?? '',
      ]),
    },
    groups: channel.groups && [...channel.groups.values()].map(group => [
      group.key,
      group.name,
      group.target,
      group.unavailable ?? false,
      [...group.projectIds].sort(),
      [...group.threadIds].sort(),
      group.defaultProjectId ?? '',
    ]),
  })))
}

async function refreshFull(): Promise<FullEnvironment> {
  if (refreshing)
    return refreshing
  refreshing = (async () => {
    const next = await buildFullEnvironment()
    const signature = fullSignatureOf(next)
    if (!fullEnvironment) {
      fullEnvironment = next
      fullSignature = signature
      revision = Math.max(revision, 1)
    }
    else if (signature !== fullSignature) {
      fullEnvironment = next
      fullSignature = signature
      revision++
    }
    return fullEnvironment
  })().finally(() => {
    refreshing = undefined
  })
  return refreshing
}

function bumpRevision(): number {
  revision++
  return revision
}

async function visibilityScope(identity: ChatEnvironmentIdentity): Promise<{ projects?: Set<string>, threads?: Set<string> }> {
  if (identity.role === 'orchestrator' || identity.role === 'reception')
    return {}
  if (identity.role === 'manager')
    return identity.projectId ? { projects: new Set([identity.projectId]) } : { projects: new Set() }
  if (identity.role === 'worker') {
    return identity.ticketId
      ? { threads: new Set((await db.ticketThread.listSubscriptionsByTicket(identity.ticketId)).map(link => link.threadId)) }
      : { threads: new Set() }
  }
  return { projects: new Set(), threads: new Set() }
}

function visibleGroup(group: FullGroup, identity: ChatEnvironmentIdentity, scope: { projects?: Set<string>, threads?: Set<string> }): boolean {
  if (identity.role === 'orchestrator' || identity.role === 'reception')
    return true
  if (scope.threads)
    return [...group.threadIds].some(threadId => scope.threads!.has(threadId))
  if (scope.projects)
    return [...group.projectIds].some(projectId => scope.projects!.has(projectId))
  return false
}

async function visibleEnvironment(full: FullEnvironment, identity: ChatEnvironmentIdentity, currentRevision: number): Promise<ChatEnvironmentCatalog> {
  const scope = await visibilityScope(identity)
  const channels: ChatEnvironmentChannel[] = []
  const targets: ChatEnvironmentTarget[] = []
  for (const channel of full.channels) {
    if (!channel.enabled) {
      channels.push({
        id: channel.id,
        name: channel.name,
        enabled: false,
        ...(channel.privateOnly ? { privateOnly: true } : {}),
      })
      continue
    }
    if (channel.dsBot) {
      if (!channel.dsBot.bots || !channel.dsBot.groups) {
        channels.push({
          id: channel.id,
          name: channel.name,
          enabled: true,
          dsBot: { self: channel.dsBot.self, admin: channel.dsBot.admin, bots: null, groups: null, unavailable: true },
        })
        continue
      }
      const groups: ChatEnvironmentGroup[] = []
      const visibleKeys = new Set<string>()
      for (const group of channel.dsBot.groups.values()) {
        if (!visibleGroup(group, identity, scope))
          continue
        visibleKeys.add(group.key)
        const { members } = group
        const visibleMembers = members?.map(member => ({
          id: member.id,
          name: member.name,
          ...(member.role ? { role: member.role } : {}),
          self: member.self,
          admin: member.admin,
        })) ?? null
        const visible: ChatEnvironmentGroup = {
          target: group.target,
          channelId: group.channelId,
          targetType: 'group',
          targetId: group.targetId,
          name: group.name,
          ...(group.unavailable ? { unavailable: true } : {}),
          chatId: group.chatId,
          ...(group.roomId ? { roomId: group.roomId } : {}),
          ...(group.adminId !== undefined ? { adminId: group.adminId } : {}),
          ...(group.adminName !== undefined ? { adminName: group.adminName } : {}),
          members: visibleMembers,
          ...(group.rosterComplete !== undefined ? { rosterComplete: group.rosterComplete } : {}),
        }
        groups.push(visible)
        targets.push(visible)
      }
      const bots: ChatEnvironmentBot[] = []
      for (const bot of channel.dsBot.bots.values()) {
        const visible = identity.role === 'orchestrator' || identity.role === 'reception' || bot.self || [...bot.memberGroupKeys].some(key => visibleKeys.has(key))
        if (!visible)
          continue
        const copy: ChatEnvironmentBot = {
          target: bot.target,
          channelId: bot.channelId,
          targetType: 'bot',
          targetId: bot.targetId,
          name: bot.name,
          ...(bot.unavailable ? { unavailable: true } : {}),
          id: bot.id,
          ...(bot.role ? { role: bot.role } : {}),
          self: bot.self,
        }
        bots.push(copy)
        targets.push(copy)
      }
      const adminNames = [...new Set(groups.flatMap(group => group.adminName ? [group.adminName] : []))]
      const admin = identity.role === 'orchestrator' || identity.role === 'reception' ? channel.dsBot.admin : (adminNames.length ? adminNames.join('、') : null)
      channels.push({
        id: channel.id,
        name: channel.name,
        enabled: true,
        dsBot: { self: channel.dsBot.self, admin, bots, groups },
      })
      continue
    }
    if (channel.privateOnly) {
      channels.push({ id: channel.id, name: channel.name, enabled: true, privateOnly: true })
      continue
    }
    const groups: ChatEnvironmentGroup[] = channel.groups
      ? [...channel.groups.values()].filter(group => visibleGroup(group, identity, scope)).map(group => ({
          target: group.target,
          channelId: group.channelId,
          targetType: 'group',
          targetId: group.targetId,
          name: group.name,
          ...(group.unavailable ? { unavailable: true } : {}),
          chatId: group.chatId,
        }))
      : []
    channels.push({ id: channel.id, name: channel.name, enabled: true, groups })
    targets.push(...groups)
  }
  return { revision: currentRevision, channels, targets }
}

function groupLine(group: ChatEnvironmentGroup): string {
  return `- ${group.name} target: ${group.target}`
}

function snapshotBody(catalog: ChatEnvironmentCatalog): string {
  const enabled = catalog.channels.filter(channel => channel.enabled).map(channel => channel.name)
  const disabled = catalog.channels.filter(channel => !channel.enabled).map(channel => channel.name)
  const lines = [
    `Enabled channels: ${enabled.join(', ') || '(none)'}`,
    `Disabled channels: ${disabled.join(', ') || '(none)'}`,
    'Internal roles (reception, orchestrator, manager, worker) are not chat targets; targets below are external chat channels and chat bots only.',
  ]
  for (const channel of catalog.channels) {
    lines.push('', channel.name)
    if (!channel.enabled) {
      lines.push('  Status: disabled')
      continue
    }
    if (channel.privateOnly) {
      lines.push('  Status: enabled')
      continue
    }
    if (channel.dsBot) {
      const ds = channel.dsBot
      lines.push(`  self: ${ds.self ?? 'unavailable'}`)
      lines.push(`  Admin (chat bot): ${ds.admin ?? 'unavailable'}`)
      if (!ds.bots) {
        lines.push('  Bots: unavailable')
      }
      else if (!ds.bots.length) {
        lines.push('  Bots: (none)')
      }
      else {
        lines.push('  Bots (external chat bots, not Supermesh roles):')
        for (const bot of ds.bots)
          lines.push(`    - ${botLabel(bot)} target: ${bot.target}`)
      }
      if (!ds.groups) {
        lines.push('  Groups: unavailable')
      }
      else if (!ds.groups.length) {
        lines.push('  Groups: (none)')
      }
      else {
        lines.push('  Groups:')
        for (const group of ds.groups) {
          lines.push(`    ${groupLine(group)}`)
          if (group.members) {
            const members = group.members.map(member => `${member.name}${member.admin ? ' (group admin)' : ''}`).join(', ')
            lines.push(`      Members: ${members || 'unavailable'}${group.rosterComplete === false ? ' (partial)' : ''}`)
          }
          else {
            lines.push('      Members: unavailable')
          }
        }
      }
      continue
    }
    if (!channel.groups) {
      lines.push('  Groups: unavailable')
    }
    else if (!channel.groups.length) {
      lines.push('  Groups: (none)')
    }
    else {
      lines.push('  Groups:')
      for (const group of channel.groups)
        lines.push(`    ${groupLine(group)}`)
    }
  }
  return lines.join('\n')
}

function scalarDiff(lines: string[], label: string, before: string | null, after: string | null): void {
  if (before === after)
    return
  if (before === null)
    lines.push(`+ ${label}: ${after}`)
  else if (after === null)
    lines.push(`- ${label}: ${before}`)
  else
    lines.push(`~ ${label}: ${before} → ${after}`)
}

function diffDsBot(lines: string[], before: ChatEnvironmentDsBot | undefined, after: ChatEnvironmentDsBot | undefined): void {
  if (!after)
    return
  const old = before ?? { self: null, admin: null, bots: [], groups: [] }
  scalarDiff(lines, 'DS Bot / self', old.self, after.self)
  scalarDiff(lines, 'DS Bot / Admin (chat bot)', old.admin, after.admin)
  const oldBots = new Map((old.bots ?? []).map(bot => [bot.id, bot]))
  const newBots = new Map((after.bots ?? []).map(bot => [bot.id, bot]))
  for (const bot of oldBots.values()) {
    if (!newBots.has(bot.id))
      lines.push(`- DS Bot / Bots: ${bot.name}（已不存在，target ${bot.target} 失效）`)
  }
  for (const bot of newBots.values()) {
    const prior = oldBots.get(bot.id)
    if (!prior)
      lines.push(`+ DS Bot / Bots: ${describeBot(bot)}`)
    else if (botLabel(prior) !== botLabel(bot) || prior.target !== bot.target)
      lines.push(`~ DS Bot / Bots: ${describeBot(prior)} → ${describeBot(bot)}`)
  }
  const oldGroups = new Map((old.groups ?? []).map(group => [`${group.channelId}:${group.chatId}`, group]))
  const newGroups = new Map((after.groups ?? []).map(group => [`${group.channelId}:${group.chatId}`, group]))
  for (const group of oldGroups.values()) {
    if (!newGroups.has(`${group.channelId}:${group.chatId}`)) {
      lines.push(`- DS Bot / Group "${group.name}" target: ${group.target}（已删除，target 失效）`)
      for (const member of group.members ?? [])
        lines.push(`- DS Bot / Group "${group.name}" / Members: -${member.name}（群已删除）`)
    }
  }
  for (const group of newGroups.values()) {
    const key = `${group.channelId}:${group.chatId}`
    const prior = oldGroups.get(key)
    if (!prior) {
      lines.push(`+ DS Bot / Group "${group.name}" target: ${group.target}`)
      for (const member of group.members ?? [])
        lines.push(`+ DS Bot / Group "${group.name}" / Members: +${member.name}`)
      continue
    }
    if (prior.name !== group.name || prior.target !== group.target)
      lines.push(`~ DS Bot / Group: "${prior.name}" → "${group.name}" target: ${group.target}`)
    if ((prior.adminName ?? null) !== (group.adminName ?? null))
      lines.push(`~ DS Bot / Group "${group.name}" / Admin: ${prior.adminName ?? 'unavailable'} → ${group.adminName ?? 'unavailable'}`)
    const oldMembers = new Map((prior.members ?? []).map(member => [member.id, member]))
    const newMembers = new Map((group.members ?? []).map(member => [member.id, member]))
    for (const member of oldMembers.values()) {
      if (!newMembers.has(member.id)) {
        const botDeleted = !oldBots.has(member.id) || !newBots.has(member.id)
        lines.push(`- DS Bot / Group "${group.name}" / Members: -${member.name}（${botDeleted ? 'Bot 已删除' : '已离开群'}）`)
      }
    }
    for (const member of newMembers.values()) {
      const priorMember = oldMembers.get(member.id)
      if (!priorMember)
        lines.push(`+ DS Bot / Group "${group.name}" / Members: +${member.name}`)
      else if (priorMember.name !== member.name || priorMember.role !== member.role || priorMember.admin !== member.admin)
        lines.push(`~ DS Bot / Group "${group.name}" / Members: ${priorMember.name}${priorMember.admin ? ' (group admin)' : ''} → ${member.name}${member.admin ? ' (group admin)' : ''}`)
    }
  }
}

function diffGroups(lines: string[], channelName: string, before: ChatEnvironmentGroup[] | undefined, after: ChatEnvironmentGroup[] | undefined): void {
  const oldGroups = new Map((before ?? []).map(group => [group.chatId, group]))
  const newGroups = new Map((after ?? []).map(group => [group.chatId, group]))
  for (const group of oldGroups.values()) {
    if (!newGroups.has(group.chatId))
      lines.push(`- ${channelName} / Group "${group.name}" target: ${group.target}（已删除，target 失效）`)
  }
  for (const group of newGroups.values()) {
    const prior = oldGroups.get(group.chatId)
    if (!prior)
      lines.push(`+ ${channelName} / Group "${group.name}" target: ${group.target}`)
    else if (prior.name !== group.name || prior.target !== group.target)
      lines.push(`~ ${channelName} / Group: "${prior.name}" → "${group.name}" target: ${group.target}`)
  }
}

function diffBody(before: ChatEnvironmentCatalog, after: ChatEnvironmentCatalog): string[] {
  const lines: string[] = []
  const oldChannels = new Map(before.channels.map(channel => [channel.id, channel]))
  for (const channel of after.channels) {
    const prior = oldChannels.get(channel.id)
    if (!prior) {
      lines.push(`+ ${channel.name}`)
      continue
    }
    if (prior.enabled !== channel.enabled)
      lines.push(`~ ${channel.name} / Status: ${prior.enabled ? 'enabled' : 'disabled'} → ${channel.enabled ? 'enabled' : 'disabled'}`)
    if (!channel.enabled)
      continue
    if (channel.dsBot)
      diffDsBot(lines, prior.dsBot, channel.dsBot)
    else if (!channel.privateOnly && !channel.dsBot)
      diffGroups(lines, channel.name, prior.groups ?? undefined, channel.groups ?? undefined)
  }
  return lines
}

function injectContext(agent: Pick<Agent, 'inject' | 'session'>, identity: ChatEnvironmentIdentity, revisionValue: number, mode: 'snapshot' | 'diff', text: string): void {
  if (identity.role === 'worker') {
    const binding = workerContexts.get(agent.session.id)
    if (binding) {
      binding.text = text
      return
    }
  }
  agent.inject(createUserMessage({
    content: [{ type: 'text', text }],
    source: { kind: 'supermesh-chat-environment', mode, revision: revisionValue },
  }))
}

async function syncLoaded(agent: Pick<Agent, 'session' | 'inject'>, identity: ChatEnvironmentIdentity, full: FullEnvironment, currentRevision: number, forceFull = false): Promise<void> {
  const key = identityKey(identity)
  const next = await visibleEnvironment(full, identity, currentRevision)
  const signature = JSON.stringify({ channels: next.channels, targets: next.targets })
  const id = agent.session.id
  const state = sessionStates.get(id)
  if (forceFull || !state || state.identityKey !== key || currentRevision < state.revision) {
    injectContext(agent, identity, currentRevision, 'snapshot', `[上下文注入 rev=${currentRevision}]\n${snapshotBody(next)}`)
    sessionStates.set(id, { identityKey: key, revision: currentRevision, signature, catalog: next })
    return
  }
  if (state.signature === signature) {
    state.revision = currentRevision
    state.catalog = next
    return
  }
  if (state.revision === currentRevision) {
    bumpRevision()
    currentRevision = revision
    return syncLoaded(agent, identity, full, currentRevision, false)
  }
  if (state.revision === currentRevision - 1) {
    const lines = diffBody(state.catalog, next)
    if (lines.length)
      injectContext(agent, identity, currentRevision, 'diff', `[上下文变更 rev=${currentRevision}]\n${lines.join('\n')}`)
    sessionStates.set(id, { identityKey: key, revision: currentRevision, signature, catalog: next })
    return
  }
  injectContext(agent, identity, currentRevision, 'snapshot', `[上下文注入 rev=${currentRevision}]\n${snapshotBody(next)}`)
  sessionStates.set(id, { identityKey: key, revision: currentRevision, signature, catalog: next })
}

function allFullTargets(full: FullEnvironment): string[] {
  const handles: string[] = []
  for (const channel of full.channels) {
    if (channel.dsBot?.bots)
      handles.push(...[...channel.dsBot.bots.values()].map(bot => bot.target))
    const groups = channel.dsBot?.groups ?? channel.groups
    if (groups)
      handles.push(...[...groups.values()].map(group => group.target))
  }
  return handles
}

async function resolveTarget(identity: ChatEnvironmentIdentity, handle: string): Promise<{ status: 'ok', target: ChatEnvironmentTarget } | { status: 'gone' } | { status: 'denied' }> {
  const full = await refreshFull()
  const visible = await visibleEnvironment(full, identity, revision)
  const target = visible.targets.find(item => item.target === handle)
  if (target)
    return { status: 'ok', target }
  return { status: allFullTargets(full).includes(handle) ? 'denied' : 'gone' }
}

export const chatEnvironment = defineService({
  async snapshot(identity: ChatEnvironmentIdentity): Promise<ChatEnvironmentCatalog> {
    const full = await refreshFull()
    return visibleEnvironment(full, identity, revision)
  },
  async syncAgent(agent: Pick<Agent, 'session' | 'inject'>, identity: ChatEnvironmentIdentity, options: { forceFull?: boolean } = {}): Promise<void> {
    const full = await refreshFull()
    await syncLoaded(agent, identity, full, revision, options.forceFull)
  },
  async attach(agent: Pick<Agent, 'session' | 'inject'> & { ctx?: Agent['ctx'] }, identity: ChatEnvironmentIdentity): Promise<() => void> {
    let dispose: () => void = () => undefined
    if (identity.role === 'worker' && agent.ctx) {
      const previous = workerContexts.get(agent.session.id)
      previous?.dispose?.()
      const active: { text: string, dispose?: () => void } = { text: '' }
      workerContexts.set(agent.session.id, active)
      try {
        const remove = agent.ctx.systemPrompt.context({
          name: 'supermesh:chat-environment',
          order: 9000,
          required: true,
          interpolate: false,
          text: () => active.text,
        })
        let disposed = false
        dispose = () => {
          if (disposed)
            return
          disposed = true
          remove()
          if (workerContexts.get(agent.session.id) === active)
            workerContexts.delete(agent.session.id)
        }
        active.dispose = dispose
      }
      catch (error) {
        if (workerContexts.get(agent.session.id) === active)
          workerContexts.delete(agent.session.id)
        throw error
      }
    }
    try {
      const full = await refreshFull()
      await syncLoaded(agent, identity, full, revision, true)
      return dispose
    }
    catch (error) {
      dispose()
      throw error
    }
  },
  async reconcile(agents: readonly { agent: Pick<Agent, 'session' | 'inject'>, identity: ChatEnvironmentIdentity }[]): Promise<void> {
    const full = await refreshFull()
    for (const { agent, identity } of agents)
      await syncLoaded(agent, identity, full, revision)
  },
  async targetGone(agent: Pick<Agent, 'session' | 'inject'>, identity: ChatEnvironmentIdentity): Promise<void> {
    const full = await refreshFull()
    await syncLoaded(agent, identity, full, revision, true)
  },
  resolveTarget,
  async visibleTargets(identity: ChatEnvironmentIdentity): Promise<ChatEnvironmentTarget[]> {
    const full = await refreshFull()
    return (await visibleEnvironment(full, identity, revision)).targets
  },
  async readTarget(identity: ChatEnvironmentIdentity, handle: string): Promise<{ status: 'ok', target: ChatEnvironmentTarget, currentRevision: number } | { status: 'gone' } | { status: 'denied' }> {
    const resolved = await resolveTarget(identity, handle)
    return resolved.status === 'ok' ? { ...resolved, currentRevision: revision } : resolved
  },
})
