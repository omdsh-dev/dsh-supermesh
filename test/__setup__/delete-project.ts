import { db } from '@/database'

export async function deleteProjectRows(projectIds: readonly string[]): Promise<void> {
  const ids = [...new Set(projectIds)]
  if (!ids.length)
    return
  const ticketIds = (await db.selectFrom('ticket').select('id').where('projectId', 'in', ids).execute()).map(row => row.id)
  const threadIds = (await db.selectFrom('thread').select('id').where('projectId', 'in', ids).execute()).map(row => row.id)
  const triggerIds = threadIds.length
    ? [...new Set((await db.selectFrom('trigger_thread').select('triggerId').where('threadId', 'in', threadIds).execute()).map(row => row.triggerId))]
    : []

  if (ticketIds.length) {
    await db.deleteFrom('trigger_handback').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('trigger_fanout').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('trigger_disposition').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('inbox').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('ticket_authorization').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('ticket_media').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('ticket_link').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('ticket_repository').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('worker').where('ticketId', 'in', ticketIds).execute()
    await db.deleteFrom('ticket_thread').where('ticketId', 'in', ticketIds).execute()
  }
  if (triggerIds.length) {
    await db.deleteFrom('trigger_handback').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger_fanout').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger_route').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger_disposition').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('ticket_authorization').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('ticket_media').where('sourceTriggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger_thread').where('triggerId', 'in', triggerIds).execute()
    await db.deleteFrom('trigger').where('id', 'in', triggerIds).execute()
  }
  if (ticketIds.length)
    await db.deleteFrom('ticket').where('id', 'in', ticketIds).execute()
  if (threadIds.length)
    await db.deleteFrom('trigger_thread').where('threadId', 'in', threadIds).execute()
  await db.deleteFrom('inbox').where('projectId', 'in', ids).execute()
  await db.deleteFrom('thread').where('projectId', 'in', ids).execute()
  await db.deleteFrom('project').where('id', 'in', ids).execute()
}
