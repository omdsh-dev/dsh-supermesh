import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { evaluateChatAccess, extractChatScopeAndId } from '@/channel/chat/config'
import { isChatChannelId, isPrivateChatChannel, listCollaborativeChatChannelIds } from '@/channel/chat/registry'
import { formatWorkerSourceLines } from '@/service/worker.prompt'
import { formatDeliveryTarget } from '@/utils/display'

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
  it('私聊默认可用但不授予派工权，黑名单仍能拒绝私聊', async () => {
    expect(isChatChannelId('ds-bot')).toBe(true)
    expect(chat.getChannel('ds-bot')?.driver.name).toBe('DS Bot')
    expect(listCollaborativeChatChannelIds()).toContain('ds-bot')
    expect(isPrivateChatChannel('ds-bot')).toBe(false)
    const config = await chat.loadConfig('ds-bot')
    const userId = 'ds-bot:bot-one:user'
    const direct = { channelId: 'ds-bot', scope: 'direct', userId } as const
    expect(evaluateChatAccess(config, direct)).toMatchObject({ allowed: true, canDispatch: false, role: 'member' })
    expect(evaluateChatAccess(config, { ...direct, scope: 'group' })).toMatchObject({ allowed: true, canDispatch: false })
    expect(evaluateChatAccess({ ...config, access: { allowUsers: [userId], denyUsers: [userId] } }, direct)).toMatchObject({ allowed: false, denied: true, canDispatch: false })
    expect(evaluateChatAccess(config, { ...direct, channelId: 'feishu' })).toMatchObject({ allowed: false, canDispatch: false })
    expect(extractChatScopeAndId('ds-bot', 'ds-bot:c2c:dm:bot-one')).toEqual({ scope: 'direct', chatId: 'dm:bot-one' })
    expect(formatWorkerSourceLines({ threadId: 'ds-bot:group:room:bot:team' })[0]).toBe('DS Bot群聊 room:bot:team')
    expect(formatDeliveryTarget({ channelId: 'ds-bot', kind: 'chat', refId: 'c2c:dm:bot-one' })).toBe('DS Bot 私聊 c2c:dm:bot-one')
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
    await expect(devops.save('ds-bot', { enabled: true })).rejects.toThrow('channel_account_required')
    await expect(devops.save('ds-bot', { appId: metadata.providerId })).rejects.toThrow('invalid_channel_config')
    expect(JSON.parse((await db.sourceState.find('ds-bot', 'configuration'))!.value)).toEqual(metadata)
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
    await db.sourceState.set('ds-bot', 'admission:last_drop', JSON.stringify(drop), drop.at)
    expect((await channel.list('ds-bot'))[0]?.lastDrop).toEqual(drop)
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, { ...metadata, providerId: 'bot-two' }, { name: 'Bot Two', avatar: null })
    expect((await chat.loadConfig('ds-bot')).access.allowUsers).toEqual([])
    expect((await channel.list('ds-bot'))[0]?.lastDrop).toBeNull()
    await db.sourceState.remove('ds-bot', 'admission:last_drop')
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
    await devops.save('ds-bot', { chatConfig: { access: { allowUsers: [senderId] } } })
    const alpha = await receive('alpha', '群 A')
    const beta = await receive('beta', '群 B')
    expect([dm.threadId, alpha.threadId, beta.threadId]).toEqual([
      `ds-bot:c2c:dm:${botId}`,
      `ds-bot:group:room:${botId}:alpha`,
      `ds-bot:group:room:${botId}:beta`,
    ])
    const pending = await db.inbox.listPending('main')
    expect(pending.filter(row => row.threadId?.includes(botId)).map(row => row.message)).toEqual(['私聊内容', '群 A', '群 B'])
    const ask = await db.inbox.enqueueAsk({ type: 'user', origin: 'main', threadId: alpha.threadId, triggerId: alpha.triggerId, message: '选择版本' })
    const answer = `answer [${ask.id}]: v1`
    await receive('beta', answer)
    await receive(null, answer)
    expect((await db.inbox.findById(ask.id))?.status).toBe('pending')
    await receive('alpha', answer)
    expect(await db.inbox.findById(ask.id)).toMatchObject({ status: 'done', answer: 'v1', answeredBy: 'user' })
    await devops.save('ds-bot', { enabled: false })
    expect((await receive(null, '已停用')).action).toBe('ignored')
    await devops.save('ds-bot', { enabled: true })
    expect((await chat.getRoomDetail('ds-bot', `dm:${botId}`)).messages).toContainEqual(expect.objectContaining({ text: '私聊内容' }))
  })
})
