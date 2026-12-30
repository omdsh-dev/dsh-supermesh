import type { TicketFilters, TicketViewMode } from '@/client/pages/ticket/model'
import type { Filters } from '@/client/pages/trigger/model'
import type { ReturnPage } from '@/client/router/hash'
import type { RuntimeSettings, Section } from '@/client/store/setting'
import type { OverviewView } from '@/client/types'
import type { MessagingChannelId } from '@/types/chat'
import { defineStore } from '@deepseek-ai/dsh-client-store'
import { AGENT_GRAPH } from '@/client/config/constants'
import { parseLocationHash, syncBrowserHash } from '@/client/router/hash'
import { GROUPS, validSettings } from '@/client/store/setting'

export type TabKind = 'overview' | 'ticket' | 'activity' | 'channel' | 'setting'
export type ActivitySubTab = 'chat' | 'trigger'
export type Page = TabKind | 'chat' | 'trigger' | 'channel/detail' | 'ticket/detail' | 'result/detail' | 'trigger/detail'
export type ChatDetailSubTab = 'messages' | 'observer' | 'rules'

function initialRoute() {
  if (typeof window !== 'undefined' && window.location.hash) {
    const parsed = parseLocationHash(window.location.hash)
    if (parsed)
      return parsed
  }
  return { page: 'overview' as Page, ticketId: null as string | null, channelId: null as string | null, threadId: null as string | null }
}

function toReturnPage(page: Page): ReturnPage {
  if (page === 'overview' || page === 'ticket' || page === 'activity' || page === 'chat' || page === 'trigger' || page === 'trigger/detail')
    return page
  return 'ticket'
}

