import { describe, expect, it } from 'vitest'
import { deriveTicketState } from '@/utils/ticket-state'

const ticket = { status: 'idle' as const, prepareError: null as string | null, prUrl: null as string | null, prState: null as 'open' | 'closed' | 'merged' | null }
const ended = { status: 'ended' as const, reportState: 'progress' as const, endedReason: 'completed' as const }
const running = { status: 'running' as const, reportState: 'progress' as const, endedReason: null }

describe('工单阶段派生', () => {
  it('等待新触发的 idle 工单显示等待触发并忽略过期准备错误', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, prepareError: 'worktree_branch_conflict' },
      latestWorker: ended,
      pendingAsk: false,
    })).toEqual({ stage: 'idle', prepareError: null, pendingAsk: false })
    expect(deriveTicketState({
      ticket: { ...ticket, prepareError: 'worktree_branch_conflict' },
      latestWorker: { status: 'ended', reportState: null, endedReason: 'completed' },
      pendingAsk: false,
    })).toEqual({ stage: 'idle', prepareError: null, pendingAsk: false })
    expect(deriveTicketState({
      ticket: { ...ticket, prepareError: 'worktree_branch_conflict' },
      pendingAsk: false,
    })).toEqual({ stage: 'idle', prepareError: null, pendingAsk: false })
  })

  it('历史已完成工单忽略过期的准备错误并显示已结束', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'completed', prepareError: 'worktree_branch_conflict' },
      latestWorker: ended,
      pendingAsk: false,
    })).toEqual({ stage: 'ended', prepareError: null, pendingAsk: false })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'done', prepareError: 'worktree_branch_conflict' },
      latestWorker: ended,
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

  it('待回答的 ask 让运行中或等待触发的工单都进入需要人阶段', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running' },
      latestWorker: running,
      pendingAsk: true,
    })).toMatchObject({ stage: 'needs_human', pendingAsk: true })
    expect(deriveTicketState({
      ticket: { ...ticket },
      latestWorker: ended,
      pendingAsk: true,
    })).toMatchObject({ stage: 'needs_human', pendingAsk: true })
  })

  it('ready 报告有打开的变更请求时待审核，没有变更请求时以终态为准', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'review', prUrl: 'https://github.com/o/r/pull/1', prState: 'open' },
      latestWorker: { status: 'ended', reportState: 'ready', endedReason: 'completed' },
      pendingAsk: false,
    })).toMatchObject({ stage: 'review', prepareError: null })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'completed' },
      latestWorker: { status: 'ended', reportState: 'ready', endedReason: 'completed' },
      pendingAsk: false,
    })).toMatchObject({ stage: 'ended', prepareError: null })
  })

  it('ready 报告没有变更请求但票仍是 idle 时保持等待触发', () => {
    expect(deriveTicketState({
      ticket: { ...ticket },
      latestWorker: { status: 'ended', reportState: 'ready', endedReason: 'completed' },
      pendingAsk: false,
    })).toMatchObject({ stage: 'idle', prepareError: null })
  })

  it('dropped 的终态票显示已结束，停止与后台回收后的 idle 票显示等待触发', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'completed', prepareError: 'worktree_branch_conflict' },
      latestWorker: { status: 'ended', reportState: 'dropped', endedReason: 'completed' },
      pendingAsk: false,
    })).toEqual({ stage: 'ended', prepareError: null, pendingAsk: false })
    for (const latestWorker of [
      { status: 'ended' as const, reportState: 'progress' as const, endedReason: 'stopped' as const },
      { status: 'ended' as const, reportState: null, endedReason: 'completed' as const },
    ]) {
      expect(deriveTicketState({
        ticket: { ...ticket, prepareError: 'worktree_branch_conflict' },
        latestWorker,
        pendingAsk: false,
      })).toEqual({ stage: 'idle', prepareError: null, pendingAsk: false })
    }
  })

  it('失败报告和失败结算进入需要人阶段', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running' },
      latestWorker: { status: 'running', reportState: 'failed', endedReason: null },
      pendingAsk: false,
    })).toMatchObject({ stage: 'needs_human' })
    expect(deriveTicketState({
      ticket: { ...ticket, prepareError: 'worktree_branch_conflict' },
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
      ticket: { ...ticket, status: 'completed', prepareError: 'boom' },
      latestWorker: ended,
      pendingAsk: true,
    })).toEqual({ stage: 'ended', prepareError: null, pendingAsk: true })
  })
})
