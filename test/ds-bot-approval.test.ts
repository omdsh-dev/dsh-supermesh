import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { consumeTicketApprovalGrant, decideTicketApproval, hasTicketApprovalGrant, registerTicketApproval } from '@/channel/chat/approval'
import { db } from '@/database'
import { singlet } from '@/runtime/singlet'
import { courier } from '@/service/courier'

const at = new Date().toISOString()
let projectId: string
let bot: string
const threads: string[] = []
const triggers: string[] = []
const channels: string[] = []

beforeAll(async () => {
  for (const id of ['ds-bot']) {
    if (await db.channel.findById(id))
      continue
    await db.channel.create({ id, name: id, enabled: 0, createdAt: at })
    channels.push(id)
  }
})

beforeEach(async () => {
  bot = randomUUID()
  projectId = `p-${bot}`
  await db.project.create({ id: projectId, name: projectId, createdAt: at, updatedAt: at })
  await db.repository.createRepository({ id: `repo-${bot}`, projectId, name: projectId, slug: bot, workspaceId: bot, directory: `/repo/${bot}`, remoteUrl: null, defaultBranch: null, sourceKind: 'local', enabled: 1, createdAt: at, updatedAt: at })
})

afterEach(async () => {
  await singlet.drain()
  for (const id of triggers)
    await db.sourceState.remove('ds-bot', `trigger_meta:${id}`)
  await db.deleteFrom('inbox').where('projectId', '=', projectId).execute()
  await db.deleteFrom('ticket_thread').where('threadId', 'in', threads).execute()
  await db.deleteFrom('ticket').where('projectId', '=', projectId).execute()
  await db.deleteFrom('trigger').where('id', 'in', triggers).execute()
  await db.deleteFrom('thread').where('id', 'in', threads).execute()
  await db.deleteFrom('project').where('id', '=', projectId).execute()
  threads.length = 0
  triggers.length = 0
})

afterAll(async () => {
  if (channels.length)
    await db.deleteFrom('channel').where('id', 'in', channels).execute()
  await db.destroy()
})

async function source(chatId: string, channelId = 'ds-bot', passive = false) {
  const scope = chatId.startsWith('room:') ? 'group' : 'direct'
  const refId = `${scope === 'group' ? 'group' : 'c2c'}:${chatId}`
  const threadId = `${channelId}:${refId}`
  const messageId = `${chatId}:${randomUUID()}`
  const triggerId = `${threadId}:${passive ? 'batch' : 'msg'}:${messageId}`
  threads.push(threadId)
  triggers.push(triggerId)
  await db.thread.record({ id: threadId, channelId, refId, kind: 'chat', title: '原对话', createdAt: at, updatedAt: at })
  await db.trigger.ingest({ id: triggerId, channelId, threadId, ref: passive ? 'passive_batch' : messageId, kind: 'open', human: 1, mentioned: passive ? 0 : 1, text: '请建单', at })
  if (channelId === 'ds-bot')
    await courier.record(channelId, 'trigger_meta', triggerId, { chatId, scope, messageId, senderId: `ds-bot:${bot}:user` })
  return { threadId, triggerId }
}

