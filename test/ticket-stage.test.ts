import { describe, expect, it } from 'vitest'
import { deriveTicketState, summarizeTicketPullRequests } from '@/utils/ticket-state'

const ticket = { status: 'done' as const, paused: 0, prepareError: null as string | null }
const ended = { status: 'ended' as const, reportState: null as 'ready' | 'failed' | 'dropped' | null, endedReason: 'completed' as const }
const running = { status: 'running' as const, reportState: null as 'ready' | 'failed' | 'dropped' | null, endedReason: null }

describe('工单状态与正交标记派生', () => {
  it('历史已完成工单忽略过期的准备错误并保持 done', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'done', prepareError: 'worktree_branch_conflict' },
      latestWorker: ended,
      pendingAsk: false,
    })).toEqual({ status: 'done', needsHuman: false, paused: false, prepareError: null, pendingAsk: false })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'done', prepareError: 'worktree_branch_conflict' },
      pendingAsk: false,
    })).toEqual({ status: 'done', needsHuman: false, paused: false, prepareError: null, pendingAsk: false })
  })

  it('仍在运行的 Worker 分支冲突保留诊断信息且不误报 needsHuman', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running', prepareError: 'worktree_branch_conflict' },
      latestWorker: running,
      pendingAsk: false,
    })).toEqual({ status: 'running', needsHuman: false, paused: false, prepareError: 'worktree_branch_conflict', pendingAsk: false })
  })

  it('待回答的 ask 让运行中或待验收的工单标记 needsHuman', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running' },
      latestWorker: running,
      pendingAsk: true,
    })).toMatchObject({ status: 'running', needsHuman: true, pendingAsk: true })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'ready' },
      latestWorker: ended,
      pendingAsk: true,
    })).toMatchObject({ status: 'ready', needsHuman: true, pendingAsk: true })
  })

  it('ready 保持 ready 且不自动标 needsHuman，终态工单保持终态', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'ready' },
      latestWorker: { status: 'ended', reportState: 'ready', endedReason: 'completed' },
      pendingAsk: false,
    })).toMatchObject({ status: 'ready', needsHuman: false, prepareError: null })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'done' },
      latestWorker: { status: 'ended', reportState: 'ready', endedReason: 'completed' },
      pendingAsk: false,
    })).toMatchObject({ status: 'done', needsHuman: false, prepareError: null })
  })

  it('dropped 与停止的已结束 Worker 忽略过期准备错误，历史未汇报完成记录仍需处理', () => {
    for (const [latestWorker, needsHuman] of [
      [{ status: 'ended' as const, reportState: 'dropped' as const, endedReason: 'completed' as const }, false],
      [{ status: 'ended' as const, reportState: null, endedReason: 'stopped' as const }, false],
      [{ status: 'ended' as const, reportState: null, endedReason: 'completed' as const }, true],
    ] as const) {
      expect(deriveTicketState({
        ticket: { ...ticket, status: 'running', prepareError: 'worktree_branch_conflict' },
        latestWorker,
        pendingAsk: false,
      })).toEqual({ status: 'running', needsHuman, paused: false, prepareError: null, pendingAsk: false })
      expect(deriveTicketState({
        ticket: { ...ticket, status: 'done', prepareError: 'worktree_branch_conflict' },
        latestWorker,
        pendingAsk: false,
      })).toEqual({ status: 'done', needsHuman: false, paused: false, prepareError: null, pendingAsk: false })
    }
  })

  it('未汇报正常结束与 ready 汇报在派生态上可区分', () => {
    for (const latestWorker of [
      { status: 'ended' as const, reportState: null, endedReason: 'idle' as const },
      { status: 'ended' as const, reportState: null, endedReason: 'completed' as const },
    ]) {
      expect(deriveTicketState({
        ticket: { ...ticket, status: 'running', prepareError: null },
        latestWorker,
        pendingAsk: false,
      })).toMatchObject({ status: 'running', needsHuman: true, prepareError: null })
    }
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'ready', prepareError: null },
      latestWorker: { status: 'ended', reportState: 'ready', endedReason: 'completed' },
      pendingAsk: false,
    })).toMatchObject({ status: 'ready', needsHuman: false })
  })

  it('失败报告和失败结算标记 needsHuman', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running' },
      latestWorker: { status: 'running', reportState: 'failed', endedReason: null },
      pendingAsk: false,
    })).toMatchObject({ status: 'running', needsHuman: true })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'running', prepareError: 'worktree_branch_conflict' },
      latestWorker: { status: 'ended', reportState: null, endedReason: 'failed' },
      pendingAsk: false,
    })).toMatchObject({ status: 'running', needsHuman: true, prepareError: 'worktree_branch_conflict' })
  })

  it('排队中的 Worker 与未派工的票保持 queued，准备错误只作为诊断', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'queued', prepareError: 'project_not_found' },
      latestWorker: { status: 'queued', reportState: null, endedReason: null },
      pendingAsk: false,
    })).toEqual({ status: 'queued', needsHuman: false, paused: false, prepareError: 'project_not_found', pendingAsk: false })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'queued', prepareError: 'project_not_found' },
      pendingAsk: false,
    })).toEqual({ status: 'queued', needsHuman: false, paused: false, prepareError: 'project_not_found', pendingAsk: false })
  })

  it('终态票忽略残留准备错误且 needsHuman 与 pendingAsk 恒为 false', () => {
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'cancelled', prepareError: 'boom' },
      latestWorker: running,
      pendingAsk: true,
    })).toEqual({ status: 'cancelled', needsHuman: false, paused: false, prepareError: null, pendingAsk: false })
    expect(deriveTicketState({
      ticket: { ...ticket, status: 'done', prepareError: 'boom' },
      latestWorker: ended,
      pendingAsk: true,
    })).toEqual({ status: 'done', needsHuman: false, paused: false, prepareError: null, pendingAsk: false })
  })

  it('summarizeTicketPullRequests 从仓库列表聚合 PR 与最差 CI 状态', () => {
    expect(summarizeTicketPullRequests([
      { prUrl: 'https://github.com/o/a/pull/1', prState: 'merged', ciState: 'passing' },
      { prUrl: 'https://github.com/o/b/pull/2', prState: 'open', ciState: 'failing' },
    ])).toEqual({
      prUrl: 'https://github.com/o/b/pull/2',
      prState: 'open',
      ciState: 'failing',
      prCount: 2,
    })
  })
})
