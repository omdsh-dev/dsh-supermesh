import type { DshSupermeshKey } from '@/client/locale'

export type SessionRole = 'main' | 'project' | 'supervisor' | 'worker'

export interface SessionRoleEntry {
  readonly sessionId: string
  readonly role: SessionRole
}

export interface SessionRoleCopy {
  readonly labelKey: Extract<DshSupermeshKey, 'sessionRoleMain' | 'sessionRoleProject' | 'sessionRoleSupervisor' | 'sessionRoleWorker'>
  readonly hintKey: Extract<DshSupermeshKey, 'sessionRoleMainHint' | 'sessionRoleProjectHint' | 'sessionRoleSupervisorHint' | 'sessionRoleWorkerHint'>
  readonly tone: 'info' | 'warning'
}

const ROLE_COPY: Record<SessionRole, SessionRoleCopy> = {
  main: { labelKey: 'sessionRoleMain', hintKey: 'sessionRoleMainHint', tone: 'info' },
  project: { labelKey: 'sessionRoleProject', hintKey: 'sessionRoleProjectHint', tone: 'info' },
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
  if (sessionPreset === 'manager')
    return 'project'
  if (sessionPreset === 'supervisor')
    return 'supervisor'
  if (sessionPreset === 'worker')
    return 'worker'
  return null
}
