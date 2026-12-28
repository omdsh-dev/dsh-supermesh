import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { db } from '@/database'
import { result } from '@/service/result'
import { setting } from '@/service/setting'
import { timeline } from '@/service/timeline'
import { triggerRouting } from '@/service/trigger-routing'
import { deriveTicketState, isTicketClosed, latestWorker, summarizeTicketPullRequests, workerAwaitingReport } from '@/utils/ticket-state'
import { workerQueueStatus } from '@/utils/worker-slots'

export default defineHandler(async (event) => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_ticket' })
  const ticket = await db.ticket.findById(id)
  if (!ticket)
    throw new HTTPError({ status: 404, message: 'not_found' })
  const [project, repositories, mediaRows, executions, outgoing, incoming, subscriptions, contextLinks, inbox, authorizations, followups, settings, runningWorkers, queuedWorkers, timelineSnapshot] = await Promise.all([
    db.project.findById(ticket.projectId),
    db.ticketRepository.listWithRepositoryByTicket(id),
    db.ticketMedia.listByTicket(id),
    db.worker.listByTicket(id),
    db.ticketLink.listByTicket(id),
    db.ticketLink.listByRelated(id),
    db.ticketThread.listSubscriptionsByTicket(id),
    db.ticketThread.listContextByTicket(id),
    db.inbox.listByTicket(id),
    db.ticketAuthorization.listByTicket(id),
    triggerRouting.ticketFollowups(id),
    setting.load(),
    db.worker.listRunning(),
    db.worker.listQueued(),
    timeline.readForTicket(id).catch(() => null),
  ])
  const threads = (await Promise.all(subscriptions.map(link => db.thread.findById(link.threadId)))).filter(topic => topic !== undefined)
  const topics = await Promise.all(threads.map(async thread => ({ ...thread, issueState: await db.ticketThread.issueState(thread) })))
  const triggers = (await Promise.all(topics.map(topic => db.trigger.listByThread(topic.id)))).flat()
  const contexts = (await Promise.all(contextLinks.map(async (link) => {
    const topic = await db.thread.findById(link.threadId)
    if (!topic)
      return null
    return {
      ...link,
      thread: { ...topic, issueState: await db.ticketThread.issueState(topic) },
      triggers: await db.trigger.listByThread(link.threadId, 20),
    }
  }))).filter(item => item !== null)
  const dependencies = [...outgoing, ...incoming.filter(link => !outgoing.some(other => other.ticketId === link.ticketId && other.relatedId === link.relatedId && other.kind === link.kind))]
  const latestWorkerRow = latestWorker(executions)
  const pendingAsk = inbox.some(message => message.kind === 'ask' && message.status === 'pending')
  const state = deriveTicketState({
    ticket,
    latestWorker: latestWorkerRow ?? null,
    pendingAsk,
  })
  const queue = workerQueueStatus(settings, runningWorkers, queuedWorkers, id)
  const waitingForSlot = ticket.status === 'queued' && queue.position !== null && !ticket.paused && !state.prepareError
  const canRetry = !isTicketClosed(ticket.status) && !ticket.paused
    && !(latestWorkerRow && (latestWorkerRow.status === 'running' || latestWorkerRow.status === 'queued'))
    && (Boolean(state.prepareError)
      || Boolean(latestWorkerRow && (latestWorkerRow.reportState === 'failed' || latestWorkerRow.endedReason === 'failed'))
      || Boolean(workerAwaitingReport(latestWorkerRow) && !pendingAsk))
  const prSummary = summarizeTicketPullRequests(repositories)
  const media = mediaRows.map(item => ({
    id: item.id,
    role: item.role,
    kind: item.kind,
    name: item.name,
    mimeType: item.mimeType,
    caption: item.caption,
    url: `/api/supermesh/ticket/${encodeURIComponent(id)}/media/${encodeURIComponent(item.id)}`,
    createdAt: item.createdAt,
  }))
  const origin = event.url.origin && event.url.origin !== 'null' ? event.url.origin : undefined
  return {
    ticket: { ...ticket, prepareError: state.prepareError },
    needsHuman: state.needsHuman,
    pendingAsk: state.pendingAsk,
    prSummary,
    project: project ?? null,
    repositories,
    media,
    timeline: timelineSnapshot,
    resultUrl: result.buildResultUrl(id, origin),
    executions,
    dependencies,
    subscriptions,
    topics,
    contexts,
    triggers,
    inbox,
    authorizations,
    followups,
    queue: { ...queue, waitingForSlot },
    canRetry,
  }
})
