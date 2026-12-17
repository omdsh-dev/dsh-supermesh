import { defineHandler } from 'h3'
import { triggerRouting } from '@/service/trigger-routing'

export default defineHandler(async () => triggerRouting.traces())
