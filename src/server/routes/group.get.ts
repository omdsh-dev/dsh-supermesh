import { defineHandler } from 'h3'

export interface NodeGroupItem {
  id: string
  label: string
  sessionId: string | null
  nodeIds: string[]
}

export default defineHandler(async (): Promise<NodeGroupItem[]> => [])
