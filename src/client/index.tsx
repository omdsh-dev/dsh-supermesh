import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { ConversationNodeDefinition } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { SessionEvent } from '@deepseek-ai/dsh-session/types'

import type { ClientContext } from '@/client/types/context'
import type { SessionRole } from '@/client/ui/session-role/role'
import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { getApiSupermeshSessionRole } from '@/client/apis'
import { client } from '@/client/client'
import { AgentIcon, GitForkIcon, Layers2Icon, ReceptionIcon, SupermeshIcon } from '@/client/components/icons'
import { PluginContext } from '@/client/config/context'
import { keys } from '@/client/config/query-keys'
import { TicketSessionsProvider } from '@/client/hooks/use-ticket-sessions'
import { dicts } from '@/client/locale'
import { Panel as SupermeshPanel } from '@/client/panel'
import { isSupermeshDeepLinkHash } from '@/client/router/hash'
import { store } from '@/client/store'
import { PresetSeat, PresetSeatController } from '@/client/ui/agent-preset/seat'
import { Notification } from '@/client/ui/mailbox/notification'
import { Panel as MailboxPanel } from '@/client/ui/mailbox/panel'
import { SessionRoleHeaderBadge } from '@/client/ui/session-role/header-badge'

type MailboxNoticeEvent = Extract<SessionEvent, { type: 'user/message' }>

const ROLE_ICONS: Record<SessionRole, typeof ReceptionIcon> = {
  reception: ReceptionIcon,
  orchestrator: GitForkIcon,
  manager: Layers2Icon,
  worker: AgentIcon,
}

function SessionRoleIcon({ sessionId }: { sessionId: string }) {
  const { data } = useQuery({ queryKey: keys.sessionRole, queryFn: () => getApiSupermeshSessionRole() })
  const role = data?.sessions.find(session => session.sessionId === sessionId)?.role
  const Icon = role && Object.hasOwn(ROLE_ICONS, role) ? ROLE_ICONS[role] : null
  return Icon ? <Icon /> : null
}

const PANEL_ID = 'dsh-supermesh' as MainPanelId
const NS = 'dshSupermesh' as const

export const inject = ['slots', 'locale', 'sessions', 'layout', 'uiWorkspace', 'uiConversation', 'configForms', 'remote', 'remote:agentPresets']

export function apply(ctx: ClientContext): void {
  ctx.effect(
    () => ctx.locale.register(NS, dicts),
    `${NS}: dictionaries`,
  )

  const definition: ConversationNodeDefinition<MailboxNoticeEvent> = {
    kind: 'supermesh-mailbox-notification',
    target: 'chat',
    match: event => event.type === 'user/message' && event.data.source.kind === 'supermesh-mailbox' && event.data.source.form === 'notice'
      ? { id: String(event.data.id), role: 'start', exclusive: true }
      : null,
    start: (_, match) => match.event as MailboxNoticeEvent,
    update: context => context.state,
    buildViewNode: context => context.state && context.start
      ? {
          key: context.key,
          kind: 'supermesh-mailbox-notification',
          id: context.id,
          target: 'chat',
          anchorSeq: context.state.seq,
          location: context.start.location,
          visibility: 'visible',
          groupTree: 'input',
          data: context.state,
        }
      : null,
  }
  ctx.effect(() => ctx.uiConversation.events.register(definition), 'supermesh:mailbox-notification')

  const t = ctx.locale.bind(NS)

  ctx.slots.inject('main', () => ctx.slots.register(
    {
      name: 'main',
      key: PANEL_ID,
      locale: NS,
      store,
    },
    props => (
      <QueryClientProvider client={client}>
        <PluginContext.Provider value={{
          ctx,
          t: props.t,
          useStore: props.useStore,
          actions: props.actions,
          renderFactorySlot: props.renderFactorySlot,
        }}
        >
          <TicketSessionsProvider useSessions={props.useSessions} useWorkspaces={props.useWorkspaces}>
            <SupermeshPanel />
          </TicketSessionsProvider>
        </PluginContext.Provider>
      </QueryClientProvider>
    ),
  ))

  // 官方选择器把插件内部预设也列出来；内部会话没有身份，手选只会得到一条坏会话。
  // 以 priority -10 覆盖新会话页的预设条目，只隐藏展示，注册与注入逻辑不动。
  const presetSeat = new PresetSeatController(ctx, ctx.configForms.developerTools.enabled)
  ctx.effect(() => ctx.sessions.list.subscribe(() => presetSeat.reconcile()), 'supermesh:preset-seat:sessions')
  ctx.effect(() => ctx.configForms.developerTools.enabled.subscribe(() => void presetSeat.load()), 'supermesh:preset-seat:developer-tools')
  ctx.slots.inject('conversation.hero.agentPreset', () => ctx.slots.register({
    name: 'conversation.hero.agentPreset',
    priority: -10,
    locale: NS,
    inject: () => ({
      hooks: { presetSeat: presetSeat.store },
      load: () => presetSeat.load(),
      select: (id: string) => { presetSeat.select(id) },
      dismiss: () => { presetSeat.dismiss() },
    }),
  }, props => (
    <QueryClientProvider client={client}>
      <PresetSeat {...props} />
    </QueryClientProvider>
  )))

  // Worker 会话不再能被误认为普通会话：标题栏常驻只读角色标识。
  ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register(
    { name: 'conversation.session.header.actions', id: `${PANEL_ID}:role-badge`, order: 10, locale: NS },
    props => (
      <QueryClientProvider client={client}>
        <PluginContext.Provider value={{ ctx, t: props.t }}>
          <SessionRoleHeaderBadge sessionId={props.sessionId} useSessions={props.useSessions} />
        </PluginContext.Provider>
      </QueryClientProvider>
    ),
  ))

  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register(
    { name: 'conversation.chat.node', key: 'supermesh-mailbox-notification', locale: NS },
    props => (
      <PluginContext.Provider value={{ ctx, t: props.t }}>
        <Notification node={props.node} />
      </PluginContext.Provider>
    ),
  ))

  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register(
    { name: 'conversation.input.dock', id: 'supermesh-mailbox', order: 1, locale: NS },
    props => (
      <QueryClientProvider client={client}>
        <PluginContext.Provider key={props.sessionId} value={{ ctx, t: props.t }}>
          <MailboxPanel sessionId={props.sessionId} />
        </PluginContext.Provider>
      </QueryClientProvider>
    ),
  ))

  ctx.slots.inject('sidebar.session.row.leading', () => ctx.slots.register(
    {
      name: 'sidebar.session.row.leading',
      id: `${PANEL_ID}:role-icon`,
      order: 10,
      locale: NS,
    },
    props => (
      <QueryClientProvider client={client}>
        <PluginContext.Provider value={{ ctx, t: props.t }}>
          <SessionRoleIcon sessionId={props.sessionId} />
        </PluginContext.Provider>
      </QueryClientProvider>
    ),
  ))

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
    {
      name: 'sidebar.panellist',
      id: PANEL_ID,
      order: 10,
      label: () => t('panel'),
      locale: NS,
    },
    ({ size }) => <SupermeshIcon width={size} height={size} />,
  ))

  ctx.effect(() => {
    if (typeof window === 'undefined')
      return () => {}
    const openDeepLink = (): void => {
      if (isSupermeshDeepLinkHash(window.location.hash))
        ctx.layout.selectPanel(PANEL_ID)
    }
    openDeepLink()
    window.addEventListener('hashchange', openDeepLink)
    return () => window.removeEventListener('hashchange', openDeepLink)
  }, `${NS}: hash-deeplink`)
}
