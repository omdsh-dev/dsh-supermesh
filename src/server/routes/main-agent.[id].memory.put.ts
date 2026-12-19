import type { MemoryLimits, MemorySection, MemorySnapshot } from '@/service/memory.types'
import { defineHandler, getRouterParam, HTTPError, readBody } from 'h3'
import { mainAgent } from '@/service/main-agent'
import { isMemorySection, memory } from '@/service/memory'

interface MemoryPutBody {
  markdown?: string
  upsert?: { id?: string, section: MemorySection, content: string }
  deleteId?: string
  limits?: Partial<MemoryLimits> | null
}

export default defineHandler(async (event): Promise<MemorySnapshot> => {
  const id = getRouterParam(event, 'id', { decode: true })
  const body = await readBody<MemoryPutBody>(event)
  if (!id?.trim() || !body || typeof body !== 'object' || Array.isArray(body))
    throw new HTTPError({ status: 400, message: 'invalid_memory_payload' })
  const found = await mainAgent.find(id)
  if (!found)
    throw new HTTPError({ status: 404, message: 'main_agent_not_found' })
  try {
    let handled = false
    if (body.limits !== undefined) {
      await memory.setLimits(found.id, body.limits)
      handled = true
    }
    if (typeof body.markdown === 'string')
      return await memory.replaceMarkdown(found.id, body.markdown)
    if (body.deleteId !== undefined) {
      if (typeof body.deleteId !== 'string' || !body.deleteId.trim())
        throw new TypeError('invalid_memory_entry_id')
      return (await memory.remove(found.id, body.deleteId)).snapshot
    }
    if (body.upsert && typeof body.upsert === 'object') {
      if (!isMemorySection(body.upsert.section) || typeof body.upsert.content !== 'string')
        throw new TypeError('invalid_memory_payload')
      return (await memory.upsert(found.id, body.upsert)).snapshot
    }
    if (handled)
      return await memory.read(found.id)
    throw new TypeError('invalid_memory_payload')
  }
  catch (error) {
    const message = error instanceof Error ? error.message : 'memory_save_failed'
    throw new HTTPError({ status: 400, message })
  }
})
