import type { DeliveryRow } from '@/service/delivery'
import { defineHandler } from 'h3'
import { delivery } from '@/service/delivery'

export default defineHandler(async (): Promise<DeliveryRow[]> => delivery.listRecent())
