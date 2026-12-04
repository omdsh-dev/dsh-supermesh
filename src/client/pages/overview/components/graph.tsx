import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { getApiSupermeshEdge, getApiSupermeshGroup, getApiSupermeshNode } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { AgentIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { GraphCanvas } from '@/client/pages/overview/components/graph-canvas'
import { layoutGraph } from '@/client/pages/overview/components/graph-layout'

export function Graph(): ReactNode {
  const { t } = useTranslation()
  const fullscreen = useStore(state => state.graph.fullscreen)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())
  const { data: nodes, isLoading, error } = useQuery({ queryKey: keys.node, queryFn: () => getApiSupermeshNode(), refetchInterval: 15_000 })
  const { data: edges } = useQuery({ queryKey: keys.edge, queryFn: () => getApiSupermeshEdge(), refetchInterval: 15_000 })
  const { data: groups } = useQuery({ queryKey: keys.group, queryFn: () => getApiSupermeshGroup(), refetchInterval: 15_000 })
  const laid = nodes ? layoutGraph({ nodes, edges: edges ?? [], groups: groups ?? [] }, expanded) : { nodes: [], edges: [], containers: [] }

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
    <section className={fullscreen ? 'absolute inset-0 z-20 flex flex-col overflow-hidden bg-(--dsw-alias-bg-layer-1)' : 'mt-4 overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)'}>
      <header className="flex-none border-b border-(--dsw-alias-border-l3) px-5 py-2">
        <h2 className="mb-0 mt-1 text-[13px] font-medium">{t('graphTitle')}</h2>
        <p className="mb-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('graphDescription')}</p>
      </header>
      {error
        ? <Empty className={fullscreen ? 'flex-1' : 'min-h-105'} title={t('graphUnavailable')} description={error instanceof Error ? error.message : t('graphUnavailableDescription')} icon={<AgentIcon width={28} height={28} />} />
        : laid.nodes.length
          ? <GraphCanvas nodes={laid.nodes} edges={laid.edges} groups={groups ?? []} containers={laid.containers} onToggleExpand={toggleExpand} />
          : <Empty className={fullscreen ? 'flex-1' : 'min-h-105'} title={t(isLoading ? 'graphLoading' : 'graphEmpty')} description={isLoading ? undefined : t('graphEmptyDescription')} icon={<AgentIcon width={28} height={28} />} />}
    </section>
  )
}
