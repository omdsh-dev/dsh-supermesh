import type { IncomingMessage, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { FeishuProgressCardData } from '@/channel/chat/providers/feishu'
import type { ChatCredentials } from '@/channel/chat/types'
import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const tempRoot = resolve(process.cwd(), '.temp')
mkdirSync(tempRoot, { recursive: true })
const sandboxRoot = mkdtempSync(join(tempRoot, 'feishu-topic-progress-'))
const previousDshHome = process.env.DSH_HOME
process.env.DSH_HOME = join(sandboxRoot, 'dsh-home')

const { createChatChannel } = await import('@/channel/chat/adapter')
const { attachApprovalRemoteMessage, decideTicketApproval, findTicketApprovalGrant, registerTicketApproval } = await import('@/channel/chat/approval')
const { normalizeChatConfig } = await import('@/channel/chat/config')
const {
  ELAPSED_HEARTBEAT_MS,
  MIN_CONTENT_REFRESH_MS,
  notifyFeishuTicketCreated,
  progressDigestOf,
  refreshFeishuCardKitResult,
  startFeishuProgressCard,
} = await import('@/channel/chat/progress-card')
const {
  buildFeishuAskCard,
  buildFeishuAskClosedCard,
  buildFeishuCardCallbackResponse,
  buildFeishuProgressCard,
  buildFeishuResultCard,
  clearFeishuTokenCache,
  createFeishuCardEntity,
  FEISHU_PROGRESS_ELEMENT_ID,
  feishuDriver,
  formatFeishuProgressMarkdown,
  normalizeFeishuMessage,
  parseFeishuCardAction,
  updateFeishuCardEntity,
} = await import('@/channel/chat/providers/feishu')
const { buildResultCardData, notifyTicketReady, parseNaturalResultReply, resolveResultChatTarget } = await import('@/channel/chat/result-card')
const { db } = await import('@/database')
const { courier } = await import('@/service/courier')
const { deliverable } = await import('@/service/deliverable')

interface RecordedRequest {
  method: string
  url: string
  body: Record<string, unknown> | null
  rawBody?: string
}

let server: Server
let baseUrl = ''
const recorded: RecordedRequest[] = []
let cardkitForbidden = false
let msgCounter = 0
let imageCounter = 0
let fileCounter = 0

async function readRequestPayload(req: IncomingMessage): Promise<{ body: Record<string, unknown> | null, rawBody?: string }> {
  const chunks: Buffer[] = []
  for await (const chunk of req)
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  if (!chunks.length)
    return { body: null }
  const text = Buffer.concat(chunks).toString('utf8')
  const contentType = String(req.headers['content-type'] ?? '').toLowerCase()
  if (contentType.includes('application/json') || text.trim().startsWith('{')) {
    try {
      return { body: JSON.parse(text) as Record<string, unknown> }
    }
    catch {
      return { body: null, rawBody: text }
    }
  }
  return { body: null, rawBody: text }
}

beforeAll(async () => {
  if (!(await db.channel.findById('feishu')))
    await db.channel.saveConfiguration('feishu', 'Feishu', null, true, { commitName: '', commitEmail: '' })
  server = createServer(async (req, res) => {
    const method = req.method ?? 'GET'
    const url = req.url ?? '/'
    const payload = method === 'POST' || method === 'PUT' || method === 'PATCH'
      ? await readRequestPayload(req)
      : { body: null }
    recorded.push({ method, url, body: payload.body, ...(payload.rawBody ? { rawBody: payload.rawBody } : {}) })

    if (method === 'POST' && url === '/open-apis/auth/v3/tenant_access_token/internal') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ code: 0, msg: 'ok', tenant_access_token: 't-cardkit-test', expire: 7200 }))
      return
    }

    if (method === 'POST' && url === '/open-apis/im/v1/images') {
      imageCounter += 1
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ code: 0, msg: 'ok', data: { image_key: `img_v3_live_${imageCounter}` } }))
      return
    }

    if (method === 'POST' && url === '/open-apis/im/v1/files') {
      fileCounter += 1
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ code: 0, msg: 'ok', data: { file_key: `file_v3_live_${fileCounter}` } }))
      return
    }

    if (url.startsWith('/open-apis/cardkit/v1/cards')) {
      if (cardkitForbidden) {
        res.writeHead(403, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 99991672, msg: 'no cardkit:card:write permission' }))
        return
      }
      if (method === 'POST' && url === '/open-apis/cardkit/v1/cards') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ code: 0, msg: 'ok', data: { card_id: 'card_live_001' } }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ code: 0, msg: 'ok', data: {} }))
      return
    }

    if (method === 'POST' && (url.startsWith('/open-apis/im/v1/messages?') || url.endsWith('/reply'))) {
      msgCounter += 1
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        code: 0,
        msg: 'ok',
        data: {
          message_id: `om_sent_${msgCounter}`,
          root_id: 'om_root_live',
          thread_id: 'omt_thread_live',
        },
      }))
      return
    }

    if (method === 'PATCH' && url.startsWith('/open-apis/im/v1/messages/')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ code: 0, msg: 'ok', data: {} }))
      return
    }

    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ code: 404, msg: 'not found' }))
  })

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo
      baseUrl = `http://127.0.0.1:${address.port}`
      resolve()
    })
  })
})

beforeEach(() => {
  recorded.length = 0
  cardkitForbidden = false
  imageCounter = 0
  fileCounter = 0
  clearFeishuTokenCache()
})

afterAll(async () => {
  clearFeishuTokenCache()
  await new Promise<void>(resolve => server.close(() => resolve()))
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  await rm(sandboxRoot, { recursive: true, force: true }).catch(() => undefined)
})

