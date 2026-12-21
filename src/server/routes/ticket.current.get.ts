import { defineHandler } from 'h3'
import { db } from '@/database'
import { deriveTicketState, latestWorker } from '@/utils/ticket-state'

export default defineHandler(async () => {
  const [runningWorkers, queuedWorkers, openTickets] = await Promise.all([
    db.worker.listRunning(),
    db.worker.listQueued(),
    db.ticket.listOpen(),
  ])
  const runningTicketIds = new Set(runningWorkers.map(worker => worker.ticketId))
  const activeWorkers = [...new Map([...queuedWorkers, ...runningWorkers].map(worker => [worker.id, worker])).values()]
  const ticketMap = new Map(openTickets.map(ticket => [ticket.id, ticket]))
  for (const ticket of await Promise.all([...new Set(activeWorkers.map(worker => worker.ticketId))].filter(id => !ticketMap.has(id)).map(id => db.ticket.findById(id)))) {
    if (ticket)
      ticketMap.set(ticket.id, ticket)
  }
  const tickets = [...ticketMap.values()].filter(ticket => !['done', 'cancelled'].includes(ticket.status) || runningTicketIds.has(ticket.id))
  return Promise.all(tickets.map(async (ticket) => {
    const [workers, inbox] = await Promise.all([db.worker.listByTicket(ticket.id), db.inbox.listByTicket(ticket.id)])
    const state = deriveTicketState({
      ticket,
      latestWorker: latestWorker(workers) ?? null,
      pendingAsk: inbox.some(message => message.kind === 'ask' && message.status === 'pending'),
    })
    return { ...ticket, prepareError: state.prepareError, needsHuman: state.needsHuman, pendingAsk: state.pendingAsk }
  }))
})
