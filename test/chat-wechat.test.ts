import type { IncomingMessage, WireMessage } from '@wechatbot/wechatbot'
import type { AddressInfo } from 'node:net'
import type { ChatInboundMessage } from '@/channel/chat'
import { Buffer } from 'node:buffer'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MessageItemType, MessageState, MessageType } from '@wechatbot/wechatbot'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createChatChannel,
  extractChatScopeAndId,
  isPrivateChatChannel,
  landChatImages,
  listCollaborativeChatChannelIds,
  normalizeChatConfig,
  registerChatDriver,
} from '@/channel/chat'
import {
  createWechatDriver,
  decodeWechatMediaKey,
  normalizeWechatMessage,
  normalizeWechatWireMessage,
  renderWechatQrSvgDataUrl,
  startWechatQrBind,
  WECHAT_CONTEXT_TOKEN_TTL_MS,
  wechatDriver,
  WechatStateStore,
} from '@/channel/chat/providers/wechat'
import { db } from '@/database'

const PNG_1X1 = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082',
  'hex',
)

const tempDirs: string[] = []
const activeServers: ReturnType<typeof createServer>[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function encryptAes128Ecb(plaintext: Buffer, key: Buffer): Buffer {
  const cipher = createCipheriv('aes-128-ecb', key, null)
  return Buffer.concat([cipher.update(plaintext), cipher.final()])
}

function decryptAes128Ecb(ciphertext: Buffer, key: Buffer): Buffer {
  const decipher = createDecipheriv('aes-128-ecb', key, null)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()])
}

async function startLocalServer(
  handler: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void | Promise<void>,
): Promise<{ baseUrl: string, close: () => Promise<void> }> {
  const server = createServer((req, res) => {
    void Promise.resolve(handler(req, res)).catch((error: unknown) => {
      if (!res.headersSent) {
        res.statusCode = 500
        res.end(error instanceof Error ? error.message : 'server_error')
      }
    })
  })
  activeServers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>(resolve => server.close(() => resolve())),
  }
}

async function readBodyBuffer(req: import('node:http').IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of req)
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  return Buffer.concat(chunks)
}

async function readJsonBody(req: import('node:http').IncomingMessage): Promise<Record<string, unknown>> {
  const buf = await readBodyBuffer(req)
  if (buf.length === 0)
    return {}
  return JSON.parse(buf.toString('utf8')) as Record<string, unknown>
}

