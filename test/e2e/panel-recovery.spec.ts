import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    seedRecoveryFixture: () => Promise<{
      projectId: string
      ticketId: string
      otherTicketId: string
      failedWorkerId: string
      sourceThreadId: string
      followedThreadId: string
      contextThreadId: string
      rejectedTriggerId: string
      followedTriggerId: string
      pendingInboxId: string
    }>
    uiOpen: (hash: string) => Promise<void>
    uiClickButton: (pattern: string, options?: { inDialog?: boolean }) => Promise<string>
    uiClickRowButton: (rowPattern: string, buttonPattern: string) => Promise<void>
    uiWaitForText: (pattern: string) => Promise<void>
    uiStopwatch: () => Promise<{ status: string[], alerts: string[] }>
    supermeshAnonymousRequest: (path: string, method: string, body?: unknown) => Promise<{ status: number, body: unknown }>
    recoveryDbState: (ticketId: string) => Promise<{ ticket: { id: string, status: string, paused: number, prepareError: string | null } | undefined, workers: { id: string, status: string, endedReason: string | null, reportState: string | null, report: string | null, startedAt: string | null }[] }>
  }
}

const zhEn = (zh: string, en: string) => `^(?:${zh}|${en})$`

describe('面板人工兜底动作在真实隔离 DSH 实例中的交互', () => {
  beforeAll(async () => {
    await commands.launchDsh()
    await commands.openDshPage()
  })

  afterEach(async () => {
    await commands.supermeshRequest('/api/supermesh/processing', 'POST', { paused: false })
  })

  afterAll(async () => {
    await commands.closeDsh()
  })

  it('未授权请求不能调用人工兜底接口', async () => {
    const processing = await commands.supermeshAnonymousRequest('/api/supermesh/processing', 'GET')
    expect(processing.status).toBe(401)
    const retry = await commands.supermeshAnonymousRequest('/api/supermesh/ticket/T-missing/retry', 'POST')
    expect(retry.status).toBe(401)
    const reevaluate = await commands.supermeshAnonymousRequest('/api/supermesh/trigger/reevaluate', 'POST', { triggerId: 'missing' })
    expect(reevaluate.status).toBe(401)
    const unsubscribe = await commands.supermeshAnonymousRequest('/api/supermesh/thread/unsubscribe', 'POST', { threadId: 'missing' })
    expect(unsubscribe.status).toBe(401)
  })

  it('ticket 详情 Retry 重新排队 Worker，并可在订阅列表解除来源订阅', async () => {
    const fixture = await commands.seedRecoveryFixture()
    await commands.uiOpen(`#/ticket/${encodeURIComponent(fixture.ticketId)}`)
    await commands.uiWaitForText(`修复登录超时并补充回归测试`)
    await commands.uiClickButton(zhEn('重试', 'Retry'))
    await commands.uiClickButton(zhEn('确认重试', 'Retry'), { inDialog: true })
    await commands.uiWaitForText(zhEn('已重新排队 Worker.*', 'Worker queued again.*'))
    const state = await commands.recoveryDbState(fixture.ticketId)
    expect(state.workers).toHaveLength(1)
    expect(state.workers[0]).toMatchObject({ id: fixture.failedWorkerId })
    expect(state.workers[0]!.reportState).not.toBe('failed')
    expect(['queued', 'running', 'ended']).toContain(state.workers[0]!.status)

    await commands.uiWaitForText(`话题订阅|Thread subscriptions`)
    await commands.uiClickRowButton(`修复登录超时问题|Repair login timeout`, zhEn('解除订阅', 'Unsubscribe'))
    await commands.uiClickButton(zhEn('确认解除', 'Unsubscribe'), { inDialog: true })
    await commands.uiWaitForText(zhEn('已解除订阅.*', 'Unsubscribed;.*'))
    const detail = await commands.supermeshRequest(`/api/supermesh/ticket/${encodeURIComponent(fixture.ticketId)}`, 'GET')
    expect(detail.status).toBe(200)
    const detailBody = detail.body as { subscriptions: { threadId: string }[], contexts: { threadId: string }[] }
    expect(detailBody.subscriptions.map(item => item.threadId)).not.toContain(fixture.sourceThreadId)
    expect(detailBody.subscriptions.map(item => item.threadId)).toContain(fixture.followedThreadId)
    expect(detailBody.contexts.map(item => item.threadId)).toContain(fixture.contextThreadId)
    const threads = await commands.supermeshRequest('/api/supermesh/thread', 'GET')
    expect(threads.status).toBe(200)
    expect((threads.body as { id: string }[]).some(item => item.id === fixture.sourceThreadId)).toBe(true)
  })

  it('thread 详情 Evaluate again 重新进入原路由，并可解除话题的全部订阅', async () => {
    const fixture = await commands.seedRecoveryFixture()
    await commands.supermeshRequest('/api/supermesh/setting', 'PATCH', { administrators: ['guest'] })
    await commands.uiOpen(`#/trigger/${encodeURIComponent(fixture.sourceThreadId)}`)
    await commands.uiWaitForText(`修复登录超时问题`)
    await commands.uiClickButton(zhEn('重新评估', 'Evaluate again'))
    await commands.uiClickButton(zhEn('确认重新评估', 'Evaluate again'), { inDialog: true })
    await commands.uiWaitForText(zhEn('已重新评估并进入原路由.*', 'Evaluated again and routed.*'))
    const topic = await commands.supermeshRequest(`/api/supermesh/topic/detail?id=${encodeURIComponent(fixture.sourceThreadId)}`, 'GET')
    expect(topic.status).toBe(200)
    const events = topic.body as { id: string, canReevaluate: boolean, dispositions: { stage: string, outcome: string }[] }[]
    const event = events.find(item => item.id === fixture.rejectedTriggerId)
    expect(event?.dispositions).toEqual(expect.arrayContaining([expect.objectContaining({ stage: 'admission', outcome: 'admitted' })]))
    expect(event?.canReevaluate).toBe(false)

    await commands.uiClickButton(zhEn('解除全部订阅', 'Unsubscribe all'))
    await commands.uiClickButton(zhEn('确认解除', 'Unsubscribe'), { inDialog: true })
    await commands.uiWaitForText(zhEn('已解除 .* 个工单订阅.*', 'Removed .* ticket subscriptions.*'))
    const updated = await commands.supermeshRequest(`/api/supermesh/topic/detail?id=${encodeURIComponent(fixture.sourceThreadId)}`, 'GET')
    expect((updated.body as { tickets: string[] }[]).every(item => item.tickets.length === 0)).toBe(true)
    const ticket = await commands.supermeshRequest(`/api/supermesh/ticket/${encodeURIComponent(fixture.ticketId)}`, 'GET')
    const ticketBody = ticket.body as { subscriptions: { threadId: string }[], inbox: { id: string, triggerId: string | null, status: string }[] }
    expect(ticketBody.subscriptions.map(item => item.threadId)).not.toContain(fixture.sourceThreadId)
    expect(ticketBody.subscriptions.map(item => item.threadId)).toContain(fixture.followedThreadId)
    expect(ticketBody.inbox.find(item => item.triggerId === fixture.rejectedTriggerId)?.status).toBe('cancelled')
  })

  it('执行/行动中心全局 Pause/Resume 持久化并可阻止重试，恢复后继续', async () => {
    const fixture = await commands.seedRecoveryFixture()
    await commands.uiOpen('#/')
    await commands.uiWaitForText(zhEn('暂停处理', 'Pause processing'))
    await commands.uiClickButton(zhEn('暂停处理', 'Pause processing'))
    await commands.uiClickButton(zhEn('暂停处理', 'Pause processing'), { inDialog: true })
    await commands.uiWaitForText(zhEn('已暂停全局处理.*', 'Global processing paused:.*'))
    const paused = await commands.supermeshRequest('/api/supermesh/processing', 'GET')
    expect(paused.body).toMatchObject({ paused: true })
    const retry = await commands.supermeshRequest(`/api/supermesh/ticket/${encodeURIComponent(fixture.ticketId)}/retry`, 'POST')
    expect(retry).toMatchObject({ status: 409, body: { message: 'processing_paused' } })

    await commands.restartDsh()
    await commands.openDshPage()
    const persisted = await commands.supermeshRequest('/api/supermesh/processing', 'GET')
    expect(persisted.body).toMatchObject({ paused: true })
    await commands.uiOpen('#/')
    await commands.uiWaitForText(zhEn('恢复处理', 'Resume processing'))
    await commands.uiClickButton(zhEn('恢复处理', 'Resume processing'))
    await commands.uiClickButton(zhEn('恢复处理', 'Resume processing'), { inDialog: true })
    await commands.uiWaitForText(zhEn('已恢复全局处理.*', 'Global processing resumed:.*'))
    const resumed = await commands.supermeshRequest('/api/supermesh/processing', 'GET')
    expect(resumed.body).toMatchObject({ paused: false })
    expect(await commands.getDshErrors()).toEqual([])
  })
})
