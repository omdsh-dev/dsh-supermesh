import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '../..')
const cli = resolve(root, '.temp/dsh-cli/package.json')
const installation = createRequire(cli)

if (!process.argv[2]) {
  let dir
  for (const phase of ['create', 'restart', 'custom', 'ptc', 'ptc-restart']) {
    if (!phase.endsWith('restart'))
      dir = mkdtempSync(join(root, '.temp/mesh-'))
    const isolatedHome = join(dir, 'home')
    const isolatedProfile = join(isolatedHome, 'profiles/check')
    mkdirSync(isolatedProfile, { recursive: true })
    const { SystemRoot, PATH, ComSpec } = process.env
    const run = spawnSync(process.execPath, [import.meta.filename, phase], {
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
      },
      stdio: 'inherit',
      timeout: 120000,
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
  'ptc-runtime-node': { executionMode: 'persistent-in-memory' },
  'session-persistence-jsonl': { root: join(home, 'sessions') },
  'llm-pi-ai': { providers: { openai: { baseURL: 'https://offline.invalid', models: [{ id: 'gpt-4o' }] } } },
  'agent-default-model': { provider: 'openai', model: 'gpt-4o' },
  'session-title': { fallbackMaxWords: 5, fallbackMaxBytes: 40, maxTitleBytes: 80 },
  'storage-json': { root: join(home, 'storages') },
  'storage-domain': { backend: 'json' },
  'attachment-local': { dshHome: home },
  'session-query-sqlite': { path: ':memory:', openAt: 'never' },
}
const fibers = []
async function mount(plugin, options = {}) {
  const fiber = ctx.plugin(plugin, options)
  fibers.unshift(fiber)
  await fiber.await()
}

async function until(read) {
  const signal = AbortSignal.timeout(30000)
  for (;;) {
    const value = await read()
    if (value)
      return value
    await delay(25, undefined, { signal })
  }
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
    'llm-pi-ai',
    'agent-default-model',
    'session-title',
    'session-query-sqlite',
    'storage',
    'storage-json',
    'storage-domain',
    'workspace',
    'commands',
    'attachment-local',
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
  const bot = await import(pathToFileURL(join(installation.resolve('ds-bot/package.json'), '../index.js')))
  let rt
  await mount({ name: bot.name, inject: bot.inject, apply(context) {
    rt = bot.createRuntime(context, { updateCheck: false, telemetry: false, memoryReview: false })
  } })
  await rt.load()
  await import('tsx')
  const { registerDsBot } = await import('../../src/channel/ds-bot/driver.ts')
  const mesh = ctx.inject(['dsBotPlugins', 'llm'], registerDsBot)
  fibers.unshift(mesh)
  await mesh.await()
  await rt.reconcilePlugins()
  const { db } = await import('../../src/database/index.ts')
  const { chat } = await import('../../src/service/chat.ts')
  const { devops } = await import('../../src/service/devops.ts')
  const { channel } = await import('../../src/service/channel.ts')
  const instance = chat.getChannel('ds-bot')
  const events = []
  ctx.on('session/event', (session, event) => {
    events.push({ ...event, id: session.id })
  })
  ctx.on('agent/assistant-stream', ({ agent, frame }) => {
    if (frame.type === 'start')
      events.push({ id: agent.id, type: 'attempt' })
  })
  const create = meshBotName => devops.save('ds-bot', { createMeshBot: true, enabled: true, meshBotName })
  const send = (sessionId, text) => rt.sendUser({ sessionId, ownerComposer: true, requestId: randomUUID(), content: [{ type: 'text', text }] })
  const receive = text => until(async () => (await db.inbox.listPending('main')).find(row => row.origin === 'channel' && row.message === text))
  async function publish(inbound, message) {
    const { threadId, triggerId } = inbound
    const row = await db.inbox.enqueue({ type: 'user', origin: 'main', kind: 'notice', message, threadId, triggerId })
    const result = await instance.publish(row.id, AbortSignal.timeout(15000))
    assert.equal(result.ok, true, JSON.stringify(result))
    assert.ok(result.remoteId)
    assert.equal((await instance.publish(row.id)).ok, true)
    return result.remoteId
  }
  function checkTurns(id, start, count, attempts = count) {
    const actual = events.slice(start).filter(event => event.id === id)
    assert.equal(actual.filter(e => e.type === 'turn/start').length, count)
    assert.equal(actual.filter(e => e.type === 'attempt').length, attempts)
    assert.equal(actual.filter(e => e.type === 'turn/end').length, count)
    assert.equal(actual.some(e => e.type === 'user/message' && e.data.source.role === 'request'), false)
    assert.equal(actual.some(e => e.type === 'assistant/message' && e.data.message.content.some(block => block.text === '[PASS]')), false)
  }
  try {
    const custom = process.argv[2] === 'custom'
    const fresh = !process.argv[2].endsWith('restart')
    if (custom) {
      const ordinary = await rt.createBot({ name: 'Mesh', pickModel: true })
      await assert.rejects(create(), /bot_name_taken/)
      assert.equal(rt.botOf(ordinary.id).model, undefined)
      const peer = await rt.createBot({ name: 'Other', pickModel: true })
      await rt.createRoom({ name: 'Unrelated', members: [ordinary.id, peer.id], admin: ordinary.id })
      assert.equal((await channel.list('ds-bot'))[0].meshRooms, undefined)
    }
    if (!fresh)
      await chat.reconcile('ds-bot')
    const state = fresh ? await create(custom ? '我的助手' : undefined) : (await channel.list('ds-bot'))[0]
    assert.equal(state.status, 'online')
    if (fresh)
      assert.deepEqual(state.meshRooms, [])
    const id = state.appId
    await rt.catalog({ fresh: true })
    assert.equal(rt.cachedCatalog().filter(entry => entry.ref === rt.botOf(id).model).length, 1)
    assert.equal((await rt.catalog()).some(entry => entry.ref === 'supermesh/mesh'), false)
    assert.notEqual(rt.cachedDefault(), 'supermesh/mesh')
    const sid = rt.chatOf(id)
    const agent = await rt.resolveAgent(sid)
    if (fresh)
      await until(() => events.some(e => e.id === sid && e.type === 'turn/end'))
    await agent.whenIdle()
    assert.equal(rt.botOf(id).name, custom ? '我的助手' : fresh ? 'Mesh' : 'Mesh Atlas')
    assert.equal(rt.botOf(id).role, fresh || ptc ? 'Workspaces·GitHub/GitLab' : 'Supermesh 任务协调')
    assert.match(rt.botOf(id).instructions, /Supermesh/)
    if (!fresh)
      assert.equal(rt.botOf(id).instructions, '自定义 Supermesh 描述')
    assert.equal((await create()).appId, id)
    if (!fresh) {
      assert.ok((await rt.chatPage(id)).items.some(item => item.text === 'first notification'))
      await devops.save('ds-bot', { enabled: false })
      await send(sid, 'while disabled')
      await agent.whenIdle()
      assert.equal((await devops.save('ds-bot', { enabled: true })).appId, id)
    }
    await rt.syncModels()
    const question = `hello ${process.argv[2]}`
    const start = events.length
    await send(sid, question)
    const dm = await receive(question)
    await publish(dm, 'hello back')
    await agent.whenIdle()
    checkTurns(sid, start, 1)
    assert.equal((await db.trigger.listByChannelSince('ds-bot', '')).some(row => row.text === 'while disabled'), false)
    const lines = (await rt.chatPage(id)).items.filter(item => item.text === question || item.text === 'hello back')
    assert.equal(lines.at(-2).turn, lines.at(-1).turn)
    assert.equal(lines.at(-1).kind, 'bot')
    const notified = events.length
    await publish(dm, fresh ? 'first notification' : 'second notification')
    await agent.whenIdle()
    checkTurns(sid, notified, 1, 0)
    const delivery = events.slice(notified).filter(e => e.id === sid)
    const posts = delivery.filter(e => e.type === 'user/message' && e.data.source.role === 'post')
    assert.equal(posts.length, 1)
    assert.equal(posts[0].data.source.silent, undefined)
    assert.ok(delivery.findIndex(e => e.type === 'turn/start') < delivery.indexOf(posts[0]))
    assert.ok(delivery.indexOf(posts[0]) < delivery.findIndex(e => e.type === 'turn/end'))
    if (fresh) {
      const ask = await db.inbox.enqueueAsk({ type: 'user', origin: 'main', message: '选择一个项目？', threadId: dm.threadId, triggerId: dm.triggerId })
      assert.equal((await instance.publish(ask.id)).ok, true)
      const prompt = (await rt.chatPage(id)).items.find(item => item.text?.startsWith(ask.message))
      await send(sid, `${prompt.text.split('\n').map(line => `> ${line}`).join('\n')}\n\n1`)
      await until(async () => (await db.inbox.findById(ask.id)).answer === '1')
      const answered = events.length
      await publish(dm, '已选择第一个项目。')
      await agent.whenIdle()
      const replies = events.slice(answered).filter(e => e.id === sid && e.type === 'assistant/message')
      assert.equal(replies.length, 1)
      assert.equal(replies[0].data.message.content[0].text, '已选择第一个项目。')
    }
    if (fresh && !custom) {
      await rt.updateBot(id, { name: 'Mesh Atlas', role: ptc ? '' : 'Supermesh 任务协调', instructions: '自定义 Supermesh 描述' })
      const other = await rt.createBot({ name: 'Other', pickModel: true })
      const threads = new Set([dm.threadId])
      for (const [text, reply] of [['report current progress', 'Ready for review'], ['identify blockers', 'No blockers']]) {
        const workId = randomUUID()
        const from = other.id
        const senderAddress = rt.returnAddress({ sessionId: rt.chatOf(from), botId: from })
        const payload = { role: 'request', fromId: from, fromName: other.name, toId: id, text, source: { senderName: other.name }, when: 'now', exchangeId: workId, pairExchange: { id: workId, from, to: id, work: workId } }
        rt.openCall({ workId, callerBotId: from, calleeBotId: id, returnAddr: senderAddress, title: text, sessionId: sid, initialMessage: { dedupKey: `call:${workId}:request`, senderAddress, senderBotId: from, bodyPreview: text, payload } })
        await rt.kickScheduler({ botId: id, workId, throwOnError: true })
        const delegated = await receive(text)
        assert.ok(!threads.has(delegated.threadId))
        threads.add(delegated.threadId)
        await publish(delegated, reply)
        await agent.whenIdle()
        const closed = await until(() => rt.closedWorkOf(workId))
        assert.equal(closed.work.resultSummary, reply)
        const late = await db.inbox.enqueue({ type: 'user', origin: 'main', kind: 'notice', message: 'late reply', threadId: delegated.threadId, triggerId: delegated.triggerId })
        assert.equal((await instance.publish(late.id)).ok, false)
        assert.ok(!(await rt.chatPage(id)).items.some(item => item.text === 'late reply'))
      }
      await Promise.all(['A', 'B'].map(name => rt.createRoom({ name, members: [id, other.id], admin: name === 'A' ? id : other.id })))
    }
    if (!custom) {
      const rooms = Object.values(rt.state.rooms).sort((a, b) => a.name.localeCompare(b.name))
      assert.deepEqual(rooms.map(room => room.name), ['A', 'B'])
      const [view] = await channel.list('ds-bot')
      assert.deepEqual(view.meshRooms.sort((a, b) => a.name.localeCompare(b.name)), rooms.map(room => ({ chatId: `room:${id}:${room.id}`, name: room.name })))
      const before = events.length
      const prompts = fresh ? ['你好', 'inspect B'] : ['再问一次', 'inspect B again']
      await Promise.all(rooms.map((room, i) => send(room.id, `@Mesh Atlas ${prompts[i]}`)))
      const messages = await Promise.all(prompts.map(receive))
      assert.notEqual(messages[0].threadId, messages[1].threadId)
      const replies = fresh ? ['收到，我现在检查。', 'B only'] : ['重新收到了。', 'B again']
      const receipts = await Promise.all(messages.map((message, i) => publish(message, replies[i])))
      for (const [i, room] of rooms.entries()) {
        await (await rt.resolveAgent(room.sessions[id])).whenIdle()
        await until(async () => !(await rt.mobileEndpoint('room-chat', { roomId: room.id })).running)
        checkTurns(room.sessions[id], before, 1)
        const book = `group-${room.id}`
        const rows = rt.ledger.records(book)
        const answers = rows.filter(row => row.botId === id && row.text === replies[i])
        assert.equal(answers.length, 1)
        assert.ok(rt.ledger.isPersisted(book, answers[0]))
        assert.equal(receipts[i], `room:${id}:${room.id}:${answers[0].seq}`)
        assert.equal(rows.some(row => row.reason === 'admin-passed' || row.text === replies[1 - i]), false)
      }
      const noticeStart = events.length
      const notice = `group notification ${process.argv[2]}`
      await publish(messages[0], notice)
      await (await rt.resolveAgent(rooms[0].sessions[id])).whenIdle()
      checkTurns(rooms[0].sessions[id], noticeStart, 0)
      assert.equal(rt.ledger.records(`group-${rooms[0].id}`).filter(row => row.text === notice).length, 1)
      const { threadId, triggerId } = messages[1]
      const ask = await db.inbox.enqueueAsk({ type: 'user', origin: 'main', message: '通道准备好了吗？', threadId, triggerId })
      assert.equal((await instance.publish(ask.id)).ok, true)
      const prompt = rt.ledger.records(`group-${rooms[1].id}`).find(row => row.botId === id && row.text?.startsWith(ask.message))
      assert.match(prompt.text, /引用这条消息.*@Mesh Atlas /)
      assert.ok(!prompt.text.includes(ask.id) && !prompt.text.includes('answer'))
      await send(rooms[1].id, '@Mesh Atlas 可以了，试试')
      await until(async () => (await db.inbox.findById(ask.id)).answer === '可以了，试试')
      await (await rt.resolveAgent(rooms[1].sessions[id])).whenIdle()
      await until(async () => !(await rt.mobileEndpoint('room-chat', { roomId: rooms[1].id })).running)
      const followup = await db.inbox.enqueueAsk({ type: 'user', origin: 'main', message: `选择部署环境？${process.argv[2]}`, threadId, triggerId })
      assert.equal((await instance.publish(followup.id)).ok, true)
      const sent = rt.ledger.records(`group-${rooms[1].id}`).find(row => row.botId === id && row.text?.startsWith(followup.message))
      await send(rooms[1].id, `${sent.text.split('\n').map(line => `> ${line}`).join('\n')}\n\n测试环境`)
      await until(async () => (await db.inbox.findById(followup.id)).answer === '测试环境')
      await (await rt.resolveAgent(rooms[1].sessions[id])).whenIdle()
      await until(async () => !(await rt.mobileEndpoint('room-chat', { roomId: rooms[1].id })).running)
      const chatId = `room:${id}:${rooms[1].id}`
      await devops.save('ds-bot', { chatConfig: {
        observer: { enabled: false, quietSeconds: 0 },
        groups: [{ chatId, passiveGroupEnabled: true, passiveMessageCount: 1, passiveTicketPolicy: 'auto_create' }],
      } })
      const plain = `请跟进构建失败 ${process.argv[2]}`
      const passiveStart = events.length
      await send(rooms[1].id, plain)
      const batches = async () => (await db.trigger.listByChannelSince('ds-bot', '')).filter(row => row.ref === 'passive_batch')
      const batch = await until(async () => (await batches()).find(row => row.text.includes(plain)))
      assert.equal(batch.mentioned, 0)
      await until(async () => !(await rt.mobileEndpoint('room-chat', { roomId: rooms[1].id })).running)
      assert.equal((await batches()).length, fresh ? 1 : 2)
      checkTurns(rooms[1].sessions[id], passiveStart, 0)
      if (!fresh) {
        const otherId = rooms[1].admin
        await assert.rejects(chat.deleteMeshBot(otherId), /mesh_bot_changed/)
        assert.equal((await channel.list('ds-bot'))[0].status, 'online')
        const deleted = await chat.deleteMeshBot(state.providerId)
        assert.equal(deleted.status, 'unconfigured')
        assert.equal(deleted.configured, false)
        assert.equal(deleted.enabled, false)
        assert.equal(deleted.providerId, '')
        assert.equal(await db.channelAccount.findById('ds-bot:bot'), undefined)
        assert.equal(rt.botOf(id), undefined)
        assert.equal(rt.botOf(otherId).name, 'Other')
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
      await assert.rejects(chat.deleteMeshBot(id), /mesh_bot_main/)
      assert.equal((await channel.list('ds-bot'))[0].status, 'online')
      await rt.setMain(id, false)
      await devops.save('ds-bot', { enabled: false })
      const removed = chat.deleteMeshBot(id)
      const replacement = create('我的助手')
      const stale = assert.rejects(chat.deleteMeshBot(id), /mesh_bot_changed/)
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
    await chat.stop()
    await rt.ledger.flush()
    await db.destroy()
  }
}
finally {
  for (const fiber of fibers)
    await fiber.dispose()
  await ctx.fiber.dispose()
}
