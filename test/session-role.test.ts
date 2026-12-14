import type { ResolvedSessionIdentity, SessionRoleCandidate } from '@/utils/session-role'
import { describe, expect, it } from 'vitest'
import { dicts } from '@/client/locale'
import { resolveSessionRole, sessionRoleCopy } from '@/client/ui/session-role/role'
import { resolveVerifiedSessionRoles } from '@/utils/session-role'

describe('/api/supermesh/session/role 与 session.resolve 对齐', () => {
  it('只保留通过 session.resolve 且角色与归属一致的会话，预设被改写或已归档的会话不再误报', async () => {
    const candidates: SessionRoleCandidate[] = [
      { sessionId: 's-orchestrator', role: 'orchestrator' },
      { sessionId: 's-role-mismatch', role: 'orchestrator' },
      { sessionId: 's-manager-ok', role: 'manager', projectId: 'p1' },
      { sessionId: 's-manager-overwritten', role: 'manager', projectId: 'p2' },
      { sessionId: 's-manager-wrong-owner', role: 'manager', projectId: 'p3' },
      { sessionId: 's-supervisor-ok', role: 'supervisor', supervisorId: 'sup1' },
      { sessionId: 's-supervisor-stale', role: 'supervisor', supervisorId: 'sup2' },
      { sessionId: 's-worker-ok', role: 'worker', workerId: 's-worker-ok' },
      { sessionId: 's-worker-archived', role: 'worker', workerId: 's-worker-archived' },
    ]
    const resolved = new Map<string, ResolvedSessionIdentity | null>([
      ['s-orchestrator', { role: 'orchestrator' }],
      ['s-role-mismatch', { role: 'manager', projectId: 'p1' }],
      ['s-manager-ok', { role: 'manager', projectId: 'p1' }],
      ['s-manager-overwritten', null],
      ['s-manager-wrong-owner', { role: 'manager', projectId: 'p-other' }],
      ['s-supervisor-ok', { role: 'supervisor', supervisorId: 'sup1' }],
      ['s-supervisor-stale', null],
      ['s-worker-ok', { role: 'worker', projectId: 'p1', ticketId: 'T-1', workerId: 's-worker-ok' }],
      ['s-worker-archived', null],
    ])

    const sessions = await resolveVerifiedSessionRoles(candidates, async id => resolved.get(id) ?? null)

    expect(sessions).toEqual([
      { sessionId: 's-orchestrator', role: 'orchestrator' },
      { sessionId: 's-manager-ok', role: 'manager' },
      { sessionId: 's-supervisor-ok', role: 'supervisor' },
      { sessionId: 's-worker-ok', role: 'worker' },
    ])
  })

  it('去重重复候选并跳过绑定冲突的异常记录，不影响其它有效角色会话', async () => {
    const candidates: SessionRoleCandidate[] = [
      { sessionId: 's-conflict', role: 'manager', projectId: 'p1' },
      { sessionId: 's-worker', role: 'worker', workerId: 's-worker' },
      { sessionId: 's-worker', role: 'worker', workerId: 's-worker' },
    ]

    const sessions = await resolveVerifiedSessionRoles(candidates, async (id) => {
      if (id === 's-conflict')
        throw new Error('session_binding_conflict')
      return { role: 'worker', workerId: id }
    })

    expect(sessions).toEqual([{ sessionId: 's-worker', role: 'worker' }])
  })

  it('非绑定冲突的底层错误继续向上抛出，不静默吞错', async () => {
    await expect(resolveVerifiedSessionRoles(
      [{ sessionId: 's-boom', role: 'orchestrator' }],
      async () => { throw new Error('disk_io_error') },
    )).rejects.toThrow('disk_io_error')
  })
})

describe('角色标识展示', () => {
  it('角色表优先于预设，Worker 会话即使继承普通预设也能识别，旧 worker 预设可离线兜底', () => {
    const roles = [{ sessionId: 'w-1', role: 'worker' as const }, { sessionId: 'p-1', role: 'manager' as const }]

    expect(resolveSessionRole('w-1', roles, 'standard')).toBe('worker')
    expect(resolveSessionRole('w-legacy', undefined, 'worker')).toBe('worker')
    expect(resolveSessionRole('p-blank', undefined, 'manager')).toBe('manager')
    expect(resolveSessionRole('sup-blank', undefined, 'supervisor')).toBe('supervisor')
    expect(resolveSessionRole('ordinary-orchestrator-draft', [], 'orchestrator')).toBeNull()
  })

  it('各角色展示元数据与中英文词典条目完整对齐', () => {
    for (const role of ['orchestrator', 'manager', 'supervisor', 'worker'] as const) {
      const copy = sessionRoleCopy(role)
      expect(dicts.zh[copy.labelKey]).toBeTruthy()
      expect(dicts.en[copy.labelKey]).toBeTruthy()
      expect(dicts.zh[copy.hintKey]).toBeTruthy()
      expect(dicts.en[copy.hintKey]).toBeTruthy()
      expect(copy.tone).toBe(role === 'worker' ? 'warning' : 'info')
    }
  })
})
