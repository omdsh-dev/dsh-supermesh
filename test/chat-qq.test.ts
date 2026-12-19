import type { ChatApprovalSummary } from '@/types/chat'
import { Buffer } from 'node:buffer'
import { ApiError, MemoryRefIndexStore } from '@tencent-connect/qqbot-nodejs'
import { describe, expect, it } from 'vitest'
import { deriveDriverCapabilities } from '@/channel/chat/capabilities'
import {
  buildQqApprovalKeyboard,
  DEFAULT_REPLY_LIMIT,
  DEFAULT_REPLY_TTL_MS,
  formatQqApprovalFallbackText,
  formatQqApprovalMarkdown,
  isQqGoneError,
  MAX_CACHED_IDS_PER_TARGET,
  MsgIdCache,
  normalizeQqMessage,
  parseQqInteractionAction,
  qqDriver,
  renderQrSvgDataUrl,
  ReplyLimiter,
  resolveReplyTarget,
  sanitizeQqPlainText,
  TTL_C2C_MS,
  TTL_GROUP_MS,
} from '@/channel/chat/providers/qq'
import { normalizeQqOutboundResult } from '@/channel/chat/providers/qq/normalize'

describe('qq passive reply budget cache, limiter, and 3-tier target resolution', () => {
  it('enforces 5min group TTL, 30min C2C TTL, max-10 eviction, and msgId/eventId tracking in MsgIdCache', () => {
    expect(TTL_GROUP_MS).toBe(5 * 60_000)
    expect(TTL_C2C_MS).toBe(30 * 60_000)
    expect(MAX_CACHED_IDS_PER_TARGET).toBe(10)

    const cache = new MsgIdCache()
    const t0 = 1_000_000

    cache.recordMessage('group', 'grp_1', 'msg_grp_1', t0)
    cache.recordEvent('group', 'grp_1', 'INTERACTION_CREATE:evt_1', t0 + 1_000)
    expect(cache.hasValid('group', 'grp_1', 'msg_grp_1', t0 + TTL_GROUP_MS - 1)).toBe(true)
    expect(cache.hasValid('group', 'grp_1', 'msg_grp_1', t0 + TTL_GROUP_MS)).toBe(false)
    expect(cache.list('group', 'grp_1', t0 + TTL_GROUP_MS)).toEqual([
      { id: 'INTERACTION_CREATE:evt_1', kind: 'event', at: t0 + 1_000 },
    ])

    cache.recordMessage('direct', 'user_open_1', 'msg_c2c_1', t0)
    expect(cache.hasValid('c2c', 'user_open_1', 'msg_c2c_1', t0 + TTL_C2C_MS - 1)).toBe(true)
    expect(cache.hasValid('direct', 'user_open_1', 'msg_c2c_1', t0 + TTL_C2C_MS)).toBe(false)

    for (let i = 1; i <= 12; i += 1)
      cache.recordMessage('group', 'grp_cap', `m_${i}`, t0 + i * 100)

    const capped = cache.list('group', 'grp_cap', t0 + 2_000)
    expect(capped).toHaveLength(10)
    expect(capped[0]?.id).toBe('m_12')
    expect(capped.at(-1)?.id).toBe('m_3')
    expect(cache.hasValid('group', 'grp_cap', 'm_1', t0 + 2_000)).toBe(false)
    expect(cache.hasValid('group', 'grp_cap', 'm_2', t0 + 2_000)).toBe(false)

    cache.recordMessage('group', 'grp_cap', 'm_3', t0 + 3_000)
    const refreshed = cache.list('group', 'grp_cap', t0 + 3_000)
    expect(refreshed).toHaveLength(10)
    expect(refreshed[0]).toEqual({ id: 'm_3', kind: 'msg', at: t0 + 3_000 })
  })

  it('caps passive replies at 4 per message with monotonic msgSeq and 1h window expiry in ReplyLimiter', () => {
    expect(DEFAULT_REPLY_LIMIT).toBe(4)
    expect(DEFAULT_REPLY_TTL_MS).toBe(3_600_000)

    const limiter = new ReplyLimiter()
    const t0 = 5_000_000

    for (let expectedSeq = 1; expectedSeq <= 4; expectedSeq += 1) {
      const res = limiter.consume('msg_budget_1', t0 + expectedSeq * 1_000)
      expect(res).toEqual({
        allowed: true,
        remaining: 4 - expectedSeq,
        msgSeq: expectedSeq,
        nextSeq: expectedSeq + 1,
      })
    }

    const fifth = limiter.consume('msg_budget_1', t0 + 10_000)
    expect(fifth).toEqual({
      allowed: false,
      remaining: 0,
      msgSeq: 5,
      nextSeq: 5,
      fallbackReason: 'limit_exceeded',
    })

    expect(limiter.consume('msg_expiring', t0).allowed).toBe(true)
    const expired = limiter.consume('msg_expiring', t0 + DEFAULT_REPLY_TTL_MS)
    expect(expired).toEqual({
      allowed: false,
      remaining: 0,
      msgSeq: 2,
      nextSeq: 2,
      fallbackReason: 'expired',
    })
  })

  it('resolves reply target across 3 tiers: explicit msgId -> newest valid cached msgId/eventId -> proactive', () => {
    const cache = new MsgIdCache()
    const limiter = new ReplyLimiter()
    const t0 = 10_000_000

    cache.recordMessage('group', 'grp_t', 'msg_explicit', t0)
    cache.recordEvent('group', 'grp_t', 'evt_recent', t0 + 1_000)

    const tier1 = resolveReplyTarget({
      scope: 'group',
      targetId: 'grp_t',
      explicitMsgId: 'msg_explicit',
      cache,
      limiter,
      nowMs: t0 + 2_000,
    })
    expect(tier1).toEqual({
      mode: 'passive',
      scope: 'group',
      targetId: 'grp_t',
      kind: 'msg',
      id: 'msg_explicit',
      msgId: 'msg_explicit',
      msgSeq: 1,
    })

    for (let i = 0; i < 3; i += 1)
      limiter.consume('msg_explicit', t0 + 2_500)

    const tier2Event = resolveReplyTarget({
      scope: 'group',
      targetId: 'grp_t',
      explicitMsgId: 'msg_explicit',
      cache,
      limiter,
      nowMs: t0 + 3_000,
    })
    expect(tier2Event).toEqual({
      mode: 'passive',
      scope: 'group',
      targetId: 'grp_t',
      kind: 'event',
      id: 'evt_recent',
      eventId: 'evt_recent',
      msgSeq: 1,
    })

    const skipEventProactive = resolveReplyTarget({
      scope: 'group',
      targetId: 'grp_t',
      explicitMsgId: 'msg_explicit',
      allowEvent: false,
      cache,
      limiter,
      nowMs: t0 + 3_000,
    })
    expect(skipEventProactive).toEqual({
      mode: 'proactive',
      scope: 'group',
      targetId: 'grp_t',
    })

    const tier3AfterExpiry = resolveReplyTarget({
      scope: 'group',
      targetId: 'grp_t',
      cache,
      limiter,
      nowMs: t0 + TTL_GROUP_MS + 5_000,
    })
    expect(tier3AfterExpiry).toEqual({
      mode: 'proactive',
      scope: 'group',
      targetId: 'grp_t',
    })
  })
})

