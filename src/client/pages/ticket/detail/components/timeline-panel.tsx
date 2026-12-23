import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse, PostApiSupermeshTicketidTimelineBody } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import { Button, IconChevronDownOutlineRegular, Input, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { postApiSupermeshTicketIdTimeline } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { InlineChoiceMenu } from '@/client/components/inline-choice-menu'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { orderTimelineTasks } from '@/client/pages/ticket/model'
import { isOpaqueIdentifier } from '@/utils/display'

type TimelineSnapshot = NonNullable<GetApiSupermeshTicketidResponse['timeline']>
type TimelineTask = TimelineSnapshot['tasks'][number]
type Control = NonNullable<TimelineSnapshot['annotations'][number]['control']>

const TASK_STATUS: Record<TimelineTask['status'], DshSupermeshKey> = {
  pending: 'ticketDetailTimelineTaskPending',
  active: 'ticketDetailTimelineTaskActive',
  done: 'ticketDetailTimelineTaskDone',
  paused: 'ticketDetailTimelineTaskPaused',
  blocked: 'ticketDetailTimelineTaskBlocked',
  retired: 'ticketDetailTimelineTaskRetired',
}

const CONTROL_STATUS: Record<Control['delivery'] | NonNullable<Control['outcome']>['status'], DshSupermeshKey> = {
  completed: 'ticketStatusDone',
  answered: 'ticketControlAnswered',
  applied: 'ticketControlApplied',
  unavailable: 'ticketControlUnavailable',
  superseded: 'ticketControlSuperseded',
  accepted: 'ticketControlAccepted',
  sending: 'ticketControlSending',
  unknown: 'ticketControlUnknown',
}

const PRIORITIES = ['P0', 'P1', 'P2', 'P3'] as const
const REPORT_SECTIONS = [
  ['progress', 'ticketDetailTimelineReportProgress'],
  ['uncertainties', 'ticketDetailTimelineReportUncertainties'],
  ['userActions', 'ticketDetailTimelineReportUserActions'],
] as const

export function TimelinePanel({ ticketId, timeline, closed }: {
  ticketId: string
  timeline: TimelineSnapshot | null
  closed: boolean
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [annotationText, setAnnotationText] = useState('')
  const [targetTaskId, setTargetTaskId] = useState('')
  const [priorityMenu, setPriorityMenu] = useState<string | null>(null)
  const { mutate, isPending, error } = useMutation({
    mutationFn: (body: PostApiSupermeshTicketidTimelineBody) =>
      postApiSupermeshTicketIdTimeline({ id: encodeURIComponent(ticketId) }, body),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) })
      void client.invalidateQueries({ queryKey: keys.ticketResult(ticketId) })
      void client.invalidateQueries({ queryKey: keys.ticket })
    },
  })

  if (!timeline)
    return <Empty inline title={t('ticketDetailTimelineEmpty')} />
  const tree = timeline.trees.find(item => item.id === timeline.activeTreeId) ?? timeline.trees.at(-1)
  const treeId = tree?.id ?? timeline.activeTreeId ?? undefined
  const tasks = orderTimelineTasks(tree?.tasks ?? timeline.tasks)
  const [done, total] = timeline.progress
  const interactive = timeline.available && !closed
  if (!tasks.length && !total && !timeline.reports.length && !timeline.annotations.length && !treeId && !timeline.error)
    return <Empty inline title={t(timeline.available ? 'ticketDetailTimelineEmpty' : 'ticketDetailTimelineUnavailable')} />

  const selectedTask = tasks.find(({ task }) => task.id === targetTaskId)?.task
  const missingTarget = Boolean(targetTaskId && !selectedTask)
  const priorityItems = [
    ...PRIORITIES.map(priority => ({ id: priority, label: priority })),
    { id: 'clear', label: t('ticketDetailTimelinePriorityClear') },
  ]
  const controls = timeline.annotations.filter(item => item.control)
  const technical = error?.message || timeline.error || controls.length || isOpaqueIdentifier(tree?.title)
  return (
    <Section title={t('ticketDetailTimelineTitle')} meta={total > 0 && <span className="text-xs font-normal tabular-nums text-(--dsw-alias-label-secondary)">{t('ticketBoardTimelineProgress', { done, total })}</span>}>
      {total > 0 && (
        <div role="progressbar" aria-label={t('ticketDetailTimelineTitle')} aria-valuenow={done} aria-valuemax={total} className="h-1 w-full overflow-hidden rounded-full bg-(--dsw-alias-border-l3)">
          <div className="h-full rounded-full bg-(--dsw-alias-label-primary) transition-[width]" style={{ width: `${Math.min(100, done / total * 100)}%` }} />
        </div>
      )}
      {(tree?.title || (interactive && treeId)) && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 flex-1 text-[13px] font-medium [overflow-wrap:anywhere]">{isOpaqueIdentifier(tree?.title) ? t('ticketDetailTimelineTasks') : tree?.title}</span>
          {interactive && treeId && (['pause', 'resume'] as const).map(intent => (
            <Button key={intent} size="sm" variant="ghost" disabled={isPending} onClick={() => mutate({ action: 'control', target: { kind: 'tree', treeId }, intent })}>
              {t(intent === 'pause' ? 'ticketDetailTimelinePause' : 'ticketDetailTimelineResume')}
            </Button>
          ))}
        </div>
      )}
      {!timeline.available && <p role="status" className="m-0 text-xs text-(--dsw-alias-label-secondary)">{t('ticketDetailTimelineUnavailable')}</p>}
      {(error || (timeline.available && timeline.error)) && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{t('commonError')}</p>}
      {tasks.length > 0 && (
        <ul aria-label={t('ticketDetailTimelineTasks')} className="m-0 list-none divide-y divide-(--dsw-alias-border-l3) p-0">
          {tasks.map(({ task, depth }) => (
            <li key={task.id} style={{ paddingInlineStart: `${depth * 14}px` }} className="py-2 text-xs leading-5 text-(--dsw-alias-label-secondary) first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className={task.status === 'blocked' ? 'text-(--dsw-alias-state-error-primary)' : undefined}>{t(TASK_STATUS[task.status])}</span>
                <span className="min-w-0 flex-[1_1_10rem] text-[13px] text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">{task.title}</span>
                {task.done[1] > 0 && <span className="tabular-nums">{`${task.done[0]}/${task.done[1]}`}</span>}
                {interactive
                  ? (
                      <Menu
                        open={priorityMenu === task.id && !isPending}
                        onClose={() => setPriorityMenu(null)}
                        items={priorityItems}
                        selectedId={task.priority ?? 'clear'}
                        onSelect={(id) => {
                          setPriorityMenu(null)
                          const priority = PRIORITIES.find(item => item === id) ?? null
                          if (!isPending && priority !== (task.priority ?? null))
                            mutate({ action: 'priority', treeId, taskId: task.id, priority })
                        }}
                        portal
                        dense
                        align="end"
                        anchor={(
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`${task.title} · ${t('ticketPriority')}${task.priority ? `: ${task.priority}` : ''}`}
                            aria-haspopup="menu"
                            aria-expanded={priorityMenu === task.id && !isPending}
                            disabled={isPending}
                            onClick={() => setPriorityMenu(current => current === task.id ? null : task.id)}
                          >
                            {task.priority ?? t('ticketPriority')}
                            <IconChevronDownOutlineRegular size={14} />
                          </Button>
                        )}
                      />
                    )
                  : task.priority && <span>{task.priority}</span>}
                {interactive && (task.status === 'active' || task.status === 'pending' || task.status === 'paused') && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={() => mutate({ action: 'control', target: { kind: 'task', treeId, taskId: task.id }, intent: task.status === 'paused' ? 'resume' : 'pause' })}
                  >
                    {t(task.status === 'paused' ? 'ticketDetailTimelineResume' : 'ticketDetailTimelinePause')}
                  </Button>
                )}
              </div>
              {task.note && <p className="m-0 mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{task.note}</p>}
            </li>
          ))}
        </ul>
      )}
      {interactive && (
        <details className="text-xs text-(--dsw-alias-label-secondary)">
          <summary className="w-fit cursor-pointer hover:text-(--dsw-alias-label-primary)">{t('ticketDetailTimelineAnnotateSubmit')}</summary>
          <form
            className="mt-2 flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              const text = annotationText.trim()
              if (!text || missingTarget || isPending)
                return
              mutate({
                action: 'annotate',
                target: selectedTask ? { kind: 'task', treeId, taskId: selectedTask.id } : { kind: 'tree', treeId },
                text,
              }, { onSuccess: () => setAnnotationText('') })
            }}
          >
            <div className="w-full min-w-0 @min-[440px]:w-40">
              <InlineChoiceMenu
                label={t('ticketDetailTimelineTasks')}
                disabled={isPending}
                value={targetTaskId}
                options={[
                  { id: '', label: t('ticketDetailTimelineAnnotateTargetTree') },
                  ...(missingTarget ? [{ id: targetTaskId, label: t('ticketControlUnavailable'), disabled: true }] : []),
                  ...tasks.map(({ task }) => ({ id: task.id, label: t('ticketDetailTimelineAnnotateTargetTask', { title: task.title }) })),
                ]}
                onChange={setTargetTaskId}
              />
            </div>
            <Input
              value={annotationText}
              onChange={event => setAnnotationText(event.currentTarget.value)}
              placeholder={t('ticketDetailTimelineAnnotatePlaceholder')}
              aria-label={t('ticketDetailTimelineAnnotatePlaceholder')}
              disabled={isPending}
              className="min-w-0 flex-[1_1_12rem]"
            />
            <Button type="submit" size="sm" variant="outline" disabled={isPending || missingTarget || !annotationText.trim()}>{t('ticketDetailTimelineAnnotateSubmit')}</Button>
          </form>
        </details>
      )}
      {timeline.annotations.length > 0 && (
        <details className="text-xs leading-5 text-(--dsw-alias-label-secondary)">
          <summary className="w-fit cursor-pointer hover:text-(--dsw-alias-label-primary)">
            {t('ticketDetailTimelineAnnotations')}
            {' '}
            ·
            {' '}
            {timeline.annotations.length}
          </summary>
          <ol className="m-0 mt-2 flex list-none flex-col gap-3 p-0 [overflow-wrap:anywhere]">
            {[...timeline.annotations].reverse().map(({ id, text, target, control, createdAt, reply }) => {
              const task = target.kind === 'task' ? tasks.find(item => item.task.id === target.task)?.task : null
              return (
                <li key={id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="whitespace-pre-wrap text-[13px] text-(--dsw-alias-label-primary)">
                      {control
                        ? [task?.title, t(control.action === 'pause' ? 'ticketDetailTimelinePause' : 'ticketDetailTimelineResume'), t(CONTROL_STATUS[control.outcome?.status ?? control.delivery])].filter(Boolean).join(' · ')
                        : text}
                    </span>
                    <time className="tabular-nums">{new Date(createdAt).toLocaleString()}</time>
                  </div>
                  {reply && <p className="m-0 mt-1 border-l-2 border-(--dsw-alias-border-l3) pl-3 whitespace-pre-wrap">{reply.text}</p>}
                </li>
              )
            })}
          </ol>
        </details>
      )}
      {timeline.reports.length > 0 && (
        <details className="text-xs leading-5 text-(--dsw-alias-label-secondary)">
          <summary className="w-fit cursor-pointer hover:text-(--dsw-alias-label-primary)">
            {t('ticketDetailTimelineReports')}
            {' '}
            ·
            {' '}
            {timeline.reports.length}
          </summary>
          <ol className="m-0 mt-3 flex list-none flex-col gap-4 p-0 [overflow-wrap:anywhere]">
            {[...timeline.reports].reverse().map(report => (
              <li key={report.id}>
                <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 tabular-nums">
                  <span>{`${new Date(report.start).toLocaleString()} – ${new Date(report.end).toLocaleTimeString()}`}</span>
                  <span>{t('ticketToolCount', { count: report.toolCount })}</span>
                </div>
                {REPORT_SECTIONS.map(([key, label]) => report.summary[key].length > 0 && (
                  <div key={key} className="mt-1.5">
                    <span className="font-medium">{t(label)}</span>
                    <ul className="m-0 list-disc pl-5 text-[13px] leading-6 text-(--dsw-alias-label-primary)">
                      {report.summary[key].map((line, index) => <li key={index}>{line}</li>)}
                    </ul>
                  </div>
                ))}
              </li>
            ))}
          </ol>
        </details>
      )}
      {Boolean(technical) && (
        <details className="text-xs leading-5 text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]">
          <summary className="w-fit cursor-pointer hover:text-(--dsw-alias-label-primary)">{t('ticketTechnicalDetails')}</summary>
          {isOpaqueIdentifier(tree?.title) && <div>{tree?.title}</div>}
          {timeline.error && <div>{timeline.error}</div>}
          {error && <div>{error.message}</div>}
          {controls.map(item => (
            <div key={item.id}>
              {new Date(item.createdAt).toLocaleString()}
              {' '}
              ·
              {' '}
              <code>{[item.control?.action, item.control?.delivery, item.control?.outcome?.status, item.text].filter(Boolean).join(' · ')}</code>
            </div>
          ))}
        </details>
      )}
    </Section>
  )
}