async function waitForCondition(check: () => boolean, timeoutMs = 4_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (check())
      return
    await new Promise(resolve => setTimeout(resolve, 25))
  }
  throw new Error('Timed out waiting for condition')
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const srv = activeServers.pop()!
    await new Promise<void>(resolve => srv.close(() => resolve()))
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('wechat inbound message normalization', () => {
  it('normalizes iLink text items, quoted replies, and media attachments into direct ChatInboundMessage', () => {
    const wire: WireMessage = {
      message_id: '9001001',
      from_user_id: 'wxuser_alpha@im.wechat',
      to_user_id: 'wxbot_01@im.bot',
      client_id: 'cli_1',
      create_time_ms: Date.parse('2026-12-06T09:30:00.000Z'),
      message_type: MessageType.USER,
      message_state: MessageState.FINISH,
      context_token: 'ctx_tok_1',
      item_list: [
        {
          type: MessageItemType.TEXT,
          text_item: { text: '请帮我修一下登录页报错' },
          ref_msg: {
            svr_id: '8999999',
            title: '历史报错',
            message_item: {
              type: MessageItemType.TEXT,
              msg_id: '8999999',
              text_item: { text: 'TypeError: token is undefined' },
            },
          },
        },
        {
          type: MessageItemType.IMAGE,
          image_item: {
            media: {
              encrypt_query_param: 'enc_img_param',
              aes_key: Buffer.from('0123456789abcdef').toString('base64'),
              encrypt_type: 1,
            },
            hd_size: 4096,
          },
        },
      ],
    }

    const normalized = normalizeWechatWireMessage(wire)
    expect(normalized).not.toBeNull()
    expect(normalized).toMatchObject({
      messageId: '9001001',
      scope: 'direct',
      chatId: 'wxuser_alpha@im.wechat',
      senderId: 'wxuser_alpha@im.wechat',
      senderName: 'wxuser_alpha@im.wechat',
      mentionedBot: true,
      replyToMessageId: '8999999',
      refId: 'dm:wxuser_alpha@im.wechat',
      createdAt: '2026-12-06T09:30:00.000Z',
    })
    expect(normalized!.text).toBe('> 历史报错: TypeError: token is undefined\n请帮我修一下登录页报错')
    expect(normalized!.attachments).toHaveLength(1)
    expect(normalized!.attachments![0]).toMatchObject({
      kind: 'image',
      messageId: '9001001',
      size: 4096,
    })
    expect(decodeWechatMediaKey(normalized!.attachments![0]!.fileKey)).toEqual({
      media: {
        encrypt_query_param: 'enc_img_param',
        aes_key: Buffer.from('0123456789abcdef').toString('base64'),
        encrypt_type: 1,
      },
    })
  })

  it('uses SDK-resolved quotedMessage text for ID-only quotes and ignores bot echo messages', () => {
    const wire: WireMessage = {
      message_id: '9001002',
      from_user_id: 'wxuser_beta@im.wechat',
      to_user_id: 'wxbot_01@im.bot',
      client_id: 'cli_2',
      create_time_ms: Date.parse('2026-12-06T10:00:00.000Z'),
      message_type: MessageType.USER,
      message_state: MessageState.FINISH,
      context_token: 'ctx_tok_2',
      item_list: [
        {
          type: MessageItemType.TEXT,
          text_item: { text: '就按这个方案改' },
          ref_msg: { svr_id: 'bot_msg_42' },
        },
      ],
    }

    const incoming: IncomingMessage = {
      messageId: '9001002',
      userId: 'wxuser_beta@im.wechat',
      text: '就按这个方案改',
      type: 'text',
      timestamp: new Date('2026-12-06T10:00:00.000Z'),
      images: [],
      voices: [],
      files: [],
      videos: [],
      quotedMessage: {
        messageId: 'bot_msg_42',
        text: '方案 B：仅在登录过期时重扫',
        fromBot: true,
      },
      raw: wire,
      _contextToken: 'ctx_tok_2',
    }

    const normalized = normalizeWechatMessage(incoming)
    expect(normalized?.text).toBe('> 方案 B：仅在登录过期时重扫\n就按这个方案改')
    expect(normalized?.replyToMessageId).toBe('bot_msg_42')

    const botEcho: WireMessage = {
      ...wire,
      message_id: '9001003',
      message_type: MessageType.BOT,
    }
    expect(normalizeWechatWireMessage(botEcho)).toBeNull()
  })

  it('normalizes file items with filename and size for generic attachment landing', () => {
    const wire: WireMessage = {
      message_id: '9001004',
      from_user_id: 'wxuser_gamma@im.wechat',
      to_user_id: 'wxbot_01@im.bot',
      client_id: 'cli_4',
      create_time_ms: Date.parse('2026-12-06T11:00:00.000Z'),
      message_type: MessageType.USER,
      message_state: MessageState.FINISH,
      context_token: 'ctx_tok_4',
      item_list: [
        {
          type: MessageItemType.FILE,
          file_item: {
            media: {
              encrypt_query_param: 'enc_file_param',
              aes_key: Buffer.from('fedcba9876543210').toString('base64'),
              encrypt_type: 1,
            },
            file_name: 'report.md',
            len: '128',
          },
        },
      ],
    }

    const normalized = normalizeWechatWireMessage(wire)
    expect(normalized?.text).toBe('[文件: report.md]')
    expect(normalized?.attachments).toEqual([expect.objectContaining({
      kind: 'file',
      messageId: '9001004',
      fileName: 'report.md',
      size: 128,
    })])
    expect(decodeWechatMediaKey(normalized?.attachments?.[0]?.fileKey)).toEqual({
      media: {
        encrypt_query_param: 'enc_file_param',
        aes_key: Buffer.from('fedcba9876543210').toString('base64'),
        encrypt_type: 1,
      },
    })
  })
})

