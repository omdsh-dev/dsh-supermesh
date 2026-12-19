import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketResponse } from '@/client/apis/index.type'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { GitBranchIcon } from '@/client/components/icons'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { sanitizeChatTitle } from '@/utils/display'

type TicketItem = GetApiSupermeshTicketResponse['data'][number]

export function BoardCard({ task }: { task: TicketItem }): ReactNode {
  const { t } = useTranslation()
  const { openTicket, openResult } = useActions()
  const title = sanitizeChatTitle(task.title, task.title)
  const isReady = task.status === 'ready'
  const isDone = task.status === 'done'
  const hasMergeError = task.repositories.some(repo => Boolean(repo.mergeError))
  const timeline = task.timeline
  const [doneCount, totalCount] = timeline?.progress ?? [0, 0]
  const progressPct = totalCount > 0 ? Math.min(100, Math.round((doneCount / totalCount) * 100)) : 0

  const handlePrimaryClick = (): void => {
    if (isReady)
      openResult(task.id)
    else
      openTicket(task.id)
  }

  return (
    <article
      className={`group flex flex-col gap-2.5 rounded-xl border bg-(--dsw-alias-bg-layer-1) p-3.5 transition-colors hover:border-(--dsw-alias-border-l1) ${
        isReady ? 'border-(--dsw-alias-state-warn-primary)/50' : 'border-(--dsw-alias-border-l3)'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left font-[inherit] outline-none focus-visible:underline"
        >
          <span className="block font-mono text-[11px] text-(--dsw-alias-label-tertiary)">{task.id}</span>
          <h4 className="m-0 mt-0.5 line-clamp-2 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) [overflow-wrap:anywhere] group-hover:text-(--dsw-alias-state-business-primary)">
            {title}
          </h4>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        {task.projectName && <Tag tone="outline">{task.projectName}</Tag>}
        {Boolean(task.paused) && <Tag tone="warning">{t('ticketStatusPaused')}</Tag>}
        {task.prepareError && <Tag tone="danger">{t('ticketPrepareFailedTitle')}</Tag>}
        {task.stage === 'needs_human' && !task.prepareError && <Tag tone="warning">{t('ticketStageNeedsHuman')}</Tag>}
        {hasMergeError && <Tag tone="danger">{t('ticketBoardMergeErrorBadge')}</Tag>}
      </div>

      {task.repositories.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {task.repositories.map(repo => (
            <span
              key={repo.repositoryId}
              className="inline-flex max-w-full items-center gap-1 rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/60 px-1.5 py-0.5 text-[11px] text-(--dsw-alias-label-secondary)"
              title={repo.branch ? `${repo.repositoryName} (${repo.branch})` : repo.repositoryName}
            >
              <GitBranchIcon width={11} height={11} className="shrink-0 text-(--dsw-alias-label-tertiary)" />
              <span className="truncate">{repo.repositoryName}</span>
            </span>
          ))}
        </div>
      )}

      {timeline && (totalCount > 0 || timeline.activeTask) && (
        <div className="flex flex-col gap-1 rounded-lg bg-(--dsw-alias-bg-layer-2)/50 px-2.5 py-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium tabular-nums text-(--dsw-alias-label-secondary)">
              {t('ticketBoardTimelineProgress', { done: doneCount, total: totalCount })}
            </span>
            {timeline.activeTask?.priority && (
              <Tag tone="info" className="px-1! py-0! text-[10px]! leading-4!">{timeline.activeTask.priority}</Tag>
            )}
          </div>
          {totalCount > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-(--dsw-alias-border-l3)">
              <div
                className="h-full rounded-full bg-(--dsw-alias-state-business-primary) transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
          {timeline.activeTask && (
            <p className="m-0 truncate text-[11px] leading-4 text-(--dsw-alias-label-tertiary)" title={timeline.activeTask.title}>
              {t('ticketBoardTimelineActive', { title: timeline.activeTask.title })}
            </p>
          )}
        </div>
      )}

      {task.status === 'queued' && task.queuePosition !== null && (
        <p className="m-0 text-[11px] text-(--dsw-alias-label-tertiary)">
          {t('ticketQueuePosition', { position: task.queuePosition, queued: task.queuePosition })}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-(--dsw-alias-border-l3) pt-2 text-[11px] text-(--dsw-alias-label-tertiary)">
        <span className="truncate">{task.channelName ?? task.channelId}</span>
        <div className="flex shrink-0 items-center gap-1">
          {isReady && (
            <>
              <Button size="sm" variant="primary" className="h-6! px-2! text-[11px]!" onClick={() => openResult(task.id)}>
                {t('ticketBoardOpenResult')}
              </Button>
              <Button size="sm" variant="ghost" className="h-6! px-1.5! text-[11px]!" onClick={() => openTicket(task.id)}>
                {t('ticketBoardOpenDetail')}
              </Button>
            </>
          )}
          {isDone && (
            <>
              <Button size="sm" variant="ghost" className="h-6! px-1.5! text-[11px]!" onClick={() => openResult(task.id)}>
                {t('ticketBoardOpenResult')}
              </Button>
              <Button size="sm" variant="ghost" className="h-6! px-1.5! text-[11px]!" onClick={() => openTicket(task.id)}>
                {t('ticketBoardOpenDetail')}
              </Button>
            </>
          )}
          {!isReady && !isDone && (
            <Button size="sm" variant="ghost" className="h-6! px-1.5! text-[11px]!" onClick={() => openTicket(task.id)}>
              {t('ticketBoardOpenDetail')}
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}
