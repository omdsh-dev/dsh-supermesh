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

export const references = defineService({
  scope(identity: Identity): InboxScope | null {
    if (identity.role === 'reception')
      return { type: 'reception', mainAgentId: identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID }
    if (identity.role === 'orchestrator')
      return { type: 'orchestrator', mainAgentId: identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID }
    if (identity.role === 'manager' && identity.projectId)
      return { type: 'manager', projectId: identity.projectId }
    if (identity.role === 'supervisor' && identity.supervisorId)
      return { type: 'supervisor', supervisorId: identity.supervisorId }
    return null
  },
  async load(identity?: Identity) {
    const { threads, triggers, projects, workers, supervisors, assignments, mail, pending } = await db.reference.listCandidates(triggerCursor, mailCursor)
    const linked = identity?.role === 'worker' && identity.ticketId
      ? new Set((await db.ticketThread.listByTicket(identity.ticketId)).map(link => link.threadId))
      : new Set<string>()
    const hidden = new Set<string>()
    const chats = new Set<string>()
    const scope = identity && references.scope(identity)
    const owned = new Set(pending.filter(row => scope && db.inbox.owns({ ...row, type: roles[row.type], origin: roles[row.origin] }, scope)).map(row => row.id))
    const refs = new ShortIds(history, (kind, id) => {
      if (kind === 'i')
        return !identity || owned.has(id)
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
    const global = !identity || identity.role === 'orchestrator' || identity.role === 'reception'
    for (const project of projects) {
      const own = global || project.id === identity?.projectId
      refs.add('p', project.id, own || identity?.role === 'supervisor')
      if (project.orchestratorSessionId)
        refs.add('s', project.orchestratorSessionId, own)
    }
    for (const worker of workers)
      refs.add('s', worker.id, !identity || worker.id === identity.workerId || (identity.role === 'manager' && worker.projectId === identity.projectId))
    const related = new Set(assignments.filter(link => link.projectId === identity?.projectId).map(link => link.supervisorId))
    for (const supervisor of supervisors) {
      const visible = global || supervisor.id === identity?.supervisorId || (identity?.role === 'manager' && related.has(supervisor.id))
      refs.add('sv', supervisor.id, visible)
      if (supervisor.sessionId)
        refs.add('s', supervisor.sessionId, visible)
    }
    for (const row of mail) {
      history.add('i', row.id)
      mailCursor = Math.max(mailCursor, row.cursor)
    }
    return refs
  },
})
