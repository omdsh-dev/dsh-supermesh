import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { join, relative, resolve } from 'node:path'
import process from 'node:process'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '../..')
const cli = resolve(process.env.MESH_BOT_CLI ?? join(root, '.temp/dsh-cli/package.json'))
const dsBotCli = resolve(process.env.MESH_BOT_DS_BOT ?? cli)
const installation = createRequire(cli)
const dsBotInstallation = createRequire(dsBotCli)
const slowReply = process.argv.includes('--slow-reply')

if (!process.argv[2] || process.argv[2] === '--slow-reply') {
  let dir
  for (const phase of ['create', 'restart', 'custom', 'ptc', 'ptc-restart']) {
    if (!phase.endsWith('restart'))
      dir = mkdtempSync(join(root, '.temp/mesh-'))
    const isolatedHome = join(dir, 'home')
    const isolatedProfile = join(isolatedHome, 'profiles/check')
    mkdirSync(isolatedProfile, { recursive: true })
    const { SystemRoot, PATH, ComSpec } = process.env
    const run = spawnSync(process.execPath, [import.meta.filename, phase, ...process.argv.slice(2)], {
      cwd: dir,
      env: {
        SystemRoot,
        PATH,
        ComSpec,
        HOME: dir,
        USERPROFILE: dir,
        APPDATA: dir,
        LOCALAPPDATA: dir,
        TMP: dir,
        TEMP: dir,
        DSH_HOME: isolatedHome,
        DSH_PROFILE_DIR: isolatedProfile,
        DSH_PROFILE: 'check',
        DSH_PERMISSION_MODE: process.env.DSH_PERMISSION_MODE,
        DSH_TELEMETRY_DISABLED: '1',
        TSX_TSCONFIG_PATH: join(root, 'tsconfig.json'),
        MESH_BOT_CLI: process.env.MESH_BOT_CLI,
        MESH_BOT_DS_BOT: process.env.MESH_BOT_DS_BOT,
        ELECTRON_RUN_AS_NODE: process.env.ELECTRON_RUN_AS_NODE,
      },
      stdio: 'inherit',
      timeout: slowReply ? 300000 : 120000,
    })
    if (run.error)
      throw run.error
    assert.equal(run.status, 0, phase)
  }
  process.exit(0)
}

assert.equal(process.env.DSH_HOME, join(process.cwd(), 'home'))
assert.equal(process.env.DSH_PROFILE_DIR, join(process.cwd(), 'home/profiles/check'))
assert.ok(process.cwd().startsWith(join(root, '.temp/mesh-')))
registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith('@deepseek-ai/')
      ? next(specifier, { ...context, parentURL: pathToFileURL(cli).href })
      : next(specifier, context)
  },
})
const load = name => import(pathToFileURL(installation.resolve(`@deepseek-ai/${name}`)))
const { Context } = await load('cordis')
const ctx = new Context()
const home = process.env.DSH_HOME
const ptc = process.argv[2].startsWith('ptc')
const config = {
  'sandbox-policy': { mode: process.env.DSH_PERMISSION_MODE ?? 'workspace-write', workspaceRoot: home },
  'session-persistence-jsonl': { root: join(home, 'sessions') },
  'agent-default-model': { provider: 'offline', model: 'chief' },
  'session-title': { fallbackMaxWords: 5, fallbackMaxBytes: 40, maxTitleBytes: 80 },
  'storage-json': { root: join(home, 'storages') },
  'storage-domain': { backend: 'json' },
  'attachment-local': { dshHome: home },
  'session-query-sqlite': { path: ':memory:', openAt: 'never' },
  'host-webserver': { host: '127.0.0.1', port: 0 },
}
const fibers = []
let stopProjects
let releaseServer
const workspacePath = item => ctx.workspaceRegistry.environments.mainDirectory(item.defaultEnvironmentId)

async function mount(plugin, options = {}) {
  const fiber = ctx.plugin(plugin, options)
  fibers.unshift(fiber)
  await fiber.await()
}

