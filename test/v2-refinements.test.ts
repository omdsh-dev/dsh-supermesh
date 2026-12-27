import type { ModelCatalog } from '@/service/model-catalog.types'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { afterEach, describe, expect, it } from 'vitest'
import { looksLikeUncardedQuestion, relayChatAskToReception, relayChatReplyToReception } from '@/ai/_shared/tools/channel.utils'
import {
  decideTicketApproval,
  normalizeChatConfig,
  registerTicketApproval,
  resolveEffectivePersona,
  resolveGroupPolicy,
} from '@/channel/chat'
import { buildFeishuApprovalCard, buildFeishuApprovalDecisionCard } from '@/channel/chat/providers/feishu/card'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { chat } from '@/service/chat'
import { mainAgent } from '@/service/main-agent'
import { DEFAULT_MEMORY_LIMITS, memory } from '@/service/memory'
import { findAutoDeepseekFlash, resolveDefaultModel, resolveEffectiveRoleModel } from '@/service/role-model'
import { setting } from '@/service/setting'

const tempDirs: string[] = []
const createdAgents: string[] = []

afterEach(async () => {
  for (const agentId of createdAgents.splice(0))
    await db.mainAgent.removeAgent(agentId).catch(() => undefined)
  for (const dir of tempDirs.splice(0))
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
})

const SAMPLE_CATALOG: ModelCatalog = {
  default: { provider: 'anthropic', model: 'claude-sonnet', reasoningEffort: ReasoningEffortId('medium') },
  routableProviders: ['deepseek', 'anthropic', 'openai'],
  failures: [],
  groups: [
    {
      id: 'deepseek',
      name: 'DeepSeek',
      models: [
        {
          id: 'deepseek-flash',
          name: 'DeepSeek Flash',
          reasoning: {
            defaultEffort: 'medium',
            efforts: [
              { id: 'off', name: 'Off' },
              { id: 'low', name: 'Low' },
              { id: 'medium', name: 'Medium' },
              { id: 'high', name: 'High' },
              { id: 'max', name: 'Max' },
            ],
          },
        },
      ],
    },
    {
      id: 'anthropic',
      name: 'Anthropic',
      models: [
        {
          id: 'claude-sonnet',
          name: 'Claude Sonnet',
          reasoning: {
            defaultEffort: 'medium',
            efforts: [
              { id: 'low', name: 'Low' },
              { id: 'medium', name: 'Medium' },
              { id: 'high', name: 'High' },
            ],
          },
        },
      ],
    },
  ],
}

async function seedChatThreadAndTrigger(channelId: 'feishu', chatId: string, msgId: string): Promise<{ threadId: string, triggerId: string }> {
  const nowIso = new Date().toISOString()
  const threadId = `${channelId}:${chatId}`
  const triggerId = `${threadId}:msg:${msgId}`
  await db.insertInto('channel').values({
    id: channelId,
    name: '飞书',
    enabled: 1,
    host: null,
    createdAt: nowIso,
  }).onConflict(oc => oc.column('id').doNothing()).execute()
  await db.thread.record({
    id: threadId,
    channelId,
    refId: chatId,
    kind: 'chat',
    title: `测试群 ${chatId}`,
    url: `thread/${threadId}`,
    createdAt: nowIso,
    updatedAt: nowIso,
    triage: 'claimed',
    triagedAt: nowIso,
  })
  await db.trigger.ingest({
    id: triggerId,
    channelId,
    threadId,
    kind: 'open',
    actorName: 'Alice',
    human: 1,
    mentioned: 1,
    text: '测试消息',
    url: `thread/${threadId}`,
    at: nowIso,
    ref: msgId,
  })
  return { threadId, triggerId }
}

