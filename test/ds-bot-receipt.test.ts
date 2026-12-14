import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { consumeTicketApprovalGrant, decideTicketApproval, hasTicketApprovalGrant, registerTicketApproval } from '@/channel/chat/approval'
import { db } from '@/database'
import { singlet } from '@/runtime/singlet'
import { courier } from '@/service/courier'
import { ticketReceipt } from '@/service/ticket-receipt'

const at = new Date().toISOString()
let projectId: string
let bot: string
const threads: string[] = []
const triggers: string[] = []
const channels: string[] = []

beforeAll(async () => {
  for (const id of ['ds-bot', 'qq']) {
    if (await db.channel.findById(id))
      continue
    await db.channel.create({ id, name: id, enabled: 0, createdAt: at })
    channels.push(id)
  }
})

beforeEach(async () => {
  bot = randomUUID()
  projectId = `p-${bot}`
  await db.project.create({ id: projectId, name: projectId, workspaceId: bot, directory: `/repo/${bot}`, createdAt: at, updatedAt: at })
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

describe('本机 DS Bot 建票回执', () => {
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

  it.each(['私聊', '群聊', '群聊旁听建票后'])('%s 只向原触发排队一次，不抢占项目的进度回复', async (kind) => {
    const original = await source(kind === '私聊' ? `dm:${bot}` : `room:${bot}:one`, 'ds-bot', kind === '群聊旁听建票后')
    const other = await source(`room:${bot}:two`)
    const ticket = await db.ticket.createWithThreads(projectId, '其他来源的机密', [original.threadId, other.threadId])
    expect(await ticketReceipt.created(ticket.id, other.triggerId)).toBe(false)
    expect(await Promise.all([
      ticketReceipt.created(ticket.id, original.triggerId),
      ticketReceipt.created(ticket.id, original.triggerId),
    ])).toEqual([true, true])
    const rows = (await db.inbox.listOutgoing()).filter(row => row.ticketId === ticket.id)
    expect(rows).toMatchObject([{ ...original, projectId, type: 'user', kind: 'notice', status: 'pending' }])
    const receipt = rows[0]!
    expect(receipt.message).toContain(ticket.id)
    expect(receipt.message).toMatch(/排队.*派工/)
    expect(receipt.message).not.toContain('机密')
    await db.inbox.markDone(receipt.id, at)
    await ticketReceipt.created(ticket.id, original.triggerId)
    expect(await db.inbox.listByTicket(ticket.id)).toMatchObject([{ id: receipt.id, status: 'done' }])
    expect(await db.inbox.repliedByOther(original.threadId, original.triggerId, 'manager')).toBe(false)
    await db.inbox.enqueue({ ...original, projectId, type: 'user', origin: 'orchestrator', kind: 'notice', message: '已答复' })
    expect(await db.inbox.repliedByOther(original.threadId, original.triggerId, 'manager')).toBe(true)
  }, 30_000)

  it('排除委派、其他渠道、未关联触发和跨会话元数据', async () => {
    const work = await source(`work:${bot}:job`)
    const qq = await source(`dm:${bot}`, 'qq')
    const dm = await source(`dm:${bot}`)
    const room = await source(`room:${bot}:one`)
    for (const origin of [work, qq]) {
      const ticket = await db.ticket.createWithThreads(projectId, '其他来源', [origin.threadId])
      expect(await ticketReceipt.created(ticket.id, origin.triggerId)).toBe(false)
      expect(await db.inbox.listByTicket(ticket.id)).toEqual([])
    }
    const ticket = await db.ticket.createWithThreads(projectId, '群任务', [room.threadId])
    expect(await ticketReceipt.created(ticket.id, dm.triggerId)).toBe(false)
    await courier.record('ds-bot', 'trigger_meta', room.triggerId, { chatId: `room:${bot}:two`, scope: 'group', senderId: `ds-bot:${bot}:user` })
    expect(await ticketReceipt.created(ticket.id, room.triggerId)).toBe(false)
    expect(await db.inbox.listByTicket(ticket.id)).toEqual([])
  })

  it('已开工时不补发过期的排队状态', async () => {
    const dm = await source(`dm:${bot}`)
    const ticket = await db.ticket.createWithThreads(projectId, '已开工', [dm.threadId])
    await db.ticket.setOpenStatus(ticket.id, 'running', at)
    expect(await ticketReceipt.created(ticket.id, dm.triggerId)).toBe(false)
    expect(await db.inbox.listByTicket(ticket.id)).toEqual([])
  })
})
