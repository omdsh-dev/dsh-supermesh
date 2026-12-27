import type { IncomingMessage, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { ChatCredentials } from '@/channel/chat/types'
import type { ChatApprovalSummary } from '@/types/chat'
import { Buffer } from 'node:buffer'
import { createServer } from 'node:http'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ChannelError } from '@/channel/_shared/error'
import {
  buildFeishuApprovalCard,
  buildFeishuApprovalDecisionCard,
  buildFeishuCardCallbackResponse,
  clearFeishuTokenCache,
  deriveFeishuUuid,
  downloadFeishuAttachment,
  FeishuApiError,
  feishuDriver,
  fetchBotInfo,
  fetchFeishuMessage,
  fetchFeishuMessages,
  flattenFeishuPost,
  getTenantAccessToken,
  isFeishuGoneError,
  normalizeFeishuMessage,
  parseFeishuCardAction,
  replyFeishuMessage,
  sendFeishuMessage,
} from '@/channel/chat/providers/feishu'

const PNG_BYTES = new Uint8Array([
  0x89,
  0x50,
  0x4E,
  0x47,
  0x0D,
  0x0A,
  0x1A,
  0x0A,
  0x00,
  0x00,
  0x00,
  0x0D,
  0x49,
  0x48,
  0x44,
  0x52,
])

interface RecordedApiRequest {
  method: string
  url: string
  authorization: string
  body: Record<string, unknown> | null
}

let feishuServer: Server
let feishuBaseUrl = ''
let tokenIssueCount = 0
let currentValidToken = 't-valid-1'
let failNextInteractiveFormat = false
const recordedRequests: RecordedApiRequest[] = []

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  const chunks: Buffer[] = []
  for await (const chunk of req)
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  if (chunks.length === 0)
    return null
  const text = Buffer.concat(chunks).toString('utf8')
  if (!text.trim())
    return null
  return JSON.parse(text) as Record<string, unknown>
}