describe('v2 refinements: single outbound voice relay protocol', () => {
  it('detects question-like chat text that must use ask_user cards instead of send_channel', () => {
    expect(looksLikeUncardedQuestion('PR #1510 的只读评审已完成，要不要建单跟进并把评审结论反馈到群里？')).toBe(true)
    expect(looksLikeUncardedQuestion('这次修复你想走哪个方案？\n单选：\n1. 回滚\n2. 热修复')).toBe(true)
    expect(looksLikeUncardedQuestion('需要修改/确认：\n1）base 是 main，按仓库规则应改基 dev\n2）漏了 0.4 服务键冒号迁移')).toBe(true)
    expect(looksLikeUncardedQuestion('已完成后端接口字段扩展与前端联调，全部单元测试通过。\n1. 调整字段\n2. 补充验证')).toBe(false)
    expect(looksLikeUncardedQuestion('收到，我来看下这几个问题，稍后同步结论。')).toBe(false)
  })

  it('relays orchestrator/manager chat replies into reception inbox without enqueueing user rows', async () => {
    const suffix = randomUUID().slice(0, 8)
    const biz = await mainAgent.create({ id: `biz-${suffix}`, name: `业务-${suffix}` })
    createdAgents.push(biz.id)
    const { threadId, triggerId } = await seedChatThreadAndTrigger('feishu', `oc_${suffix}`, 'm1')

    const first = await relayChatReplyToReception({
      origin: 'orchestrator',
      mainAgentId: biz.id,
      triggerId,
      threadId,
      text: '已定位到超时原因并提交修复 PR。',
      mentionUserIds: ['ou_alice'],
      cardMode: 'card',
    })
    const duplicate = await relayChatReplyToReception({
      origin: 'orchestrator',
      mainAgentId: biz.id,
      triggerId,
      threadId,
      text: '已定位到超时原因并提交修复 PR。',
    })

    expect(first.row.id).toBe(duplicate.row.id)
    expect(first.row.type).toBe('reception')
    expect(first.row.origin).toBe('orchestrator')
    expect(first.row.kind).toBe('notice')
    expect(first.row.mainAgentId).toBe(biz.id)
    expect(first.row.message).toContain('后台中继待转述')
    expect(first.row.message).toContain('ask_user 交互卡片')
    expect(first.row.message).toContain('ou_alice')

    const userRows = (await db.inbox.listOutgoing()).filter(row => row.triggerId === triggerId)
    expect(userRows).toHaveLength(0)

    await db.inbox.completeScoped([first.row.id], { type: 'reception', mainAgentId: biz.id }, new Date().toISOString())
  })

  it('relays orchestrator chat ask to reception and delivers reception answer back to orchestrator', async () => {
    const suffix = randomUUID().slice(0, 8)
    const biz = await mainAgent.create({ id: `ask-biz-${suffix}`, name: `提问业务-${suffix}` })
    createdAgents.push(biz.id)
    const agentId = biz.id
    const { threadId, triggerId } = await seedChatThreadAndTrigger('feishu', `oc_ask_${suffix}`, 'm1')

    const { row } = await relayChatAskToReception({
      origin: 'orchestrator',
      mainAgentId: agentId,
      triggerId,
      threadId,
      question: '要直接回滚还是热修复？',
      options: [{ label: '回滚' }, { label: '热修复' }],
    })

    expect(row.type).toBe('reception')
    expect(row.origin).toBe('orchestrator')
    expect(row.kind).toBe('ask')
    expect(row.mainAgentId).toBe(agentId)
    expect(row.message).toContain('必须调用 ask_user')
    expect(row.message).toContain('交互卡片')

    const nowIso = new Date().toISOString()
    await db.inbox.answerScoped(row.id, '选热修复', { type: 'reception', mainAgentId: agentId }, nowIso)
    const answered = (await db.inbox.findById(row.id))!
    expect(answered.status).toBe('done')
    expect(answered.answeredBy).toBe('reception')

    await db.inbox.enqueueAnswer(answered)
    const orchInbox = await db.inbox.listScoped({ type: 'orchestrator', mainAgentId: agentId })
    const back = orchInbox.find(item => item.id === `supermesh:answer:${row.id}`)
    expect(back).toBeDefined()
    expect(back?.message).toBe('选热修复')
    expect(back?.origin).toBe('reception')

    await db.inbox.completeScoped([back!.id], { type: 'orchestrator', mainAgentId: agentId }, nowIso)
  })
})

