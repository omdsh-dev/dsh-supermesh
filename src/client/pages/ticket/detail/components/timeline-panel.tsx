import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse, PostApiSupermeshTicketidTimelineBody } from '@/client/apis/index.type'
import { Button, IconChevronDownOutlineRegular, Input, Menu, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { postApiSupermeshTicketIdTimeline } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'

type TimelineSnapshot = NonNullable<GetApiSupermeshTicketidResponse['timeline']>
type TimelineTask = TimelineSnapshot['tasks'][number]
type PriorityValue = 'P0' | 'P1' | 'P2' | 'P3' | null

const TASK_STATUS_META: Record<TimelineTask['status'], { label: 'ticketDetailTimelineTaskPending' | 'ticketDetailTimelineTaskActive' | 'ticketDetailTimelineTaskDone' | 'ticketDetailTimelineTaskPaused' | 'ticketDetailTimelineTaskBlocked' | 'ticketDetailTimelineTaskRetired', tone: 'quiet' | 'info' | 'success' | 'warning' | 'danger' }> = {
  pending: { label: 'ticketDetailTimelineTaskPending', tone: 'quiet' },
  active: { label: 'ticketDetailTimelineTaskActive', tone: 'info' },
  done: { label: 'ticketDetailTimelineTaskDone', tone: 'success' },
  paused: { label: 'ticketDetailTimelineTaskPaused', tone: 'warning' },
  blocked: { label: 'ticketDetailTimelineTaskBlocked', tone: 'danger' },
  retired: { label: 'ticketDetailTimelineTaskRetired', tone: 'quiet' },
}

interface OrderedTask {
  task: TimelineTask
  depth: number
}

function orderTasks(tasks: readonly TimelineTask[]): OrderedTask[] {
  const byParent = new Map<string | null, TimelineTask[]>()
  const ids = new Set(tasks.map(item => item.id))
  for (const task of tasks) {
    const parentKey = task.parent && ids.has(task.parent) ? task.parent : null
    const list = byParent.get(parentKey)
    if (list)
      list.push(task)
    else
      byParent.set(parentKey, [task])
  }
  const result: OrderedTask[] = []
  const visited = new Set<string>()
  const walk = (parentId: string | null, depth: number): void => {
    for (const item of byParent.get(parentId) ?? []) {
      if (visited.has(item.id))
        continue
      visited.add(item.id)
      result.push({ task: item, depth })
      walk(item.id, Math.min(depth + 1, 4))
    }
  }
  walk(null, 0)
  for (const task of tasks) {
    if (!visited.has(task.id))
      result.push({ task, depth: 0 })
  }
  return result
}

export function TimelinePanel({
  ticketId,
  timeline,
  closed,
}: {
  ticketId: string
  timeline: TimelineSnapshot | null
  closed: boolean
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [annotationText, setAnnotationText] = useState('')
  const [targetTaskId, setTargetTaskId] = useState<string>('__tree__')
  const [openPriorityTaskId, setOpenPriorityTaskId] = useState<string | null>(null)
  const [openTargetMenu, setOpenTargetMenu] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const timelineMutation = useMutation({
    mutationFn: (body: PostApiSupermeshTicketidTimelineBody) =>
      postApiSupermeshTicketIdTimeline({ id: encodeURIComponent(ticketId) }, body),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) })
      void client.invalidateQueries({ queryKey: keys.ticketResult(ticketId) })
      void client.invalidateQueries({ queryKey: keys.ticket })
    },
  })

  const activeTree = useMemo(() => {
    if (!timeline)
      return null
    return timeline.trees.find(tree => tree.id === timeline.activeTreeId) ?? timeline.trees.at(-1) ?? null
  }, [timeline])

  const orderedTasks = useMemo(() => {
    if (!timeline)
      return []
    return orderTasks(activeTree?.tasks ?? timeline.tasks)
  }, [activeTree, timeline])

  const interactive = Boolean(timeline?.available && !closed)
  const [doneCount, totalCount] = timeline?.progress ?? [0, 0]
  const progressPct = totalCount > 0 ? Math.min(100, Math.round((doneCount / totalCount) * 100)) : 0
  const activeTreeId = activeTree?.id ?? timeline?.activeTreeId ?? undefined

  const runAction = async (body: PostApiSupermeshTicketidTimelineBody): Promise<boolean> => {
    setActionError(null)
    try {
      await timelineMutation.mutateAsync(body)
      return true
    }
    catch (reason) {
      setActionError(reason instanceof Error ? reason.message : t('commonError'))
      return false
    }
  }

  const targetMenuItems: MenuEntry[] = [
    { id: '__tree__', label: t('ticketDetailTimelineAnnotateTargetTree') },
    ...orderedTasks.map(({ task }) => ({
      id: task.id,
      label: t('ticketDetailTimelineAnnotateTargetTask', { title: task.title }),
    })),
  ]

  const priorityItems: MenuEntry[] = [
    { id: 'P0', label: 'P0' },
    { id: 'P1', label: 'P1' },
    { id: 'P2', label: 'P2' },
    { id: 'P3', label: 'P3' },
    { id: '__clear__', label: t('ticketDetailTimelinePriorityClear') },
  ]

  const selectedTargetLabel = targetTaskId === '__tree__'
    ? t('ticketDetailTimelineAnnotateTargetTree')
    : t('ticketDetailTimelineAnnotateTargetTask', {
        title: orderedTasks.find(item => item.task.id === targetTaskId)?.task.title ?? targetTaskId,
      })

  const handleAnnotate = async (): Promise<void> => {
    const trimmed = annotationText.trim()
    if (!trimmed)
      return
    const target = targetTaskId === '__tree__'
      ? { kind: 'tree' as const, treeId: activeTreeId }
      : { kind: 'task' as const, treeId: activeTreeId, taskId: targetTaskId }
    const ok = await runAction({ action: 'annotate', target, text: trimmed })
    if (ok)
      setAnnotationText('')
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5" aria-label={t('ticketDetailTimelineTitle')}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-sm font-semibold text-(--dsw-alias-label-primary)">{t('ticketDetailTimelineTitle')}</h3>
            {totalCount > 0 && (
              <Tag tone="info">{t('ticketBoardTimelineProgress', { done: doneCount, total: totalCount })}</Tag>
            )}
            {activeTree?.title && (
              <span className="truncate text-xs text-(--dsw-alias-label-secondary)">{activeTree.title}</span>
            )}
          </div>
          {timeline && !timeline.available && (
            <p className="m-0 mt-1 text-xs text-(--dsw-alias-label-tertiary)">{t('ticketDetailTimelineUnavailable')}</p>
          )}
        </div>

        {interactive && activeTreeId && (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={timelineMutation.isPending}
              onClick={() => void runAction({ action: 'control', target: { kind: 'tree', treeId: activeTreeId }, intent: 'pause' })}
            >
              {t('ticketDetailTimelinePause')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={timelineMutation.isPending}
              onClick={() => void runAction({ action: 'control', target: { kind: 'tree', treeId: activeTreeId }, intent: 'resume' })}
            >
              {t('ticketDetailTimelineResume')}
            </Button>
          </div>
        )}
      </header>

      {totalCount > 0 && (
        <div className="h-2 w-full overflow-hidden rounded-full bg-(--dsw-alias-border-l3)">
          <div
            className="h-full rounded-full bg-(--dsw-alias-state-business-primary) transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {actionError && (
        <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{actionError}</p>
      )}

      {!timeline || (orderedTasks.length === 0 && timeline.reports.length === 0 && timeline.annotations.length === 0)
        ? (
            <p className="m-0 rounded-xl border border-dashed border-(--dsw-alias-border-l3) px-4 py-4 text-xs text-(--dsw-alias-label-tertiary)">
              {t('ticketDetailTimelineEmpty')}
            </p>
          )
        : (
            <div className="flex flex-col gap-4">
              {orderedTasks.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-secondary)">{t('ticketDetailTimelineTasks')}</h4>
                  <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                    {orderedTasks.map(({ task, depth }) => {
                      const meta = TASK_STATUS_META[task.status]
                      const isPaused = task.status === 'paused'
                      return (
                        <li
                          key={task.id}
                          style={{ paddingLeft: `${depth * 18}px` }}
                          className="flex flex-col gap-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 px-3 py-2 text-xs">
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                              <Tag tone={meta.tone} className="px-1.5! py-0! text-[10px]! leading-4!">{t(meta.label)}</Tag>
                              <span className="min-w-0 font-medium text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">{task.title}</span>
                              {task.done[1] > 0 && (
                                <span className="font-mono text-[11px] tabular-nums text-(--dsw-alias-label-tertiary)">
                                  {`[${task.done[0]}/${task.done[1]}]`}
                                </span>
                              )}
                              {task.priority && <Tag tone="info" className="px-1! py-0! text-[10px]! leading-4!">{task.priority}</Tag>}
                            </div>

                            {interactive && (
                              <div className="flex shrink-0 items-center gap-1.5">
                                <Menu
                                  open={openPriorityTaskId === task.id}
                                  onClose={() => setOpenPriorityTaskId(null)}
                                  items={priorityItems}
                                  selectedId={task.priority ?? '__clear__'}
                                  onSelect={(value) => {
                                    setOpenPriorityTaskId(null)
                                    const priority: PriorityValue = value === '__clear__' ? null : value as 'P0' | 'P1' | 'P2' | 'P3'
                                    void runAction({ action: 'priority', treeId: activeTreeId, taskId: task.id, priority })
                                  }}
                                  align="end"
                                  portal
                                  dense
                                  anchor={(
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      disabled={timelineMutation.isPending}
                                      className="h-6! px-1.5! text-[11px]!"
                                      onClick={() => setOpenPriorityTaskId(current => current === task.id ? null : task.id)}
                                    >
                                      {task.priority ?? 'P?'}
                                      <IconChevronDownOutlineRegular size={12} />
                                    </Button>
                                  )}
                                />
                                {(task.status === 'active' || task.status === 'pending' || task.status === 'paused') && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    disabled={timelineMutation.isPending}
                                    className="h-6! px-1.5! text-[11px]!"
                                    onClick={() => void runAction({
                                      action: 'control',
                                      target: { kind: 'task', treeId: activeTreeId, taskId: task.id },
                                      intent: isPaused ? 'resume' : 'pause',
                                    })}
                                  >
                                    {t(isPaused ? 'ticketDetailTimelineResume' : 'ticketDetailTimelinePause')}
                                  </Button>
                                )}
                              </div>
                            )}
                          </div>
                          {task.note && (
                            <p className="m-0 pl-3 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{task.note}</p>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}

              {interactive && (
                <form
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 p-3"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void handleAnnotate()
                  }}
                >
                  <Menu
                    open={openTargetMenu}
                    onClose={() => setOpenTargetMenu(false)}
                    items={targetMenuItems}
                    selectedId={targetTaskId}
                    onSelect={(value) => {
                      setOpenTargetMenu(false)
                      setTargetTaskId(value)
                    }}
                    align="start"
                    portal
                    dense
                    anchor={(
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={timelineMutation.isPending}
                        onClick={() => setOpenTargetMenu(open => !open)}
                      >
                        <span className="max-w-44 truncate">{selectedTargetLabel}</span>
                        <IconChevronDownOutlineRegular size={13} />
                      </Button>
                    )}
                  />
                  <Input
                    value={annotationText}
                    onChange={event => setAnnotationText(event.currentTarget.value)}
                    placeholder={t('ticketDetailTimelineAnnotatePlaceholder')}
                    aria-label={t('ticketDetailTimelineAnnotatePlaceholder')}
                    disabled={timelineMutation.isPending}
                    className="min-w-48 flex-1 !text-xs"
                  />
                  <Button type="submit" size="sm" variant="primary" disabled={timelineMutation.isPending || !annotationText.trim()}>
                    {t('ticketDetailTimelineAnnotateSubmit')}
                  </Button>
                </form>
              )}

              {timeline.annotations.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-secondary)">{t('ticketDetailTimelineAnnotations')}</h4>
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {timeline.annotations.map(item => (
                      <li key={item.id} className="rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/30 px-3 py-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-(--dsw-alias-label-primary)">{item.text}</span>
                          <time className="text-[11px] tabular-nums text-(--dsw-alias-label-tertiary)">
                            {new Date(item.createdAt).toLocaleTimeString()}
                          </time>
                        </div>
                        {item.control && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-(--dsw-alias-label-secondary)">
                            <Tag tone="info" className="px-1.5! py-0! text-[10px]! leading-4!">{item.control.action}</Tag>
                            <span>{item.control.outcome?.status ?? item.control.delivery}</span>
                          </div>
                        )}
                        {item.reply && (
                          <p className="m-0 mt-1.5 border-l-2 border-(--dsw-alias-state-business-primary) pl-2.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">
                            {item.reply.text}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {timeline.reports.length > 0 && (
                <div className="flex flex-col gap-2">
                  <h4 className="m-0 text-xs font-medium text-(--dsw-alias-label-secondary)">{t('ticketDetailTimelineReports')}</h4>
                  <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                    {[...timeline.reports].reverse().slice(0, 5).map(report => (
                      <li key={report.id} className="rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/30 p-3 text-xs">
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-(--dsw-alias-label-tertiary)">
                          <span className="tabular-nums">
                            {`${new Date(report.start).toLocaleTimeString()} – ${new Date(report.end).toLocaleTimeString()}`}
                          </span>
                          <span className="tabular-nums">{`tools: ${report.toolCount}`}</span>
                        </div>
                        {report.summary.progress.length > 0 && (
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[11px] font-medium text-(--dsw-alias-label-secondary)">{t('ticketDetailTimelineReportProgress')}</span>
                            <ul className="m-0 list-disc pl-4 text-(--dsw-alias-label-primary)">
                              {report.summary.progress.map((line, index) => <li key={index}>{line}</li>)}
                            </ul>
                          </div>
                        )}
                        {report.summary.uncertainties.length > 0 && (
                          <div className="mt-2 flex flex-col gap-0.5">
                            <span className="text-[11px] font-medium text-(--dsw-alias-state-warn-primary)">{t('ticketDetailTimelineReportUncertainties')}</span>
                            <ul className="m-0 list-disc pl-4 text-(--dsw-alias-label-secondary)">
                              {report.summary.uncertainties.map((line, index) => <li key={index}>{line}</li>)}
                            </ul>
                          </div>
                        )}
                        {report.summary.userActions.length > 0 && (
                          <div className="mt-2 flex flex-col gap-0.5">
                            <span className="text-[11px] font-medium text-(--dsw-alias-state-business-primary)">{t('ticketDetailTimelineReportUserActions')}</span>
                            <ul className="m-0 list-disc pl-4 text-(--dsw-alias-label-primary)">
                              {report.summary.userActions.map((line, index) => <li key={index}>{line}</li>)}
                            </ul>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
    </section>
  )
}
