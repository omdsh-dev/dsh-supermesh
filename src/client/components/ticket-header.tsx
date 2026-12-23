import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { Button, IconChevronDownOutlineRegular, Menu, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useTicketSessions } from '@/client/hooks/use-ticket-sessions'
import { useTranslation } from '@/client/hooks/use-translation'
import { PrStatus } from '@/client/pages/ticket/detail/components/pr-status'
import { TICKET_DELIVERY_MODE_META, TICKET_STATUS_META } from '@/client/pages/ticket/model'

type Ticket = Pick<GetApiSupermeshTicketidResponse['ticket'], 'title' | 'status' | 'deliveryMode'>
type PullRequest = Pick<GetApiSupermeshTicketidResponse['prSummary'], 'prUrl' | 'prState' | 'ciState'>

interface TicketAction {
  id: string
  label: string
  disabled?: boolean
  danger?: boolean
  run: () => void
}

export function TicketHeader({ ticketId, ticket, pr, sessionId, badges, children, actions = [] }: {
  ticketId: string
  ticket: Ticket
  pr: PullRequest
  sessionId?: string | null
  badges?: ReactNode
  children: ReactNode
  actions?: TicketAction[]
}): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const status = TICKET_STATUS_META[ticket.status]
  const [open, setOpen] = useState(false)
  const availableSession = useTicketSessions().get(sessionId ?? '')
  const items: TicketAction[] = availableSession
    ? [{ id: 'session', label: t('overviewOpenSession'), run: () => ctx.uiWorkspace.openSession(availableSession) }, ...actions]
    : actions
  return (
    <header className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs text-(--dsw-alias-label-tertiary)">{ticketId}</span>
        <Tag tone={status.tone}>{t(status.label)}</Tag>
        <span className="text-xs text-(--dsw-alias-label-secondary)">{t(TICKET_DELIVERY_MODE_META[ticket.deliveryMode].label)}</span>
        {badges}
        <PrStatus prSummary={pr} />
      </div>
      <h2 className="m-0 text-lg leading-7 font-medium [overflow-wrap:anywhere]">{ticket.title}</h2>
      <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2 empty:hidden">
        {children}
        {items.length === 1 && !items[0]!.danger
          ? <Button variant="outline" size="sm" disabled={items[0]!.disabled} onClick={items[0]!.run}>{items[0]!.label}</Button>
          : items.length > 0 && (
            <Menu
              open={open}
              onClose={() => setOpen(false)}
              items={items}
              onSelect={(id) => {
                setOpen(false)
                items.find(item => item.id === id)?.run()
              }}
              dense
              portal
              anchor={(
                <Button type="button" size="sm" variant="ghost" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
                  {t('overviewMore')}
                  <IconChevronDownOutlineRegular size={14} />
                </Button>
              )}
            />
          )}
      </div>
    </header>
  )
}
