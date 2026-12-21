import type { ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { getApiSupermeshEdge, getApiSupermeshGroup, getApiSupermeshNode } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { AgentIcon, MinimizeIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { GraphCanvas } from '@/client/pages/overview/components/graph-canvas'
import { layoutGraph } from '@/client/pages/overview/components/graph-layout'

export function Graph(): ReactNode {
  const { t } = useTranslation()
  const fullscreen = useStore(state => state.graph.fullscreen)
  const { setGraphFullscreen } = useActions()
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  const { data: nodes, isLoading, error } = useQuery({ queryKey: keys.node, queryFn: () => getApiSupermeshNode(), refetchInterval: 15_000 })
  const { data: edges } = useQuery({ queryKey: keys.edge, queryFn: () => getApiSupermeshEdge(), refetchInterval: 15_000 })
  const { data: groups } = useQuery({ queryKey: keys.group, queryFn: () => getApiSupermeshGroup(), refetchInterval: 15_000 })
  const laid = nodes ? layoutGraph({ nodes, edges: edges ?? [], groups: groups ?? [] }, expanded) : { nodes: [], edges: [], containers: [] }

  // keep:effect 全屏时监听 Escape 键退出全屏（包含空态或加载态）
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

  const toggleExpand = (stackKey: string) => {
    setExpanded((previous) => {
      const next = new Set(previous)
      if (next.has(stackKey))
        next.delete(stackKey)
      else
        next.add(stackKey)
      return next
    })
  }

  return (
    <section className={fullscreen ? 'supermesh-fullscreen-enter absolute inset-0 z-20 flex flex-col overflow-hidden bg-(--dsw-alias-bg-layer-1)' : 'overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)'}>
      <header className="flex flex-none items-center justify-between gap-3 border-b border-(--dsw-alias-border-l3) px-5 py-2">
        <div className="min-w-0">
          <h2 className="mb-0 mt-1 text-[13px] font-medium">{t('graphTitle')}</h2>
          <p className="mb-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('graphDescription')}</p>
        </div>
        {fullscreen && !laid.nodes.length && (
          <Button
            className="supermesh-icon-button"
            size="sm"
            variant="outline"
            title={t('graphExitFullscreen')}
            aria-label={t('graphExitFullscreen')}
            onClick={() => setGraphFullscreen(false)}
            icon={<MinimizeIcon width={15} height={15} />}
          />
        )}
      </header>
      {error
        ? <Empty className={fullscreen ? 'flex-1' : 'min-h-105'} title={t('graphUnavailable')} description={error instanceof Error ? error.message : t('graphUnavailableDescription')} icon={<AgentIcon width={28} height={28} />} />
        : laid.nodes.length
          ? <GraphCanvas nodes={laid.nodes} edges={laid.edges} groups={groups ?? []} containers={laid.containers} onToggleExpand={toggleExpand} />
          : <Empty className={fullscreen ? 'flex-1' : 'min-h-105'} title={t(isLoading ? 'graphLoading' : 'graphEmpty')} description={isLoading ? undefined : t('graphEmptyDescription')} icon={<AgentIcon width={28} height={28} />} />}
    </section>
  )
}
