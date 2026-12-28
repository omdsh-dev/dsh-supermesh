import type { ProcessingState, ProcessingUpdate } from '@/service/processing.types'
import { storage } from '@/storage'
import { defineService } from '@/utils/service'

const defaults: ProcessingState = { paused: false, updatedAt: '' }
let writing: Promise<void> = Promise.resolve()

async function read(): Promise<ProcessingState> {
  const value = await storage.getItem('processing.json')
  if (value === null)
    return { ...defaults }
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('invalid_processing_state')
  const { paused, updatedAt } = value as Record<string, unknown>
  if (typeof paused !== 'boolean' || (updatedAt !== undefined && typeof updatedAt !== 'string'))
    throw new Error('invalid_processing_state')
  return { paused, updatedAt: updatedAt ?? '' }
}

export const processing = defineService({
  async state(): Promise<ProcessingState> {
    return read()
  },
  async isPaused(): Promise<boolean> {
    return (await read()).paused
  },
  async setPaused(paused: boolean): Promise<ProcessingUpdate> {
    const operation = writing.then(async (): Promise<ProcessingUpdate> => {
      const current = await read()
      if (current.paused === paused)
        return { state: current, changed: false }
      const state: ProcessingState = { paused, updatedAt: new Date().toISOString() }
      await storage.setItem('processing.json', state)
      return { state, changed: true }
    })
    writing = operation.then(() => undefined, () => undefined)
    return operation
  },
})