function initRepository(directory, remote) {
  mkdirSync(directory, { recursive: true })
  if (existsSync(join(directory, '.git')))
    return directory
  const run = (...args) => {
    const result = spawnSync('git', args, { cwd: directory, encoding: 'utf8', windowsHide: true })
    assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr || result.error?.message || ''}`)
  }
  run('init')
  run('remote', 'add', 'origin', remote)
  return directory
}

async function until(read) {
  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    const value = await read()
    if (value)
      return value
    await delay(25)
  }
  assert.fail(`Timed out waiting for ${read}`)
}

try {
  for (const name of [
    'session-persistence-jsonl',
    'session-data-persisted',
    'session-store',
    'session-projection',
    'agent',
    'llm',
    'system-prompt',
    'tools',
    ...(ptc
      ? ['fs-local', 'subprocess-local', 'sandbox-local', 'sandbox-policy', 'working-directory', 'ptc-runtime-node', 'tool-registry-ptc']
      : ['tool-registry-native']),
    'agent-loop',
    'agent-default-model',
    'session-title',
    'session-query-sqlite',
    'storage',
    'storage-json',
    'storage-domain',
    'workspace',
    'commands',
    'attachment-local',
    'host-webserver',
    'client-connection',
    'client-file-upload',
    'typert-registry',
    'api-remote-access',
    'api-gateway',
    'api-session-controller',
  ]) {
    const mod = await load(`dsh-${name}`)
    await mount(mod.default ?? mod, config[name])
  }
  const { ChiefModel } = await import('./mesh-chief.mjs')
  const model = new ChiefModel()
  ctx.llm.registerAdapter(['offline'], model)
  const bot = await import(pathToFileURL(join(dsBotInstallation.resolve('ds-bot/package.json'), '../index.js')))
  let rt
  await mount({ name: bot.name, inject: bot.inject, apply(context) {
    rt = bot.createRuntime(context, { updateCheck: false, telemetry: false, memoryReview: false })
  } })
  await rt.load()
  ctx.on('llm/stream', (options, next) => {
    const owner = rt.groupOwners.get(rt.originalSessionId(options) ?? options.sessionId)
    if (owner)
      model.rooms.set(options.sessionId, owner.roomId)
    return next()
  })
  await import('tsx')
  const { registerDsBot, meshWorkspaceDirectories } = await import('../../src/channel/bot/ds-bot/driver.ts')
  const mesh = ctx.inject(['dsBotPlugins', 'llm'], registerDsBot)
  fibers.unshift(mesh)
  await mesh.await()
  await rt.reconcilePlugins()
  const { db } = await import('../../src/database/index.ts')
  const { enqueueQuestion } = await import('../../src/channel/bot/ds-bot/question.ts')
  const { bot: botService } = await import('../../src/service/bot.ts')
  const { channel } = await import('../../src/service/channel.ts')
  const { project: projects } = await import('../../src/service/project.ts')
  const { server } = await import('../../src/server/index.ts')
  releaseServer = server(ctx, { admit: event => ctx.connection.admit({ headers: event.req.headers }) })
  stopProjects = projects.start()
  const instance = botService.getChannel('ds-bot')
  const events = []
  ctx.on('session/event', (session, event) => {
    events.push({ ...event, id: session.id })
  })
  ctx.on('agent/assistant-stream', ({ agent, frame }) => {
    if (frame.type === 'start')
      events.push({ id: agent.id, type: 'attempt' })
  })
  const create = meshBotName => channel.save('ds-bot', { createMeshBot: true, enabled: true, meshBotName })
  const send = (sessionId, text) => rt.sendUser({ sessionId, ownerComposer: true, requestId: randomUUID(), content: [{ type: 'text', text }] })
  const triggers = () => db.trigger.listByChannelSince('ds-bot', '')
  const receive = text => until(async () => {
    const rows = (await db.inbox.listPending('reception')).filter(row => row.origin === 'channel' && row.message === text)
    if (rows.length)
      assert.equal(rows.length, 1, text)
    return rows[0]
  })
  async function publish(inbound, message) {
    const { threadId, triggerId } = inbound
    const row = await db.inbox.enqueue({ type: 'user', origin: 'orchestrator', kind: 'notice', message, threadId, triggerId })
    const result = await instance.publish(row.id, AbortSignal.timeout(15000))
    assert.equal(result.ok, true, JSON.stringify(result))
    assert.ok(result.remoteId)
    assert.equal((await instance.publish(row.id)).ok, true)
    return result.remoteId
  }
  function checkTurns(id, start, count, attempts = count) {
    const actual = events.slice(start).filter(event => event.id === id)
    const errors = actual.filter(e => e.type === 'tool/result' && e.data.message.isError)
    assert.deepEqual(errors.map(e => e.data.message.content), [])
    assert.equal(actual.filter(e => e.type === 'turn/start').length, count)
    assert.equal(actual.filter(e => e.type === 'attempt').length, attempts)
    assert.equal(actual.filter(e => e.type === 'turn/end').length, count)
    assert.equal(actual.some(e => e.type === 'user/message' && e.data.source.role === 'request'), false)
    assert.equal(actual.some(e => e.type === 'assistant/message' && e.data.message.content.some(block => block.text === '[PASS]')), false)
  }
  try {
    const custom = process.argv[2] === 'custom'
    const fresh = !process.argv[2].endsWith('restart')
    let unrelatedRoom
    if (custom) {
      const ordinary = await rt.createBot({ name: 'Mesh', pickModel: true })
      await assert.rejects(create(), /bot_name_taken/)
      assert.equal(rt.botOf(ordinary.id).model, undefined)
      const peer = await rt.createBot({ name: 'Other', pickModel: true })
      unrelatedRoom = await rt.createRoom({ name: 'Unrelated', members: [ordinary.id, peer.id], admin: ordinary.id })
      assert.equal((await channel.list('ds-bot'))[0].meshRooms, undefined)
    }
    if (!fresh)
      await botService.reconcile('ds-bot')
    const state = fresh ? await create(custom ? '我的助手' : undefined) : (await channel.list('ds-bot'))[0]
    assert.equal(state.status, 'online')
    if (fresh)
      assert.deepEqual(state.meshRooms, [])
    const id = state.appId
    if (custom && unrelatedRoom) {
      const directory = initRepository(join(process.cwd(), 'unrelated'), 'https://example.invalid/example/unrelated.git')
      await rt.updateRoom(unrelatedRoom.id, { workDir: directory })
      assert.equal(meshWorkspaceDirectories().has(directory), false, 'Mesh 不在的群目录不得进入宿主工作区同步')
      await projects.sync()
      assert.equal(ctx.workspaceRegistry.list().some(item => relative(directory, workspacePath(item)) === ''), false, 'Mesh 不在的群目录不得自动登记')
      assert.equal((await db.repository.listAll()).some(row => relative(directory, row.directory) === ''), false, 'Mesh 不在的群目录不得生成项目')
    }
    await rt.catalog({ fresh: true })
    assert.equal(rt.botOf(id).model, 'supermesh/mesh')
    assert.equal(rt.cachedCatalog().filter(entry => entry.ref === rt.botOf(id).model).length, 1)
    assert.equal((await rt.catalog()).some(entry => entry.ref === 'supermesh/mesh'), false)
    assert.notEqual(rt.cachedDefault(), 'supermesh/mesh')
    const sid = rt.chatOf(id)
    const agent = await rt.resolveAgent(sid)
    if (fresh)
      await until(() => events.some(e => e.id === sid && e.type === 'turn/end'))
    await agent.whenIdle()
    assert.equal(rt.botOf(id).name, custom ? '我的助手' : fresh ? 'Mesh' : 'Mesh Atlas')
    assert.equal(rt.botOf(id).role, fresh || ptc ? 'Engineering delivery' : 'Supermesh 任务协调')
    if (fresh)
      assert.equal(rt.botOf(id).instructions, '管理所有工作区的工程任务，协调跨项目开发与交付。持续跟进 GitHub / GitLab 上的 Issue、PR、MR 和 CI，分派开发任务、追踪进度、处理阻塞，直到交付完成。')
    else
      assert.equal(rt.botOf(id).instructions, '自定义 Supermesh 描述')
    assert.equal((await create()).appId, id)
    if (!fresh) {
      assert.ok((await rt.chatPage(id)).items.some(item => item.text === 'first notification'))
      await channel.save('ds-bot', { enabled: false })
      await send(sid, 'while disabled')
      await agent.whenIdle()
      assert.equal((await channel.save('ds-bot', { enabled: true })).appId, id)
    }
    await rt.syncModels()
    const before = await triggers()
    const question = `hello ${process.argv[2]}`
    const start = events.length
    await send(sid, question)
    const dm = await receive(question)
    await publish(dm, 'hello back')
    await agent.whenIdle()
    checkTurns(sid, start, 1)
    assert.equal((await triggers()).length, before.length + 1)
    assert.equal((await triggers()).some(row => row.text === 'while disabled'), false)
    const exchange = (await rt.chatPage(id)).items.filter(item => item.text === question || item.text === 'hello back')
    assert.equal(exchange.at(-2).turn, exchange.at(-1).turn)
    assert.equal(exchange.at(-1).kind, 'bot')
    const notified = events.length
    const notification = fresh ? 'first notification' : 'second notification'
    await publish(dm, notification)
    await agent.whenIdle()
    checkTurns(sid, notified, 1, 0)
    const lines = (await rt.chatPage(id)).items.filter(item => item.text === notification)
    assert.equal(lines.length, 1)
    assert.equal(lines[0].kind, 'post')
    const delivery = events.slice(notified).filter(e => e.id === sid)
    const posts = delivery.filter(e => e.type === 'user/message' && e.data.source.role === 'post')
    assert.equal(posts.length, 1)
    assert.equal(posts[0].data.source.senderSessionId, id)
    assert.equal(posts[0].data.source.senderName, rt.botOf(id).name)
    assert.equal(posts[0].data.source.silent, undefined)
    assert.ok(delivery.findIndex(e => e.type === 'turn/start') < delivery.indexOf(posts[0]))
    assert.ok(delivery.indexOf(posts[0]) < delivery.findIndex(e => e.type === 'turn/end'))
    if (fresh) {
      await send(sid, '帮我选一个项目')
      const project = await receive('帮我选一个项目')
      const ask = await db.inbox.enqueueAsk({ type: 'user', origin: 'orchestrator', message: '选择一个项目？\n1. Atlas\n2. Supermesh', threadId: project.threadId, triggerId: project.triggerId })
      assert.equal((await instance.publish(ask.id)).ok, true)
      await agent.whenIdle()
      const prompt = (await rt.chatPage(id)).items.find(item => item.text?.startsWith(ask.message))
      assert.equal(prompt.kind, 'bot')
      assert.equal(rt.state.questions[sid], undefined)
      const answered = events.length
      await send(sid, `${prompt.text.split('\n').map(line => `> ${line}`).join('\n')}\n\n1`)
      await until(async () => (await db.inbox.findById(ask.id)).answer === '1')
      await publish(project, '已选择第一个项目。')
      await agent.whenIdle()
      checkTurns(sid, answered, 1)
      const replies = events.slice(answered).filter(e => e.id === sid && e.type === 'assistant/message')
      assert.equal(replies.length, 1)
      assert.equal(replies[0].data.message.content[0].text, '已选择第一个项目。')
      const colorStart = events.length
      await send(sid, '帮我选一个颜色')
      const color = await receive('帮我选一个颜色')
      const count = (await triggers()).length
      const choice = await enqueueQuestion(
        { threadId: color.threadId, triggerId: color.triggerId, projectId: null },
        { question: '请选择颜色？', options: [{ label: '红色' }, { label: '蓝色' }] },
      )
      const sent = await instance.publish(choice.id, AbortSignal.timeout(15000))
      assert.equal(sent.ok, true, JSON.stringify(sent))
      await agent.whenIdle()
      const card = rt.state.questions[sid]
      const turn = events.slice(colorStart).filter(event => event.id === sid)
      assert.equal(turn.filter(event => event.type === 'turn/start').length, 1)
      const result = turn.find(event => event.type === 'tool/result')
      assert.equal(card?.question, '请选择颜色？', JSON.stringify({ sent, result: result?.data.message }))
      assert.deepEqual(card.options.map(option => option.label), ['红色', '蓝色'])
      assert.equal(sent.remoteId, `question:dm:${id}:${card.callId}:${card.id}`)
      await rt.answerQuestion(sid, card.id, { selected: ['蓝色'] })
      await until(async () => (await db.inbox.findById(choice.id)).answer === '蓝色')
      await publish(color, '已选择蓝色。')
      await agent.whenIdle()
      assert.equal(rt.state.questions[sid], undefined)
      assert.equal((await db.inbox.findById(ask.id)).answer, '1')
      assert.equal((await triggers()).length, count)
      const confirmations = (await rt.chatPage(id)).items.filter(item => item.text === '已选择蓝色。')
      assert.equal(confirmations.length, 1)
      assert.equal(confirmations[0].kind, 'bot')
    }
    if (fresh && !custom) {
      await rt.updateBot(id, { name: 'Mesh Atlas', role: ptc ? '' : 'Supermesh 任务协调', instructions: '自定义 Supermesh 描述' })
      const other = await rt.createBot({ name: 'Chief' })
      const otherSid = rt.chatOf(other.id)
      await until(() => events.some(event => event.id === otherSid && event.type === 'turn/end'))
      await (await rt.resolveAgent(otherSid)).whenIdle()
      const noticeText = `Mesh 给 Chief 的单向通知 ${randomUUID()}`
      const noticeId = `supermesh:notice:${randomUUID()}`
      const notice = await db.inbox.enqueueNotice({
        id: noticeId,
        type: 'user',
        origin: 'orchestrator',
        kind: 'notice',
        replyPurpose: 'notice',
        dedupeKey: noticeId,
        channelId: 'ds-bot',
        targetType: 'bot',
        targetId: other.id,
        message: noticeText,
      })
      const noticeStart = events.length
      const sentNotice = await instance.publish(notice.id, AbortSignal.timeout(15000))
      assert.equal(sentNotice.ok, true, JSON.stringify(sentNotice))
      assert.equal(sentNotice.remoteId, `post:supermesh:notice:${notice.id}`)
      assert.equal((await db.inbox.findById(notice.id))?.status, 'done')
      assert.equal((await db.inbox.findById(notice.id))?.deliveryState, 'sent')
      assert.equal((await db.inbox.findById(notice.id))?.dedupeKey, noticeId)
      assert.equal((await db.inbox.enqueueNotice({ ...notice, id: noticeId, dedupeKey: noticeId })).id, notice.id)
      await until(() => events.slice(noticeStart).some(event => event.id === otherSid
        && event.type === 'user/message'
        && event.data.source.role === 'note'
        && event.data.source.idempotencyKey === `supermesh:notice:${notice.id}`
        && JSON.stringify(event.data.content).includes(noticeText)))
      await until(() => events.slice(noticeStart).some(event => event.id === otherSid && event.type === 'turn/start'))
      await until(() => events.slice(noticeStart).some(event => event.id === otherSid && event.type === 'turn/end'))
      await (await rt.resolveAgent(otherSid)).whenIdle()
      const noticeDelivery = events.slice(noticeStart).filter(event => event.id === otherSid)
      assert.equal(noticeDelivery.filter(event => event.type === 'user/message' && event.data.source.role === 'note').length, 1)
      assert.equal(noticeDelivery.some(event => event.type === 'user/message' && event.data.source.silent === true), false)
      const duplicateNotice = await instance.publish(notice.id, AbortSignal.timeout(15000))
      assert.equal(duplicateNotice.ok, true, JSON.stringify(duplicateNotice))
      await delay(100)
      assert.equal(events.slice(noticeStart).filter(event => event.id === otherSid && event.type === 'user/message' && event.data.source.role === 'note').length, 1)
      const failedNoticeId = `supermesh:notice:missing:${randomUUID()}`
      const failedNotice = await db.inbox.enqueueNotice({
        id: failedNoticeId,
        type: 'user',
        origin: 'orchestrator',
        kind: 'notice',
        replyPurpose: 'notice',
        dedupeKey: failedNoticeId,
        channelId: 'ds-bot',
        targetType: 'bot',
        targetId: `missing-${randomUUID()}`,
        message: '目标不存在',
      })
      const failedDelivery = await instance.publish(failedNotice.id, AbortSignal.timeout(15000))
      assert.equal(failedDelivery.ok, false, JSON.stringify(failedDelivery))
      assert.notEqual((await db.inbox.findById(failedNotice.id))?.status, 'done')
      const threads = new Set([dm.threadId])
      const longRequest = `请完整核对这段超过八十个字符的 Bot 委托正文并返回结论：${'第1部分、第2部分、第3部分、第4部分、第5部分、第6部分、第7部分。'.repeat(2)}`
      assert.ok(longRequest.length > 80)
      for (const [text, reply] of [[longRequest, 'Ready for review'], ['identify blockers', 'No blockers']]) {
        const workId = randomUUID()
        const from = other.id
        const senderAddress = rt.returnAddress({ sessionId: rt.chatOf(from), botId: from })
        const payload = { role: 'request', fromId: from, fromName: other.name, toId: id, text, source: { senderName: other.name }, when: 'now', exchangeId: workId, pairExchange: { id: workId, from, to: id, work: workId } }
        rt.openCall({ workId, callerBotId: from, calleeBotId: id, returnAddr: senderAddress, title: text, sessionId: sid, initialMessage: { dedupKey: `call:${workId}:request`, senderAddress, senderBotId: from, bodyPreview: text, payload } })
        await rt.kickScheduler({ botId: id, workId, throwOnError: true })
        const delegated = await receive(text)
        assert.equal(delegated.message, text)
        assert.ok(!delegated.message.startsWith('[Work'))
        assert.ok(delegated.message.length > 80)
        assert.ok(!threads.has(delegated.threadId))
        threads.add(delegated.threadId)
        await publish(delegated, reply)
        const closed = await until(() => rt.closedWorkOf(workId))
        assert.equal(closed.work.resultSummary, reply)
        await agent.whenIdle()
        const late = await db.inbox.enqueue({ type: 'user', origin: 'orchestrator', kind: 'notice', message: 'late reply', threadId: delegated.threadId, triggerId: delegated.triggerId })
        assert.equal((await instance.publish(late.id)).ok, false)
        assert.ok(!(await rt.chatPage(id)).items.some(item => item.text === 'late reply'))
      }
      await Promise.all(['A', 'B'].map(name => rt.createRoom({ name, members: [id, other.id], admin: name === 'A' ? id : other.id })))
    }
    if (!custom) {
      const rooms = Object.values(rt.state.rooms).sort((a, b) => a.name.localeCompare(b.name))
      assert.deepEqual(rooms.map(room => room.name), ['A', 'B'])
      const [view] = await channel.list('ds-bot')
      assert.deepEqual(view.meshRooms.map(({ chatId, name }) => ({ chatId, name })).sort((a, b) => a.name.localeCompare(b.name)), rooms.map(room => ({ chatId: `room:${id}:${room.id}`, name: room.name })))
      const directory = initRepository(join(process.cwd(), 'Atlas'), 'https://example.invalid/example/atlas.git')
      if (fresh) {
        await rt.updateRoom(rooms[0].id, { workDir: directory, notice: '部署前请先审核。' })
        assert.deepEqual([...meshWorkspaceDirectories()], [directory], '只同步 Mesh 所在群的目录')
        assert.equal(ctx.workspaceRegistry.list().some(item => relative(directory, workspacePath(item)) === ''), false, '同步前群目录不得已是宿主工作区')
        assert.equal((await db.repository.listAll()).some(row => relative(directory, row.directory) === ''), false, '同步前群目录不得已有项目')
      }
      await projects.sync()
      const registered = ctx.workspaceRegistry.list().filter(item => relative(directory, workspacePath(item)) === '')
      assert.equal(registered.length, 1, '从未登记的群目录必须自动登记为宿主工作区')
      const workspace = registered[0]
      const repository = await db.repository.findByWorkspace(workspace.id)
      const project = repository ? await db.project.findById(repository.projectId) : undefined
      assert.ok(repository && project, '自动登记的工作区必须生成项目')
      assert.equal(project.enabled, 1)
      assert.equal(repository.enabled, 1)
      assert.equal(repository.remoteUrl, 'https://example.invalid/example/atlas')
      const atlasRoom = (await channel.list('ds-bot'))[0].meshRooms.find(room => room.chatId === `room:${id}:${rooms[0].id}`)
      assert.equal(atlasRoom.projectStatus, 'matched')
      assert.deepEqual(atlasRoom.projects, [{ id: project.id, name: 'Atlas' }])
      await db.project.setEnabled(project.id, false, new Date().toISOString())
      await projects.sync()
      assert.equal((await db.project.findById(project.id)).enabled, 0, '手动停用的项目不得在群目录同步时被重新启用')
      await db.project.setEnabled(project.id, true, new Date().toISOString())
      if (fresh) {
        const done = await rt.addRoomTodo(rooms[0].id, '归档旧版本')
        await rt.setRoomTodoDone(rooms[0].id, done.id, true)
        await rt.addRoomTodo(rooms[0].id, '检查 CI')
      }
      const [adminRoom, memberRoom] = rooms
      const records = room => rt.ledger.records(`group-${room.id}`)
      const running = async room => (await rt.mobileEndpoint('room-chat', { roomId: room.id })).running
      const idle = room => until(async () => !(await running(room)))
      const before = events.length
      const offsets = rooms.map(room => records(room).length)
      const prompts = fresh ? ['你好', 'inspect B'] : ['再问一次', 'inspect B again']
      await Promise.all(rooms.map((room, i) => send(room.id, `@Mesh Atlas ${prompts[i]}`)))
      const messages = await Promise.all(prompts.map(receive))
      assert.notEqual(messages[0].threadId, messages[1].threadId)
      assert.notEqual(messages[0].triggerId, messages[1].triggerId)
      for (const row of messages) {
        assert.match(row.triggerId, /^ds-bot:[\w-]{16}$/)
        assert.equal(row.id, `${row.triggerId}:inbox:main`)
      }
      assert.deepEqual(messages.map(row => row.projectId), [null, null])
      const threads = await Promise.all(messages.map(row => db.thread.findById(row.threadId)))
      assert.equal(threads[0].projectId, null)
      const { readChatContext } = await import('../../src/ai/_shared/tools/channel.ts')
      const { requireMeshProject } = await import('../../src/ai/_shared/tools/mesh.ts')
      const contexts = await Promise.all(threads.map(thread => readChatContext(thread, { role: 'orchestrator' })))
      for (const [i, context] of contexts.entries()) {
        assert.equal(context.channel, 'ds-bot')
        assert.equal(context.scope, 'group')
        assert.equal(context.chatId, `room:${id}:${rooms[i].id}`)
      }
      const [atlas, unrelated] = contexts.map(context => context.room)
      assert.equal(atlas.name, 'A')
      assert.equal(atlas.mode, 'admin')
      assert.equal(atlas.notice, '部署前请先审核。')
      assert.equal(atlas.openTodoCount, 1)
      assert.deepEqual(atlas.openTodos, ['检查 CI'])
      assert.equal(atlas.rosterComplete, true)
      assert.equal('directories' in atlas, false)
      assert.deepEqual(atlas.members.map(({ name, admin, self }) => ({ name, admin, self })), [
        { name: 'Mesh Atlas', admin: true, self: true },
        { name: 'Chief', admin: false, self: false },
      ])
      assert.equal(atlas.projectSource, 'workspace')
      assert.deepEqual(atlas.projects, [{ id: project.id, name: 'Atlas' }])
      assert.equal(atlas.defaultProjectId, project.id)
      assert.equal(unrelated.projectSource, 'none')
      assert.deepEqual(unrelated.projects, [])
      assert.equal(unrelated.notice, undefined)
      assert.equal(unrelated.name, 'B')
      const restricted = (await readChatContext(threads[0], { role: 'manager', projectId: randomUUID() })).room
      assert.deepEqual(restricted.projects, [])
      assert.equal(restricted.defaultProjectId, undefined)
      await requireMeshProject([messages[0].threadId], project.id)
      await assert.rejects(requireMeshProject(messages.map(row => row.threadId), project.id), /项目不在当前 DS Bot 群的交付范围/)
      const replies = fresh ? ['收到，我现在检查。', 'B only'] : ['重新收到了。', 'B again']
      const receipts = await Promise.all(messages.map((message, i) => publish(message, replies[i])))
      for (const [i, room] of rooms.entries()) {
        await (await rt.resolveAgent(room.sessions[id])).whenIdle()
        await idle(room)
        checkTurns(room.sessions[id], before, 1)
        const book = `group-${room.id}`
        const rows = rt.ledger.records(book)
        const answers = rows.filter(row => row.botId === id && row.text === replies[i])
        assert.equal(answers.length, 1)
        assert.ok(rt.ledger.isPersisted(book, answers[0]))
        assert.equal(receipts[i], `room:${id}:${room.id}:${answers[0].seq}`)
        const detail = await botService.getRoomDetail('ds-bot', `room:${id}:${room.id}`)
        const pair = detail.messages.filter(item => item.triggerId === messages[i].triggerId)
        assert.equal(pair.length, 2)
        assert.ok(pair.every(item => item.threadId === messages[i].threadId))
        assert.equal(rows.slice(offsets[i]).some(row => row.reason === 'admin-passed' || row.text === replies[1 - i]), false)
      }
      const noticeStart = events.length
      const notice = `group notification ${process.argv[2]}`
      await publish(messages[0], notice)
      await (await rt.resolveAgent(rooms[0].sessions[id])).whenIdle()
      checkTurns(rooms[0].sessions[id], noticeStart, 0)
      assert.equal(rt.ledger.records(`group-${rooms[0].id}`).filter(row => row.text === notice).length, 1)
      const { readChatArchive } = await import('../../src/channel/chat/archive.ts')
      const chief = rt.botOf(memberRoom.admin)
      const pattern = `native-${randomUUID()}`
      for (const room of rooms)
        await rt.postToRoom(room, chief, `${pattern} ${room.name}`, { quiet: true, progress: true })
      for (const [i, message] of messages.entries()) {
        const expected = `${pattern} ${rooms[i].name}`
        const archive = await readChatArchive('ds-bot', contexts[i].chatId)
        assert.equal(archive.some(row => row.text.includes(pattern)), false)
        const recent = await instance.read(`thread/${message.threadId}`, 0, 1, undefined, { latest: true })
        assert.equal(recent.items[0].body, expected)
        const matches = await instance.read(`trigger/${message.triggerId}`, 0, 10, undefined, { latest: true, pattern })
        assert.deepEqual(matches.items.map(({ actor, body }) => [actor, body]), [['Chief', expected]])
        assert.deepEqual(await readChatArchive('ds-bot', contexts[i].chatId), archive)
      }
      if (!fresh) {
        const ticket = await db.ticket.createWithThreads(project.id, '排查构建', [messages[0].threadId])
        assert.equal((await db.thread.findById(messages[0].threadId)).projectId, project.id)
        await delay(1_000)
        assert.equal((await db.inbox.listByTicket(ticket.id)).filter(row => row.origin === 'system').length, 0, '建票不得自动入队系统回执')
        assert.equal(rt.ledger.records(`group-${rooms[0].id}`).some(row => row.text?.includes(ticket.id)), false, '群聊建票不得自动发通知')
        assert.equal(rt.ledger.records(`group-${rooms[1].id}`).some(row => row.text?.includes(ticket.id)), false, '其他群不得收到建票通知')
      }
      const waiting = async (room, since) => {
        assert.equal(records(room).some(row => row.seq > since && row.reason === 'admin-passed'), false, room.name)
        assert.equal(await running(room), true, room.name)
      }
      const finish = async (room, inbound, text, since) => {
        await waiting(room, since)
        const receipt = await publish(inbound, text)
        await idle(room)
        const rows = records(room).filter(row => row.seq > since)
        const answers = rows.filter(row => row.botId === id && row.text === text)
        assert.equal(answers.length, 1)
        assert.equal(receipt, `room:${id}:${room.id}:${answers[0].seq}`)
        assert.equal(rows.some(row => row.reason === 'admin-passed'), false)
      }
      if (fresh) {
        const triageStart = events.length
        const since = adminRoom.seq
        await send(adminRoom.id, '@Mesh Atlas /triage')
        const triage = await receive('/triage')
        await waiting(adminRoom, since)
        if (slowReply && !ptc) {
          await delay(125000)
          await waiting(adminRoom, since)
          assert.equal(events.slice(triageStart).some(event => event.id === adminRoom.sessions[id] && event.type === 'turn/end'), false)
          process.stdout.write('Mesh group still running after 125s without a reply\n')
        }
        const question = await db.inbox.enqueueAsk({ type: 'user', origin: 'orchestrator', message: '要整理哪个项目？', threadId: triage.threadId, triggerId: triage.triggerId })
        const sent = (await botService.flushAll()).find(outcome => outcome.id === question.id)
        assert.equal(sent?.ok, true, JSON.stringify(sent))
        await idle(adminRoom)
        const questions = records(adminRoom).filter(row => row.seq > since && row.botId === id && row.text?.startsWith(question.message))
        assert.equal(questions.length, 1)
        assert.equal(records(adminRoom).some(row => row.seq > since && row.reason === 'admin-passed'), false)
        await send(adminRoom.id, `${questions[0].text.split('\n').map(line => `> ${line}`).join('\n')}\n\nSupermesh`)
        await until(async () => (await db.inbox.findById(question.id)).answer === 'Supermesh')
        await finish(adminRoom, triage, '开始整理 Supermesh。', questions[0].seq)
        checkTurns(adminRoom.sessions[id], triageStart, 2)
      }
      const { threadId, triggerId } = messages[1]
      const ask = await db.inbox.enqueueAsk({ type: 'user', origin: 'orchestrator', message: '通道准备好了吗？', threadId, triggerId })
      assert.equal((await instance.publish(ask.id)).ok, true)
      const prompt = records(memberRoom).findLast(row => row.botId === id && row.text?.startsWith(ask.message))
      assert.match(prompt.text, /引用这条消息.*@Mesh Atlas /)
      assert.ok(!prompt.text.includes(ask.id) && !prompt.text.includes('answer'))
      const answer = events.length
      await send(memberRoom.id, '@Mesh Atlas 可以了，试试')
      await until(async () => (await db.inbox.findById(ask.id)).answer === '可以了，试试')
      await finish(memberRoom, messages[1], '现在试一下。', prompt.seq)
      checkTurns(memberRoom.sessions[id], answer, 1)
      const followup = await db.inbox.enqueueAsk({ type: 'user', origin: 'orchestrator', message: `选择部署环境？${process.argv[2]}`, threadId, triggerId })
      assert.equal((await instance.publish(followup.id)).ok, true)
      const sent = records(memberRoom).find(row => row.botId === id && row.text?.startsWith(followup.message))
      await send(memberRoom.id, `${sent.text.split('\n').map(line => `> ${line}`).join('\n')}\n\n测试环境`)
      await until(async () => (await db.inbox.findById(followup.id)).answer === '测试环境')
      await finish(memberRoom, messages[1], '已选择测试环境。', sent.seq)
      if (fresh) {
        const addressed = '请单独回复这条消息'
        const otherStart = events.length
        await send(adminRoom.id, `@Chief ${addressed}`)
        await until(() => events.slice(otherStart).some(event => event.id === adminRoom.sessions[memberRoom.admin] && event.type === 'turn/end'))
        await idle(adminRoom)
        checkTurns(adminRoom.sessions[id], otherStart, 0)
        assert.equal((await db.inbox.listPending('orchestrator')).some(row => row.message.includes(addressed)), false)
        const goal = '请核验暗号橙子'
        const result = '核验通过，暗号是橙子。'
        const delegatedStart = memberRoom.seq
        const count = (await triggers()).length
        model.plan(memberRoom, { goal }, { text: '已委派。' }, { expected: result, text: '已收到核验结果。' })
        await send(memberRoom.id, '@Chief 请委派 Mesh 核验暗号')
        const delegated = await receive(goal)
        assert.equal(delegated.threadId, messages[1].threadId)
        const trigger = await db.trigger.findById(delegated.triggerId)
        assert.equal(trigger.human, 0)
        assert.equal(trigger.text, goal)
        const { resolveChatTriggerAuthority } = await import('../../src/service/admission.ts')
        const authority = await resolveChatTriggerAuthority(trigger)
        assert.equal(authority.senderId, `ds-bot:${id}:bot:${chief.id}`)
        assert.equal(authority.canDispatch, false)
        await finish(memberRoom, delegated, result, delegatedStart)
        const delegatedRows = records(memberRoom).filter(row => row.seq > delegatedStart)
        const answer = delegatedRows.find(row => row.botId === id && row.text === result)
        assert.equal(answer.route.kind, 'result')
        assert.deepEqual(answer.route.to, [chief.id])
        assert.equal(delegatedRows.filter(row => row.botId === chief.id && row.text === '已收到核验结果。').length, 1)
        assert.equal((await triggers()).length, count + 1)
        const invite = '@Chief 请回答暗号橙子'
        const reply = 'Chief 答复：橙子。'
        const inviteStart = memberRoom.seq
        const inviteTurns = events.length
        model.plan(memberRoom, { expected: '请回答暗号橙子', text: reply })
        await send(memberRoom.id, '@Mesh Atlas 这次演练的暗号核对过了吗？')
        const inbound = await receive('这次演练的暗号核对过了吗？')
        await publish(inbound, invite)
        await until(() => records(memberRoom).some(row => row.seq > inviteStart && row.botId === chief.id && row.text === reply))
        await idle(memberRoom)
        checkTurns(memberRoom.sessions[chief.id], inviteTurns, 1)
        const invitedRows = records(memberRoom).filter(row => row.seq > inviteStart)
        assert.equal(invitedRows.filter(row => row.botId === id && row.text === invite).length, 1)
        assert.equal(invitedRows.filter(row => row.botId === chief.id && row.text === reply).length, 1)
        assert.equal(records(adminRoom).some(row => row.text?.includes('橙子')), false)
        const broadcastStart = memberRoom.seq
        await send(memberRoom.id, '@all 请报告进度')
        await finish(memberRoom, await receive('@all 请报告进度'), '进度正常。', broadcastStart)
        await rt.updateRoom(memberRoom.id, { mode: 'everyone' })
        for (const [i, room] of rooms.entries()) {
          const text = `普通群消息 ${room.name}`
          const seq = room.seq
          const turnStart = events.length
          await send(room.id, text)
          const inbound = await receive(text)
          assert.equal(inbound.threadId, messages[i].threadId)
          await finish(room, inbound, `已收到 ${room.name}`, seq)
          checkTurns(room.sessions[id], turnStart, 1)
        }
        await rt.updateRoom(memberRoom.id, { mode: 'admin' })
      }
      const chatId = `room:${id}:${rooms[1].id}`
      await channel.save('ds-bot', { chatConfig: {
        observer: { enabled: false, quietSeconds: 0 },
        groups: [{ chatId, passiveGroupEnabled: true, passiveMessageCount: 1, passiveTicketPolicy: 'auto_create' }],
      } })
      const plain = `请跟进构建失败 ${process.argv[2]}`
      const passiveStart = events.length
      await send(memberRoom.id, plain)
      const batches = async () => (await triggers()).filter(row => row.ref === 'passive_batch')
      const batch = await until(async () => (await batches()).find(row => row.text.includes(plain)))
      assert.equal(batch.mentioned, 0)
      assert.match(batch.id, /^ds-bot:[\w-]{16}$/)
      await idle(memberRoom)
      assert.equal((await batches()).length, fresh ? 1 : 2)
      checkTurns(memberRoom.sessions[id], passiveStart, 0)
      if (!fresh) {
        const otherId = rooms[1].admin
        await assert.rejects(botService.deleteRole(otherId), /mesh_bot_changed/)
        assert.equal((await channel.list('ds-bot'))[0].status, 'online')
        const deleted = await botService.deleteRole(state.providerId)
        assert.equal(deleted.status, 'unconfigured')
        assert.equal(deleted.configured, false)
        assert.equal(deleted.enabled, false)
        assert.equal(deleted.providerId, '')
        assert.equal(await db.channelAccount.findById('ds-bot:bot'), undefined)
        assert.equal(rt.botOf(id), undefined)
        assert.equal(rt.botOf(otherId).name, 'Chief')
        for (const room of rooms)
          assert.deepEqual(rt.roomOf(room.id).members, [otherId])
        assert.equal(rt.roomOf(rooms[0].id).admin, null)
        assert.equal(rt.roomOf(rooms[1].id).admin, otherId)
        assert.equal((await batches()).length, 2)
      }
    }
    if (custom) {
      const ordinary = rt.findBot('Mesh')
      await rt.setMain(ordinary.id, true)
      await rt.setMain(id, true)
      await assert.rejects(botService.deleteRole(id), /mesh_bot_main/)
      assert.equal((await channel.list('ds-bot'))[0].status, 'online')
      await rt.setMain(id, false)
      await channel.save('ds-bot', { enabled: false })
      const removed = botService.deleteRole(id)
      const replacement = create('我的助手')
      const stale = assert.rejects(botService.deleteRole(id), /mesh_bot_changed/)
      const [deleted, next] = await Promise.all([removed, replacement, stale])
      assert.equal(deleted.configured, false)
      assert.notEqual(next.providerId, id)
      assert.equal(next.status, 'online')
      assert.equal(rt.botOf(next.providerId).name, '我的助手')
      assert.equal(rt.botOf(ordinary.id).name, 'Mesh')
      assert.equal((await channel.meshBot()).appId, next.providerId)
      const nextSid = rt.chatOf(next.providerId)
      await until(() => events.some(e => e.id === nextSid && e.type === 'turn/end'))
      await (await rt.resolveAgent(nextSid)).whenIdle()
    }
    process.stdout.write(`Mesh ${process.argv[2]} passed\n`)
  }
  finally {
    await stopProjects?.()
    releaseServer?.()
    await botService.stop()
    await rt.ledger.flush()
    await db.destroy()
  }
}
finally {
  for (const fiber of fibers)
    await fiber.dispose()
  await ctx.fiber.dispose()
}
