import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketResponse } from '@/client/apis/index.type'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { GitBranchIcon } from '@/client/components/icons'
import { channelMeta } from '@/client/config/channels'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { TicketLastProgress } from '@/client/pages/ticket/components/last-progress'
import { formatTicketDuration, inactiveRunningBadge, pickLatestReportHighlight, TICKET_DELIVERY_MODE_META, ticketPrimaryPrUrl } from '@/client/pages/ticket/model'
import { sanitizeChatTitle } from '@/utils/display'

type TicketItem = GetApiSupermeshTicketResponse['data'][number]

const MAX_REPO_CHIPS = 3

export function BoardCard({ task, refreshedAt }: { task: TicketItem, refreshedAt: string | null }): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const { openTicket, openResult } = useActions()
  const title = sanitizeChatTitle(task.title, task.title)
  const isReady = task.status === 'ready'
  const isDone = task.status === 'done'
  const hasMergeError = task.repositories.some(repo => Boolean(repo.mergeError))
  const lifecycleBadge = inactiveRunningBadge(task)
  const needsAttention = Boolean(task.prepareError || hasMergeError || lifecycleBadge?.tone === 'danger')
  const needsHumanAttention = Boolean(task.needsHuman || lifecycleBadge?.tone === 'warning')
  const duration = formatTicketDuration(task, refreshedAt)
  const sessionId = task.latestWorkerId ?? task.activeSessionId
  const prUrl = ticketPrimaryPrUrl(task.repositories)
  const deliveryMeta = TICKET_DELIVERY_MODE_META[task.deliveryMode]
  const lastProgress = pickLatestReportHighlight(task.timeline?.latestReport)
  const ChannelIcon = channelMeta(task.channelId).icon
  const visibleRepos = task.repositories.slice(0, MAX_REPO_CHIPS)
  const hiddenRepos = task.repositories.slice(MAX_REPO_CHIPS)
  const hasDuplicateProjectTag = task.repositories.some(repo =>
    repo.repositoryName.trim().toLocaleLowerCase() === task.projectName?.trim().toLocaleLowerCase(),
  )

  const accentClass = needsAttention
    ? 'border-l-2 border-l-(--dsw-alias-state-error-primary)'
    : isReady || needsHumanAttention
      ? 'border-l-2 border-l-(--dsw-alias-state-warn-primary)'
      : task.status === 'running'
        ? 'border-l-2 border-l-(--dsw-alias-state-business-primary)'
        : ''

  const handlePrimaryClick = (): void => {
    if (isReady)
      openResult(task.id)
    else
      openTicket(task.id)
  }

  return (
    <article
      className={`flex flex-col gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-3 ${accentClass}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-2 font-mono text-[11px] tabular-nums text-(--dsw-alias-label-tertiary)">
          <span className="shrink-0">{task.id}</span>
          {duration && (
            <span className="truncate" title={t(task.status === 'queued' ? 'ticketWaitDuration' : 'ticketExecutionDuration')}>
              {duration}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Tag tone={deliveryMeta.tone} className="px-1.5! py-0! text-[10px]! leading-4!">{t(deliveryMeta.label)}</Tag>
          {lifecycleBadge && <Tag tone={lifecycleBadge.tone} className="px-1.5! py-0! text-[10px]! leading-4!">{t(lifecycleBadge.label)}</Tag>}
          {Boolean(task.paused) && <Tag tone="warning" className="px-1.5! py-0! text-[10px]! leading-4!">{t('ticketStatusPaused')}</Tag>}
          {task.prepareError && <Tag tone="danger" className="px-1.5! py-0! text-[10px]! leading-4!">{t('ticketPrepareFailedTitle')}</Tag>}
          {!lifecycleBadge && task.needsHuman && !task.prepareError && <Tag tone="warning" className="px-1.5! py-0! text-[10px]! leading-4!">{t('ticketStageNeedsHuman')}</Tag>}
          {hasMergeError && <Tag tone="danger" className="px-1.5! py-0! text-[10px]! leading-4!">{t('ticketBoardMergeErrorBadge')}</Tag>}
        </div>
      </div>

      <h4 className="m-0 min-w-0">
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="line-clamp-2 w-fit max-w-full cursor-pointer border-0 bg-transparent p-0 text-left text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) underline-offset-2 outline-none [overflow-wrap:anywhere] hover:text-(--dsw-alias-state-business-primary) hover:underline focus-visible:text-(--dsw-alias-state-business-primary) focus-visible:underline"
        >
          {title}
        </button>
      </h4>

      {(task.projectName || task.repositories.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {task.projectName && !hasDuplicateProjectTag && <Tag tone="outline" className="px-1.5! py-0! text-[11px]! leading-5!">{task.projectName}</Tag>}
          {visibleRepos.map(repo => (
            <span
              key={repo.repositoryId}
              className="inline-flex max-w-full items-center gap-1 rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/55 px-1.5 py-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)"
              title={repo.branch ? `${repo.repositoryName} (${repo.branch})` : repo.repositoryName}
            >
              <GitBranchIcon width={11} height={11} className="shrink-0 text-(--dsw-alias-label-tertiary)" />
              <span className="truncate">{repo.repositoryName}</span>
            </span>
          ))}
          {hiddenRepos.length > 0 && (
            <span
              className="inline-flex items-center rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/55 px-1.5 py-0.5 font-mono text-[10px] leading-4 text-(--dsw-alias-label-tertiary)"
              title={hiddenRepos.map(repo => repo.branch ? `${repo.repositoryName} (${repo.branch})` : repo.repositoryName).join(', ')}
            >
              {t('ticketBoardMoreRepos', { count: hiddenRepos.length })}
            </span>
          )}
        </div>
      )}

      <TicketLastProgress highlight={lastProgress} />

      {task.status === 'queued' && task.queuePosition !== null && (
        <p className="m-0 font-mono text-[11px] text-(--dsw-alias-label-tertiary)">
          {t('ticketQueuePosition', { position: task.queuePosition, queued: task.queuePosition })}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-(--dsw-alias-border-l3) pt-2 text-[11px] text-(--dsw-alias-label-tertiary)">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <ChannelIcon width={12} height={12} className="shrink-0" />
          <span className="truncate">{task.channelName ?? task.channelId}</span>
        </span>
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          {prUrl && (
            <Button
              size="sm"
              variant="ghost"
              className="h-6! px-1.5! text-[11px]!"
              onClick={() => window.open(prUrl, '_blank', 'noopener,noreferrer')}
            >
              {t('overviewOpenPr')}
            </Button>
          )}
          {sessionId && (
            <Button
              size="sm"
              variant="ghost"
              className="h-6! px-1.5! text-[11px]!"
              onClick={() => ctx.uiWorkspace.openSession(sessionId as SessionId)}
            >
              {t('overviewOpenSession')}
            </Button>
          )}
          {isReady && (
            <Button size="sm" variant="primary" className="h-6! px-2! text-[11px]!" onClick={() => openResult(task.id)}>
              {t('ticketBoardOpenResult')}
            </Button>
          )}
          {isDone && (
            <Button size="sm" variant="ghost" className="h-6! px-1.5! text-[11px]!" onClick={() => openResult(task.id)}>
              {t('ticketBoardOpenResult')}
            </Button>
          )}
          <Button size="sm" variant="ghost" className="h-6! px-1.5! text-[11px]!" onClick={() => openTicket(task.id)}>
            {t('ticketBoardOpenDetail')}
          </Button>
        </div>
      </div>
    </article>
  )
}
