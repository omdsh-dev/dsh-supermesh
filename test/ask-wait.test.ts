import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, describe, expect, it } from 'vitest'

const tempRoot = resolve(process.cwd(), '.temp')
mkdirSync(tempRoot, { recursive: true })
const sandboxRoot = mkdtempSync(join(tempRoot, 'ask-wait-test-'))
const previousDshHome = process.env.DSH_HOME
process.env.DSH_HOME = join(sandboxRoot, 'dsh-home')

const { db } = await import('@/database')
const { askScopeKeyOf, askWait } = await import('@/service/ask-wait')
const { inbox } = await import('@/service/inbox')

afterAll(async () => {
  askWait.interruptAll('test_teardown')
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  await rm(sandboxRoot, { recursive: true, force: true }).catch(() => undefined)
})

async function waitUntil(predicate: () => boolean, timeoutMs = 1000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!predicate() && Date.now() < deadline)
    await new Promise(resolve => setTimeout(resolve, 5))
}

describe('持久异步阻塞、可打断与可续等的 askWait 机制', () => {
  it('收到新消息时打断等待但不关闭原 ask，后续可传同一 askId 续等并拿到最终回复', async () => {
    const suffix = randomUUID().slice(0, 6)
    const row = await db.inbox.enqueueAsk({
      type: 'user',
      origin: 'orchestrator',
      kind: 'ask',
      mainAgentId: 'default',
      message: `需要确认方案 ${suffix}`,
      dedupeKey: `ask:wait-test:${suffix}`,
    })
    const scopeKey = askScopeKeyOf({ role: 'orchestrator', mainAgentId: 'default' })
    const sessionId = `orch-sess-${suffix}`

    const firstWait = askWait.wait({ askId: row.id, sessionId, scopeKey })
    await waitUntil(() => askWait.isSessionWaiting(sessionId))
    expect(askWait.isSessionWaiting(sessionId)).toBe(true)
    expect(askWait.hasWaiterForAsk(row.id)).toBe(true)

    const interruptedCount = askWait.interruptScope(scopeKey, '收到群内新消息')
    expect(interruptedCount).toBe(1)

    const firstOutcome = await firstWait
    expect(firstOutcome).toMatchObject({
      status: 'interrupted',
      askId: row.id,
      reason: 'new_incoming_message',
      detail: '收到群内新消息',
    })
    expect(askWait.isSessionWaiting(sessionId)).toBe(false)

    const stillOpen = await db.inbox.findById(row.id)
    expect(stillOpen?.status).toBe('pending')

    const secondWait = askWait.wait({ askId: row.id, sessionId, scopeKey })
    await waitUntil(() => askWait.isSessionWaiting(sessionId))
    expect(askWait.isSessionWaiting(sessionId)).toBe(true)

    await inbox.answerAskByUser(row.id, '采用方案 B')
    const secondOutcome = await secondWait
    expect(secondOutcome).toEqual({
      status: 'answered',
      askId: row.id,
      answer: '采用方案 B',
    })
  })

  it('用户关闭/忽略 ask 卡片时立即唤醒等待中的调用并返回 dismissed', async () => {
    const suffix = randomUUID().slice(0, 6)
    const row = await db.inbox.enqueueAsk({
      type: 'user',
      origin: 'reception',
      kind: 'ask',
      mainAgentId: 'default',
      message: `请确认是否继续 ${suffix}`,
      dedupeKey: `ask:dismiss-test:${suffix}`,
    })
    const scopeKey = askScopeKeyOf({ role: 'reception', mainAgentId: 'default' })
    const sessionId = `rec-sess-${suffix}`

    const waiting = askWait.wait({ askId: row.id, sessionId, scopeKey })
    await waitUntil(() => askWait.isSessionWaiting(sessionId))

    await inbox.dismissAskByUser(row.id, '用户已在话题内直接回复，无需再处理')
    const outcome = await waiting
    expect(outcome).toEqual({
      status: 'dismissed',
      askId: row.id,
      reason: '用户已在话题内直接回复，无需再处理',
    })
  })
})
