export type SessionRoleCandidate
  = | { readonly sessionId: string, readonly role: 'reception', readonly mainAgentId?: string }
    | { readonly sessionId: string, readonly role: 'orchestrator', readonly mainAgentId?: string }
    | { readonly sessionId: string, readonly role: 'manager', readonly projectId: string }
    | { readonly sessionId: string, readonly role: 'supervisor', readonly supervisorId: string }
    | { readonly sessionId: string, readonly role: 'worker', readonly workerId: string }

export interface ResolvedSessionIdentity {
  readonly role: SessionRoleCandidate['role']
  readonly mainAgentId?: string
  readonly projectId?: string
  readonly supervisorId?: string
  readonly ticketId?: string
  readonly workerId?: string
}

export type VerifiedSessionRole
  = | { sessionId: string, role: 'reception', mainAgentId?: string }
    | { sessionId: string, role: 'orchestrator', mainAgentId?: string }
    | { sessionId: string, role: 'manager' }
    | { sessionId: string, role: 'supervisor' }
    | { sessionId: string, role: 'worker' }

function matchesSessionRole(candidate: SessionRoleCandidate, identity: ResolvedSessionIdentity | null): boolean {
  if (!identity || identity.role !== candidate.role)
    return false
  if (candidate.role === 'reception' || candidate.role === 'orchestrator')
    return !candidate.mainAgentId || identity.mainAgentId === candidate.mainAgentId
  if (candidate.role === 'manager')
    return identity.projectId === candidate.projectId
  if (candidate.role === 'supervisor')
    return identity.supervisorId === candidate.supervisorId
  if (candidate.role === 'worker')
    return identity.workerId === candidate.workerId
  return true
}

export async function resolveVerifiedSessionRoles(
  candidates: readonly SessionRoleCandidate[],
  resolve: (id: string) => Promise<ResolvedSessionIdentity | null>,
): Promise<VerifiedSessionRole[]> {
  const seen = new Set<string>()
  const unique = candidates.filter((candidate) => {
    if (!candidate.sessionId || seen.has(candidate.sessionId))
      return false
    seen.add(candidate.sessionId)
    return true
  })
  const entries = await Promise.all(unique.map(async (candidate): Promise<VerifiedSessionRole | null> => {
    try {
      const identity = await resolve(candidate.sessionId)
      if (!matchesSessionRole(candidate, identity))
        return null
      return (candidate.role === 'orchestrator' || candidate.role === 'reception') && identity?.mainAgentId && identity.mainAgentId !== 'default'
        ? { sessionId: candidate.sessionId, role: candidate.role, mainAgentId: identity.mainAgentId }
        : { sessionId: candidate.sessionId, role: candidate.role }
    }
    catch (error) {
      if (error instanceof Error && error.message === 'session_binding_conflict')
        return null
      throw error
    }
  }))
  return entries.filter((entry): entry is VerifiedSessionRole => entry !== null)
}
