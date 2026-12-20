import type { ChatObserverRulesQuery } from '@/service/chat.types'
import type { ChatGroupScenarioPreset } from '@/types/chat'
import type { ShortIds } from '@/utils/short-ids'
import { defineTool } from '@/ai/_shared/tools/define'
import { shortJson } from '@/ai/_shared/tools/rows'
import { enqueueQuestion } from '@/channel/bot'
import {
  CHAT_SCENARIO_PRESET_LABELS,
  extractChatScopeAndId,
  isChatChannelId,
  listChatChannelIds,
  registerTicketApproval,
} from '@/channel/chat'
import { db } from '@/database'
import { chat } from '@/service/chat'
import { references } from '@/service/references'
import { session } from '@/service/session'
import { shortKind } from '@/utils/short-ids'

async function observerTarget(refs: ShortIds, args: ChatObserverRulesQuery) {
  const threadId = args.threadId && refs.resolve('th', args.threadId)
  const target = { threadId, channelId: args.channelId }
  if (!args.chatId || shortKind(args.chatId.trim()) !== 'r')
    return { ...target, chatId: args.chatId && refs.resolve('r', args.chatId) }

  const { channels } = await chat.getObserverRules({ includeRuns: false })
  for (const channel of channels) {
    for (const group of channel.groups)
      refs.add('r', group.chatId)
  }
  const chatId = refs.resolve('r', args.chatId)
  const thread = threadId && await db.thread.findById(threadId)
  if (thread && isChatChannelId(thread.channelId)) {
    const address = extractChatScopeAndId(thread.channelId, thread.refId)
    if (address.scope !== 'group' || address.chatId !== chatId)
      throw new Error('群聊 ID 与话题不匹配')
  }
  const channelId = args.channelId ?? (thread && thread.channelId)
  if (!channels.some(channel => (!channelId || channel.channelId === channelId) && channel.groups.some(group => group.chatId === chatId)))
    throw new Error('该渠道没有对应的群聊')
  return { ...target, chatId }
}

export const get_chat_observer = defineTool({
  name: 'get_chat_observer',
  description: '查看聊天渠道的群聊旁听语义规则（关注主题、忽略主题、立即触发关键词、补充指令）、已发现活跃群列表、实时缓冲/冷却/小时预算状态、近期旁听评估历史与规则变更记录。前台接待与主编排可调用，不暴露凭据或用户黑白名单。',
  parameters: {
    threadId: {
      type: 'string',
      description: '可选话题 ID（直接取邮箱里的 threadId，自动识别聊天渠道与群聊 ID，免手动拆分）。',
    },
    channelId: {
      type: 'string',
      description: '可选聊天渠道 ID（例如 feishu、qq 等已注册聊天渠道）；与 threadId 均省略则返回全部聊天渠道。',
    },
    chatId: {
      type: 'string',
      description: '可选群聊 ID；提供（或由 threadId 自动提取）时聚焦返回该群的生效规则、实时状态与近期旁听历史。',
    },
    includeRuns: {
      type: 'boolean',
      description: '是否附带近期旁听评估历史（默认 true），便于排查误报/漏报并自主优化主题规则。',
    },
    runLimit: {
      type: 'integer',
      description: '返回的旁听评估历史条数（1–50，默认 10）。',
    },
  },
  output: {
    schema: { type: 'string', description: '脱敏后的群聊旁听规则、实时状态与评估历史 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator' && identity.role !== 'reception')
      throw new Error('仅前台接待或主编排可调用')
    if (args.channelId !== undefined && !isChatChannelId(args.channelId))
      throw new Error(`不支持的聊天渠道，可用聊天渠道：${listChatChannelIds().join('、')}`)
    if (args.runLimit !== undefined && (!Number.isInteger(args.runLimit) || args.runLimit < 1 || args.runLimit > 50))
      throw new Error('runLimit 必须是 1–50 之间的整数')

    const refs = await references.load(identity)
    const result = await chat.getObserverRules({
      ...await observerTarget(refs, { threadId: args.threadId, channelId: args.channelId, chatId: args.chatId }),
      ...(args.includeRuns !== undefined ? { includeRuns: args.includeRuns } : {}),
      ...(args.runLimit !== undefined ? { runLimit: args.runLimit } : {}),
    })
    return shortJson(refs, result)
  },
})