function sampleProgressData(overrides: Partial<FeishuProgressCardData> = {}): FeishuProgressCardData {
  return {
    ticketId: 'T-701',
    title: '重构看板与时间线联调',
    projectName: 'SuperMesh',
    status: 'running',
    paused: false,
    startedAt: '2026-12-19T12:00:00.000Z',
    nowMs: Date.parse('2026-12-19T12:03:25.000Z'),
    detailUrl: 'https://mesh.example.com/#/ticket/T-701',
    repositories: [{ name: 'dsh-supermesh', branch: 'supermesh/T-701' }],
    timeline: {
      available: true,
      activeTreeId: 'tree-1',
      progress: [1, 3],
      trees: [],
      tasks: [
        {
          id: 't1',
          parent: null,
          title: '调整后端时间线摘要接口',
          description: '',
          status: 'done',
          done: [1, 1],
          timeShare: 0.3,
          remaining: 0,
          mode: 'serial',
          note: '',
          details: '',
          priority: null,
        },
        {
          id: 't2',
          parent: null,
          title: '实现飞书流式进度卡片',
          description: '',
          status: 'active',
          done: [0, 1],
          timeShare: 0.5,
          remaining: null,
          mode: 'serial',
          note: '正在接入 CardKit 流式更新',
          details: '',
          priority: 'P0',
        },
        {
          id: 't3',
          parent: null,
          title: '补充单元测试并验证',
          description: '',
          status: 'pending',
          done: [0, 1],
          timeShare: 0.2,
          remaining: null,
          mode: 'serial',
          note: '',
          details: '',
          priority: null,
        },
      ],
      reports: [
        {
          id: 'rep-1',
          level: 0,
          start: Date.parse('2026-12-19T12:01:00.000Z'),
          end: Date.parse('2026-12-19T12:03:00.000Z'),
          source: 'model',
          toolCount: 8,
          summary: {
            progress: ['已完成后端接口字段扩展与 genapi 生成'],
            uncertainties: ['待确认飞书应用是否已开启 cardkit:card:write 权限'],
            userActions: [],
          },
        },
      ],
      annotations: [],
      error: null,
    },
    ...overrides,
  }
}

