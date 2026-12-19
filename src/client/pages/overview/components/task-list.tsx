import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { If } from 'react-if-lite'
import { getApiSupermeshTicket } from '@/client/apis'
import { Empty } from '@/client/components/empty'
import { TasksIcon } from '@/client/components/icons'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { Row } from '@/client/pages/ticket/components/row'

export function TaskList(): ReactNode {
  const { t } = useTranslation()
  const ticket = useQuery({
    queryKey: keys.ticketPage(1, 5),
    queryFn: () => getApiSupermeshTicket({ page: '1', pageSize: '5' }),
    refetchInterval: 15_000,
  })
  if (ticket.error)
    return <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{ticket.error instanceof Error ? ticket.error.message : t('commonError')}</p>
  if (ticket.isLoading)
    return <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('commonLoading')}</p>
  const list = ticket.data?.data ?? []
  const refreshedAt = ticket.dataUpdatedAt ? new Date(ticket.dataUpdatedAt).toISOString() : null

  return (
    <If
      cond={list.length}
      else={(
        <Empty
          title={t('overviewTasksEmpty')}
          description={t('overviewTasksEmptyDescription')}
          icon={<TasksIcon width={28} height={28} />}
        />
      )}
    >
      <ul className="pl-0">
        {list.map(task => (
          <Row key={task.id} task={task} refreshedAt={refreshedAt} />
        ))}
      </ul>
    </If>
  )
}