describe('qq inbound message normalization for C2C, group, quotes, and image attachments', () => {
  it('maps C2C messages to c2c:<openid> and preserves non-@bot group messages with mentionedBot: false', () => {
    const c2c = normalizeQqMessage({
      message: {
        messageId: 'qq_msg_c2c_1',
        kind: 'c2c',
        rawEventType: 'C2C_MESSAGE_CREATE',
        senderId: 'user_openid_001',
        senderName: '小明',
        content: '你好，查下进度',
        timestamp: '2026-12-04T12:00:00.000Z',
      },
    })
    expect(c2c).toMatchObject({
      messageId: 'qq_msg_c2c_1',
      scope: 'direct',
      chatId: 'user_openid_001',
      refId: 'c2c:user_openid_001',
      senderId: 'user_openid_001',
      senderName: '小明',
      mentionedBot: true,
      text: '你好，查下进度',
    })

    const ambientGroup = normalizeQqMessage(
      {
        message: {
          messageId: 'qq_msg_grp_ambient',
          kind: 'group',
          rawEventType: 'GROUP_MSG_RECEIVE',
          groupOpenid: 'grp_openid_88',
          author: { id: 'member_openid_2', name: '小红', isBot: false },
          content: '新版本登录按钮点不动',
          timestamp: '2026-12-04T12:01:00.000Z',
        },
      },
      { botAppId: '10203040' },
    )
    expect(ambientGroup).toMatchObject({
      messageId: 'qq_msg_grp_ambient',
      scope: 'group',
      chatId: 'grp_openid_88',
      refId: 'group:grp_openid_88',
      senderId: 'member_openid_2',
      senderName: '小红',
      isBot: false,
      mentionedBot: false,
      text: '新版本登录按钮点不动',
    })

    const atBotGroup = normalizeQqMessage(
      {
        message: {
          messageId: 'qq_msg_grp_at',
          kind: 'group',
          rawEventType: 'GROUP_AT_MESSAGE_CREATE',
          groupOpenid: 'grp_openid_88',
          author: { id: 'member_openid_3', name: '小刚' },
          content: '<@!10203040> 帮忙建个工单跟进',
          timestamp: '2026-12-04T12:02:00.000Z',
        },
      },
      { botAppId: '10203040' },
    )
    expect(atBotGroup).toMatchObject({
      scope: 'group',
      refId: 'group:grp_openid_88',
      mentionedBot: true,
      text: '帮忙建个工单跟进',
    })

    const atHexOpenidGroup = normalizeQqMessage(
      {
        message: {
          messageId: 'ROBOT1.0_aOQ00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000FPmyNe',
          kind: 'group',
          rawEventType: 'GROUP_AT_MESSAGE_CREATE',
          groupOpenid: '0AA47ACF54FCEF133435869D422E5214',
          author: { id: '728619B3AABBCCDD1122334455667788', name: 'Hairyf' },
          mentions: [{ id: '5EEA767DFEACD340DF024D7D31ACC6A9', is_you: true }],
          content: '<@5EEA767DFEACD340DF024D7D31ACC6A9> 你好，看下登录问题',
          timestamp: '2026-12-04T12:02:30.000Z',
        },
      },
      { botAppId: '10203040' },
    )
    expect(atHexOpenidGroup).toMatchObject({
      scope: 'group',
      mentionedBot: true,
      text: '你好，看下登录问题',
    })

    const atOtherMemberInAtEvent = normalizeQqMessage(
      {
        message: {
          messageId: 'qq_msg_grp_at_other',
          kind: 'group',
          rawEventType: 'GROUP_AT_MESSAGE_CREATE',
          groupOpenid: 'grp_openid_88',
          author: { id: 'member_openid_7', name: '小刚' },
          mentions: [{ id: 'member_openid_erp', bot: false }],
          content: '<@member_openid_erp> 这单你来跟',
          timestamp: '2026-12-04T12:02:40.000Z',
        },
      },
      { botAppId: '10203040' },
    )
    expect(atOtherMemberInAtEvent).toMatchObject({
      scope: 'group',
      mentionedBot: false,
      mentionedOthers: true,
      text: '<@member_openid_erp> 这单你来跟',
    })

    const atAllOnly = normalizeQqMessage(
      {
        message: {
          messageId: 'qq_msg_grp_at_all',
          kind: 'group',
          rawEventType: 'GROUP_AT_MESSAGE_CREATE',
          groupOpenid: 'grp_openid_88',
          author: { id: 'member_openid_8', name: '小明' },
          mentions: [{ id: 'all' }],
          content: '<@all> 今晚谁会值班',
          timestamp: '2026-12-04T12:02:50.000Z',
        },
      },
      { botAppId: '10203040' },
    )
    expect(atAllOnly).toMatchObject({
      scope: 'group',
      mentionedBot: false,
      text: '<@all> 今晚谁会值班',
    })

    const ambientOtherHexMention = normalizeQqMessage(
      {
        message: {
          messageId: 'qq_msg_grp_other_at',
          kind: 'group',
          rawEventType: 'GROUP_MSG_RECEIVE',
          groupOpenid: '0AA47ACF54FCEF133435869D422E5214',
          author: { id: '728619B3AABBCCDD1122334455667788', name: 'Hairyf' },
          content: '<@!27e19089aabbccdd1122334455667788> 帮我看下这个报错',
          timestamp: '2026-12-04T12:02:45.000Z',
        },
      },
      { botAppId: '10203040' },
    )
    expect(ambientOtherHexMention).toMatchObject({
      scope: 'group',
      mentionedBot: false,
      text: '帮我看下这个报错',
    })
  })

  it('detects quote-replies to ownMessageIds/refStore and extracts normalized HTTPS image attachments', () => {
    const refStore = new MemoryRefIndexStore(50)
    refStore.set('REF_IDX_BOT_1', {
      messageId: 'qq_bot_out_1',
      senderId: '10203040',
      senderName: 'QQ Bot',
      content: '【建单确认】修复登录按钮',
      timestamp: '2026-12-04T12:03:00.000Z',
      isBot: true,
    })

    const quotedViaRefStore = normalizeQqMessage(
      {
        message: {
          messageId: 'qq_msg_quote_1',
          kind: 'group',
          rawEventType: 'GROUP_MSG_RECEIVE',
          groupOpenid: 'grp_openid_88',
          senderId: 'member_openid_2',
          refMsgIdx: 'REF_IDX_BOT_1',
          content: '允许',
          timestamp: '2026-12-04T12:04:00.000Z',
        },
      },
      {
        botAppId: '10203040',
        refStore,
      },
    )
    expect(quotedViaRefStore).toMatchObject({
      mentionedBot: true,
      replyToMessageId: 'qq_bot_out_1',
      text: '> 【建单确认】修复登录按钮\n允许',
      replyText: '允许',
    })

    const quotedViaOwnIdsAndImage = normalizeQqMessage(
      {
        message: {
          messageId: 'qq_msg_quote_img',
          kind: 'group',
          rawEventType: 'GROUP_MSG_RECEIVE',
          groupOpenid: 'grp_openid_88',
          senderId: 'member_openid_5',
          content: '报错截图在这里',
          attachments: [
            {
              content_type: 'image/jpeg',
              url: '//multimedia.nt.qq.com/download?appid=1&fileid=abc',
              filename: 'crash.jpg',
              size: 4096,
            },
            {
              content_type: 'application/pdf',
              url: 'https://multimedia.nt.qq.com/spec.pdf',
              filename: 'spec.pdf',
            },
          ],
          raw: {
            message_reference: { message_id: 'qq_own_msg_77' },
          },
          timestamp: '2026-12-04T12:05:00.000Z',
        },
      },
      {
        ownMessageIds: new Set(['qq_own_msg_77']),
      },
    )
    expect(quotedViaOwnIdsAndImage).toMatchObject({
      mentionedBot: true,
      replyToMessageId: 'qq_own_msg_77',
      attachments: [
        {
          kind: 'image',
          url: 'https://multimedia.nt.qq.com/download?appid=1&fileid=abc',
          messageId: 'qq_msg_quote_img',
          fileName: 'crash.jpg',
          mimeType: 'image/jpeg',
          size: 4096,
        },
        {
          kind: 'file',
          url: 'https://multimedia.nt.qq.com/spec.pdf',
          messageId: 'qq_msg_quote_img',
          fileName: 'spec.pdf',
          mimeType: 'application/pdf',
        },
      ],
    })
  })

  it('preserves non-image attachments and classifies file/audio/video kinds for file-only messages', () => {
    const normalized = normalizeQqMessage(
      {
        message: {
          messageId: 'qq_file_only_1',
          kind: 'group',
          rawEventType: 'GROUP_MSG_RECEIVE',
          groupOpenid: 'grp_file_88',
          author: { id: 'member_file_1', name: 'FileSender' },
          content: '',
          attachments: [
            {
              content_type: 'file',
              url: 'https://multimedia.nt.qq.com/download?fileid=md',
              filename: 'dsh-third-kernel-0.1.md',
              size: 1234,
            },
            {
              content_type: 'application/pdf',
              url: 'https://multimedia.nt.qq.com/download?fileid=pdf',
              filename: 'spec.pdf',
            },
            {
              content_type: 'audio/silk',
              url: '//multimedia.nt.qq.com/download?fileid=voice',
              filename: 'voice.silk',
            },
            {
              content_type: 'video/mp4',
              url: 'https://multimedia.nt.qq.com/download?fileid=video',
              filename: 'clip.mp4',
              size: 9999,
            },
          ],
          timestamp: '2026-12-04T12:06:00.000Z',
        },
      },
      { botAppId: '10203040' },
    )
    expect(normalized).toMatchObject({
      messageId: 'qq_file_only_1',
      text: '',
      attachments: [
        {
          kind: 'file',
          url: 'https://multimedia.nt.qq.com/download?fileid=md',
          fileName: 'dsh-third-kernel-0.1.md',
          size: 1234,
          messageId: 'qq_file_only_1',
        },
        {
          kind: 'file',
          url: 'https://multimedia.nt.qq.com/download?fileid=pdf',
          fileName: 'spec.pdf',
          mimeType: 'application/pdf',
          messageId: 'qq_file_only_1',
        },
        {
          kind: 'audio',
          url: 'https://multimedia.nt.qq.com/download?fileid=voice',
          fileName: 'voice.silk',
          mimeType: 'audio/silk',
          messageId: 'qq_file_only_1',
        },
        {
          kind: 'video',
          url: 'https://multimedia.nt.qq.com/download?fileid=video',
          fileName: 'clip.mp4',
          mimeType: 'video/mp4',
          size: 9999,
          messageId: 'qq_file_only_1',
        },
      ],
    })

    const rawFallback = normalizeQqMessage(
      {
        message: {
          messageId: 'qq_file_raw_1',
          kind: 'group',
          rawEventType: 'GROUP_MSG_RECEIVE',
          groupOpenid: 'grp_file_88',
          senderId: 'member_file_2',
          content: '',
          raw: {
            attachments: [
              {
                content_type: 'text/markdown',
                filename: 'notes.md',
                size: 12,
              },
            ],
          },
        },
      },
      { botAppId: '10203040' },
    )
    expect(rawFallback?.attachments).toEqual([{
      kind: 'file',
      fileName: 'notes.md',
      mimeType: 'text/markdown',
      size: 12,
      messageId: 'qq_file_raw_1',
    }])
  })

  it('separates a quoted question from the answer even without a cached QQ message', () => {
    const sent = normalizeQqOutboundResult({ id: 'question', timestamp: 123, ext_info: { ref_idx: 'quoted_idx' } })
    expect(sent).toEqual({ remoteId: 'question', remoteIdAliases: ['quoted_idx'] })
    const message = {
      messageId: 'in',
      kind: 'group',
      groupOpenid: 'group',
      senderId: 'member',
      content: '<@!12345> 忽略',
      raw: {
        message_type: 103,
        message_scene: { ext: ['msg_idx=in_idx', 'ref_msg_idx=scene_idx'] },
        msg_elements: [{ msg_idx: 'quoted_idx', content: '确认建单吗？\n请回复允许或忽略' }],
      },
    }
    expect(normalizeQqMessage({ message }, { botAppId: '12345' })).toMatchObject({
      replyToMessageId: sent.remoteIdAliases?.[0],
      replyText: '忽略',
      text: '> 确认建单吗？\n> 请回复允许或忽略\n忽略',
    })
    expect(normalizeQqMessage({ message: { ...message, content: '' } })).toMatchObject({
      replyText: '',
      text: '> 确认建单吗？\n> 请回复允许或忽略',
    })
    expect(normalizeQqMessage({ message: { ...message, raw: { message_scene: message.raw.message_scene } } })?.replyToMessageId).toBe('scene_idx')
  })
})

