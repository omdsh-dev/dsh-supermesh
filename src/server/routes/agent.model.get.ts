import type { AgentModelState } from '@/service/role-model.types'
import { defineHandler } from 'h3'
import { roleModel } from '@/service/role-model'

export default defineHandler(async (): Promise<AgentModelState> => roleModel.getState())
