import type { InboxScope } from '@/database/models/inbox'
import type { session } from '@/service/session'
import { extractBotScopeAndId, isBotChannelId } from '@/channel/bot'
import { extractChatScopeAndId } from '@/channel/chat/config'
import { isChatChannelId } from '@/channel/chat/registry'
import { db } from '@/database'
import { roles } from '@/database/inbox-roles'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { defineService } from '@/utils/service'
import { ShortIds } from '@/utils/short-ids'

type Identity = NonNullable<Awaited<ReturnType<typeof session.resolve>>>

// 触发和邮件的主键只追加；游标只用于增量补齐碰撞桶，权限和待处理状态每次重查。
const history = new ShortIds()
const sources = { tr: new Map<string, string>(), m: new Map<string, string>() }
let triggerCursor = 0
let mailCursor = 0

function matchesMainAgentScope(rowMainAgentId: string | null | undefined, scopeMainAgentId?: string | null): boolean {
  const rowId = rowMainAgentId?.trim() || DEFAULT_MAIN_AGENT_ID
  const scopeId = scopeMainAgentId?.trim() || DEFAULT_MAIN_AGENT_ID
  return rowId === scopeId
}

export const references = defineService({
  scope(identity: Identity): InboxScope | null {
    if (identity.role === 'reception')
      return { type: 'reception', mainAgentId: identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID }
    if (identity.role === 'orchestrator')
      return { type: 'orchestrator', mainAgentId: identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID }
    if (identity.role === 'manager' && identity.projectId)
      return { type: 'manager', projectId: identity.projectId }
    return null
  },
  async load(identity?: Identity) {
    const { threads, triggers, projects, workers, mail, pending, recentMail } = await db.reference.listCandidates(triggerCursor, mailCursor)
    const linked = identity?.role === 'worker' && identity.ticketId
      ? new Set((await db.ticketThread.listSubscriptionsByTicket(identity.ticketId)).map(link => link.threadId))
      : new Set<string>()
    const hidden = new Set<string>()
    const chats = new Set<string>()
    const scope = identity && references.scope(identity)
    const accessible = new Set<string>()
    for (const row of [...pending, ...recentMail]) {
      const normalized = { ...row, type: roles[row.type], origin: roles[row.origin] }
      if (!identity) {
        accessible.add(row.id)
        continue
      }
      if (identity.role === 'worker') {
        if (normalized.origin === 'worker' && row.workerId === identity.workerId)
          accessible.add(row.id)
        continue
      }
      if (!scope)
        continue
      if (db.inbox.owns(normalized, scope)) {
        accessible.add(row.id)
        continue
      }
      const sameScope = scope.type === 'manager'
        ? row.projectId === scope.projectId
        : matchesMainAgentScope(row.mainAgentId, scope.mainAgentId)
      if (normalized.origin === scope.type && sameScope) {
        accessible.add(row.id)
        continue
      }
      if ((scope.type === 'reception' || scope.type === 'orchestrator') && normalized.type === 'user' && row.kind === 'ask' && sameScope)
        accessible.add(row.id)
    }
    const refs = new ShortIds(history, (kind, id) => {
      if (kind === 'i')
        return !identity || accessible.has(id)
      if (kind === 'tr' || kind === 'm')
        return !hidden.has(sources[kind].get(id) ?? '')
      return true
    })
    for (const thread of threads) {
      if (thread.kind === 'chat' && (isChatChannelId(thread.channelId) || isBotChannelId(thread.channelId))) {
        chats.add(thread.id)
        const { scope, chatId } = isBotChannelId(thread.channelId)
          ? extractBotScopeAndId(thread.channelId, thread.refId)
          : extractChatScopeAndId(thread.channelId, thread.refId)
        if (identity?.role === 'worker' && scope === 'direct' && !linked.has(thread.id))
          hidden.add(thread.id)
        refs.add('r', chatId, !hidden.has(thread.id))
      }
      refs.add('th', thread.id, !hidden.has(thread.id))
    }
    for (const trigger of triggers) {
      history.add('tr', trigger.id)
      sources.tr.set(trigger.id, trigger.threadId)
      if (trigger.ref && trigger.ref !== 'passive_batch' && chats.has(trigger.threadId)) {
        history.add('m', trigger.ref)
        sources.m.set(trigger.ref, trigger.threadId)
      }
      triggerCursor = Math.max(triggerCursor, trigger.cursor)
    }
    const mainAgentVisibleProjects = identity && (identity.role === 'orchestrator' || identity.role === 'reception')
      ? new Set(await db.mainAgent.listVisibleProjectIds(identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID))
      : null
    const global = !identity
    for (const project of projects) {
      const own = global
        || (mainAgentVisibleProjects ? mainAgentVisibleProjects.has(project.id) : project.id === identity?.projectId)
      refs.add('p', project.id, own)
      if (project.orchestratorSessionId)
        refs.add('s', project.orchestratorSessionId, own)
    }
    for (const worker of workers)
      refs.add('s', worker.id, !identity || worker.id === identity.workerId || (identity.role === 'manager' && worker.projectId === identity.projectId))
    for (const row of mail) {
      history.add('i', row.id)
      mailCursor = Math.max(mailCursor, row.cursor)
    }
    return refs
  },
})
