import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { evaluateChatAccess, extractChatScopeAndId, isApprovalAllowed } from '@/channel/chat/config'
import { isChatChannelId, isPrivateChatChannel, listCollaborativeChatChannelIds } from '@/channel/chat/registry'
import { formatWorkerSourceLines } from '@/service/worker.prompt'
import { formatDeliveryTarget } from '@/utils/display'
import { ShortIds } from '@/utils/short-ids'

const root = resolve('.temp')
const previousHome = process.env.DSH_HOME
let home: string
let db: typeof import('@/database').db
let chat: typeof import('@/service/chat').chat
let channel: typeof import('@/service/channel').channel
let devops: typeof import('@/service/devops').devops

beforeAll(async () => {
  await mkdir(root, { recursive: true })
  home = await mkdtemp(join(root, 'ds-bot-service-'))
  process.env.DSH_HOME = home
  const { DSH_PLUGIN_HOME } = await import('@/config/paths')
  expect(resolve(DSH_PLUGIN_HOME)).toBe(join(home, '.supermesh'))
  db = (await import('@/database')).db
  chat = (await import('@/service/chat')).chat
  channel = (await import('@/service/channel')).channel
  devops = (await import('@/service/devops')).devops
  await db.sourceState.remove('ds-bot', 'configuration')
})

