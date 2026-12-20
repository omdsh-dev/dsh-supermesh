import { describe, expect, it } from 'vitest'
import { deriveTicketState } from '@/utils/ticket-state'

const ticket = { status: 'done' as const, prepareError: null as string | null, prUrl: null as string | null, prState: null as 'open' | 'closed' | 'merged' | null }
const ended = { status: 'ended' as const, reportState: null as 'ready' | 'failed' | 'dropped' | null, endedReason: 'completed' as const }
const running = { status: 'running' as const, reportState: null as 'ready' | 'failed' | 'dropped' | null, endedReason: null }

describe('工单阶段派生', () => {
  it('历史已完成工单忽略过期的准备错误并显示已结束', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'done', prepareError: 'worktree_branch_conflict' },
      latestWorker: ended,
      pendingAsk: false,
    })).toEqual({ stage: 'ended', prepareError: null, pendingAsk: false })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'done', prepareError: 'worktree_branch_conflict' },
      pendingAsk: false,
    })).toEqual({ stage: 'ended', prepareError: null, pendingAsk: false })
  })

  it('仍在运行的 Worker 分支冲突保留诊断信息但阶段仍是运行中', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running', prepareError: 'worktree_branch_conflict' },
      latestWorker: running,
      pendingAsk: false,
    })).toEqual({ stage: 'running', prepareError: 'worktree_branch_conflict', pendingAsk: false })
  })

  it('待回答的 ask 让运行中或待验收的工单都进入需要人阶段', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running' },
      latestWorker: running,
      pendingAsk: true,
    })).toMatchObject({ stage: 'needs_human', pendingAsk: true })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'ready' },
      latestWorker: ended,
      pendingAsk: true,
    })).toMatchObject({ stage: 'needs_human', pendingAsk: true })
  })

  it('ready 状态或 ready 报告进入待审核，已结束工单归为已结束', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'ready', prUrl: 'https://github.com/o/r/pull/1', prState: 'open' },
      latestWorker: { status: 'ended', reportState: 'ready', endedReason: 'completed' },
      pendingAsk: false,
    })).toMatchObject({ stage: 'review', prepareError: null })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'ready' },
      pendingAsk: false,
    })).toMatchObject({ stage: 'review', prepareError: null })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running' },
      latestWorker: { status: 'ended', reportState: 'ready', endedReason: 'completed' },
      pendingAsk: false,
    })).toMatchObject({ stage: 'review', prepareError: null })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'done' },
      latestWorker: { status: 'ended', reportState: 'ready', endedReason: 'completed' },
      pendingAsk: false,
    })).toMatchObject({ stage: 'ended', prepareError: null })
  })

  it('dropped、停止与后台回收的已结束 Worker 忽略过期准备错误', () => {
    for (const latestWorker of [
      { status: 'ended' as const, reportState: 'dropped' as const, endedReason: 'completed' as const },
      { status: 'ended' as const, reportState: null, endedReason: 'stopped' as const },
      { status: 'ended' as const, reportState: null, endedReason: 'completed' as const },
    ]) {
      expect(deriveTicketState({
        ticket: { ...ticket, status: 'running', prepareError: 'worktree_branch_conflict' },
        latestWorker,
        pendingAsk: false,
      })).toEqual({ stage: 'running', prepareError: null, pendingAsk: false })
      expect(deriveTicketState({
        ticket: { ...ticket, status: 'done', prepareError: 'worktree_branch_conflict' },
        latestWorker,
        pendingAsk: false,
      })).toEqual({ stage: 'ended', prepareError: null, pendingAsk: false })
    }
  })

  it('失败报告和失败结算进入需要人阶段', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running' },
      latestWorker: { status: 'running', reportState: 'failed', endedReason: null },
      pendingAsk: false,
    })).toMatchObject({ stage: 'needs_human' })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running', prepareError: 'worktree_branch_conflict' },
      latestWorker: { status: 'ended', reportState: null, endedReason: 'failed' },
      pendingAsk: false,
    })).toMatchObject({ stage: 'needs_human', prepareError: 'worktree_branch_conflict' })
  })

  it('排队中的 Worker 与未派工的票显示排队中，准备错误只作为诊断', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'queued', prepareError: 'project_not_found' },
      latestWorker: { status: 'queued', reportState: null, endedReason: null },
      pendingAsk: false,
    })).toEqual({ stage: 'queued', prepareError: 'project_not_found', pendingAsk: false })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'queued', prepareError: 'project_not_found' },
      pendingAsk: false,
    })).toEqual({ stage: 'queued', prepareError: 'project_not_found', pendingAsk: false })
  })

  it('终态票忽略残留准备错误且以终态为准', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'cancelled', prepareError: 'boom' },
      latestWorker: running,
      pendingAsk: true,
    })).toEqual({ stage: 'cancelled', prepareError: null, pendingAsk: true })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'done', prepareError: 'boom' },
      latestWorker: ended,
      pendingAsk: true,
    })).toEqual({ stage: 'ended', prepareError: null, pendingAsk: true })
  })
})
