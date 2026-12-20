import type { TicketFilters } from '@/client/pages/ticket/model'
import type { Filters } from '@/client/pages/trigger/model'
import type { RuntimeSettings, Section } from '@/client/store/setting'
import type { OverviewView } from '@/client/types'
import type { MessagingChannelId } from '@/types/chat'
import { defineStore } from '@deepseek-ai/dsh-client-store'
import { AGENT_GRAPH } from '@/client/config/constants'
import { GROUPS, validSettings } from '@/client/store/setting'

export type TabKind = 'overview' | 'ticket' | 'trigger' | 'chat' | 'channel' | 'setting'
export type Page = TabKind | 'channel/detail' | 'ticket/detail' | 'trigger/detail'
export type ChatDetailSubTab = 'messages' | 'observer' | 'rules'

export const store = defineStore({
  init: () => {
    const saved: RuntimeSettings = { administrators: [], admission: {}, autoAcceptRules: [], inferred: 'observe', maxWorkers: 10, humanReservedSlots: 1, backgroundLimitMinutes: 30, autoMerge: false, autoMergeMaxLines: 200, autoArchiveWorkers: false, deliveryMaxAttempts: 3, deliveryRetryCeilingSeconds: 60, memoryMaxTotalChars: 8000, memoryMaxEntries: 40, memoryMaxEntryChars: 200 }
    return ({
      navigation: { page: 'overview' as Page, ticketId: null as string | null, returnTo: 'overview' as 'overview' | 'ticket' | 'trigger' | 'trigger/detail' },
      channel: { selected: null as string | null },
      chat: {
        selected: null as { channelId: MessagingChannelId, chatId: string } | null,
        channelFilter: 'all' as 'all' | MessagingChannelId,
        scopeFilter: 'group' as 'group' | 'all',
        query: '',
        subTab: 'messages' as ChatDetailSubTab,
      },
      overview: { view: 'recent' as OverviewView },
      setting: { section: 'general' as Section, saved, draft: { ...saved }, notice: null as 'saved' | 'reset' | null, invalid: false },
      ticket: { openFilter: null as 'channel' | 'projectId' | 'status' | null, filters: { query: '', channel: 'all', projectId: 'all', status: 'all', hasPrOnly: false } as TicketFilters },
      trigger: { selectedId: null as string | null, focusTriggerId: null as string | null, openFilter: null as 'channel' | 'kind' | 'status' | null, filters: { query: '', channel: 'all', status: 'all', kind: 'all', mentionedOnly: false } as Filters },
      graph: { zoom: 1, x: 0, y: 0, selectedId: null as string | null, fullscreen: false },
    })
  },
  actions: {
    receiveGeneralSettings: (draft, administrators: string[]) => {
      draft.setting.saved.administrators = [...administrators]
      draft.setting.draft.administrators = [...administrators]
      draft.setting.invalid = false
      draft.setting.notice = 'saved'
    },
    receiveSettings: (draft, value: RuntimeSettings, section: 'runtime' | 'execution' | 'delivery') => {
      draft.setting.saved = value
      for (const key of GROUPS[section])
        Object.assign(draft.setting.draft, { [key]: value[key] })
      draft.setting.draft.administrators = [...value.administrators]
      draft.setting.invalid = false
      draft.setting.notice = 'saved'
    },
    go: (draft, page: Page) => {
      draft.navigation.page = page
      draft.ticket.openFilter = null
      draft.trigger.openFilter = null
      draft.trigger.focusTriggerId = null
      draft.graph.fullscreen = false
      if (page !== 'ticket/detail')
        draft.navigation.ticketId = null
      if (page !== 'channel/detail')
        draft.channel.selected = null
    },
    openChannel: (draft, id: string) => {
      draft.channel.selected = id
      draft.navigation.ticketId = null
      draft.graph.fullscreen = false
      draft.navigation.page = 'channel/detail'
    },
    openTicket: (draft, id: string) => {
      if (draft.navigation.page !== 'ticket/detail')
        draft.navigation.returnTo = draft.navigation.page === 'overview' || draft.navigation.page === 'trigger' || draft.navigation.page === 'trigger/detail' ? draft.navigation.page : 'ticket'
      draft.navigation.ticketId = id
      draft.channel.selected = null
      draft.graph.fullscreen = false
      draft.navigation.page = 'ticket/detail'
    },
    openThread: (draft, id: string) => {
      draft.trigger.selectedId = id
      draft.trigger.focusTriggerId = null
      draft.navigation.ticketId = null
      draft.channel.selected = null
      draft.graph.fullscreen = false
      draft.navigation.page = 'trigger/detail'
    },
    /** 从概览的受阻投递跳过来：打开话题详情，并让详情定位那条失败投递。 */
    openTriggerDelivery: (draft, threadId: string, triggerId: string) => {
      draft.trigger.selectedId = threadId
      draft.trigger.focusTriggerId = triggerId
      draft.navigation.ticketId = null
      draft.channel.selected = null
      draft.graph.fullscreen = false
      draft.navigation.page = 'trigger/detail'
    },
    setTicketFilterMenu: (draft, filter: 'channel' | 'projectId' | 'status' | null) => {
      draft.ticket.openFilter = filter
    },
    setTicketFilters: (draft, filters: Partial<TicketFilters>) => {
      Object.assign(draft.ticket.filters, filters)
      draft.ticket.openFilter = null
    },
    resetTicketFilters: (draft) => {
      draft.ticket.openFilter = null
      draft.ticket.filters = { query: '', channel: 'all', projectId: 'all', status: 'all', hasPrOnly: false }
    },
    setTriggerFilterMenu: (draft, filter: 'channel' | 'kind' | 'status' | null) => {
      draft.trigger.openFilter = filter
    },
    setTriggerFilters: (draft, filters: Partial<Filters>) => {
      Object.assign(draft.trigger.filters, filters)
      draft.trigger.openFilter = null
    },
    resetTriggerFilters: (draft) => {
      draft.trigger.openFilter = null
      draft.trigger.filters = { query: '', channel: 'all', status: 'all', kind: 'all', mentionedOnly: false }
    },
    clearSettingNotice: (draft) => {
      draft.setting.notice = null
    },
    setSettingSection: (draft, section: Section) => {
      draft.setting.section = section
      draft.setting.invalid = false
      draft.setting.notice = null
    },
    editSettings: (draft, patch: Partial<RuntimeSettings>) => {
      Object.assign(draft.setting.draft, patch)
      if (patch.autoMerge === false && !validSettings({ ...draft.setting.saved, autoMergeMaxLines: draft.setting.draft.autoMergeMaxLines }))
        draft.setting.draft.autoMergeMaxLines = draft.setting.saved.autoMergeMaxLines
      draft.setting.invalid = false
      draft.setting.notice = null
    },
    resetSettings: (draft, section: 'runtime' | 'execution' | 'delivery') => {
      for (const key of GROUPS[section])
        Object.assign(draft.setting.draft, { [key]: draft.setting.saved[key] })
      draft.setting.invalid = false
      draft.setting.notice = null
    },
    setOverviewView: (draft, view: OverviewView) => {
      draft.overview.view = view
      if (view !== 'hierarchy')
        draft.graph.fullscreen = false
    },
    zoomGraph: (draft, delta: number) => {
      draft.graph.zoom = Math.max(AGENT_GRAPH.zoomMin, Math.min(AGENT_GRAPH.zoomMax, draft.graph.zoom + delta))
    },
    setGraphView: (draft, view: { zoom: number, x: number, y: number }) => {
      draft.graph.zoom = Math.max(AGENT_GRAPH.zoomMin, Math.min(AGENT_GRAPH.zoomMax, view.zoom))
      draft.graph.x = view.x
      draft.graph.y = view.y
    },
    panGraph: (draft, x: number, y: number) => {
      draft.graph.x += x
      draft.graph.y += y
    },
    resetGraph: (draft) => {
      draft.graph.zoom = 1
      draft.graph.x = 0
      draft.graph.y = 0
    },
    setGraphFullscreen: (draft, fullscreen: boolean) => {
      draft.graph.fullscreen = fullscreen
    },
    selectAgent: (draft, id: string | null) => {
      draft.graph.selectedId = id
    },
    selectChatRoom: (draft, room: { channelId: MessagingChannelId, chatId: string } | null) => {
      draft.chat.selected = room
    },
    setChatFilters: (draft, patch: Partial<{ channelFilter: 'all' | MessagingChannelId, scopeFilter: 'group' | 'all', query: string }>) => {
      Object.assign(draft.chat, patch)
    },
    setChatSubTab: (draft, subTab: ChatDetailSubTab) => {
      draft.chat.subTab = subTab
    },
  },
})
