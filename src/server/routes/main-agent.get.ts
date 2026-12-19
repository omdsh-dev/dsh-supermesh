import type { MainAgentView } from '@/service/main-agent.types'
import { defineHandler } from 'h3'
import { mainAgent } from '@/service/main-agent'

export default defineHandler(async (): Promise<MainAgentView[]> => mainAgent.list())
