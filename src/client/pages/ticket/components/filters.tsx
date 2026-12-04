import type { ReactNode } from 'react'
import type { TicketFilters } from '@/client/pages/ticket/model'
import { Button, IconChevronDownOutlineRegular, Input, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { useQuery } from '@tanstack/react-query'
import { getApiSupermeshProject } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { TICKET_STATUS_OPTIONS } from '@/client/pages/ticket/model'

export function Filters(): ReactNode {
  const { t } = useTranslation()
  const { filters, openFilter } = useStore(state => state.ticket)
  const { setTicketFilters, resetTicketFilters, setTicketFilterMenu } = useActions()
  const projects = useQuery({ queryKey: keys.project, queryFn: () => getApiSupermeshProject() })
  const active = filters.query.trim() || filters.channel !== 'all' || filters.projectId !== 'all' || filters.status !== 'all' || filters.hasPrOnly
  const projectItems = [
    { id: 'all', label: t('ticketAllProjects') },
    ...(projects.data ?? [])
      .filter(item => Boolean(item.remoteUrl) && item.available !== false)
      .map(item => ({ id: item.id, label: item.name })),
  ]
  const menus: { key: 'channel' | 'projectId' | 'status', label: string, items: { id: string, label: string }[] }[] = [
    { key: 'channel', label: t('triggerChannelFilter'), items: [{ id: 'all', label: t('triggerAllChannels') }, { id: 'github', label: 'GitHub' }, { id: 'gitlab', label: 'GitLab' }, { id: 'feishu', label: t('triggerFeishu') }] },
    { key: 'projectId', label: t('ticketProjectFilter'), items: projectItems },
    { key: 'status', label: t('ticketStatusFilter'), items: TICKET_STATUS_OPTIONS.map(option => ({ id: option.id, label: t(option.label) })) },
  ]
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input type="search" value={filters.query} onChange={event => setTicketFilters({ query: event.currentTarget.value })} placeholder={t('ticketSearch')} aria-label={t('ticketSearch')} className="min-w-48 flex-1 !text-xs" />
      {active && <Button size="sm" variant="ghost" onClick={resetTicketFilters}>{t('triggerReset')}</Button>}
      {menus.map((menu) => {
        const currentLabel = menu.items.find(item => item.id === filters[menu.key])?.label ?? menu.items[0]?.label ?? ''
        return (
          <Menu
            key={menu.key}
            open={openFilter === menu.key}
            items={menu.items}
            selectedId={filters[menu.key]}
            onClose={() => setTicketFilterMenu(null)}
            onSelect={value => setTicketFilters({ [menu.key]: value } as Partial<TicketFilters>)}
            portal
            minWidthFromAnchor
            dense
            anchor={(
              <Button size="sm" variant="outline" aria-label={`${menu.label}: ${currentLabel}`} aria-haspopup="menu" aria-expanded={openFilter === menu.key} onClick={() => setTicketFilterMenu(openFilter === menu.key ? null : menu.key)}>
                {currentLabel}
                <IconChevronDownOutlineRegular size={14} />
              </Button>
            )}
          />
        )
      })}
      <label className="flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-(--dsw-alias-label-secondary)">
        <input type="checkbox" checked={filters.hasPrOnly} onChange={event => setTicketFilters({ hasPrOnly: event.currentTarget.checked })} className="accent-(--dsw-alias-state-business-primary)" />
        {t('ticketHasPrOnly')}
      </label>
    </div>
  )
}
