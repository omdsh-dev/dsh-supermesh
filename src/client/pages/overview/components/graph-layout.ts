import type { } from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { GetApiSupermeshEdgeResponse, GetApiSupermeshGroupResponse, GetApiSupermeshNodeResponse } from '@/client/apis/index.type'
import type { AgentGraphEdge, AgentGraphNode, GraphNode, GraphWorkerSession } from '@/client/types'
import { AGENT_GRAPH } from '@/client/config/constants'

export type GraphGroup = GetApiSupermeshGroupResponse[number]
export interface GraphInput { nodes: GetApiSupermeshNodeResponse, edges: GetApiSupermeshEdgeResponse, groups: GetApiSupermeshGroupResponse }
export interface GraphViewState { zoom: number, x: number, y: number }

export interface GraphContainer {
  id: string
  sourceId: string
  stackKey: string
  kind: 'task' | 'session' | 'channel'
  count: number
  x: number
  y: number
  width: number
  height: number
}

export interface GraphLayoutResult {
  nodes: GraphNode[]
  edges: AgentGraphEdge[]
  containers: GraphContainer[]
}

const ROOT_X = 36
const MANAGER_X = 288
const TASK_X = 560
const ROW_STEP = AGENT_GRAPH.nodeHeight + 24
const MANAGER_GAP = 40
const TOP_PAD = 44

const CONTAINER_PAD_X = 16
const CONTAINER_HEADER = 36
const CONTAINER_PAD_BOTTOM = 16
const GRID_GAP_X = 18
const GRID_GAP_Y = 16

const TASK_COLLAPSE_THRESHOLD = 3
const TASK_VISIBLE_COUNT = 2

function ticketRank(status: string): number {
  if (status === 'running')
    return 0
  if (status === 'needs_human' || status === 'error' || status === 'paused')
    return 1
  if (status === 'review')
    return 2
  if (status === 'queued')
    return 3
  if (status === 'idle')
    return 4
  if (status === 'ended')
    return 5
  return 5
}

function workerRank(status: string): number {
  if (status === 'running')
    return 0
  if (status === 'queued')
    return 1
  return 2
}

function toGraphNode(
  node: GetApiSupermeshNodeResponse[number],
  pos: { x: number, y: number },
  sessions?: GraphWorkerSession[],
): GraphNode {
  return {
    id: node.id,
    kind: node.kind === 'manager' ? 'route' : node.kind === 'ticket' ? 'task' : node.kind === 'worker' ? 'session' : node.kind === 'channel' ? 'channel' : 'orchestrator',
    label: node.kind === 'manager' ? 'graphRoute' : node.kind === 'ticket' ? 'graphTask' : node.kind === 'worker' ? 'graphSession' : node.kind === 'channel' ? 'graphChannel' : 'graphOrchestrator',
    subtitle: node.kind === 'ticket' ? node.ticketId ?? node.label ?? undefined : node.kind === 'orchestrator' ? undefined : node.label ?? undefined,
    taskId: node.ticketId ?? undefined,
    sessionId: node.sessionId,
    status: node.status,
    waiting: node.kind === 'worker' && node.status === 'queued',
    sessions,
    x: pos.x,
    y: pos.y,
  }
}