describe('v2 refinements: three-state role models & deepseek-flash(max) auto default', () => {
  it('auto-selects deepseek-flash with max effort when available and falls back to DSH default otherwise', () => {
    expect(findAutoDeepseekFlash(SAMPLE_CATALOG)).toEqual({
      provider: 'deepseek',
      model: 'deepseek-flash',
      reasoningEffort: 'max',
    })

    const resolvedAuto = resolveDefaultModel(null, SAMPLE_CATALOG)
    expect(resolvedAuto.source).toBe('auto_deepseek_flash')
    expect(resolvedAuto.model).toEqual({
      provider: 'deepseek',
      model: 'deepseek-flash',
      reasoningEffort: 'max',
    })

    const noFlashCatalog: ModelCatalog = {
      ...SAMPLE_CATALOG,
      groups: SAMPLE_CATALOG.groups.filter(group => group.id !== 'deepseek'),
    }
    const resolvedFallback = resolveDefaultModel(null, noFlashCatalog)
    expect(resolvedFallback.source).toBe('dsh_default')
    expect(resolvedFallback.model).toEqual({
      provider: 'anthropic',
      model: 'claude-sonnet',
      reasoningEffort: 'medium',
    })
  })

  it('resolves follow, effort-only (including reception/observer off), and custom models cleanly', () => {
    // 1. Follow default -> deepseek-flash (max)
    expect(resolveEffectiveRoleModel({
      role: 'orchestrator',
      configuredDefault: null,
      roleEntry: null,
      catalog: SAMPLE_CATALOG,
    })).toEqual({
      provider: 'deepseek',
      model: 'deepseek-flash',
      reasoningEffort: 'max',
    })

    // 2. Effort-only override (default for reception / observer) -> deepseek-flash (off)
    expect(resolveEffectiveRoleModel({
      role: 'reception',
      configuredDefault: null,
      roleEntry: { provider: '', model: '', reasoningEffort: 'off' },
      catalog: SAMPLE_CATALOG,
    })).toEqual({
      provider: 'deepseek',
      model: 'deepseek-flash',
      reasoningEffort: 'off',
    })

    // 3. Effort-only 'off' adapts to lowest effort ('low') when custom default model lacks 'off'
    expect(resolveEffectiveRoleModel({
      role: 'observer',
      configuredDefault: { provider: 'anthropic', model: 'claude-sonnet', reasoningEffort: 'high' },
      roleEntry: { provider: '', model: '', reasoningEffort: 'off' },
      catalog: SAMPLE_CATALOG,
    })).toEqual({
      provider: 'anthropic',
      model: 'claude-sonnet',
      reasoningEffort: 'low',
    })

    // 4. Custom model override wins over default
    expect(resolveEffectiveRoleModel({
      role: 'worker',
      configuredDefault: null,
      roleEntry: { provider: 'anthropic', model: 'claude-sonnet', reasoningEffort: 'high' },
      catalog: SAMPLE_CATALOG,
    })).toEqual({
      provider: 'anthropic',
      model: 'claude-sonnet',
      reasoningEffort: 'high',
    })
  })
})

describe('v2 refinements: 8000-char default & adjustable global/per-agent memory limits', () => {
  it('defaults to 8000 chars and supports global setting + per-main-agent override and reset', async () => {
    expect(DEFAULT_MEMORY_LIMITS.maxTotalChars).toBe(8000)

    const rootDir = await mkdtemp(join(tmpdir(), 'supermesh-v2-mem-'))
    tempDirs.push(rootDir)
    const agentId = `mem-agent-${randomUUID().slice(0, 6)}`

    const beforeSettings = await setting.load()
    try {
      const updatedSettings = await setting.save({
        memoryLimits: { maxTotalChars: 10000, maxEntries: 50, maxEntryChars: 240 },
      })
      expect(updatedSettings.memoryLimits).toEqual({
        maxTotalChars: 10000,
        maxEntries: 50,
        maxEntryChars: 240,
      })

      const globalSnap = await memory.read(agentId, { rootDir })
      expect(globalSnap.limitsSource).toBe('global')
      expect(globalSnap.quota.maxTotalChars).toBe(10000)
      expect(globalSnap.quota.maxEntries).toBe(50)

      await memory.setLimits(agentId, { maxTotalChars: 3000, maxEntries: 12 })
      const overrideSnap = await memory.read(agentId, { rootDir })
      expect(overrideSnap.limitsSource).toBe('override')
      expect(overrideSnap.quota.maxTotalChars).toBe(3000)
      expect(overrideSnap.quota.maxEntries).toBe(12)
      expect(overrideSnap.quota.maxEntryChars).toBe(240)

      await memory.setLimits(agentId, null)
      const resetSnap = await memory.read(agentId, { rootDir })
      expect(resetSnap.limitsSource).toBe('global')
      expect(resetSnap.quota.maxTotalChars).toBe(10000)
    }
    finally {
      await memory.setLimits(agentId, null).catch(() => undefined)
      await setting.save({ memoryLimits: beforeSettings.memoryLimits })
    }
  })
})

