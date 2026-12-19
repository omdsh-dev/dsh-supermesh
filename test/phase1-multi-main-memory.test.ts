import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { chatPlatformOf, isChatChannelId } from '@/channel/chat'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { chat } from '@/service/chat'
import { mainAgent } from '@/service/main-agent'
import { memory } from '@/service/memory'
import { setting } from '@/service/setting'

const tempDirs: string[] = []
const createdAgents: string[] = []
const createdChannels: string[] = []

afterEach(async () => {
  for (const chId of createdChannels.splice(0)) {
    if (isChatChannelId(chId) && chId.includes(':'))
      await chat.deleteInstance(chId).catch(() => undefined)
  }
  for (const agentId of createdAgents.splice(0))
    await db.mainAgent.removeAgent(agentId).catch(() => undefined)
  for (const dir of tempDirs.splice(0))
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
})

describe('multi-main-agent & multi-instance channels', () => {
  it('supports platform extraction for both default and multi-instance chat channel ids', () => {
    expect(chatPlatformOf('feishu')).toBe('feishu')
    expect(chatPlatformOf('feishu:aa-01')).toBe('feishu')
    expect(chatPlatformOf('qq:bb')).toBe('qq')
    expect(chatPlatformOf('github')).toBeNull()
    expect(isChatChannelId('feishu:aa-01')).toBe(true)
    expect(isChatChannelId('github')).toBe(false)
  })

  it('creates isolated business main agents with independent chat channel instances and scoped inboxes', async () => {
    const defaultAgent = await mainAgent.ensureDefault()
    expect(defaultAgent.id).toBe(DEFAULT_MAIN_AGENT_ID)

    const suffix = randomUUID().slice(0, 6)
    const aa = await mainAgent.create({
      id: `aa-${suffix}`,
      name: 'AA 业务',
      description: '负责支付与订单域',
      persona: '专业克制',
      modelOverrides: {
        reception: { provider: 'deepseek', model: 'deepseek-chat' },
      },
    })
    createdAgents.push(aa.id)

    const bb = await mainAgent.create({
      id: `bb-${suffix}`,
      name: 'BB 业务',
      description: '负责营销与活动域',
    })
    createdAgents.push(bb.id)

    expect(aa.modelOverrides.reception).toEqual({ provider: 'deepseek', model: 'deepseek-chat' })
    const effectiveAa = await mainAgent.resolveEffectiveModel('reception', aa.id)
    expect(effectiveAa).toEqual({ provider: 'deepseek', model: 'deepseek-chat' })

    const chA = await chat.createInstance({ platform: 'feishu', name: 'AA 飞书', mainAgentId: aa.id })
    createdChannels.push(chA.id)
    const chB = await chat.createInstance({ platform: 'feishu', name: 'BB 飞书', mainAgentId: bb.id })
    createdChannels.push(chB.id)

    expect(chA.id).toMatch(/^feishu:/)
    expect(chA.kind).toBe('feishu')
    expect(chA.mainAgentId).toBe(aa.id)
    expect(chB.mainAgentId).toBe(bb.id)

    await expect(mainAgent.remove(aa.id)).rejects.toThrow('main_agent_has_channels')

    const msgA = await db.inbox.enqueue({
      id: `test:rec:a:${suffix}`,
      type: 'reception',
      origin: 'channel',
      kind: 'trigger',
      mainAgentId: aa.id,
      message: 'AA 群消息',
    })
    const msgB = await db.inbox.enqueue({
      id: `test:rec:b:${suffix}`,
      type: 'reception',
      origin: 'channel',
      kind: 'trigger',
      mainAgentId: bb.id,
      message: 'BB 群消息',
    })
    const legacyDefault = await db.inbox.enqueue({
      id: `test:main:legacy:${suffix}`,
      type: 'orchestrator',
      origin: 'channel',
      kind: 'trigger',
      mainAgentId: null,
      message: '旧版未带 mainAgentId 的默认邮件',
    })

    const scopedA = await db.inbox.listScoped({ type: 'reception', mainAgentId: aa.id })
    const scopedB = await db.inbox.listScoped({ type: 'reception', mainAgentId: bb.id })
    const scopedDefault = await db.inbox.listScoped({ type: 'orchestrator', mainAgentId: DEFAULT_MAIN_AGENT_ID })

    expect(scopedA.map(item => item.id)).toContain(msgA.id)
    expect(scopedA.map(item => item.id)).not.toContain(msgB.id)
    expect(scopedB.map(item => item.id)).toContain(msgB.id)
    expect(scopedB.map(item => item.id)).not.toContain(msgA.id)
    expect(scopedDefault.map(item => item.id)).toContain(legacyDefault.id)

    await db.inbox.completeScoped([msgA.id], { type: 'reception', mainAgentId: aa.id }, new Date().toISOString())
    await db.inbox.completeScoped([msgB.id], { type: 'reception', mainAgentId: bb.id }, new Date().toISOString())
    await db.inbox.completeScoped([legacyDefault.id], { type: 'orchestrator', mainAgentId: DEFAULT_MAIN_AGENT_ID }, new Date().toISOString())
  })

  it('persists reception role model independently in global settings', async () => {
    const before = await setting.load()
    const saved = await setting.save({
      models: {
        ...before.models,
        reception: { provider: 'deepseek', model: 'deepseek-chat' },
      },
    })
    expect(saved.models.reception).toEqual({ provider: 'deepseek', model: 'deepseek-chat' })
    const reloaded = await setting.load()
    expect(reloaded.models.reception).toEqual({ provider: 'deepseek', model: 'deepseek-chat' })
    await setting.save({ models: before.models })
  })
})

describe('lightweight file memory (MEMORY.md)', () => {
  it('enforces hard entry count, per-entry length, and total length limits while round-tripping Markdown', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'supermesh-memory-'))
    tempDirs.push(dir)
    const limits = { maxEntries: 2, maxEntryChars: 50, maxTotalChars: 400 }

    const emptyInjection = await memory.buildInjectionText('aa', { rootDir: dir, limits })
    expect(emptyInjection).toBeNull()

    const first = await memory.upsert('aa', { section: 'facts', content: '灰度发布窗口为周二 14:00' }, { rootDir: dir, limits })
    expect(first.snapshot.entries).toHaveLength(1)

    await expect(
      memory.upsert('aa', { section: 'people', content: 'x'.repeat(51) }, { rootDir: dir, limits }),
    ).rejects.toThrow('memory_entry_too_long')

    const second = await memory.upsert('aa', { section: 'groups', content: '外部群禁止暴露仓库名' }, { rootDir: dir, limits })
    expect(second.snapshot.quota.entries).toBe(2)

    await expect(
      memory.upsert('aa', { section: 'decisions', content: '超出条数上限' }, { rootDir: dir, limits }),
    ).rejects.toThrow('memory_entries_limit_exceeded')

    const updated = await memory.upsert('aa', { id: first.entry.id, section: 'facts', content: '灰度发布改为周四 15:00' }, { rootDir: dir, limits })
    expect(updated.snapshot.entries).toHaveLength(2)
    expect(updated.snapshot.entries.find(e => e.id === first.entry.id)?.content).toBe('灰度发布改为周四 15:00')

    const injected = await memory.buildInjectionText('aa', { rootDir: dir, limits })
    expect(injected).toContain('灰度发布改为周四 15:00')
    expect(injected).toContain('外部群禁止暴露仓库名')

    const removed = await memory.remove('aa', first.entry.id, { rootDir: dir, limits })
    expect(removed.removed).toBe(true)
    expect(removed.snapshot.entries).toHaveLength(1)
  })
})
