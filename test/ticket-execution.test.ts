import { describe, expect, it } from 'vitest'
import { executionAwaitingReport, executionFailure, formatTicketDuration, inactiveRunningBadge, latestExecution, orderTimelineTasks, pickLatestReportHighlight, timelineTrackTasks } from '@/client/pages/ticket/model'

describe('工单执行失败展示', () => {
  it('只读取最新一次执行，新的执行不会继承旧的失败状态', () => {
    const failed = { createdAt: '2026-01-01T00:00:00.000Z', reportState: 'failed' as const, report: '构建失败', endedReason: 'failed' as const, endedAt: '2026-01-01T00:01:00.000Z' }
    const retried = { createdAt: '2026-01-01T00:02:00.000Z', reportState: null, report: null, endedReason: null, endedAt: null }
    expect(latestExecution([failed, retried])).toBe(retried)
    expect(executionFailure(latestExecution([failed, retried]))).toBeNull()
    const failedLater = { ...failed, createdAt: '2026-01-01T00:03:00.000Z' }
    expect(executionFailure(latestExecution([retried, failedLater]))).toEqual({ report: '构建失败', at: '2026-01-01T00:01:00.000Z' })
  })

  it('从 reportState 或结束原因识别失败，并保留摘要', () => {
    expect(executionFailure({ createdAt: '2026-01-01T00:00:00.000Z', reportState: 'failed', report: '  测试没有通过  ', endedReason: null })).toEqual({ report: '测试没有通过', at: null })
    expect(executionFailure({ createdAt: '2026-01-01T00:00:00.000Z', reportState: null, report: null, endedReason: 'failed', endedAt: '2026-01-01T00:02:00.000Z' })).toEqual({ report: '', at: '2026-01-01T00:02:00.000Z' })
    expect(executionFailure({ createdAt: '2026-01-01T00:00:00.000Z', reportState: 'ready', report: '完成', endedReason: 'completed' })).toBeNull()
    expect(executionFailure()).toBeNull()
  })

  it('未汇报正常结束与已收口交付可区分，历史 completed+NULL 按待命未汇报展示', () => {
    expect(executionAwaitingReport({ createdAt: '2026-01-01T00:00:00.000Z', status: 'ended', endedReason: 'idle', reportState: null })).toBe(true)
    expect(executionAwaitingReport({ createdAt: '2026-01-01T00:00:00.000Z', status: 'ended', endedReason: 'completed', reportState: null })).toBe(true)
    expect(executionAwaitingReport({ createdAt: '2026-01-01T00:00:00.000Z', status: 'ended', endedReason: 'completed', reportState: 'ready' })).toBe(false)
    expect(executionAwaitingReport({ createdAt: '2026-01-01T00:00:00.000Z', status: 'ended', endedReason: 'failed', reportState: null })).toBe(false)
    expect(executionAwaitingReport({ createdAt: '2026-01-01T00:00:00.000Z', status: 'ended', endedReason: 'stopped', reportState: null })).toBe(false)

    const base = { status: 'running' as const, activeSessionId: null, needsHuman: true, pendingAsk: false, latestWorkerEndedReason: 'idle', latestWorkerReportState: null }
    expect(inactiveRunningBadge(base)).toEqual({ label: 'ticketWorkerIdle', tone: 'warning' })
    expect(inactiveRunningBadge({ ...base, latestWorkerEndedReason: 'completed' })).toEqual({ label: 'ticketWorkerIdle', tone: 'warning' })
    expect(inactiveRunningBadge({ ...base, pendingAsk: true })).toEqual({ label: 'ticketWorkerWaitingHuman', tone: 'warning' })
    expect(inactiveRunningBadge({ ...base, latestWorkerEndedReason: 'completed', latestWorkerReportState: 'ready', needsHuman: false })).toEqual({ label: 'ticketWorkerWaitingRecovery', tone: 'quiet' })
  })
})

describe('工单 Timeline 摘要与时长格式化', () => {
  it('按父子层级排序任务并提取非取消叶子节点作为分段进度轨道', () => {
    const tasks = [
      { id: 't1', parent: null, title: '主流程', status: 'active' as const, priority: 'P1' as const, note: '', done: [1, 2] as [number, number] },
      { id: 't1a', parent: 't1', title: '子步骤 A', status: 'done' as const, priority: null, note: '', done: [1, 1] as [number, number] },
      { id: 't1b', parent: 't1', title: '子步骤 B', status: 'active' as const, priority: 'P0' as const, note: '', done: [0, 1] as [number, number] },
      { id: 't2', parent: null, title: '废弃步骤', status: 'retired' as const, priority: null, note: '', done: [0, 0] as [number, number] },
      { id: 't3', parent: null, title: '收尾验证', status: 'pending' as const, priority: null, note: '', done: [0, 1] as [number, number] },
    ]
    const ordered = orderTimelineTasks(tasks)
    expect(ordered.map(item => [item.task.id, item.depth])).toEqual([
      ['t1', 0],
      ['t1a', 1],
      ['t1b', 1],
      ['t2', 0],
      ['t3', 0],
    ])
    const track = timelineTrackTasks(tasks)
    expect(track.map(item => item.id)).toEqual(['t1a', 't1b', 't3'])
  })

  it('汇报摘要按不确定性 -> 人工操作 -> 进展的优先级选取', () => {
    expect(pickLatestReportHighlight({
      id: 'r1',
      end: 1000,
      progress: ['完成接口改造'],
      uncertainties: ['缺少测试环境凭据'],
      userActions: ['补充 .env'],
    })).toEqual({ kind: 'uncertainty', text: '缺少测试环境凭据' })

    expect(pickLatestReportHighlight({
      id: 'r2',
      end: 2000,
      progress: ['完成接口改造'],
      uncertainties: ['   '],
      userActions: ['请确认合并方式'],
    })).toEqual({ kind: 'action', text: '请确认合并方式' })

    expect(pickLatestReportHighlight({
      id: 'r3',
      end: 3000,
      progress: ['已通过 12 个单测'],
      uncertainties: [],
      userActions: [],
    })).toEqual({ kind: 'progress', text: '已通过 12 个单测' })

    expect(pickLatestReportHighlight(null)).toBeNull()
  })

  it('正确计算排队等待与执行耗时', () => {
    expect(formatTicketDuration({
      status: 'running',
      createdAt: '2026-01-01T00:00:00.000Z',
      startedAt: '2026-01-01T00:01:00.000Z',
      endedAt: null,
      latestWorkerEndedAt: null,
    }, '2026-01-01T00:13:30.000Z')).toBe('12m 30s')

    expect(formatTicketDuration({
      status: 'queued',
      createdAt: '2026-01-01T00:00:00.000Z',
      startedAt: null,
      endedAt: null,
      latestWorkerEndedAt: null,
    }, '2026-01-01T01:02:05.000Z')).toBe('1h 2m 5s')
  })
})
