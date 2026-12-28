import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const at = '2026-12-29T00:00:00.000Z'
const receptionSessionId = 'reception-chief-routing'
const threadId = 'ds-bot:group:room:mesh:r1'
const humanTriggerId = `${threadId}:msg:human-1`
const passiveTriggerId = `${threadId}:batch:passive-1`
const chiefBotTriggerId = `${threadId}:msg:chief-1`

let db: typeof import('@/database').db
let bot: typeof import('@/service/bot').bot
let inbox: typeof import('@/service/inbox').inbox
let session: typeof import('@/service/session').session
let chatEnvironment: typeof import('@/service/chat-environment').chatEnvironment
let internalRoleOf: typeof import('@/service/chat-environment').internalRoleOf
let channelTools: typeof import('@/ai/_shared/tools/channel')
let askUser: typeof import('@/ai/orchestrator/tools/communicate').ask_user
let delegateToOrchestrator: typeof import('@/ai/reception/tools/delegate').delegate_to_orchestrator
let tempHome: string
let previousHome: string | undefined
let deliverSpy: ReturnType<typeof vi.spyOn>

const chiefTargetId = 'chief'
const chiefHandle = `tgt_bot_${createHashHandle('chief')}`

function createHashHandle(botId: string): string {
  return createHash('sha256').update(`ds-bot:bot:${botId}`).digest('hex').slice(0, 12)
}

const receptionExecObj = { agent: { session: { id: receptionSessionId }, inject: () => undefined } }

function receptionExec() {
  return receptionExecObj as never
}

async function callTool(
  tool: { execute: (args: never, exec: never) => Promise<unknown> | unknown },
  args: Record<string, unknown>,
): Promise<string> {
  const value = await tool.execute(args as never, receptionExec())
  return typeof value === 'string' ? value : JSON.stringify(value)
}

async function callToolError(
  tool: { execute: (args: never, exec: never) => Promise<unknown> | unknown, name?: string },
  args: Record<string, unknown>,
): Promise<string> {
  try {
    await tool.execute(args as never, receptionExec())
  }
  catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
  throw new Error(`expected tool to reject: ${tool.name ?? 'tool'}`)
}

async function noticeRowsFromToChief() {
  return (await db.inbox.listRecent(300)).filter(row =>
    row.origin === 'reception'
    && row.replyPurpose === 'notice'
    && row.channelId === 'ds-bot'
    && row.targetType === 'bot'
    && row.targetId === chiefTargetId,
  )
}

async function orchestratorMailFor(triggerId?: string) {
  return (await db.inbox.listScoped({ type: 'orchestrator', mainAgentId: 'default' }))
    .filter(row => triggerId === undefined || row.triggerId === triggerId)
}

