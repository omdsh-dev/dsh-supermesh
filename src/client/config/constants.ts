export const AGENT_GRAPH = { nodeWidth: 168, nodeHeight: 68, width: 1100, height: 420, zoomMin: 0.05, zoomMax: 5 } as const

export const AGENT_GRAPH_EDGE_COLORS = {
  flow: 'var(--dsw-alias-label-tertiary)',
  dispatch: 'var(--dsw-alias-state-warn-primary)',
  association: 'var(--dsw-alias-state-business-primary)',
  dependency: '#a56bce',
} as const