beforeAll(async () => {
  feishuServer = createServer(async (req, res) => {
    const method = req.method ?? 'GET'
    const url = req.url ?? '/'
    const authorization = req.headers.authorization ?? ''
    const body = method === 'POST' || method === 'PATCH' || method === 'PUT'
      ? await readJsonBody(req)
      : null

    recordedRequests.push({ method, url, authorization, body })

    if (method === 'POST' && url === '/open-apis/auth/v3/tenant_access_token/internal') {
      if (body?.app_id !== 'cli_a1b2c3d4e5f60718' || body?.app_secret !== 'sec_live_test') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 10003, msg: 'app_id or app_secret invalid' }))
        return
      }
      tokenIssueCount += 1
      currentValidToken = `t-token-${tokenIssueCount}`
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        code: 0,
        msg: 'ok',
        tenant_access_token: currentValidToken,
        expire: 7200,
      }))
      return
    }

    if (url === '/cdn/signed-image.png') {
      res.writeHead(200, {
        'content-type': 'image/png',
        'content-length': String(PNG_BYTES.byteLength),
      })
      res.end(Buffer.from(PNG_BYTES))
      return
    }

    if (authorization !== `Bearer ${currentValidToken}`) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ code: 99991663, msg: 'tenant_access_token expired' }))
      return
    }

    if (method === 'GET' && url === '/open-apis/bot/v3/info') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        code: 0,
        msg: 'ok',
        bot: {
          open_id: 'ou_bot_main',
          app_name: 'Supermesh 飞书机器人',
          avatar_url: 'https://open.feishu.cn/avatar/bot.png',
          activate_status: 2,
        },
      }))
      return
    }

    if (method === 'POST' && url.startsWith('/open-apis/im/v1/messages?receive_id_type=')) {
      if (failNextInteractiveFormat && body?.msg_type === 'interactive') {
        failNextInteractiveFormat = false
        res.writeHead(400, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 230001, msg: 'invalid card format' }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        code: 0,
        msg: 'ok',
        data: {
          message_id: `om_sent_${recordedRequests.length}`,
          chat_id: String(body?.receive_id ?? ''),
        },
      }))
      return
    }

    const replyMatch = /^\/open-apis\/im\/v1\/messages\/([^/]+)\/reply$/.exec(url)
    if (method === 'POST' && replyMatch) {
      const targetMsgId = decodeURIComponent(replyMatch[1]!)
      if (targetMsgId === 'om_recalled') {
        res.writeHead(400, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 230011, msg: 'message has been recalled' }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        code: 0,
        msg: 'ok',
        data: {
          message_id: `om_reply_${recordedRequests.length}`,
          root_id: targetMsgId,
          parent_id: targetMsgId,
          thread_id: 'omt_thread_1',
        },
      }))
      return
    }

    const resourceMatch = /^\/open-apis\/im\/v1\/messages\/([^/]+)\/resources\/([^?]+)\?type=(image|file)$/.exec(url)
    if (method === 'GET' && resourceMatch) {
      const fileKey = decodeURIComponent(resourceMatch[2]!)
      if (resourceMatch[3] === 'file') {
        const fileBytes = Buffer.from('# feishu file\n')
        res.writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-length': String(fileBytes.byteLength),
        })
        res.end(fileBytes)
        return
      }
      if (fileKey === 'img_redirect') {
        res.writeHead(302, { location: `${feishuBaseUrl}/cdn/signed-image.png` })
        res.end()
        return
      }
      res.writeHead(200, {
        'content-type': 'image/png',
        'content-length': String(PNG_BYTES.byteLength),
      })
      res.end(Buffer.from(PNG_BYTES))
      return
    }

    if (method === 'GET' && url.startsWith('/open-apis/im/v1/messages?')) {
      const params = new URL(url, feishuBaseUrl).searchParams
      const containerId = params.get('container_id')
      if (containerId === 'oc_disbanded') {
        res.writeHead(400, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 234001, msg: 'chat dissolved' }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        code: 0,
        msg: 'ok',
        data: {
          items: [
            {
              message_id: 'om_hist_1',
              chat_id: containerId,
              msg_type: 'text',
              create_time: '1764849600000',
              sender: { id: 'ou_alice', sender_type: 'user' },
              body: { content: JSON.stringify({ text: '第一条上下文消息' }) },
            },
            {
              message_id: 'om_hist_2',
              chat_id: containerId,
              root_id: 'om_hist_1',
              parent_id: 'om_hist_1',
              msg_type: 'text',
              create_time: '1764849660000',
              sender: { id: 'ou_bob', sender_type: 'user' },
              body: { content: JSON.stringify({ text: '第二条跟进消息' }) },
            },
          ],
        },
      }))
      return
    }

    const singleMsgMatch = /^\/open-apis\/im\/v1\/messages\/([^/?]+)$/.exec(url)
    if (method === 'GET' && singleMsgMatch) {
      const msgId = decodeURIComponent(singleMsgMatch[1]!)
      if (msgId === 'om_missing') {
        res.writeHead(404, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 230011, msg: 'message not found' }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        code: 0,
        msg: 'ok',
        data: {
          items: [
            {
              message_id: msgId,
              thread_id: 'omt_thread_1',
              msg_type: 'text',
              create_time: '1764849600000',
              sender: { id: 'ou_alice', sender_type: 'user' },
              body: { content: JSON.stringify({ text: '单条消息内容' }) },
            },
          ],
        },
      }))
      return
    }

    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ code: -1, msg: 'unhandled test route' }))
  })

  await new Promise<void>((resolveListen) => {
    feishuServer.listen(0, '127.0.0.1', () => resolveListen())
  })
  const address = feishuServer.address() as AddressInfo
  feishuBaseUrl = `http://127.0.0.1:${address.port}`
})

beforeEach(() => {
  clearFeishuTokenCache()
  tokenIssueCount = 0
  currentValidToken = 't-valid-init'
  failNextInteractiveFormat = false
  recordedRequests.length = 0
})

