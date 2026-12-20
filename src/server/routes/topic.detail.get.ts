import type { TopicEvent } from '@/service/topic'
import { defineHandler, getQuery } from 'h3'
import { topic } from '@/service/topic'

export default defineHandler(async (event): Promise<TopicEvent[]> => {
  const query = getQuery<{ id?: string }>(event)
  const id = typeof query.id === 'string' ? query.id.trim() : ''
  if (!id)
    return []
  return topic.detail(id)
})