export const update_chat_observer = defineTool({
  name: 'update_chat_observer',
  description: '自主调优聊天渠道全局或单群的非安全类旁听配置（关注主题、忽略闲聊主题、立即触发关键词、补充指令、群聊旁听开关、场景预设 inherit/quiet/smart/active、评估间隔与消息条数、以及渠道级静默防抖/冷却时间/小时预算）。支持增量增删与直接生效，每次修改均写入完整审计日志。严禁修改管理员、黑白名单、成员权限档位、建单审批策略或渠道凭据。',
  parameters: {
    threadId: {
      type: 'string',
      description: '可选话题 ID（取邮箱里的 threadId，自动识别聊天渠道与群聊 ID）；与 channelId 至少提供一个。',
    },
    channelId: {
      type: 'string',
      description: '可选聊天渠道 ID（例如 feishu、qq 等已注册聊天渠道）；未传 threadId 时必填。',
    },
    chatId: {
      type: 'string',
      description: '可选群聊 ID；省略则更新渠道全局规则，提供（或由群聊 threadId 提取）则更新该群专属规则。',
    },
    scope: {
      type: 'string',
      enum: ['channel', 'group'],
      description: '可选显式作用域；传了 threadId 但希望修改渠道全局规则时设为 channel。',
    },
    instructions: {
      type: 'string',
      description: '自然语言旁听补充指令（传空字符串可清空）。',
    },
    addFocusTopics: {
      type: 'array',
      items: { type: 'string' },
      description: '增量添加重点关注主题词（保留已有项，优先推荐）。',
    },
    removeFocusTopics: {
      type: 'array',
      items: { type: 'string' },
      description: '增量移除重点关注主题词。',
    },
    replaceFocusTopics: {
      type: 'array',
      items: { type: 'string' },
      description: '全量替换重点关注主题词列表（与 addFocusTopics / removeFocusTopics 互斥）。',
    },
    addIgnoreTopics: {
      type: 'array',
      items: { type: 'string' },
      description: '增量添加明确忽略的闲聊主题词（保留已有项，优先推荐）。',
    },
    removeIgnoreTopics: {
      type: 'array',
      items: { type: 'string' },
      description: '增量移除忽略主题词。',
    },
    replaceIgnoreTopics: {
      type: 'array',
      items: { type: 'string' },
      description: '全量替换忽略主题词列表（与 addIgnoreTopics / removeIgnoreTopics 互斥）。',
    },
    addTriggerKeywords: {
      type: 'array',
      items: { type: 'string' },
      description: '增量添加立即触发旁听关键词（支持普通子串或 /正则/，命中后跳过常规等待立即触发旁听）。',
    },
    removeTriggerKeywords: {
      type: 'array',
      items: { type: 'string' },
      description: '增量移除立即触发旁听关键词。',
    },
    replaceTriggerKeywords: {
      type: 'array',
      items: { type: 'string' },
      description: '全量替换立即触发旁听关键词列表（与 addTriggerKeywords / removeTriggerKeywords 互斥）。',
    },
    passiveGroupEnabled: {
      type: 'boolean',
      description: '开启或关闭群聊被动旁听开关（单群或渠道全局均可调整）。',
    },
    scenarioPreset: {
      type: 'string',
      enum: ['inherit', 'quiet', 'smart', 'active'],
      description: '群聊/渠道旁听场景预设：inherit（单群跟随渠道全局）、quiet（安静助手）、smart（智能旁听）、active（活跃值守）。',
    },
    passiveIntervalSeconds: {
      type: 'integer',
      description: '旁听时间间隔阈值（秒，自动限定在 10–3600）。',
    },
    passiveMessageCount: {
      type: 'integer',
      description: '旁听累计消息条数阈值（自动限定在 1–200）。',
    },
    quietSeconds: {
      type: 'integer',
      description: '渠道级发言静默防抖秒数（0–3600，仅 scope=channel 或未指定群聊时可用）。',
    },
    cooldownSeconds: {
      type: 'integer',
      description: '渠道级旁听冷却时间（秒，0–86400，仅 scope=channel 或未指定群聊时可用）。',
    },
    hourlyBudget: {
      type: 'integer',
      description: '渠道级每小时旁听评估预算上限（0–1000，0 表示不限；仅 scope=channel 或未指定群聊时可用）。',
    },
    reason: {
      type: 'string',
      required: true,
      description: '简明说明本次调整旁听配置的原因，将写入变更日志供人工追溯。',
    },
  },
  output: {
    schema: { type: 'string', description: '更新后的群聊旁听配置与变更记录 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator' && identity.role !== 'reception')
      throw new Error('仅前台接待或主编排可调用')
    if (!args.threadId?.trim() && !args.channelId?.trim())
      throw new Error('必须提供 threadId 或 channelId 之一')
    if (args.channelId !== undefined && !isChatChannelId(args.channelId))
      throw new Error(`不支持的聊天渠道，可用聊天渠道：${listChatChannelIds().join('、')}`)
    const reason = args.reason.trim()
    if (!reason)
      throw new Error('reason 不能为空，请简明说明本次规则调整原因')
    if (args.replaceFocusTopics !== undefined && (args.addFocusTopics !== undefined || args.removeFocusTopics !== undefined))
      throw new Error('replaceFocusTopics 不能与 addFocusTopics 或 removeFocusTopics 同时传入')
    if (args.replaceIgnoreTopics !== undefined && (args.addIgnoreTopics !== undefined || args.removeIgnoreTopics !== undefined))
      throw new Error('replaceIgnoreTopics 不能与 addIgnoreTopics 或 removeIgnoreTopics 同时传入')
    if (args.replaceTriggerKeywords !== undefined && (args.addTriggerKeywords !== undefined || args.removeTriggerKeywords !== undefined))
      throw new Error('replaceTriggerKeywords 不能与 addTriggerKeywords 或 removeTriggerKeywords 同时传入')
    if (args.hourlyBudget !== undefined && (!Number.isFinite(args.hourlyBudget) || args.hourlyBudget < 0 || args.hourlyBudget > 1_000))
      throw new Error('hourlyBudget 必须是 0–1000 之间的数字')

    const hasMutation = args.instructions !== undefined
      || args.addFocusTopics !== undefined
      || args.removeFocusTopics !== undefined
      || args.replaceFocusTopics !== undefined
      || args.addIgnoreTopics !== undefined
      || args.removeIgnoreTopics !== undefined
      || args.replaceIgnoreTopics !== undefined
      || args.addTriggerKeywords !== undefined
      || args.removeTriggerKeywords !== undefined
      || args.replaceTriggerKeywords !== undefined
      || args.passiveGroupEnabled !== undefined
      || args.scenarioPreset !== undefined
      || args.passiveIntervalSeconds !== undefined
      || args.passiveMessageCount !== undefined
      || args.quietSeconds !== undefined
      || args.cooldownSeconds !== undefined
      || args.hourlyBudget !== undefined
    if (!hasMutation)
      throw new Error('至少需要提供一项旁听规则或旁听参数修改项')

    const refs = await references.load(identity)
    const target = await observerTarget(refs, { threadId: args.threadId, channelId: args.channelId, chatId: args.chatId })
    const updated = await chat.updateObserverCriteria({
      ...target,
      ...(args.scope !== undefined ? { scope: args.scope } : {}),
      ...(args.instructions !== undefined ? { instructions: args.instructions } : {}),
      ...(args.addFocusTopics !== undefined ? { addFocusTopics: args.addFocusTopics } : {}),
      ...(args.removeFocusTopics !== undefined ? { removeFocusTopics: args.removeFocusTopics } : {}),
      ...(args.replaceFocusTopics !== undefined ? { replaceFocusTopics: args.replaceFocusTopics } : {}),
      ...(args.addIgnoreTopics !== undefined ? { addIgnoreTopics: args.addIgnoreTopics } : {}),
      ...(args.removeIgnoreTopics !== undefined ? { removeIgnoreTopics: args.removeIgnoreTopics } : {}),
      ...(args.replaceIgnoreTopics !== undefined ? { replaceIgnoreTopics: args.replaceIgnoreTopics } : {}),
      ...(args.addTriggerKeywords !== undefined ? { addTriggerKeywords: args.addTriggerKeywords } : {}),
      ...(args.removeTriggerKeywords !== undefined ? { removeTriggerKeywords: args.removeTriggerKeywords } : {}),
      ...(args.replaceTriggerKeywords !== undefined ? { replaceTriggerKeywords: args.replaceTriggerKeywords } : {}),
      ...(args.passiveGroupEnabled !== undefined ? { passiveGroupEnabled: args.passiveGroupEnabled } : {}),
      ...(args.scenarioPreset !== undefined ? { scenarioPreset: args.scenarioPreset } : {}),
      ...(args.passiveIntervalSeconds !== undefined ? { passiveIntervalSeconds: args.passiveIntervalSeconds } : {}),
      ...(args.passiveMessageCount !== undefined ? { passiveMessageCount: args.passiveMessageCount } : {}),
      ...(args.quietSeconds !== undefined ? { quietSeconds: args.quietSeconds } : {}),
      ...(args.cooldownSeconds !== undefined ? { cooldownSeconds: args.cooldownSeconds } : {}),
      ...(args.hourlyBudget !== undefined ? { hourlyBudget: args.hourlyBudget } : {}),
      actor: identity.role,
      reason,
    })
    return shortJson(refs, updated)
  },
})

