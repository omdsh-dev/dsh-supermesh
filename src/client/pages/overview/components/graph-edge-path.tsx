import type { ReactNode } from 'react'
import type { GraphContainer } from '@/client/pages/overview/components/graph-layout'
import type { AgentGraphEdge, AgentGraphNode } from '@/client/types'
import { AGENT_GRAPH, AGENT_GRAPH_EDGE_COLORS } from '@/client/config/constants'
import { useTranslation } from '@/client/hooks/use-translation'

export function GraphEdgePath({
  edge,
  nodes,
  containers = [],
  selectedId,
}: {
  edge: AgentGraphEdge
  nodes: readonly AgentGraphNode[]
  containers?: readonly GraphContainer[]
  selectedId: string | null
}): ReactNode {
  const { t } = useTranslation()
  const sourceNode = nodes.find(node => node.id === edge.source)
  const sourceContainer = sourceNode ? undefined : containers.find(container => container.id === edge.source)
  const targetNode = nodes.find(node => node.id === edge.target)
  const targetContainer = targetNode ? undefined : containers.find(container => container.id === edge.target)
  if ((!sourceNode && !sourceContainer) || (!targetNode && !targetContainer))
    return null

  const gap = 8
  const sourceStacked = Boolean(sourceNode?.stackKey)
  const sourceBox = sourceNode
    ? { x: sourceNode.x, y: sourceNode.y, width: AGENT_GRAPH.nodeWidth, height: AGENT_GRAPH.nodeHeight + (sourceStacked ? 10 : 0) }
    : { x: sourceContainer!.x, y: sourceContainer!.y, width: sourceContainer!.width, height: sourceContainer!.height }
  const targetBox = targetNode
    ? { x: targetNode.x, y: targetNode.y, width: AGENT_GRAPH.nodeWidth, height: AGENT_GRAPH.nodeHeight }
    : { x: targetContainer!.x, y: targetContainer!.y, width: targetContainer!.width, height: targetContainer!.height }

  const sourceCenterX = sourceBox.x + sourceBox.width / 2
  const targetCenterX = targetBox.x + targetBox.width / 2
  const vertical = Math.abs(sourceCenterX - targetCenterX) < 24
  const down = targetBox.y >= sourceBox.y

  const sx = vertical ? targetCenterX : sourceBox.x + sourceBox.width + gap
  const sy = vertical
    ? (down ? sourceBox.y + sourceBox.height + gap : sourceBox.y - gap)
    : sourceBox.y + sourceBox.height / 2
  const tx = vertical ? targetCenterX : targetBox.x - gap
  const ty = vertical
    ? (down ? targetBox.y - gap : targetBox.y + targetBox.height + gap)
    : targetBox.y + targetBox.height / 2

  const related = !selectedId || edge.source === selectedId || edge.target === selectedId
  const tone = edge.kind === 'flow' && sourceNode?.kind === 'route' ? 'dispatch' : edge.kind
  const color = AGENT_GRAPH_EDGE_COLORS[tone]
  const label = edge.kind === 'association' ? t('graphAssociation') : edge.kind === 'dependency' ? t('graphDependency') : null
  const isStackEdge = targetNode?.kind === 'stack'

  const tail = 14
  const endX = tx - tail
  const middle = (sx + endX) / 2
  const path = vertical
    ? `M ${sx} ${sy} L ${tx} ${ty}`
    : `M ${sx} ${sy} C ${middle} ${sy}, ${middle} ${ty}, ${endX} ${ty} H ${tx}`
  const endArrow = vertical
    ? `M ${tx - 3.5} ${ty + (down ? -6 : 6)} L ${tx} ${ty} L ${tx + 3.5} ${ty + (down ? -6 : 6)}`
    : `M ${tx - 6} ${ty - 3.5} L ${tx} ${ty} L ${tx - 6} ${ty + 3.5}`
  const startArrow = vertical
    ? `M ${sx - 3.5} ${sy + (down ? 6 : -6)} L ${sx} ${sy} L ${sx + 3.5} ${sy + (down ? 6 : -6)}`
    : `M ${sx + 6} ${sy - 3.5} L ${sx} ${sy} L ${sx + 6} ${sy + 3.5}`

  return (
    <g
      opacity={related ? (isStackEdge ? 0.72 : 1) : 0.22}
      pointerEvents="none"
      fill="none"
      stroke={color}
      strokeWidth={related && selectedId ? 1.8 : 1.35}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} strokeDasharray={edge.kind === 'association' || isStackEdge ? '5 4' : undefined} />
      {edge.kind !== 'association' && <path d={endArrow} />}
      {edge.bidirectional && <path d={startArrow} />}
      {label && <text x={edge.kind === 'dependency' ? sx - 10 : sx + 10} y={(sy + ty) / 2 + 4} fill={color} fontSize={12} textAnchor={edge.kind === 'dependency' ? 'end' : 'start'} paintOrder="stroke" stroke="var(--dsw-alias-bg-layer-1)" strokeWidth={6} strokeLinejoin="round">{label}</text>}
    </g>
  )
}
