import type { MenuEntry, SegmentedTab } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReactNode } from 'react'
import type { Page, TabKind } from '@/client/store'
import { Button, IconChevronDownOutlineRegular, Menu, SegmentedTabs, Switch as SwitchControl, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { Case, Switch } from 'react-if-lite'
import { getApiSupermeshMainAgent, getApiSupermeshProcessing, getApiSupermeshProject, getApiSupermeshSetting, patchApiSupermeshSetting, putApiSupermeshProjectIdSession, putApiSupermeshSessionOrchestrator } from '@/client/apis'
import { isTransientApiError } from '@/client/client'
import { keys } from '@/client/config/query-keys'
import { useDshContext } from '@/client/hooks/use-dsh-context'
import { useActions, useStore } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Activity } from '@/client/pages/activity/page'
import { ChannelDetail } from '@/client/pages/channel/detail/page'
import { Channel } from '@/client/pages/channel/page'
import { Overview } from '@/client/pages/overview/page'
import { ResultPage } from '@/client/pages/result/page'
import { Setting } from '@/client/pages/setting/page'
import { TicketDetail } from '@/client/pages/ticket/detail/page'
import { Ticket } from '@/client/pages/ticket/page'
import { TriggerDetail } from '@/client/pages/trigger/detail/page'

const TABS = [
  { kind: 'overview', label: 'tabOverview' },
  { kind: 'ticket', label: 'tabTickets' },
  { kind: 'activity', label: 'tabActivity' },
  { kind: 'channel', label: 'tabChannels' },
  { kind: 'setting', label: 'tabSettings' },
] as const

function tabOf(page: Page): TabKind {
  if (page === 'ticket' || page === 'ticket/detail' || page === 'result/detail')
    return 'ticket'
  if (page === 'activity' || page === 'chat' || page === 'trigger' || page === 'trigger/detail')
    return 'activity'
  if (page === 'channel' || page === 'channel/detail')
    return 'channel'
  if (page === 'setting')
    return 'setting'
  return 'overview'
}