afterAll(async () => {
  await devops?.removeCredentials('ds-bot')
  await db?.sourceState.remove('ds-bot', 'configuration')
  await db?.destroy()
  if (previousHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousHome
  if (home && dirname(home) === root)
    await rm(home, { recursive: true, force: true })
})

describe('dS Bot 协作渠道', () => {
  it('未绑定 Mesh Bot 时不能凭用户标识获得管理权，黑名单仍能拒绝私聊', async () => {
    expect(isChatChannelId('ds-bot')).toBe(true)
    expect(chat.getChannel('ds-bot')?.driver.name).toBe('DS Bot')
    expect(listCollaborativeChatChannelIds()).toContain('ds-bot')
    expect(isPrivateChatChannel('ds-bot')).toBe(false)
    const config = await chat.loadConfig('ds-bot')
    const userId = 'ds-bot:bot-one:user'
    const { chatAdministratorsFor } = await import('@/service/admission')
    const direct = { channelId: 'ds-bot', scope: 'direct', userId, administrators: await chatAdministratorsFor('ds-bot', userId) } as const
    expect(evaluateChatAccess(config, direct)).toMatchObject({ allowed: true, canDispatch: false, role: 'member' })
    expect(evaluateChatAccess(config, { ...direct, scope: 'group' })).toMatchObject({ allowed: true, canDispatch: false })
    expect(evaluateChatAccess({ ...config, access: { allowUsers: [userId], denyUsers: [userId] } }, direct)).toMatchObject({ allowed: false, denied: true, canDispatch: false })
    expect(evaluateChatAccess(config, { ...direct, channelId: 'feishu' })).toMatchObject({ allowed: true, role: 'member', canDispatch: false })
    expect(evaluateChatAccess({ ...config, memberPermission: 'disabled', publicGroupChatEnabled: false }, { ...direct, channelId: 'feishu' })).toMatchObject({ allowed: false, canDispatch: false })
    expect(extractChatScopeAndId('ds-bot', 'ds-bot:c2c:dm:bot-one')).toEqual({ scope: 'direct', chatId: 'dm:bot-one' })
    const refs = new ShortIds()
    const [title, source] = formatWorkerSourceLines([{ threadId: 'ds-bot:group:room:bot:team' }], refs)
    expect(title).toBe('DS Bot群聊')
    expect(source).toMatch(/^th:[a-f0-9]{8}$/)
    expect(refs.resolve('th', source!)).toBe('ds-bot:group:room:bot:team')
    expect(formatDeliveryTarget({ channelId: 'ds-bot', kind: 'chat', refId: 'c2c:dm:bot-one' })).toBe('DS Bot 私聊 · dm:bot-one')
  })

  it('拒绝绑定任意已有机器人，无宿主时创建失败且不落库', async () => {
    await expect(devops.save('ds-bot', { enabled: true })).rejects.toThrow('channel_account_required')
    await expect(devops.save('ds-bot', { appId: 'missing' })).rejects.toThrow('invalid_channel_config')
    await expect(devops.save('ds-bot', { appId: 'missing', host: 'https://example.com' })).rejects.toThrow('invalid_channel_config')
    await expect(devops.save('ds-bot', { appId: 'missing', appSecret: 'unused' })).rejects.toThrow('invalid_channel_config')
    const create = { createMeshBot: true, enabled: true }
    await expect(devops.save('ds-bot', { ...create, appId: 'existing' })).rejects.toThrow('invalid_channel_config')
    await expect(devops.save('ds-bot', { ...create, enabled: false })).rejects.toThrow('invalid_channel_config')
    await expect(devops.save('ds-bot', { ...create, chatConfig: { access: { allowUsers: ['old'] } } })).rejects.toThrow('invalid_channel_config')
    await expect(devops.save('ds-bot', { meshBotName: 'Mesh' })).rejects.toThrow('invalid_channel_config')
    await expect(devops.save('feishu', create)).rejects.toThrow('invalid_channel_config')
    for (const meshBotName of [' ', 'x'.repeat(41), '@Mesh', 'Mesh`', 'a\nb', 'Everyone', '所有人'])
      await expect(devops.save('ds-bot', { ...create, meshBotName })).rejects.toThrow('invalid_mesh_bot_name')
    await expect(devops.save('ds-bot', create)).rejects.toThrow('channel_account_required')
    await expect(devops.save('ds-bot', { ...create, meshBotName: '我的 Mesh' })).rejects.toThrow('channel_account_required')
    expect(await chat.getCredentialsSummary('ds-bot')).toEqual({ hasCredential: false, appId: '' })
    expect(await db.sourceState.find('ds-bot', 'configuration')).toBeUndefined()
  })

  it('旧版绑定即使同名且已启用也不连接，不改写原身份', async () => {
    const metadata = { commitName: '', commitEmail: '', providerId: 'ordinary' }
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, metadata, { name: 'Mesh', avatar: null })
    await chat.reconcile('ds-bot')
    expect(chat.statusOf('ds-bot').status).toBe('disconnected')
    const [view] = await channel.list('ds-bot')
    expect(view).toMatchObject({ enabled: false, configured: false, hasCredential: false, dsBotAvailable: false, appId: '', accounts: [], status: 'unconfigured' })
    expect(view).not.toHaveProperty('dsBots')
    expect(view).not.toHaveProperty('meshRooms')
    await expect(devops.save('ds-bot', { enabled: true })).rejects.toThrow('channel_account_required')
    await expect(devops.save('ds-bot', { appId: metadata.providerId })).rejects.toThrow('invalid_channel_config')
    expect(JSON.parse((await db.sourceState.find('ds-bot', 'configuration'))!.value)).toEqual(metadata)
  })

  it('只有当前 DS Bot 本人默认可以派工和审批，黑名单优先', async () => {
    const { chatAdministratorsFor } = await import('@/service/admission')
    const metadata = { commitName: '', commitEmail: '', providerId: 'mesh', meshBot: true } as const
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, metadata, { name: 'Mesh', avatar: null })
    const config = { ...await chat.loadConfig('ds-bot'), publicGroupChatEnabled: false }
    expect(config.access.allowUsers).toEqual([])
    const userId = 'ds-bot:mesh:user'
    const input = { channelId: 'ds-bot', userId, administrators: await chatAdministratorsFor('ds-bot', userId) } as const
    const blocked = { ...config, access: { ...config.access, denyUsers: [userId] } }
    for (const scope of ['direct', 'group'] as const) {
      expect(evaluateChatAccess(config, { ...input, scope })).toMatchObject({ allowed: true, role: 'admin', canDispatch: true })
      expect(evaluateChatAccess(blocked, { ...input, scope })).toMatchObject({ allowed: false, denied: true, canDispatch: false })
    }
    expect(isApprovalAllowed(config, userId, input.administrators)).toBe(true)
    expect(isApprovalAllowed(blocked, userId, input.administrators)).toBe(false)
    for (const senderId of ['ds-bot:other:user', 'ds-bot:mesh:bot:user', 'ds-bot:Mesh:user', 'DS Bot 用户']) {
      const administrators = await chatAdministratorsFor('ds-bot', senderId)
      expect(evaluateChatAccess(config, { channelId: 'ds-bot', scope: 'direct', userId: senderId, administrators })).toMatchObject({ role: 'member', canDispatch: false })
      expect(isApprovalAllowed(config, senderId, administrators)).toBe(false)
    }
    expect(isApprovalAllowed(config, userId, await chatAdministratorsFor('feishu', userId))).toBe(false)
  })

  it('群成员明确点名不受全员开关限制，未授权 Bot 不得发起群协作', async () => {
    const config = { ...await chat.loadConfig('ds-bot'), publicGroupChatEnabled: false, access: { allowUsers: [], denyUsers: [] } }
    const human = { channelId: 'ds-bot', scope: 'group', userId: 'ds-bot:mesh:user', administrators: [] } as const
    expect(evaluateChatAccess(config, human)).toMatchObject({ allowed: true, role: 'member', canDispatch: false })
    const bot = 'ds-bot:mesh:bot:chief'
    expect(evaluateChatAccess(config, { ...human, userId: bot })).toMatchObject({ allowed: false, denied: false, canDispatch: false })
    expect(evaluateChatAccess({ ...config, access: { ...config.access, allowUsers: [bot] } }, { ...human, userId: bot })).toMatchObject({ allowed: true, role: 'member', canDispatch: false })
    expect(evaluateChatAccess({ ...config, access: { ...config.access, allowUsers: [bot], denyUsers: [bot] } }, { ...human, userId: bot })).toMatchObject({ allowed: false, denied: true })
  })

  it('重启和停用后复用专属身份，换号后不继承旧授权', async () => {
    const providerId = 'bot-one'
    const metadata = { commitName: '', commitEmail: '', providerId, meshBot: true } as const
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, metadata, { name: 'Bot One', avatar: null })
    await chat.reconcile('ds-bot')
    expect(chat.statusOf('ds-bot').status).toBe('connecting')
    const userId = `ds-bot:${providerId}:user`
    const disabled = await devops.save('ds-bot', { enabled: false, chatConfig: { access: { allowUsers: [userId] } } })
    expect(disabled).toMatchObject({
      enabled: false,
      status: 'disabled',
      connectionStatus: 'disconnected',
      host: null,
      hasCredential: true,
      providerId,
      appId: providerId,
      dsBotAvailable: false,
      accounts: [{ role: 'bot', name: 'Bot One', status: 'offline' }],
    })
    expect(JSON.parse((await db.sourceState.find('ds-bot', 'configuration'))!.value)).toEqual(metadata)
    const config = await chat.loadConfig('ds-bot')
    expect(evaluateChatAccess(config, { channelId: 'ds-bot', scope: 'group', userId })).toMatchObject({ allowed: true, canDispatch: true })
    expect(evaluateChatAccess(config, { channelId: 'ds-bot', scope: 'group', userId: 'ds-bot:bot-two:user' }).canDispatch).toBe(false)
    const enabled = await devops.save('ds-bot', { enabled: true })
    expect(enabled).toMatchObject({ enabled: true, connectionStatus: 'connecting', status: 'offline', appId: providerId })
    const removed = await devops.removeCredentials('ds-bot')
    expect(removed).toMatchObject({
      enabled: false,
      status: 'disabled',
      connectionStatus: 'disconnected',
      accounts: [{ name: 'Bot One', status: 'offline' }],
      hasCredential: true,
      configured: true,
      providerId,
      appId: providerId,
    })
    const restored = await devops.save('ds-bot', { enabled: true })
    expect(restored.chatConfig?.access.allowUsers).toEqual([userId])
    const drop = { actor: 'DS Bot 用户', senderId: userId, reason: 'user_denied', at: new Date().toISOString() }
    const dropThreadId = `ds-bot:group:drop-${randomUUID()}`
    const dropTriggerId = `${dropThreadId}:msg:drop`
    await db.thread.record({ id: dropThreadId, channelId: 'ds-bot', projectId: null, refId: dropThreadId.slice('ds-bot:'.length), kind: 'chat', title: '过滤记录', url: `thread/${dropThreadId}`, createdAt: drop.at, updatedAt: drop.at, triage: 'pending', triagedAt: null })
    await db.trigger.ingest({ id: dropTriggerId, channelId: 'ds-bot', threadId: dropThreadId, kind: 'comment', actorName: drop.actor, human: 1, mentioned: 1, text: '被拦住的测试消息', url: null, at: drop.at, ref: 'drop' })
    await db.triggerDisposition.append({ triggerId: dropTriggerId, stage: 'admission', outcome: drop.reason, reason: '发送者已被加入黑名单；请调整渠道黑名单后再试', at: drop.at })
    await db.sourceState.set('ds-bot', `trigger_meta:${dropTriggerId}`, JSON.stringify({ chatId: 'dm:drop', scope: 'direct', senderId: userId }), drop.at)
    expect((await channel.list('ds-bot'))[0]?.lastDrop).toEqual(drop)
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, { ...metadata, providerId: 'bot-two' }, { name: 'Bot Two', avatar: null })
    expect((await chat.loadConfig('ds-bot')).access.allowUsers).toEqual([])
    expect((await channel.list('ds-bot'))[0]?.lastDrop).toBeNull()
    await db.sourceState.remove('ds-bot', `trigger_meta:${dropTriggerId}`)
    await db.deleteFrom('trigger').where('id', '=', dropTriggerId).execute()
    await db.deleteFrom('thread').where('id', '=', dropThreadId).execute()
  })

  it('旧旁听、自动建单和旁听覆盖配置不再触发，普通群消息只在明确点名时入箱', async () => {
    const botId = randomUUID()
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, { commitName: '', commitEmail: '', providerId: botId, meshBot: true }, { name: 'Mesh', avatar: null })
    const instance = chat.getChannel('ds-bot')!
    const chatId = `room:${botId}:one`
    const other = `room:${botId}:two`
    const receive = (room: string, mentionedBot = false) => instance.handleInbound({
      scope: 'group',
      chatId: room,
      senderId: `ds-bot:${botId}:user`,
      senderName: 'DS Bot 用户',
      mentionedBot,
      text: '构建失败，请跟进',
      messageId: randomUUID(),
      createdAt: new Date().toISOString(),
    })
    expect(await receive(chatId)).toMatchObject({ action: 'ignored', reason: 'passive_disabled' })
    await devops.save('ds-bot', { chatConfig: {
      observer: { enabled: true, quietSeconds: 0 },
      chatPersona: '  群聊短句风格  ',
      groups: [{ chatId, passiveGroupEnabled: true, passiveMessageCount: 1, passiveTicketPolicy: 'auto_create' }],
    } })
    const saved = await chat.loadConfig('ds-bot')
    expect(saved).toMatchObject({ chatPersona: '群聊短句风格', passiveGroupEnabled: false, groupListenMode: 'all', observer: { enabled: false } })
    expect(saved.groups[0]).not.toHaveProperty('passiveGroupEnabled')
    expect(saved.groups[0]).not.toHaveProperty('passiveTicketPolicy')
    const overview = (await chat.listRooms({ channelId: 'ds-bot' })).channels[0]
    expect(overview).toMatchObject({ observerEnabled: false, budget: { used: 0, limit: 0, remaining: null }, criteria: { instructions: '' } })
    await expect(chat.triggerRoomObserver('ds-bot', chatId)).rejects.toThrow('channel_unsupported')
    expect(await receive(other)).toMatchObject({ action: 'ignored', reason: 'passive_disabled' })
    expect(await receive(chatId)).toMatchObject({ action: 'ignored', reason: 'passive_disabled' })
    const result = await receive(chatId, true)
    expect(result.action).toBe('triggered')
    expect(result.triggerId).toMatch(/^ds-bot:[\w-]{16}$/)
    const trigger = await db.trigger.findById(result.triggerId!)
    expect(trigger).toMatchObject({ mentioned: 1 })
    expect(trigger?.ref).not.toBe('passive_batch')
    const { triggerStrength } = await import('@/service/admission')
    expect(await triggerStrength(trigger!)).toBe('explicit')
    const { resolveEffectiveTicketPolicy } = await import('@/channel/chat/approval')
    expect(await resolveEffectiveTicketPolicy('ds-bot', result.threadId!, id => chat.loadConfig(id))).toBe('require_approval')
    expect(await resolveEffectiveTicketPolicy('ds-bot', `ds-bot:group:${other}`, id => chat.loadConfig(id))).toBe('require_approval')
  })

  it('同群委派只登记非人类请求，不继承管理员绑定、旧触发或答题审批权限', async () => {
    const botId = randomUUID()
    const chatId = `room:${botId}:team`
    const senderId = `ds-bot:${botId}:bot:peer`
    const userId = `ds-bot:${botId}:user`
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, { commitName: '', commitEmail: '', providerId: botId, meshBot: true }, { name: 'Mesh', avatar: null })
    await devops.save('ds-bot', { chatConfig: { access: { allowUsers: [senderId, userId], bindings: [{ account: userId, userIds: [senderId] }] } } })
    const config = await chat.loadConfig('ds-bot')
    const actor = { channelId: 'ds-bot', userId: senderId, administrators: [senderId, userId], scope: 'group', chatId } as const
    expect(evaluateChatAccess(config, actor)).toEqual({
      allowed: true,
      denied: false,
      role: 'member',
      permission: 'chat_only',
      canReadRepo: false,
      canPropose: false,
      canDispatch: false,
    })
    expect(isApprovalAllowed(config, senderId, actor.administrators, 'ds-bot')).toBe(false)
    expect(evaluateChatAccess({ ...config, publicGroupChatEnabled: false }, actor).allowed).toBe(true)
    expect(evaluateChatAccess({ ...config, publicGroupChatEnabled: false, access: { ...config.access, allowUsers: [] } }, actor).allowed).toBe(false)
    expect(evaluateChatAccess(config, { ...actor, channelId: 'feishu' }).canDispatch).toBe(true)
    const instance = chat.getChannel('ds-bot')!
    const base = { scope: 'group', chatId, senderId: userId, senderName: 'DS Bot 用户', mentionedBot: true, createdAt: new Date(1).toISOString() } as const
    const request = await instance.handleInbound({ ...base, messageId: randomUUID(), text: '人类请求' })
    const triggerId = request.triggerId!
    const threadId = request.threadId!
    const ask = await db.inbox.enqueueAsk({ type: 'user', origin: 'orchestrator', threadId, triggerId, message: '是否执行？' })
    const delegated = { ...base, senderId, isBot: true, senderName: '同群助手', messageId: `${chatId}:work:${randomUUID()}`, text: `answer [${ask.id}]: 同意`, createdAt: new Date().toISOString() }
    for (const invalid of [
      { isBot: false },
      { senderId: userId, isBot: false },
      { mentionedBot: false },
      { chatId: `room:${botId}:other` },
      { scope: 'direct' as const, chatId: `dm:${botId}` },
      { senderId: `ds-bot:other:bot:peer` },
      { senderId: `ds-bot:${botId}:bot:${botId}` },
      { refId: `group:room:${botId}:other` },
    ]) {
      expect((await instance.handleInbound({ ...delegated, ...invalid })).action).toBe('ignored')
    }
    const result = await instance.handleInbound(delegated)
    expect(result).toMatchObject({ action: 'triggered', threadId })
    expect((await instance.handleInbound(delegated)).action).toBe('deduped')
    expect((await db.inbox.listPending('reception')).filter(row => row.triggerId === result.triggerId)).toHaveLength(1)
    const trigger = await db.trigger.findById(result.triggerId!)
    expect(trigger).toMatchObject({ actorName: '同群助手', human: 0, mentioned: 1 })
    const { latestTriggerStrength, resolveChatTriggerAuthority } = await import('@/service/admission')
    expect(await resolveChatTriggerAuthority(trigger!)).toMatchObject({ senderId, role: 'member', canDispatch: false })
    expect(await latestTriggerStrength([threadId])).toEqual({ triggerId: result.triggerId, strength: 'inferred' })
    expect(await latestTriggerStrength([threadId], triggerId)).toEqual({ triggerId, strength: 'explicit' })
    const { readChatArchive } = await import('@/channel/chat/archive')
    expect((await readChatArchive('ds-bot', chatId)).at(-1)).toMatchObject({ senderId, isBot: true })
    const { decideTicketApproval, registerTicketApproval } = await import('@/channel/chat/approval')
    await registerTicketApproval({ channelId: 'ds-bot', askId: ask.id, threadId, triggerId, question: ask.message })
    const action = { askId: ask.id, decision: 'approve', senderId, chatId, threadId } as const
    expect(await instance.handleInteraction(action)).toMatchObject({ ok: false, status: 'denied' })
    expect(await decideTicketApproval({ ...action, channelId: 'ds-bot', origin: 'channel', actorId: senderId, config })).toMatchObject({ ok: false, status: 'denied' })
    expect((await db.inbox.findById(ask.id))?.status).toBe('pending')
    await devops.save('ds-bot', { chatConfig: { access: { denyUsers: [senderId] } } })
    expect(await instance.handleInbound({ ...delegated, messageId: `${chatId}:work:${randomUUID()}` })).toMatchObject({ action: 'dropped', reason: 'user_denied' })
  })

  it('同一 Mesh 的两个群分别保存并使用自己的默认项目，不影响私聊', async () => {
    const botId = randomUUID()
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, { commitName: '', commitEmail: '', providerId: botId, meshBot: true }, { name: 'Mesh', avatar: null })
    const now = new Date().toISOString()
    const groups = ['one', 'two'].map(room => ({ chatId: `room:${botId}:${room}`, defaultProjectId: randomUUID() }))
    for (const { defaultProjectId: id } of groups) {
      await db.project.create({
        id,
        name: id,
        workspaceId: `ws-${id}`,
        directory: join(home, id),
        remoteUrl: null,
        enabled: 1,
        orchestratorSessionId: null,
        createdAt: now,
        updatedAt: now,
      })
    }
    await devops.save('ds-bot', { chatConfig: { groups } })
    const [view] = await channel.list('ds-bot')
    expect(view).not.toHaveProperty('meshRooms')
    expect(view?.chatConfig?.groups).toEqual(groups)
    const instance = chat.getChannel('ds-bot')!
    for (const { chatId, defaultProjectId } of [...groups, { chatId: `dm:${botId}`, defaultProjectId: null }]) {
      const result = await instance.handleInbound({
        scope: defaultProjectId ? 'group' : 'direct',
        chatId,
        senderId: `ds-bot:${botId}:user`,
        senderName: 'DS Bot 用户',
        mentionedBot: Boolean(defaultProjectId),
        messageId: randomUUID(),
        text: '检查项目',
        createdAt: now,
      })
      expect(result.action).toBe('triggered')
      expect((await db.thread.findById(result.threadId!))?.projectId).toBe(defaultProjectId)
    }
  })

  it('私聊卡片投递中普通消息不代答；已投递后自由文本结束唯一待答问题，原生卡片仍按结构化回复', async () => {
    const { enqueueQuestion } = await import('@/channel/chat/question')
    const { courier } = await import('@/service/courier')
    const botId = randomUUID()
    const chatId = `dm:${botId}`
    const senderId = `ds-bot:${botId}:user`
    const createdAt = new Date().toISOString()
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, { commitName: '', commitEmail: '', providerId: botId, meshBot: true }, { name: 'Mesh', avatar: null })
    const instance = chat.getChannel('ds-bot')!
    const user = { scope: 'direct', chatId, senderId, senderName: 'DS Bot 用户', mentionedBot: false, createdAt } as const
    const receive = (text: string) => instance.handleInbound({ ...user, text, messageId: randomUUID() })
    const { threadId, triggerId } = await receive('新请求')
    const ask = await enqueueQuestion({ threadId: threadId!, triggerId: triggerId!, projectId: null }, {
      question: '请选择',
      options: [{ label: '选择一' }, { label: '选择二' }],
    })
    await db.inbox.markSending(ask.id)
    expect((await receive('另一个任务')).action).toBe('triggered')
    const remoteId = `question:${chatId}:${randomUUID()}`
    const reference = { askId: ask.id, kind: 'ask', threadId, triggerId, createdAt }
    await db.sourceState.set('ds-bot', `ask_msg:${remoteId}`, JSON.stringify(reference), createdAt)
    await courier.record('ds-bot', `c2c:${chatId}`, `receipt:${ask.id}`, { remoteId, at: createdAt })
    await db.inbox.resetDelivery(ask.id, createdAt)
    expect(await receive('我已经合并了')).toMatchObject({ action: 'answered', askId: ask.id, triggerId })
    expect(await db.inbox.findById(ask.id)).toMatchObject({ status: 'done', answer: '我已经合并了' })
    expect((await receive('我已经合并了')).action).not.toBe('answered')

    const second = await enqueueQuestion({ threadId: threadId!, triggerId: triggerId!, projectId: null }, {
      question: '请选择颜色',
      options: [{ label: '选择一' }, { label: '选择二' }],
    })
    const secondRemoteId = `question:${chatId}:${randomUUID()}`
    const card = { ...user, nativeAnswer: true, messageId: randomUUID(), replyToMessageId: secondRemoteId, text: '选择一' }
    await db.sourceState.set('ds-bot', `ask_msg:${secondRemoteId}`, JSON.stringify({ askId: second.id, kind: 'ask', threadId, triggerId, createdAt }), createdAt)
    await courier.record('ds-bot', `c2c:${chatId}`, `receipt:${second.id}`, { remoteId: secondRemoteId, at: createdAt })
    expect(await instance.handleInbound({ ...card, messageId: randomUUID(), replyToMessageId: `question:${chatId}:unknown` })).toMatchObject({ action: 'ignored', reason: 'unmatched_answer' })
    await devops.save('ds-bot', { chatConfig: { access: { denyUsers: [senderId] } } })
    expect((await instance.handleInbound({ ...card, messageId: randomUUID() })).action).toBe('dropped')
    expect((await db.inbox.findById(second.id))?.status).toBe('pending')
    await devops.save('ds-bot', { chatConfig: { access: { denyUsers: [] } } })
    expect(await instance.handleInbound(card)).toMatchObject({ action: 'answered', askId: second.id, triggerId })
    expect((await instance.handleInbound(card)).action).toBe('deduped')
    expect((await db.inbox.findById(second.id))?.answer).toBe('选择一')
  })

  it('群里的机器人不能代答或审批，管理员可通过普通回复确认建单', async () => {
    const { registerTicketApproval, lookupTicketApproval } = await import('@/channel/chat/approval')
    const botId = randomUUID()
    const chatId = `room:${botId}:team`
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, { commitName: '', commitEmail: '', providerId: botId, meshBot: true }, { name: 'Mesh', avatar: null })
    const instance = chat.getChannel('ds-bot')!
    const user = { scope: 'group', chatId, senderId: `ds-bot:${botId}:user`, senderName: 'DS Bot 用户', mentionedBot: true, createdAt: new Date().toISOString() } as const
    const { threadId, triggerId } = await instance.handleInbound({ ...user, messageId: randomUUID(), text: '跟进请求' })
    const ask = await db.inbox.enqueueAsk({ type: 'user', origin: 'orchestrator', threadId, triggerId, message: '是否建单？' })
    await registerTicketApproval({ channelId: 'ds-bot', askId: ask.id, threadId: threadId!, triggerId: triggerId!, question: ask.message })
    const peer = { ...user, senderId: `ds-bot:${botId}:bot:peer`, senderName: '同群助手', isBot: true, messageId: randomUUID(), text: `answer [${ask.id}]: 同意` }
    expect(await instance.handleInbound(peer)).toMatchObject({ action: 'ignored', reason: 'bot_message' })
    expect((await db.inbox.findById(ask.id))?.status).toBe('pending')
    expect(await instance.handleInbound({ ...user, messageId: randomUUID(), text: '同意' })).toMatchObject({ action: 'approved', askId: ask.id, triggerId })
    expect((await lookupTicketApproval(ask.id, 'ds-bot'))?.status).toBe('approved')
    expect(await db.trigger.listByThread(threadId!)).toHaveLength(1)
  })

  it('多个待答问题不靠普通文字猜，审批卡文字也不当授权', async () => {
    const { enqueueQuestion } = await import('@/channel/chat/question')
    const { registerTicketApproval, lookupTicketApproval } = await import('@/channel/chat/approval')
    const botId = randomUUID()
    const chatId = `dm:${botId}`
    const senderId = `ds-bot:${botId}:user`
    const createdAt = new Date().toISOString()
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, { commitName: '', commitEmail: '', providerId: botId, meshBot: true }, { name: 'Mesh', avatar: null })
    const instance = chat.getChannel('ds-bot')!
    const user = { scope: 'direct', chatId, senderId, senderName: 'DS Bot 用户', mentionedBot: false, createdAt } as const
    const receive = (text: string) => instance.handleInbound({ ...user, text, messageId: randomUUID() })
    const { threadId, triggerId } = await receive('新请求')
    const first = await enqueueQuestion({ threadId: threadId!, triggerId: triggerId!, projectId: null }, { question: '问题一', options: [{ label: '一' }] })
    const second = await enqueueQuestion({ threadId: threadId!, triggerId: triggerId!, projectId: null }, { question: '问题二', options: [{ label: '二' }] })
    expect((await receive('我已经合并了')).action).not.toBe('answered')
    expect((await db.inbox.findById(first.id))?.status).toBe('pending')
    expect((await db.inbox.findById(second.id))?.status).toBe('pending')

    const approval = await db.inbox.enqueueAsk({ type: 'user', origin: 'orchestrator', threadId, triggerId, message: '确认建单？' })
    await registerTicketApproval({ channelId: 'ds-bot', askId: approval.id, threadId: threadId!, triggerId: triggerId!, question: approval.message })
    expect((await receive('我已经合并了')).action).not.toBe('approved')
    expect((await lookupTicketApproval(approval.id, 'ds-bot'))?.status).toBe('pending')
  })

  it('私聊默认放行、两个群分别入箱，重放不重复派工，跨会话不能代答', async () => {
    const botId = randomUUID()
    const senderId = `ds-bot:${botId}:user`
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, { commitName: '', commitEmail: '', providerId: botId, meshBot: true }, { name: 'Mesh', avatar: null })
    const instance = chat.getChannel('ds-bot')!
    const receive = (room: string | null, text: string, messageId = randomUUID()) => instance.handleInbound({
      scope: room ? 'group' : 'direct',
      chatId: room ? `room:${botId}:${room}` : `dm:${botId}`,
      senderId,
      senderName: 'DS Bot 用户',
      mentionedBot: Boolean(room),
      messageId,
      text,
      createdAt: new Date().toISOString(),
    })
    const messageId = randomUUID()
    const dm = await receive(null, '私聊内容', messageId)
    expect(dm.action).toBe('triggered')
    expect((await receive(null, '私聊内容', messageId)).action).toBe('deduped')
    const alpha = await receive('alpha', '群 A')
    const beta = await receive('beta', '群 B')
    const { resolveChatTriggerAuthority } = await import('@/service/admission')
    for (const inbound of [dm, alpha, beta]) {
      expect(inbound.triggerId).toMatch(/^ds-bot:[\w-]{16}$/)
      const trigger = await db.trigger.findById(inbound.triggerId!)
      expect(await resolveChatTriggerAuthority(trigger!)).toMatchObject({ role: 'admin', canDispatch: true })
    }
    expect([dm.threadId, alpha.threadId, beta.threadId]).toEqual([
      `ds-bot:c2c:dm:${botId}`,
      `ds-bot:group:room:${botId}:alpha`,
      `ds-bot:group:room:${botId}:beta`,
    ])
    const pending = await db.inbox.listPending('reception')
    expect(pending.filter(row => row.threadId?.includes(botId)).map(row => row.message)).toEqual(['私聊内容', '群 A', '群 B'])
    const ask = await db.inbox.enqueueAsk({ type: 'user', origin: 'orchestrator', threadId: alpha.threadId, triggerId: alpha.triggerId, message: '选择版本' })
    const answer = `answer [${ask.id}]: v1`
    expect(await receive('beta', answer)).toMatchObject({ action: 'ignored', reason: 'wrong_thread' })
    expect(await receive(null, answer)).toMatchObject({ action: 'ignored', reason: 'wrong_thread' })
    expect((await db.inbox.findById(ask.id))?.status).toBe('pending')
    expect(await receive('alpha', answer)).toMatchObject({ action: 'answered', askId: ask.id, triggerId: alpha.triggerId })
    expect(await db.inbox.findById(ask.id)).toMatchObject({ status: 'done', answer: 'v1', answeredBy: 'user' })
    const question = (message: string) => db.inbox.enqueueAsk({ type: 'user', origin: 'orchestrator', threadId: alpha.threadId, triggerId: alpha.triggerId, message })
    const retry = await question('GitHub 通道是否可用？')
    await receive('beta', '可以了，试试')
    await receive('alpha', 'other-repo /triage')
    await receive('alpha', answer)
    expect((await db.inbox.findById(retry.id))?.status).toBe('pending')
    expect(await receive('alpha', '可以了，试试')).toMatchObject({ action: 'answered', askId: retry.id, triggerId: alpha.triggerId })
    expect((await db.inbox.findById(retry.id))?.answer).toBe('可以了，试试')
    const environment = await question('部署环境？')
    const branch = await question('部署分支？')
    await receive('alpha', '关于“部署”：继续')
    expect((await db.inbox.findById(environment.id))?.status).toBe('pending')
    expect(await receive('alpha', '关于“部署环境”：用测试环境')).toMatchObject({ action: 'answered', askId: environment.id })
    expect((await db.inbox.findById(environment.id))?.answer).toBe('用测试环境')
    expect((await db.inbox.findById(branch.id))?.status).toBe('pending')
    await devops.save('ds-bot', { enabled: false })
    expect((await receive(null, '已停用')).action).toBe('ignored')
    await devops.save('ds-bot', { enabled: true })
    expect((await chat.getRoomDetail('ds-bot', `dm:${botId}`)).messages).toContainEqual(expect.objectContaining({ text: '私聊内容' }))
  })
})
