import { defineHandler } from 'h3'
import { db } from '@/database'
import { delivery } from '@/service/delivery'
import { session } from '@/service/session'
import { formatDeliveryError, formatDeliveryTarget } from '@/utils/display'

export default defineHandler(async () => {
  const [projects, runningWorkers, queuedWorkers, blocked, orchestratorSessionId] = await Promise.all([
    db.project.listAll(),
    db.worker.listRunning(),
    db.worker.listQueued(),
    delivery.listBlocked(),
    session.findOrchestrator(),
  ])
  const bindings = [
    ...(orchestratorSessionId ? [{ sessionId: orchestratorSessionId }] : []),
    ...projects.flatMap(item => item.orchestratorSessionId ? [{ sessionId: item.orchestratorSessionId }] : []),
  ]
  const activities = await Promise.all(bindings.map(async binding => await session.resolve(binding.sessionId) ? await session.activity(binding.sessionId) : { running: false, background: false, queued: false }))
  const failed = blocked[0]
  const failedThread = failed?.thread ?? null
  const active = activities.some(activity => activity.running || activity.background)
  const queued = queuedWorkers.length > 0 || activities.some(activity => activity.queued)
  return {
    state: failed ? 'delivery_failed' : runningWorkers.length || active ? 'running' : queued ? 'queued' : 'idle',
    reason: failed ? [formatDeliveryError(failed.deliveryError) ?? '投递失败', failedThread ? formatDeliveryTarget(failedThread) : null].filter(Boolean).join(' · ') : null,
  }
})