export const request_group_preset_change = defineTool({
  name: 'request_group_preset_change',
  description: '向群管理员发起「切换本群旁听场景预设」的审批确认（发送飞书/渠道确认卡片与面板待办）。仅在管理员同意后生效，未获批不改配置。前台接待与主编排可调用。',
  parameters: {
    triggerId: {
      type: 'string',
      required: true,
      description: '当前群聊消息的触发 ID（来自邮箱 triggerId）。',
    },
    preset: {
      type: 'string',
      required: true,
      enum: ['inherit', 'quiet', 'smart', 'active'],
      description: '拟切换的场景预设：inherit（跟随渠道全局）、quiet（安静助手，仅响应 @ 与私聊）、smart（智能旁听，推荐）、active（活跃值守，高频快速响应）。',
    },
    reason: {
      type: 'string',
      required: true,
      description: '向管理员说明为什么建议切换该群预设的简短理由。',
    },
  },
  output: {
    schema: { type: 'string', description: '预设切换审批单 ID 与投递状态 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator' && identity.role !== 'reception')
      throw new Error('仅前台接待或主编排可调用')

    const refs = await references.load(identity)
    const trigger = await db.trigger.findById(refs.resolve('tr', args.triggerId.trim()))
    if (!trigger)
      throw new Error('触发不存在')
    const thread = await db.thread.findById(trigger.threadId)
    if (!thread || thread.kind !== 'chat' || !isChatChannelId(thread.channelId))
      throw new Error('仅聊天渠道群聊支持切换场景预设')

    const { scope, chatId } = extractChatScopeAndId(thread.channelId, thread.refId)
    if (scope !== 'group' || !chatId)
      throw new Error('私聊不支持切换群聊场景预设，请在目标群聊中发起')

    const preset = args.preset as ChatGroupScenarioPreset
    if (!['inherit', 'quiet', 'smart', 'active'].includes(preset))
      throw new Error('preset 必须是 inherit / quiet / smart / active 之一')

    const reason = args.reason.trim()
    if (!reason)
      throw new Error('reason 不能为空，请写清切换预设的理由')

    const presetLabel = CHAT_SCENARIO_PRESET_LABELS[preset]
    const chatName = thread.title?.trim() || chatId
    const question = `申请将群「${chatName}」的场景预设切换为「${presetLabel}」。\n原因：${reason}\n请管理员确认是否同意切换？`

    const row = await enqueueQuestion({
      origin: identity.role,
      mainAgentId: identity.mainAgentId ?? thread.mainAgentId ?? null,
      triggerId: trigger.id,
      threadId: thread.id,
      projectId: thread.projectId ?? null,
    }, { question })

    await registerTicketApproval({
      askId: row.id,
      channelId: thread.channelId,
      threadId: thread.id,
      triggerId: trigger.id,
      chatId,
      question,
      payload: {
        kind: 'group_preset',
        targetPreset: preset,
        chatName,
        title: `切换群预设为「${presetLabel}」`,
        summary: reason,
      },
    })
    void chat.getChannel(thread.channelId)?.publish(row.id).catch(() => undefined)

    return JSON.stringify({
      id: row.id,
      status: 'pending_approval',
      channelId: thread.channelId,
      chatId,
      targetPreset: preset,
      presetLabel,
    })
  },
})
