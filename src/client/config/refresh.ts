import type { QueryClient } from '@tanstack/react-query'
import { keys } from '@/client/config/query-keys'

const ticketResources = [keys.pending, keys.ticket, keys.status, keys.worker, keys.node, keys.edge, keys.group, keys.topic, keys.message, keys.session]
const answerResources = [...ticketResources, keys.project, keys.repository, keys.trigger, keys.thread, keys.chat]

export async function refreshTickets(client: QueryClient): Promise<void> {
  await Promise.all(ticketResources.map(queryKey => client.invalidateQueries({ queryKey })))
}

export async function refreshAnswer(client: QueryClient): Promise<void> {
  await Promise.all([
    ...answerResources.map(queryKey => client.invalidateQueries({ queryKey })),
    client.invalidateQueries({ queryKey: keys.channel, exact: true }),
  ])
}

export async function refreshChatChannels(client: QueryClient): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: keys.channel, exact: true }),
    client.invalidateQueries({ queryKey: keys.mainAgent, exact: true }),
    client.invalidateQueries({ queryKey: keys.chat }),
    client.invalidateQueries({ queryKey: keys.node }),
  ])
}