describe('v2 refinements: linked per-group presets, persona inherit/append/override & admin approval', () => {
  it('resolves linked per-group scenario presets and persona inherit/append/override layers', () => {
    const config = normalizeChatConfig({
      scenarioPreset: 'quiet',
      chatPersonaMode: 'append',
      chatPersona: '飞书群里保持简短口语化。',
      groups: [
        { chatId: 'oc_inherit', enabled: true },
        {
          chatId: 'oc_active',
          enabled: true,
          scenarioPreset: 'active',
          chatPersonaMode: 'append',
          chatPersona: '这是值班告警群，不隐藏工单号。',
        },
        {
          chatId: 'oc_ext',
          enabled: true,
          scenarioPreset: 'smart',
          chatPersonaMode: 'override',
          chatPersona: '外部客户群：严禁提及内部仓库名。',
        },
      ],
    })

    const inherited = resolveGroupPolicy(config, 'oc_inherit', '你是技术支持助手。')
    expect(inherited.effectiveScenarioPreset).toBe('quiet')
    expect(inherited.passiveGroupEnabled).toBe(false)
    expect(inherited.chatPersona).toBe('你是技术支持助手。\n飞书群里保持简短口语化。')

    const active = resolveGroupPolicy(config, 'oc_active', '你是技术支持助手。')
    expect(active.effectiveScenarioPreset).toBe('active')
    expect(active.passiveGroupEnabled).toBe(true)
    expect(active.passiveMessageCount).toBe(8)
    expect(active.observer.cooldownSeconds).toBe(120)
    expect(active.chatPersona).toBe('你是技术支持助手。\n飞书群里保持简短口语化。\n这是值班告警群，不隐藏工单号。')

    const ext = resolveGroupPolicy(config, 'oc_ext', '你是技术支持助手。')
    expect(ext.effectiveScenarioPreset).toBe('smart')
    expect(ext.passiveGroupEnabled).toBe(true)
    expect(ext.chatPersona).toBe('外部客户群：严禁提及内部仓库名。')

    expect(resolveEffectivePersona({
      mainAgentPersona: '基础人设',
      channelPersona: '被忽略的渠道草稿',
      channelPersonaMode: 'inherit',
      groupPersona: '被忽略的群草稿',
      groupPersonaMode: 'inherit',
    })).toBe('基础人设')
  })

  it('requires admin approval for group_preset changes and atomically applies preset on approval', async () => {
    const suffix = randomUUID().slice(0, 8)
    const chatId = `oc_preset_${suffix}`
    const { threadId, triggerId } = await seedChatThreadAndTrigger('feishu', chatId, `m_${suffix}`)
    const askId = `ask_preset_${suffix}`

    const beforeConfig = await chat.loadConfig('feishu')
    try {
      const configWithAdmin = normalizeChatConfig({
        ...beforeConfig,
        scenarioPreset: 'quiet',
        access: {
          ...beforeConfig.access,
          allowUsers: ['ou_admin_ok'],
        },
      })

      await db.inbox.enqueue({
        id: askId,
        type: 'user',
        origin: 'reception',
        kind: 'ask',
        mainAgentId: DEFAULT_MAIN_AGENT_ID,
        triggerId,
        threadId,
        message: '申请将本群预设切换为活跃值守',
      })

      const summary = await registerTicketApproval({
        askId,
        channelId: 'feishu',
        threadId,
        triggerId,
        chatId,
        question: '申请将本群预设切换为活跃值守',
        payload: {
          kind: 'group_preset',
          targetPreset: 'active',
          chatName: '支付值班群',
          title: '切换群预设为「活跃值守」',
          summary: '该群为线上告警群，需要更快响应',
        },
      })

      const card = buildFeishuApprovalCard(summary)
      expect(card.header.title.content).toContain('群聊预设切换确认')
      expect(JSON.stringify(card.elements)).toContain('同意切换')

      // Non-admin cannot approve
      const denied = await decideTicketApproval({
        askId,
        decision: 'approve',
        origin: 'channel',
        channelId: 'feishu',
        actorId: 'ou_random_member',
        actorName: '普通群友',
        config: configWithAdmin,
        wakeAnswers: async () => {},
      })
      expect(denied.ok).toBe(false)
      expect(denied.status).toBe('denied')

      // Admin approves -> group preset updated atomically
      const approved = await decideTicketApproval({
        askId,
        decision: 'approve',
        origin: 'channel',
        channelId: 'feishu',
        actorId: 'ou_admin_ok',
        actorName: '管理员',
        config: configWithAdmin,
        wakeAnswers: async () => {},
      })
      expect(approved.ok).toBe(true)
      expect(approved.status).toBe('approved')

      const afterConfig = await chat.loadConfig('feishu')
      const updatedGroup = afterConfig.groups.find(g => g.chatId === chatId)
      expect(updatedGroup?.scenarioPreset).toBe('active')

      const decidedCard = buildFeishuApprovalDecisionCard(approved.summary!, '已切换')
      expect(decidedCard.header.title.content).toContain('已切换群聊预设')
      expect(decidedCard.header.template).toBe('green')
    }
    finally {
      await chat.saveConfig('feishu', { chatConfig: beforeConfig }).catch(() => undefined)
    }
  })
})
