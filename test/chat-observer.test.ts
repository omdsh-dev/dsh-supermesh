import type { BufferedChatMessage, PassiveGroupBufferState } from '@/channel/chat/buffer'
import type {
  ChatCredentials,
  ChatDriver,
  ChatHistoryItem,
  ChatHistoryQuery,
  ChatObserverDecision,
  ChatObserverInput,
  ChatOutboundRequest,
  ChatOutboundResult,
} from '@/channel/chat/types'
import type { UpdateChatObserverCriteriaInput } from '@/service/chat.types'
import type { ChatCapability, ChatChannelId } from '@/types/chat'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ChannelError } from '@/channel/_shared/error'
import { createChatChannel } from '@/channel/chat/adapter'
import { decideTicketApproval, normalizeAndValidateTicketApproval, registerTicketApproval } from '@/channel/chat/approval'
import {
  advanceObserverWatermark,
  compileSafeSearchRegex,
  listRecentObserverRuns,
  MAX_CHAT_ARCHIVE_MESSAGES,
  MAX_SEARCH_REGEX_LENGTH,
  MAX_WATERMARK_TAIL,
  readChatArchive,
  readDismissedRanges,
  readObserverRuns,
  readObserverWatermark,
  recordChatArchiveBatch,
  recordChatArchiveMessage,
  recordDismissedChitchat,
  renderChatHistoryItems,
} from '@/channel/chat/archive'
import {
  appendBufferedMessage,
  clearPassiveBuffer,
  evaluateBufferReadiness,
  listBufferedChats,
  readPassiveBuffer,
  removeSnapshotMessages,
} from '@/channel/chat/buffer'
import {
  mergeObserverCriteria,
  normalizeChatConfig,
  resolveGroupPolicy,
} from '@/channel/chat/config'
import {
  buildObserverPrompt,
  formatObserverProposalCard,
  HourlyBudgetTracker,
  parseObserverVerdict,
} from '@/channel/chat/observer'
import { db } from '@/database'
import { chat } from '@/service/chat'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const suffix = randomUUID().slice(0, 8)
const baseIso = '2026-12-04T14:00:00.000Z'

let tempDir = ''

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T | PromiseLike<T>) => void
  reject: (reason?: unknown) => void
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeBufferedMessage(
  messageId: string,
  text: string,
  createdAt: string,
  senderId = 'u_1',
  senderName = 'Alice',
  extra?: Partial<BufferedChatMessage>,
): BufferedChatMessage {
  return {
    messageId,
    senderId,
    senderName,
    text,
    createdAt,
    ...extra,
  }
}

interface PlainDriverHarness {
  driver: ChatDriver
  sent: ChatOutboundRequest[]
  historyItems: ChatHistoryItem[]
}

function createPlainDriver(
  id: ChatChannelId,
  capabilities: readonly ChatCapability[] = ['text', 'group', 'mention', 'quote', 'thread', 'history', 'interactive_card', 'image_attachment'],
): PlainDriverHarness {
  const sent: ChatOutboundRequest[] = []
  const historyItems: ChatHistoryItem[] = []
  let seq = 0
  const capSet = new Set(capabilities)
  const isFeishu = id === 'feishu' || id.startsWith('feishu:')

  const driver: ChatDriver = {
    id,
    name: isFeishu ? '飞书' : 'QQ',
    category: 'chat',
    credentialKeys: {
      appId: isFeishu ? 'SUPERMESH_FEISHU_APP_ID' : 'SUPERMESH_QQ_APP_ID',
      appSecret: isFeishu ? 'SUPERMESH_FEISHU_APP_SECRET' : 'SUPERMESH_QQ_APP_SECRET',
    },
    facets: {
      ...(!capSet.has('private_only') ? { group: { supported: true, passiveSupported: true } } : {}),
      threading: isFeishu
        ? {
            perMessageRoot: capSet.has('thread'),
            parseRef(refId: string) {
              if (refId.startsWith('dm:'))
                return { scope: 'direct', chatId: refId.slice(3) }
              const sep = refId.indexOf(':')
              return sep >= 0
                ? { scope: 'group', chatId: refId.slice(0, sep), rootId: refId.slice(sep + 1) || undefined }
                : { scope: 'group', chatId: refId }
            },
            formatDirectRef: chatId => `dm:${chatId}`,
            formatGroupRef: (chatId, rootId) => rootId ? `${chatId}:${rootId}` : chatId,
          }
        : {
            perMessageRoot: capSet.has('thread'),
            parseRef(refId: string) {
              if (refId.startsWith('c2c:'))
                return { scope: 'direct', chatId: refId.slice(4) }
              if (refId.startsWith('group:'))
                return { scope: 'group', chatId: refId.slice(6) }
              return { scope: 'group', chatId: refId }
            },
            formatDirectRef: chatId => `c2c:${chatId}`,
            formatGroupRef: chatId => `group:${chatId}`,
          },
      ...(capSet.has('mention') ? { mention: { supportsOutboundMention: isFeishu } } : {}),
      ...(capSet.has('quote') ? { quote: {} } : {}),
      ...(capSet.has('history')
        ? {
            history: {
              async fetch(query: ChatHistoryQuery): Promise<ChatHistoryItem[]> {
                if (query.mode === 'message' && query.messageId)
                  return historyItems.filter(item => item.messageId === query.messageId)
                return [...historyItems]
              },
            },
          }
        : {}),
      ...(capSet.has('interactive_card') ? { interactive: { kind: 'card' as const, updatable: capSet.has('card_update') } } : {}),
    },
    async probe(_credentials: ChatCredentials) {
      return {
        botId: `bot-obs-${id}-${suffix}`,
        botName: `${id}-observer-bot`,
      }
    },
    async connect(_credentials, hooks) {
      hooks.onStatusChange({
        status: 'connected',
        botId: `bot-obs-${id}-${suffix}`,
        botName: `${id}-observer-bot`,
      })
      return {
        async stop() {
          hooks.onStatusChange({ status: 'disconnected' })
        },
      }
    },
    async send(request: ChatOutboundRequest): Promise<ChatOutboundResult> {
      sent.push(request)
      seq += 1
      return {
        remoteId: `remote-obs-${id}-${suffix}-${seq}`,
        url: `${id}/msg/${seq}`,
      }
    },
  }

  return { driver, sent, historyItems }
}

beforeAll(async () => {
  await db
    .insertInto('channel')
    .values([
      { id: 'feishu', name: '飞书', enabled: 1, host: null, createdAt: baseIso },
      { id: 'qq', name: 'QQ', enabled: 1, host: null, createdAt: baseIso },
      { id: 'gitlab', name: 'GitLab', enabled: 1, host: null, createdAt: baseIso },
    ])
    .onConflict(oc => oc.column('id').doNothing())
    .execute()

  await db.sourceState.remove('feishu', 'observer_budget')
  await db.sourceState.remove('qq', 'observer_budget')

  const tempRoot = resolve(repoRoot, '.temp')
  await mkdir(tempRoot, { recursive: true })
  tempDir = await mkdtemp(join(tempRoot, `chat-observer-test-${suffix}-`))
})

afterAll(async () => {
  await db.sourceState.remove('feishu', 'observer_budget')
  await db.sourceState.remove('qq', 'observer_budget')
  for (const channelId of ['feishu', 'qq'] as const) {
    const buffered = await listBufferedChats(channelId)
    for (const item of buffered) {
      if (item.chatId.includes(suffix))
        await clearPassiveBuffer(channelId, item.chatId)
    }
  }
  if (tempDir)
    await rm(tempDir, { recursive: true, force: true })
})

describe('buffer readiness with trailing quiet debounce, force thresholds, and snapshot isolation', () => {
  it('evaluates empty, below_threshold, quiet_debounce, count/interval after silence, and force_count/force_wait overrides', () => {
    const policy = {
      passiveMessageCount: 3,
      passiveIntervalSeconds: 120,
      observer: {
        quietSeconds: 15,
        forceMessageCount: 6,
        forceWaitSeconds: 60,
      },
    }

    expect(evaluateBufferReadiness(undefined, policy, 10_000)).toEqual({
      ready: false,
      forced: false,
      reason: 'empty',
    })

    const emptyState: PassiveGroupBufferState = {
      chatId: 'oc_empty',
      firstAtMs: 1_000,
      lastAtMs: 1_000,
      anchorMessageId: '',
      messages: [],
    }
    expect(evaluateBufferReadiness(emptyState, policy, 999_999)).toEqual({
      ready: false,
      forced: false,
      reason: 'empty',
    })

    const t0 = Date.parse('2026-12-04T14:00:00.000Z')
    let state = appendBufferedMessage(
      undefined,
      makeBufferedMessage('m1', '第一句', new Date(t0).toISOString()),
      { chatTitle: '研发群' },
    )
    state = { ...state, chatId: 'oc_rd' }
    state = appendBufferedMessage(state, makeBufferedMessage('m2', '第二句', new Date(t0 + 2_000).toISOString()))

    expect(evaluateBufferReadiness(state, policy, t0 + 10_000)).toEqual({
      ready: false,
      forced: false,
      reason: 'below_threshold',
    })

    expect(evaluateBufferReadiness(state, policy, t0 + 120_000)).toEqual({
      ready: true,
      forced: true,
      reason: 'force_wait',
    })

    const intervalDebouncePolicy = {
      passiveMessageCount: 10,
      passiveIntervalSeconds: 30,
      observer: {
        quietSeconds: 15,
        forceMessageCount: 20,
        forceWaitSeconds: 90,
      },
    }
    let intervalState = appendBufferedMessage(
      { chatId: 'oc_int', firstAtMs: 0, lastAtMs: 0, anchorMessageId: '', messages: [] },
      makeBufferedMessage('im1', '早些时候的消息', new Date(t0).toISOString()),
    )
    intervalState = appendBufferedMessage(
      intervalState,
      makeBufferedMessage('im2', '刚刚还在补充', new Date(t0 + 28_000).toISOString()),
    )

    expect(evaluateBufferReadiness(intervalState, intervalDebouncePolicy, t0 + 35_000)).toEqual({
      ready: false,
      forced: false,
      reason: 'quiet_debounce',
    })
    expect(evaluateBufferReadiness(intervalState, intervalDebouncePolicy, t0 + 43_000)).toEqual({
      ready: true,
      forced: false,
      reason: 'interval',
    })

    state = appendBufferedMessage(state, makeBufferedMessage('m3', '第三句刚发完', new Date(t0 + 5_000).toISOString()))
    expect(evaluateBufferReadiness(state, policy, t0 + 5_000)).toEqual({
      ready: false,
      forced: false,
      reason: 'quiet_debounce',
    })
    expect(evaluateBufferReadiness(state, policy, t0 + 19_999)).toEqual({
      ready: false,
      forced: false,
      reason: 'quiet_debounce',
    })
    expect(evaluateBufferReadiness(state, policy, t0 + 20_000)).toEqual({
      ready: true,
      forced: false,
      reason: 'count',
    })

    const waitBurstState = appendBufferedMessage(
      state,
      makeBufferedMessage('m4', '持续刷屏不间断直到超过 forceWaitSeconds', new Date(t0 + 60_000).toISOString()),
    )
    expect(evaluateBufferReadiness(waitBurstState, policy, t0 + 60_000)).toEqual({
      ready: true,
      forced: true,
      reason: 'force_wait',
    })

    let countBurstState = state
    countBurstState = appendBufferedMessage(countBurstState, makeBufferedMessage('m4b', '第4句', new Date(t0 + 6_000).toISOString()))
    countBurstState = appendBufferedMessage(countBurstState, makeBufferedMessage('m5b', '第5句', new Date(t0 + 7_000).toISOString()))
    countBurstState = appendBufferedMessage(countBurstState, makeBufferedMessage('m6b', '第6句触发强制条数', new Date(t0 + 8_000).toISOString()))
    expect(evaluateBufferReadiness(countBurstState, policy, t0 + 8_000)).toEqual({
      ready: true,
      forced: true,
      reason: 'force_count',
    })
  })

  it('removes only consumed snapshot message IDs while preserving concurrent arrivals and recomputing metadata', () => {
    const t0 = Date.parse('2026-12-04T14:10:00.000Z')
    let state: PassiveGroupBufferState = {
      chatId: 'oc_snap',
      chatTitle: '并发测试群',
      firstAtMs: 0,
      lastAtMs: 0,
      anchorMessageId: '',
      messages: [],
    }
    state = appendBufferedMessage(state, makeBufferedMessage('s1', '批次1-A', new Date(t0).toISOString(), 'u1', 'A', { rootId: 'r_old' }))
    state = appendBufferedMessage(state, makeBufferedMessage('s2', '批次1-B', new Date(t0 + 3_000).toISOString(), 'u2', 'B'))
    state = appendBufferedMessage(state, makeBufferedMessage('s3', '并发到达-C', new Date(t0 + 7_000).toISOString(), 'u3', 'C', { rootId: 'r_new' }))
    state = appendBufferedMessage(state, makeBufferedMessage('s4', '并发到达-D', new Date(t0 + 11_000).toISOString(), 'u4', 'D'))

    const partial = removeSnapshotMessages(state, ['s1', 's2'])
    expect(partial).toEqual({
      chatId: 'oc_snap',
      chatTitle: '并发测试群',
      firstAtMs: t0 + 7_000,
      lastAtMs: t0 + 11_000,
      anchorMessageId: 's4',
      anchorRootId: 'r_new',
      messages: [state.messages[2]!, state.messages[3]!],
    })

    const emptied = removeSnapshotMessages(partial, new Set(['s3', 's4']))
    expect(emptied).toEqual({
      chatId: 'oc_snap',
      chatTitle: '并发测试群',
      firstAtMs: 0,
      lastAtMs: 0,
      anchorMessageId: '',
      messages: [],
    })
  })
})

