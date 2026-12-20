import { defineHandler } from 'h3'
import { db } from '@/database'

const DAY_MS = 86_400_000

export default defineHandler(async () => {
  const now = new Date()
  return db.trigger.statsSince(new Date(now.getTime() - DAY_MS).toISOString(), now)
})