describe('本机 DS Bot 审批授权与回复抑制', () => {
  it('按触发消费旧批准不清掉同群后续批准，按群消费也清掉对应触发', async () => {
    const first = await source(`room:${bot}:grants`, 'ds-bot', true)
    const second = await source(`room:${bot}:grants`, 'ds-bot', true)
    const asks: string[] = []
    try {
      for (const original of [first, second]) {
        const ask = await db.inbox.enqueueAsk({ ...original, projectId, type: 'user', origin: 'orchestrator', message: '确认？' })
        asks.push(ask.id)
        await registerTicketApproval({ ...original, channelId: 'ds-bot', askId: ask.id, question: ask.message, payload: { title: '群任务', projectId } })
        await decideTicketApproval({ askId: ask.id, channelId: 'ds-bot', decision: 'approve', origin: 'web', wakeAnswers: async () => {} })
      }
      expect(await consumeTicketApprovalGrant('ds-bot', first.triggerId)).toBe(true)
      expect(await hasTicketApprovalGrant('ds-bot', { ...first, projectId })).toBe(false)
      expect(await hasTicketApprovalGrant('ds-bot', { ...second, projectId })).toBe(true)
      expect(await consumeTicketApprovalGrant('ds-bot', second.threadId)).toBe(true)
      expect(await hasTicketApprovalGrant('ds-bot', second.triggerId)).toBe(false)
    }
    finally {
      for (const id of asks)
        await db.sourceState.remove('ds-bot', `approval:${id}`)
      for (const target of [first, second])
        await consumeTicketApprovalGrant('ds-bot', target)
    }
  })

  it('同群同意只对原触发与确认的项目生效', async () => {
    const original = await source(`room:${bot}:one`, 'ds-bot', true)
    const ask = await db.inbox.enqueueAsk({ ...original, projectId, type: 'user', origin: 'orchestrator', message: '确认？' })
    await registerTicketApproval({ ...original, channelId: 'ds-bot', askId: ask.id, question: ask.message, payload: { title: '群任务', projectId } })
    try {
      await decideTicketApproval({ askId: ask.id, channelId: 'ds-bot', decision: 'approve', origin: 'web', wakeAnswers: async () => {} })
      const target = { ...original, projectId }
      expect(await hasTicketApprovalGrant('ds-bot', { ...target, triggerId: 'other' })).toBe(false)
      expect(await consumeTicketApprovalGrant('ds-bot', { ...target, projectId: 'other' })).toBe(false)
      expect(await hasTicketApprovalGrant('ds-bot', target)).toBe(true)
      expect(await consumeTicketApprovalGrant('ds-bot', target)).toBe(true)
      expect(await hasTicketApprovalGrant('ds-bot', target)).toBe(false)
    }
    finally {
      await db.sourceState.remove('ds-bot', `approval:${ask.id}`)
      await consumeTicketApprovalGrant('ds-bot', original)
    }
  })

  it('建票不再自动入队系统回执，ack 与 result 各占自己的目的位', async () => {
    const original = await source(`dm:${bot}`)
    const ticket = await db.ticket.createWithThreads(projectId, '不自动回执', [original.threadId])
    expect(await db.inbox.listByTicket(ticket.id)).toEqual([])
    const ack = await db.inbox.enqueue({ ...original, projectId, type: 'user', origin: 'orchestrator', kind: 'notice', message: '已答复', replyPurpose: 'ack', dedupeKey: `ack:${original.triggerId}` })
    const result = await db.inbox.enqueue({ ...original, projectId, type: 'user', origin: 'manager', kind: 'notice', message: '已完成', replyPurpose: 'result', dedupeKey: `result:${original.triggerId}` })
    expect(result.id).not.toBe(ack.id)
    expect((await db.inbox.listRecent(20)).filter(row => row.triggerId === original.triggerId && row.replyPurpose)).toHaveLength(2)
  })

  it('同目的重复返回已有消息，不覆盖先到的角色和正文', async () => {
    const original = await source(`room:${bot}:system`)
    const id = `reply:ack:${original.triggerId}`
    const first = await db.inbox.enqueue({ ...original, id, projectId, type: 'user', origin: 'orchestrator', kind: 'notice', message: '先到', replyPurpose: 'ack', dedupeKey: `ack:${original.triggerId}` })
    const again = await db.inbox.enqueue({ ...original, id, projectId, type: 'user', origin: 'manager', kind: 'notice', message: '后到', replyPurpose: 'ack', dedupeKey: `ack:${original.triggerId}` })
    expect(again).toMatchObject({ id: first.id, origin: 'orchestrator', message: '先到', status: 'pending' })
  })
})
