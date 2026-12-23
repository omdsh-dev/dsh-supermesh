import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import { useQuery } from '@tanstack/react-query'
import { getApiSupermeshTicket } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { TICKET_STATUS_META } from '@/client/pages/ticket/model'
import { isOpaqueIdentifier } from '@/utils/display'

export function Relations({ links, ticketId, empty, clear }: { clear?: boolean, links: GetApiSupermeshTicketidResponse['dependencies'], ticketId: string, empty: string }): ReactNode {
  const { openTicket } = useActions()
  const { t } = useTranslation()
  const { data: tickets, error, isLoading } = useQuery({
    queryKey: keys.ticketPage(1, 100),
    queryFn: ({ signal }) => getApiSupermeshTicket({ page: '1', pageSize: '100' }, { signal }),
    enabled: links.length > 0,
  })
  if (!links.length)
    return <Empty inline title={empty} icon={<StateDot state={clear ? 'done' : 'idle'} size={7} />} />
  if (isLoading)
    return <p role="status" className="m-0 text-xs text-(--dsw-alias-label-secondary)">{t('commonLoading')}</p>
  return (
    <>
      {error && <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{t('commonError')}</p>}
      <ul className="m-0 list-none divide-y divide-(--dsw-alias-border-l3) p-0">
        {links.map((link) => {
          const id = link.ticketId === ticketId ? link.relatedId : link.ticketId
          const task = tickets?.data.find(task => task.id === id)
          const title = task?.title && !isOpaqueIdentifier(task.title) ? task.title : null
          return (
            <li key={`${link.ticketId}:${link.relatedId}:${link.kind}`} className="py-2.5 text-xs leading-5 text-(--dsw-alias-label-secondary) first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <button type="button" className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left text-[13px] text-(--dsw-alias-label-primary) underline-offset-4 [overflow-wrap:anywhere] hover:underline" onClick={() => openTicket(id)}>
                  {title || (isOpaqueIdentifier(id) ? t('actionCenterOpenTicket') : id)}
                </button>
                {task && <span>{t(TICKET_STATUS_META[task.status].label)}</span>}
                {task?.needsHuman && <span>{t('ticketStageNeedsHuman')}</span>}
                {Boolean(task?.paused) && <span>{t('ticketStatusPaused')}</span>}
              </div>
              {(title || isOpaqueIdentifier(id) || isOpaqueIdentifier(task?.title)) && (
                <details className="mt-1 [overflow-wrap:anywhere]">
                  <summary className="w-fit cursor-pointer hover:text-(--dsw-alias-label-primary)">{t('ticketTechnicalDetails')}</summary>
                  {t('ticketId')}
                  {' '}
                  ·
                  <code>{id}</code>
                  {!title && task?.title && <div>{task.title}</div>}
                </details>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
