import type { AddressInfo } from 'node:net'
import { createServer } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { createChatChannel } from '@/channel/chat/adapter'
import { passiveBufferKeyForMessage } from '@/channel/chat/buffer'
import { normalizeChatConfig } from '@/channel/chat/config'
import {
  clearFeishuTokenCache,
  fetchFeishuChatInfo,
  fetchFeishuChats,
  replyFeishuMessageSafe,
} from '@/channel/chat/providers/feishu/api'
import { feishuDriver } from '@/channel/chat/providers/feishu/driver'
import { normalizeFeishuMessage } from '@/channel/chat/providers/feishu/normalize'
import { db } from '@/database'

let cleanups: (() => Promise<void>)[] = []

afterEach(async () => {
  clearFeishuTokenCache()
  for (const fn of cleanups.reverse())
    await fn()
  cleanups = []
})

async function startFeishuStubServer(handler: (req: {
  method: string
  url: string
  body: Record<string, unknown>
}) => { status?: number, body: unknown }) {
  const requests: Array<{ method: string, url: string, body: Record<string, unknown> }> = []
  const server = createServer((req, res) => {
    let raw = ''
    req.on('data', chunk => raw += String(chunk))
    req.on('end', () => {
      let body: Record<string, unknown> = {}
      if (raw) {
        try {
          body = JSON.parse(raw) as Record<string, unknown>
        }
        catch {}
      }
      const record = { method: req.method ?? 'GET', url: req.url ?? '/', body }
      requests.push(record)
      if (record.url.includes('/open-apis/auth/v3/tenant_access_token/internal')) {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 0, tenant_access_token: 'tok-test', expire: 7200 }))
        return
      }
      const reply = handler(record)
      res.writeHead(reply.status ?? 200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(reply.body))
    })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()))
  const port = (server.address() as AddressInfo).port
  cleanups.push(async () => {
    await new Promise<void>(resolve => server.close(() => resolve()))
  })
  return {
    domain: `http://127.0.0.1:${port}`,
    requests,
  }
}

