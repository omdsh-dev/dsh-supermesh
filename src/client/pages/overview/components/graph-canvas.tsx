import type { } from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type { ReactNode } from 'react'
import type { GraphContainer, GraphGroup } from '@/client/pages/overview/components/graph-layout'
import type { AgentGraphEdge, GraphNode } from '@/client/types'
import { Button, IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useRef, useState } from 'react'
import { AgentIcon, ChannelsIcon, FitViewIcon, MaximizeIcon, MinimizeIcon, SupermeshIcon, TasksIcon, ZoomInIcon, ZoomOutIcon } from '@/client/components/icons'
import { AGENT_GRAPH } from '@/client/config/constants'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { GraphEdgePath } from '@/client/pages/overview/components/graph-edge-path'
import { graphBounds, graphViewport, zoomViewportAt } from '@/client/pages/overview/components/graph-layout'
import { GraphNodeCard } from '@/client/pages/overview/components/graph-node-card'

export function GraphCanvas({
  nodes,
  edges,
  groups,
  containers = [],
  onToggleExpand,
}: {
  nodes: readonly GraphNode[]
  edges: readonly AgentGraphEdge[]
  groups: readonly GraphGroup[]
  containers?: readonly GraphContainer[]
  onToggleExpand?: (stackKey: string) => void
}): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const { zoomGraph, setGraphView, panGraph, setGraphFullscreen, selectAgent, openTicket } = useActions()
  const { zoom, x, y, selectedId, fullscreen } = useStore(state => state.graph)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const drag = useRef<{ id: number, x: number, y: number } | null>(null)
  const bounds = graphBounds(nodes, containers)
  const [size, setSize] = useState({ width: 1100, height: 560 })
  const fit = Math.min(size.width / bounds.width, size.height / bounds.height)
  const resetGraph = () => setGraphView({ zoom: fit, x: 0, y: 0 })
  const { width, height, left, top } = graphViewport(nodes, { zoom: zoom / fit, x, y }, containers)
  const latest = useRef({ bounds: size, zoom, x, y })
  latest.current = { bounds: size, zoom, x, y }

  // keep:effect 订阅画布尺寸，100% 按实际像素展示节点，不随工单数量缩小
  useEffect(() => {
    const svg = svgRef.current
    if (!svg)
      return
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0 && entry.contentRect.height > 0)
        setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])

  // keep:effect 注册非 passive 滚轮事件以支持画布以光标为中心缩放并阻止外层滚动
  useEffect(() => {
    const svg = svgRef.current
    if (!svg)
      return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = svg.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0)
        return
      const delta = Math.max(-120, Math.min(120, event.deltaY))
      const factor = Math.exp(-delta * (event.ctrlKey ? 0.008 : 0.0022))
      const current = latest.current
      const next = zoomViewportAt(
        current.bounds,
        { zoom: current.zoom, x: current.x, y: current.y },
        current.zoom * factor,
        { x: event.clientX - rect.left, y: event.clientY - rect.top },
        { width: rect.width, height: rect.height },
      )
      setGraphView(next)
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [setGraphView])

  // keep:effect 全屏时监听 Escape 键退出全屏
  useEffect(() => {
    if (!fullscreen)
      return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape')
        setGraphFullscreen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [fullscreen, setGraphFullscreen])

  const selected = nodes.find(node => node.id === selectedId && node.kind !== 'stack')
  const boxes = groups.flatMap((group, index) => {
    const members = nodes.filter(node => group.nodeIds.includes(node.id))
    if (!members.length)
      return []
    const inset = 16 + index * 6
    const gx = Math.min(...members.map(node => node.x)) - inset
    const gy = Math.min(...members.map(node => node.y)) - 12 - index * 6
    return [{ ...group, x: gx, y: gy, width: Math.max(...members.map(node => node.x)) + AGENT_GRAPH.nodeWidth + inset - gx, height: Math.max(...members.map(node => node.y)) + AGENT_GRAPH.nodeHeight + 16 + index * 6 - gy }]
  })

  return (
    <div className={fullscreen ? 'flex min-h-0 flex-1 flex-col' : undefined}>
      <div className={fullscreen ? 'relative min-h-0 flex-1' : 'relative'}>
        <svg
          ref={svgRef}
          viewBox={`${left} ${top} ${width} ${height}`}
          className={`block w-full touch-none select-none bg-(--dsw-alias-bg-layer-2)/40 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary) ${fullscreen ? 'h-full' : 'h-[clamp(420px,65vh,760px)]'}`}
          aria-label={t('graphTitle')}
          role="group"
          tabIndex={0}
          onPointerDown={(event) => {
            if (event.button !== 0 || (event.target as Element).closest('button'))
              return
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            const previous = drag.current
            if (!previous || previous.id !== event.pointerId)
              return
            const rect = event.currentTarget.getBoundingClientRect()
            const scale = Math.min(rect.width / width, rect.height / height)
            if (scale > 0)
              panGraph((previous.x - event.clientX) / scale, (previous.y - event.clientY) / scale)
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
          }}
          onPointerUp={(event) => {
            drag.current = null
            if (event.currentTarget.hasPointerCapture(event.pointerId))
              event.currentTarget.releasePointerCapture(event.pointerId)
          }}
          onPointerCancel={() => { drag.current = null }}
          onLostPointerCapture={() => { drag.current = null }}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget)
              return
            const delta = 40 / zoom
            if (event.key === 'ArrowLeft') {
              panGraph(-delta, 0)
            }
            else if (event.key === 'ArrowRight') {
              panGraph(delta, 0)
            }
            else if (event.key === 'ArrowUp') {
              panGraph(0, -delta)
            }
            else if (event.key === 'ArrowDown') {
              panGraph(0, delta)
            }
            else if (event.key === '+' || event.key === '=') {
              zoomGraph(0.2)
            }
            else if (event.key === '-') {
              zoomGraph(-0.2)
            }
            else if (event.key === 'Home') {
              resetGraph()
            }
            else {
              return
            }
            event.preventDefault()
          }}
        >
          {boxes.map(group => (
            <g key={group.id} pointerEvents="none">
              <title>{group.label}</title>
              <rect x={group.x} y={group.y} width={group.width} height={group.height} rx={18} fill="var(--dsw-alias-state-business-primary)" fillOpacity={0.025} stroke="var(--dsw-alias-state-business-primary)" strokeOpacity={0.5} strokeDasharray="6 5" />
              <text x={group.x + 12} y={group.y - 10} fill="var(--dsw-alias-state-business-primary)" fontSize={13}>
                {group.label}
              </text>
            </g>
          ))}
          {containers.map(container => (
            <g key={container.id}>
              <rect
                x={container.x}
                y={container.y}
                width={container.width}
                height={container.height}
                rx={16}
                fill="var(--dsw-alias-bg-layer-1)"
                fillOpacity={0.72}
                stroke="var(--dsw-alias-border-l2)"
                strokeWidth={1.2}
                strokeDasharray="5 4"
              />
              <foreignObject x={container.x + 14} y={container.y + 6} width={container.width - 28} height={26}>
                <div className="flex h-full items-center justify-between gap-2 text-[11px] text-(--dsw-alias-label-secondary)">
                  <span className="truncate font-medium">
                    {t(container.kind === 'task' ? 'graphExpandedTasks' : container.kind === 'channel' ? 'graphExpandedChannels' : 'graphExpandedSessions', { count: container.count })}
                  </span>
                  {onToggleExpand && (
                    <button
                      type="button"
                      onClick={() => onToggleExpand(container.stackKey)}
                      className="shrink-0 cursor-pointer rounded-md border border-(--dsw-alias-border-l2) bg-(--dsw-alias-bg-layer-1) px-2 py-0.5 text-[11px] text-(--dsw-alias-label-secondary) transition-colors hover:border-(--dsw-alias-border-l1) hover:text-(--dsw-alias-label-primary)"
                    >
                      {t('graphCollapse')}
                    </button>
                  )}
                </div>
              </foreignObject>
            </g>
          ))}
          {edges.map(edge => <GraphEdgePath key={`${edge.source}-${edge.target}-${edge.kind}`} edge={edge} nodes={nodes} containers={containers} selectedId={selectedId} />)}
          {nodes.map(node => (
            <foreignObject
              key={node.id}
              x={node.x}
              y={node.y}
              width={AGENT_GRAPH.nodeWidth}
              height={node.kind === 'stack' || node.stackKey ? AGENT_GRAPH.nodeHeight + 12 : AGENT_GRAPH.nodeHeight}
            >
              <GraphNodeCard
                node={node}
                selected={selectedId === node.id}
                onSelect={() => {
                  if (node.stackKey && onToggleExpand)
                    onToggleExpand(node.stackKey)
                  else
                    selectAgent(node.id)
                }}
              />
            </foreignObject>
          ))}
        </svg>
        <div className="absolute top-3 right-3 flex items-center gap-1 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-1 shadow-sm">
          <Button className="supermesh-icon-button" size="sm" variant="ghost" title={t('graphZoomOut')} aria-label={t('graphZoomOut')} disabled={zoom <= AGENT_GRAPH.zoomMin} onClick={() => zoomGraph(-0.2)} icon={<ZoomOutIcon width={16} height={16} />} />
          <span className="min-w-10 text-center text-xs tabular-nums text-(--dsw-alias-label-secondary)">{`${Math.round(zoom * 100)}%`}</span>
          <Button className="supermesh-icon-button" size="sm" variant="ghost" title={t('graphZoomIn')} aria-label={t('graphZoomIn')} disabled={zoom >= AGENT_GRAPH.zoomMax} onClick={() => zoomGraph(0.2)} icon={<ZoomInIcon width={16} height={16} />} />
          <Button className="supermesh-icon-button" size="sm" variant="ghost" title={t('graphFit')} aria-label={t('graphFit')} onClick={() => resetGraph()} icon={<FitViewIcon width={16} height={16} />} />
          <Button
            className="supermesh-icon-button"
            size="sm"
            variant="ghost"
            title={t(fullscreen ? 'graphExitFullscreen' : 'graphFullscreen')}
            aria-label={t(fullscreen ? 'graphExitFullscreen' : 'graphFullscreen')}
            aria-pressed={fullscreen}
            onClick={() => setGraphFullscreen(!fullscreen)}
            icon={fullscreen ? <MinimizeIcon width={16} height={16} /> : <MaximizeIcon width={16} height={16} />}
          />
        </div>
      </div>
      {selected && (
        <div className="border-t border-(--dsw-alias-border-l3) px-5 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {selected.kind === 'channel'
              ? <ChannelsIcon width={16} height={16} className="shrink-0 text-(--dsw-alias-label-secondary)" />
              : selected.kind === 'task'
                ? <TasksIcon width={16} height={16} className="shrink-0 text-(--dsw-alias-label-secondary)" />
                : selected.kind === 'session'
                  ? <AgentIcon width={16} height={16} className="shrink-0 text-(--dsw-alias-label-secondary)" />
                  : <SupermeshIcon width={16} height={16} className="shrink-0 text-(--dsw-alias-label-secondary)" />}
            <span className="font-medium text-(--dsw-alias-label-primary)">
              {t(selected.label)}
              {selected.subtitle ? ` · ${selected.subtitle}` : ''}
            </span>
            <span className="text-(--dsw-alias-label-tertiary)">{t(selected.status === 'not_created' ? 'graphNotCreated' : selected.status === 'queued' ? 'graphQueued' : selected.status === 'running' ? 'graphRunning' : selected.status === 'background' ? 'graphBackground' : selected.status === 'ready' ? 'ticketStatusReady' : selected.status === 'done' ? 'graphDone' : selected.status === 'cancelled' ? 'graphCancelled' : selected.status === 'paused' ? 'ticketStatusPaused' : selected.status === 'error' ? 'overviewStatusIntervention' : selected.status === 'needs_human' ? 'ticketStageNeedsHuman' : selected.status === 'ended' ? 'ticketStageEnded' : 'graphIdle')}</span>
            <div className="ml-auto flex items-center gap-2">
              {selected.sessionId && <Button size="sm" variant="outline" onClick={() => ctx.uiWorkspace.openSession(selected.sessionId as SessionId)}>{t('overviewOpenSession')}</Button>}
              {selected.taskId && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (selected.taskId)
                      openTicket(selected.taskId)
                  }}
                >
                  {t('overviewOpenDetails')}
                </Button>
              )}
            </div>
          </div>
          {selected.kind === 'task' && selected.sessions && selected.sessions.length > 0 && (
            <ul className="mt-0.5 ml-2 flex flex-col">
              {selected.sessions.map((session, index) => {
                const isLast = index === selected.sessions!.length - 1
                const statusText = t(session.waiting ? 'graphWaiting' : session.status === 'running' ? 'graphRunning' : session.status === 'queued' ? 'graphQueued' : 'graphIdle')
                return (
                  <li key={session.id} className="relative flex min-h-6 flex-wrap items-center gap-2 py-0.5 pl-5">
                    <span aria-hidden="true" className={`absolute top-0 left-0 w-px bg-(--dsw-alias-border-l2) ${isLast ? 'h-1/2' : 'bottom-0'}`} />
                    <span aria-hidden="true" className="absolute top-1/2 left-0 h-px w-3.5 bg-(--dsw-alias-border-l2)" />
                    <AgentIcon width={15} height={15} className="shrink-0 text-(--dsw-alias-label-secondary)" />
                    <span className="text-(--dsw-alias-label-primary)">
                      {t('graphSession')}
                      {session.label ? ` · ${session.label}` : ''}
                    </span>
                    {session.sessionId
                      ? (
                          <button
                            type="button"
                            title={t('overviewOpenSession')}
                            aria-label={`${statusText} · ${t('overviewOpenSession')}`}
                            onClick={() => ctx.uiWorkspace.openSession(session.sessionId as SessionId)}
                            className="inline-flex cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 text-xs text-(--dsw-alias-state-business-primary) underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--dsw-alias-state-business-primary)"
                          >
                            <span>{statusText}</span>
                            <IconRightUpOutlineRegular size={12} />
                          </button>
                        )
                      : <span className="text-(--dsw-alias-label-tertiary)">{statusText}</span>}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
