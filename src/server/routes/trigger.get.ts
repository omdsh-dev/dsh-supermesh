import { defineHandler } from 'h3'
import { db } from '@/database'

export default defineHandler(async () => {
  const triggers = await db.trigger.listRecent()
  const contexts = await db.triggerThread.listContextThreadsFor(triggers.map(trigger => trigger.id))
  const byTrigger = new Map<string, typeof contexts>()
  for (const context of contexts) {
    const list = byTrigger.get(context.triggerId) ?? []
    list.push(context)
    byTrigger.set(context.triggerId, list)
  }
  return triggers.map(trigger => ({ ...trigger, contexts: byTrigger.get(trigger.id) ?? [] }))
})
