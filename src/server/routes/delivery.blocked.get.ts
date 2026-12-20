import type { BlockedDeliveryRow } from '@/service/delivery'
import { defineHandler } from 'h3'
import { delivery } from '@/service/delivery'

export default defineHandler(async (): Promise<BlockedDeliveryRow[]> => delivery.listBlocked())
