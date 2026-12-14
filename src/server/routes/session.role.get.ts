import type { SessionRoleCandidate } from '@/utils/session-role'
import { defineHandler } from 'h3'
import { db } from '@/database'
import { session } from '@/service/session'
import { storage } from '@/storage'
import { orchestratorId } from '@/storage/orchestrator'
import { resolveVerifiedSessionRoles } from '@/utils/session-role'

export default defineHandler(async () => {
  const [orchestratorSessionId, projects, supervisors, workerSessionIds] = await Promise.all([
    orchestratorId(() => storage.getItem<string>('orchestrator.id')),
    db.project.listAll(),
    db.supervisor.listByStatus('active'),
    db.worker.listCurrentSessionIds(),
  ])
  const candidates: SessionRoleCandidate[] = [
    ...(orchestratorSessionId ? [{ sessionId: orchestratorSessionId, role: 'orchestrator' as const }] : []),
    ...projects.flatMap(project => project.orchestratorSessionId ? [{ sessionId: project.orchestratorSessionId, role: 'manager' as const, projectId: project.id }] : []),
    ...supervisors.flatMap(supervisor => supervisor.sessionId ? [{ sessionId: supervisor.sessionId, role: 'supervisor' as const, supervisorId: supervisor.id }] : []),
    ...workerSessionIds.map(sessionId => ({ sessionId, role: 'worker' as const, workerId: sessionId })),
  ]
  return {
    sessions: await resolveVerifiedSessionRoles(candidates, id => session.resolve(id)),
  }
})
