import type { IncomingMessage, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { ChatOutboundRequest, ChatResultCardData } from '@/channel/chat/types'
import type { DeliveryPackage } from '@/service/deliverable.types'
import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { rm, truncate, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { H3 } from 'h3'
import { afterAll, afterEach, describe, expect, it } from 'vitest'

const tempRoot = resolve(process.cwd(), '.temp')
mkdirSync(tempRoot, { recursive: true })
const sandboxRoot = mkdtempSync(join(tempRoot, 'deliverable-video-test-'))
const previousDshHome = process.env.DSH_HOME
const previousQqTokenUrl = process.env.QQBOT_TOKEN_BASE_URL
process.env.DSH_HOME = join(sandboxRoot, 'dsh-home')

const { deliverable } = await import('@/service/deliverable')
const { visualBlockParameterSpec } = await import('@/ai/_shared/tools/visual-schema')
const { default: ticketArtifactGet } = await import('@/server/routes/ticket.[id].artifact.[name].get')
const {
  collectDeliverableVideoFiles,
  isDeliverableVideoFile,
  summarizeDeliverableAttachments,
} = await import('@/channel/chat/deliverable-media')
const { clearFeishuTokenCache, feishuDriver } = await import('@/channel/chat/providers/feishu')
const { qqDriver } = await import('@/channel/chat/providers/qq')
const { createWechatDriver } = await import('@/channel/chat/providers/wechat')

const activeServers: Server[] = []

async function startServer(
  handler: (req: IncomingMessage, res: import('node:http').ServerResponse) => void | Promise<void>,
): Promise<{ baseUrl: string, close: () => Promise<void> }> {
  const server = createServer((req, res) => {
    void Promise.resolve(handler(req, res)).catch((err: unknown) => {
      if (!res.headersSent) {
        res.statusCode = 500
        res.end(err instanceof Error ? err.message : 'server_error')
      }
    })
  })
  activeServers.push(server)
  await new Promise<void>(resolveListen => server.listen(0, '127.0.0.1', resolveListen))
  const port = (server.address() as AddressInfo).port
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>(resolveClose => server.close(() => resolveClose())),
  }
}

async function readRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of req)
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  return Buffer.concat(chunks)
}

function buildResultCard(ticketId: string, deliverables: DeliveryPackage): ChatResultCardData {
  return {
    ticketId,
    title: '视频交付验收',
    projectName: 'SuperMesh',
    status: 'ready',
    deliveryMode: 'code',
    summary: '已完成演示视频录制与验证',
    resultUrl: `https://example.com/tickets/${ticketId}`,
    repositories: [],
    totals: { filesChanged: 1, additions: 10, deletions: 0 },
    hasConflicts: false,
    conflictFiles: [],
    canMerge: false,
    deliverables,
  }
}

function buildResultRequest(chatId: string, card: ChatResultCardData): ChatOutboundRequest {
  return {
    inboxId: `inbox-${randomUUID().slice(0, 8)}`,
    kind: 'result',
    scope: 'group',
    chatId,
    threadId: `thread-${chatId}`,
    refId: `group:${chatId}`,
    triggerId: `trig-${randomUUID().slice(0, 6)}`,
    text: `已完成 ${card.ticketId}`,
    rawMessage: `已完成 ${card.ticketId}`,
    resultCard: card,
  }
}

afterEach(async () => {
  clearFeishuTokenCache()
  if (previousQqTokenUrl === undefined)
    delete process.env.QQBOT_TOKEN_BASE_URL
  else
    process.env.QQBOT_TOKEN_BASE_URL = previousQqTokenUrl
  while (activeServers.length > 0) {
    const srv = activeServers.pop()!
    await new Promise<void>(resolveClose => srv.close(() => resolveClose()))
  }
})

afterAll(async () => {
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  await rm(sandboxRoot, { recursive: true, force: true }).catch(() => undefined)
})