export function Panel(): ReactNode {
  const { t } = useTranslation()
  const ctx = useDshContext()
  const client = useQueryClient()
  const refreshSession = (queryKey: typeof keys.mainAgent | typeof keys.project) => Promise.all([
    client.invalidateQueries({ queryKey, exact: true }),
    client.invalidateQueries({ queryKey: keys.sessionRole }),
    client.invalidateQueries({ queryKey: keys.node }),
    client.invalidateQueries({ queryKey: keys.status }),
  ])
  const opening = useMutation({
    mutationFn: async (input: { mainAgentId?: string, role?: 'reception' | 'orchestrator' }) => {
      const navigation = ctx.layout.beginNavigation()
      const result = await putApiSupermeshSessionOrchestrator(input ?? {})
      if (!result || typeof result.sessionId !== 'string' || !result.sessionId.trim())
        throw new Error(result && 'message' in result && typeof result.message === 'string' ? result.message : t('openOrchestratorSessionFailed'))
      if (!navigation.aborted)
        ctx.uiWorkspace.openSession(result.sessionId as SessionId)
    },
    onSettled: () => refreshSession(keys.mainAgent),
  })
  const [mainMenuOpen, setMainMenuOpen] = useState(false)
  const [projectMenuOpen, setProjectMenuOpen] = useState(false)
  const mainAgents = useQuery({ queryKey: keys.mainAgent, queryFn: () => getApiSupermeshMainAgent() })
  const projects = useQuery({ queryKey: keys.project, queryFn: () => getApiSupermeshProject() })
  const activeMainAgents = (mainAgents.data ?? []).filter(agent => agent.enabled)
  const mainSessionItems: MenuEntry[] = activeMainAgents.length > 1
    ? activeMainAgents.flatMap(agent => [
        { id: `${agent.id}:reception`, label: `${agent.name} · ${t('sessionRoleReception')}` },
        { id: `${agent.id}:orchestrator`, label: `${agent.name} · ${t('sessionRoleOrchestrator')}` },
      ])
    : [
        { id: 'default:reception', label: t('openReceptionSession') },
        { id: 'default:orchestrator', label: t('openOrchestratorSession') },
      ]
  const openingManager = useMutation({
    mutationFn: async (projectId: string) => {
      const navigation = ctx.layout.beginNavigation()
      const result = await putApiSupermeshProjectIdSession({ id: encodeURIComponent(projectId) })
      if (!result || typeof result.sessionId !== 'string' || !result.sessionId.trim())
        throw new Error(result && 'message' in result && typeof result.message === 'string' ? result.message : t('openManagerSessionFailed'))
      if (!navigation.aborted)
        ctx.uiWorkspace.openSession(result.sessionId as SessionId)
    },
    onSettled: () => refreshSession(keys.project),
  })
  const availableProjects = [...(projects.data ?? [])]
    .filter(project => project.available !== false)
    .sort((left, right) => Number(Boolean(right.enabled)) - Number(Boolean(left.enabled)) || left.name.localeCompare(right.name))
  const projectItems: MenuEntry[] = availableProjects.map(project => ({
    id: project.id,
    label: project.name,
  }))
  const settings = useQuery({ queryKey: keys.setting, queryFn: () => getApiSupermeshSetting() })
  const processing = useQuery({
    queryKey: keys.processing,
    queryFn: ({ signal }) => getApiSupermeshProcessing({ signal }),
    refetchInterval: 15_000,
  })
  const reconnectQuery = [settings, mainAgents, projects].find(query => isTransientApiError(query.error))
  const retryQueries = () => {
    void settings.refetch()
    void mainAgents.refetch()
    void projects.refetch()
  }
  const togglePush = useMutation({
    mutationFn: (inboxPush: boolean) => patchApiSupermeshSetting({ inboxPush }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.setting }),
  })
  const selectedTicketId = useStore(state => state.navigation.ticketId)
  const page = useStore(state => state.navigation.page)
  const overviewView = useStore(state => state.overview.view)
  const graphFullscreen = useStore(state => state.graph.fullscreen)
  const ticketFullscreen = useStore(state => state.ticket.fullscreen)
  const boardView = useStore(state => state.ticket.viewMode === 'board')
  const fillBoard = page === 'ticket' && boardView && !ticketFullscreen
  const workspaceFullscreen = (page === 'overview' && overviewView === 'hierarchy' && graphFullscreen)
    || (page === 'ticket' && ticketFullscreen)
  const { go: navigate, syncHash } = useActions()

  // keep:effect Synchronize browser URL hash deep links (such as #/result/:id) into panel navigation state.
  useEffect(() => {
    if (typeof window === 'undefined')
      return
    const applyHash = (): void => {
      if (window.location.hash)
        syncHash(window.location.hash)
    }
    applyHash()
    window.addEventListener('hashchange', applyHash)
    return () => window.removeEventListener('hashchange', applyHash)
  }, [syncHash])

  const tabsId = useId().replaceAll(':', '')
  const items = TABS.map(tab => ({ value: tab.kind, label: t(tab.label), id: `${tabsId}-${tab.kind}`, panelId: `${tabsId}-${tab.kind}-panel` })) as [SegmentedTab<TabKind>, ...SegmentedTab<TabKind>[]]
  const tab = tabOf(page)

  return (
    <div className="relative flex h-full min-h-0 w-full min-w-0 flex-col">
      <section className={`box-border flex h-full min-h-0 w-full min-w-0 max-w-full flex-col items-center px-[clamp(20px,4vw,48px)] text-[13px] leading-5 text-(--dsw-alias-label-primary) [scrollbar-gutter:stable] [&_*]:box-border ${workspaceFullscreen ? 'overflow-hidden' : 'overflow-y-auto'}`} style={{ fontFamily: 'var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif)' }}>
        <header className="flex w-full min-w-0 max-w-300 flex-none flex-col gap-5 pt-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-xl leading-7 font-semibold">{t('title')}</h1>
              <p className="mt-1 text-[13px] leading-5 text-(--dsw-alias-label-secondary)">{t('desc')}</p>
            </div>
            <div className="flex items-center gap-2">
              {processing.data?.paused && <Tag tone="warning">{t('processingPausedTag')}</Tag>}
              <span className="text-[13px] leading-5 text-(--dsw-alias-label-secondary)">{t('inboxPush')}</span>
              <SwitchControl checked={settings.data?.inboxPush ?? true} disabled={!settings.data || togglePush.isPending} label={t('inboxPush')} onChange={inboxPush => togglePush.mutate(inboxPush)} />
              <Menu
                open={mainMenuOpen}
                align="end"
                portal
                items={mainSessionItems}
                onClose={() => setMainMenuOpen(false)}
                onSelect={(selected) => {
                  setMainMenuOpen(false)
                  const idx = selected.lastIndexOf(':')
                  const agentId = idx > 0 ? selected.slice(0, idx) : undefined
                  const role = (idx > 0 ? selected.slice(idx + 1) : 'orchestrator') as 'reception' | 'orchestrator'
                  opening.mutate({
                    ...(agentId && agentId !== 'default' ? { mainAgentId: agentId } : {}),
                    role,
                  })
                }}
                anchor={(
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={opening.isPending}
                    aria-haspopup="menu"
                    aria-expanded={mainMenuOpen}
                    onClick={() => setMainMenuOpen(open => !open)}
                  >
                    <span>{t('openOrchestratorSession')}</span>
                    <IconChevronDownOutlineRegular size={14} className={`flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${mainMenuOpen ? 'rotate-180' : ''}`} />
                  </Button>
                )}
              />
              <Menu
                open={projectMenuOpen}
                align="end"
                portal
                items={projectItems}
                maxVisibleRows={8}
                onClose={() => setProjectMenuOpen(false)}
                onSelect={(projectId) => {
                  setProjectMenuOpen(false)
                  openingManager.mutate(projectId)
                }}
                anchor={(
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={openingManager.isPending}
                    aria-haspopup="menu"
                    aria-expanded={projectMenuOpen}
                    onClick={() => setProjectMenuOpen(open => !open)}
                  >
                    <span>{t('openManagerSession')}</span>
                    <IconChevronDownOutlineRegular size={14} className={`flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${projectMenuOpen ? 'rotate-180' : ''}`} />
                  </Button>
                )}
              >
                {projects.isLoading
                  ? <p role="status" className="m-0 px-3 py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('openManagerSessionLoading')}</p>
                  : projects.error
                    ? <p role="alert" className="m-0 px-3 py-2 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{projects.error.message}</p>
                    : availableProjects.length === 0
                      ? <p className="m-0 px-3 py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('openManagerSessionEmpty')}</p>
                      : null}
              </Menu>
            </div>
          </div>
          <div className="w-full min-w-0 overflow-x-auto"><SegmentedTabs size="sm" items={items} value={tab} onChange={navigate} label={t('tabsLabel')} className="w-fit" /></div>
        </header>
        {reconnectQuery && (
          <div role="status" className="mt-4 flex w-full max-w-300 items-center justify-between gap-3 rounded-lg border border-(--dsw-alias-border-primary) bg-(--dsw-alias-bg-secondary) px-4 py-2.5 text-[13px] text-(--dsw-alias-label-secondary)">
            <span>{t('serviceReloading')}</span>
            <Button variant="outline" size="sm" onClick={retryQueries}>{t('serviceRetry')}</Button>
          </div>
        )}
        <div id={`${tabsId}-${tab}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className={`mt-6 flex w-full min-w-0 max-w-300 flex-col gap-6 ${fillBoard ? 'min-h-80 flex-1' : 'flex-none'}`}>
          {opening.error && <p role="alert">{opening.error.message}</p>}
          {openingManager.error && <p role="alert">{openingManager.error.message}</p>}
          {settings.error && !reconnectQuery && <p role="alert">{settings.error.message}</p>}
          {togglePush.error && <p role="alert">{t('inboxPushFailed')}</p>}
          <div key={page} className={`min-w-0 ${workspaceFullscreen ? '' : 'supermesh-view-enter'} ${fillBoard ? 'flex min-h-0 flex-1 flex-col' : ''}`}>
            <Switch value={page}>
              <Case cond="overview"><Overview /></Case>
              <Case cond="ticket"><Ticket /></Case>
              <Case cond="ticket/detail"><TicketDetail key={selectedTicketId ?? 'none'} /></Case>
              <Case cond="result/detail"><ResultPage key={selectedTicketId ?? 'none'} /></Case>
              <Case cond="activity"><Activity /></Case>
              <Case cond="chat"><Activity /></Case>
              <Case cond="trigger"><Activity /></Case>
              <Case cond="trigger/detail"><TriggerDetail /></Case>
              <Case cond="channel"><Channel /></Case>
              <Case cond="channel/detail"><ChannelDetail /></Case>
              <Case cond="setting"><Setting /></Case>
            </Switch>
          </div>
        </div>
      </section>
    </div>
  )
}
