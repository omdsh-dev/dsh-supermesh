import type { MemorySnapshot } from '@/service/memory.types'
import { defineHandler, getRouterParam, HTTPError } from 'h3'
import { mainAgent } from '@/service/main-agent'
import { memory } from '@/service/memory'

export default defineHandler(async (event): Promise<MemorySnapshot> => {
  const id = getRouterParam(event, 'id', { decode: true })
  if (!id?.trim())
    throw new HTTPError({ status: 400, message: 'invalid_main_agent_id' })
  const found = await mainAgent.find(id)
  if (!found)
    throw new HTTPError({ status: 404, message: 'main_agent_not_found' })
  return memory.read(found.id)
})