describe('video deliverable storage, schema, and media helpers', () => {
  it('supports video artifact kinds, MIME types, 100 MB video cap, and stat/stream helpers', async () => {
    expect(visualBlockParameterSpec.properties.artifacts.items.properties.kind.enum).toContain('video')

    const workspaceDir = join(sandboxRoot, `ws-${randomUUID().slice(0, 6)}`)
    mkdirSync(workspaceDir, { recursive: true })

    const mp4Path = join(workspaceDir, 'demo.mp4')
    const webmPath = join(workspaceDir, 'walkthrough.webm')
    const movPath = join(workspaceDir, 'capture.mov')
    const largeVideoPath = join(workspaceDir, 'big-demo.mp4')
    const hugeVideoPath = join(workspaceDir, 'too-big.mp4')
    const largeTextPath = join(workspaceDir, 'too-big.txt')

    await Promise.all([
      writeFile(mp4Path, Buffer.from('0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ')),
      writeFile(webmPath, Buffer.from('WEBM-DEMO-BYTES')),
      writeFile(movPath, Buffer.from('MOV-DEMO-BYTES')),
      writeFile(largeVideoPath, Buffer.alloc(1)).then(() => truncate(largeVideoPath, 21 * 1024 * 1024)),
      writeFile(hugeVideoPath, Buffer.alloc(1)).then(() => truncate(hugeVideoPath, 101 * 1024 * 1024)),
      writeFile(largeTextPath, Buffer.alloc(1)).then(() => truncate(largeTextPath, 21 * 1024 * 1024)),
    ])

    const ticketId = `T-VID-${randomUUID().slice(0, 6)}`
    const saved = await deliverable.save(
      ticketId,
      '录制交互演示视频',
      {
        headline: '已完成新功能演示视频录制',
        artifacts: [
          { title: '主流程演示', pathOrUrl: 'demo.mp4' },
          { title: 'WebM 录屏', pathOrUrl: 'walkthrough.webm' },
          { title: 'MOV 录屏', kind: 'video', pathOrUrl: 'capture.mov' },
          { title: '21MB 视频', pathOrUrl: 'big-demo.mp4' },
          { title: '超限 101MB 视频', pathOrUrl: 'too-big.mp4' },
          { title: '超限 21MB 文本', pathOrUrl: 'too-big.txt' },
          { title: '外部视频链接', kind: 'video', pathOrUrl: 'https://example.com/video.mp4' },
        ],
      },
      { workspaceDir, title: '视频产物测试', renderExports: false },
    )

    expect(saved).not.toBeNull()
    expect(saved!.artifacts.map(a => a.title)).toEqual([
      '主流程演示',
      'WebM 录屏',
      'MOV 录屏',
      '21MB 视频',
      '外部视频链接',
    ])

    const mp4Art = saved!.artifacts[0]!
    expect(mp4Art.kind).toBe('video')
    expect(mp4Art.mimeType).toBe('video/mp4')
    expect(saved!.artifacts[1]!.kind).toBe('video')
    expect(saved!.artifacts[1]!.mimeType).toBe('video/webm')
    expect(saved!.artifacts[2]!.kind).toBe('video')
    expect(saved!.artifacts[2]!.mimeType).toBe('video/quicktime')
    expect(saved!.artifacts[3]!.kind).toBe('video')

    const fileStat = await deliverable.statArtifactFile(ticketId, mp4Art.fileName!)
    expect(fileStat).toMatchObject({
      fileName: mp4Art.fileName,
      mimeType: 'video/mp4',
      size: 62,
    })
    expect(await deliverable.statArtifactFile(ticketId, '../manifest.json')).toBeNull()
    expect(deliverable.createArtifactStream(ticketId, '../manifest.json')).toBeNull()

    expect(isDeliverableVideoFile('demo.MP4')).toBe(true)
    expect(isDeliverableVideoFile('clip.m4v')).toBe(true)
    expect(isDeliverableVideoFile('clip.webm')).toBe(true)
    expect(isDeliverableVideoFile('clip.mov')).toBe(true)
    expect(isDeliverableVideoFile('shot.png')).toBe(false)
    expect(isDeliverableVideoFile('doc.pdf')).toBe(false)

    const collected = collectDeliverableVideoFiles(saved)
    expect(collected).toHaveLength(4)
    expect(collected.map(v => v.title)).toEqual(['主流程演示', 'WebM 录屏', 'MOV 录屏', '21MB 视频'])

    const summary = summarizeDeliverableAttachments({
      ...saved!,
      artifacts: [
        mp4Art,
        { id: 'r1', title: '报告', kind: 'report', fileName: 'report.md', url: '/r' },
      ],
    })
    expect(summary).toBe('已附带 1 段演示视频 / 1 份产物附件')
  })
})

