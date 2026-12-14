import { describe, expect, it } from 'vitest'
import { executionFailure, latestExecution } from '@/client/pages/ticket/model'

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
})
