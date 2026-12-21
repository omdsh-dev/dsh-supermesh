import type { ReactNode } from 'react'
import type { TicketFilters } from '@/client/pages/ticket/model'
import { Button, IconChevronDownOutlineRegular, Input, Menu, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useQuery } from '@tanstack/react-query'
import { getApiSupermeshProject } from '@/client/apis'
import { channelFilterItems } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'

export function Filters({
  cancelledCount,
}: {
  cancelledCount?: number
}): ReactNode {
  const { t } = useTranslation()
  const { filters, openFilter } = useStore(state => state.ticket)
  const { setTicketFilters, resetTicketFilters, setTicketFilterMenu } = useActions()
  const projects = useQuery({ queryKey: keys.project, queryFn: () => getApiSupermeshProject() })
  const active = Boolean(filters.query.trim() || filters.channel !== 'all' || filters.projectId !== 'all' || filters.status !== 'all' || filters.showCancelled)
  const projectItems = [
    { id: 'all', label: t('ticketAllProjects') },
    ...(projects.data ?? [])
      .filter(item => item.available !== false)
      .map(item => ({ id: item.id, label: item.name })),
  ]
  const menus: { key: 'channel' | 'projectId', label: string, items: { id: string, label: string }[] }[] = [
    { key: 'projectId', label: t('ticketProjectFilter'), items: projectItems },
    { key: 'channel', label: t('triggerChannelFilter'), items: channelFilterItems(t) },
  ]

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        type="search"
        value={filters.query}
        onChange={event => setTicketFilters({ query: event.currentTarget.value })}
        placeholder={t('ticketSearch')}
        aria-label={t('ticketSearch')}
        className="min-w-44 flex-1 !text-xs"
      />
      <Button size="sm" variant="ghost" className={active ? undefined : 'invisible'} disabled={!active} onClick={resetTicketFilters}>{t('triggerReset')}</Button>
      {menus.map((menu) => {
        const currentLabel = menu.items.find(item => item.id === filters[menu.key])?.label ?? menu.items[0]?.label ?? ''
        return (
          <Menu
            key={menu.key}
            open={openFilter === menu.key}
            items={menu.items}
            maxVisibleRows={menu.key === 'projectId' ? 8 : undefined}
            selectedId={filters[menu.key]}
            onClose={() => setTicketFilterMenu(null)}
            onSelect={value => setTicketFilters({ [menu.key]: value } as Partial<TicketFilters>)}
            portal
            minWidthFromAnchor
            dense
            anchor={(
              <Button
                size="sm"
                variant="outline"
                aria-label={`${menu.label}: ${currentLabel}`}
                aria-haspopup="menu"
                aria-expanded={openFilter === menu.key}
                onClick={() => setTicketFilterMenu(openFilter === menu.key ? null : menu.key)}
              >
                {currentLabel}
                <IconChevronDownOutlineRegular size={14} />
              </Button>
            )}
          />
        )
      })}
      <div className="flex h-8 items-center gap-2 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 text-xs text-(--dsw-alias-label-secondary)">
        <span>
          {t('ticketBoardShowCancelled')}
          {cancelledCount !== undefined && cancelledCount > 0 ? ` (${cancelledCount})` : ''}
        </span>
        <Switch
          checked={filters.showCancelled}
          label={t('ticketBoardShowCancelled')}
          onChange={showCancelled => setTicketFilters({ showCancelled })}
        />
      </div>
    </div>
  )
}