describe('hTTP Range streaming for ticket and visual artifacts', () => {
  it('supports GET, HEAD, single byte ranges, suffix ranges, open-ended ranges, 416, and sandbox CSP', async () => {
    const workspaceDir = join(sandboxRoot, `ws-range-${randomUUID().slice(0, 6)}`)
    mkdirSync(workspaceDir, { recursive: true })

    const payload = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
    const videoPath = join(workspaceDir, 'stream.mp4')
    const htmlPath = join(workspaceDir, 'preview.html')
    await Promise.all([
      writeFile(videoPath, payload, 'utf8'),
      writeFile(htmlPath, '<h1>preview</h1>', 'utf8'),
    ])

    const ticketId = `T-RNG-${randomUUID().slice(0, 6)}`
    const saved = await deliverable.save(
      ticketId,
      'Range 测试',
      {
        headline: 'Range 流式传输',
        artifacts: [
          { title: '流式视频', pathOrUrl: 'stream.mp4' },
          { title: 'HTML 预览', pathOrUrl: 'preview.html' },
        ],
      },
      { workspaceDir, renderExports: false },
    )
    const videoFile = saved!.artifacts[0]!.fileName!
    const htmlFile = saved!.artifacts[1]!.fileName!
    const videoUrl = `http://localhost/api/supermesh/ticket/${encodeURIComponent(ticketId)}/artifact/${encodeURIComponent(videoFile)}`
    const htmlUrl = `http://localhost/api/supermesh/ticket/${encodeURIComponent(ticketId)}/artifact/${encodeURIComponent(htmlFile)}`

    const app = new H3().use(ticketArtifactGet)

    const headRes = await app.fetch(new Request(videoUrl, { method: 'HEAD' }))
    expect(headRes.status).toBe(200)
    expect(headRes.headers.get('accept-ranges')).toBe('bytes')
    expect(headRes.headers.get('content-length')).toBe(String(payload.length))
    expect(headRes.headers.get('content-type')).toBe('video/mp4')
    expect(headRes.headers.get('x-content-type-options')).toBe('nosniff')
    expect(await headRes.text()).toBe('')

    const fullRes = await app.fetch(new Request(videoUrl))
    expect(fullRes.status).toBe(200)
    expect(fullRes.headers.get('accept-ranges')).toBe('bytes')
    expect(fullRes.headers.get('content-length')).toBe(String(payload.length))
    expect(await fullRes.text()).toBe(payload)

    const sliceRes = await app.fetch(new Request(videoUrl, { headers: { range: 'bytes=0-9' } }))
    expect(sliceRes.status).toBe(206)
    expect(sliceRes.headers.get('accept-ranges')).toBe('bytes')
    expect(sliceRes.headers.get('content-range')).toBe(`bytes 0-9/${payload.length}`)
    expect(sliceRes.headers.get('content-length')).toBe('10')
    expect(await sliceRes.text()).toBe(payload.slice(0, 10))

    const openRes = await app.fetch(new Request(videoUrl, { headers: { range: 'bytes=50-' } }))
    expect(openRes.status).toBe(206)
    expect(openRes.headers.get('content-range')).toBe(`bytes 50-${payload.length - 1}/${payload.length}`)
    expect(openRes.headers.get('content-length')).toBe(String(payload.length - 50))
    expect(await openRes.text()).toBe(payload.slice(50))

    const suffixRes = await app.fetch(new Request(videoUrl, { headers: { range: 'bytes=-8' } }))
    expect(suffixRes.status).toBe(206)
    expect(suffixRes.headers.get('content-range')).toBe(`bytes ${payload.length - 8}-${payload.length - 1}/${payload.length}`)
    expect(suffixRes.headers.get('content-length')).toBe('8')
    expect(await suffixRes.text()).toBe(payload.slice(-8))

    const clampedRes = await app.fetch(new Request(videoUrl, { headers: { range: 'bytes=55-99999' } }))
    expect(clampedRes.status).toBe(206)
    expect(clampedRes.headers.get('content-range')).toBe(`bytes 55-${payload.length - 1}/${payload.length}`)
    expect(await clampedRes.text()).toBe(payload.slice(55))

    const headRangeRes = await app.fetch(new Request(videoUrl, { method: 'HEAD', headers: { range: 'bytes=0-4' } }))
    expect(headRangeRes.status).toBe(206)
    expect(headRangeRes.headers.get('content-range')).toBe(`bytes 0-4/${payload.length}`)
    expect(headRangeRes.headers.get('content-length')).toBe('5')
    expect(await headRangeRes.text()).toBe('')

    for (const badRange of ['bytes=9999-', 'bytes=20-10', 'bytes=-0', 'bytes=-', 'bytes=abc-def']) {
      const badRes = await app.fetch(new Request(videoUrl, { headers: { range: badRange } }))
      expect(badRes.status).toBe(416)
      expect(badRes.headers.get('content-range')).toBe(`bytes */${payload.length}`)
    }

    const htmlRes = await app.fetch(new Request(htmlUrl))
    expect(htmlRes.status).toBe(200)
    expect(htmlRes.headers.get('content-security-policy')).toBe('sandbox')

    const visualId = `vis-${randomUUID().slice(0, 6)}`
    const visualPkg = await deliverable.saveVisualPackage(
      visualId,
      {
        headline: 'Visual 视频',
        artifacts: [{ title: '视觉演示', pathOrUrl: 'stream.mp4' }],
      },
      { workspaceDir, renderExports: false },
    )
    const visualVideoFile = visualPkg!.artifacts[0]!.fileName!
    const visualRangeRes = await app.fetch(new Request(
      `http://localhost/api/supermesh/visual/${encodeURIComponent(visualId)}/artifact/${encodeURIComponent(visualVideoFile)}`,
      { headers: { range: 'bytes=10-15' } },
    ))
    expect(visualRangeRes.status).toBe(206)
    expect(visualRangeRes.headers.get('content-range')).toBe(`bytes 10-15/${payload.length}`)
    expect(await visualRangeRes.text()).toBe(payload.slice(10, 16))
  })
})

