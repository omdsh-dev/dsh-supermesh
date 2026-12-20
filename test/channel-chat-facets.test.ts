import type {
  ChatCredentials,
  ChatDriver,
  ChatDriverFacets,
  ChatOutboundRequest,
} from '@/channel/chat/types'
import type { ChatChannelId } from '@/types/chat'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  deriveDriverAuthMethods,
  deriveDriverCapabilities,
  hasCapability,
  hasFacet,
  isPrivateOnly,
  proactiveNote,
  supportsMultiInstance,
} from '@/channel/chat/capabilities'

const tempRoot = resolve('.temp')
const suffix = randomUUID().slice(0, 8)
const previousHome = process.env.DSH_HOME
let isolatedHome = ''
let db: typeof import('@/database').db
let feishuDriver: typeof import('@/channel/chat/providers/feishu/driver').feishuDriver
let qqDriver: typeof import('@/channel/chat/providers/qq/driver').qqDriver
let wechatDriver: typeof import('@/channel/chat/providers/wechat/driver').wechatDriver
let createChatChannel: typeof import('@/channel/chat/adapter').createChatChannel
let registerTicketApproval: typeof import('@/channel/chat/approval').registerTicketApproval
let lookupTicketApproval: typeof import('@/channel/chat/approval').lookupTicketApproval
let recordChatArchiveMessage: typeof import('@/channel/chat/archive').recordChatArchiveMessage
let normalizeChatConfig: typeof import('@/channel/chat/config').normalizeChatConfig

function createCustomDriver(
  id: ChatChannelId,
  facets: ChatDriverFacets,
  sent: ChatOutboundRequest[] = [],
): ChatDriver {
  let seq = 0
  return {
    id,
    name: `Custom(${id})`,
    category: 'chat',
    credentialKeys: {
      appId: 'TEST_CUSTOM_APP_ID',
      appSecret: 'TEST_CUSTOM_APP_SECRET',
    },
    facets,
    async probe(credentials: ChatCredentials) {
      return { botId: credentials.appId, botName: `Bot(${id})` }
    },
    async connect(credentials, hooks) {
      hooks.onStatusChange({ status: 'connected', botId: credentials.appId, botName: `Bot(${id})`, lastError: null })
      return {
        status: () => ({ status: 'connected', botId: credentials.appId, botName: `Bot(${id})`, lastError: null }),
        async stop() {},
      }
    },
    async send(request) {
      sent.push(request)
      seq += 1
      return { remoteId: `remote-${seq}` }
    },
  }
}

beforeAll(async () => {
  await mkdir(tempRoot, { recursive: true })
  isolatedHome = await mkdtemp(join(tempRoot, 'channel-chat-facets-'))
  process.env.DSH_HOME = isolatedHome
  const { DSH_PLUGIN_HOME } = await import('@/config/paths')
  expect(resolve(DSH_PLUGIN_HOME)).toBe(join(isolatedHome, '.supermesh'))
  db = (await import('@/database')).db
  feishuDriver = (await import('@/channel/chat/providers/feishu/driver')).feishuDriver
  qqDriver = (await import('@/channel/chat/providers/qq/driver')).qqDriver
  wechatDriver = (await import('@/channel/chat/providers/wechat/driver')).wechatDriver
  createChatChannel = (await import('@/channel/chat/adapter')).createChatChannel
  const approval = await import('@/channel/chat/approval')
  registerTicketApproval = approval.registerTicketApproval
  lookupTicketApproval = approval.lookupTicketApproval
  recordChatArchiveMessage = (await import('@/channel/chat/archive')).recordChatArchiveMessage
  normalizeChatConfig = (await import('@/channel/chat/config')).normalizeChatConfig
})

