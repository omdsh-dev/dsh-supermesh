import { defineHandler } from 'h3'
import { db } from '@/database'
import { channel } from '@/service/channel'
import { session } from '@/service/session'
import { deriveTicketState, latestWorker } from '@/utils/ticket-state'

export default defineHandler(async () => {
  const [projects, runningWorkers, queuedWorkers, openTickets, channelCatalog] = await Promise.all([
    db.project.listAll(),
    db.worker.listRunning(),
    db.worker.listQueued(),
    db.ticket.listOpen(),
    channel.list(),
  ])
  async function activity(id: string | null, role: 'orchestrator' | 'manager', projectId?: string) {
    if (!id)
      return { sessionId: null as string | null, status: 'not_created' }
    const identity = await session.resolve(id)
    if (identity?.role !== role || (role === 'manager' && identity.projectId !== projectId))
      return { sessionId: null as string | null, status: 'not_created' }
    const state = await session.activity(id)
    return { sessionId: id, status: state.running ? 'running' : state.background ? 'background' : state.queued ? 'queued' : 'idle' }
  }
  const orchestrator = await activity(await session.findOrchestrator(), 'orchestrator')
  const managerBindings = await Promise.all(projects.map(async item => ({ id: item.id, ...await activity(item.orchestratorSessionId ?? null, 'manager', item.id) })))
  const managerSessions = new Map(managerBindings.map(item => [item.id, item]))
  const activeWorkers = [...new Map([...queuedWorkers, ...runningWorkers].map(worker => [worker.id, worker])).values()]
  const runningTicketIds = new Set(runningWorkers.map(worker => worker.ticketId))
  const ticketMap = new Map(openTickets.map(ticket => [ticket.id, ticket]))
  for (const ticket of await Promise.all([...new Set(activeWorkers.map(worker => worker.ticketId))].filter(id => !ticketMap.has(id)).map(id => db.ticket.findById(id)))) {
    if (ticket)
      ticketMap.set(ticket.id, ticket)
  }
  const currentTickets = [...ticketMap.values()].filter(ticket => !['closed', 'done', 'completed', 'cancelled'].includes(ticket.status) || runningTicketIds.has(ticket.id))
  const currentTicketIds = new Set(currentTickets.map(ticket => ticket.id))
  const currentWorkers = activeWorkers.filter(worker => currentTicketIds.has(worker.ticketId) && (worker.status === 'running' || !['closed', 'done', 'completed', 'cancelled'].includes(ticketMap.get(worker.ticketId)!.status)))
  const currentProjects = projects.filter(item => ['running', 'background', 'queued'].includes(managerSessions.get(item.id)!.status) || currentTickets.some(ticket => ticket.projectId === item.id))
  const hasRuntime = currentTickets.length > 0 || currentProjects.length > 0 || ['running', 'background', 'queued'].includes(orchestrator.status)
  const channels = channelCatalog.filter(item => item.configured && item.supported && currentTickets.some(ticket => ticket.channelId === item.id))
  return [
    ...(channels.length ? [{ id: 'channel', kind: 'channel', label: channels.map(item => item.name).join(' · '), status: 'configured', projectId: null as string | null, ticketId: null as string | null, sessionId: null as string | null }] : []),
    ...(hasRuntime ? [{ id: 'orchestrator', kind: 'orchestrator', label: orchestrator.sessionId ?? '', status: orchestrator.status, projectId: null as string | null, ticketId: null as string | null, sessionId: orchestrator.sessionId }] : []),
    ...currentProjects.map(item => ({ id: `manager:${item.id}`, kind: 'manager', label: item.name, status: managerSessions.get(item.id)!.status, projectId: item.id, ticketId: null as string | null, sessionId: managerSessions.get(item.id)!.sessionId })),
    ...await Promise.all(currentTickets.map(async (ticket) => {
      const [workers, inbox] = await Promise.all([db.worker.listByTicket(ticket.id), db.inbox.listByTicket(ticket.id)])
      const state = deriveTicketState({
        ticket,
        latestWorker: latestWorker(workers) ?? null,
        pendingAsk: inbox.some(message => message.kind === 'ask' && message.status === 'pending'),
      })
      return { id: `ticket:${ticket.id}`, kind: 'ticket', label: ticket.title, status: ticket.paused ? 'paused' : state.stage, projectId: ticket.projectId, ticketId: ticket.id, sessionId: null as string | null }
    })),
    ...currentWorkers.map(worker => ({ id: `worker:${worker.id}`, kind: 'worker', label: worker.title, status: worker.status, projectId: ticketMap.get(worker.ticketId)!.projectId, ticketId: worker.ticketId, sessionId: worker.status === 'running' ? worker.id : null })),
  ]
})
