import { describe, expect, it } from 'vitest'
import { ticketBranch, worktreeBranch } from '@/utils/branch'

describe('worktree branch naming', () => {
  it('derives stable supermesh/<ticketId> branch names across repositories', () => {
    expect(ticketBranch('T-013')).toBe('supermesh/T-013')
    expect(worktreeBranch('Fix blank session dock entry', 'T-013')).toBe('supermesh/T-013')
    expect(worktreeBranch('修复登录重试', 'T-024')).toBe('supermesh/T-024')
  })

  it('sanitizes unsafe characters and falls back when ticketId is blank', () => {
    expect(ticketBranch(' T/024:alpha ')).toBe('supermesh/T-024-alpha')
    expect(ticketBranch('---')).toBe('supermesh/ticket')
    expect(ticketBranch('')).toBe('supermesh/ticket')
  })

  it('produces distinct deterministic branches for different tickets', () => {
    expect(worktreeBranch('修复登录重试', 'T-024')).toBe(worktreeBranch('另一个标题', 'T-024'))
    expect(worktreeBranch('修复登录重试', 'T-024')).not.toBe(worktreeBranch('修复登录重试', 'T-025'))
  })
})