describe('wechat state persistence: cursor advancement, 24h context_token TTL, and relogin dedupe', () => {
  it('persists cursor advancement and enforces 24-hour context_token expiry across store reloads', async () => {
    const stateDir = makeTempDir('supermesh-wx-state-')
    let clockMs = Date.parse('2026-12-06T08:00:00.000Z')

    const storeA = new WechatStateStore({ stateDir, now: () => clockMs })
    await storeA.load()
    await storeA.prepareForAccount('bot_acc_1@im.bot')
    await storeA.advanceCursor('cursor_v1')
    await storeA.setContextToken('user_1@im.wechat', 'ctx_token_fresh')
    await storeA.markDelivered('msg_delivered_1')
    await storeA.flush()

    const persistedRaw = readFileSync(storeA.filePath, 'utf8')
    expect(persistedRaw).toContain('cursor_v1')
    expect(persistedRaw).toContain('ctx_token_fresh')

    const storeB = new WechatStateStore({ stateDir, now: () => clockMs })
    await storeB.load()
    expect(storeB.getCursor()).toBe('cursor_v1')
    expect(storeB.getContextToken('user_1@im.wechat')).toBe('ctx_token_fresh')
    expect(storeB.hasDelivered('msg_delivered_1')).toBe(true)

    clockMs += WECHAT_CONTEXT_TOKEN_TTL_MS - 1_000
    expect(storeB.getContextToken('user_1@im.wechat')).toBe('ctx_token_fresh')

    clockMs += 1_000
    expect(storeB.getContextToken('user_1@im.wechat')).toBeUndefined()

    const pruned = await storeB.pruneExpiredContextTokens()
    expect(pruned).toEqual(['user_1@im.wechat'])
    expect(storeB.getContextTokenEntry('user_1@im.wechat')).toBeUndefined()
  })

  it('keeps deliveredMessageIds across resetForRelogin while clearing cursor and never writes credentials to disk', async () => {
    const stateDir = makeTempDir('supermesh-wx-relogin-')
    const store = new WechatStateStore({ stateDir })
    await store.load()
    await store.advanceCursor('cursor_before_expire')
    await store.markDelivered('msg_100')

    const sdkStorage = store.createSdkStorage({
      token: 'super_secret_bot_token_should_never_hit_disk',
      baseUrl: 'https://ilinkai.weixin.qq.com',
      accountId: 'bot_acc_1@im.bot',
      userId: 'owner@im.wechat',
      savedAt: '2026-12-06T08:00:00.000Z',
    })
    await sdkStorage.set('cursor', 'cursor_v2')
    await store.resetForRelogin()
    await store.flush()

    const diskContent = readFileSync(store.filePath, 'utf8')
    expect(diskContent).not.toContain('super_secret_bot_token_should_never_hit_disk')
    expect(store.getCursor()).toBe('')
    expect(store.hasDelivered('msg_100')).toBe(true)
  })
})