describe('chitchat archive, watermark, dismissed range folding, and safe regex search', () => {
  it('bounds archive length, caps observerWatermark tail at 2 messages, and auto-merges adjacent dismissed ranges', async () => {
    const chatId = `oc_arch_${suffix}`
    expect(MAX_CHAT_ARCHIVE_MESSAGES).toBe(400)
    expect(MAX_WATERMARK_TAIL).toBe(2)
    expect(MAX_SEARCH_REGEX_LENGTH).toBe(200)

    const batch = Array.from({ length: 6 }, (_, idx) => ({
      messageId: `am_${idx + 1}_${suffix}`,
      senderId: `u_${idx + 1}`,
      senderName: `User${idx + 1}`,
      text: `归档消息 #${idx + 1}`,
      createdAt: new Date(Date.parse(baseIso) + idx * 1_000).toISOString(),
    }))
    const stored = await recordChatArchiveBatch('feishu', chatId, batch, 4)
    expect(stored.map(item => item.messageId)).toEqual([
      `am_3_${suffix}`,
      `am_4_${suffix}`,
      `am_5_${suffix}`,
      `am_6_${suffix}`,
    ])

    await recordChatArchiveMessage(
      'feishu',
      chatId,
      {
        messageId: `am_7_${suffix}`,
        senderId: 'u_7',
        senderName: 'User7',
        text: '活跃有效讨论：接口 500 报错',
        createdAt: new Date(Date.parse(baseIso) + 6_000).toISOString(),
      },
      10,
    )
    await recordChatArchiveMessage(
      'feishu',
      chatId,
      {
        messageId: `am_8_${suffix}`,
        senderId: 'u_8',
        senderName: 'User8',
        text: '晚饭吃火锅吗 COUPON-99',
        createdAt: new Date(Date.parse(baseIso) + 7_000).toISOString(),
      },
      10,
    )

    const fullArchive = await readChatArchive('feishu', chatId)
    expect(fullArchive).toHaveLength(6)

    const wm1 = await advanceObserverWatermark('feishu', chatId, [
      makeBufferedMessage(`am_3_${suffix}`, '归档消息 #3', batch[2]!.createdAt),
      makeBufferedMessage(`am_4_${suffix}`, '归档消息 #4', batch[3]!.createdAt),
      makeBufferedMessage(`am_5_${suffix}`, '归档消息 #5', batch[4]!.createdAt),
    ])
    expect(wm1).toMatchObject({
      lastMessageId: `am_5_${suffix}`,
      lastAt: batch[4]!.createdAt,
    })
    expect(wm1?.tail).toHaveLength(2)
    expect(wm1?.tail.map(item => item.messageId)).toEqual([`am_4_${suffix}`, `am_5_${suffix}`])

    const wm2 = await advanceObserverWatermark('feishu', chatId, [
      makeBufferedMessage(`am_6_${suffix}`, '归档消息 #6', batch[5]!.createdAt),
    ])
    expect(wm2?.lastMessageId).toBe(`am_6_${suffix}`)
    expect(wm2?.tail.map(item => item.messageId)).toEqual([`am_5_${suffix}`, `am_6_${suffix}`])
    expect(await readObserverWatermark('feishu', chatId)).toEqual(wm2)

    await recordDismissedChitchat(
      'feishu',
      chatId,
      [batch[2]!, batch[3]!],
      '午休闲聊',
    )
    const afterAdjacentMerge = await recordDismissedChitchat(
      'feishu',
      chatId,
      [batch[4]!, batch[5]!],
      '拼单奶茶',
    )
    expect(afterAdjacentMerge).toEqual([
      {
        fromMessageId: `am_3_${suffix}`,
        toMessageId: `am_6_${suffix}`,
        fromAt: batch[2]!.createdAt,
        toAt: batch[5]!.createdAt,
        count: 4,
        reason: '午休闲聊；拼单奶茶',
      },
    ])

    const afterNonAdjacent = await recordDismissedChitchat(
      'feishu',
      chatId,
      [{ messageId: `am_8_${suffix}`, createdAt: new Date(Date.parse(baseIso) + 7_000).toISOString() }],
      '晚餐闲聊',
    )
    expect(afterNonAdjacent).toHaveLength(2)
    expect(await readDismissedRanges('feishu', chatId)).toEqual(afterNonAdjacent)

    const folded = renderChatHistoryItems(fullArchive, afterNonAdjacent, {
      includeDismissed: false,
      fallbackUrl: 'thread/feishu:t1',
    })
    expect(folded).toHaveLength(3)
    expect(folded[0]).toMatchObject({
      id: `dismissed:am_3_${suffix}:am_6_${suffix}`,
      actor: 'observer',
      body: `[已跳过 4 条闲聊消息（${batch[2]!.createdAt} ~ ${batch[5]!.createdAt}）：午休闲聊；拼单奶茶]`,
    })
    expect(folded[1]).toMatchObject({
      id: `am_7_${suffix}`,
      actor: 'User7',
      body: '活跃有效讨论：接口 500 报错',
    })
    expect(folded[2]).toMatchObject({
      id: `dismissed:am_8_${suffix}:am_8_${suffix}`,
      actor: 'observer',
    })
    expect(folded[2]?.body).toContain('[已跳过 1 条闲聊消息（')
    expect(folded[2]?.body).toContain('晚餐闲聊]')

    const expanded = renderChatHistoryItems(fullArchive, afterNonAdjacent, {
      includeDismissed: true,
      fallbackUrl: 'thread/feishu:t1',
    })
    expect(expanded.map(item => item.id)).toEqual(fullArchive.map(item => item.messageId))
    expect(expanded[0]?.body).toBe('归档消息 #3')
    expect(expanded[5]?.body).toBe('晚饭吃火锅吗 COUPON-99')

    const activeMatch = renderChatHistoryItems(fullArchive, afterNonAdjacent, {
      pattern: '500\\s*报错',
    })
    expect(activeMatch.map(item => item.id)).toEqual([`am_7_${suffix}`])

    const hiddenChitchatSearch = renderChatHistoryItems(fullArchive, afterNonAdjacent, {
      pattern: 'coupon-99',
      includeDismissed: false,
    })
    expect(hiddenChitchatSearch).toEqual([])

    const expandedChitchatSearch = renderChatHistoryItems(fullArchive, afterNonAdjacent, {
      pattern: 'coupon-99',
      includeDismissed: true,
    })
    expect(expandedChitchatSearch.map(item => item.id)).toEqual([`am_8_${suffix}`])
  })

  it('rejects empty, overlong, or syntactically invalid search regexes with ChannelError(invalid_regex)', () => {
    for (const invalid of ['', '   ', 'a'.repeat(MAX_SEARCH_REGEX_LENGTH + 1), '[unclosed-group', '(?invalid)']) {
      let caught: unknown
      try {
        compileSafeSearchRegex(invalid)
      }
      catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(ChannelError)
      expect((caught as ChannelError).code).toBe('invalid_regex')
    }

    expect(() => renderChatHistoryItems([], [], { pattern: '[bad' })).toThrow(ChannelError)
  })
})

