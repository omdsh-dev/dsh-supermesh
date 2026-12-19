import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  botPlatformOf,
  getBotDriver,
  hasBotCapability,
  isBotChannelId,
  isBotPlatformId,
  listBotCapabilities,
  listBotChannelIds,
  listBotDrivers,
  registerBotDriver,
} from '@/channel/bot/registry'
import { isChatChannelId, isChatPlatformId } from '@/channel/chat/registry'
import { isGitChannelId } from '@/channel/git/registry'

const tempRoot = resolve('.temp')
const previousHome = process.env.DSH_HOME
let isolatedHome = ''
let db: typeof import('@/database').db
let dsBotDriver: typeof import('@/channel/bot/ds-bot/driver').dsBotDriver
let administrator: typeof import('@/service/administrator').administrator

beforeAll(async () => {
  await mkdir(tempRoot, { recursive: true })
  isolatedHome = await mkdtemp(join(tempRoot, 'channel-bot-track-'))
  process.env.DSH_HOME = isolatedHome
  const { DSH_PLUGIN_HOME } = await import('@/config/paths')
  expect(resolve(DSH_PLUGIN_HOME)).toBe(join(isolatedHome, '.supermesh'))
  db = (await import('@/database')).db
  dsBotDriver = (await import('@/channel/bot/ds-bot/driver')).dsBotDriver
  administrator = (await import('@/service/administrator')).administrator
})

afterAll(async () => {
  await db?.destroy()
  if (previousHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousHome
  if (isolatedHome && dirname(isolatedHome) === tempRoot)
    await rm(isolatedHome, { recursive: true, force: true })
})

describe('bot channel registry and 3-category track isolation', () => {
  it('identifies ds-bot exclusively as a bot track channel, never chat or git', () => {
    expect(isBotChannelId('ds-bot')).toBe(true)
    expect(isBotChannelId('ds-bot:instance-1')).toBe(true)
    expect(isBotChannelId('  ds-bot  ')).toBe(true)
    expect(isBotChannelId('')).toBe(false)
    expect(isBotChannelId('feishu')).toBe(false)
    expect(isBotChannelId('github')).toBe(false)

    expect(isBotPlatformId('ds-bot')).toBe(true)
    expect(isBotPlatformId('ds-bot:instance-1')).toBe(false)
    expect(isBotPlatformId('feishu')).toBe(false)

    expect(botPlatformOf('ds-bot')).toBe('ds-bot')
    expect(botPlatformOf('ds-bot:sub')).toBe('ds-bot')
    expect(botPlatformOf('feishu')).toBeNull()

    expect(isChatChannelId('ds-bot')).toBe(false)
    expect(isChatPlatformId('ds-bot')).toBe(false)
    expect(isGitChannelId('ds-bot')).toBe(false)

    for (const chatId of ['feishu', 'qq', 'wechat']) {
      expect(isChatChannelId(chatId)).toBe(true)
      expect(isBotChannelId(chatId)).toBe(false)
      expect(isGitChannelId(chatId)).toBe(false)
    }

    for (const gitId of ['github', 'gitlab']) {
      expect(isGitChannelId(gitId)).toBe(true)
      expect(isChatChannelId(gitId)).toBe(false)
      expect(isBotChannelId(gitId)).toBe(false)
    }
  })

  it('lists bot channel IDs, registers dsBotDriver, and inspects bot capabilities', () => {
    expect(listBotChannelIds()).toEqual(['ds-bot'])

    registerBotDriver(dsBotDriver)
    expect(getBotDriver('ds-bot')).toBe(dsBotDriver)
    expect(getBotDriver('ds-bot:custom')).toBe(dsBotDriver)
    expect(getBotDriver('feishu')).toBeUndefined()
    expect(listBotDrivers()).toEqual([dsBotDriver])
    expect(listBotChannelIds()).toEqual(['ds-bot'])

    const caps = listBotCapabilities(dsBotDriver)
    expect(caps).toEqual([
      'text',
      'mention',
      'history',
      'native_question',
      'room_workspace',
      'bot_delegation',
    ])
    caps.push('text')
    expect(listBotCapabilities(dsBotDriver)).toHaveLength(6)

    expect(hasBotCapability(dsBotDriver.capabilities, 'native_question')).toBe(true)
    expect(hasBotCapability(new Set(dsBotDriver.capabilities), 'bot_delegation')).toBe(true)
    expect(hasBotCapability([], 'room_workspace')).toBe(false)
  })
})

describe('administrator dynamic 3-category channel validation', () => {
  it('accepts git, chat, and bot channel IDs and persists channel administrators', async () => {
    const suffix = randomUUID().slice(0, 8)
    const validChannels = ['github', 'gitlab', 'feishu', 'qq', 'wechat', 'ds-bot'] as const
    for (const channelId of validChannels) {
      const previous = (await administrator.list(channelId)).map(row => row.identity)
      const candidate = `admin-${channelId}-${suffix}`
      try {
        const saved = await administrator.setForChannel(channelId, [candidate])
        expect(saved).toHaveLength(1)
        expect(saved[0]).toMatchObject({ channelId, identity: candidate, enabled: true })
        expect(await administrator.isAdministrator(channelId, candidate.toUpperCase())).toBe(true)
        expect(await administrator.isAdministrator(channelId, `other-${suffix}`)).toBe(false)
      }
      finally {
        await administrator.setForChannel(channelId, previous)
      }
    }
  })

  it('rejects unknown channel IDs across all categories with invalid_channel', async () => {
    const invalidChannelIds = ['', 'unknown', 'slack', 'bitbucket', 'ds-bot:sub']
    for (const invalidChannelId of invalidChannelIds) {
      await expect(administrator.setForChannel(invalidChannelId, ['alice'])).rejects.toThrow('invalid_channel')
    }
    const persistedInvalid = (await administrator.list()).filter(row => invalidChannelIds.includes(row.channelId))
    expect(persistedInvalid).toEqual([])
  })
})
