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
let devops: typeof import('@/service/devops').devops

beforeAll(async () => {
  await mkdir(root, { recursive: true })
  home = await mkdtemp(join(root, 'ds-bot-service-'))
  process.env.DSH_HOME = home
  const { DSH_PLUGIN_HOME } = await import('@/config/paths')
  expect(resolve(DSH_PLUGIN_HOME)).toBe(join(home, '.supermesh'))
  db = (await import('@/database')).db
  chat = (await import('@/service/chat')).chat
  devops = (await import('@/service/devops')).devops
  await db.channel.removeCredentials('ds-bot')
})

afterAll(async () => {
  await devops?.removeCredentials('ds-bot')
  await db?.destroy()
  if (previousHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousHome
  if (home && dirname(home) === root)
    await rm(home, { recursive: true, force: true })
})

describe('dS Bot 协作渠道', () => {
  it('区分私聊与群聊，私聊须显式授权，公开群成员不获得派发权', async () => {
    expect(isChatChannelId('ds-bot')).toBe(true)
    expect(chat.getChannel('ds-bot')?.driver.name).toBe('DS Bot')
    expect(listCollaborativeChatChannelIds()).toContain('ds-bot')
    expect(isPrivateChatChannel('ds-bot')).toBe(false)
    const config = await chat.loadConfig('ds-bot')
    const userId = 'ds-bot:bot-one:user'
    expect(evaluateChatAccess(config, { scope: 'direct', userId })).toMatchObject({ allowed: false, canDispatch: false })
    expect(evaluateChatAccess(config, { scope: 'group', userId })).toMatchObject({ allowed: true, canDispatch: false })
    expect(extractChatScopeAndId('ds-bot', 'ds-bot:c2c:dm:bot-one')).toEqual({ scope: 'direct', chatId: 'dm:bot-one' })
    expect(formatWorkerSourceLines({ threadId: 'ds-bot:group:room:bot:team' })[0]).toBe('DS Bot群聊 room:bot:team')
    expect(formatDeliveryTarget({ channelId: 'ds-bot', kind: 'chat', refId: 'c2c:dm:bot-one' })).toBe('DS Bot 私聊 c2c:dm:bot-one')
  })

  it('无同宿主机器人时拒绝任意绑定和外部凭据，不创建绑定', async () => {
    await expect(devops.save('ds-bot', { enabled: true })).rejects.toThrow('channel_account_required')
    await expect(devops.save('ds-bot', { appId: 'missing' })).rejects.toThrow('channel_account_required')
    await expect(devops.save('ds-bot', { appId: 'missing', host: 'https://example.com' })).rejects.toThrow('invalid_channel_config')
    await expect(devops.save('ds-bot', { appId: 'missing', appSecret: 'unused' })).rejects.toThrow('invalid_channel_config')
    expect(await chat.getCredentialsSummary('ds-bot')).toEqual({ hasCredential: false, appId: '' })
    expect(await db.sourceState.find('ds-bot', 'configuration')).toBeUndefined()
  })

  it('恢复已有绑定，停用保留身份，解绑后不能重新启用', async () => {
    const providerId = 'bot-one'
    const metadata = { commitName: '', commitEmail: '', providerId }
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
      dsBots: [],
      accounts: [{ role: 'bot', name: 'Bot One', status: 'offline' }],
    })
    expect(JSON.parse((await db.sourceState.find('ds-bot', 'configuration'))!.value)).toEqual(metadata)
    const config = await chat.loadConfig('ds-bot')
    expect(evaluateChatAccess(config, { scope: 'direct', userId })).toMatchObject({ allowed: true, canDispatch: true })
    expect(evaluateChatAccess(config, { scope: 'direct', userId: 'ds-bot:bot-two:user' }).allowed).toBe(false)
    const enabled = await devops.save('ds-bot', { enabled: true })
    expect(enabled).toMatchObject({ enabled: true, connectionStatus: 'connecting', status: 'offline', appId: providerId })
    const removed = await devops.removeCredentials('ds-bot')
    expect(removed).toMatchObject({
      enabled: false,
      status: 'unconfigured',
      connectionStatus: 'disconnected',
      accounts: [],
      hasCredential: false,
      configured: false,
      providerId: '',
      appId: '',
    })
    expect(await db.sourceState.find('ds-bot', 'configuration')).toBeUndefined()
    await expect(devops.save('ds-bot', { enabled: true })).rejects.toThrow('channel_account_required')
  })

  it('私聊和两个群分别入箱，重放不重复派工，跨会话不能代答', async () => {
    const botId = randomUUID()
    const senderId = `ds-bot:${botId}:user`
    await db.channel.saveConfiguration('ds-bot', 'DS Bot', null, true, { commitName: '', commitEmail: '', providerId: botId })
    await devops.save('ds-bot', { chatConfig: { access: { allowUsers: [senderId] } } })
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
    const alpha = await receive('alpha', '群 A')
    const beta = await receive('beta', '群 B')
    expect((await receive(null, '私聊内容', messageId)).action).toBe('deduped')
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
  })
})