describe('飞书话题解析与免 @ 自动触发', () => {
  const createdThreadIds: string[] = []
  const createdTriggerIds: string[] = []

  afterAll(async () => {
    for (const id of createdTriggerIds)
      await db.deleteFrom('trigger').where('id', '=', id).execute().catch(() => undefined)
    for (const id of createdThreadIds) {
      await db.deleteFrom('inbox').where('threadId', '=', id).execute().catch(() => undefined)
      await db.deleteFrom('thread').where('id', '=', id).execute().catch(() => undefined)
    }
  })

  it('normalizeFeishuMessage 提取 thread_id 为 platformThreadId', () => {
    const normalized = normalizeFeishuMessage({
      header: { event_type: 'im.message.receive_v1', event_id: 'evt-thread-1' },
      event: {
        sender: { sender_type: 'user', sender_id: { open_id: 'ou_user1' } },
        message: {
          message_id: 'om_reply_2',
          chat_id: 'oc_group_1',
          chat_type: 'group',
          message_type: 'text',
          root_id: 'om_root_1',
          parent_id: 'om_root_1',
          thread_id: 'omt_topic_1',
          content: JSON.stringify({ text: '继续补充一下细节' }),
          create_time: '1766145600000',
        },
      },
    }, { botOpenId: 'ou_bot_1' })

    expect(normalized).not.toBeNull()
    expect(normalized!.platformThreadId).toBe('omt_topic_1')
    expect(normalized!.rootId).toBe('om_root_1')
    expect(normalized!.mentionedBot).toBe(false)
  })

  it('已参与话题免 @ 立即触发；@ 他人不打扰；全新未参与话题不抢答', async () => {
    const chatId = `oc_topic_${randomUUID().slice(0, 8)}`
    const rootEngaged = `om_root_${randomUUID().slice(0, 8)}`
    const rootFresh = `om_fresh_${randomUUID().slice(0, 8)}`
    const threadEngaged = `omt_${randomUUID().slice(0, 8)}`
    const threadFresh = `omt_${randomUUID().slice(0, 8)}`

    const config = normalizeChatConfig({
      groupListenMode: 'selected',
      directEnabled: true,
      access: {
        mode: 'allowlist',
        allowedUsers: ['ou_alice'],
        deniedUsers: [],
      },
      groups: [
        {
          chatId,
          enabled: true,
          directEnabled: true,
          passiveGroupEnabled: true,
          passiveIntervalSeconds: 300,
          passiveMessageCount: 20,
          passiveTicketPolicy: 'require_approval',
        },
      ],
      inboundDebounceSeconds: 0,
    })

    const channel = createChatChannel(feishuDriver, {
      loadCredentials: async () => ({ appId: 'cli_a1b2c3d4e5f60718', appSecret: 'sec_live_test', domain: baseUrl }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      wakeInbox: async () => {},
    })

    const first = await channel.handleInbound({
      messageId: rootEngaged,
      scope: 'group',
      chatId,
      senderId: 'ou_alice',
      senderName: 'Alice',
      mentionedBot: true,
      platformThreadId: threadEngaged,
      text: '@bot 帮我看看这个工单',
      createdAt: new Date().toISOString(),
    })
    expect(first.action).toBe('triggered')
    if (first.threadId)
      createdThreadIds.push(first.threadId)
    if (first.triggerId)
      createdTriggerIds.push(first.triggerId)

    const followUp = await channel.handleInbound({
      messageId: `om_fu_${randomUUID().slice(0, 8)}`,
      scope: 'group',
      chatId,
      senderId: 'ou_alice',
      senderName: 'Alice',
      mentionedBot: false,
      rootId: rootEngaged,
      parentId: rootEngaged,
      platformThreadId: threadEngaged,
      text: '顺便把暗色主题也一起检查下',
      createdAt: new Date().toISOString(),
    })
    expect(followUp.action).toBe('triggered')
    if (followUp.triggerId)
      createdTriggerIds.push(followUp.triggerId)

    const mentionOther = await channel.handleInbound({
      messageId: `om_other_${randomUUID().slice(0, 8)}`,
      scope: 'group',
      chatId,
      senderId: 'ou_alice',
      senderName: 'Alice',
      mentionedBot: false,
      mentionedOthers: true,
      rootId: rootEngaged,
      parentId: rootEngaged,
      platformThreadId: threadEngaged,
      text: '@Bob 你来确认下接口字段',
      createdAt: new Date().toISOString(),
    })
    expect(mentionOther.action).not.toBe('triggered')

    const freshTopic = await channel.handleInbound({
      messageId: rootFresh,
      scope: 'group',
      chatId,
      senderId: 'ou_alice',
      senderName: 'Alice',
      mentionedBot: false,
      platformThreadId: threadFresh,
      text: '大家中午吃什么',
      createdAt: new Date().toISOString(),
    })
    expect(freshTopic.action).not.toBe('triggered')
  })
})

describe('飞书 Timeline 可视化进度卡片、阶段报告折叠与 60s 心跳', () => {
  it('分层时间线树严格独立成行、不使用 bullet 缩进、无打字机模式并过滤坏报告生成折叠面板', () => {
    const data = sampleProgressData({
      description: '重做飞书进度卡片布局与时间线缩进，避免子任务折叠。',
      timeline: {
        available: true,
        activeTreeId: 'tree-1',
        progress: [2, 5],
        trees: [],
        tasks: [
          {
            id: 'root-1',
            parent: null,
            title: '阶段一：后端协议改造',
            description: '',
            status: 'active',
            done: [1, 3],
            timeShare: 0.6,
            remaining: null,
            mode: 'serial',
            note: '正在核对卡片字段',
            details: '',
            priority: 'P0',
          },
          {
            id: 'child-1',
            parent: 'root-1',
            title: '修复子任务换行渲染',
            description: '',
            status: 'done',
            done: [1, 1],
            timeShare: 0.3,
            remaining: 0,
            mode: 'serial',
            note: '',
            details: '',
            priority: null,
          },
          {
            id: 'child-2',
            parent: 'root-1',
            title: '接入阶段报告折叠面板',
            description: '',
            status: 'pending',
            done: [0, 1],
            timeShare: 0.3,
            remaining: null,
            mode: 'serial',
            note: '',
            details: '',
            priority: null,
          },
          {
            id: 'grandchild-1',
            parent: 'child-2',
            title: '过滤坏报告摘要',
            description: '',
            status: 'pending',
            done: [0, 1],
            timeShare: 0.1,
            remaining: null,
            mode: 'serial',
            note: '',
            details: '',
            priority: null,
          },
        ],
        reports: [
          {
            id: 'rep-bad-1',
            level: 0,
            start: 1000,
            end: 2000,
            source: 'model',
            toolCount: 1,
            summary: {
              progress: ['报告未生成：返回内容包含未解析的工具调用标记'],
              uncertainties: [],
              userActions: [],
            },
          },
          {
            id: 'rep-bad-2',
            level: 0,
            start: 2000,
            end: 3000,
            source: 'no-activity',
            toolCount: 0,
            summary: { progress: [], uncertainties: [], userActions: [] },
          },
          {
            id: 'rep-good-1',
            level: 0,
            start: 3000,
            end: 4000,
            source: 'model',
            toolCount: 6,
            summary: {
              progress: ['已完成后端接口字段扩展与树形缩进改造'],
              uncertainties: ['待确认飞书应用权限配置'],
              userActions: ['建议验收卡片移动端样式'],
            },
          },
        ],
        annotations: [],
        error: null,
      },
    })

    expect(ELAPSED_HEARTBEAT_MS).toBe(60_000)
    expect(MIN_CONTENT_REFRESH_MS).toBe(2_000)

    const md = formatFeishuProgressMarkdown(data)
    expect(md).toContain('3m 25s')
    expect(md).toContain('2 / 5（40%）')
    expect(md).not.toContain('▓')
    expect(md).not.toContain('░')

    const lines = md.split('\n')
    const rootLine = lines.find(line => line.includes('阶段一：后端协议改造'))!
    const child1Line = lines.find(line => line.includes('修复子任务换行渲染'))!
    const child2Line = lines.find(line => line.includes('接入阶段报告折叠面板'))!
    const grandLine = lines.find(line => line.includes('过滤坏报告摘要'))!
    expect(rootLine).toBeTruthy()
    expect(child1Line).toBeTruthy()
    expect(child2Line).toBeTruthy()
    expect(grandLine).toBeTruthy()
    expect(rootLine).not.toBe(child1Line)
    expect(child1Line).not.toBe(child2Line)
    expect(child2Line).not.toBe(grandLine)
    for (const line of [rootLine, child1Line, child2Line, grandLine])
      expect(line.trimStart().startsWith('- ')).toBe(false)
    expect(child1Line).toContain('\u00A0\u00A0│ ')
    expect(child2Line).toContain('\u00A0\u00A0│ ')
    expect(grandLine).toContain('\u00A0\u00A0\u00A0\u00A0└ ')
    expect(rootLine).toContain('<text_tag color=\'blue\'>进行中</text_tag>')
    expect(child1Line).toContain('<font color="green">✓</font> <font color="grey">修复子任务换行渲染</font>')
    expect(child1Line).not.toContain('<text_tag color=\'green\'>已完成</text_tag>')
    expect(md).toContain('<font color="orange">⚠ 待关注：待确认飞书应用权限配置；建议验收卡片移动端样式</font>')
    expect(md).not.toContain('报告未生成')

    const card = buildFeishuProgressCard(data, { streaming: true })
    expect(card.schema).toBe('2.0')
    expect(card.config.streaming_mode).toBeUndefined()
    expect(card.config.streaming_config).toBeUndefined()
    expect(card.header?.template).toBe('blue')

    const topMetrics = card.body.elements[0] as { tag: string, flex_mode: string, columns: unknown[] }
    expect(topMetrics.tag).toBe('column_set')
    expect(topMetrics.flex_mode).toBe('trisect')
    expect(topMetrics.columns).toHaveLength(3)

    const bodyMd = card.body.elements.find(el => el.element_id === FEISHU_PROGRESS_ELEMENT_ID) as { content: string }
    expect(bodyMd.content).toContain('阶段一：后端协议改造')
    expect(bodyMd.content).toContain('⚠ 待关注：')

    const reportPanel = card.body.elements.find(el => el.tag === 'collapsible_panel') as {
      expanded: boolean
      header: { title: { content: string } }
      elements: { content: string }[]
    }
    expect(reportPanel).toBeDefined()
    expect(reportPanel.expanded).toBe(false)
    expect(reportPanel.header.title.content).toContain('▸ 点击展开/收起')
    expect(reportPanel.header.title.content).toContain('阶段播报（1）')
    expect(reportPanel.header.title.content).not.toContain('…')
    expect(reportPanel.elements[0]!.content).toContain('已完成后端接口字段扩展与树形缩进改造')
    expect(reportPanel.elements[0]!.content).not.toContain('报告未生成')

    const onlyBadReportCard = buildFeishuProgressCard(sampleProgressData({
      timeline: {
        ...data.timeline!,
        reports: [data.timeline!.reports[0]!],
      },
    }))
    expect(onlyBadReportCard.body.elements.some(el => el.tag === 'collapsible_panel')).toBe(false)

    const queuedCard = buildFeishuProgressCard(sampleProgressData({
      status: 'queued',
      description: '需要排查支付回调偶发超时并补充幂等重试。',
      timeline: null,
    }))
    expect(queuedCard.header?.title.content).toContain('已创建工单 · T-701')
    const queuedBody = queuedCard.body.elements.find(el => el.element_id === FEISHU_PROGRESS_ELEMENT_ID) as { content: string }
    expect(queuedBody.content).toContain('需要排查支付回调偶发超时并补充幂等重试。')

    const digest1 = progressDigestOf(data)
    const digestLater = progressDigestOf({ ...data, nowMs: (data.nowMs ?? 0) + 120_000 })
    const digestChanged = progressDigestOf({ ...data, description: '更新后的工单描述' })
    expect(digest1).toBe(digestLater)
    expect(digest1).not.toBe(digestChanged)
  })

  it('进度卡完整展示长描述与全部步骤，完成后不再用省略号截断或显示启动中占位', () => {
    const description = '管理员已批准建单：请将 PR #1510 的完整只读评审结论反馈到飞书来源话题，并跟进后续。评审结论要点：方向正确、DSH 0.4.0-rc.1 下 CI 三路全绿，但当前不建议直接合入——1) base 是 main，按仓库规则应改基 dev 并合回 dev；2) 漏了 0.4 服务键冒号迁移（connection:authentication、remote:desktopFiles、remote:sidechat、remote:pluginManager），测试夹具与 scripts/check-clue-artifact.mjs 也要同步；3) README/docs 与 Node 基线未对齐；4) 与 PR #1501 高度收敛；完整结尾标记。'
    const tasks = Array.from({ length: 16 }, (_, index) => ({
      id: `t-${index + 1}`,
      parent: null,
      title: `步骤 ${index + 1}`,
      description: '',
      status: 'done' as const,
      done: [1, 1] as [number, number],
      timeShare: 0.05,
      remaining: 0,
      mode: 'serial' as const,
      note: '',
      details: '',
      priority: null,
    }))
    const doneWithoutTimeline = buildFeishuProgressCard(sampleProgressData({
      status: 'done',
      description,
      timeline: null,
    }))
    const doneBody = doneWithoutTimeline.body.elements.find(el => el.element_id === FEISHU_PROGRESS_ELEMENT_ID) as { content: string }
    expect(doneBody.content).toContain('remote:desktopFiles')
    expect(doneBody.content).toContain('完整结尾标记')
    expect(doneBody.content).not.toContain('Worker 已启动')
    expect(doneBody.content).not.toContain('…')

    const card = buildFeishuProgressCard(sampleProgressData({
      status: 'done',
      description,
      timeline: {
        available: true,
        activeTreeId: 'tree-long',
        progress: [16, 16],
        trees: [],
        tasks,
        reports: [],
        annotations: [],
        error: null,
      },
    }))
    const body = card.body.elements.find(el => el.element_id === FEISHU_PROGRESS_ELEMENT_ID) as { content: string }
    expect(body.content).toContain('步骤 1')
    expect(body.content).toContain('步骤 16')
    expect(body.content).not.toContain('…')
    expect(body.content).not.toContain('另有')
  })

  it('notifyFeishuTicketCreated 建单即发卡、支持审批卡原地演进，后续 startFeishuProgressCard 复用同一张卡', async () => {
    const suffix = randomUUID().slice(0, 6)
    const projectId = `proj_prog_${suffix}`
    const threadId = `feishu:oc_prog_${suffix}:om_root_${suffix}`
    const triggerId = `${threadId}:msg:om_root_${suffix}`
    const ticketDirect = `T-PC1-${suffix}`
    const ticketEvolved = `T-PC2-${suffix}`
    const nowIso = new Date().toISOString()

    if (!(await db.channel.findById('feishu')))
      await db.channel.saveConfiguration('feishu', 'feishu', null, true, { commitName: '', commitEmail: '' })
    await db.project.createProject({ id: projectId, name: 'ProgressCardDemo' })
    await db.insertInto('thread').values({
      id: threadId,
      channelId: 'feishu',
      projectId,
      refId: `oc_prog_${suffix}:om_root_${suffix}`,
      kind: 'chat',
      title: '测试建单发卡话题',
      url: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      triage: 'claimed',
      triagedAt: nowIso,
    }).execute()
    await db.trigger.ingest({
      id: triggerId,
      channelId: 'feishu',
      threadId,
      kind: 'open',
      actorName: 'Alice',
      human: 1,
      mentioned: 1,
      text: '@bot 帮我修复导出异常',
      url: `thread/${threadId}`,
      at: nowIso,
      ref: `om_root_${suffix}`,
    })
    await courier.record('feishu', 'trigger_meta', triggerId, {
      messageId: `om_root_${suffix}`,
      rootId: `om_root_${suffix}`,
      chatId: `oc_prog_${suffix}`,
      scope: 'group',
      senderId: 'ou_alice',
    })

    const createQueuedTicket = async (id: string, description: string) => {
      await db.ticket.create({
        id,
        projectId,
        channelId: 'feishu',
        mainAgentId: null,
        title: `工单 ${id}`,
        description,
        status: 'queued',
        createdAt: nowIso,
        updatedAt: nowIso,
        startedAt: null,
        endedAt: null,
        paused: 0,
        prepareError: null,
        resultSummary: null,
        workspaceDir: null,
      })
      await db.ticketThread.link(id, threadId, nowIso, 'source')
    }

    const credentials: ChatCredentials = {
      appId: 'cli_a1b2c3d4e5f60718',
      appSecret: 'sec_live_test',
      domain: baseUrl,
    }

    try {
      await createQueuedTicket(ticketDirect, '修复报表导出时中文文件名乱码问题')
      const createdOk = await notifyFeishuTicketCreated(ticketDirect, { credentials })
      expect(createdOk).toBe(true)

      const createCardCalls = recorded.filter(req => req.method === 'POST' && req.url === '/open-apis/cardkit/v1/cards')
      const replyCalls = recorded.filter(req => req.method === 'POST' && req.url.endsWith('/reply'))
      expect(createCardCalls).toHaveLength(1)
      expect(replyCalls).toHaveLength(1)
      const createdPayload = JSON.parse(String(createCardCalls[0]!.body?.data)) as {
        config: { streaming_mode?: boolean }
        header: { title: { content: string } }
        body: { elements: { content?: string }[] }
      }
      expect(createdPayload.config.streaming_mode).toBeUndefined()
      expect(createdPayload.header.title.content).toContain(`已创建工单 · ${ticketDirect}`)
      expect(JSON.stringify(createdPayload.body.elements)).toContain('修复报表导出时中文文件名乱码问题')

      await db.ticket.setOpenStatus(ticketDirect, 'running', nowIso)
      const startedOk = await startFeishuProgressCard(ticketDirect, undefined, { credentials })
      expect(startedOk).toBe(true)
      expect(recorded.filter(req => req.method === 'POST' && req.url.endsWith('/reply'))).toHaveLength(1)
      expect(recorded.filter(req => req.method === 'PUT' && req.url === '/open-apis/cardkit/v1/cards/card_live_001')).toHaveLength(1)
      expect(recorded.some(req => req.url.includes('/elements/'))).toBe(false)

      await createQueuedTicket(ticketEvolved, '从闲聊审批通过原地演进为已创建工单卡')
      recorded.length = 0
      const evolvedOk = await notifyFeishuTicketCreated(ticketEvolved, {
        fromApprovalMessageId: 'om_approval_card_99',
        credentials,
      })
      expect(evolvedOk).toBe(true)
      expect(recorded.some(req => req.method === 'PATCH' && req.url === '/open-apis/im/v1/messages/om_approval_card_99')).toBe(true)
      expect(recorded.some(req => req.method === 'POST' && req.url.endsWith('/reply'))).toBe(false)
    }
    finally {
      await db.deleteFrom('ticket').where('id', 'in', [ticketDirect, ticketEvolved]).execute().catch(() => undefined)
      await db.deleteFrom('trigger').where('id', '=', triggerId).execute().catch(() => undefined)
      await db.deleteFrom('thread').where('id', '=', threadId).execute().catch(() => undefined)
      await db.deleteFrom('project').where('id', '=', projectId).execute().catch(() => undefined)
    }
  })

  it('cardKit 创建、全量更新与权限失败抛错', async () => {
    const credentials: ChatCredentials = {
      appId: 'cli_a1b2c3d4e5f60718',
      appSecret: 'sec_live_test',
      domain: baseUrl,
    }
    const card = buildFeishuProgressCard(sampleProgressData(), { streaming: false })
    const cardId = await createFeishuCardEntity(credentials, card)
    expect(cardId).toBe('card_live_001')

    const resultCard = buildFeishuResultCard({
      ticketId: 'T-701',
      title: '重构看板与时间线联调',
      projectName: 'SuperMesh',
      status: 'ready',
      deliveryMode: 'code',
      summary: '已完成全部改动',
      resultUrl: 'https://mesh.example.com/#/result/T-701',
      repositories: [],
      totals: { filesChanged: 3, additions: 80, deletions: 10 },
      hasConflicts: false,
      conflictFiles: [],
      canMerge: true,
    })
    await updateFeishuCardEntity(credentials, cardId, { ...resultCard, config: { ...resultCard.config, streaming_mode: false } }, 2)

    const cardkitCalls = recorded.filter(req => req.url.startsWith('/open-apis/cardkit/v1/cards'))
    expect(cardkitCalls.map(req => `${req.method} ${req.url}`)).toEqual([
      'POST /open-apis/cardkit/v1/cards',
      'PUT /open-apis/cardkit/v1/cards/card_live_001',
    ])
    expect(cardkitCalls[1]!.body?.sequence).toBe(2)

    cardkitForbidden = true
    await expect(createFeishuCardEntity(credentials, card)).rejects.toThrow(/cardkit|permission|403/i)
  })
})

describe('飞书结果卡打回表单、自然回复与话题内 ask 自动消卡', () => {
  it('parseNaturalResultReply 支持拒绝/不同意/驳回/打回，飞书结果卡含长报告折叠与打回表单解析', () => {
    expect(parseNaturalResultReply('拒绝：请补充异常边界处理')).toEqual({ action: 'reject', feedback: '请补充异常边界处理' })
    expect(parseNaturalResultReply('不同意：移动端布局错位')).toEqual({ action: 'reject', feedback: '移动端布局错位' })
    expect(parseNaturalResultReply('驳回：未覆盖超时场景')).toEqual({ action: 'reject', feedback: '未覆盖超时场景' })
    expect(parseNaturalResultReply('打回：请清理调试日志')).toEqual({ action: 'reject', feedback: '请清理调试日志' })
    expect(parseNaturalResultReply('@bot 同意合入')).toEqual({ action: 'merge' })

    const longSummary = '核心改动已完成并通过验证。'.repeat(40)
    const card = buildFeishuResultCard({
      ticketId: 'T-808',
      title: '支持飞书结果卡表单打回',
      projectName: 'SuperMesh',
      status: 'ready',
      deliveryMode: 'code',
      summary: longSummary,
      resultUrl: 'https://mesh.example.com/#/result/T-808',
      repositories: [
        {
          repositoryId: 'repo-1',
          name: 'dsh-supermesh',
          slug: 'dsh-supermesh',
          status: 'ready',
          sourceKind: 'local',
          branch: 'supermesh/T-808',
          baseBranch: 'main',
          prUrl: null,
          prState: null,
          ciState: null,
          filesChanged: 3,
          additions: 60,
          deletions: 12,
          mergeError: null,
        },
      ],
      totals: { filesChanged: 3, additions: 60, deletions: 12 },
      hasConflicts: false,
      conflictFiles: [],
      canMerge: true,
    })

    const panels = card.body.elements.filter(el => el.tag === 'collapsible_panel') as Array<{
      expanded: boolean
      header: { title: { content: string } }
      elements: Record<string, unknown>[]
    }>
    expect(panels.some(panel => panel.header.title.content.startsWith('▸ 点击展开/收起 · 查看改动明细与验证') && panel.expanded === false)).toBe(true)
    expect(panels.some(panel => JSON.stringify(panel.elements).includes('"tag":"form"'))).toBe(false)
    const topForms = card.body.elements.filter(el => el.tag === 'form')
    expect(topForms).toHaveLength(1)
    expect(JSON.stringify(topForms[0])).toContain('reject_reason')
    expect(JSON.stringify(topForms[0])).toContain('result_reject')

    const parsedReject = parseFeishuCardAction({
      header: { event_id: 'evt_rej_1' },
      event: {
        operator: { open_id: 'ou_admin', name: 'Admin' },
        context: { open_chat_id: 'oc_1', open_message_id: 'om_res_808' },
        action: {
          value: { action: 'result_reject', ticketId: 'T-808', channelId: 'feishu' },
          form_value: { reject_reason: '请补一下空数组单测' },
        },
      },
    })
    expect(parsedReject).toMatchObject({
      decision: 'result_reject',
      ticketId: 'T-808',
      answerText: '请补一下空数组单测',
    })

    const emptyRejectResp = buildFeishuCardCallbackResponse(
      { askId: 'T-808', ticketId: 'T-808', decision: 'result_reject', answerText: '', senderId: 'ou_admin' },
      { ok: false, status: 'failed', reason: 'reject_feedback_required' },
    )
    expect(emptyRejectResp.toast?.type).toBe('warning')
    expect(emptyRejectResp.card).toBeUndefined()
  })

  it('进度卡在 ready 或时间线 100% 完成时清除过时待关注，完成卡按仓库能力动态展示合入 PR / Merge / Squash 按钮', () => {
    const doneProgressCard = buildFeishuProgressCard({
      ticketId: 'T-909',
      title: '清理过时待关注',
      projectName: 'SuperMesh',
      status: 'ready',
      paused: false,
      startedAt: '2026-12-20T03:40:00.000Z',
      nowMs: Date.parse('2026-12-20T04:05:00.000Z'),
      detailUrl: '/ticket/T-909',
      repositories: [{ name: 'dsh-better-ask-user', branch: 'supermesh/T-909' }],
      timeline: {
        available: true,
        activeTreeId: 'tree-909',
        progress: [2, 2],
        trees: [],
        annotations: [],
        error: null,
        tasks: [
          { id: '1', parent: null, title: '定位并修复 PTC 续期', description: '', status: 'done', done: [1, 1], timeShare: 0.5, remaining: 0, mode: 'serial', note: '', details: '', priority: null },
          { id: '2', parent: null, title: '核对改动并提交交付摘要', description: '', status: 'done', done: [1, 1], timeShare: 0.5, remaining: 0, mode: 'serial', note: '', details: '', priority: null },
        ],
        reports: [
          {
            id: 'r-old',
            level: 0,
            start: 0,
            end: 4,
            source: 'model',
            createdAt: Date.parse('2026-12-20T03:45:00.000Z'),
            toolCount: 4,
            summary: {
              progress: ['初始排查中'],
              uncertainties: ['当前尚不确定管理员遇到的失效环节'],
              userActions: ['请提供超时原文'],
            },
          },
        ],
      },
    })
    expect(doneProgressCard.header?.template).toBe('green')
    expect(doneProgressCard.header?.title.content).toContain('已完成执行')
    expect(JSON.stringify(doneProgressCard.body.elements)).not.toContain('待关注')

    const resultCard = buildFeishuResultCard({
      ticketId: 'T-909',
      title: '修复 PTC 自动续期',
      projectName: 'SuperMesh',
      status: 'ready',
      deliveryMode: 'code',
      summary: '已完成修复并通过测试',
      resultUrl: 'https://mesh.example.com/#/result/T-909',
      repositories: [
        {
          repositoryId: 'r-1',
          name: 'dsh-better-ask-user',
          slug: 'dsh-better-ask-user',
          status: 'ready',
          sourceKind: 'clone',
          branch: 'supermesh/T-909',
          baseBranch: 'main',
          prUrl: 'https://github.com/org/repo/pull/3',
          prState: 'open',
          ciState: null,
          filesChanged: 2,
          additions: 30,
          deletions: 5,
          mergeError: null,
          availableMergeMethods: ['pr', 'merge', 'squash'],
        },
      ],
      totals: { filesChanged: 2, additions: 30, deletions: 5 },
      hasConflicts: false,
      conflictFiles: [],
      canMerge: true,
      deliverables: {
        version: 1,
        ticketId: 'T-909',
        headline: '本地 PTC 豁免逻辑已补齐',
        highlights: ['无共享服务时不再自动超时'],
        metrics: [],
        changeOverview: {
          dimensions: [
            { key: 'framework', label: '框架与构建', status: 'unchanged', detail: '未改动底层框架' },
            { key: 'api', label: '接口与工具', status: 'changed', detail: '调整续期状态判定' },
          ],
          modules: [
            { area: 'src/service/ptc', action: 'fixed', summary: '补齐本地截止时间豁免' },
          ],
          verifications: [
            { name: '单元测试', status: 'passed' },
          ],
        },
        visuals: [],
        artifacts: [],
        createdAt: '2026-12-20T04:06:00.000Z',
      },
    })
    const serialized = JSON.stringify(resultCard)
    expect(serialized).toContain('合入 PR')
    expect(serialized).toContain('Merge 合入')
    expect(serialized).toContain('Squash 合入')
    expect(serialized).toContain('框架与构建')
    expect(serialized).toContain('src/service/ptc')
    expect(parseNaturalResultReply('合入 PR')).toEqual({ action: 'merge', mergeMethod: 'pr' })
    expect(parseNaturalResultReply('Squash 合入')).toEqual({ action: 'merge', mergeMethod: 'squash' })
    expect(parseNaturalResultReply('Merge 合入')).toEqual({ action: 'merge', mergeMethod: 'merge' })
  })

  it('话题内带 parentId 的回复自动回答或关闭 ask 并原地更新卡片，approval grant 记录 cardMessageId', async () => {
    const suffix = randomUUID().slice(0, 6)
    const chatId = `oc_ask_${suffix}`
    const rootId = `om_ask_root_${suffix}`
    const topicId = `omt_ask_${suffix}`
    const config = normalizeChatConfig({
      groupListenMode: 'selected',
      directEnabled: true,
      access: {
        allowUsers: ['ou_alice'],
        denyUsers: [],
      },
      groups: [
        {
          chatId,
          enabled: true,
          directEnabled: true,
          passiveGroupEnabled: false,
        },
      ],
      inboundDebounceSeconds: 0,
    })

    const channel = createChatChannel(feishuDriver, {
      loadCredentials: async () => ({ appId: 'cli_a1b2c3d4e5f60718', appSecret: 'sec_live_test', domain: baseUrl }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      wakeInbox: async () => {},
    })

    const first = await channel.handleInbound({
      messageId: rootId,
      scope: 'group',
      chatId,
      senderId: 'ou_alice',
      senderName: 'Alice',
      mentionedBot: true,
      platformThreadId: topicId,
      text: '@bot 帮我查一下部署状态',
      createdAt: new Date().toISOString(),
    })
    expect(first.action).toBe('triggered')

    const askCardPlain = buildFeishuAskCard('ask-plain-1', '请确认需要查询哪个环境？')
    expect(JSON.stringify(askCardPlain.elements)).toContain('ask_dismiss')
    const closedCard = buildFeishuAskClosedCard({ question: '请确认环境', status: 'dismissed', note: '已关闭' })
    expect(closedCard.header.template).toBe('grey')
    expect(closedCard.elements.some(el => el.tag === 'action')).toBe(false)

    const ask1 = await db.inbox.enqueue({
      id: `ask_topic_ans_${suffix}`,
      type: 'user',
      origin: 'reception',
      kind: 'ask',
      triggerId: first.triggerId!,
      threadId: first.threadId!,
      message: '请确认目标环境（prod 还是 staging）？',
    })

    const [pub1, pub2] = await Promise.all([channel.publish(ask1.id), channel.publish(ask1.id)])
    expect(pub1.ok).toBe(true)
    expect(pub2.ok).toBe(true)
    expect(pub1.remoteId).toBe(pub2.remoteId)
    expect(recorded.filter(req => req.method === 'POST' && req.url.endsWith('/reply'))).toHaveLength(1)

    const ask1Row = await db.inbox.findById(ask1.id)
    expect(ask1Row?.externalMessageId).toBe(pub1.remoteId)

    recorded.length = 0
    const answered = await channel.handleInbound({
      messageId: `om_ans_${suffix}`,
      scope: 'group',
      chatId,
      senderId: 'ou_alice',
      senderName: 'Alice',
      mentionedBot: false,
      rootId,
      parentId: rootId,
      replyToMessageId: rootId,
      platformThreadId: topicId,
      text: 'staging 环境',
      createdAt: new Date().toISOString(),
    })
    expect(answered.action).toBe('answered')
    expect(answered.askId).toBe(ask1.id)
    expect((await db.inbox.findById(ask1.id))?.answer).toBe('staging 环境')
    const patchAns = recorded.find(req => req.method === 'PATCH' && req.url === `/open-apis/im/v1/messages/${pub1.remoteId}`)
    expect(patchAns).toBeDefined()
    expect(String(patchAns!.body?.content)).toContain('"template":"green"')

    const ask2 = await db.inbox.enqueue({
      id: `ask_topic_dis_${suffix}`,
      type: 'user',
      origin: 'reception',
      kind: 'ask',
      triggerId: first.triggerId!,
      threadId: first.threadId!,
      message: '还需要同时刷新缓存吗？',
    })
    const pubDis = await channel.publish(ask2.id)
    expect(pubDis.ok).toBe(true)

    recorded.length = 0
    const dismissed = await channel.handleInbound({
      messageId: `om_dis_${suffix}`,
      scope: 'group',
      chatId,
      senderId: 'ou_alice',
      senderName: 'Alice',
      mentionedBot: true,
      rootId,
      parentId: rootId,
      replyToMessageId: rootId,
      platformThreadId: topicId,
      text: '@bot 忽略',
      createdAt: new Date().toISOString(),
    })
    expect(dismissed.action).toBe('rejected')
    expect(dismissed.reason).toBe('ask_dismissed')
    expect((await db.inbox.findById(ask2.id))?.status).toBe('cancelled')
    const patchDis = recorded.find(req => req.method === 'PATCH' && req.url === `/open-apis/im/v1/messages/${pubDis.remoteId}`)
    expect(patchDis).toBeDefined()
    expect(String(patchDis!.body?.content)).toContain('"template":"grey"')

    const askApproval = await db.inbox.enqueue({
      id: `ask_appr_${suffix}`,
      type: 'user',
      origin: 'orchestrator',
      kind: 'ask',
      triggerId: first.triggerId!,
      threadId: first.threadId!,
      message: '是否创建修复工单？',
    })
    await registerTicketApproval({
      askId: askApproval.id,
      channelId: 'feishu',
      threadId: first.threadId!,
      triggerId: first.triggerId!,
      chatId,
      question: '是否创建修复工单？',
      payload: { title: '修复缓存刷新' },
      skipRateLimit: true,
    })
    await attachApprovalRemoteMessage('feishu', askApproval.id, 'om_approval_origin_1')
    const decided = await decideTicketApproval({
      askId: askApproval.id,
      decision: 'approve',
      origin: 'channel',
      channelId: 'feishu',
      actorId: 'ou_alice',
      actorName: 'Alice',
      config,
      wakeAnswers: async () => {},
    })
    expect(decided.ok).toBe(true)
    const grant = await findTicketApprovalGrant('feishu', { triggerId: first.triggerId!, threadId: first.threadId! })
    expect(grant?.cardMessageId).toBe('om_approval_origin_1')

    await db.deleteFrom('inbox').where('threadId', '=', first.threadId!).execute().catch(() => undefined)
    await db.deleteFrom('trigger').where('id', '=', first.triggerId!).execute().catch(() => undefined)
    await db.deleteFrom('thread').where('id', '=', first.threadId!).execute().catch(() => undefined)
  })

  it('deliverable.save + uploadFeishuImage + 飞书结果卡演进与 PDF 同话题上传投递闭环且自动去重', async () => {
    const suffix = randomUUID().slice(0, 6)
    const projectId = `proj_deliv_${suffix}`
    const threadId = `feishu:oc_deliv_${suffix}:om_root_${suffix}`
    const triggerId = `${threadId}:msg:om_root_${suffix}`
    const ticketId = `T-DELIV-${suffix}`
    const nowIso = new Date().toISOString()

    await db.project.createProject({ id: projectId, name: 'VisualDelivery' })
    await db.insertInto('thread').values({
      id: threadId,
      channelId: 'feishu',
      projectId,
      refId: `oc_deliv_${suffix}:om_root_${suffix}`,
      kind: 'chat',
      title: '可视化交付闭环测试',
      url: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      triage: 'claimed',
      triagedAt: nowIso,
    }).execute()
    await db.trigger.ingest({
      id: triggerId,
      channelId: 'feishu',
      threadId,
      kind: 'open',
      actorName: 'Alice',
      human: 1,
      mentioned: 1,
      text: '@bot 优化首页加载速度并给出可视化对比',
      url: `thread/${threadId}`,
      at: nowIso,
      ref: `om_root_${suffix}`,
    })
    await courier.record('feishu', 'trigger_meta', triggerId, {
      messageId: `om_root_${suffix}`,
      rootId: `om_root_${suffix}`,
      chatId: `oc_deliv_${suffix}`,
      scope: 'group',
      senderId: 'ou_alice',
    })
    await db.ticket.create({
      id: ticketId,
      projectId,
      channelId: 'feishu',
      mainAgentId: null,
      title: '首页加载速度优化',
      description: '优化首屏渲染并输出对比图与 PDF 报告',
      status: 'running',
      createdAt: nowIso,
      updatedAt: nowIso,
      startedAt: nowIso,
      endedAt: null,
      paused: 0,
      prepareError: null,
      resultSummary: '已完成首屏优化',
      workspaceDir: null,
    })
    await db.ticketThread.link(ticketId, threadId, nowIso, 'source')

    const pngBytes = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex',
    )
    const svgBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>', 'utf8')
    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'utf8')

    const singlePath = join(sandboxRoot, `overview-${suffix}.png`)
    const beforePath = join(sandboxRoot, `before-${suffix}.png`)
    const afterPath = join(sandboxRoot, `after-${suffix}.png`)
    const svgPath = join(sandboxRoot, `vector-${suffix}.svg`)
    const pdfPath = join(sandboxRoot, `report-${suffix}.pdf`)
    await Promise.all([
      writeFile(singlePath, pngBytes),
      writeFile(beforePath, pngBytes),
      writeFile(afterPath, pngBytes),
      writeFile(svgPath, svgBytes),
      writeFile(pdfPath, pdfBytes),
    ])

    const credentials: ChatCredentials = {
      appId: 'cli_a1b2c3d4e5f60718',
      appSecret: 'sec_live_test',
      domain: baseUrl,
    }

    try {
      const started = await notifyFeishuTicketCreated(ticketId, { credentials })
      expect(started).toBe(true)

      const pkg = await deliverable.save(
        ticketId,
        '首屏渲染优化完成，构建时间显著下降。',
        {
          headline: '首屏渲染耗时下降 67%',
          highlights: ['启用分块预加载', '替换同步大图阻塞'],
          metrics: [
            { label: '首屏耗时', before: '11.2s', value: '3.7s', delta: '-67%', tone: 'good' },
            { label: '包体积', before: '2.4MB', value: '1.1MB', delta: '-54%', tone: 'good' },
          ],
          visuals: [
            { kind: 'image', title: '新版首页实拍', path: singlePath },
            { kind: 'compare', title: '加载前后对比', beforePath, afterPath },
            { kind: 'image', title: '矢量示意图', path: svgPath },
          ],
          artifacts: [
            { title: '性能压测报告', kind: 'pdf', pathOrUrl: pdfPath },
          ],
        },
        { renderExports: false },
      )
      expect(pkg).not.toBeNull()

      await db.ticket.setOpenStatus(ticketId, 'ready', nowIso)
      const cardData = await buildResultCardData(ticketId)
      expect(cardData?.deliverables?.headline).toBe('首屏渲染耗时下降 67%')

      recorded.length = 0
      const refreshed = await refreshFeishuCardKitResult(ticketId, cardData!, { credentials })
      expect(refreshed).toBe(true)

      const imageUploads = recorded.filter(req => req.method === 'POST' && req.url === '/open-apis/im/v1/images')
      expect(imageUploads.length).toBeGreaterThanOrEqual(3)

      const cardUpdate = recorded.find(req => req.method === 'PUT' && req.url === '/open-apis/cardkit/v1/cards/card_live_001')
      expect(cardUpdate).toBeDefined()
      const cardDataRaw = String((cardUpdate!.body?.card as { data?: string })?.data ?? '')
      expect(cardDataRaw).toContain('首屏渲染耗时下降 67%')
      expect(cardDataRaw).toContain('img_v3_live_1')
      expect(cardDataRaw).toContain('img_v3_live_2')
      expect(cardDataRaw).toContain('img_v3_live_3')
      expect(cardDataRaw).toContain('"flex_mode":"bisect"')
      expect(cardDataRaw).not.toContain('个文件')

      const fileUploads = recorded.filter(req => req.method === 'POST' && req.url === '/open-apis/im/v1/files')
      expect(fileUploads).toHaveLength(0)

      const firstUploadCount = imageUploads.length
      const refreshedAgain = await refreshFeishuCardKitResult(ticketId, cardData!, { credentials })
      expect(refreshedAgain).toBe(true)
      expect(recorded.filter(req => req.method === 'POST' && req.url === '/open-apis/im/v1/images')).toHaveLength(firstUploadCount)
      expect(recorded.filter(req => req.method === 'POST' && req.url === '/open-apis/im/v1/files')).toHaveLength(0)
    }
    finally {
      await db.deleteFrom('ticket').where('id', '=', ticketId).execute().catch(() => undefined)
      await db.deleteFrom('trigger').where('id', '=', triggerId).execute().catch(() => undefined)
      await db.deleteFrom('thread').where('id', '=', threadId).execute().catch(() => undefined)
      await db.deleteFrom('project').where('id', '=', projectId).execute().catch(() => undefined)
    }
  })

  it('resolveResultChatTarget 优先命中最新人类触发，且二次就绪/重发验收卡不触发唯一索引冲突', async () => {
    const suffix = randomUUID().slice(0, 6)
    const projectId = `proj-resend-${suffix}`
    const ticketId = `T-RS-${suffix}`
    const chatId = `oc_rs_${suffix}`
    const rootMsgId = `om_rs_root_${suffix}`
    const threadId = `feishu:${chatId}:${rootMsgId}`
    const firstTriggerId = `${threadId}:msg:om_rs_1_${suffix}`
    const secondTriggerId = `${threadId}:msg:om_rs_2_${suffix}`
    const t1 = '2026-12-20T06:00:00.000Z'
    const t2 = '2026-12-20T07:30:00.000Z'

    await db.project.create({
      id: projectId,
      name: 'ResendProject',
      createdAt: t1,
      updatedAt: t1,
    })
    await db.thread.record({
      id: threadId,
      channelId: 'feishu',
      refId: `${chatId}:${rootMsgId}`,
      kind: 'chat',
      title: '重发测试群',
      url: `thread/${threadId}`,
      createdAt: t1,
      updatedAt: t2,
    })
    await db.trigger.ingest({
      id: firstTriggerId,
      channelId: 'feishu',
      threadId,
      kind: 'comment',
      actorName: 'Admin',
      human: 1,
      mentioned: 1,
      text: '第一次修复',
      url: `thread/${threadId}`,
      at: t1,
      ref: `om_rs_1_${suffix}`,
    })
    await db.trigger.ingest({
      id: secondTriggerId,
      channelId: 'feishu',
      threadId,
      kind: 'comment',
      actorName: 'Admin',
      human: 1,
      mentioned: 1,
      text: '再补一轮并重发卡片',
      url: `thread/${threadId}`,
      at: t2,
      ref: `om_rs_2_${suffix}`,
    })
    await db.ticket.create({
      id: ticketId,
      projectId,
      channelId: 'feishu',
      title: '多轮跟进验收卡测试',
      status: 'ready',
      createdAt: t1,
      updatedAt: t2,
    })
    await db.ticketThread.link(ticketId, threadId, t1, 'source')

    try {
      const target = await resolveResultChatTarget(ticketId, 'feishu')
      expect(target?.trigger?.id).toBe(secondTriggerId)

      const first = await notifyTicketReady(ticketId)
      expect(first?.inboxId).toBeTruthy()
      const firstRow = await db.inbox.findById(first!.inboxId)
      expect(firstRow?.triggerId).toBe(secondTriggerId)

      const resent = await notifyTicketReady(ticketId, { forceNew: true, triggerId: secondTriggerId })
      expect(resent?.inboxId).toBeTruthy()
      expect(resent!.inboxId).not.toBe(first!.inboxId)
      const resentRow = await db.inbox.findById(resent!.inboxId)
      expect(resentRow?.triggerId).toBeNull()
      expect(resentRow?.threadId).toBe(threadId)
      expect(resentRow?.targetType).toBe('group')
      expect(resentRow?.targetId).toBe(chatId)
    }
    finally {
      await db.deleteFrom('inbox').where('ticketId', '=', ticketId).execute().catch(() => undefined)
      await db.deleteFrom('ticket').where('id', '=', ticketId).execute().catch(() => undefined)
      await db.deleteFrom('trigger').where('id', 'in', [firstTriggerId, secondTriggerId]).execute().catch(() => undefined)
      await db.deleteFrom('thread').where('id', '=', threadId).execute().catch(() => undefined)
      await db.deleteFrom('project').where('id', '=', projectId).execute().catch(() => undefined)
    }
  })
})
