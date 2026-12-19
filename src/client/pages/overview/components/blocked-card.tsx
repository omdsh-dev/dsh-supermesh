import type { ReactNode } from 'react'
import type { GetApiSupermeshDeliveryResponse, GetApiSupermeshThreadResponse } from '@/client/apis/index.type'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { getApiSupermeshDelivery, getApiSupermeshThread, postApiSupermeshDeliveryAck } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { formatDeliveryError, formatDeliveryTarget, isBlockedDelivery, isDeliveryRetrying } from '@/utils/display'

type Delivery = GetApiSupermeshDeliveryResponse[number]
type Thread = GetApiSupermeshThreadResponse[number]

interface BlockedGroup {
  key: string
  triggerId?: string
  threadId?: string
  title: string
  at: string
  targets: Delivery[]
}

const TARGET_LABELS = { reception: 'graphReception', orchestrator: 'graphOrchestrator', manager: 'triggerManagerAgent', supervisor: 'graphSupervisor', user: 'triggerUser' } as const

function retryTime(value: string | null): string {
  if (!value)
    return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/** 同一条触发上多个目标受阻只占一条；按最近失败时间排序，人先看刚坏的。 */
function groupBlocked(rows: readonly Delivery[], threads: ReadonlyMap<string, Thread>, fallbackTitle: string): BlockedGroup[] {
  const groups = new Map<string, Delivery[]>()
  for (const row of rows) {
    if (!isBlockedDelivery(row))
      continue
    const key = row.triggerId ?? row.threadId ?? row.id
    const current = groups.get(key)
    if (current)
      current.push(row)
    else
      groups.set(key, [row])
  }
  return [...groups.entries()].map(([key, targets]) => {
    const head = targets[0]!
    const thread = head.threadId ? threads.get(head.threadId) : undefined
    return {
      key,
      triggerId: head.triggerId ?? undefined,
      threadId: head.threadId ?? undefined,
      title: thread?.title || fallbackTitle,
      at: head.createdAt,
      targets,
    }
  }).sort((left, right) => right.at.localeCompare(left.at))
}

export function BlockedCard(): ReactNode {
  const { t } = useTranslation()
  const { openTriggerDelivery } = useActions()
  const client = useQueryClient()
  const [expanded, setExpanded] = useState<string | null>(null)
  const delivery = useQuery({ queryKey: keys.delivery, queryFn: () => getApiSupermeshDelivery(), refetchInterval: 15_000 })
  const thread = useQuery({ queryKey: keys.thread, queryFn: () => getApiSupermeshThread(), refetchInterval: 30_000 })
  const threads = new Map((thread.data ?? []).map(row => [row.id, row]))
  const groups = groupBlocked(delivery.data ?? [], threads, t('overviewDeliveryFallback'))
  const acknowledge = useMutation({
    mutationFn: async (ids: string[]) => {
      await postApiSupermeshDeliveryAck({ ids })
      await Promise.all([
        client.invalidateQueries({ queryKey: keys.delivery }),
        client.invalidateQueries({ queryKey: keys.status }),
      ])
    },
  })
  const openDelivery = (group: BlockedGroup): void => {
    if (!group.threadId || !group.triggerId)
      return
    const ids = group.targets.map(item => item.id)
    const navigate = (): void => openTriggerDelivery(group.threadId!, group.triggerId!)
    if (!ids.length) {
      navigate()
      return
    }
    void acknowledge.mutateAsync(ids).then(navigate, navigate)
  }
  if (delivery.error) {
    return <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{delivery.error.message || t('overviewDeliveryFailed')}</p>
  }
  if (!groups.length)
    return null
  return (
    <section className="rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5" aria-label={t('overviewDeliveryTitle')}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-medium">{t('overviewDeliveryTitle')}</h3>
        <span className="text-xs text-(--dsw-alias-label-tertiary)">{t('overviewDeliveryHint')}</span>
      </header>
      <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
        {groups.map((group) => {
          const threadRow = group.threadId ? threads.get(group.threadId) : undefined
          const target = threadRow ? formatDeliveryTarget(threadRow) : undefined
          const first = group.targets[0]!
          const retrying = group.targets.some(item => isDeliveryRetrying(item))
          const nextRetryAt = group.targets.map(item => item.nextRetryAt).filter((value): value is string => Boolean(value)).sort()[0] ?? null
          const nextStep = retrying
            ? t('overviewDeliveryRetrying', { time: retryTime(nextRetryAt) })
            : t('overviewDeliveryExhausted')
          const open = Boolean(group.threadId && group.triggerId)
          return (
            <li key={group.key} className="rounded-xl border border-(--dsw-alias-border-l3) px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {open
                  ? (
                      <button
                        type="button"
                        onClick={() => openDelivery(group)}
                        className="min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 text-left text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)"
                        title={target ?? group.title}
                      >
                        {group.title}
                      </button>
                    )
                  : (
                      <span className="min-w-0 truncate text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)" title={target ?? group.title}>
                        {group.title}
                      </span>
                    )}
                <div className="flex shrink-0 items-center gap-2">
                  {group.targets.length > 1 && <Tag tone="danger">{t('overviewDeliveryTargetCount', { count: group.targets.length })}</Tag>}
                  {group.targets.length > 1 && (
                    <Button size="sm" variant="ghost" aria-expanded={expanded === group.key} onClick={() => setExpanded(value => value === group.key ? null : group.key)}>
                      {t(expanded === group.key ? 'triggerCollapseBody' : 'triggerExpandBody')}
                    </Button>
                  )}
                  {open && <Button size="sm" variant="outline" onClick={() => openDelivery(group)}>{t('overviewDeliveryOpen')}</Button>}
                </div>
              </div>
              {target && <p className="m-0 mt-1 break-all text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{target}</p>}
              {expanded === group.key
                ? (
                    <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
                      {group.targets.map(item => (
                        <li key={item.id} className="flex flex-wrap items-baseline gap-2 text-[11px] leading-4">
                          <Tag tone="danger">{t(TARGET_LABELS[item.type])}</Tag>
                          <span className="min-w-0 flex-1 break-all text-(--dsw-alias-state-error-primary)">{formatDeliveryError(item.deliveryError) ?? t('overviewDeliveryFailed')}</span>
                          <span className="tabular-nums text-(--dsw-alias-label-tertiary)">{t('triggerAttempts', { count: item.deliveryAttempts })}</span>
                          <span className="min-w-full text-(--dsw-alias-label-tertiary)">
                            {isDeliveryRetrying(item)
                              ? t('overviewDeliveryRetrying', { time: retryTime(item.nextRetryAt) })
                              : t('overviewDeliveryExhausted')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )
                : (
                    <p className="m-0 mt-1 flex flex-wrap items-baseline gap-2 text-[11px] leading-4">
                      <span className="min-w-0 flex-1 break-all text-(--dsw-alias-state-error-primary)">{formatDeliveryError(first.deliveryError) ?? t('overviewDeliveryFailed')}</span>
                      <span className="shrink-0 tabular-nums text-(--dsw-alias-label-tertiary)">{t('triggerAttempts', { count: first.deliveryAttempts })}</span>
                    </p>
                  )}
              <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{nextStep}</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