afterAll(async () => {
  await new Promise<void>((resolveClose) => {
    feishuServer.close(() => resolveClose())
  })
})

describe('feishu rich post flattening and inbound message normalization', () => {
  it('flattens localized Feishu post blocks with mentions, links, code blocks, and embedded images', () => {
    const postContent = JSON.stringify({
      zh_cn: {
        title: '故障播报 @_user_1',
        content: [
          [
            { tag: 'text', text: '请查看 ' },
            { tag: 'a', text: '监控面板', href: 'https://grafana.example.com/d/pay' },
            { tag: 'text', text: ' 并通知 ' },
            { tag: 'at', user_id: 'all' },
          ],
          [
            { tag: 'img', image_key: 'img_v3_post_1' },
            { tag: 'code_block', language: 'ts', text: 'throw new Error("502")' },
          ],
        ],
      },
    })

    const flattened = flattenFeishuPost(
      postContent,
      [{ key: '@_user_1', id: { open_id: 'ou_bot' }, name: 'Supermesh' }],
      'om_post_1',
    )

    expect(flattened.text).toContain('故障播报 @Supermesh')
    expect(flattened.text).toContain('请查看 [监控面板](https://grafana.example.com/d/pay) 并通知 @all')
    expect(flattened.text).toContain('[图片]')
    expect(flattened.text).toContain('```ts\nthrow new Error("502")\n```')
    expect(flattened.imageKeys).toEqual(['img_v3_post_1'])
    expect(flattened.attachments).toEqual([
      { kind: 'image', fileKey: 'img_v3_post_1', messageId: 'om_post_1' },
    ])
  })

  it('normalizes p2p and group messages, @_user_N placeholders, @bot & ownMessageIds quote detection, and image attachments', () => {
    const p2pMsg = normalizeFeishuMessage(
      {
        header: { event_id: 'evt_p2p_1', event_type: 'im.message.receive_v1' },
        event: {
          sender: { sender_id: { open_id: 'ou_user_1' }, sender_type: 'user', name: '张三' },
          message: {
            message_id: 'om_p2p_1',
            chat_id: 'oc_p2p_chat',
            chat_type: 'p2p',
            message_type: 'text',
            create_time: '1764849600000',
            content: JSON.stringify({ text: '你好，帮我查个工单' }),
          },
        },
      },
      { botOpenId: 'ou_bot_main' },
    )
    expect(p2pMsg).toMatchObject({
      eventId: 'evt_p2p_1',
      messageId: 'om_p2p_1',
      scope: 'direct',
      chatId: 'oc_p2p_chat',
      refId: 'dm:oc_p2p_chat',
      senderId: 'ou_user_1',
      senderName: '张三',
      mentionedBot: false,
      text: '你好，帮我查个工单',
    })

    const groupRootMsg = normalizeFeishuMessage(
      {
        header: { event_id: 'evt_grp_1', event_type: 'im.message.receive_v1' },
        event: {
          sender: { sender_id: { open_id: 'ou_user_2' }, sender_type: 'user' },
          message: {
            message_id: 'om_grp_root',
            chat_id: 'oc_grp_1',
            chat_type: 'group',
            message_type: 'text',
            create_time: '1764849600',
            mentions: [
              { key: '@_user_1', id: { open_id: 'ou_bot_main' }, name: 'Supermesh' },
              { key: '@_user_2', id: { open_id: 'ou_other' }, name: '李四' },
            ],
            content: JSON.stringify({ text: '@_user_1 跟 @_user_2 一起看下发布流水线' }),
          },
        },
      },
      { botOpenId: 'ou_bot_main' },
    )
    expect(groupRootMsg).toMatchObject({
      scope: 'group',
      chatId: 'oc_grp_1',
      refId: 'oc_grp_1:om_grp_root',
      mentionedBot: true,
      text: '@Supermesh 跟 @李四 一起看下发布流水线',
    })

    const ownIds = new Set(['om_bot_ask_99'])
    const groupThreadQuote = normalizeFeishuMessage(
      {
        event: {
          sender: { sender_id: { open_id: 'ou_user_3' }, sender_type: 'user', name: '王五' },
          message: {
            message_id: 'om_grp_reply',
            root_id: 'om_thread_root',
            parent_id: 'om_bot_ask_99',
            chat_id: 'oc_grp_1',
            chat_type: 'group',
            message_type: 'text',
            create_time: '1764849660000',
            content: JSON.stringify({ text: '同意' }),
          },
        },
      },
      { botOpenId: 'ou_bot_main', ownMessageIds: ownIds },
    )
    expect(groupThreadQuote).toMatchObject({
      scope: 'group',
      refId: 'oc_grp_1:om_thread_root',
      rootId: 'om_thread_root',
      parentId: 'om_bot_ask_99',
      replyToMessageId: 'om_bot_ask_99',
      mentionedBot: true,
      text: '同意',
    })

    const quoteBotWhileAtOther = normalizeFeishuMessage(
      {
        event: {
          sender: { sender_id: { open_id: 'ou_user_3' }, sender_type: 'user', name: '王五' },
          message: {
            message_id: 'om_grp_reply_at',
            root_id: 'om_thread_root',
            parent_id: 'om_bot_ask_99',
            chat_id: 'oc_grp_1',
            chat_type: 'group',
            message_type: 'text',
            create_time: '1764849660000',
            mentions: [{ key: '@_user_2', id: { open_id: 'ou_other' }, name: '李四' }],
            content: JSON.stringify({ text: '同意 @_user_2' }),
          },
        },
      },
      { botOpenId: 'ou_bot_main', ownMessageIds: ownIds },
    )
    expect(quoteBotWhileAtOther).toMatchObject({
      mentionedBot: false,
      mentionedOthers: true,
      text: '同意 @李四',
    })

    const atAllOnly = normalizeFeishuMessage(
      {
        event: {
          sender: { sender_id: { open_id: 'ou_user_5' }, sender_type: 'user', name: '赵六' },
          message: {
            message_id: 'om_grp_at_all',
            chat_id: 'oc_grp_1',
            chat_type: 'group',
            message_type: 'text',
            create_time: '1764849665000',
            mentions: [{ key: '@_all' }],
            content: JSON.stringify({ text: '@_all 今晚谁值班' }),
          },
        },
      },
      { botOpenId: 'ou_bot_main' },
    )
    expect(atAllOnly).toMatchObject({
      mentionedBot: false,
      text: '@all 今晚谁值班',
    })

    const imageOnly = normalizeFeishuMessage({
      event: {
        sender: { sender_id: { open_id: 'ou_user_4' }, sender_type: 'user' },
        message: {
          message_id: 'om_img_only',
          chat_id: 'oc_grp_1',
          chat_type: 'group',
          message_type: 'image',
          create_time: '1764849700000',
          content: JSON.stringify({ image_key: 'img_v3_screen' }),
        },
      },
    })
    expect(imageOnly).toMatchObject({
      messageId: 'om_img_only',
      mentionedBot: false,
      text: '',
      attachments: [{ kind: 'image', fileKey: 'img_v3_screen', messageId: 'om_img_only' }],
    })

    const systemMsg = normalizeFeishuMessage({
      event: {
        sender: { sender_id: { open_id: 'ou_sys' }, sender_type: 'system' },
        message: {
          message_id: 'om_sys',
          chat_id: 'oc_grp_1',
          chat_type: 'group',
          message_type: 'system',
          content: '{}',
        },
      },
    })
    expect(systemMsg).toBeNull()
  })

  it('normalizes file, audio, and video messages into downloadable attachments', () => {
    const fileMsg = normalizeFeishuMessage({
      event: {
        sender: { sender_id: { open_id: 'ou_user_file' }, sender_type: 'user' },
        message: {
          message_id: 'om_file_1',
          chat_id: 'oc_grp_1',
          chat_type: 'group',
          message_type: 'file',
          create_time: '1764849750000',
          content: JSON.stringify({ file_key: 'file_v3_report', file_name: 'report.md' }),
        },
      },
    })
    expect(fileMsg).toMatchObject({
      messageId: 'om_file_1',
      text: '[文件: report.md]',
      attachments: [{ kind: 'file', fileKey: 'file_v3_report', fileName: 'report.md', messageId: 'om_file_1' }],
    })

    const audioMsg = normalizeFeishuMessage({
      event: {
        sender: { sender_id: { open_id: 'ou_user_file' }, sender_type: 'user' },
        message: {
          message_id: 'om_audio_1',
          chat_id: 'oc_grp_1',
          chat_type: 'group',
          message_type: 'audio',
          create_time: '1764849760000',
          content: JSON.stringify({ file_key: 'file_v3_voice' }),
        },
      },
    })
    expect(audioMsg?.attachments).toEqual([{ kind: 'audio', fileKey: 'file_v3_voice', messageId: 'om_audio_1' }])
  })
})

