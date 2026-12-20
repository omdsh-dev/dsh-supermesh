import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { PostApiSupermeshTicketidTimelineBody } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import type { TicketTimelineSummary, TicketTimelineTask } from '@/client/pages/ticket/model'
import { Button, IconChevronDownOutlineRegular, Input, Menu, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { postApiSupermeshTicketIdTimeline } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { orderTimelineTasks, pickLatestReportHighlight, timelineTrackTasks } from '@/client/pages/ticket/model'

type PriorityValue = 'P0' | 'P1' | 'P2' | 'P3' | null

const STATUS_META: Record<TicketTimelineTask['status'], {
  label: DshSupermeshKey
  bar: string
  dot: string
  tone: 'quiet' | 'info' | 'success' | 'warning' | 'danger'
}> = {
  pending: {
    label: 'ticketDetailTimelineTaskPending',
    bar: 'bg-(--dsw-alias-border-l2)',
    dot: 'bg-(--dsw-alias-label-dimmed)',
    tone: 'quiet',
  },
  active: {
    label: 'ticketDetailTimelineTaskActive',
    bar: 'bg-(--dsw-alias-state-business-primary) animate-pulse',
    dot: 'bg-(--dsw-alias-state-business-primary)',
    tone: 'info',
  },
  done: {
    label: 'ticketDetailTimelineTaskDone',
    bar: 'bg-(--dsw-alias-state-success-primary)',
    dot: 'bg-(--dsw-alias-state-success-primary)',
    tone: 'success',
  },
  paused: {
    label: 'ticketDetailTimelineTaskPaused',
    bar: 'bg-(--dsw-alias-state-warn-primary)',
    dot: 'bg-(--dsw-alias-state-warn-primary)',
    tone: 'warning',
  },
  blocked: {
    label: 'ticketDetailTimelineTaskBlocked',
    bar: 'bg-(--dsw-alias-state-error-primary)',
    dot: 'bg-(--dsw-alias-state-error-primary)',
    tone: 'danger',
  },
  retired: {
    label: 'ticketDetailTimelineTaskRetired',
    bar: 'bg-(--dsw-alias-border-l3)',
    dot: 'bg-(--dsw-alias-border-l1)',
    tone: 'quiet',
  },
}

export function TimelineInline({
  ticketId,
  timeline,
  closed,
  compact = false,
}: {
  ticketId: string
  timeline: TicketTimelineSummary
  closed: boolean
  compact?: boolean
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [expanded, setExpanded] = useState(false)
  const [annotationText, setAnnotationText] = useState('')
  const [openPriorityTaskId, setOpenPriorityTaskId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const timelineMutation = useMutation({
    mutationFn: (body: PostApiSupermeshTicketidTimelineBody) =>
      postApiSupermeshTicketIdTimeline({ id: encodeURIComponent(ticketId) }, body),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.ticket })
      void client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) })
      void client.invalidateQueries({ queryKey: keys.ticketResult(ticketId) })
    },
  })

  const trackTasks = useMemo(() => timelineTrackTasks(timeline.tasks), [timeline.tasks])
  const orderedTasks = useMemo(() => orderTimelineTasks(timeline.tasks), [timeline.tasks])
  const highlight = useMemo(() => pickLatestReportHighlight(timeline.latestReport), [timeline.latestReport])

  const [doneCount, totalCount] = timeline.progress
  const progressPct = totalCount > 0 ? Math.min(100, Math.round((doneCount / totalCount) * 100)) : 0
  const interactive = Boolean(timeline.available && !closed)
  const treeId = timeline.activeTreeId ?? undefined

  const priorityItems: MenuEntry[] = [
    { id: 'P0', label: 'P0' },
    { id: 'P1', label: 'P1' },
    { id: 'P2', label: 'P2' },
    { id: 'P3', label: 'P3' },
    { id: '__clear__', label: t('ticketDetailTimelinePriorityClear') },
  ]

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

  const handleAnnotate = async (): Promise<void> => {
    const trimmed = annotationText.trim()
    if (!trimmed)
      return
    const ok = await runAction({
      action: 'annotate',
      target: { kind: 'tree', treeId },
      text: trimmed,
    })
    if (ok)
      setAnnotationText('')
  }

  return (
    <div className={`flex flex-col gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/55 ${compact ? 'px-2.5 py-2' : 'px-2.5 py-2'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-mono font-medium tabular-nums text-(--dsw-alias-label-secondary)">
            {`${doneCount}/${totalCount}`}
          </span>
          {timeline.activeTask?.priority && (
            <Tag tone="info" className="px-1! py-0! text-[10px]! leading-4!">
              {timeline.activeTask.priority}
            </Tag>
          )}
        </div>
        {timeline.tasks.length > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(current => !current)}
            className="inline-flex cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 text-[11px] font-medium text-(--dsw-alias-label-secondary) transition-colors hover:text-(--dsw-alias-state-business-primary) focus-visible:underline"
          >
            <span>
              {expanded
                ? t('ticketTimelineCollapse')
                : t('ticketTimelineExpand', { count: timeline.tasks.length })}
            </span>
            <IconChevronDownOutlineRegular
              size={12}
              className={`transition-transform duration-120 ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>

      {trackTasks.length > 0
        ? (
            <div className="flex w-full items-center gap-[3px]" role="group" aria-label={t('ticketBoardTimelineProgress', { done: doneCount, total: totalCount })}>
              {trackTasks.map((task) => {
                const meta = STATUS_META[task.status]
                const tooltip = `${task.title} · ${t(meta.label)}${task.priority ? ` (${task.priority})` : ''}`
                return (
                  <span
                    key={task.id}
                    title={tooltip}
                    aria-label={tooltip}
                    className={`h-1.5 min-w-[5px] flex-1 rounded-full transition-colors ${meta.bar}`}
                  />
                )
              })}
            </div>
          )
        : totalCount > 0
          ? (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-(--dsw-alias-border-l3)">
                <div
                  className="h-full rounded-full bg-(--dsw-alias-state-business-primary) transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )
          : null}

      {timeline.activeTask && (
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] leading-4">
          <span
            aria-hidden="true"
            className={`size-1.5 shrink-0 rounded-full ${STATUS_META[timeline.activeTask.status].dot}`}
          />
          <span
            className="min-w-0 truncate text-(--dsw-alias-label-primary)"
            title={timeline.activeTask.title}
          >
            {timeline.activeTask.title}
          </span>
        </div>
      )}

      {highlight && (
        <p
          className={`m-0 truncate text-[11px] leading-4 ${
            highlight.kind === 'uncertainty'
              ? 'text-(--dsw-alias-state-warn-primary)'
              : highlight.kind === 'action'
                ? 'text-(--dsw-alias-state-business-primary)'
                : 'text-(--dsw-alias-label-tertiary)'
          }`}
          title={highlight.text}
        >
          <span className="mr-1 font-medium">
            {t(
              highlight.kind === 'uncertainty'
                ? 'ticketTimelineReportUncertaintyPrefix'
                : highlight.kind === 'action'
                  ? 'ticketTimelineReportActionPrefix'
                  : 'ticketTimelineReportProgressPrefix',
            )}
            :
          </span>
          {highlight.text}
        </p>
      )}

      {expanded && orderedTasks.length > 0 && (
        <div className="supermesh-collapse-enter mt-1 flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-2">
          {interactive && treeId && (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6! px-2! text-[11px]!"
                disabled={timelineMutation.isPending}
                onClick={() => void runAction({ action: 'control', target: { kind: 'tree', treeId }, intent: 'pause' })}
              >
                {t('ticketTimelineTreePause')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6! px-2! text-[11px]!"
                disabled={timelineMutation.isPending}
                onClick={() => void runAction({ action: 'control', target: { kind: 'tree', treeId }, intent: 'resume' })}
              >
                {t('ticketTimelineTreeResume')}
              </Button>
            </div>
          )}

          {!timeline.available && (
            <p className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">
              {t('ticketDetailTimelineUnavailable')}
            </p>
          )}

          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {orderedTasks.map(({ task, depth }) => {
              const meta = STATUS_META[task.status]
              const isPaused = task.status === 'paused'
              const canControl = interactive && (task.status === 'active' || task.status === 'pending' || task.status === 'paused')
              return (
                <li
                  key={task.id}
                  style={{ paddingLeft: `${depth * 12}px` }}
                  className="flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between gap-1.5 rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2 py-1 text-[11px]">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={`size-1.5 shrink-0 rounded-full ${meta.dot}`}
                        title={t(meta.label)}
                      />
                      <span
                        className={`min-w-0 truncate ${task.status === 'done' || task.status === 'retired' ? 'text-(--dsw-alias-label-tertiary) line-through' : 'text-(--dsw-alias-label-primary)'}`}
                        title={task.note ? `${task.title} — ${task.note}` : task.title}
                      >
                        {task.title}
                      </span>
                      {task.done[1] > 0 && (
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-(--dsw-alias-label-tertiary)">
                          {`${task.done[0]}/${task.done[1]}`}
                        </span>
                      )}
                      {!interactive && task.priority && (
                        <Tag tone="info" className="px-1! py-0! text-[10px]! leading-4!">{task.priority}</Tag>
                      )}
                    </div>

                    {interactive && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Menu
                          open={openPriorityTaskId === task.id}
                          onClose={() => setOpenPriorityTaskId(null)}
                          items={priorityItems}
                          selectedId={task.priority ?? '__clear__'}
                          onSelect={(value) => {
                            setOpenPriorityTaskId(null)
                            const priority: PriorityValue = value === '__clear__' ? null : value as 'P0' | 'P1' | 'P2' | 'P3'
                            void runAction({ action: 'priority', treeId, taskId: task.id, priority })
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
                              className="h-5! px-1! font-mono! text-[10px]!"
                              onClick={() => setOpenPriorityTaskId(current => current === task.id ? null : task.id)}
                            >
                              {task.priority ?? 'P?'}
                            </Button>
                          )}
                        />
                        {canControl && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={timelineMutation.isPending}
                            className="h-5! px-1.5! text-[10px]!"
                            onClick={() => void runAction({
                              action: 'control',
                              target: { kind: 'task', treeId, taskId: task.id },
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
                    <p className="m-0 truncate pl-3 text-[10px] leading-4 text-(--dsw-alias-label-tertiary)" title={task.note}>
                      {task.note}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>

          {interactive && (
            <form
              className="flex items-center gap-1.5"
              onSubmit={(event) => {
                event.preventDefault()
                void handleAnnotate()
              }}
            >
              <Input
                value={annotationText}
                onChange={event => setAnnotationText(event.currentTarget.value)}
                placeholder={t('ticketTimelineAnnotateShortPlaceholder')}
                aria-label={t('ticketTimelineAnnotateShortPlaceholder')}
                disabled={timelineMutation.isPending}
                className="h-7! min-w-0 flex-1 !text-[11px]"
              />
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="h-7! shrink-0 px-2! text-[11px]!"
                disabled={timelineMutation.isPending || !annotationText.trim()}
              >
                {t('ticketDetailTimelineAnnotateSubmit')}
              </Button>
            </form>
          )}

          {actionError && (
            <p role="alert" className="m-0 text-[11px] leading-4 text-(--dsw-alias-state-error-primary)">
              {actionError}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
