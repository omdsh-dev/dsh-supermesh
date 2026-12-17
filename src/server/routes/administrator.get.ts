import { defineHandler } from 'h3'
import { administrator } from '@/service/administrator'

export default defineHandler(async () => administrator.list())