describe('wechat driver end-to-end against local iLink HTTP server (zero mocks)', () => {
  it('advances poll cursor, handles ret=-14 relogin without redelivering old messages, and sends/enforces 24h context_token', async () => {
    const stateDir = makeTempDir('supermesh-wx-driver-')
    let clockMs = Date.parse('2026-12-06T12:00:00.000Z')

    const observedCursors: string[] = []
    const sentPayloads: Record<string, unknown>[] = []
    let phase: 'first_poll' | 'expire_session' | 'after_relogin_replay' | 'idle' = 'first_poll'

    const server = await startLocalServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      const body = await readJsonBody(req)
      res.setHeader('Content-Type', 'application/json')

      if (url.pathname === '/ilink/bot/msg/notifystart' || url.pathname === '/ilink/bot/msg/notifystop') {
        res.end(JSON.stringify({ ret: 0 }))
        return
      }

      if (url.pathname === '/ilink/bot/getconfig') {
        res.end(JSON.stringify({ ret: 0, typing_ticket: 'ticket_1' }))
        return
      }

      if (url.pathname === '/ilink/bot/sendtyping') {
        res.end(JSON.stringify({ ret: 0 }))
        return
      }

      if (url.pathname === '/ilink/bot/sendmessage') {
        sentPayloads.push(body)
        res.end(JSON.stringify({ ret: 0, message_id: '777001' }))
        return
      }

      if (url.pathname === '/ilink/bot/getupdates') {
        const cursor = typeof body.get_updates_buf === 'string' ? body.get_updates_buf : ''
        observedCursors.push(cursor)

        if (phase === 'first_poll') {
          phase = 'expire_session'
          res.end(JSON.stringify({
            ret: 0,
            get_updates_buf: 'buf_step_1',
            msgs: [
              {
                message_id: 'msg_1',
                from_user_id: 'owner@im.wechat',
                to_user_id: 'bot_1@im.bot',
                client_id: 'c_1',
                create_time_ms: clockMs,
                message_type: MessageType.USER,
                message_state: MessageState.FINISH,
                context_token: 'ctx_owner_v1',
                item_list: [{ type: MessageItemType.TEXT, text_item: { text: '第一条消息' } }],
              },
            ],
          }))
          return
        }

        if (phase === 'expire_session') {
          phase = 'after_relogin_replay'
          res.end(JSON.stringify({
            ret: -14,
            errcode: -14,
            errmsg: 'session expired',
            msgs: [],
            get_updates_buf: '',
          }))
          return
        }

        if (phase === 'after_relogin_replay') {
          phase = 'idle'
          res.end(JSON.stringify({
            ret: 0,
            get_updates_buf: 'buf_step_2',
            msgs: [
              {
                message_id: 'msg_1',
                from_user_id: 'owner@im.wechat',
                to_user_id: 'bot_1@im.bot',
                client_id: 'c_1',
                create_time_ms: clockMs,
                message_type: MessageType.USER,
                message_state: MessageState.FINISH,
                context_token: 'ctx_owner_v1',
                item_list: [{ type: MessageItemType.TEXT, text_item: { text: '第一条消息' } }],
              },
              {
                message_id: 'msg_2',
                from_user_id: 'owner@im.wechat',
                to_user_id: 'bot_1@im.bot',
                client_id: 'c_2',
                create_time_ms: clockMs + 5_000,
                message_type: MessageType.USER,
                message_state: MessageState.FINISH,
                context_token: 'ctx_owner_v2',
                item_list: [{ type: MessageItemType.TEXT, text_item: { text: '重登后的新消息' } }],
              },
            ],
          }))
          return
        }

        await new Promise(resolve => setTimeout(resolve, 100))
        res.end(JSON.stringify({ ret: 0, msgs: [], get_updates_buf: cursor }))
        return
      }

      res.statusCode = 404
      res.end(JSON.stringify({ ret: -1 }))
    })

    const driver = createWechatDriver({
      stateDir,
      now: () => clockMs,
    })

    const received: ChatInboundMessage[] = []
    const statuses: string[] = []

    const handle1 = await driver.connect(
      { appId: 'bot_1@im.bot', appSecret: 'token_v1', domain: server.baseUrl },
      {
        onMessage: async (msg) => {
          received.push(msg)
        },
        onInteraction: async () => ({ ok: true, status: 'approved' }),
        onStatusChange: (status) => {
          statuses.push(`${status.status}:${status.lastError ?? ''}`)
        },
      },
    )

    await waitForCondition(() => statuses.some(item => item.startsWith('error:') && item.includes('ret=-14')))
    await handle1.stop()

    expect(received.map(item => item.messageId)).toEqual(['msg_1'])
    expect(observedCursors[0]).toBe('')
    expect(observedCursors[1]).toBe('buf_step_1')
    expect(driver.stateStore.getCursor()).toBe('')

    const handle2 = await driver.connect(
      { appId: 'bot_1@im.bot', appSecret: 'token_v2', domain: server.baseUrl },
      {
        onMessage: async (msg) => {
          received.push(msg)
        },
        onInteraction: async () => ({ ok: true, status: 'approved' }),
        onStatusChange: () => {},
      },
    )

    await waitForCondition(() => received.length === 2 && driver.stateStore.getCursor() === 'buf_step_2')
    expect(received.map(item => item.messageId)).toEqual(['msg_1', 'msg_2'])
    expect(driver.stateStore.getCursor()).toBe('buf_step_2')

    const sendRes = await handle2.send!({
      inboxId: 'in_1',
      kind: 'notice',
      scope: 'direct',
      chatId: 'owner@im.wechat',
      threadId: 'wechat:dm:owner@im.wechat',
      refId: 'dm:owner@im.wechat',
      triggerId: 'wechat:dm:owner@im.wechat:msg:msg_2',
      text: '收到，已开始处理',
      rawMessage: '收到，已开始处理',
    })
    expect(sendRes.remoteId).toBe('777001')
    expect(sentPayloads).toHaveLength(1)
    expect((sentPayloads[0]!.msg as Record<string, unknown>).context_token).toBe('ctx_owner_v2')

    clockMs += WECHAT_CONTEXT_TOKEN_TTL_MS + 1_000
    await expect(handle2.send!({
      inboxId: 'in_2',
      kind: 'notice',
      scope: 'direct',
      chatId: 'owner@im.wechat',
      threadId: 'wechat:dm:owner@im.wechat',
      refId: 'dm:owner@im.wechat',
      triggerId: 'wechat:dm:owner@im.wechat:msg:msg_2',
      text: '超时推送',
      rawMessage: '超时推送',
    })).rejects.toThrow(/wechat_context_token_expired/)

    await handle2.stop()
    await server.close()
  })

  it('decrypts AES-128-ECB CDN image attachments to uploadDir and uploads encrypted media via getuploadurl', async () => {
    const stateDir = makeTempDir('supermesh-wx-media-state-')
    const uploadDir = makeTempDir('supermesh-wx-media-out-')
    const downloadKey = randomBytes(16)
    const encryptedPng = encryptAes128Ecb(PNG_1X1, downloadKey)
    let uploadedCiphertext: Buffer | null = null
    let lastUploadAesHex: string | null = null

    const server = await startLocalServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')

      if (url.pathname === '/cdn/download') {
        res.statusCode = 200
        res.end(encryptedPng)
        return
      }

      if (url.pathname === '/cdn/upload' && req.method === 'POST') {
        uploadedCiphertext = await readBodyBuffer(req)
        res.statusCode = 200
        res.setHeader('x-encrypted-param', 'uploaded_enc_param_1')
        res.end()
        return
      }

      if (url.pathname === '/ilink/bot/getuploadurl') {
        const body = await readJsonBody(req)
        lastUploadAesHex = typeof body.aeskey === 'string' ? body.aeskey : null
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({
          upload_param: 'unused_param',
          upload_full_url: `${server.baseUrl}/cdn/upload`,
        }))
        return
      }

      res.statusCode = 404
      res.end()
    })

    const driver = createWechatDriver({ stateDir })
    const creds = { appId: 'bot_media@im.bot', appSecret: 'tok_media', domain: server.baseUrl }

    const wireWithImage: WireMessage = {
      message_id: 'img_msg_1',
      from_user_id: 'owner@im.wechat',
      to_user_id: 'bot_media@im.bot',
      client_id: 'c_img',
      create_time_ms: Date.now(),
      message_type: MessageType.USER,
      message_state: MessageState.FINISH,
      context_token: 'ctx_img',
      item_list: [
        {
          type: MessageItemType.IMAGE,
          image_item: {
            media: {
              encrypt_query_param: 'p_img',
              aes_key: downloadKey.toString('base64'),
              full_url: `${server.baseUrl}/cdn/download`,
            },
          },
        },
      ],
    }

    const normalized = normalizeWechatWireMessage(wireWithImage)!
    const landed = await landChatImages({
      channelId: 'wechat',
      attachments: normalized.attachments!,
      uploadDir,
      downloadAttachment: (att, sig) => driver.facets.media!.download(att, creds, sig),
    })

    expect(landed).toHaveLength(1)
    expect(landed[0]!.mimeType).toBe('image/png')
    expect(readFileSync(landed[0]!.localPath)).toEqual(PNG_1X1)

    const uploadResult = await driver.uploadMedia(
      {
        data: PNG_1X1,
        userId: 'owner@im.wechat',
        mediaType: 1,
      },
      creds,
    )
    expect(uploadResult.media.encrypt_query_param).toBe('uploaded_enc_param_1')
    expect(uploadedCiphertext).not.toBeNull()
    expect(lastUploadAesHex).toMatch(/^[0-9a-f]{32}$/)
    const decryptedBack = decryptAes128Ecb(uploadedCiphertext!, Buffer.from(lastUploadAesHex!, 'hex'))
    expect(decryptedBack).toEqual(PNG_1X1)

    await server.close()
  })

  it('completes QR login flow (qr -> scanned -> confirmed) and renders valid SVG QR data URL', async () => {
    const svgUrl = await renderWechatQrSvgDataUrl('https://liteapp.weixin.qq.com/q/test_qr')
    expect(svgUrl.startsWith('data:image/svg+xml;base64,')).toBe(true)
    const decodedSvg = Buffer.from(svgUrl.slice('data:image/svg+xml;base64,'.length), 'base64').toString('utf8')
    expect(decodedSvg.trimStart().startsWith('<svg')).toBe(true)

    let pollCount = 0
    const server = await startLocalServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      res.setHeader('Content-Type', 'application/json')

      if (url.pathname.startsWith('/ilink/bot/get_bot_qrcode')) {
        res.end(JSON.stringify({
          qrcode: 'qr_token_123',
          qrcode_img_content: 'https://liteapp.weixin.qq.com/q/qr_token_123',
        }))
        return
      }

      if (url.pathname.startsWith('/ilink/bot/get_qrcode_status')) {
        pollCount += 1
        if (pollCount === 1) {
          res.end(JSON.stringify({ status: 'scaned' }))
          return
        }
        res.end(JSON.stringify({
          status: 'confirmed',
          bot_token: 'bot_tok_confirmed',
          ilink_bot_id: 'bot_confirmed@im.bot',
          ilink_user_id: 'owner_confirmed@im.wechat',
          baseurl: server.baseUrl,
        }))
        return
      }

      res.statusCode = 404
      res.end()
    })

    const events: string[] = []
    const confirmed = await new Promise<{ accountId: string, token: string, userId: string }>((resolve, reject) => {
      startWechatQrBind(
        {
          onQr: ({ qrUrl, qrCodeDataUrl }) => {
            expect(qrUrl).toBe('https://liteapp.weixin.qq.com/q/qr_token_123')
            expect(qrCodeDataUrl.startsWith('data:image/svg+xml;base64,')).toBe(true)
            events.push('qr')
          },
          onScanned: () => {
            events.push('scanned')
          },
          onSuccess: creds => resolve(creds),
          onFailure: err => reject(err),
        },
        { baseUrl: server.baseUrl },
      )
    })

    expect(events).toEqual(['qr', 'scanned'])
    expect(confirmed).toMatchObject({
      accountId: 'bot_confirmed@im.bot',
      token: 'bot_tok_confirmed',
      userId: 'owner_confirmed@im.wechat',
    })
    await server.close()
  })
})

