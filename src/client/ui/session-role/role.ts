import type { GetApiSupermeshSessionRoleResponse } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'

export type SessionRoleEntry = GetApiSupermeshSessionRoleResponse['sessions'][number]
export type SessionRole = SessionRoleEntry['role']

export interface SessionRoleCopy {
  readonly labelKey: Extract<DshSupermeshKey, `sessionRole${Capitalize<SessionRole>}`>
  readonly hintKey: Extract<DshSupermeshKey, `sessionRole${Capitalize<SessionRole>}Hint`>
  readonly tone: 'info' | 'warning'
}

const ROLE_COPY: Record<SessionRole, SessionRoleCopy> = {
  reception: { labelKey: 'sessionRoleReception', hintKey: 'sessionRoleReceptionHint', tone: 'info' },
  orchestrator: { labelKey: 'sessionRoleOrchestrator', hintKey: 'sessionRoleOrchestratorHint', tone: 'info' },
  manager: { labelKey: 'sessionRoleManager', hintKey: 'sessionRoleManagerHint', tone: 'info' },
  supervisor: { labelKey: 'sessionRoleSupervisor', hintKey: 'sessionRoleSupervisorHint', tone: 'info' },
  worker: { labelKey: 'sessionRoleWorker', hintKey: 'sessionRoleWorkerHint', tone: 'warning' },
}

export function sessionRoleCopy(role: SessionRole): SessionRoleCopy {
  return ROLE_COPY[role]
}

/** 会话真实角色：插件按 session.resolve 对齐后的角色表优先，预设只用来兜底刚建出的空白角色会话。 */
export function resolveSessionRole(
  sessionId: string | undefined,
  sessions: readonly SessionRoleEntry[] | undefined,
  sessionPreset?: string,
): SessionRole | null {
  if (sessionId !== undefined) {
    const matched = sessions?.find(item => item.sessionId === sessionId)
    if (matched)
      return matched.role
  }
  return sessionPreset === 'reception' || sessionPreset === 'manager' || sessionPreset === 'supervisor' || sessionPreset === 'worker' ? sessionPreset : null
}
