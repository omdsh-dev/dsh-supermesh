import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { db } from '@/database'
import { setting } from '@/service/setting'
import { triggerRouting } from '@/service/trigger-routing'
import { deriveTicketState, latestWorker } from '@/utils/ticket-state'
import { workerQueueStatus } from '@/utils/worker-slots'

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_ticket' })
  const ticket = await db.ticket.findById(id)
  if (!ticket)
    throw new HTTPError({ status: 404, message: 'not_found' })
  const [project, executions, outgoing, incoming, subscriptions, contextLinks, inbox, authorizations, followups, settings, runningWorkers, queuedWorkers] = await Promise.all([
    db.project.findById(ticket.projectId),
    db.worker.listByTicket(id),
    db.ticketLink.listByTicket(id),
    db.ticketLink.listByRelated(id),
    db.ticketThread.listByTicket(id),
    db.ticketContextThread.listEntries(id),
    db.inbox.listByTicket(id),
    db.ticketAuthorization.listByTicket(id),
    triggerRouting.ticketFollowups(id),
    setting.load(),
    db.worker.listRunning(),
    db.worker.listQueued(),
  ])
  const threads = (await Promise.all(subscriptions.map(link => db.thread.findById(link.threadId)))).filter(topic => topic !== undefined)
  const topics = await Promise.all(threads.map(async thread => ({ ...thread, issueState: await db.ticketThread.issueState(thread) })))
  const triggers = (await Promise.all(topics.map(topic => db.trigger.listByThread(topic.id)))).flat()
  const ruleMatches = (await db.triggerDisposition.listByTicket(id)).filter(row => row.stage === 'rule')
  const contexts = await Promise.all(contextLinks.map(async (context) => {
    const topic = (await db.thread.findById(context.threadId)) ?? context.thread
    return {
      ...context,
      thread: { ...topic, issueState: await db.ticketThread.issueState(topic) },
      triggers: await db.trigger.listByThread(context.threadId, 20),
    }
  }))
  const dependencies = [...outgoing, ...incoming.filter(link => !outgoing.some(other => other.ticketId === link.ticketId && other.relatedId === link.relatedId && other.kind === link.kind))]
  const state = deriveTicketState({
    ticket,
    latestWorker: latestWorker(executions) ?? null,
    pendingAsk: inbox.some(message => message.kind === 'ask' && message.status === 'pending'),
  })
  const queue = workerQueueStatus(settings, runningWorkers, queuedWorkers, id)
  const waitingForSlot = ticket.status === 'queued' && queue.position !== null && !ticket.paused && !state.prepareError
  return {
    ticket: { ...ticket, prepareError: state.prepareError },
    stage: state.stage,
    project: project ?? null,
    executions,
    dependencies,
    subscriptions,
    topics,
    contexts,
    triggers,
    ruleMatches: ruleMatches.map(row => ({ ruleId: row.outcome, reason: row.reason, at: row.at, triggerId: row.triggerId })),
    inbox,
    authorizations,
    followups,
    queue: { ...queue, waitingForSlot },
  }
})