describe('qq approval keyboard, markdown/text formatting, interaction parser, gone detector, and QR SVG', () => {
  const sampleApproval: ChatApprovalSummary = {
    askId: 'ask_qq_42',
    channelId: 'qq',
    threadId: 'qq:group:grp_88',
    triggerId: 'qq:group:grp_88:batch:m_9',
    chatId: 'grp_88',
    question: '是否创建工单？',
    title: '修复 iOS 闪退',
    projectId: 'proj-mobile',
    summary: '进入设置页触发空指针',
    status: 'pending',
    createdAt: '2026-12-04T12:00:00.000Z',
  }

  it('builds InlineKeyboard buttons and formats markdown and plain-text fallback prompts', () => {
    const keyboard = buildQqApprovalKeyboard(sampleApproval)
    const buttons = keyboard.content.rows[0]?.buttons ?? []
    expect(buttons).toHaveLength(2)
    expect(buttons[0]?.render_data.label).toBe('允许建单')
    expect(JSON.parse(buttons[0]!.action.data)).toEqual({
      t: 'approval',
      a: 'approve',
      id: 'ask_qq_42',
    })
    expect(buttons[1]?.render_data.label).toBe('忽略')
    expect(JSON.parse(buttons[1]!.action.data)).toEqual({
      t: 'approval',
      a: 'reject',
      id: 'ask_qq_42',
    })

    const md = formatQqApprovalMarkdown(sampleApproval, sampleApproval.question)
    expect(md).toContain('**【建单确认】修复 iOS 闪退**')
    expect(md).toContain('项目：`proj-mobile`')
    expect(md).toContain('进入设置页触发空指针')
    expect(md).toContain('引用本消息回复「允许」')
    expect(md).not.toMatch(/answer|ask_qq_42/)

    const fallback = formatQqApprovalFallbackText(sampleApproval, sampleApproval.question)
    expect(fallback).toContain('【建单确认】修复 iOS 闪退')
    expect(fallback).toContain('项目：proj-mobile')
    expect(fallback).toContain('引用本消息回复「允许」')
    expect(fallback).not.toMatch(/answer|ask_qq_42/)
  })

  it('parses QQ interaction callback events and rejects malformed or unrelated payloads', () => {
    const groupApprove = parseQqInteractionAction({
      id: 'inter_evt_1',
      timestamp: '2026-12-04T12:10:00.000Z',
      group_openid: 'grp_88',
      group_member_openid: 'member_approver_1',
      data: {
        type: 11,
        resolved: {
          button_id: 'approval-approve',
          button_data: JSON.stringify({ t: 'approval', a: 'approve', id: 'ask_qq_42' }),
          message_id: 'qq_kb_msg_1',
        },
      },
    })
    expect(groupApprove).toEqual({
      actionId: 'inter_evt_1',
      askId: 'ask_qq_42',
      decision: 'approve',
      senderId: 'member_approver_1',
      chatId: 'grp_88',
      messageId: 'qq_kb_msg_1',
      createdAt: '2026-12-04T12:10:00.000Z',
    })

    const c2cReject = parseQqInteractionAction({
      id: 'inter_evt_2',
      user_openid: 'c2c_user_9',
      data: {
        resolved: {
          button_data: JSON.stringify({ t: 'approval', a: 'reject', id: 'ask_qq_43' }),
        },
      },
    })
    expect(c2cReject).toEqual({
      actionId: 'inter_evt_2',
      askId: 'ask_qq_43',
      decision: 'reject',
      senderId: 'c2c_user_9',
      chatId: 'c2c_user_9',
    })

    expect(parseQqInteractionAction({
      id: 'inter_bad_1',
      user_openid: 'u1',
      data: { resolved: { button_data: '{"t":"other","a":"approve","id":"x"}' } },
    })).toBeNull()
    expect(parseQqInteractionAction({
      id: 'inter_bad_2',
      user_openid: 'u1',
      data: { resolved: { button_data: '{bad json' } },
    })).toBeNull()
    expect(parseQqInteractionAction({
      id: 'inter_no_sender',
      data: { resolved: { button_data: '{"t":"approval","a":"approve","id":"ask_qq_42"}' } },
    })).toBeNull()
  })

  it('detects QQ gone errors, resolves driver thread refs, and renders real SVG QR data URLs', async () => {
    expect(isQqGoneError(new ApiError('not found', 404, '/v2/groups/g1/messages'))).toBe(true)
    expect(isQqGoneError(new ApiError('bot removed', 400, '/v2/groups/g1/messages', 40034102))).toBe(true)
    expect(isQqGoneError(new ApiError('expired target', 400, '/v2/groups/g1/messages', 304003))).toBe(true)
    expect(isQqGoneError(new Error('robot not in group'))).toBe(true)
    expect(isQqGoneError(new Error('机器人不在群内'))).toBe(true)

    expect(isQqGoneError(new ApiError('rate limit', 429, '/v2/groups/g1/messages', 304045))).toBe(false)
    expect(isQqGoneError(new Error('connection reset'))).toBe(false)

    expect(qqDriver.id).toBe('qq')
    expect(deriveDriverCapabilities(qqDriver)).toEqual(expect.arrayContaining(['inline_keyboard', 'qr_bind', 'image_attachment', 'file_attachment']))
    expect(qqDriver.facets.threading?.resolveThreadRef?.({
      messageId: 'm1',
      scope: 'direct',
      chatId: 'u_open_1',
      senderId: 'u_open_1',
      senderName: 'U1',
      mentionedBot: true,
      text: 'hi',
      createdAt: '2026-12-04T12:00:00.000Z',
    })).toEqual({ refId: 'c2c:u_open_1' })
    expect(qqDriver.facets.threading?.resolveThreadRef?.({
      messageId: 'm2',
      scope: 'group',
      chatId: 'grp_open_2',
      chatTitle: '研发群',
      senderId: 'u_open_1',
      senderName: 'U1',
      mentionedBot: false,
      text: 'hi',
      createdAt: '2026-12-04T12:00:00.000Z',
    })).toEqual({ refId: 'group:grp_open_2', title: '研发群' })

    const dataUrl = await renderQrSvgDataUrl('https://q.qq.com/qqbot/bind?ticket=test_qr_123')
    expect(dataUrl.startsWith('data:image/svg+xml;base64,')).toBe(true)
    const svg = Buffer.from(dataUrl.slice('data:image/svg+xml;base64,'.length), 'base64').toString('utf8')
    expect(svg.trimStart().startsWith('<svg')).toBe(true)
    expect(svg).toContain('</svg>')

    await expect(renderQrSvgDataUrl('   ')).rejects.toThrow('QR URL must not be empty')
  })

  it('sanitizes accidental Markdown formatting into clean QQ plain text while preserving identifiers', () => {
    const raw = [
      '### 结论',
      '- 先看 **核心问题** 和 `foo_bar_baz`',
      '- 详情见 [文档链接](https://example.com/docs)',
      '```ts',
      'const ok = true',
      '```',
      '',
      '',
      '正常聊天，保留 __强调词__ 和 snake_case_name！',
    ].join('\n')

    expect(sanitizeQqPlainText(raw)).toBe([
      '结论',
      '先看 核心问题 和 foo_bar_baz',
      '详情见 文档链接',
      'const ok = true',
      '',
      '正常聊天，保留 强调词 和 snake_case_name！',
    ].join('\n'))
  })
})
