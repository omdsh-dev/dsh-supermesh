import { randomUUID } from 'node:crypto'
import { validateArgs } from '@deepseek-ai/dsh-tools'
import { sql } from 'kysely'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { questionParameters } from '@/channel/_shared/question'
import { enqueueQuestion, loadQuestion } from '@/channel/bot/ds-bot/question'
import { db } from '@/database'

const id = randomUUID()
const refId = `c2c:dm:${id}`
const target = { threadId: `ds-bot:${refId}`, triggerId: `ds-bot:${id}`, projectId: null }
const input = {
  question: '选择发布时间',
  detail: '下周生效',
  options: [{ label: '早上', description: '上午九点' }, { label: '晚上' }],
  multiSelect: false,
  allowCustom: true,
}
let createdChannel = false

beforeAll(async () => {
  const at = new Date().toISOString()
  if (!await db.channel.findById('ds-bot')) {
    await db.channel.create({ id: 'ds-bot', name: 'DS Bot', enabled: 0, createdAt: at })
    createdChannel = true
  }
  await db.thread.record({ id: target.threadId, refId, channelId: 'ds-bot', kind: 'chat', title: '私聊', createdAt: at, updatedAt: at })
  await db.trigger.ingest({ id: target.triggerId, threadId: target.threadId, channelId: 'ds-bot', kind: 'open', human: 1, mentioned: 1, text: '下周发布', at })
})

afterAll(async () => {
  for (const row of await db.inbox.listPendingAsk()) {
    if (row.threadId === target.threadId || row.message.startsWith(id)) {
      await db.sourceState.remove('ds-bot', `ask_question:${row.id}`)
      await db.deleteFrom('inbox').where('id', '=', row.id).execute()
    }
  }
  await db.deleteFrom('trigger').where('id', '=', target.triggerId).execute()
  await db.deleteFrom('thread').where('id', '=', target.threadId).execute()
  if (createdChannel)
    await db.deleteFrom('channel').where('id', '=', 'ds-bot').execute()
  await db.destroy()
})

describe('主编排提问', () => {
  it('只要求问题正文，选项必须有标签且标记必须为布尔值', () => {
    expect(validateArgs(questionParameters, { question: '进展如何？' })).toEqual([])
    expect(validateArgs(questionParameters, input)).toEqual([])
    for (const args of [{}, { ...input, options: [{ description: '没标签' }] }, { ...input, multiSelect: 'false' }, { ...input, allowCustom: 1 }])
      expect(validateArgs(questionParameters, args)).not.toEqual([])
  })

  it('同一触发下并发重试只保留一个问题，选项变化时分别保留文字和卡片', async () => {
    const args = { ...input, triggerId: target.triggerId, privateField: '不应发送' }
    const [first, again] = await Promise.all([enqueueQuestion(target, args), enqueueQuestion(target, args)])
    expect(first.id).toBe(again.id)
    expect(first).toMatchObject({ ...target, type: 'user', origin: 'orchestrator', kind: 'ask', status: 'pending', replyPurpose: null })
    expect(first.dedupeKey).toMatch(/^ask:/)
    expect(first.message).toBe('选择发布时间\n下周生效\n单选，也可自填：\n1. 早上：上午九点\n2. 晚上')
    const other = await enqueueQuestion(target, { ...input, options: [{ label: '中午' }, { label: '下午' }] })
    expect(other.id).not.toBe(first.id)
    expect((await loadQuestion(other.id))?.options).toEqual([{ label: '中午' }, { label: '下午' }])
    expect(await loadQuestion(first.id)).toEqual(input)
  })

  it('保留摘要且旧提问仍可按原文读取', async () => {
    const row = await enqueueQuestion({ threadId: null, triggerId: null, projectId: null }, { question: '部署采用哪种策略？', summary: '证书过期，当前不会发布。', detail: '任务已通过测试。', options: [{ label: '重试' }, { label: '暂停' }] })
    expect(row.actionKind).toBe('question')
    expect((await loadQuestion(row.id))?.summary).toBe('证书过期，当前不会发布。')
    expect((await loadQuestion(row.id))?.options?.map(option => option.label)).toEqual(['重试', '暂停'])
  })

  it('面板保留全部文字，私聊编号清单仍是普通问题', async () => {
    const panel = await enqueueQuestion({ threadId: null, triggerId: null, projectId: null }, { ...input, question: id })
    expect(panel.message).toBe(`${id}\n下周生效\n单选，也可自填：\n1. 早上：上午九点\n2. 晚上`)
    expect((await loadQuestion(panel.id))?.options).toEqual(input.options)
    const question = '请选择？\n1. 早上\n2. 晚上'
    const plain = await enqueueQuestion(target, { question })
    expect(plain.message).toBe(question)
    expect(await loadQuestion(plain.id)).toEqual({ question })
  })

  it('卡片元数据写入失败时问题不进入可投递队列', async () => {
    await sql`CREATE TEMP TRIGGER reject_question BEFORE INSERT ON source_state BEGIN SELECT RAISE(ABORT, 'reject_question'); END`.execute(db)
    try {
      const prompt = { ...input, question: '事务回滚' }
      await expect(enqueueQuestion(target, prompt)).rejects.toThrow('reject_question')
      expect((await db.inbox.listOutgoing()).some(row => row.threadId === target.threadId && row.message.startsWith(prompt.question))).toBe(false)
    }
    finally {
      await sql`DROP TRIGGER reject_question`.execute(db)
    }
  })
})