describe('observer prompt, verdict parser, proposal card, and sliding hourly budget tracker', () => {
  it('enforces sliding 1-hour budget limits, unlimited=0 mode, and SQLite SourceState persistence', async () => {
    const stateKey = `observer_budget_test_${suffix}`
    const tracker = new HourlyBudgetTracker({ channelId: 'feishu', stateKey })
    const t0 = Date.parse('2026-12-04T15:00:00.000Z')

    await tracker.hydrate(t0)
    expect(tracker.available(2, t0)).toBe(true)
    expect(tracker.remaining(2, t0)).toBe(2)

    tracker.spend(t0)
    tracker.spend(t0 + 10 * 60_000)
    await tracker.flushPersistence()

    expect(tracker.available(2, t0 + 20 * 60_000)).toBe(false)
    expect(tracker.remaining(2, t0 + 20 * 60_000)).toBe(0)

    expect(tracker.available(0, t0 + 20 * 60_000)).toBe(true)
    expect(tracker.remaining(0, t0 + 20 * 60_000)).toBe(Number.POSITIVE_INFINITY)

    const rehydrated = new HourlyBudgetTracker({ channelId: 'feishu', stateKey })
    await rehydrated.hydrate(t0 + 30 * 60_000)
    expect(rehydrated.available(2, t0 + 30 * 60_000)).toBe(false)
    expect(rehydrated.remaining(2, t0 + 30 * 60_000)).toBe(0)

    expect(rehydrated.available(2, t0 + 60 * 60_000)).toBe(true)
    expect(rehydrated.remaining(2, t0 + 60 * 60_000)).toBe(1)

    expect(rehydrated.available(2, t0 + 70 * 60_000)).toBe(true)
    expect(rehydrated.remaining(2, t0 + 70 * 60_000)).toBe(2)
  })

  it('builds observer prompt with merged criteria and tail context, parses raw/fenced/malformed verdicts, and formats proposal cards', () => {
    const criteria = mergeObserverCriteria(
      {
        instructions: '忽略日常寒暄与表情包',
        focusTopics: ['502', '数据库死锁'],
        ignoreTopics: ['下午茶', '拼单'],
      },
      {
        instructions: '重点盯核心结算链路',
        focusTopics: ['拼单', '结算超时'],
        ignoreTopics: ['502'],
      },
    )
    expect(criteria).toEqual({
      instructions: '忽略日常寒暄与表情包\n重点盯核心结算链路',
      focusTopics: ['数据库死锁', '拼单', '结算超时'],
      ignoreTopics: ['下午茶', '502'],
    })

    const prompt = buildObserverPrompt({
      channelId: 'feishu',
      chatId: 'oc_pay',
      chatTitle: '支付核心群',
      defaultProjectId: 'proj-pay',
      criteria,
      tailContext: [
        makeBufferedMessage('t1', '更早的一句', '2026-12-04T14:00:01.000Z', 'u1', 'A'),
        makeBufferedMessage('t2', '上文倒数第二句', '2026-12-04T14:00:02.000Z', 'u2', 'B'),
        makeBufferedMessage('t3', '上文最后一句', '2026-12-04T14:00:03.000Z', 'u3', 'C'),
      ],
      messages: [
        makeBufferedMessage('n1', '结算接口超时了', '2026-12-04T14:01:00.000Z', 'u4', 'D', { imagePaths: ['/tmp/a.png'] }),
      ],
    })

    expect(prompt.system).toContain('忽略日常寒暄与表情包\n重点盯核心结算链路')
    expect(prompt.system).toContain('数据库死锁、拼单、结算超时')
    expect(prompt.system).toContain('下午茶、502')
    expect(prompt.user).toContain('渠道: feishu | 群聊: 支付核心群 (oc_pay) | 默认项目: proj-pay')
    expect(prompt.user).not.toContain('更早的一句')
    expect(prompt.user).toContain('上文倒数第二句')
    expect(prompt.user).toContain('上文最后一句')
    expect(prompt.user).toContain('结算接口超时了 [图片x1]')

    expect(
      parseObserverVerdict('{"verdict":"notify","urgency":"urgent","title":"结算接口超时","summary":"核心结算不可用","keyQuotes":["结算接口超时了"],"reason":"生产阻塞"}'),
    ).toEqual({
      verdict: 'notify',
      urgency: 'urgent',
      title: '结算接口超时',
      summary: '核心结算不可用',
      keyQuotes: ['结算接口超时了'],
      reason: '生产阻塞',
    })

    expect(
      parseObserverVerdict('判定结果如下：\n```json\n{"verdict":"ignore","reason":"闲聊表情"}\n```'),
    ).toEqual({
      verdict: 'ignore',
      reason: '闲聊表情',
    })

    for (const malformed of ['', 'not-json-at-all', '```json\n{"verdict":"unknown"}\n```', '["array"]', '{"verdict":"notify",']) {
      expect(parseObserverVerdict(malformed)).toEqual({
        verdict: 'ignore',
        reason: 'unparseable_observer_output',
      })
    }

    const bufferState: PassiveGroupBufferState = {
      chatId: 'oc_pay',
      chatTitle: '支付核心群',
      firstAtMs: Date.parse('2026-12-04T14:01:00.000Z'),
      lastAtMs: Date.parse('2026-12-04T14:01:08.000Z'),
      anchorMessageId: 'n2',
      messages: [
        makeBufferedMessage('n1', '结算接口超时了', '2026-12-04T14:01:00.000Z', 'u4', 'Alice'),
        makeBufferedMessage('n2', '商户侧全部卡在待支付', '2026-12-04T14:01:08.000Z', 'u5', 'Bob'),
      ],
    }

    const urgentCard = formatObserverProposalCard(bufferState, {
      verdict: 'notify',
      urgency: 'urgent',
      title: '核心结算超时',
      summary: '商户侧结算请求大面积超时',
      keyQuotes: ['结算接口超时了', '商户侧全部卡在待支付'],
      reason: '线上紧急故障',
    })
    expect(urgentCard).toContain('[旁听提案 · 紧急 · 支付核心群]：核心结算超时')
    expect(urgentCard).not.toContain('oc_pay')
    expect(urgentCard).not.toContain('锚点：')
    expect(urgentCard).toContain('摘要：商户侧结算请求大面积超时')
    expect(urgentCard).toContain('关键原话：「结算接口超时了」；「商户侧全部卡在待支付」')
    expect(urgentCard).toContain('范围：共 2 条消息（2026-12-04T14:01:00.000Z ~ 2026-12-04T14:01:08.000Z，最新发言：Bob）')

    const normalCardFallbackQuotes = formatObserverProposalCard(bufferState, {
      verdict: 'notify',
      urgency: 'normal',
      reason: '一般体验反馈',
    })
    expect(normalCardFallbackQuotes).toContain('[旁听提案 · 常规 · 支付核心群]')
    expect(normalCardFallbackQuotes).toContain('摘要：一般体验反馈')
    expect(normalCardFallbackQuotes).toContain('关键原话：「Alice: 结算接口超时了」；「Bob: 商户侧全部卡在待支付」')
  })
})