export function layoutGraph(
  { nodes, edges, groups }: GraphInput,
  expanded: ReadonlySet<string> = new Set(),
): GraphLayoutResult {
  const placedNodes: GraphNode[] = []
  const placedIds = new Set<string>()
  const containers: GraphContainer[] = []
  const layoutEdges: AgentGraphEdge[] = []

  const addNode = (node: GraphNode) => {
    placedNodes.push(node)
    placedIds.add(node.id)
  }

  const sessionsOf = (ticketId: string | null): GraphWorkerSession[] =>
    nodes
      .filter(node => node.kind === 'worker' && node.ticketId === ticketId)
      .sort((a, b) => workerRank(a.status) - workerRank(b.status))
      .map(worker => ({
        id: worker.id,
        label: worker.label ?? undefined,
        status: worker.status,
        sessionId: worker.sessionId,
        waiting: worker.status === 'queued',
      }))

  const membership = (id: string) => groups.filter(group => group.nodeIds.includes(id)).map(group => group.id).sort().join('|')
  const managers = nodes.filter(node => node.kind === 'manager').sort((a, b) => membership(a.id).localeCompare(membership(b.id)))
  const tickets = nodes.filter(node => node.kind === 'ticket')

  let currentY = TOP_PAD

  const sortTickets = (list: typeof tickets) =>
    [...list].sort((a, b) => {
      const aw = sessionsOf(a.ticketId).length > 0 ? 0 : 1
      const bw = sessionsOf(b.ticketId).length > 0 ? 0 : 1
      if (aw !== bw)
        return aw - bw
      return ticketRank(a.status) - ticketRank(b.status)
    })

  for (const manager of managers) {
    const projectTickets = sortTickets(tickets.filter(node => node.projectId === manager.projectId))
    const blockTop = currentY
    let blockHeight: number = AGENT_GRAPH.nodeHeight

    if (projectTickets.length > TASK_COLLAPSE_THRESHOLD && expanded.has(manager.id)) {
      const cols = Math.min(3, Math.max(2, Math.ceil(Math.sqrt(projectTickets.length))))
      const innerStartX = TASK_X + CONTAINER_PAD_X
      const innerStartY = blockTop + CONTAINER_HEADER

      for (const [index, ticket] of projectTickets.entries()) {
        const col = index % cols
        const row = Math.floor(index / cols)
        addNode(toGraphNode(
          ticket,
          {
            x: innerStartX + col * (AGENT_GRAPH.nodeWidth + GRID_GAP_X),
            y: innerStartY + row * (AGENT_GRAPH.nodeHeight + GRID_GAP_Y),
          },
          sessionsOf(ticket.ticketId),
        ))
      }

      const usedCols = Math.min(cols, projectTickets.length)
      const rows = Math.ceil(projectTickets.length / cols)
      const boxW = CONTAINER_PAD_X * 2 + usedCols * AGENT_GRAPH.nodeWidth + (usedCols - 1) * GRID_GAP_X
      const boxH = CONTAINER_HEADER + rows * AGENT_GRAPH.nodeHeight + (rows - 1) * GRID_GAP_Y + CONTAINER_PAD_BOTTOM
      const containerId = `container:${manager.id}`
      containers.push({
        id: containerId,
        sourceId: manager.id,
        stackKey: manager.id,
        kind: 'task',
        count: projectTickets.length,
        x: TASK_X,
        y: blockTop,
        width: boxW,
        height: boxH,
      })
      layoutEdges.push({ source: manager.id, target: containerId, kind: 'flow' })
      blockHeight = boxH
    }
    else if (projectTickets.length > TASK_COLLAPSE_THRESHOLD) {
      const visible = projectTickets.slice(0, TASK_VISIBLE_COUNT)
      const hiddenCount = projectTickets.length - visible.length
      let y = blockTop
      for (const ticket of visible) {
        addNode(toGraphNode(ticket, { x: TASK_X, y }, sessionsOf(ticket.ticketId)))
        layoutEdges.push({ source: manager.id, target: ticket.id, kind: 'flow' })
        y += ROW_STEP
      }
      const stackId = `stack:${manager.id}`
      addNode({
        id: stackId,
        kind: 'stack',
        label: 'graphStackTasks',
        status: 'idle',
        sessionId: null,
        stackKey: manager.id,
        stackTarget: 'task',
        stackCount: hiddenCount,
        x: TASK_X,
        y,
      })
      layoutEdges.push({ source: manager.id, target: stackId, kind: 'flow' })
      blockHeight = y + AGENT_GRAPH.nodeHeight - blockTop
    }
    else if (projectTickets.length > 0) {
      let y = blockTop
      for (const ticket of projectTickets) {
        addNode(toGraphNode(ticket, { x: TASK_X, y }, sessionsOf(ticket.ticketId)))
        layoutEdges.push({ source: manager.id, target: ticket.id, kind: 'flow' })
        y += ROW_STEP
      }
      blockHeight = y - (ROW_STEP - AGENT_GRAPH.nodeHeight) - blockTop
    }

    addNode(toGraphNode(manager, {
      x: MANAGER_X,
      y: blockTop + (blockHeight - AGENT_GRAPH.nodeHeight) / 2,
    }))
    currentY = blockTop + blockHeight + MANAGER_GAP
  }

  for (const ticket of tickets) {
    if (placedIds.has(ticket.id))
      continue
    if (managers.some(manager => manager.projectId === ticket.projectId))
      continue
    addNode(toGraphNode(ticket, { x: TASK_X, y: currentY }, sessionsOf(ticket.ticketId)))
    currentY += ROW_STEP
  }

  for (const node of nodes) {
    if (placedIds.has(node.id) || node.kind === 'channel' || node.kind === 'orchestrator' || node.kind === 'ticket' || node.kind === 'worker')
      continue
    addNode(toGraphNode(node, { x: TASK_X, y: currentY }))
    currentY += ROW_STEP
  }

  const bodyNodes = placedNodes.filter(n => n.kind !== 'channel' && n.kind !== 'orchestrator')
  const minBodyY = bodyNodes.length ? Math.min(...bodyNodes.map(n => n.y), ...containers.map(c => c.y)) : 160
  const maxBodyY = bodyNodes.length ? Math.max(...bodyNodes.map(n => n.y + AGENT_GRAPH.nodeHeight), ...containers.map(c => c.y + c.height)) : 280
  const channelNode = nodes.find(node => node.kind === 'channel')
  const channelNames = channelNode?.label
    ? channelNode.label.split(' · ').map(item => item.trim()).filter(Boolean)
    : []
  const multiChannel = channelNames.length > 1
  const channelExpanded = multiChannel && expanded.has('channel')
  const channelBoxH = channelExpanded
    ? CONTAINER_HEADER + channelNames.length * AGENT_GRAPH.nodeHeight + (channelNames.length - 1) * GRID_GAP_Y + CONTAINER_PAD_BOTTOM
    : AGENT_GRAPH.nodeHeight + (multiChannel ? 10 : 0)
  const channelGap = 56
  const minOrchY = channelNode ? TOP_PAD + channelBoxH + channelGap : 156
  const orchestratorY = Math.max(minOrchY, (minBodyY + maxBodyY - AGENT_GRAPH.nodeHeight) / 2)

  let channelSourceId: string | null = null
  if (channelNode) {
    if (channelExpanded) {
      const containerId = 'container:channel'
      const boxW = AGENT_GRAPH.nodeWidth + CONTAINER_PAD_X * 2
      const boxX = Math.max(16, ROOT_X - CONTAINER_PAD_X)
      const boxY = orchestratorY - channelGap - channelBoxH
      containers.push({
        id: containerId,
        sourceId: 'orchestrator',
        stackKey: 'channel',
        kind: 'channel',
        count: channelNames.length,
        x: boxX,
        y: boxY,
        width: boxW,
        height: channelBoxH,
      })
      for (const [index, name] of channelNames.entries()) {
        addNode({
          id: `channel:${index}`,
          kind: 'channel',
          label: 'graphChannel',
          subtitle: name,
          status: channelNode.status,
          sessionId: null,
          x: boxX + CONTAINER_PAD_X,
          y: boxY + CONTAINER_HEADER + index * (AGENT_GRAPH.nodeHeight + GRID_GAP_Y),
        })
      }
      channelSourceId = containerId
    }
    else {
      addNode({
        ...toGraphNode(channelNode, { x: ROOT_X, y: orchestratorY - channelGap - channelBoxH }),
        ...(multiChannel ? { stackKey: 'channel', stackTarget: 'channel' as const, stackCount: channelNames.length } : {}),
      })
      channelSourceId = channelNode.id
    }
  }

  const orchestratorNode = nodes.find(node => node.kind === 'orchestrator')
  if (orchestratorNode) {
    addNode(toGraphNode(orchestratorNode, { x: ROOT_X, y: orchestratorY }))
    if (channelSourceId)
      layoutEdges.push({ source: channelSourceId, target: orchestratorNode.id, kind: 'flow', bidirectional: true })
    for (const manager of managers)
      layoutEdges.push({ source: orchestratorNode.id, target: manager.id, kind: 'flow' })
  }

  for (const edge of edges) {
    if (edge.kind !== 'dependency' && edge.kind !== 'association')
      continue
    if (placedIds.has(edge.source) && placedIds.has(edge.target))
      layoutEdges.push({ source: edge.source, target: edge.target, kind: edge.kind })
  }

  return { nodes: placedNodes, edges: layoutEdges, containers }
}