describe('private wechat channel bypasses allowlist/denylist and stays out of collaborative group channels', () => {
  it('excludes wechat from collaborative channel list and accepts private DMs regardless of access lists or directEnabled', async () => {
    registerChatDriver(wechatDriver)
    await db
      .insertInto('channel')
      .values({ id: 'wechat', name: '微信', enabled: 1, host: null, createdAt: new Date().toISOString() })
      .onConflict(oc => oc.column('id').doNothing())
      .execute()

    expect(isPrivateChatChannel('wechat')).toBe(true)
    expect(listCollaborativeChatChannelIds()).not.toContain('wechat')
    expect(extractChatScopeAndId('wechat', 'dm:owner@im.wechat')).toEqual({
      scope: 'direct',
      chatId: 'owner@im.wechat',
    })

    const restrictiveConfig = normalizeChatConfig({
      directEnabled: false,
      passiveGroupEnabled: true,
      access: {
        allowUsers: ['someone_else'],
        denyUsers: ['owner_private@im.wechat'],
      },
    })

    const instance = createChatChannel(wechatDriver, {
      loadCredentials: async () => ({ appId: 'bot_1@im.bot', appSecret: 'tok_1' }),
      loadConfig: async () => restrictiveConfig,
      isEnabled: async () => true,
      wakeInbox: async () => {},
    })

    const messageId = `wx_private_msg_${Date.now()}`
    const outcome = await instance.handleInbound({
      messageId,
      scope: 'direct',
      chatId: 'owner_private@im.wechat',
      senderId: 'owner_private@im.wechat',
      senderName: 'owner_private@im.wechat',
      mentionedBot: true,
      text: '帮我看下今天的构建',
      refId: 'dm:owner_private@im.wechat',
      createdAt: '2026-12-06T15:00:00.000Z',
    })

    expect(outcome.action).toBe('triggered')
    expect(outcome.threadId).toBe('wechat:dm:owner_private@im.wechat')
    expect(await db.sourceState.find('wechat', 'admission:last_drop')).toBeUndefined()

    const groupIgnored = await instance.handleInbound({
      messageId: `wx_unexpected_group_${Date.now()}`,
      scope: 'group',
      chatId: 'grp_x',
      senderId: 'owner_private@im.wechat',
      senderName: 'owner_private@im.wechat',
      mentionedBot: true,
      text: '群消息',
      createdAt: '2026-12-06T15:01:00.000Z',
    })
    expect(groupIgnored).toEqual({ action: 'ignored', reason: 'group_unsupported' })
    expect(await instance.tickPassiveFlush()).toEqual([])
  })
})