beforeAll(async () => {
  const root = resolve('.temp')
  await mkdir(root, { recursive: true })
  tempHome = await mkdtemp(join(root, 'chief-routing-'))
  previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = tempHome
  const [database, sessionModule, botModule, inboxModule, envModule, channelModule, communicateModule, delegateModule] = await Promise.all([
    import('@/database'),
    import('@/service/session'),
    import('@/service/bot'),
    import('@/service/inbox'),
    import('@/service/chat-environment'),
    import('@/ai/_shared/tools/channel'),
    import('@/ai/orchestrator/tools/communicate'),
    import('@/ai/reception/tools/delegate'),
  ])
  db = database.db
  session = sessionModule.session
  bot = botModule.bot
  inbox = inboxModule.inbox
  chatEnvironment = envModule.chatEnvironment
  internalRoleOf = envModule.internalRoleOf
  channelTools = channelModule
  askUser = communicateModule.ask_user
  delegateToOrchestrator = delegateModule.delegate_to_orchestrator

  await db.insertInto('channel').values({ id: 'ds-bot', name: 'DS Bot', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.sourceState.set('ds-bot', 'configuration', JSON.stringify({ commitName: '', commitEmail: '', providerId: 'mesh', meshBot: true }), at)
  await db.thread.record({
    id: threadId,
    channelId: 'ds-bot',
    refId: 'group:room:mesh:r1',
    kind: 'chat',
    title: 'DSH Supermesh',
    url: `thread/${threadId}`,
    projectId: null,
    mainAgentId: 'default',
    createdAt: at,
    updatedAt: at,
  })
  await db.trigger.ingest({
    id: humanTriggerId,
    channelId: 'ds-bot',
    threadId,
    kind: 'comment',
    actorName: 'alice',
    human: 1,
    mentioned: 1,
    text: '这个 bug 帮我转交主编排处理',
    url: `thread/${threadId}`,
    at,
    ref: 'human-1',
  })
  await db.trigger.ingest({
    id: passiveTriggerId,
    channelId: 'ds-bot',
    threadId,
    kind: 'comment',
    actorName: 'alice',
    human: 1,
    mentioned: 0,
    text: '旁听提案：建议后台排查这个轮询问题',
    url: `thread/${threadId}`,
    at,
    ref: 'passive_batch',
  })
  await db.trigger.ingest({
    id: chiefBotTriggerId,
    channelId: 'ds-bot',
    threadId,
    kind: 'comment',
    actorName: 'Chief',
    human: 0,
    mentioned: 1,
    text: '收到，这里是 Chief 的聊天回复',
    url: `thread/${threadId}`,
    at,
    ref: 'chief-1',
  })

  vi.spyOn(bot, 'meshBot').mockResolvedValue({
    configured: true,
    dsBotAvailable: true,
    appId: 'mesh',
    hasCredential: true,
    botName: 'Mesh',
  })
  vi.spyOn(bot, 'readDirectory').mockReturnValue({
    self: { id: 'mesh', name: 'Mesh' },
    adminName: 'Chief',
    bots: [
      { id: 'mesh', name: 'Mesh', role: 'Engineering delivery', self: true, main: false },
      { id: chiefTargetId, name: 'Chief', role: 'Chief of Staff', self: false, main: true },
      { id: 'admin-bot', name: 'admin', role: 'main', self: false, main: false },
    ],
    groups: [
      {
        chatId: 'room:mesh:r1',
        roomId: 'r1',
        name: 'DSH Supermesh',
        directories: [],
        adminId: chiefTargetId,
        adminName: 'Chief',
        members: [
          { id: 'mesh', name: 'Mesh', role: 'Engineering delivery', self: true, admin: false },
          { id: chiefTargetId, name: 'Chief', role: 'Chief of Staff', self: false, admin: true },
        ],
        rosterComplete: true,
      },
    ],
  } as never)
  vi.spyOn(bot, 'getChannel').mockReturnValue(undefined)
  vi.spyOn(session, 'resolve').mockImplementation(async (id: string) => {
    if (id === receptionSessionId)
      return { role: 'reception', mainAgentId: 'default' } as never
    return null
  })
  deliverSpy = vi.spyOn(inbox, 'deliver').mockResolvedValue(undefined)
})

beforeEach(async () => {
  await db.deleteFrom('inbox').execute()
  deliverSpy.mockClear()
})

afterAll(async () => {
  vi.restoreAllMocks()
  if (db)
    await db.destroy()
  if (previousHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousHome
  const root = resolve('.temp')
  if (tempHome && (resolve(tempHome).startsWith(`${root}\\`) || resolve(tempHome).startsWith(`${root}/`)))
    await rm(tempHome, { recursive: true, force: true })
})

describe('聊天环境不把 DS Bot 的 Chief 标成内部主编排', () => {
  it('注入快照的 Chief 只是外部聊天机器人，没有 main 标签或内部角色 target', async () => {
    const injected: string[] = []
    const agent = {
      session: { id: receptionSessionId },
      inject: (message: { content: { type: string, text?: string }[] }) => {
        injected.push(message.content.map(part => part.text ?? '').join(''))
      },
    }
    await chatEnvironment.attach(agent as never, { role: 'reception', mainAgentId: 'default' })
    const snapshot = injected.join('\n')
    expect(snapshot).toContain('DSH Supermesh')
    expect(snapshot).toContain(chiefHandle)
    expect(snapshot).toMatch(/Bots \(external chat bots, not Supermesh roles\)/)
    expect(snapshot).toMatch(/Internal roles \(reception, orchestrator, manager, worker\) are not chat targets/)
    expect(snapshot).toContain(`Chief target: ${chiefHandle}`)
    expect(snapshot).not.toMatch(/Chief \(main|\(main\b|main, /)
    expect(snapshot).toContain('Admin (chat bot): Chief')
    expect(snapshot).toContain('Chief (group admin)')
  })

  it('可见 target 只有外部群和聊天机器人；显示名 Chief/admin/main 不映射为内部角色', async () => {
    const visible = await chatEnvironment.visibleTargets({ role: 'reception', mainAgentId: 'default' })
    expect(visible.every(target => target.targetType === 'bot' || target.targetType === 'group')).toBe(true)
    const chief = visible.find(target => target.name === 'Chief')
    expect(chief).toMatchObject({ targetType: 'bot', targetId: chiefTargetId, target: chiefHandle, channelId: 'ds-bot' })
    for (const target of visible)
      expect(target.target).toMatch(/^tgt_(?:bot|group)_[a-f0-9]{12}$/)
    for (const alias of ['orchestrator', 'reception', 'manager', 'worker', '主编排', '项目编排', '前台接待'])
      expect(visible.some(target => target.target === alias || target.name === alias)).toBe(false)
    expect(internalRoleOf('Chief')).toBeUndefined()
    expect(internalRoleOf('admin')).toBeUndefined()
    expect(internalRoleOf('main')).toBeUndefined()
    expect(internalRoleOf('Chief of Staff')).toBeUndefined()
    expect(internalRoleOf('orchestrator')).toBe('orchestrator')
    expect(internalRoleOf('主编排')).toBe('orchestrator')
  })
})

describe('前台转交主编排只进内部收件箱', () => {
  it('用户反馈 bug 要求转主编排：主编排内部待办收到，Chief target 不收 notice', async () => {
    deliverSpy.mockClear()
    const raw = await callTool(delegateToOrchestrator, {
      summary: '用户反馈 DS Bot 接待路由 bug，需后台排查',
      details: '用户反馈：在 DSH Supermesh 群要求把 bug 转交主编排处理，必须进入后台主编排收件箱，而不是发给 Chief。',
      triggerId: humanTriggerId,
    })
    const receipt = JSON.parse(raw) as { id: string, target: string, status: string, mainAgentId: string }
    expect(receipt).toMatchObject({ target: 'orchestrator', status: 'queued', mainAgentId: 'default' })
    const row = await db.inbox.findById(receipt.id)
    expect(row).toMatchObject({
      type: 'orchestrator',
      origin: 'reception',
      kind: 'trigger',
      status: 'pending',
      triggerId: humanTriggerId,
      threadId,
      mainAgentId: 'default',
      targetType: null,
      targetId: null,
    })
    expect(row?.message).toContain('在 DSH Supermesh 群要求把 bug 转交主编排处理')
    expect((await orchestratorMailFor(humanTriggerId)).map(item => item.id)).toContain(receipt.id)
    expect(await noticeRowsFromToChief()).toEqual([])
    expect(deliverSpy).toHaveBeenCalled()
  })

  it('旁听提案要求转主编排：同样写入主编排待办，不向 Chief 发内部通知', async () => {
    const raw = await callTool(delegateToOrchestrator, {
      summary: '旁听提案：后台排查轮询问题',
      details: '群内旁听提案，需要后台主编排评估是否建单。',
      triggerId: passiveTriggerId,
    })
    const receipt = JSON.parse(raw) as { id: string, target: string }
    expect(receipt.target).toBe('orchestrator')
    expect(await db.inbox.findById(receipt.id)).toMatchObject({
      type: 'orchestrator',
      origin: 'reception',
      status: 'pending',
      triggerId: passiveTriggerId,
    })
    expect((await orchestratorMailFor(passiveTriggerId)).length).toBe(1)
    expect(await noticeRowsFromToChief()).toEqual([])
  })

  it('send_channel(notice) 拒绝内部角色名与显示名，不把内部内容落到任何机器人 target', async () => {
    for (const target of ['orchestrator', 'reception', 'manager', 'worker', '主编排', '项目编排', 'Chief', 'admin', 'main', 'Chief of Staff']) {
      const error = await callToolError(channelTools.send_channel, {
        purpose: 'notice',
        target,
        text: '内部反馈：请后台排查这个问题',
      })
      expect(error, target).toMatch(/仅支持.*target|内部角色|不是聊天.*target/)
      expect(error, target).not.toMatch(/目标已删除或已移出群/)
    }
    expect(await noticeRowsFromToChief()).toEqual([])
  })

  it('send_channel(notice) 未声明 chat=true 时拒绝发往 Chief 等聊天机器人 target', async () => {
    const error = await callToolError(channelTools.send_channel, {
      purpose: 'notice',
      target: chiefHandle,
      text: '[转主编排] 用户反馈 bug，请后台排查',
    })
    expect(error).toMatch(/仅支持 chat=true|聊天机器人|delegate_to_orchestrator/)
    expect(await noticeRowsFromToChief()).toEqual([])
    expect((await orchestratorMailFor()).filter(row => row.message.includes('[转主编排] 用户反馈 bug'))).toEqual([])
  })
})

describe('合法找 Chief 聊天与机器人触发边界', () => {
  it('明确要求找 Chief 聊天：可按普通渠道消息发给 Chief，不算编排委派', async () => {
    const raw = await callTool(channelTools.send_channel, {
      purpose: 'notice',
      target: chiefHandle,
      chat: true,
      text: '用户想找你聊聊方案，方便时回复。',
    })
    expect(raw).toMatch(/^(?:queued|done) i:[a-f0-9]+ · purpose=notice · role=reception/)
    const rows = await noticeRowsFromToChief()
    expect(rows.length).toBeGreaterThan(0)
    const row = rows.at(-1)
    expect(row).toMatchObject({
      type: 'user',
      origin: 'reception',
      replyPurpose: 'notice',
      channelId: 'ds-bot',
      targetType: 'bot',
      targetId: chiefTargetId,
      message: '用户想找你聊聊方案，方便时回复。',
    })
    expect((await orchestratorMailFor()).filter(item => item.message.includes('用户想找你聊聊方案'))).toEqual([])
  })

  it('群内找 Chief 聊天：走原触发的普通渠道回复，不写入主编排收件箱', async () => {
    const read = await callTool(channelTools.read_channel, { resource: `thread/${threadId}`, view: 'meta' })
    expect(read).toContain('channel=ds-bot')
    const raw = await callTool(channelTools.send_channel, {
      purpose: 'answer',
      triggerId: humanTriggerId,
      text: '@Chief 用户想找你聊聊，请答复',
    })
    expect(raw).toMatch(/^queued i:[a-f0-9]+ · purpose=answer · role=reception/)
    const row = (await db.inbox.listRecent(300)).findLast(item => item.replyPurpose === 'answer' && item.triggerId === humanTriggerId)
    expect(row).toMatchObject({
      type: 'user',
      origin: 'reception',
      replyPurpose: 'answer',
      triggerId: humanTriggerId,
      threadId,
      targetType: null,
      targetId: null,
    })
    expect((await orchestratorMailFor()).filter(item => item.message.includes('@Chief 用户想找你聊聊'))).toEqual([])
  })

  it('ask_user 拒绝 Chief 的机器人触发，内部提问不会发给聊天机器人', async () => {
    const error = await callToolError(askUser, {
      triggerId: chiefBotTriggerId,
      question: '请主编排确认是否继续',
      options: [{ label: '继续' }, { label: '停止' }],
    })
    expect(error).toMatch(/仅支持向人类提问|机器人/)
    expect((await db.inbox.listPendingAsk()).some(row => row.triggerId === chiefBotTriggerId)).toBe(false)
  })

  it('delegate_to_orchestrator 拒绝 Chief 的机器人触发，不把机器人聊天当用户委托', async () => {
    const error = await callToolError(delegateToOrchestrator, {
      summary: 'Chief 回复转主编排',
      details: 'Chief 的聊天回复不是用户委托',
      triggerId: chiefBotTriggerId,
    })
    expect(error).toMatch(/机器人|人类|Chief/)
    expect(await orchestratorMailFor(chiefBotTriggerId)).toEqual([])
    expect(await noticeRowsFromToChief()).toEqual([])
  })

  it('回复 Chief 的机器人触发仍是普通聊天回复', async () => {
    await callTool(channelTools.read_channel, { resource: `thread/${threadId}`, view: 'meta' })
    const raw = await callTool(channelTools.send_channel, {
      purpose: 'answer',
      triggerId: chiefBotTriggerId,
      text: '收到，这是普通聊天回复',
    })
    expect(raw).toMatch(/^queued i:[a-f0-9]+ · purpose=answer · role=reception/)
    const row = (await db.inbox.listRecent(300)).findLast(item => item.replyPurpose === 'answer' && item.triggerId === chiefBotTriggerId)
    expect(row).toMatchObject({ type: 'user', origin: 'reception', replyPurpose: 'answer', triggerId: chiefBotTriggerId })
  })
})