describe('createChatChannel end-to-end observer concurrency, chitchat folding, cooldowns, and routing', () => {
  it('enforces per-chat single-flight under high load and chains arrived messages into the next evaluation without dropping data', async () => {
    const harness = createPlainDriver('feishu')
    const chatId = `oc_sf_${suffix}`
    const config = normalizeChatConfig({
      groupListenMode: 'allowlist',
      passiveGroupEnabled: true,
      passiveIntervalSeconds: 300,
      passiveMessageCount: 2,
      observer: {
        enabled: true,
        quietSeconds: 0,
        forceMessageCount: 30,
        forceWaitSeconds: 60,
        cooldownSeconds: 0,
        hourlyBudget: 30,
      },
      groups: [
        { chatId, name: '高并发单飞群', enabled: true, passiveGroupEnabled: true, passiveMessageCount: 2 },
      ],
    })

    const firstCallStarted = createDeferred<void>()
    const releaseFirstCall = createDeferred<ChatObserverDecision>()
    const observedInputs: ChatObserverInput[] = []
    let activeCount = 0
    let maxConcurrent = 0

    const channel = createChatChannel(harness.driver, {
      loadCredentials: async () => ({ appId: 'cli_sf', appSecret: 'sec_sf' }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      wakeInbox: async () => {},
      evaluateObserver: async (input) => {
        activeCount += 1
        maxConcurrent = Math.max(maxConcurrent, activeCount)
        observedInputs.push({
          ...input,
          messages: [...input.messages],
          ...(input.tailContext ? { tailContext: [...input.tailContext] } : {}),
        })
        try {
          if (observedInputs.length === 1) {
            firstCallStarted.resolve()
            return await releaseFirstCall.promise
          }
          return {
            verdict: 'notify',
            urgency: 'normal',
            title: 'Redis 连接池耗尽',
            summary: '第二批消息报告线上 Redis ETIMEDOUT',
            keyQuotes: ['线上 Redis 报 ETIMEDOUT'],
            reason: '真实连接故障',
          }
        }
        finally {
          activeCount -= 1
        }
      },
    })

    const t0 = Date.parse('2026-12-04T15:10:00.000Z')
    const res1 = await channel.handleInbound({
      messageId: `sf_1_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '高并发单飞群',
      senderId: 'u_1',
      senderName: 'User1',
      mentionedBot: false,
      text: '早安大家',
      createdAt: new Date(t0).toISOString(),
    })
    expect(res1.action).toBe('buffered')
    expect(observedInputs).toHaveLength(0)

    const batch1Promise = channel.handleInbound({
      messageId: `sf_2_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '高并发单飞群',
      senderId: 'u_2',
      senderName: 'User2',
      mentionedBot: false,
      text: '今天天气不错',
      createdAt: new Date(t0 + 1_000).toISOString(),
    })

    await firstCallStarted.promise
    expect(observedInputs).toHaveLength(1)

    const concurrent3 = await channel.handleInbound({
      messageId: `sf_3_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '高并发单飞群',
      senderId: 'u_3',
      senderName: 'User3',
      mentionedBot: false,
      text: '等等，线上 Redis 报 ETIMEDOUT',
      createdAt: new Date(t0 + 2_000).toISOString(),
    })
    const concurrent4 = await channel.handleInbound({
      messageId: `sf_4_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '高并发单飞群',
      senderId: 'u_4',
      senderName: 'User4',
      mentionedBot: false,
      text: '订单创建接口开始超时了',
      createdAt: new Date(t0 + 3_000).toISOString(),
    })

    expect(concurrent3.action).toBe('buffered')
    expect(concurrent4.action).toBe('buffered')
    expect(observedInputs).toHaveLength(1)
    expect(maxConcurrent).toBe(1)

    const midFlightBuf = await readPassiveBuffer('feishu', chatId)
    expect(midFlightBuf?.messages.map(m => m.messageId)).toEqual([
      `sf_1_${suffix}`,
      `sf_2_${suffix}`,
      `sf_3_${suffix}`,
      `sf_4_${suffix}`,
    ])

    releaseFirstCall.resolve({ verdict: 'ignore', reason: '早安闲聊' })
    const finalOutcome = await batch1Promise

    expect(maxConcurrent).toBe(1)
    expect(observedInputs).toHaveLength(2)
    expect(observedInputs[0]!.messages.map(m => m.messageId)).toEqual([`sf_1_${suffix}`, `sf_2_${suffix}`])
    expect(observedInputs[0]!.tailContext).toBeUndefined()
    expect(observedInputs[1]!.messages.map(m => m.messageId)).toEqual([`sf_3_${suffix}`, `sf_4_${suffix}`])
    expect(observedInputs[1]!.tailContext?.map(m => m.messageId)).toEqual([`sf_1_${suffix}`, `sf_2_${suffix}`])

    expect(finalOutcome).toEqual({
      action: 'triggered',
      threadId: `feishu:${chatId}`,
      triggerId: `feishu:${chatId}:batch:sf_4_${suffix}`,
    })
    expect(await readPassiveBuffer('feishu', chatId)).toBeUndefined()
  })

  it('silently ignores pure chitchat without cooldown or orchestrator inbox rows, advances watermark, folds chitchat on read, and supports regex search', async () => {
    const harness = createPlainDriver('qq', ['text', 'mention', 'quote'])
    const chatId = `grp_chit_${suffix}`
    const threadId = `qq:group:${chatId}`
    const config = normalizeChatConfig({
      groupListenMode: 'allowlist',
      passiveGroupEnabled: true,
      passiveIntervalSeconds: 300,
      passiveMessageCount: 2,
      observer: {
        enabled: true,
        quietSeconds: 15,
        forceMessageCount: 4,
        forceWaitSeconds: 60,
        cooldownSeconds: 300,
        hourlyBudget: 30,
      },
      groups: [
        { chatId, name: '产品水群', enabled: true, passiveGroupEnabled: true, passiveMessageCount: 2 },
      ],
    })

    const receivedInputs: ChatObserverInput[] = []
    let nextDecision: ChatObserverDecision = { verdict: 'ignore', reason: '下午茶拼单闲聊' }
    let wakeCalls = 0

    const channel = createChatChannel(harness.driver, {
      loadCredentials: async () => ({ appId: 'qq_chit', appSecret: 'sec_chit' }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      wakeInbox: async () => { wakeCalls += 1 },
      evaluateObserver: async (input) => {
        receivedInputs.push({
          ...input,
          messages: [...input.messages],
          ...(input.tailContext ? { tailContext: [...input.tailContext] } : {}),
        })
        return nextDecision
      },
    })

    const t0 = Date.parse('2026-12-04T15:20:00.000Z')
    for (let i = 1; i <= 3; i++) {
      const res = await channel.handleInbound({
        messageId: `ch_${i}_${suffix}`,
        scope: 'group',
        chatId,
        chatTitle: '产品水群',
        senderId: `u_${i}`,
        senderName: `Member${i}`,
        mentionedBot: false,
        text: i === 2 ? '我点一杯杨枝甘露 暗号 TEA-404' : `下午茶闲聊第 ${i} 句`,
        createdAt: new Date(t0 + i * 1_000).toISOString(),
      })
      expect(res.action).toBe('buffered')
    }

    expect(receivedInputs).toHaveLength(0)
    expect(await channel.tickPassiveFlush(t0 + 10_000)).toEqual([])
    expect(receivedInputs).toHaveLength(0)

    const flushedChitchat1 = await channel.tickPassiveFlush(t0 + 20_000)
    expect(flushedChitchat1).toEqual([])
    expect(receivedInputs).toHaveLength(1)
    expect(receivedInputs[0]!.messages).toHaveLength(3)
    expect(wakeCalls).toBe(0)

    const pendingOrchestratorAfterIgnore = (await db.inbox.listPending('orchestrator')).filter(row => row.threadId === threadId)
    expect(pendingOrchestratorAfterIgnore).toEqual([])
    expect(await db.sourceState.find('qq', `observer_last_speak:${chatId}`)).toBeUndefined()

    const wmAfterBatch1 = await readObserverWatermark('qq', chatId)
    expect(wmAfterBatch1?.lastMessageId).toBe(`ch_3_${suffix}`)
    expect(wmAfterBatch1?.tail).toHaveLength(2)
    expect(wmAfterBatch1?.tail.map(m => m.messageId)).toEqual([`ch_2_${suffix}`, `ch_3_${suffix}`])

    nextDecision = { verdict: 'ignore', reason: '讨论少冰还是正常冰' }
    await channel.handleInbound({
      messageId: `ch_4_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '产品水群',
      senderId: 'u_4',
      senderName: 'Member4',
      mentionedBot: false,
      text: '我要少冰三分糖',
      createdAt: new Date(t0 + 25_000).toISOString(),
    })
    await channel.handleInbound({
      messageId: `ch_5_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '产品水群',
      senderId: 'u_5',
      senderName: 'Member5',
      mentionedBot: false,
      text: '我也一样',
      createdAt: new Date(t0 + 26_000).toISOString(),
    })
    expect(await channel.tickPassiveFlush(t0 + 45_000)).toEqual([])
    expect(receivedInputs).toHaveLength(2)
    expect(receivedInputs[1]!.tailContext?.map(m => m.messageId)).toEqual([`ch_2_${suffix}`, `ch_3_${suffix}`])
    expect(receivedInputs[1]!.messages.map(m => m.messageId)).toEqual([`ch_4_${suffix}`, `ch_5_${suffix}`])

    const coalescedDismissed = await readDismissedRanges('qq', chatId)
    expect(coalescedDismissed).toHaveLength(1)
    expect(coalescedDismissed[0]).toMatchObject({
      fromMessageId: `ch_1_${suffix}`,
      toMessageId: `ch_5_${suffix}`,
      count: 5,
      reason: '下午茶拼单闲聊；讨论少冰还是正常冰',
    })

    nextDecision = {
      verdict: 'notify',
      urgency: 'normal',
      title: '网关出现 ECONNRESET',
      summary: '多名成员反馈网关报 ECONNRESET 错误',
      keyQuotes: ['网关突然报 ECONNRESET 了'],
      reason: '线上连接异常',
    }
    for (let i = 1; i <= 4; i++) {
      const res = await channel.handleInbound({
        messageId: `act_${i}_${suffix}`,
        scope: 'group',
        chatId,
        chatTitle: '产品水群',
        senderId: `u_dev_${i}`,
        senderName: `Dev${i}`,
        mentionedBot: false,
        text: i === 1 ? '网关突然报 ECONNRESET 了' : `故障补充日志 #${i}`,
        createdAt: new Date(t0 + 50_000 + i * 500).toISOString(),
      })
      if (i < 4)
        expect(res.action).toBe('buffered')
      else
        expect(res.action).toBe('triggered')
    }

    expect(receivedInputs).toHaveLength(3)
    expect(receivedInputs[2]!.tailContext?.map(m => m.messageId)).toEqual([`ch_4_${suffix}`, `ch_5_${suffix}`])
    expect(receivedInputs[2]!.messages.map(m => m.messageId)).toEqual([
      `act_1_${suffix}`,
      `act_2_${suffix}`,
      `act_3_${suffix}`,
      `act_4_${suffix}`,
    ])
    expect(wakeCalls).toBe(1)

    const triggerId = `${threadId}:batch:act_4_${suffix}`
    const defaultRead = await channel.readTrigger(triggerId, 'around')
    expect(defaultRead.items).toHaveLength(5)
    expect(defaultRead.items[0]).toMatchObject({
      id: `dismissed:ch_1_${suffix}:ch_5_${suffix}`,
      actor: 'observer',
    })
    expect(defaultRead.items[0]?.body).toContain('[已跳过 5 条闲聊消息（')
    expect(defaultRead.items[0]?.body).toContain('下午茶拼单闲聊；讨论少冰还是正常冰]')
    expect(defaultRead.items.slice(1).map(item => item.id)).toEqual([
      `act_1_${suffix}`,
      `act_2_${suffix}`,
      `act_3_${suffix}`,
      `act_4_${suffix}`,
    ])

    const verbatimRead = await channel.readThread(threadId, 0, 50, undefined, { includeDismissed: true })
    expect(verbatimRead.items).toHaveLength(9)
    expect(verbatimRead.items[1]?.body).toBe('我点一杯杨枝甘露 暗号 TEA-404')

    const activeRegexRead = await channel.readThread(threadId, 0, 50, undefined, { pattern: 'econnreset' })
    expect(activeRegexRead.items.map(item => item.id)).toEqual([`act_1_${suffix}`])

    const dismissedHiddenRegex = await channel.readThread(threadId, 0, 50, undefined, { pattern: 'TEA-404' })
    expect(dismissedHiddenRegex.items).toEqual([])

    const dismissedIncludedRegex = await channel.readThread(threadId, 0, 50, undefined, {
      pattern: 'TEA-404',
      includeDismissed: true,
    })
    expect(dismissedIncludedRegex.items.map(item => item.id)).toEqual([`ch_2_${suffix}`])

    await expect(
      channel.readThread(threadId, 0, 50, undefined, { pattern: '[invalid' }),
    ).rejects.toMatchObject({ code: 'invalid_regex' })
    await expect(channel.read(`qq/thread/${threadId}`)).rejects.toMatchObject({ code: 'invalid_resource' })
  })

  it('delivers compact proposal cards, enforces normal cooldown, allows urgent penetration, coalesces unread orchestrator passive items, and suppresses duplicate pending approvals', async () => {
    const harness = createPlainDriver('feishu')
    const chatId = `oc_notify_${suffix}`
    const threadId = `feishu:${chatId}`
    const projectId = `proj-obs-${suffix}`

    await db.project.create({
      id: projectId,
      name: 'Observer Bound Project',
      enabled: 1,
      orchestratorSessionId: null,
      createdAt: baseIso,
      updatedAt: baseIso,
    })
    await db.repository.createRepository({
      id: `repo-obs-${suffix}`,
      projectId,
      name: 'Observer Bound Project',
      slug: `obs-${suffix}`,
      workspaceId: `ws-obs-${suffix}`,
      directory: `/isolated/obs-${suffix}`,
      remoteUrl: `https://github.com/org/obs-${suffix}.git`,
      defaultBranch: null,
      sourceKind: 'clone',
      enabled: 1,
      createdAt: baseIso,
      updatedAt: baseIso,
    })

    const config = normalizeChatConfig({
      groupListenMode: 'allowlist',
      passiveGroupEnabled: true,
      passiveIntervalSeconds: 300,
      passiveMessageCount: 2,
      observer: {
        enabled: true,
        quietSeconds: 0,
        forceMessageCount: 30,
        forceWaitSeconds: 60,
        cooldownSeconds: 300,
        hourlyBudget: 30,
      },
      groups: [
        {
          chatId,
          name: '支付值班群',
          enabled: true,
          passiveGroupEnabled: true,
          passiveMessageCount: 2,
          defaultProjectId: projectId,
        },
      ],
    })

    let nextDecision: ChatObserverDecision = {
      verdict: 'notify',
      urgency: 'normal',
      title: '对账报表导出缓慢',
      summary: '商户导出月度账单耗时超过 20 秒',
      keyQuotes: ['月度对账单导出要 25 秒'],
      reason: '性能退化反馈',
    }

    const channel = createChatChannel(harness.driver, {
      loadCredentials: async () => ({ appId: 'cli_ntf', appSecret: 'sec_ntf' }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      wakeInbox: async () => {},
      evaluateObserver: async () => nextDecision,
    })

    const t0 = Date.parse('2026-12-04T15:30:00.000Z')
    await channel.handleInbound({
      messageId: `nt_1_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '支付值班群',
      senderId: 'u_1',
      senderName: 'Op1',
      mentionedBot: false,
      text: '月度对账单导出要 25 秒',
      createdAt: new Date(t0).toISOString(),
    })
    const firstProposal = await channel.handleInbound({
      messageId: `nt_2_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '支付值班群',
      senderId: 'u_2',
      senderName: 'Op2',
      mentionedBot: false,
      text: '昨天还只要 2 秒',
      createdAt: new Date(t0 + 1_000).toISOString(),
    })

    expect(firstProposal).toEqual({
      action: 'triggered',
      threadId,
      triggerId: `${threadId}:batch:nt_2_${suffix}`,
    })

    const createdThread = await db.thread.findById(threadId)
    expect(createdThread?.projectId).toBe(projectId)

    const firstInboxId = `${firstProposal.triggerId}:inbox:main`
    const firstInbox = await db.inbox.findById(firstInboxId)
    expect(firstInbox).toMatchObject({
      type: 'orchestrator',
      kind: 'trigger',
      status: 'pending',
      projectId,
      threadId,
    })
    expect(firstInbox?.message).toContain('[旁听提案 · 常规 · 支付值班群]')
    expect(firstInbox?.message).not.toContain(chatId)
    expect(firstInbox?.message).toContain('摘要：商户导出月度账单耗时超过 20 秒')
    expect(firstInbox?.message).toContain('关键原话：「月度对账单导出要 25 秒」')

    nextDecision = {
      verdict: 'notify',
      urgency: 'normal',
      title: '筛选条件样式微调',
      summary: '非紧急界面小建议',
      reason: '常规反馈',
    }
    await channel.handleInbound({
      messageId: `nt_3_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '支付值班群',
      senderId: 'u_3',
      senderName: 'Op3',
      mentionedBot: false,
      text: '顺便说一下筛选框有点窄',
      createdAt: new Date(t0 + 30_000).toISOString(),
    })
    const suppressedByCooldown = await channel.handleInbound({
      messageId: `nt_4_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '支付值班群',
      senderId: 'u_4',
      senderName: 'Op4',
      mentionedBot: false,
      text: '加宽一点更好看',
      createdAt: new Date(t0 + 31_000).toISOString(),
    })
    expect(suppressedByCooldown).toEqual({
      action: 'ignored',
      reason: 'speak_cooldown',
      threadId,
    })

    nextDecision = {
      verdict: 'notify',
      urgency: 'urgent',
      title: '支付回调签名大面积失败',
      summary: '网关密钥轮换导致全部支付回调 401',
      keyQuotes: ['所有支付回调都 401 了'],
      reason: '线上紧急故障穿透冷却',
    }
    await channel.handleInbound({
      messageId: `nt_5_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '支付值班群',
      senderId: 'u_5',
      senderName: 'Op5',
      mentionedBot: false,
      text: '不好了，所有支付回调都 401 了',
      createdAt: new Date(t0 + 45_000).toISOString(),
    })
    const urgentPenetrated = await channel.handleInbound({
      messageId: `nt_6_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '支付值班群',
      senderId: 'u_6',
      senderName: 'Op6',
      mentionedBot: false,
      text: '线上订单全部无法入账',
      createdAt: new Date(t0 + 46_000).toISOString(),
    })
    expect(urgentPenetrated).toEqual({
      action: 'triggered',
      threadId,
      triggerId: `${threadId}:batch:nt_6_${suffix}`,
    })

    expect(await db.inbox.findById(firstInboxId)).toMatchObject({ status: 'done' })
    const secondInboxId = `${urgentPenetrated.triggerId}:inbox:main`
    const pendingForThread = (await db.inbox.listPending('orchestrator')).filter(row => row.threadId === threadId)
    expect(pendingForThread.map(row => row.id)).toEqual([secondInboxId])
    expect(pendingForThread[0]?.message).toContain('[旁听提案 · 紧急 · 支付值班群]')
    expect(pendingForThread[0]?.message).not.toContain(chatId)

    const approvalAsk = await db.inbox.enqueue({
      id: `ask-dup-appr-${suffix}`,
      type: 'user',
      origin: 'orchestrator',
      kind: 'ask',
      threadId,
      triggerId: urgentPenetrated.triggerId!,
      message: '确认创建【支付回调签名大面积失败】工单？',
    })
    await registerTicketApproval({
      askId: approvalAsk.id,
      channelId: 'feishu',
      threadId,
      triggerId: urgentPenetrated.triggerId!,
      chatId,
      question: approvalAsk.message,
      payload: {
        title: '支付回调签名大面积失败',
        projectId,
      },
      createdAt: new Date(t0 + 50_000).toISOString(),
    })

    try {
      nextDecision = {
        verdict: 'notify',
        urgency: 'normal',
        title: '另一个普通问题',
        summary: '已有待确认审批时普通提案应被抑制',
        reason: '常规问题',
      }
      await channel.handleInbound({
        messageId: `nt_7_${suffix}`,
        scope: 'group',
        chatId,
        chatTitle: '支付值班群',
        senderId: 'u_7',
        senderName: 'Op7',
        mentionedBot: false,
        text: '日志格式能对齐一下吗',
        createdAt: new Date(t0 + 400_000).toISOString(),
      })
      const suppressedByPendingApproval = await channel.handleInbound({
        messageId: `nt_8_${suffix}`,
        scope: 'group',
        chatId,
        chatTitle: '支付值班群',
        senderId: 'u_8',
        senderName: 'Op8',
        mentionedBot: false,
        text: '看着有点乱',
        createdAt: new Date(t0 + 401_000).toISOString(),
      })
      expect(suppressedByPendingApproval).toEqual({
        action: 'ignored',
        reason: 'pending_approval_exists',
        threadId,
      })

      nextDecision = {
        verdict: 'notify',
        urgency: 'urgent',
        title: '支付回调签名大面积失败',
        summary: '同标题紧急审批已在等待确认',
        reason: '重复紧急提案',
      }
      await channel.handleInbound({
        messageId: `nt_9_${suffix}`,
        scope: 'group',
        chatId,
        chatTitle: '支付值班群',
        senderId: 'u_9',
        senderName: 'Op9',
        mentionedBot: false,
        text: '还在报 401',
        createdAt: new Date(t0 + 410_000).toISOString(),
      })
      const suppressedDuplicateUrgent = await channel.handleInbound({
        messageId: `nt_10_${suffix}`,
        scope: 'group',
        chatId,
        chatTitle: '支付值班群',
        senderId: 'u_10',
        senderName: 'Op10',
        mentionedBot: false,
        text: '请尽快看下',
        createdAt: new Date(t0 + 411_000).toISOString(),
      })
      expect(suppressedDuplicateUrgent).toEqual({
        action: 'ignored',
        reason: 'duplicate_pending_approval',
        threadId,
      })
    }
    finally {
      await decideTicketApproval({
        askId: approvalAsk.id,
        decision: 'reject',
        origin: 'web',
        config,
        wakeAnswers: async () => {},
      })
    }
  })

  it('bypasses observer budget and cooldown on direct @bot or DM, clears passive buffer, advances watermark, and supersedes in-flight observer', async () => {
    await db.sourceState.remove('qq', 'observer_budget')
    const harness = createPlainDriver('qq')
    const chatId = `grp_direct_${suffix}`
    const dmChatId = `u_dm_${suffix}`
    const config = normalizeChatConfig({
      groupListenMode: 'allowlist',
      directEnabled: true,
      passiveGroupEnabled: true,
      passiveIntervalSeconds: 300,
      passiveMessageCount: 2,
      observer: {
        enabled: true,
        quietSeconds: 0,
        forceMessageCount: 30,
        forceWaitSeconds: 60,
        cooldownSeconds: 600,
        hourlyBudget: 1,
      },
      groups: [
        { chatId, name: '直达优先群', enabled: true, passiveGroupEnabled: true, passiveMessageCount: 2 },
      ],
      access: {
        allowUsers: ['u_lead'],
        denyUsers: [],
      },
    })

    let inFlightGate: Deferred<ChatObserverDecision> | null = null
    let inFlightStarted: Deferred<void> | null = null
    let observerCalls = 0

    const channel = createChatChannel(harness.driver, {
      loadCredentials: async () => ({ appId: 'qq_dir', appSecret: 'sec_dir' }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      wakeInbox: async () => {},
      evaluateObserver: async () => {
        observerCalls += 1
        if (inFlightGate) {
          inFlightStarted?.resolve()
          return inFlightGate.promise
        }
        return {
          verdict: 'notify',
          urgency: 'normal',
          title: '消耗唯一预算',
          summary: '第一次评估消耗 hourlyBudget=1 并进入冷却',
          reason: '首次提案',
        }
      },
    })

    const t0 = Date.parse('2026-12-04T18:00:00.000Z')
    inFlightGate = createDeferred<ChatObserverDecision>()
    inFlightStarted = createDeferred<void>()

    await channel.handleInbound({
      messageId: `dr_1_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '直达优先群',
      senderId: 'u_1',
      senderName: 'User1',
      mentionedBot: false,
      text: '被动消息 1',
      createdAt: new Date(t0).toISOString(),
    })
    const passiveInFlight = channel.handleInbound({
      messageId: `dr_2_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '直达优先群',
      senderId: 'u_2',
      senderName: 'User2',
      mentionedBot: false,
      text: '被动消息 2',
      createdAt: new Date(t0 + 1_000).toISOString(),
    })
    await inFlightStarted.promise
    expect(observerCalls).toBe(1)

    const directMentionWhileInFlight = await channel.handleInbound({
      messageId: `dr_at_1_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '直达优先群',
      senderId: 'u_lead',
      senderName: 'Lead',
      mentionedBot: true,
      text: '@bot 直接帮我看下发布流水线报错',
      createdAt: new Date(t0 + 2_000).toISOString(),
    })
    expect(directMentionWhileInFlight).toEqual({
      action: 'triggered',
      threadId: `qq:group:${chatId}`,
      triggerId: `qq:group:${chatId}:msg:dr_at_1_${suffix}`,
    })
    expect(await readPassiveBuffer('qq', chatId)).toBeUndefined()

    inFlightGate.resolve({
      verdict: 'notify',
      urgency: 'urgent',
      title: '已被直接 @ 覆盖的旧批次',
      summary: '不应重复发言',
      reason: '旧批次',
    })
    inFlightGate = null
    inFlightStarted = null
    const supersededOutcome = await passiveInFlight
    expect(supersededOutcome).toEqual({
      action: 'ignored',
      reason: 'superseded_by_direct_mention',
      threadId: `qq:group:${chatId}`,
    })

    await channel.handleInbound({
      messageId: `dr_3_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '直达优先群',
      senderId: 'u_3',
      senderName: 'User3',
      mentionedBot: false,
      text: '预算耗尽后的被动消息 A',
      createdAt: new Date(t0 + 5_000).toISOString(),
    })
    const budgetBlocked = await channel.handleInbound({
      messageId: `dr_4_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '直达优先群',
      senderId: 'u_4',
      senderName: 'User4',
      mentionedBot: false,
      text: '预算耗尽后的被动消息 B',
      createdAt: new Date(t0 + 6_000).toISOString(),
    })
    expect(budgetBlocked).toEqual({
      action: 'buffered',
      reason: 'hourly_budget_exceeded',
      threadId: `qq:group:${chatId}`,
    })
    expect(observerCalls).toBe(1)
    expect((await readPassiveBuffer('qq', chatId))?.messages).toHaveLength(2)

    const directMentionAfterBudgetExhausted = await channel.handleInbound({
      messageId: `dr_at_2_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '直达优先群',
      senderId: 'u_lead',
      senderName: 'Lead',
      mentionedBot: true,
      text: '@bot 预算满时点名依然立即响应',
      createdAt: new Date(t0 + 8_000).toISOString(),
    })
    expect(directMentionAfterBudgetExhausted).toEqual({
      action: 'triggered',
      threadId: `qq:group:${chatId}`,
      triggerId: `qq:group:${chatId}:msg:dr_at_2_${suffix}`,
    })
    expect(await readPassiveBuffer('qq', chatId)).toBeUndefined()
    const wm = await readObserverWatermark('qq', chatId)
    expect(wm?.lastMessageId).toBe(`dr_at_2_${suffix}`)
    expect(wm?.tail.map(m => m.messageId)).toEqual([`dr_4_${suffix}`, `dr_at_2_${suffix}`])

    const dmOutcome = await channel.handleInbound({
      messageId: `dr_dm_${suffix}`,
      scope: 'direct',
      chatId: dmChatId,
      senderId: 'u_lead',
      senderName: 'Lead',
      mentionedBot: true,
      text: '私聊也完全不受旁听预算和冷却影响',
      createdAt: new Date(t0 + 9_000).toISOString(),
    })
    expect(dmOutcome).toEqual({
      action: 'triggered',
      threadId: `qq:c2c:${dmChatId}`,
      triggerId: `qq:c2c:${dmChatId}:msg:dr_dm_${suffix}`,
    })
  })
})

describe('self-tuning observer criteria boundary and legacy 4-role setting.json backfill', () => {
  it('rejects forbidden keys, empty patches, and unsupported channels on chat.updateObserverCriteria immediately', async () => {
    for (const forbidden of [
      { channelId: 'feishu', instructions: 'x', enabled: false },
      { channelId: 'feishu', instructions: 'x', access: { allowUsers: ['hacker'], denyUsers: [] } },
      { channelId: 'feishu', instructions: 'x', passiveTicketPolicy: 'auto_create' },
      { channelId: 'feishu', instructions: 'x', appSecret: 'stolen' },
      { channelId: 'feishu', instructions: 'x', hourlyBudget: 9999 },
      { channelId: 'feishu' },
      { channelId: 'feishu', focusTopics: [123] },
    ]) {
      await expect(
        chat.updateObserverCriteria(forbidden as unknown as UpdateChatObserverCriteriaInput),
      ).rejects.toThrow('invalid_observer_criteria')
    }

    await expect(
      chat.updateObserverCriteria({
        channelId: 'github' as unknown as ChatChannelId,
        instructions: 'not-a-chat-channel',
      }),
    ).rejects.toThrow('channel_unsupported')

    const cfg = normalizeChatConfig({
      observer: {
        hourlyBudget: 9_999,
        criteria: {
          instructions: '全局只关注线上报警',
          focusTopics: ['502', 'OOM'],
          ignoreTopics: ['奶茶'],
        },
      },
      groups: [
        {
          chatId: 'oc_g_override',
          defaultProjectId: 'proj-core',
          observerCriteria: {
            instructions: '本群额外关注客户端闪退',
            focusTopics: ['闪退'],
            ignoreTopics: ['OOM'],
          },
        },
      ],
    })
    expect(cfg.observer.hourlyBudget).toBe(1_000)
    expect(normalizeChatConfig({ observer: { hourlyBudget: -5 } }).observer.hourlyBudget).toBe(0)
    const resolved = resolveGroupPolicy(cfg, 'oc_g_override')
    expect(resolved.defaultProjectId).toBe('proj-core')
    expect(resolved.observer.criteria).toEqual({
      instructions: '全局只关注线上报警\n本群额外关注客户端闪退',
      focusTopics: ['502', '闪退'],
      ignoreTopics: ['奶茶', 'OOM'],
    })
  })

  it('persists semantic criteria updates without touching security/approval fields and backfills models.observer=null on legacy 4-role setting.json in isolated DSH_HOME', async () => {
    const isolatedDir = await mkdtemp(join(tempDir, 'isolated-storage-'))
    const scriptPath = join(isolatedDir, 'verify-observer-storage.mjs')
    const scriptSource = `
import assert from 'node:assert/strict'
import { join } from 'node:path'
import process from 'node:process'
import { register } from 'tsx/esm/api'

register()

const { db } = await import('@/database/index.ts')
const { storage } = await import('@/storage/index.ts')
const { setting } = await import('@/service/setting.ts')
const { chat } = await import('@/service/chat.ts')

assert.equal(process.env.DSH_HOME, join(process.cwd(), 'home'))

try {
  await storage.setItem('setting.json', {
    models: {
      main: { provider: 'deepseek-official', model: 'deepseek-chat' },
      project: null,
      supervisor: null,
      worker: null,
    },
    maxWorkers: 6,
  })

  const loadedLegacy = await setting.load()
  assert.deepEqual(loadedLegacy.models.observer, { provider: '', model: '', reasoningEffort: 'off' })
  assert.deepEqual(loadedLegacy.models.reception, { provider: '', model: '', reasoningEffort: 'off' })
  assert.deepEqual(loadedLegacy.models.orchestrator, { provider: 'deepseek-official', model: 'deepseek-chat' })
  assert.equal(loadedLegacy.maxWorkers, 6)

  const savedWithObserver = await setting.save({
    models: {
      ...loadedLegacy.models,
      observer: { provider: 'deepseek-official', model: 'deepseek-chat', reasoningEffort: 'low' },
    },
  })
  assert.deepEqual(savedWithObserver.models.observer, {
    provider: 'deepseek-official',
    model: 'deepseek-chat',
    reasoningEffort: 'low',
  })

  await db
    .insertInto('channel')
    .values([
      { id: 'feishu', name: '飞书', enabled: 1, host: null, createdAt: '2026-12-04T00:00:00.000Z' },
      { id: 'qq', name: 'QQ', enabled: 0, host: null, createdAt: '2026-12-04T00:00:00.000Z' },
    ])
    .onConflict(oc => oc.column('id').doNothing())
    .execute()

  await storage.setItem('chat-config:feishu.json', {
    directEnabled: true,
    passiveGroupEnabled: true,
    passiveIntervalSeconds: 180,
    passiveMessageCount: 12,
    passiveTicketPolicy: 'require_approval',
    groupListenMode: 'allowlist',
    access: {
      allowUsers: ['ou_admin_1'],
      denyUsers: ['ou_blocked_1'],
    },
    groups: [
      {
        chatId: 'oc_sec_grp',
        name: '核心运维群',
        enabled: true,
        passiveGroupEnabled: true,
        passiveTicketPolicy: 'require_approval',
        defaultProjectId: 'proj-sre',
      },
    ],
    observer: {
      enabled: true,
      quietSeconds: 20,
      forceMessageCount: 40,
      forceWaitSeconds: 90,
      cooldownSeconds: 600,
      hourlyBudget: 25,
      criteria: {
        instructions: '初始指令',
        focusTopics: ['500'],
        ignoreTopics: ['午餐'],
      },
    },
  })

  const updatedChannelRules = await chat.updateObserverCriteria({
    channelId: 'feishu',
    instructions: '只关注生产告警与部署回滚',
    focusTopics: ['502', '回滚'],
    ignoreTopics: ['下午茶', '闲聊'],
  })
  assert.deepEqual(updatedChannelRules.criteria, {
    instructions: '只关注生产告警与部署回滚',
    focusTopics: ['502', '回滚'],
    ignoreTopics: ['下午茶', '闲聊'],
  })

  const updatedGroupRules = await chat.updateObserverCriteria({
    channelId: 'feishu',
    chatId: 'oc_sec_grp',
    instructions: '重点盯 K8s Pod OOM',
    focusTopics: ['OOM'],
    ignoreTopics: ['回滚'],
  })
  assert.deepEqual(updatedGroupRules.targetGroup?.effectiveCriteria, {
    instructions: '只关注生产告警与部署回滚\\n重点盯 K8s Pod OOM',
    focusTopics: ['502', 'OOM'],
    ignoreTopics: ['下午茶', '闲聊', '回滚'],
  })

  const inspected = await chat.getObserverRules('feishu', 'oc_sec_grp')
  assert.equal(inspected.channels.length, 1)
  assert.equal('access' in inspected.channels[0], false)
  assert.equal(inspected.channels[0].targetGroup?.defaultProjectId, 'proj-sre')

  const persistedRaw = await storage.getItem('chat-config:feishu.json')
  assert.deepEqual(persistedRaw.access, {
    allowUsers: ['ou_admin_1'],
    denyUsers: ['ou_blocked_1'],
  })
  assert.equal(persistedRaw.passiveTicketPolicy, 'require_approval')
  assert.equal(persistedRaw.groupListenMode, 'allowlist')
  assert.equal(persistedRaw.observer.cooldownSeconds, 600)
  assert.equal(persistedRaw.observer.hourlyBudget, 25)
  assert.equal(persistedRaw.groups[0].enabled, true)
  assert.equal(persistedRaw.groups[0].passiveTicketPolicy, 'require_approval')
  assert.equal(persistedRaw.groups[0].defaultProjectId, 'proj-sre')

  const [saveOutcome, criteriaOutcome] = await Promise.allSettled([
    chat.saveConfig('feishu', {
      enabled: false,
      chatConfig: {
        directEnabled: false,
      },
    }),
    chat.updateObserverCriteria({
      channelId: 'feishu',
      instructions: '并发自调优指令不应被覆盖',
      focusTopics: ['死锁', '雪崩'],
      ignoreTopics: ['摸鱼'],
    }),
  ])
  assert.equal(criteriaOutcome.status, 'fulfilled')
  if (saveOutcome.status === 'rejected') {
    const errMsg = saveOutcome.reason instanceof Error ? saveOutcome.reason.message : String(saveOutcome.reason)
    assert.equal(errMsg.includes('invalid_chat_config'), false)
    assert.equal(errMsg.includes('channel_save_failed'), false)
  }

  const afterConcurrent = await chat.loadConfig('feishu')
  assert.equal(afterConcurrent.directEnabled, false)
  assert.deepEqual(afterConcurrent.observer.criteria, {
    instructions: '并发自调优指令不应被覆盖',
    focusTopics: ['死锁', '雪崩'],
    ignoreTopics: ['摸鱼'],
  })
  assert.deepEqual(afterConcurrent.access, {
    allowUsers: ['ou_admin_1'],
    denyUsers: ['ou_blocked_1'],
  })
  assert.equal(afterConcurrent.passiveTicketPolicy, 'require_approval')

  const threadInc = await chat.updateObserverCriteria({
    threadId: 'feishu:oc_sec_grp:om_root_1',
    addFocusTopics: ['慢查询', 'OOM'],
    removeFocusTopics: ['502'],
    addIgnoreTopics: ['打卡'],
    actor: 'orchestrator',
    reason: '群内近期频繁反馈慢查询，同时忽略日常打卡',
  })
  assert.deepEqual(threadInc.targetGroup?.observerCriteria?.focusTopics, ['OOM', '慢查询'])
  assert.deepEqual(threadInc.targetGroup?.observerCriteria?.ignoreTopics, ['回滚', '打卡'])
  assert.equal(threadInc.change.actor, 'orchestrator')
  assert.equal(threadInc.change.scope, 'group')
  assert.equal(threadInc.change.chatId, 'oc_sec_grp')
  assert.equal(threadInc.change.reason, '群内近期频繁反馈慢查询，同时忽略日常打卡')
  assert.equal(threadInc.notes, undefined)

  const inheritedNoteUpdate = await chat.updateObserverCriteria({
    threadId: 'feishu:oc_sec_grp:om_root_1',
    removeFocusTopics: ['死锁'],
    actor: 'orchestrator',
    reason: '尝试在群级移除继承自全局的主题',
  })
  assert.equal(inheritedNoteUpdate.notes?.some(note => note.includes('死锁')), true)

  const channelScopeFromThread = await chat.updateObserverCriteria({
    threadId: 'feishu:oc_sec_grp:om_root_1',
    scope: 'channel',
    addFocusTopics: ['超时'],
    removeIgnoreTopics: ['摸鱼'],
    actor: 'orchestrator',
    reason: '通过 threadId 指定 scope=channel 调整全局主题',
  })
  assert.deepEqual(channelScopeFromThread.criteria.focusTopics, ['死锁', '雪崩', '超时'])
  assert.deepEqual(channelScopeFromThread.criteria.ignoreTopics, [])
  assert.equal(channelScopeFromThread.change.scope, 'channel')

  await assert.rejects(
    () => chat.updateObserverCriteria({
      channelId: 'feishu',
      addFocusTopics: ['A'],
      replaceFocusTopics: ['B'],
    }),
    /conflicting_topic_operations/,
  )

  const listed = await chat.listRooms({ channelId: 'feishu', scope: 'group' })
  assert.equal(listed.channels.length, 1)
  assert.equal(listed.channels[0].budget.limit, 25)
  assert.equal(listed.rooms.some(room => room.chatId === 'oc_sec_grp'), true)

  const detail = await chat.getRoomDetail('feishu', 'oc_sec_grp')
  assert.equal(detail.room.chatId, 'oc_sec_grp')
  assert.deepEqual(detail.rules.ownFocusTopics, ['OOM', '慢查询'])
  assert.deepEqual(detail.rules.inheritedFocusTopics, ['死锁', '雪崩', '超时'])
  assert.equal(detail.rules.changes.length >= 3, true)
  assert.equal(detail.rules.changes[0].actor, 'orchestrator')

  const rulesViaThread = await chat.getObserverRules({ threadId: 'feishu:oc_sec_grp:om_root_1', includeRuns: true, runLimit: 5 })
  assert.deepEqual(rulesViaThread.resolvedTarget, { channelId: 'feishu', chatId: 'oc_sec_grp' })
  assert.equal(rulesViaThread.channels[0].targetGroup?.chatId, 'oc_sec_grp')

  process.stdout.write('OBSERVER_STORAGE_BOUNDARY_PASS\\n')
}
finally {
  await db.destroy()
  await storage.dispose()
}
`
    await writeFile(scriptPath, scriptSource, 'utf8')

    try {
      const childEnv: Record<string, string | undefined> = {
        ...process.env,
        DSH_HOME: join(isolatedDir, 'home'),
      }
      delete childEnv.VITEST_POOL_ID
      delete childEnv.VITEST_WORKER_ID

      const output = await new Promise<string>((resolveOutput, rejectOutput) => {
        const child = spawn(process.execPath, [scriptPath], {
          cwd: isolatedDir,
          env: childEnv,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
          timeout: 15_000,
        })
        let combined = ''
        child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
          combined += chunk
        })
        child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
          combined += chunk
        })
        child.on('error', rejectOutput)
        child.on('close', (code, signal) => {
          if (code !== 0)
            rejectOutput(new Error(`Isolated observer storage verification failed (exit=${code}, signal=${signal}):\n${combined}`))
          else
            resolveOutput(combined)
        })
      })

      expect(output).toContain('OBSERVER_STORAGE_BOUNDARY_PASS')
    }
    finally {
      await rm(isolatedDir, { recursive: true, force: true })
    }
  }, 20_000)

  it('persists observer run history across ignore, notify, cooldown suppression, error, and manual trigger with runtime budget snapshot', async () => {
    const suffix = randomUUID().slice(0, 8)
    const chatId = `grp_runs_${suffix}`
    const config = normalizeChatConfig({
      directEnabled: true,
      passiveGroupEnabled: true,
      passiveIntervalSeconds: 300,
      passiveMessageCount: 2,
      passiveTicketPolicy: 'require_approval',
      observer: {
        enabled: true,
        quietSeconds: 0,
        forceMessageCount: 30,
        forceWaitSeconds: 60,
        cooldownSeconds: 300,
        hourlyBudget: 120,
      },
    })

    const decisions: (ChatObserverDecision | Error)[] = [
      { verdict: 'ignore', reason: '午饭闲聊', model: 'deepseek-official/deepseek-chat' },
      { verdict: 'notify', urgency: 'normal', title: '导出任务超时', summary: '导出服务频繁 504', keyQuotes: ['导出全挂了 504'], reason: '命中生产故障', model: 'deepseek-official/deepseek-chat' },
      { verdict: 'notify', urgency: 'normal', title: '登录偶发慢', summary: '冷却期应抑制', reason: '冷却期测试', model: 'deepseek-official/deepseek-chat' },
      new Error('upstream_llm_timeout'),
    ]
    let evalIdx = 0

    const harness = createPlainDriver('qq')
    const channel = createChatChannel(harness.driver, {
      loadCredentials: async () => ({ appId: 'app-runs', appSecret: 'sec-runs' }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      wakeInbox: async () => {},
      evaluateObserver: async () => {
        const next = decisions[evalIdx++]
        if (next instanceof Error)
          throw next
        return next ?? { verdict: 'ignore', reason: 'fallback' }
      },
    })

    const t0 = Date.now() - 120_000
    const isoAt = (offsetMs: number) => new Date(t0 + offsetMs).toISOString()

    const emptyManual = await channel.triggerManualObserver(chatId)
    expect(emptyManual.status).toBe('empty_buffer')

    await channel.handleInbound({
      messageId: `m_ig_1_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '研发值班群',
      senderId: 'u_a',
      senderName: 'Alice',
      mentionedBot: false,
      text: '中午吃啥',
      createdAt: isoAt(0),
    })
    await channel.handleInbound({
      messageId: `m_ig_2_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '研发值班群',
      senderId: 'u_b',
      senderName: 'Bob',
      mentionedBot: false,
      text: '楼下牛肉面吧',
      createdAt: isoAt(10_000),
    })

    await channel.handleInbound({
      messageId: `m_nf_1_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '研发值班群',
      senderId: 'u_a',
      senderName: 'Alice',
      mentionedBot: false,
      text: '导出全挂了 504',
      createdAt: isoAt(30_000),
    })
    const manualRes = await channel.triggerManualObserver(chatId)
    expect(manualRes.status).toBe('triggered')
    expect(manualRes.run?.triggerReason).toBe('manual')
    expect(manualRes.run?.outcome).toBe('notify')
    expect(manualRes.run?.model).toBe('deepseek-official/deepseek-chat')

    await channel.handleInbound({
      messageId: `m_cd_1_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '研发值班群',
      senderId: 'u_b',
      senderName: 'Bob',
      mentionedBot: false,
      text: '登录有点慢',
      createdAt: isoAt(60_000),
    })
    await channel.handleInbound({
      messageId: `m_cd_2_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '研发值班群',
      senderId: 'u_a',
      senderName: 'Alice',
      mentionedBot: false,
      text: '可能是缓存抖动',
      createdAt: isoAt(65_000),
    })

    await channel.handleInbound({
      messageId: `m_err_1_${suffix}`,
      scope: 'group',
      chatId,
      chatTitle: '研发值班群',
      senderId: 'u_a',
      senderName: 'Alice',
      mentionedBot: false,
      text: '还有另一个报错',
      createdAt: isoAt(90_000),
    })
    const errRes = await channel.triggerManualObserver(chatId)
    expect(errRes.status).toBe('error')
    expect(errRes.run?.outcome).toBe('error')
    expect(errRes.run?.error).toContain('upstream_llm_timeout')

    const runs = await readObserverRuns('qq', chatId, 20)
    expect(runs).toHaveLength(4)
    expect(runs.map(r => r.outcome)).toEqual(['error', 'suppressed', 'notify', 'ignore'])
    expect(runs[1]?.suppressionReason).toBe('speak_cooldown')
    expect(runs[2]?.triggerReason).toBe('manual')
    expect(runs[2]?.title).toBe('导出任务超时')

    const recentCross = await listRecentObserverRuns('qq', 10)
    expect(recentCross.some(item => item.chatId === chatId && item.outcome === 'notify')).toBe(true)

    const runtime = await channel.getObserverRuntimeState(Date.now())
    expect(runtime.budget.limit).toBe(120)
    expect(runtime.budget.used).toBeGreaterThanOrEqual(4)
    expect(runtime.evaluating).toEqual({})

    const threadId = manualRes.threadId!
    const latestTwo = await channel.readThread(threadId, 0, 2, undefined, { latest: true, includeDismissed: true })
    expect(latestTwo.items).toHaveLength(2)
    expect(latestTwo.items.map(item => item.id)).toEqual([`m_cd_2_${suffix}`, `m_err_1_${suffix}`])
    expect(latestTwo.next_offset).toBe(2)

    const prevTwo = await channel.readThread(threadId, latestTwo.next_offset!, 2, undefined, { latest: true, includeDismissed: true })
    expect(prevTwo.items.map(item => item.id)).toEqual([`m_nf_1_${suffix}`, `m_cd_1_${suffix}`])
    await clearPassiveBuffer('qq', chatId)
  })

  it('treats closed tickets on shared chat threads as unsubscribed and validates ask_user approval payloads', async () => {
    const { addressedToBot } = await import('@/channel/_shared/admission')
    const localSuffix = randomUUID().slice(0, 8)
    const nowIso = '2026-12-05T03:00:00.000Z'

    const projectId = `proj-tool-${localSuffix}`
    await db.project.create({
      id: projectId,
      name: 'Tool Guard Project',
      enabled: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    await db.repository.createRepository({
      id: `repo-tool-${localSuffix}`,
      projectId,
      name: 'Tool Guard Project',
      slug: `tool-${localSuffix}`,
      workspaceId: `ws-tool-${localSuffix}`,
      directory: `/isolated/tool-${localSuffix}`,
      remoteUrl: `https://github.com/org/tool-${localSuffix}.git`,
      defaultBranch: null,
      sourceKind: 'clone',
      enabled: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    })

    const threadId = `qq:group:grp_guard_${localSuffix}`
    const triggerId = `${threadId}:batch:m1`
    const thread = await db.thread.record({
      id: threadId,
      channelId: 'qq',
      refId: `group:grp_guard_${localSuffix}`,
      kind: 'chat',
      title: '防插话回归群',
      url: `thread/${threadId}`,
      createdAt: nowIso,
      updatedAt: nowIso,
      projectId,
      triage: 'claimed',
      triagedAt: nowIso,
    })
    await db.trigger.ingest({
      id: triggerId,
      channelId: 'qq',
      threadId,
      kind: 'comment',
      actorName: 'Alice',
      human: 1,
      mentioned: 0,
      text: '[旁听提案]',
      url: `thread/${threadId}`,
      at: '2026-12-05T03:01:00.000Z',
      ref: 'passive_batch',
    })
    const trigger = await db.trigger.findById(triggerId)

    const oldTicketId = `T-closed-${localSuffix}`
    await db.ticket.create({
      id: oldTicketId,
      channelId: 'qq',
      projectId,
      title: '历史已完结工单',
      status: 'done',
      createdAt: '2026-12-04T00:00:00.000Z',
      updatedAt: '2026-12-04T01:00:00.000Z',
    })
    await db.ticketThread.link(oldTicketId, threadId, '2026-12-04T00:00:00.000Z')

    const followers = await db.ticketThread.listFollowers(threadId)
    const activeSubscribed = followers.some(row => !['done', 'cancelled'].includes(row.status))
    expect(activeSubscribed).toBe(false)
    expect(addressedToBot({ mentioned: Boolean(trigger?.mentioned), subscribed: activeSubscribed })).toBe(false)

    await expect(
      normalizeAndValidateTicketApproval({
        approval: { title: '缺 triggerId 应拒绝' },
        trigger: null,
        thread: null,
      }),
    ).rejects.toThrow(/triggerId/)

    await expect(
      normalizeAndValidateTicketApproval({
        approval: { title: '   ' },
        trigger,
        thread,
      }),
    ).rejects.toThrow(/title/)

    await expect(
      normalizeAndValidateTicketApproval({
        approval: { title: '修复导出', projectId: 'non-existent-project' },
        trigger,
        thread,
      }),
    ).rejects.toThrow(/不存在/)

    const validated = await normalizeAndValidateTicketApproval({
      approval: { title: '  修复导出超时  ', projectId, summary: '  群内多位反馈 504  ' },
      trigger,
      thread,
    })
    expect(validated).toEqual({
      title: '修复导出超时',
      projectId,
      summary: '群内多位反馈 504',
    })
  })

  it('resolves multi-colon thread/trigger IDs, enforces Worker DM isolation while allowing group/ticket reads, and allows post-completion send_channel within ticket lifetime', async () => {
    const {
      assertRoleCanReadThread,
      filterTicketThreadsForRole,
      isPrivateChatThread,
      isThreadId,
      isThreadSubscribedForTrigger,
      isTriggerId,
    } = await import('@/ai/_shared/tools/channel.utils')
    const { addressedToBot } = await import('@/channel/_shared/admission')

    const localSuffix = randomUUID().slice(0, 8)
    const t0 = '2026-12-05T04:00:00.000Z'
    const projectId = `proj-perm-${localSuffix}`
    await db.project.create({
      id: projectId,
      name: 'Permission Scope Project',
      enabled: 1,
      createdAt: t0,
      updatedAt: t0,
    })
    await db.repository.createRepository({
      id: `repo-perm-${localSuffix}`,
      projectId,
      name: 'Permission Scope Project',
      slug: `perm-${localSuffix}`,
      workspaceId: `ws-perm-${localSuffix}`,
      directory: `/isolated/perm-${localSuffix}`,
      remoteUrl: `https://github.com/org/perm-${localSuffix}.git`,
      defaultBranch: null,
      sourceKind: 'clone',
      enabled: 1,
      createdAt: t0,
      updatedAt: t0,
    })

    const ownGroupThread = await db.thread.record({
      id: `qq:group:own_${localSuffix}`,
      channelId: 'qq',
      projectId,
      refId: `group:own_${localSuffix}`,
      kind: 'chat',
      title: '本任务群聊',
      url: `thread/qq:group:own_${localSuffix}`,
      createdAt: t0,
      updatedAt: t0,
      triage: 'claimed',
      triagedAt: t0,
    })
    const otherGroupThread = await db.thread.record({
      id: `qq:group:other_${localSuffix}`,
      channelId: 'qq',
      projectId,
      refId: `group:other_${localSuffix}`,
      kind: 'chat',
      title: '其他群聊',
      url: `thread/qq:group:other_${localSuffix}`,
      createdAt: t0,
      updatedAt: t0,
      triage: 'claimed',
      triagedAt: t0,
    })
    const ownDmThread = await db.thread.record({
      id: `qq:c2c:own_${localSuffix}`,
      channelId: 'qq',
      projectId,
      refId: `c2c:own_${localSuffix}`,
      kind: 'chat',
      title: '本任务私聊',
      url: `thread/qq:c2c:own_${localSuffix}`,
      createdAt: t0,
      updatedAt: t0,
      triage: 'claimed',
      triagedAt: t0,
    })
    const otherDmThread = await db.thread.record({
      id: `qq:c2c:secret_${localSuffix}`,
      channelId: 'qq',
      projectId,
      refId: `c2c:secret_${localSuffix}`,
      kind: 'chat',
      title: '他人私聊',
      url: `thread/qq:c2c:secret_${localSuffix}`,
      createdAt: t0,
      updatedAt: t0,
      triage: 'claimed',
      triagedAt: t0,
    })
    const feishuDmThread = await db.thread.record({
      id: `feishu:dm:oc_dm_${localSuffix}`,
      channelId: 'feishu',
      projectId,
      refId: `dm:oc_dm_${localSuffix}`,
      kind: 'chat',
      title: '飞书私聊',
      url: `thread/feishu:dm:oc_dm_${localSuffix}`,
      createdAt: t0,
      updatedAt: t0,
      triage: 'claimed',
      triagedAt: t0,
    })
    const gitlabThread = await db.thread.record({
      id: `gitlab:git.example.com/team/app:issue:42_${localSuffix}`,
      channelId: 'gitlab',
      projectId,
      refId: `git.example.com/team/app:issue:42_${localSuffix}`,
      kind: 'issue',
      title: 'GitLab Issue #42',
      url: `https://git.example.com/team/app/issues/42`,
      createdAt: t0,
      updatedAt: t0,
      triage: 'claimed',
      triagedAt: t0,
    })

    const batchTriggerId = `${ownGroupThread.id}:batch:msg_${localSuffix}`
    await db.trigger.ingest({
      id: batchTriggerId,
      channelId: 'qq',
      threadId: ownGroupThread.id,
      kind: 'comment',
      actorName: 'Alice',
      human: 1,
      mentioned: 0,
      text: '群内问题触发',
      url: ownGroupThread.url,
      at: '2026-12-05T04:01:00.000Z',
      ref: 'passive_batch',
    })

    expect(await isThreadId(ownGroupThread.id)).toBe(true)
    expect(await isThreadId(otherDmThread.id)).toBe(true)
    expect(await isThreadId(gitlabThread.id)).toBe(true)
    expect(await isThreadId(`https://github.com/org/repo/issues/1`)).toBe(false)
    expect(await isThreadId(`qq:group:missing_${localSuffix}`)).toBe(false)

    expect(await isTriggerId(batchTriggerId)).toBe(true)
    expect(await isTriggerId(`${ownGroupThread.id}:batch:missing`)).toBe(false)

    expect(isPrivateChatThread(ownDmThread)).toBe(true)
    expect(isPrivateChatThread(feishuDmThread)).toBe(true)
    expect(isPrivateChatThread(ownGroupThread)).toBe(false)
    expect(isPrivateChatThread(gitlabThread)).toBe(false)

    const workerAllowed = new Set([ownGroupThread.id, ownDmThread.id])
    expect(() => assertRoleCanReadThread('worker', ownDmThread, workerAllowed)).not.toThrow()
    expect(() => assertRoleCanReadThread('worker', otherGroupThread, workerAllowed)).not.toThrow()
    expect(() => assertRoleCanReadThread('worker', gitlabThread, workerAllowed)).not.toThrow()
    expect(() => assertRoleCanReadThread('worker', otherDmThread, workerAllowed)).toThrow(/私聊/)
    expect(() => assertRoleCanReadThread('worker', feishuDmThread, workerAllowed)).toThrow(/私聊/)
    expect(() => assertRoleCanReadThread('orchestrator', otherDmThread, new Set())).not.toThrow()
    expect(() => assertRoleCanReadThread('manager', feishuDmThread, new Set())).not.toThrow()

    const otherTicketId = `T-other-${localSuffix}`
    await db.ticket.create({
      id: otherTicketId,
      channelId: 'qq',
      projectId,
      title: '其他工单',
      status: 'running',
      createdAt: t0,
      updatedAt: t0,
    })
    await db.ticketThread.link(otherTicketId, otherGroupThread.id, t0)
    await db.ticketThread.link(otherTicketId, otherDmThread.id, t0)

    const filteredForWorker = await filterTicketThreadsForRole(
      'worker',
      `T-own-${localSuffix}`,
      otherTicketId,
      await db.ticketThread.listByTicket(otherTicketId),
      workerAllowed,
    )
    expect(filteredForWorker.map(row => row.threadId)).toEqual([otherGroupThread.id])

    const filteredForOrchestrator = await filterTicketThreadsForRole(
      'orchestrator',
      undefined,
      otherTicketId,
      await db.ticketThread.listByTicket(otherTicketId),
      new Set(),
    )
    expect(filteredForOrchestrator.map(row => row.threadId)).toEqual([otherGroupThread.id, otherDmThread.id])

    const completedTicketId = `T-completed-${localSuffix}`
    await db.ticket.create({
      id: completedTicketId,
      channelId: 'qq',
      projectId,
      title: '被动建单已完成工单',
      status: 'running',
      createdAt: '2026-12-05T04:01:30.000Z',
      updatedAt: '2026-12-05T04:01:30.000Z',
    })
    await db.ticketThread.link(completedTicketId, ownGroupThread.id, '2026-12-05T04:01:30.000Z')
    await db.ticket.finish(completedTicketId, 'done', '2026-12-05T04:05:00.000Z', '2026-12-05T04:05:00.000Z')

    const coveredByCompleted = await isThreadSubscribedForTrigger(ownGroupThread.id, '2026-12-05T04:01:00.000Z')
    expect(coveredByCompleted).toBe(true)
    expect(addressedToBot({ mentioned: false, subscribed: coveredByCompleted })).toBe(true)

    const postSettlementUnmentioned = await isThreadSubscribedForTrigger(ownGroupThread.id, '2026-12-05T04:06:00.000Z')
    expect(postSettlementUnmentioned).toBe(false)
    expect(addressedToBot({ mentioned: false, subscribed: postSettlementUnmentioned })).toBe(false)

    const cancelledThreadId = `qq:group:cancelled_${localSuffix}`
    await db.thread.record({
      id: cancelledThreadId,
      channelId: 'qq',
      projectId,
      refId: `group:cancelled_${localSuffix}`,
      kind: 'chat',
      title: '仅取消工单群',
      url: `thread/${cancelledThreadId}`,
      createdAt: t0,
      updatedAt: t0,
      triage: 'claimed',
      triagedAt: t0,
    })
    const cancelledTicketId = `T-cancelled-${localSuffix}`
    await db.ticket.create({
      id: cancelledTicketId,
      channelId: 'qq',
      projectId,
      title: '已取消工单',
      status: 'running',
      createdAt: t0,
      updatedAt: t0,
    })
    await db.ticketThread.link(cancelledTicketId, cancelledThreadId, t0)
    await db.ticket.finish(cancelledTicketId, 'cancelled', '2026-12-05T04:05:00.000Z', '2026-12-05T04:05:00.000Z')
    expect(await isThreadSubscribedForTrigger(cancelledThreadId, '2026-12-05T04:01:00.000Z')).toBe(false)
  })
})