export function graphBounds(nodes: readonly AgentGraphNode[], containers: readonly GraphContainer[] = []) {
  if (!nodes.length && !containers.length)
    return { width: AGENT_GRAPH.width, height: AGENT_GRAPH.height }
  const maxX = Math.max(
    0,
    ...nodes.map(node => node.x + AGENT_GRAPH.nodeWidth),
    ...containers.map(container => container.x + container.width),
  ) + 56
  const maxY = Math.max(
    0,
    ...nodes.map(node => node.y + AGENT_GRAPH.nodeHeight + (node.kind === 'stack' ? 12 : 0)),
    ...containers.map(container => container.y + container.height),
  ) + 56
  return {
    width: Math.max(AGENT_GRAPH.width, maxX),
    height: Math.max(AGENT_GRAPH.height, maxY),
  }
}

export function graphViewport(nodes: readonly AgentGraphNode[], view: GraphViewState, containers: readonly GraphContainer[] = []) {
  const bounds = graphBounds(nodes, containers)
  const width = bounds.width / view.zoom
  const height = bounds.height / view.zoom
  return { left: (bounds.width - width) / 2 + view.x, top: (bounds.height - height) / 2 + view.y, width, height }
}

export function zoomViewportAt(
  bounds: { width: number, height: number },
  view: GraphViewState,
  targetZoom: number,
  pointer: { x: number, y: number },
  rect: { width: number, height: number },
): GraphViewState {
  const nextZoom = Math.max(AGENT_GRAPH.zoomMin, Math.min(AGENT_GRAPH.zoomMax, targetZoom))
  if (nextZoom === view.zoom || rect.width <= 0 || rect.height <= 0)
    return { ...view, zoom: nextZoom }

  const curW = bounds.width / view.zoom
  const curH = bounds.height / view.zoom
  const curLeft = (bounds.width - curW) / 2 + view.x
  const curTop = (bounds.height - curH) / 2 + view.y
  const curScale = Math.min(rect.width / curW, rect.height / curH)
  const curOffsetX = (rect.width - curW * curScale) / 2
  const curOffsetY = (rect.height - curH * curScale) / 2
  const worldX = curLeft + (pointer.x - curOffsetX) / curScale
  const worldY = curTop + (pointer.y - curOffsetY) / curScale

  const nextW = bounds.width / nextZoom
  const nextH = bounds.height / nextZoom
  const nextScale = Math.min(rect.width / nextW, rect.height / nextH)
  const nextOffsetX = (rect.width - nextW * nextScale) / 2
  const nextOffsetY = (rect.height - nextH * nextScale) / 2
  const nextLeft = worldX - (pointer.x - nextOffsetX) / nextScale
  const nextTop = worldY - (pointer.y - nextOffsetY) / nextScale

  return {
    zoom: nextZoom,
    x: nextLeft - (bounds.width - nextW) / 2,
    y: nextTop - (bounds.height - nextH) / 2,
  }
}
