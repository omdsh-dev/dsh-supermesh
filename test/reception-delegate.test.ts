import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const at = '2026-12-20T09:15:00.000Z'
let db: typeof import('@/database').db
let delegateTool: typeof import('@/ai/reception/tools/delegate').delegate_to_orchestrator
let inboxService: typeof import('@/service/inbox').inbox
let sessionService: typeof import('@/service/session').session
let tempHome: string
let previousHome: string | undefined

beforeAll(async () => {
  const root = resolve('.temp')
  await mkdir(root, { recursive: true })
  tempHome = await mkdtemp(join(root, 'reception-delegate-'))
  previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = tempHome
  const [database, delegateModule, inboxModule, sessionModule] = await Promise.all([
    import('@/database'),
    import('@/ai/reception/tools/delegate'),
    import('@/service/inbox'),
    import('@/service/session'),
  ])
  db = database.db
  delegateTool = delegateModule.delegate_to_orchestrator
  inboxService = inboxModule.inbox
  sessionService = sessionModule.session
})

afterAll(async () => {
  vi.restoreAllMocks()
  if (db)
    await db.destroy()
  if (previousHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousHome
  const root = resolve('.temp')
  if (tempHome && (resolve(tempHome).startsWith(`${root}\\`) || resolve(tempHome).startsWith(`${root}/`)))
    await rm(tempHome, { recursive: true, force: true })
})

describe('前台 delegate_to_orchestrator 多次委派', () => {
  it('同一 triggerId 首次委派结案后，审批通过再次委派与催办均会创建新的 pending 邮件', async () => {
    const suffix = randomUUID().slice(0, 8)
    const threadId = `feishu:oc_test_${suffix}:om_root_${suffix}`
    const triggerId = `${threadId}:msg:om_msg_${suffix}`

    await db.insertInto('channel').values({ id: 'feishu', name: 'Feishu', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.thread.record({ id: threadId, channelId: 'feishu', refId: `oc_test_${suffix}`, kind: 'chat', title: '测试群', url: null, createdAt: at, updatedAt: at })
    await db.trigger.ingest({ id: triggerId, channelId: 'feishu', threadId, kind: 'comment', actorName: 'admin', human: 1, mentioned: 1, text: '@Ops小助手 看下问题', url: null, at, ref: `om_msg_${suffix}` })

    vi.spyOn(sessionService, 'resolve').mockResolvedValue({ role: 'reception', mainAgentId: 'default' } as never)
    const deliverSpy = vi.spyOn(inboxService, 'deliver').mockResolvedValue(undefined)
    const exec = { agent: { session: { id: `reception-session-${suffix}` } } } as never

    const firstRaw = await delegateTool.execute({
      summary: '排查 better-sidebar 侧边对话安装回落问题',
      details: '只读排查根因并回报。',
      triggerId,
    }, exec)
    const first = JSON.parse(String(firstRaw)) as { id: string, status: string }
    expect(first.status).toBe('queued')
    expect(await db.inbox.findById(first.id)).toMatchObject({ status: 'pending', triggerId, type: 'orchestrator' })

    // 首次只读排查完成后结案
    await db.inbox.markDone(first.id, '2026-12-20T09:16:00.000Z')

    // 管理员批准 Plan 后，带同一 triggerId 再次委派建单
    const secondRaw = await delegateTool.execute({
      summary: '已批准建单：修复 better-sidebar 侧边对话安装回落问题',
      details: '管理员已批准，请立即调用 dispatch_ticket 派发工单。',
      triggerId,
    }, exec)
    const second = JSON.parse(String(secondRaw)) as { id: string, status: string, deduplicated?: boolean }
    expect(second.id).not.toBe(first.id)
    expect(second.status).toBe('queued')
    expect(second.deduplicated).toBeUndefined()
    expect(await db.inbox.findById(second.id)).toMatchObject({ status: 'pending', triggerId, type: 'orchestrator' })

    // 相同内容仍在 pending 时去重
    const dupRaw = await delegateTool.execute({
      summary: '已批准建单：修复 better-sidebar 侧边对话安装回落问题',
      details: '管理员已批准，请立即调用 dispatch_ticket 派发工单。',
      triggerId,
    }, exec)
    const dup = JSON.parse(String(dupRaw)) as { id: string, status: string, deduplicated?: boolean }
    expect(dup.id).toBe(second.id)
    expect(dup.deduplicated).toBe(true)

    // 不同标题/正文的催办即使上一条仍 pending 也允许新建一条待办唤醒主编排
    const nudgeRaw = await delegateTool.execute({
      summary: '催办：better-sidebar 修复单审批已过但工单仍未建出',
      details: '请立即确认委派并派单。',
      triggerId,
    }, exec)
    const nudge = JSON.parse(String(nudgeRaw)) as { id: string, status: string }
    expect(nudge.id).not.toBe(second.id)
    expect(nudge.status).toBe('queued')
    expect(await db.inbox.findById(nudge.id)).toMatchObject({ status: 'pending', triggerId, type: 'orchestrator' })
    expect(deliverSpy).toHaveBeenCalledTimes(4)
  })
})