describe('feishu interactive approval cards, callback action parsing, and gone errors', () => {
  const sampleApproval: ChatApprovalSummary = {
    askId: 'ask_feishu_1',
    channelId: 'feishu',
    threadId: 'feishu:oc_grp_1:om_root_1',
    triggerId: 'feishu:oc_grp_1:om_root_1:batch:om_9',
    chatId: 'oc_grp_1',
    question: '是否创建工单？',
    title: '修复订单重复扣款',
    projectId: 'proj-billing',
    summary: '偶发超时重试未带幂等键',
    status: 'pending',
    createdAt: '2026-12-04T12:00:00.000Z',
  }

  it('builds pending and decided Feishu interactive cards and callback responses', () => {
    const card = buildFeishuApprovalCard(sampleApproval)
    expect(card.header).toEqual({
      title: { tag: 'plain_text', content: '建单确认 · 修复订单重复扣款' },
      template: 'blue',
    })
    expect(card.elements[0]).toMatchObject({
      tag: 'markdown',
      content: expect.stringContaining('**拟建工单：** 修复订单重复扣款'),
    })
    expect(card.elements[2]).toEqual({
      tag: 'action',
      actions: [
        {
          tag: 'button',
          text: { tag: 'plain_text', content: '允许建单' },
          type: 'primary',
          value: { action: 'approve', askId: 'ask_feishu_1', channelId: 'feishu' },
        },
        {
          tag: 'button',
          text: { tag: 'plain_text', content: '忽略' },
          type: 'danger',
          value: { action: 'reject', askId: 'ask_feishu_1', channelId: 'feishu' },
        },
      ],
    })

    const decidedApproved = buildFeishuApprovalDecisionCard(
      { ...sampleApproval, status: 'approved', decidedBy: 'Alice' },
      '已允许建单',
    )
    expect(decidedApproved.header.template).toBe('green')
    expect(decidedApproved.elements.some(el => el.tag === 'action')).toBe(false)

    const decidedRejected = buildFeishuApprovalDecisionCard(
      { ...sampleApproval, status: 'rejected', decidedBy: 'Bob' },
      '已忽略建单请求',
    )
    expect(decidedRejected.header.template).toBe('grey')

    const deniedResp = buildFeishuCardCallbackResponse(
      { askId: 'ask_feishu_1', decision: 'approve', senderId: 'ou_guest' },
      { ok: false, status: 'denied', reason: 'user_not_allowed' },
    )
    expect(deniedResp).toEqual({
      toast: { type: 'error', content: '当前账号无权执行该操作' },
    })
  })

  it('parses both v2 envelope and v1 flat Feishu card action payloads', () => {
    const v2Action = parseFeishuCardAction({
      schema: '2.0',
      header: { event_id: 'evt_card_v2', event_type: 'card.action.trigger' },
      event: {
        operator: { open_id: 'ou_approver', name: 'TechLead' },
        action: {
          tag: 'button',
          value: {
            action: 'approve',
            askId: 'ask_v2_1',
            channelId: 'feishu',
            threadId: 'feishu:oc_1:om_1',
          },
        },
        context: {
          open_message_id: 'om_card_msg_1',
          open_chat_id: 'oc_1',
        },
      },
    })
    expect(v2Action).toEqual({
      actionId: 'evt_card_v2',
      askId: 'ask_v2_1',
      decision: 'approve',
      senderId: 'ou_approver',
      senderName: 'TechLead',
      chatId: 'oc_1',
      messageId: 'om_card_msg_1',
      threadId: 'feishu:oc_1:om_1',
    })

    const v1Action = parseFeishuCardAction({
      open_id: 'ou_v1_user',
      open_message_id: 'om_card_v1',
      open_chat_id: 'oc_v1',
      token: 'tok_v1_action',
      action: {
        value: JSON.stringify({
          action: 'reject',
          askId: 'ask_v1_9',
          channelId: 'feishu',
        }),
      },
    })
    expect(v1Action).toEqual({
      actionId: 'tok_v1_action',
      askId: 'ask_v1_9',
      decision: 'reject',
      senderId: 'ou_v1_user',
      chatId: 'oc_v1',
      messageId: 'om_card_v1',
    })

    expect(parseFeishuCardAction({
      open_id: 'ou_v1_user',
      action: { value: { action: 'approve', askId: 'ask_other', channelId: 'qq' } },
    })).toBeNull()
    expect(parseFeishuCardAction({ action: { value: { action: 'approve', askId: 'ask_no_sender' } } })).toBeNull()
  })

  it('classifies Feishu recalled/withdrawn/dissolved errors as gone', () => {
    expect(isFeishuGoneError(new FeishuApiError('/reply', 230011, 400, 'recalled', 'gone'))).toBe(true)
    expect(isFeishuGoneError(new FeishuApiError('/send', 234001, 400, 'chat dissolved', 'remote_rejected'))).toBe(true)
    expect(isFeishuGoneError(new ChannelError('gone'))).toBe(true)
    expect(isFeishuGoneError({ code: 230002, msg: 'bot not in chat' })).toBe(true)
    expect(isFeishuGoneError(new Error('该消息已撤回'))).toBe(true)

    expect(isFeishuGoneError(new FeishuApiError('/send', 99991663, 401, 'token expired', 'not_logged_in'))).toBe(false)
    expect(isFeishuGoneError(new Error('network socket hang up'))).toBe(false)
  })
})

