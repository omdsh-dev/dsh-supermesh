import type { ProjectRow } from '@/service/repository.types'
import { defineHandler } from 'h3'
import { project } from '@/service/project'

export default defineHandler(async (): Promise<ProjectRow[]> => project.sync())
