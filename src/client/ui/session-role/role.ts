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
  worker: { labelKey: 'sessionRoleWorker', hintKey: 'sessionRoleWorkerHint', tone: 'warning' },
}

export function sessionRoleCopy(role: SessionRole): SessionRoleCopy {
  return ROLE_COPY[role]
}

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
  return sessionPreset === 'reception' || sessionPreset === 'manager' || sessionPreset === 'worker' ? sessionPreset : null
}