describe('feishu Open API HTTP client against local node:http server', () => {
  function creds(): ChatCredentials {
    return {
      appId: 'cli_a1b2c3d4e5f60718',
      appSecret: 'sec_live_test',
      domain: feishuBaseUrl,
    }
  }

  it('caches tenant_access_token across concurrent calls and retries once when token expires', async () => {
    const [tokA, tokB] = await Promise.all([
      getTenantAccessToken(creds()),
      getTenantAccessToken(creds()),
    ])
    expect(tokA).toBe('t-token-1')
    expect(tokB).toBe('t-token-1')
    expect(tokenIssueCount).toBe(1)

    const bot1 = await fetchBotInfo(creds())
    expect(bot1).toEqual({
      botId: 'ou_bot_main',
      botName: 'Supermesh 飞书机器人',
      botAvatar: 'https://open.feishu.cn/avatar/bot.png',
    })
    expect(tokenIssueCount).toBe(1)

    currentValidToken = 'server-rotated-token'
    const botAfterRefresh = await feishuDriver.probe(creds())
    expect(botAfterRefresh.botId).toBe('ou_bot_main')
    expect(tokenIssueCount).toBe(2)
  })

  it('sends and replies with deterministic uuid idempotency, keeps ask/approval cards interactive, image download, and message history', async () => {
    const longInboxId = 'feishu:oc_grp_long_identifier_1234567890:batch:om_message_9876543210:inbox:user'
    const derived = deriveFeishuUuid(longInboxId)
    expect(derived.length).toBeLessThanOrEqual(50)
    expect(deriveFeishuUuid(longInboxId)).toBe(derived)

    const dmSent = await sendFeishuMessage(creds(), {
      chatId: 'ou_direct_target',
      msgType: 'text',
      content: { text: '你好' },
      inboxId: longInboxId,
    })
    expect(dmSent.messageId).toMatch(/^om_sent_/)
    const sendReq = recordedRequests.find(r => r.url.startsWith('/open-apis/im/v1/messages?receive_id_type='))
    expect(sendReq?.url).toContain('receive_id_type=open_id')
    expect(sendReq?.body).toMatchObject({
      receive_id: 'ou_direct_target',
      msg_type: 'text',
      uuid: derived,
    })

    const threadReply = await replyFeishuMessage(creds(), {
      messageId: 'om_root_target',
      msgType: 'text',
      content: { text: '话题内回复' },
      replyInThread: true,
      inboxId: 'inbox_short_1',
    })
    expect(threadReply).toMatchObject({
      rootId: 'om_root_target',
      threadId: 'omt_thread_1',
    })
    const replyReq = recordedRequests.find(r => r.url === '/open-apis/im/v1/messages/om_root_target/reply')
    expect(replyReq?.body).toMatchObject({
      reply_in_thread: true,
      uuid: 'inbox_short_1',
    })

    await expect(replyFeishuMessage(creds(), {
      messageId: 'om_recalled',
      msgType: 'text',
      content: { text: '目标已撤回' },
    })).rejects.toSatisfy((err: unknown) => isFeishuGoneError(err))

    failNextInteractiveFormat = true
    recordedRequests.length = 0
    await expect(feishuDriver.send(
      {
        inboxId: 'ask_card_fb_1',
        kind: 'approval',
        scope: 'group',
        chatId: 'oc_grp_1',
        threadId: 'feishu:oc_grp_1:om_1',
        refId: 'oc_grp_1:om_1',
        triggerId: 'feishu:oc_grp_1:om_1:batch:om_2',
        text: '【建单确认】降级纯文本内容',
        rawMessage: '确认建单？',
        approval: {
          askId: 'ask_card_fb_1',
          channelId: 'feishu',
          threadId: 'feishu:oc_grp_1:om_1',
          triggerId: 'feishu:oc_grp_1:om_1:batch:om_2',
          question: '确认建单？',
          status: 'pending',
          createdAt: '2026-12-04T12:00:00.000Z',
        },
      },
      creds(),
    )).rejects.toMatchObject({ feishuCode: 230001 })
    expect(recordedRequests.some(req => req.body?.msg_type === 'text')).toBe(false)

    const directImg = await downloadFeishuAttachment(creds(), 'om_img_1', 'img_direct')
    expect(directImg).toEqual(PNG_BYTES)

    currentValidToken = 'expired-before-redirect-download'
    const redirectedImg = await downloadFeishuAttachment(creds(), 'om_img_2', 'img_redirect')
    expect(redirectedImg).toEqual(PNG_BYTES)

    const fileBytes = new Uint8Array(Buffer.from('# feishu file\n'))
    expect(await downloadFeishuAttachment(creds(), 'om_file_1', 'file_key_1', undefined, 'file')).toEqual(fileBytes)
    expect(recordedRequests.some(r => r.url === '/open-apis/im/v1/messages/om_file_1/resources/file_key_1?type=file')).toBe(true)
    const driverFile = await feishuDriver.facets.media!.download(
      { kind: 'file', fileKey: 'file_key_1', messageId: 'om_file_1', fileName: 'report.md' },
      creds(),
    )
    expect(driverFile).toEqual(fileBytes)

    const listed = await fetchFeishuMessages(creds(), 'omt_thread_1', {
      containerType: 'thread',
      limit: 20,
      sortType: 'ByCreateTimeAsc',
    })
    expect(listed.map(item => item.message_id)).toEqual(['om_hist_1', 'om_hist_2'])

    expect(await fetchFeishuMessages(creds(), 'oc_disbanded')).toEqual([])
    expect(await fetchFeishuMessage(creds(), 'om_missing')).toBeNull()
  })
})