afterAll(async () => {
  await db?.destroy()
  if (previousHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousHome
  if (isolatedHome && dirname(isolatedHome) === tempRoot)
    await rm(isolatedHome, { recursive: true, force: true })
})

describe('chat 12-facet capability derivation', () => {
  it('derives capabilities, auth methods, and metadata for Feishu driver', () => {
    expect(deriveDriverCapabilities(feishuDriver)).toEqual([
      'text',
      'group',
      'mention',
      'quote',
      'thread',
      'history',
      'interactive_card',
      'card_update',
      'reaction',
      'image_attachment',
      'file_attachment',
      'streaming',
      'proactive',
    ])
    expect(deriveDriverAuthMethods(feishuDriver)).toEqual(['app_secret'])
    expect(isPrivateOnly(feishuDriver)).toBe(false)
    expect(proactiveNote(feishuDriver)).toBeNull()
    expect(supportsMultiInstance(feishuDriver)).toBe(true)
    expect(hasFacet(feishuDriver, 'reaction')).toBe(true)
    expect(hasFacet(feishuDriver, 'history')).toBe(true)
    expect(hasFacet(feishuDriver, 'streaming')).toBe(true)
  })

  it('derives capabilities, auth methods, and proactive note for QQ driver', () => {
    expect(deriveDriverCapabilities(qqDriver)).toEqual([
      'text',
      'group',
      'mention',
      'quote',
      'inline_keyboard',
      'image_attachment',
      'file_attachment',
      'qr_bind',
    ])
    expect(deriveDriverAuthMethods(qqDriver)).toEqual(['qr', 'app_secret'])
    expect(isPrivateOnly(qqDriver)).toBe(false)
    expect(proactiveNote(qqDriver)).toContain('5 分钟')
    expect(supportsMultiInstance(qqDriver)).toBe(true)
    expect(hasFacet(qqDriver, 'history')).toBe(false)
    expect(hasFacet(qqDriver, 'reaction')).toBe(false)
  })

  it('derives private-only capabilities, QR auth, and 24h window note for WeChat driver', () => {
    expect(deriveDriverCapabilities(wechatDriver)).toEqual([
      'text',
      'private_only',
      'quote',
      'image_attachment',
      'file_attachment',
      'qr_bind',
    ])
    expect(deriveDriverAuthMethods(wechatDriver)).toEqual(['qr'])
    expect(isPrivateOnly(wechatDriver)).toBe(true)
    expect(proactiveNote(wechatDriver)).toContain('24 小时')
    expect(supportsMultiInstance(wechatDriver)).toBe(true)
    expect(hasFacet(wechatDriver, 'group')).toBe(false)
    expect(hasFacet(wechatDriver, 'interactive')).toBe(false)
  })

  it('derives minimal capabilities for text-only custom driver with zero optional facets', () => {
    const driver = createCustomDriver('wechat:bare', {})
    expect(deriveDriverCapabilities(driver)).toEqual(['text', 'private_only'])
    expect(deriveDriverAuthMethods(driver)).toEqual([])
    expect(isPrivateOnly(driver)).toBe(true)
    expect(proactiveNote(driver)).toBeNull()
    expect(supportsMultiInstance(driver)).toBe(true)
    expect(hasCapability(driver, 'text')).toBe(true)
    expect(hasCapability(driver, 'private_only')).toBe(true)
    expect(hasCapability(driver, 'group')).toBe(false)
    expect(hasCapability(driver, 'streaming')).toBe(false)
    expect(hasCapability(driver, 'proactive')).toBe(false)
  })

  it('derives streaming, proactive window note, and interactive card variants on custom drivers', () => {
    const streamingDriver = createCustomDriver('feishu:stream', {
      streaming: { supported: true },
      proactive: { supported: false, note: '  仅限 24 小时被动回复窗口  ' },
      interactive: { kind: 'card', updatable: false },
    })
    expect(deriveDriverCapabilities(streamingDriver)).toEqual([
      'text',
      'private_only',
      'interactive_card',
      'streaming',
    ])
    expect(proactiveNote(streamingDriver)).toBe('仅限 24 小时被动回复窗口')

    const nonStreamingProactive = createCustomDriver('feishu:proactive', {
      group: { supported: true },
      streaming: { supported: false },
      proactive: { supported: true, note: '   ' },
      interactive: { kind: 'card', updatable: true },
    })
    expect(deriveDriverCapabilities(nonStreamingProactive)).toEqual([
      'text',
      'group',
      'interactive_card',
      'card_update',
      'proactive',
    ])
    expect(proactiveNote(nonStreamingProactive)).toBeNull()
    expect(isPrivateOnly(nonStreamingProactive)).toBe(false)
  })
})

describe('createChatChannel graceful auto-degradation without optional facets', () => {
  it('returns null from reactMessage when reaction facet is omitted', async () => {
    const driver = createCustomDriver('wechat:no-react', {})
    const channel = createChatChannel(driver, {
      loadCredentials: async () => ({ appId: 'app-1', appSecret: 'sec-1' }),
      loadConfig: async () => normalizeChatConfig({}),
      isEnabled: async () => true,
      wakeInbox: async () => {},
    })

    expect(await channel.reactMessage?.('msg-1', 'Typing')).toBeNull()
  })

  it('rejects group inbound cleanly on private-only driver and falls back to default c2c thread ref on direct inbound', async () => {
    const channelId = `wechat:private-bare-${suffix}` as const
    const nowIso = '2026-12-10T10:00:00.000Z'
    await db
      .insertInto('channel')
      .values({ id: channelId, name: 'Bare Private', enabled: 1, host: null, createdAt: nowIso })
      .onConflict(oc => oc.column('id').doNothing())
      .execute()

    const driver = createCustomDriver(channelId, {})
    const channel = createChatChannel(driver, {
      loadCredentials: async () => ({ appId: 'app-bare', appSecret: 'sec-bare' }),
      loadConfig: async () => normalizeChatConfig({ inboundDebounceSeconds: 0 }),
      isEnabled: async () => true,
      wakeInbox: async () => {},
    })

    const groupOutcome = await channel.handleInbound({
      messageId: `m-group-${suffix}`,
      scope: 'group',
      chatId: `grp-${suffix}`,
      senderId: `user-${suffix}`,
      senderName: 'Alice',
      mentionedBot: true,
      text: 'hello group',
      createdAt: nowIso,
    })
    expect(groupOutcome).toEqual({ action: 'ignored', reason: 'group_unsupported' })

    const directOutcome = await channel.handleInbound({
      messageId: `m-direct-${suffix}`,
      scope: 'direct',
      chatId: `u-alice-${suffix}`,
      senderId: `u-alice-${suffix}`,
      senderName: 'Alice',
      mentionedBot: false,
      text: '帮我查一下日志',
      createdAt: nowIso,
    })
    expect(directOutcome.action).toBe('triggered')
    expect(directOutcome.threadId).toBe(`${channelId}:c2c:u-alice-${suffix}`)
    expect(directOutcome.triggerId).toBeTruthy()
  })

  it('falls back to local archive in readThread when history facet is omitted', async () => {
    const channelId = `wechat:no-history-${suffix}` as const
    const chatId = `u-bob-${suffix}`
    const nowIso = '2026-12-10T11:00:00.000Z'
    await db
      .insertInto('channel')
      .values({ id: channelId, name: 'No History', enabled: 1, host: null, createdAt: nowIso })
      .onConflict(oc => oc.column('id').doNothing())
      .execute()

    const driver = createCustomDriver(channelId, {})
    const channel = createChatChannel(driver, {
      loadCredentials: async () => ({ appId: 'app-hist', appSecret: 'sec-hist' }),
      loadConfig: async () => normalizeChatConfig({ inboundDebounceSeconds: 0 }),
      isEnabled: async () => true,
      wakeInbox: async () => {},
    })

    await recordChatArchiveMessage(channelId, chatId, {
      messageId: `m-arch-1-${suffix}`,
      senderId: chatId,
      senderName: 'Bob',
      scope: 'direct',
      text: '历史消息一',
      createdAt: '2026-12-10T10:59:00.000Z',
    })

    const inbound = await channel.handleInbound({
      messageId: `m-arch-2-${suffix}`,
      scope: 'direct',
      chatId,
      senderId: chatId,
      senderName: 'Bob',
      mentionedBot: false,
      text: '最新消息二',
      createdAt: nowIso,
    })
    expect(inbound.action).toBe('triggered')

    const readResult = await channel.readThread(inbound.threadId!)
    expect(readResult.items.map(item => ({ id: item.id, body: item.body }))).toEqual([
      { id: `m-arch-1-${suffix}`, body: '历史消息一' },
      { id: `m-arch-2-${suffix}`, body: '最新消息二' },
    ])
  })

  it('degrades ask and approval prompts to plain text and resolves text approval without quote or interactive facets', async () => {
    const channelId = `wechat:no-interactive-${suffix}` as const
    const chatId = `u-carol-${suffix}`
    const nowIso = '2026-12-10T12:00:00.000Z'
    await db
      .insertInto('channel')
      .values({ id: channelId, name: 'Plain Text', enabled: 1, host: null, createdAt: nowIso })
      .onConflict(oc => oc.column('id').doNothing())
      .execute()

    const sent: ChatOutboundRequest[] = []
    const driver = createCustomDriver(channelId, {}, sent)
    const channel = createChatChannel(driver, {
      loadCredentials: async () => ({ appId: 'app-txt', appSecret: 'sec-txt' }),
      loadConfig: async () => normalizeChatConfig({ inboundDebounceSeconds: 0 }),
      isEnabled: async () => true,
      wakeInbox: async () => {},
    })

    const inbound = await channel.handleInbound({
      messageId: `m-appr-in-${suffix}`,
      scope: 'direct',
      chatId,
      senderId: chatId,
      senderName: 'Carol',
      mentionedBot: false,
      text: '登录接口报错 500，帮我看下',
      createdAt: nowIso,
    })
    expect(inbound.action).toBe('triggered')
    const threadId = inbound.threadId!
    const triggerId = inbound.triggerId!

    const plainAsk = await db.inbox.enqueue({
      id: `ask-plain-${suffix}`,
      type: 'user',
      origin: 'orchestrator',
      kind: 'ask',
      threadId,
      triggerId,
      message: '请提供复现账号',
    })
    const plainAskRes = await channel.publish(plainAsk.id)
    expect(plainAskRes.ok).toBe(true)
    expect(sent[0]?.kind).toBe('ask')
    expect(sent[0]?.text).toContain('请直接回答即可。')
    expect(sent[0]?.text).not.toContain('引用这条消息')
    await db.inbox.answerByUser(plainAsk.id, 'test-account', nowIso)

    const approvalAsk = await db.inbox.enqueue({
      id: `ask-approval-${suffix}`,
      type: 'user',
      origin: 'orchestrator',
      kind: 'ask',
      threadId,
      triggerId,
      message: '是否创建修复工单？',
    })
    const registered = await registerTicketApproval({
      askId: approvalAsk.id,
      channelId,
      threadId,
      triggerId,
      scope: 'direct',
      chatId,
      requesterId: chatId,
      requesterName: 'Carol',
      question: approvalAsk.message,
      payload: { title: '修复登录 500', summary: '登录接口偶发 500' },
      createdAt: nowIso,
    })

    const approvalPub = await channel.publish(approvalAsk.id)
    expect(approvalPub.ok).toBe(true)
    expect(sent[1]?.kind).toBe('approval')
    expect(sent[1]?.text).toContain('【建单确认】修复登录 500')
    expect(sent[1]?.text).toContain('请直接回复「同意」确认建单，或回复「忽略」取消。')

    await expect(channel.syncApprovalDecision?.({
      ...registered,
      status: 'approved',
      decidedBy: 'Carol',
      decidedOrigin: 'channel',
      remoteMessageId: approvalPub.remoteId,
    })).resolves.toBeUndefined()

    const replyOutcome = await channel.handleInbound({
      messageId: `m-appr-reply-${suffix}`,
      scope: 'direct',
      chatId,
      senderId: chatId,
      senderName: 'Carol',
      mentionedBot: false,
      text: '同意',
      createdAt: '2026-12-10T12:01:00.000Z',
    })
    expect(replyOutcome).toMatchObject({
      action: 'approved',
      askId: approvalAsk.id,
      threadId,
      triggerId,
    })
    expect((await lookupTicketApproval(approvalAsk.id, channelId))?.status).toBe('approved')
  })
})
