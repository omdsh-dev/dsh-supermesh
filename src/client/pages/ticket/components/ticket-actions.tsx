import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketResponse } from '@/client/apis/index.type'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions } from '@/client/hooks/use-store'
import { useTicketSessions } from '@/client/hooks/use-ticket-sessions'
import { useTranslation } from '@/client/hooks/use-translation'
import { ticketPrimaryPrUrl } from '@/client/pages/ticket/model'

export function TicketActions({ task, board = false }: { task: GetApiSupermeshTicketResponse['data'][number], board?: boolean }): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const { openResult } = useActions()
  const sessions = useTicketSessions()
  const sessionId = sessions.get(task.activeSessionId ?? task.latestWorkerId ?? '')
  const prUrl = ticketPrimaryPrUrl(task.repositories)
  const hasResult = task.status === 'ready' || task.status === 'done'
  if (!prUrl && !sessionId && !hasResult)
    return null
  const variant = board ? 'ghost' : 'outline'
  const className = board ? 'h-6! px-1.5! text-[11px]!' : undefined
  return (
    <div className={board ? 'flex shrink-0 flex-wrap items-center gap-1' : 'flex shrink-0 flex-wrap items-center gap-1.5 pl-6 @min-[760px]:pl-0'}>
      {prUrl && <Button size="sm" variant={variant} className={className} onClick={() => window.open(prUrl, '_blank', 'noopener,noreferrer')}>{t('overviewOpenPr')}</Button>}
      {sessionId && <Button size="sm" variant={variant} className={className} onClick={() => ctx.uiWorkspace.openSession(sessionId)}>{t('overviewOpenSession')}</Button>}
      {hasResult && <Button size="sm" variant={board ? 'ghost' : 'primary'} className={className} onClick={() => openResult(task.id)}>{t('ticketBoardOpenResult')}</Button>}
    </div>
  )
}