export const store = defineStore({
  init: () => {
    const saved: RuntimeSettings = {
      administrators: [],
      inferred: 'observe',
      publicBaseUrl: '',
      reposBaseDir: '',
      maxWorkers: 10,
      humanReservedSlots: 1,
      backgroundLimitMinutes: 30,
      autoMerge: false,
      autoMergeMaxLines: 200,
      uiVideoDemo: false,
      autoArchiveWorkers: false,
      deliveryMaxAttempts: 3,
      deliveryRetryCeilingSeconds: 60,
      memoryMaxTotalChars: 8000,
      memoryMaxEntries: 40,
      memoryMaxEntryChars: 200,
      worktreeStartCommand: '',
      worktreeStartTimeoutSeconds: 120,
      worktreeEndCommand: '',
      worktreeEndTimeoutSeconds: 120,
      worktreeEndOnlyWhenChanged: true,
      worktreeEndOnFailure: 'keep',
    }
    const route = initialRoute()
    const initialActivitySubTab: ActivitySubTab = route.page === 'chat' ? 'chat' : 'trigger'
    const initialPage: Page = route.page === 'chat' || route.page === 'trigger' ? 'activity' : route.page
    return ({
      navigation: {
        page: initialPage as Page,
        ticketId: route.ticketId,
        returnTo: 'overview' as ReturnPage,
      },
      overview: { view: 'needs-action' as OverviewView },
      activity: { subTab: initialActivitySubTab },
      channel: { selected: route.channelId },
      chat: {
        selected: null as { channelId: MessagingChannelId, chatId: string } | null,
        channelFilter: 'all' as 'all' | MessagingChannelId,
        scopeFilter: 'group' as 'group' | 'all',
        query: '',
        subTab: 'messages' as ChatDetailSubTab,
      },
      setting: { section: (route.section === 'projects' ? 'projects' : 'general') as Section, saved, draft: { ...saved }, notice: null as 'saved' | 'reset' | null, invalid: false },
      ticket: {
        viewMode: 'board' as TicketViewMode,
        fullscreen: false,
        openFilter: null as 'channel' | 'projectId' | null,
        filters: { query: '', channel: 'all', projectId: 'all', status: 'all', showCancelled: false } as TicketFilters,
      },
      trigger: { selectedId: route.threadId, focusTriggerId: null as string | null, openFilter: null as 'channel' | 'kind' | 'status' | null, filters: { query: '', channel: 'all', status: 'all', kind: 'all', mentionedOnly: false } as Filters },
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
    syncHash: (draft, hash: string) => {
      const parsed = parseLocationHash(hash)
      if (!parsed)
        return
      if (parsed.page === 'chat' || parsed.page === 'trigger') {
        draft.activity.subTab = parsed.page
        draft.navigation.page = 'activity'
      }
      else {
        if (parsed.page === 'trigger/detail')
          draft.activity.subTab = 'trigger'
        if (parsed.section === 'projects')
          draft.setting.section = 'projects'
        draft.navigation.page = parsed.page
      }
      draft.navigation.ticketId = parsed.ticketId
      draft.channel.selected = parsed.channelId
      if (parsed.threadId)
        draft.trigger.selectedId = parsed.threadId
      draft.graph.fullscreen = false
      draft.ticket.fullscreen = false
    },
    go: (draft, page: Page) => {
      let targetPage: Page = page
      let hashPage: Page = page
      if (page === 'chat' || page === 'trigger') {
        draft.activity.subTab = page
        targetPage = 'activity'
        hashPage = page
      }
      else if (page === 'activity') {
        hashPage = draft.activity.subTab
      }
      else if (page === 'trigger/detail') {
        draft.activity.subTab = 'trigger'
      }
      draft.navigation.page = targetPage
      draft.ticket.openFilter = null
      draft.trigger.openFilter = null
      draft.trigger.focusTriggerId = null
      draft.graph.fullscreen = false
      draft.ticket.fullscreen = false
      if (targetPage !== 'ticket/detail' && targetPage !== 'result/detail')
        draft.navigation.ticketId = null
      if (targetPage !== 'channel/detail')
        draft.channel.selected = null
      syncBrowserHash({
        page: hashPage,
        ticketId: draft.navigation.ticketId,
        channelId: draft.channel.selected,
        threadId: draft.trigger.selectedId,
      })
    },
    setActivitySubTab: (draft, subTab: ActivitySubTab) => {
      draft.activity.subTab = subTab
      if (draft.navigation.page === 'activity' || draft.navigation.page === 'chat' || draft.navigation.page === 'trigger')
        syncBrowserHash({ page: subTab })
    },
    setOverviewView: (draft, view: OverviewView) => {
      draft.overview.view = view
      if (view !== 'hierarchy')
        draft.graph.fullscreen = false
    },
    openChannel: (draft, id: string) => {
      draft.channel.selected = id
      draft.navigation.ticketId = null
      draft.graph.fullscreen = false
      draft.ticket.fullscreen = false
      draft.navigation.page = 'channel/detail'
      syncBrowserHash({ page: 'channel/detail', channelId: id })
    },
    openTicket: (draft, id: string) => {
      if (draft.navigation.page !== 'ticket/detail' && draft.navigation.page !== 'result/detail')
        draft.navigation.returnTo = toReturnPage(draft.navigation.page)
      draft.navigation.ticketId = id
      draft.channel.selected = null
      draft.graph.fullscreen = false
      draft.ticket.fullscreen = false
      draft.navigation.page = 'ticket/detail'
      syncBrowserHash({ page: 'ticket/detail', ticketId: id })
    },
    openResult: (draft, id: string) => {
      if (draft.navigation.page !== 'ticket/detail' && draft.navigation.page !== 'result/detail')
        draft.navigation.returnTo = toReturnPage(draft.navigation.page)
      draft.navigation.ticketId = id
      draft.channel.selected = null
      draft.graph.fullscreen = false
      draft.ticket.fullscreen = false
      draft.navigation.page = 'result/detail'
      syncBrowserHash({ page: 'result/detail', ticketId: id })
    },
    openThread: (draft, id: string) => {
      draft.activity.subTab = 'trigger'
      draft.trigger.selectedId = id
      draft.trigger.focusTriggerId = null
      draft.navigation.ticketId = null
      draft.channel.selected = null
      draft.graph.fullscreen = false
      draft.ticket.fullscreen = false
      draft.navigation.page = 'trigger/detail'
      syncBrowserHash({ page: 'trigger/detail', threadId: id })
    },
    openTriggerDelivery: (draft, threadId: string, triggerId: string) => {
      draft.activity.subTab = 'trigger'
      draft.trigger.selectedId = threadId
      draft.trigger.focusTriggerId = triggerId
      draft.navigation.ticketId = null
      draft.channel.selected = null
      draft.graph.fullscreen = false
      draft.ticket.fullscreen = false
      draft.navigation.page = 'trigger/detail'
      syncBrowserHash({ page: 'trigger/detail', threadId })
    },
    setTicketViewMode: (draft, viewMode: TicketViewMode) => {
      draft.ticket.viewMode = viewMode
      if (viewMode === 'board')
        draft.ticket.filters.status = 'all'
    },
    setTicketFullscreen: (draft, fullscreen: boolean) => {
      draft.ticket.fullscreen = fullscreen
      if (fullscreen)
        draft.graph.fullscreen = false
    },
    setTicketFilterMenu: (draft, filter: 'channel' | 'projectId' | null) => {
      draft.ticket.openFilter = filter
    },
    setTicketFilters: (draft, filters: Partial<TicketFilters>) => {
      Object.assign(draft.ticket.filters, filters)
      draft.ticket.openFilter = null
    },
    resetTicketFilters: (draft) => {
      draft.ticket.openFilter = null
      draft.ticket.filters = { query: '', channel: 'all', projectId: 'all', status: 'all', showCancelled: false }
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
    setGraphFullscreen: (draft, fullscreen: boolean) => {
      draft.graph.fullscreen = fullscreen
      if (fullscreen)
        draft.ticket.fullscreen = false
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
