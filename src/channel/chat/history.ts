import type { ChannelItem, ResourceReaded, ThreadRow } from '@/channel/_shared/types'
import type { ArchivedChatMessage } from '@/channel/chat/archive'
import type { ChatRuntimeContext, ChatTriggerMeta, ParsedChatResource } from '@/channel/chat/state'
import type { ChatHistoryItem, ChatReadMode, ChatReadOptions } from '@/channel/chat/types'
import type { ChatScope } from '@/types/chat'
import { ChannelError } from '@/channel/_shared/error'
import {
  compileSafeSearchRegex,
  formatChatMessageBody,
  readChatArchive,
  readDismissedRanges,
  renderChatHistoryItems,
} from '@/channel/chat/archive'
import { extractChatScopeAndId } from '@/channel/chat/config'
import { normalizeIsoTimestamp, parseRootId } from '@/channel/chat/state'
import { db } from '@/database'
import { courier } from '@/service/courier'

export function createChatHistory(ctx: ChatRuntimeContext) {
  function parseResource(value: string): ParsedChatResource {
    const trimmed = value.trim()
    if (trimmed.startsWith('thread/')) {
      const threadId = trimmed.slice('thread/'.length).trim()
      if (!threadId || !threadId.startsWith(`${ctx.driver.id}:`))
        throw new ChannelError('invalid_resource')
      return { kind: 'thread', threadId }
    }
    if (trimmed.startsWith('trigger/')) {
      const triggerId = trimmed.slice('trigger/'.length).trim()
      if (!triggerId || !triggerId.startsWith(`${ctx.driver.id}:`))
        throw new ChannelError('invalid_resource')
      return { kind: 'trigger', triggerId }
    }
    throw new ChannelError('invalid_resource')
  }

  function historyItemToChannelItem(item: ChatHistoryItem | ArchivedChatMessage, fallbackUrl: string): ChannelItem {
    const ts = normalizeIsoTimestamp(item.createdAt)
    const replyTo = item.replyToMessageId ?? item.parentId
    return {
      id: item.messageId,
      kind: 'message',
      actor: item.senderName || item.senderId,
      body: formatChatMessageBody(item),
      url: item.url ?? fallbackUrl,
      createdAt: ts,
      updatedAt: ts,
      ...(replyTo ? { replyTo } : {}),
    }
  }

  async function mapFetchedHistoryItems(
    fetched: ChatHistoryItem[],
    chatId: string,
    fallbackUrl: string,
  ): Promise<ChannelItem[]> {
    if (fetched.length === 0)
      return []
    const archived = await readChatArchive(ctx.driver.id, chatId)
    const byId = new Map(archived.map(item => [item.messageId, item]))
    return fetched.map((item) => {
      const prior = byId.get(item.messageId)
      return historyItemToChannelItem(prior ? { ...prior, ...item } : item, fallbackUrl)
    })
  }

  function triggerToChannelItem(
    trigger: Awaited<ReturnType<typeof db.trigger.findById>> & object,
    fallbackUrl: string,
  ): ChannelItem {
    return {
      id: trigger.ref && trigger.ref !== 'passive_batch' ? trigger.ref : trigger.id,
      kind: 'message',
      actor: trigger.actorName ?? ctx.driver.id,
      body: trigger.text,
      url: trigger.url ?? fallbackUrl,
      createdAt: trigger.at,
      updatedAt: trigger.at,
    }
  }

  async function collectAndRenderChatHistory(params: {
    mode: ChatReadMode
    limit?: number
    scope: ChatScope
    chatId: string
    thread: ThreadRow
    fallbackUrl: string
    messageId?: string
    rootId?: string
    parentId?: string
    platformThreadId?: string
    signal?: AbortSignal
    options?: ChatReadOptions
  }): Promise<ChannelItem[]> {
    if (params.options?.pattern !== undefined)
      compileSafeSearchRegex(params.options.pattern)

    const [archived, localTriggers, dismissedRanges] = await Promise.all([
      readChatArchive(ctx.driver.id, params.chatId),
      db.trigger.listByThread(params.thread.id, 100),
      params.scope === 'group' ? readDismissedRanges(ctx.driver.id, params.chatId) : Promise.resolve([]),
    ])

    const byMessageId = new Map<string, ArchivedChatMessage>()
    for (const item of archived)
      byMessageId.set(item.messageId, item)

    const legacyBatchFallbackItems: ChannelItem[] = []
    for (const trig of [...localTriggers].reverse()) {
      if (trig.ref === 'passive_batch') {
        const trigMeta = await courier.state<ChatTriggerMeta>(ctx.driver.id, 'trigger_meta', trig.id)
        if (trigMeta?.batchMessages?.length) {
          for (const msg of trigMeta.batchMessages) {
            if (!byMessageId.has(msg.messageId)) {
              byMessageId.set(msg.messageId, {
                messageId: msg.messageId,
                senderId: msg.senderId,
                senderName: msg.senderName,
                text: msg.text,
                createdAt: normalizeIsoTimestamp(msg.createdAt),
                ...(msg.rootId ? { rootId: msg.rootId } : {}),
                ...(msg.replyToMessageId ? { replyToMessageId: msg.replyToMessageId } : {}),
                ...(msg.imagePaths?.length ? { imagePaths: msg.imagePaths } : {}),
                ...(msg.attachments?.length ? { attachments: msg.attachments } : {}),
                url: trig.url ?? params.fallbackUrl,
              })
            }
          }
        }
        else {
          const hasAnyArchived = trigMeta?.batchMessageIds?.some(id => byMessageId.has(id)) ?? false
          if (!hasAnyArchived)
            legacyBatchFallbackItems.push(triggerToChannelItem(trig, params.fallbackUrl))
        }
        continue
      }

      const msgId = trig.ref || trig.id
      if (!byMessageId.has(msgId)) {
        byMessageId.set(msgId, {
          messageId: msgId,
          senderId: trig.actorName ?? ctx.driver.id,
          senderName: trig.actorName ?? ctx.driver.id,
          text: trig.text,
          createdAt: normalizeIsoTimestamp(trig.at),
          url: trig.url ?? params.fallbackUrl,
        })
      }
    }

    const fetchHistory = ctx.driver.facets.history?.fetch
    if (fetchHistory) {
      const credentials = await ctx.deps.loadCredentials()
      if (credentials) {
        const fetched = await fetchHistory(
          {
            mode: params.mode,
            scope: params.scope,
            chatId: params.chatId,
            threadId: params.thread.id,
            refId: params.thread.refId,
            messageId: params.messageId,
            rootId: params.rootId,
            parentId: params.parentId,
            ...(params.platformThreadId ? { platformThreadId: params.platformThreadId } : {}),
            limit: 100,
          },
          credentials,
          params.signal,
        )
        for (const remote of fetched) {
          const prior = byMessageId.get(remote.messageId)
          byMessageId.set(remote.messageId, {
            ...prior,
            ...remote,
            createdAt: normalizeIsoTimestamp(remote.createdAt),
          })
        }
      }
    }

    const sortedMessages = [...byMessageId.values()].sort(
      (a, b) => normalizeIsoTimestamp(a.createdAt).localeCompare(normalizeIsoTimestamp(b.createdAt)) || a.messageId.localeCompare(b.messageId),
    )

    const rendered = renderChatHistoryItems(sortedMessages, dismissedRanges, {
      ...params.options,
      fallbackUrl: params.fallbackUrl,
    })

    if (legacyBatchFallbackItems.length === 0)
      return rendered

    const filteredFallback = params.options?.pattern !== undefined
      ? (() => {
          const regex = compileSafeSearchRegex(params.options.pattern)
          return legacyBatchFallbackItems.filter(item => regex.test(item.body) || regex.test(item.actor))
        })()
      : legacyBatchFallbackItems

    const mergedById = new Map<string, ChannelItem>()
    for (const item of filteredFallback)
      mergedById.set(item.id, item)
    for (const item of rendered)
      mergedById.set(item.id, item)
    return [...mergedById.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
  }

  function pageHistoryItems(items: ChannelItem[], offset: number, limit: number, latest?: boolean) {
    if (!latest)
      return courier.page(items, offset, limit)
    const end = Math.max(0, items.length - offset)
    const start = Math.max(0, end - limit)
    const slice = items.slice(start, end)
    return {
      items: slice,
      next_offset: start > 0 ? offset + slice.length : null,
    }
  }

  async function readThread(
    threadId: string,
    offset = 0,
    limit = 50,
    signal?: AbortSignal,
    options?: ChatReadOptions,
  ): Promise<ResourceReaded> {
    const thread = await db.thread.findById(threadId)
    if (!thread || thread.channelId !== ctx.driver.id)
      throw new ChannelError('not_found')
    const fallbackUrl = thread.url ?? `thread/${thread.id}`
    const { scope, chatId } = extractChatScopeAndId(ctx.driver.id, thread.refId)
    const rootId = scope === 'group' ? parseRootId(ctx.driver, thread.refId) : undefined
    const latestTrigger = await db.trigger.findLatestByThread(thread.id)
    const latestMeta = latestTrigger ? await courier.state<ChatTriggerMeta>(ctx.driver.id, 'trigger_meta', latestTrigger.id) : undefined
    const items = await collectAndRenderChatHistory({
      mode: 'thread',
      scope,
      chatId,
      thread,
      fallbackUrl,
      rootId: latestMeta?.rootId ?? rootId,
      ...(latestMeta?.platformThreadId ? { platformThreadId: latestMeta.platformThreadId } : {}),
      signal,
      options,
    })
    return { ...pageHistoryItems(items, offset, limit, options?.latest), next_resource: null }
  }

  async function readTrigger(
    triggerId: string,
    mode: ChatReadMode = 'thread',
    offset = 0,
    limit = 50,
    signal?: AbortSignal,
    options?: ChatReadOptions,
  ): Promise<ResourceReaded> {
    const trigger = await db.trigger.findById(triggerId)
    if (!trigger || trigger.channelId !== ctx.driver.id)
      throw new ChannelError('not_found')
    const thread = await db.thread.findById(trigger.threadId)
    if (!thread)
      throw new ChannelError('not_found')

    const fallbackUrl = thread.url ?? `thread/${thread.id}`
    const meta = await courier.state<ChatTriggerMeta>(ctx.driver.id, 'trigger_meta', trigger.id)
    const { scope, chatId } = meta ? { scope: meta.scope, chatId: meta.chatId } : extractChatScopeAndId(ctx.driver.id, thread.refId)
    const messageId = meta?.messageId ?? (trigger.ref && trigger.ref !== 'passive_batch' ? trigger.ref : undefined)
    const rootId = meta?.rootId ?? (scope === 'group' ? parseRootId(ctx.driver, thread.refId) : undefined)
    const parentId = meta?.parentId ?? meta?.replyToMessageId
    const platformThreadId = meta?.platformThreadId
    const fetchHistory = ctx.driver.facets.history?.fetch

    if (mode === 'message') {
      if (options?.pattern !== undefined)
        compileSafeSearchRegex(options.pattern)
      if (trigger.ref === 'passive_batch' || !fetchHistory)
        return { ...courier.page([triggerToChannelItem(trigger, fallbackUrl)], offset, limit), next_resource: null }

      const credentials = await ctx.deps.loadCredentials()
      if (!credentials || !messageId)
        return { ...courier.page([triggerToChannelItem(trigger, fallbackUrl)], offset, limit), next_resource: null }

      const fetched = await fetchHistory(
        { mode: 'message', scope, chatId, threadId: thread.id, refId: thread.refId, messageId, rootId, parentId, limit: 1 },
        credentials,
        signal,
      )
      const items = fetched.length > 0
        ? await mapFetchedHistoryItems(fetched, chatId, fallbackUrl)
        : [triggerToChannelItem(trigger, fallbackUrl)]
      return { ...courier.page(items, offset, limit), next_resource: null }
    }

    if (mode === 'parent') {
      if (options?.pattern !== undefined)
        compileSafeSearchRegex(options.pattern)
      if (!parentId)
        return { items: [], next_offset: null, next_resource: null }
      if (fetchHistory) {
        const credentials = await ctx.deps.loadCredentials()
        if (credentials) {
          const fetched = await fetchHistory(
            { mode: 'parent', scope, chatId, threadId: thread.id, refId: thread.refId, messageId: parentId, rootId, parentId, limit: 1 },
            credentials,
            signal,
          )
          if (fetched.length > 0)
            return { ...courier.page(await mapFetchedHistoryItems(fetched, chatId, fallbackUrl), offset, limit), next_resource: null }
        }
      }
      const localTriggers = await db.trigger.listByRef(ctx.driver.id, parentId)
      if (localTriggers.length > 0) {
        const items = localTriggers.map(item => triggerToChannelItem(item, fallbackUrl))
        return { ...courier.page(items, offset, limit), next_resource: null }
      }
      const archived = await readChatArchive(ctx.driver.id, chatId)
      const foundParent = archived.find(item => item.messageId === parentId)
      const items = foundParent ? [historyItemToChannelItem(foundParent, fallbackUrl)] : []
      return { ...courier.page(items, offset, limit), next_resource: null }
    }

    if (mode === 'root') {
      if (options?.pattern !== undefined)
        compileSafeSearchRegex(options.pattern)
      const targetId = rootId ?? messageId
      if (fetchHistory && targetId) {
        const credentials = await ctx.deps.loadCredentials()
        if (credentials) {
          const fetched = await fetchHistory(
            { mode: 'root', scope, chatId, threadId: thread.id, refId: thread.refId, messageId: targetId, rootId, parentId, limit: 1 },
            credentials,
            signal,
          )
          if (fetched.length > 0)
            return { ...courier.page(await mapFetchedHistoryItems(fetched, chatId, fallbackUrl), offset, limit), next_resource: null }
        }
      }
      if (targetId) {
        const archived = await readChatArchive(ctx.driver.id, chatId)
        const foundRoot = archived.find(item => item.messageId === targetId)
        if (foundRoot)
          return { ...courier.page([historyItemToChannelItem(foundRoot, fallbackUrl)], offset, limit), next_resource: null }
      }
      const localTriggers = await db.trigger.listByThread(thread.id, 100)
      const earliest = localTriggers.at(-1) ?? trigger
      return { ...courier.page([triggerToChannelItem(earliest, fallbackUrl)], offset, limit), next_resource: null }
    }

    const items = await collectAndRenderChatHistory({
      mode,
      scope,
      chatId,
      thread,
      fallbackUrl,
      messageId,
      rootId,
      parentId,
      ...(platformThreadId ? { platformThreadId } : {}),
      signal,
      options,
    })
    return { ...pageHistoryItems(items, offset, limit, options?.latest), next_resource: null }
  }

  return {
    parseResource,

    async normalize(resource: string): Promise<string> {
      const parsed = parseResource(resource)
      return parsed.kind === 'thread'
        ? `thread/${parsed.threadId}`
        : `trigger/${parsed.triggerId}`
    },

    async readable(resource: string): Promise<boolean> {
      try {
        parseResource(resource)
        return true
      }
      catch {
        return false
      }
    },

    readThread,
    readTrigger,

    async read(
      resource: string,
      offset = 0,
      limit = 50,
      signal?: AbortSignal,
      options?: ChatReadOptions,
    ): Promise<ResourceReaded> {
      const parsed = parseResource(resource)
      if (parsed.kind === 'thread')
        return readThread(parsed.threadId, offset, limit, signal, options)
      return readTrigger(parsed.triggerId, options?.mode ?? 'thread', offset, limit, signal, options)
    },
  }
}