describe('feishu topic group adaptation', () => {
  it('normalizes topic_group root and reply events onto the same thread ref with chatMode=topic', () => {
    const rootEvent = {
      header: { event_id: 'evt_1', event_type: 'im.message.receive_v1' },
      event: {
        sender: { sender_id: { open_id: 'ou_alice' }, sender_type: 'user' },
        message: {
          message_id: 'om_topic_root_1',
          chat_id: 'oc_topic_chat_1',
          chat_type: 'topic_group',
          thread_id: 'omt_topic_1',
          message_type: 'text',
          content: JSON.stringify({ text: '@_user_1 帮我排查登录问题' }),
          mentions: [{ key: '@_user_1', id: { open_id: 'ou_bot' }, name: 'Bot' }],
          create_time: '1735459200000',
        },
      },
    }
    const replyEvent = {
      header: { event_id: 'evt_2', event_type: 'im.message.receive_v1' },
      event: {
        sender: { sender_id: { open_id: 'ou_bob' }, sender_type: 'user' },
        message: {
          message_id: 'om_topic_reply_2',
          root_id: 'om_topic_root_1',
          parent_id: 'om_topic_root_1',
          chat_id: 'oc_topic_chat_1',
          chat_type: 'topic_group',
          thread_id: 'omt_topic_1',
          message_type: 'text',
          content: JSON.stringify({ text: '我补充一下日志' }),
          create_time: '1735459210000',
        },
      },
    }

    const first = normalizeFeishuMessage(rootEvent, { botOpenId: 'ou_bot' })
    const second = normalizeFeishuMessage(replyEvent, { botOpenId: 'ou_bot' })

    expect(first?.scope).toBe('group')
    expect(first?.chatMode).toBe('topic')
    expect(first?.platformThreadId).toBe('omt_topic_1')
    expect(first?.refId).toBe('oc_topic_chat_1:om_topic_root_1')

    expect(second?.scope).toBe('group')
    expect(second?.chatMode).toBe('topic')
    expect(second?.platformThreadId).toBe('omt_topic_1')
    expect(second?.rootId).toBe('om_topic_root_1')
    expect(second?.refId).toBe('oc_topic_chat_1:om_topic_root_1')
  })

  it('auto-detects topic mode when chat_type is group and top-level message already carries thread_id', () => {
    const event = {
      header: { event_id: 'evt_3', event_type: 'im.message.receive_v1' },
      event: {
        sender: { sender_id: { open_id: 'ou_alice' }, sender_type: 'user' },
        message: {
          message_id: 'om_top_thread_1',
          chat_id: 'oc_topic_chat_2',
          chat_type: 'group',
          thread_id: 'omt_top_2',
          message_type: 'text',
          content: JSON.stringify({ text: '新话题讨论' }),
          create_time: '1735459200000',
        },
      },
    }
    const normalized = normalizeFeishuMessage(event, { botOpenId: 'ou_bot' })
    expect(normalized?.chatMode).toBe('topic')
    expect(normalized?.platformThreadId).toBe('omt_top_2')
    expect(passiveBufferKeyForMessage(normalized!)).toEqual({
      bufferKey: 'oc_topic_chat_2::topic:om_top_thread_1',
      topicKey: 'om_top_thread_1',
    })
  })

  it('falls back to reply_in_thread=false on Feishu 230071 and retries fallbackRootId on gone nested target', async () => {
    const stub = await startFeishuStubServer((req) => {
      if (req.url.includes('/messages/om_flat/reply')) {
        if (req.body.reply_in_thread === true)
          return { body: { code: 230071, msg: 'The group to which the message belongs does not support reply in thread' } }
        return { body: { code: 0, data: { message_id: 'om_sent_flat', chat_id: 'oc_normal' } } }
      }
      if (req.url.includes('/messages/om_deleted_reply/reply'))
        return { body: { code: 230011, msg: 'message has been withdrawn' } }
      if (req.url.includes('/messages/om_topic_root/reply'))
        return { body: { code: 0, data: { message_id: 'om_sent_root', root_id: 'om_topic_root', thread_id: 'omt_1' } } }
      return { body: { code: 0, data: {} } }
    })

    const creds = { appId: 'cli_0123456789abcdef', appSecret: 'sec', domain: stub.domain }
    const flatRes = await replyFeishuMessageSafe(creds, {
      messageId: 'om_flat',
      msgType: 'text',
      content: { text: 'hello' },
      replyInThread: true,
      inboxId: 'inb_1',
    })
    expect(flatRes.messageId).toBe('om_sent_flat')
    const flatCalls = stub.requests.filter(r => r.url.includes('/messages/om_flat/reply'))
    expect(flatCalls).toHaveLength(2)
    expect(flatCalls[0]?.body.reply_in_thread).toBe(true)
    expect(flatCalls[1]?.body.reply_in_thread).toBe(false)

    const rootRes = await replyFeishuMessageSafe(creds, {
      messageId: 'om_deleted_reply',
      fallbackRootId: 'om_topic_root',
      msgType: 'text',
      content: { text: 'hello topic' },
      replyInThread: true,
      inboxId: 'inb_2',
    })
    expect(rootRes.messageId).toBe('om_sent_root')
    expect(rootRes.threadId).toBe('omt_1')
  })

  it('parses chat_mode=topic from chat info / list APIs and fetches around-history from thread container', async () => {
    const stub = await startFeishuStubServer((req) => {
      if (req.url.startsWith('/open-apis/im/v1/chats/oc_t1'))
        return { body: { code: 0, data: { name: '研发话题群', chat_mode: 'topic', group_message_type: 'thread' } } }
      if (req.url.startsWith('/open-apis/im/v1/chats?')) {
        return {
          body: {
            code: 0,
            data: {
              items: [
                { chat_id: 'oc_t1', name: '研发话题群', chat_mode: 'topic' },
                { chat_id: 'oc_g1', name: '普通协作群', chat_mode: 'group' },
              ],
              has_more: false,
            },
          },
        }
      }
      if (req.url.startsWith('/open-apis/im/v1/messages?') && req.url.includes('container_id_type=thread')) {
        return {
          body: {
            code: 0,
            data: {
              items: [
                {
                  message_id: 'om_root',
                  thread_id: 'omt_99',
                  msg_type: 'text',
                  create_time: '1735459200000',
                  sender: { id: 'ou_alice', sender_type: 'user' },
                  body: { content: JSON.stringify({ text: '话题首帖' }) },
                },
                {
                  message_id: 'om_r2',
                  root_id: 'om_root',
                  parent_id: 'om_root',
                  thread_id: 'omt_99',
                  msg_type: 'text',
                  create_time: '1735459210000',
                  sender: { id: 'ou_bob', sender_type: 'user' },
                  body: { content: JSON.stringify({ text: '话题内回复' }) },
                },
              ],
            },
          },
        }
      }
      return { body: { code: 0, data: { items: [] } } }
    })

    const creds = { appId: 'cli_0123456789abcdef', appSecret: 'sec', domain: stub.domain }
    const info = await fetchFeishuChatInfo(creds, 'oc_t1')
    expect(info).toEqual({ chatId: 'oc_t1', name: '研发话题群', chatMode: 'topic' })

    const list = await fetchFeishuChats(creds)
    expect(list).toEqual([
      { chatId: 'oc_t1', name: '研发话题群', chatMode: 'topic' },
      { chatId: 'oc_g1', name: '普通协作群', chatMode: 'group' },
    ])

    const history = await feishuDriver.facets.history!.fetch({
      mode: 'around',
      scope: 'group',
      chatId: 'oc_t1',
      threadId: 'feishu:oc_t1:om_root',
      refId: 'oc_t1:om_root',
      messageId: 'om_r2',
      rootId: 'om_root',
      platformThreadId: 'omt_99',
      limit: 20,
    }, creds)
    expect(history.map(item => item.text)).toEqual(['话题首帖', '话题内回复'])
    expect(stub.requests.some(r => r.url.includes('container_id_type=thread') && r.url.includes('container_id=omt_99'))).toBe(true)
  })

  it('isolates passive group buffers across concurrent topics in the same Feishu topic group', async () => {
    if (!(await db.channel.findById('feishu')))
      await db.channel.saveConfiguration('feishu', '飞书', null, true, { commitName: '', commitEmail: '' })

    const config = normalizeChatConfig({
      access: { allowUsers: ['ou_admin'] },
      groupListenMode: 'all',
      passiveGroupEnabled: true,
      passiveMessageCount: 2,
      passiveIntervalSeconds: 300,
      observer: { enabled: false, quietSeconds: 0 },
    })

    const channel = createChatChannel(feishuDriver, {
      loadCredentials: async () => null,
      loadConfig: async () => config,
      isEnabled: async () => true,
    })

    const resA1 = await channel.handleInbound({
      messageId: 'om_a1',
      scope: 'group',
      chatId: 'oc_topic_shared',
      chatMode: 'topic',
      chatTitle: '研发话题群',
      senderId: 'ou_admin',
      senderName: 'Alice',
      mentionedBot: false,
      platformThreadId: 'omt_a',
      text: '话题 A 第一条',
      createdAt: '2026-12-29T01:00:00.000Z',
    })
    expect(resA1.action).toBe('buffered')

    const resB1 = await channel.handleInbound({
      messageId: 'om_b1',
      scope: 'group',
      chatId: 'oc_topic_shared',
      chatMode: 'topic',
      chatTitle: '研发话题群',
      senderId: 'ou_admin',
      senderName: 'Bob',
      mentionedBot: false,
      platformThreadId: 'omt_b',
      text: '话题 B 第一条',
      createdAt: '2026-12-29T01:00:05.000Z',
    })
    // Topic B must NOT combine with Topic A to trigger early!
    expect(resB1.action).toBe('buffered')

    const resA2 = await channel.handleInbound({
      messageId: 'om_a2',
      scope: 'group',
      chatId: 'oc_topic_shared',
      chatMode: 'topic',
      chatTitle: '研发话题群',
      senderId: 'ou_admin',
      senderName: 'Alice',
      mentionedBot: false,
      rootId: 'om_a1',
      parentId: 'om_a1',
      platformThreadId: 'omt_a',
      text: '话题 A 第二条',
      createdAt: '2026-12-29T01:00:10.000Z',
    })
    expect(resA2.action).toBe('triggered')
    expect(resA2.threadId).toBe('feishu:oc_topic_shared:om_a1')

    const triggerA = await db.trigger.findById(resA2.triggerId!)
    expect(triggerA?.text).toContain('话题 A 第一条')
    expect(triggerA?.text).toContain('话题 A 第二条')
    expect(triggerA?.text).not.toContain('话题 B 第一条')

    // Topic B's second message still triggers cleanly on Topic B's own thread
    const resB2 = await channel.handleInbound({
      messageId: 'om_b2',
      scope: 'group',
      chatId: 'oc_topic_shared',
      chatMode: 'topic',
      chatTitle: '研发话题群',
      senderId: 'ou_admin',
      senderName: 'Bob',
      mentionedBot: false,
      rootId: 'om_b1',
      parentId: 'om_b1',
      platformThreadId: 'omt_b',
      text: '话题 B 第二条',
      createdAt: '2026-12-29T01:00:15.000Z',
    })
    expect(resB2.action).toBe('triggered')
    expect(resB2.threadId).toBe('feishu:oc_topic_shared:om_b1')
  })
})