describe('chat channel video artifact delivery', () => {
  it('feishu sends mp4 as media, webm as file, enforces file_type matching, and falls back gracefully', async () => {
    const workspaceDir = join(sandboxRoot, `ws-fs-${randomUUID().slice(0, 6)}`)
    mkdirSync(workspaceDir, { recursive: true })
    const mp4Path = join(workspaceDir, 'flow.mp4')
    const webmPath = join(workspaceDir, 'extra.webm')
    const oversizePath = join(workspaceDir, 'oversize.mp4')
    await Promise.all([
      writeFile(mp4Path, Buffer.from('FAKE-MP4-DATA')),
      writeFile(webmPath, Buffer.from('FAKE-WEBM-DATA')),
      writeFile(oversizePath, Buffer.alloc(1)).then(() => truncate(oversizePath, 31 * 1024 * 1024)),
    ])

    const ticketId = `T-FS-${randomUUID().slice(0, 6)}`
    const pkg = await deliverable.save(
      ticketId,
      '飞书视频交付',
      {
        headline: '飞书交付视频',
        artifacts: [
          { title: 'MP4 演示', pathOrUrl: 'flow.mp4' },
          { title: 'WebM 演示', pathOrUrl: 'extra.webm' },
          { title: '超大视频', pathOrUrl: 'oversize.mp4' },
        ],
      },
      { workspaceDir, renderExports: false },
    )

    const uploads: Array<{ fileKey: string, fileType: string, fileName: string }> = []
    const uploadedFileTypes = new Map<string, string>()
    const messages: Array<{ msgType: string, content: Record<string, unknown>, uuid?: string }> = []
    let failUploads = false
    let failMediaSend = false

    const srv = await startServer(async (req, res) => {
      const url = req.url ?? '/'
      const raw = await readRawBody(req)

      if (url === '/open-apis/auth/v3/tenant_access_token/internal') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 0, tenant_access_token: 'tok-fs-1', expire: 7200 }))
        return
      }

      if (url === '/open-apis/im/v1/files') {
        if (failUploads) {
          res.writeHead(500, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ code: 99999, msg: 'upload failed' }))
          return
        }
        const text = raw.toString('utf8')
        const typeMatch = /name="file_type"\r\n\r\n([^\r\n]+)/.exec(text)
        const nameMatch = /name="file_name"\r\n\r\n([^\r\n]+)/.exec(text)
        const fileKey = `file_key_${uploads.length + 1}`
        const fileType = typeMatch?.[1] ?? ''
        uploads.push({
          fileKey,
          fileType,
          fileName: nameMatch?.[1] ?? '',
        })
        uploadedFileTypes.set(fileKey, fileType)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 0, data: { file_key: fileKey } }))
        return
      }

      if (url.startsWith('/open-apis/im/v1/messages')) {
        const body = JSON.parse(raw.toString('utf8')) as { msg_type: string, content: string, uuid?: string }
        const content = JSON.parse(body.content) as Record<string, unknown>
        if (body.msg_type === 'file' || body.msg_type === 'media') {
          const uploadedType = typeof content.file_key === 'string'
            ? uploadedFileTypes.get(content.file_key)
            : undefined
          if (
            (body.msg_type === 'file' && uploadedType === 'mp4')
            || (body.msg_type === 'media' && uploadedType === 'stream')
          ) {
            res.writeHead(400, { 'content-type': 'application/json' })
            res.end(JSON.stringify({ code: 230055, msg: 'The type of file upload does not match the type of message being sent.' }))
            return
          }
        }
        if (failMediaSend && body.msg_type === 'media') {
          messages.push({ msgType: body.msg_type, content, uuid: body.uuid })
          res.writeHead(400, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ code: 230099, msg: 'media send rejected' }))
          return
        }
        messages.push({ msgType: body.msg_type, content, uuid: body.uuid })
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 0, data: { message_id: `om_${messages.length}` } }))
        return
      }

      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ code: -1, msg: 'not_found' }))
    })

    const creds = { appId: 'cli_a1b2c3d4e5f60718', appSecret: 'sec_test', domain: srv.baseUrl }
    const card = buildResultCard(ticketId, pkg!)
    const sent = await feishuDriver.send(buildResultRequest('oc_chat_1', card), creds)
    expect(sent.remoteId).toBe('om_1')

    expect(uploads).toHaveLength(2)
    expect(uploads[0]!.fileType).toBe('mp4')
    expect(uploads[0]!.fileName).toContain('.mp4')
    expect(uploads[1]!.fileType).toBe('stream')
    expect(uploads[1]!.fileName).toContain('.webm')

    expect(messages.map(m => m.msgType)).toEqual(['interactive', 'media', 'file', 'text'])
    expect(messages[1]!.content).toEqual({ file_key: 'file_key_1' })
    expect(messages[2]!.content).toEqual({ file_key: 'file_key_2' })
    expect(String(messages[3]!.content.text)).toContain('超大视频')
    expect(String(messages[3]!.content.text)).toContain('30 MB')
    expect(String(messages[3]!.content.text)).toContain(card.resultUrl)

    uploads.length = 0
    uploadedFileTypes.clear()
    messages.length = 0
    failMediaSend = true
    const sentWithMediaFallback = await feishuDriver.send(buildResultRequest('oc_chat_1', card), creds)
    expect(sentWithMediaFallback.remoteId).toBe('om_1')
    expect(uploads.map(u => u.fileType)).toEqual(['mp4', 'stream', 'stream'])
    expect(messages.map(m => m.msgType)).toEqual(['interactive', 'media', 'file', 'file', 'text'])
    expect(messages[1]!.content).toEqual({ file_key: 'file_key_1' })
    expect(messages[2]!.content).toEqual({ file_key: 'file_key_2' })
    expect(messages[2]!.uuid).toBeDefined()
    expect(messages[2]!.uuid).not.toBe(messages[1]!.uuid)
    expect(messages[3]!.content).toEqual({ file_key: 'file_key_3' })
    expect(String(messages[4]!.content.text)).not.toContain('MP4 演示')
    expect(String(messages[4]!.content.text)).toContain('超大视频')

    uploads.length = 0
    uploadedFileTypes.clear()
    messages.length = 0
    failMediaSend = false
    failUploads = true
    const sentWithFail = await feishuDriver.send(buildResultRequest('oc_chat_1', card), creds)
    expect(sentWithFail.remoteId).toBe('om_1')
    expect(messages.map(m => m.msgType)).toEqual(['interactive', 'text'])
    expect(String(messages[1]!.content.text)).toContain('MP4 演示')
    expect(String(messages[1]!.content.text)).toContain(card.resultUrl)
  })

  it('qq sends mp4 as video (file_type=2), webm as file (file_type=4), and falls back gracefully on upload error', async () => {
    const workspaceDir = join(sandboxRoot, `ws-qq-${randomUUID().slice(0, 6)}`)
    mkdirSync(workspaceDir, { recursive: true })
    await Promise.all([
      writeFile(join(workspaceDir, 'demo.mp4'), Buffer.from('QQ-MP4-BYTES')),
      writeFile(join(workspaceDir, 'clip.webm'), Buffer.from('QQ-WEBM-BYTES')),
    ])

    const ticketId = `T-QQ-${randomUUID().slice(0, 6)}`
    const pkg = await deliverable.save(
      ticketId,
      'QQ 视频交付',
      {
        headline: 'QQ 交付视频',
        artifacts: [
          { title: 'QQ 演示 MP4', pathOrUrl: 'demo.mp4' },
          { title: 'QQ 录屏 WebM', pathOrUrl: 'clip.webm' },
        ],
      },
      { workspaceDir, renderExports: false },
    )

    const uploadedMedia: Array<Record<string, unknown>> = []
    const sentMessages: Array<Record<string, unknown>> = []
    let failMediaUpload = false

    const srv = await startServer(async (req, res) => {
      const url = req.url ?? '/'
      const raw = await readRawBody(req)
      const body = raw.byteLength > 0 ? JSON.parse(raw.toString('utf8')) as Record<string, unknown> : {}

      if (url === '/app/getAppAccessToken') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ access_token: 'qq-tok-1', expires_in: 7200 }))
        return
      }

      if (url.endsWith('/files')) {
        if (failMediaUpload) {
          res.writeHead(400, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ code: 40001, message: 'Invalid media upload (400)' }))
          return
        }
        uploadedMedia.push(body)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          file_uuid: `uuid_${uploadedMedia.length}`,
          file_info: `file_info_${uploadedMedia.length}`,
          ttl: 3600,
        }))
        return
      }

      if (url.endsWith('/messages')) {
        sentMessages.push(body)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ id: `qq_msg_${sentMessages.length}`, timestamp: 1764849600 }))
        return
      }

      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ message: 'not_found' }))
    })

    process.env.QQBOT_TOKEN_BASE_URL = srv.baseUrl
    const creds = { appId: `qq_${randomUUID().slice(0, 6)}`, appSecret: 'qq_secret', domain: srv.baseUrl }
    const card = buildResultCard(ticketId, pkg!)

    const sent = await qqDriver.send(buildResultRequest('grp_video_1', card), creds)
    expect(sent.remoteId).toBe('qq_msg_1')

    expect(uploadedMedia).toHaveLength(2)
    expect(uploadedMedia[0]!.file_type).toBe(2)
    expect(uploadedMedia[1]!.file_type).toBe(4)
    expect(String(uploadedMedia[1]!.file_name)).toContain('.webm')

    const mediaMsgs = sentMessages.filter(m => m.msg_type === 7)
    expect(mediaMsgs).toHaveLength(2)
    expect(mediaMsgs[0]!.media).toEqual({ file_info: 'file_info_1' })
    expect(mediaMsgs[1]!.media).toEqual({ file_info: 'file_info_2' })

    uploadedMedia.length = 0
    sentMessages.length = 0
    failMediaUpload = true
    const sentFallback = await qqDriver.send(buildResultRequest('grp_video_fail', card), creds)
    expect(sentFallback.remoteId).toBe('qq_msg_1')
    expect(sentMessages.filter(m => m.msg_type === 7)).toHaveLength(0)
    const fallbackTextMsg = sentMessages.find(m => m.msg_type === 0 && typeof m.content === 'string' && m.content.includes('演示视频未能直接发送'))
    expect(fallbackTextMsg).toBeDefined()
    expect(String(fallbackTextMsg!.content)).toContain(card.resultUrl)
  })

  it('wechat sends mp4 as video (falling back to file), webm directly as file, and falls back gracefully on upload error', async () => {
    const workspaceDir = join(sandboxRoot, `ws-wx-${randomUUID().slice(0, 6)}`)
    mkdirSync(workspaceDir, { recursive: true })
    await Promise.all([
      writeFile(join(workspaceDir, 'demo.mp4'), Buffer.from('WECHAT-MP4-BYTES')),
      writeFile(join(workspaceDir, 'clip.webm'), Buffer.from('WECHAT-WEBM-BYTES')),
    ])

    const ticketId = `T-WX-${randomUUID().slice(0, 6)}`
    const pkg = await deliverable.save(
      ticketId,
      '微信视频交付',
      {
        headline: '微信交付视频',
        artifacts: [
          { title: '微信演示 MP4', pathOrUrl: 'demo.mp4' },
          { title: '微信录屏 WebM', pathOrUrl: 'clip.webm' },
        ],
      },
      { workspaceDir, renderExports: false },
    )

    const uploadRequests: Array<Record<string, unknown>> = []
    const sendRequests: Array<Record<string, unknown>> = []
    let failUploadUrl = false
    let failVideoSend = false

    const srv = await startServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      const raw = await readRawBody(req)

      if (url.pathname === '/cdn/upload') {
        res.writeHead(200, { 'x-encrypted-param': 'enc_vid_param_1' })
        res.end()
        return
      }

      const body = raw.byteLength > 0 ? JSON.parse(raw.toString('utf8')) as Record<string, unknown> : {}
      res.setHeader('Content-Type', 'application/json')

      if (url.pathname === '/ilink/bot/getuploadurl') {
        if (failUploadUrl) {
          res.end(JSON.stringify({ ret: -1, errmsg: 'upload_not_allowed' }))
          return
        }
        uploadRequests.push(body)
        res.end(JSON.stringify({ ret: 0, upload_full_url: `${srv.baseUrl}/cdn/upload` }))
        return
      }

      if (url.pathname === '/ilink/bot/sendmessage') {
        const item = (body.msg as { item_list?: Array<{ video_item?: unknown }> } | undefined)?.item_list?.[0]
        if (failVideoSend && item?.video_item) {
          sendRequests.push(body)
          res.end(JSON.stringify({ ret: -1, errmsg: 'video_send_rejected' }))
          return
        }
        sendRequests.push(body)
        res.end(JSON.stringify({ ret: 0, message_id: `wx_msg_${sendRequests.length}` }))
        return
      }

      if (url.pathname === '/ilink/bot/getconfig' || url.pathname === '/ilink/bot/sendtyping') {
        res.end(JSON.stringify({ ret: 0, typing_ticket: 'tk_1' }))
        return
      }

      res.statusCode = 404
      res.end(JSON.stringify({ ret: -1 }))
    })

    const stateDir = join(sandboxRoot, `wx-state-${randomUUID().slice(0, 6)}`)
    const driver = createWechatDriver({ stateDir })
    await driver.stateStore.load()
    await driver.stateStore.setContextToken('wx_user_1@im.wechat', 'ctx_tok_video')

    const creds = { appId: 'wx_bot_1@im.bot', appSecret: 'wx_tok_1', domain: srv.baseUrl }
    const card = buildResultCard(ticketId, pkg!)

    const sent = await driver.send(buildResultRequest('wx_user_1@im.wechat', card), creds)
    expect(sent.remoteId).toBe('wx_msg_1')

    expect(uploadRequests.map(u => u.media_type)).toEqual([2, 3])

    expect(sendRequests).toHaveLength(3)
    const mp4Msg = sendRequests[1]!.msg as { item_list?: Array<{ type?: number, video_item?: unknown, file_item?: unknown }> }
    expect(mp4Msg.item_list?.[0]?.type).toBe(5)
    expect(mp4Msg.item_list?.[0]?.video_item).toBeDefined()
    const webmMsg = sendRequests[2]!.msg as { item_list?: Array<{ type?: number, video_item?: unknown, file_item?: { file_name?: string } }> }
    expect(webmMsg.item_list?.[0]?.type).toBe(4)
    expect(webmMsg.item_list?.[0]?.video_item).toBeUndefined()
    expect(webmMsg.item_list?.[0]?.file_item?.file_name).toContain('.webm')

    uploadRequests.length = 0
    sendRequests.length = 0
    failVideoSend = true
    const sentWithVideoFallback = await driver.send(buildResultRequest('wx_user_1@im.wechat', card), creds)
    expect(sentWithVideoFallback.remoteId).toBe('wx_msg_1')
    expect(uploadRequests.map(u => u.media_type)).toEqual([2, 3, 3])
    expect(sendRequests).toHaveLength(4)
    const mp4FallbackMsg = sendRequests[2]!.msg as { item_list?: Array<{ type?: number, video_item?: unknown, file_item?: { file_name?: string } }> }
    expect(mp4FallbackMsg.item_list?.[0]?.type).toBe(4)
    expect(mp4FallbackMsg.item_list?.[0]?.video_item).toBeUndefined()
    expect(mp4FallbackMsg.item_list?.[0]?.file_item?.file_name).toContain('.mp4')
    const webmMsgAfterFallback = sendRequests[3]!.msg as { item_list?: Array<{ type?: number, file_item?: { file_name?: string } }> }
    expect(webmMsgAfterFallback.item_list?.[0]?.type).toBe(4)
    expect(webmMsgAfterFallback.item_list?.[0]?.file_item?.file_name).toContain('.webm')

    uploadRequests.length = 0
    sendRequests.length = 0
    failVideoSend = false
    failUploadUrl = true
    const sentFallback = await driver.send(buildResultRequest('wx_user_1@im.wechat', card), creds)
    expect(sentFallback.remoteId).toBe('wx_msg_1')
    expect(sendRequests).toHaveLength(2)
    const fallbackMsg = sendRequests[1]!.msg as { item_list?: Array<{ text_item?: { text?: string } }> }
    expect(fallbackMsg.item_list?.[0]?.text_item?.text).toContain('微信演示 MP4')
    expect(fallbackMsg.item_list?.[0]?.text_item?.text).toContain('微信录屏 WebM')
    expect(fallbackMsg.item_list?.[0]?.text_item?.text).toContain(card.resultUrl)
  })
})
