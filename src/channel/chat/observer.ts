import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import type { ConfigureCall } from '@deepseek-ai/dsh-llm'
import type { BufferedChatMessage, PassiveGroupBufferState } from '@/channel/chat/buffer'
import type {
  ChatObserverDecision,
  ChatObserverEvaluator,
  ChatObserverInput,
} from '@/channel/chat/types'
import type { RoleModel } from '@/service/role-model.types'
import type { ChatChannelId, ChatObserverBudgetSnapshot } from '@/types/chat'
import { LlmError, ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { getServerContext } from 'dsh-h3/utils'
import { now } from '@/channel/_shared/primitives'
import { formatAttachmentLines } from '@/channel/chat/media'
import { db } from '@/database'
import { server } from '@/server'
import { roleModel } from '@/service/role-model'
import { formatActorDisplay, middleEllipsis, sanitizeChatText, sanitizeChatTitle } from '@/utils/display'

const HOUR_WINDOW_MS = 3_600_000
const OBSERVER_MAX_TOKENS = 512
const MAX_TITLE_LENGTH = 120
const MAX_SUMMARY_LENGTH = 500
const MAX_QUOTE_LENGTH = 200
const MAX_KEY_QUOTES = 3

export interface HourlyBudgetTrackerOptions {
  channelId?: ChatChannelId
  stateKey?: string
}

export class HourlyBudgetTracker {
  private timestamps: number[] = []
  private hydrated = false
  private hydrating: Promise<void> | null = null
  private persisting: Promise<void> = Promise.resolve()
  private readonly channelId?: ChatChannelId
  private readonly stateKey: string

  constructor(options?: HourlyBudgetTrackerOptions) {
    this.channelId = options?.channelId
    this.stateKey = options?.stateKey ?? 'observer_budget'
  }

  private prune(nowMs: number): void {
    const cutoff = nowMs - HOUR_WINDOW_MS
    let dropCount = 0
    while (dropCount < this.timestamps.length && this.timestamps[dropCount]! <= cutoff)
      dropCount += 1
    if (dropCount > 0)
      this.timestamps.splice(0, dropCount)
  }

  async hydrate(nowMs = Date.now()): Promise<void> {
    if (this.hydrated || !this.channelId) {
      this.hydrated = true
      return
    }
    if (this.hydrating)
      return this.hydrating
    const channelId = this.channelId
    this.hydrating = (async () => {
      const row = await db.sourceState.find(channelId, this.stateKey)
      if (row) {
        try {
          const parsed: unknown = JSON.parse(row.value)
          if (Array.isArray(parsed)) {
            for (const entry of parsed) {
              if (typeof entry === 'number' && Number.isFinite(entry))
                this.timestamps.push(entry)
            }
            this.timestamps.sort((a, b) => a - b)
          }
        }
        catch {}
      }
      this.prune(nowMs)
      this.hydrated = true
    })().finally(() => {
      this.hydrating = null
    })
    return this.hydrating
  }

  available(limit: number, nowMs = Date.now()): boolean {
    if (limit <= 0)
      return true
    this.prune(nowMs)
    return this.timestamps.length < limit
  }

  remaining(limit: number, nowMs = Date.now()): number {
    if (limit <= 0)
      return Number.POSITIVE_INFINITY
    this.prune(nowMs)
    return Math.max(0, limit - this.timestamps.length)
  }

  snapshot(limit: number, nowMs = Date.now()): ChatObserverBudgetSnapshot {
    this.prune(nowMs)
    const used = this.timestamps.length
    const normalizedLimit = Math.max(0, Math.trunc(limit))
    const remaining = normalizedLimit <= 0 ? null : Math.max(0, normalizedLimit - used)
    const oldest = this.timestamps[0]
    return {
      used,
      limit: normalizedLimit,
      remaining,
      windowResetAt: oldest !== undefined ? new Date(oldest + HOUR_WINDOW_MS).toISOString() : null,
    }
  }

  spend(nowMs = Date.now()): void {
    this.prune(nowMs)
    this.timestamps.push(nowMs)
    this.timestamps.sort((a, b) => a - b)
    if (this.channelId) {
      const channelId = this.channelId
      const snapshot = [...this.timestamps]
      const task = this.persisting.then(() =>
        db.sourceState.set(channelId, this.stateKey, JSON.stringify(snapshot), now()),
      )
      this.persisting = task.then(() => undefined, () => undefined)
    }
  }

  flushPersistence(): Promise<void> {
    return this.persisting
  }
}

function formatObserverMessageLine(item: BufferedChatMessage): string {
  const actor = item.senderName && item.senderName !== item.senderId
    ? `${item.senderName} (${item.senderId})`
    : item.senderId
  const text = item.text.replace(/\s+/g, ' ').trim()
  const attachmentText = [
    item.imagePaths?.length ? `[图片x${item.imagePaths.length}]` : '',
    formatAttachmentLines(item.attachments).replace(/\n/g, ' '),
  ].filter(Boolean).join(' ')
  const body = [text, attachmentText].filter(Boolean).join(' ')
  return `[${item.createdAt}] ${actor}: ${body}`.trim()
}

export function buildObserverPrompt(input: ChatObserverInput): { system: string, user: string } {
  const systemSections: string[] = [
    '你是 Supermesh 群聊静默旁听过滤器（Stateless Group Observer）。',
    '默认保持静默（verdict="ignore"）。仅当群聊出现需要研发/运维介入的真实故障、报错、阻塞问题、明确需求或命中关注主题时，才返回 verdict="notify"。',
    '日常寒暄、午餐奶茶、表情附和、已解决的随口闲聊一律返回 verdict="ignore"。',
    'urgency 规则：仅线上故障、服务不可用、数据损坏风险或紧急发版阻塞设为 "urgent"，其余一律设为 "normal"。',
  ]

  if (input.criteria.instructions.trim())
    systemSections.push(`[自定义旁听规则]\n${input.criteria.instructions.trim()}`)
  if (input.criteria.focusTopics.length > 0)
    systemSections.push(`[重点关注主题] ${input.criteria.focusTopics.join('、')}`)
  if (input.criteria.triggerKeywords?.length)
    systemSections.push(`[立即触发关键词] ${input.criteria.triggerKeywords.join('、')}`)
  if (input.criteria.ignoreTopics.length > 0)
    systemSections.push(`[明确忽略主题] ${input.criteria.ignoreTopics.join('、')}`)

  systemSections.push(
    '请严格只输出一个合法 JSON 对象，禁止输出 Markdown 解释或多余文本，字段格式如下：',
    '{"verdict":"ignore"|"notify","urgency":"normal"|"urgent","title":"简短议题标题","summary":"一两句话概括核心问题","keyQuotes":["关键原话1","关键原话2"],"reason":"简短判定原因"}',
  )

  const groupLabel = input.chatTitle ? `${input.chatTitle} (${input.chatId})` : input.chatId
  const userSections: string[] = [
    `渠道: ${input.channelId} | 群聊: ${groupLabel}${input.defaultProjectId ? ` | 默认项目: ${input.defaultProjectId}` : ''}`,
  ]
  if (input.matchedKeywords?.length)
    userSections.push(`[本批命中立即触发关键词] ${input.matchedKeywords.join('、')}（请重点核实是否需要立即介入；若仅为闲聊顺口提及仍返回 ignore）`)

  const tail = input.tailContext?.slice(-2) ?? []
  if (tail.length > 0) {
    userSections.push(
      '[上文衔接（已处理，仅供语境参考）]',
      ...tail.map(formatObserverMessageLine),
    )
  }

  userSections.push(
    `[待评估新消息（共 ${input.messages.length} 条）]`,
    ...input.messages.map(formatObserverMessageLine),
  )

  return {
    system: systemSections.join('\n'),
    user: userSections.join('\n'),
  }
}

function extractJsonCandidate(rawText: string): string | null {
  const trimmed = rawText.trim()
  if (!trimmed)
    return null

  const fenceOpen = trimmed.indexOf('```')
  if (fenceOpen >= 0) {
    const afterOpen = fenceOpen + 3
    const fenceClose = trimmed.indexOf('```', afterOpen)
    if (fenceClose > afterOpen) {
      let inner = trimmed.slice(afterOpen, fenceClose).trimStart()
      if (/^json(?:\s|$)/i.test(inner))
        inner = inner.slice(4).trim()
      else
        inner = inner.trim()
      if (inner)
        return inner
    }
  }

  const firstBrace = trimmed.indexOf('{')
  const lastBrace = trimmed.lastIndexOf('}')
  if (firstBrace >= 0 && lastBrace > firstBrace)
    return trimmed.slice(firstBrace, lastBrace + 1)

  return trimmed
}

export function parseObserverVerdict(rawText: string): ChatObserverDecision {
  const candidate = extractJsonCandidate(rawText)
  if (!candidate)
    return { verdict: 'ignore', reason: 'unparseable_observer_output' }

  let parsed: unknown
  try {
    parsed = JSON.parse(candidate)
  }
  catch {
    return { verdict: 'ignore', reason: 'unparseable_observer_output' }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    return { verdict: 'ignore', reason: 'unparseable_observer_output' }

  const obj = parsed as Record<string, unknown>
  if (obj.verdict !== 'ignore' && obj.verdict !== 'notify')
    return { verdict: 'ignore', reason: 'unparseable_observer_output' }

  const verdict = obj.verdict
  const urgency = obj.urgency === 'urgent'
    ? 'urgent'
    : obj.urgency === 'normal' || verdict === 'notify'
      ? 'normal'
      : undefined

  const title = typeof obj.title === 'string' && obj.title.trim()
    ? obj.title.trim().slice(0, MAX_TITLE_LENGTH)
    : undefined
  const summary = typeof obj.summary === 'string' && obj.summary.trim()
    ? obj.summary.trim().slice(0, MAX_SUMMARY_LENGTH)
    : undefined

  const keyQuotes = Array.isArray(obj.keyQuotes)
    ? obj.keyQuotes
        .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        .slice(0, MAX_KEY_QUOTES)
        .map(q => q.trim().slice(0, MAX_QUOTE_LENGTH))
    : undefined

  const rawReason = typeof obj.reason === 'string' ? obj.reason.trim() : ''
  const reason = rawReason || (verdict === 'notify' ? (summary ?? title ?? 'observer_notify') : 'chitchat_ignored')

  return {
    verdict,
    ...(urgency ? { urgency } : {}),
    ...(title ? { title } : {}),
    ...(summary ? { summary } : {}),
    ...(keyQuotes && keyQuotes.length > 0 ? { keyQuotes } : {}),
    reason,
  }
}

export function formatObserverProposalCard(
  state: PassiveGroupBufferState,
  decision: ChatObserverDecision,
): string {
  const urgencyLabel = decision.urgency === 'urgent' ? '紧急' : '常规'
  const fallbackGroup = middleEllipsis(state.chatId, { head: 8, tail: 6 })
  const groupLabel = state.chatTitle ? sanitizeChatTitle(state.chatTitle, fallbackGroup) : fallbackGroup
  const titleSuffix = decision.title ? `：${decision.title}` : ''
  const header = `[旁听提案 · ${urgencyLabel} · ${groupLabel}]${titleSuffix}`

  const summaryText = decision.summary || decision.reason
  const quotes = decision.keyQuotes && decision.keyQuotes.length > 0
    ? decision.keyQuotes.slice(0, MAX_KEY_QUOTES).map(q => sanitizeChatText(q)).filter(Boolean)
    : state.messages
        .map((item) => {
          const text = sanitizeChatText(item.text).replace(/\s+/g, ' ').trim()
          const attachmentText = formatAttachmentLines(item.attachments).replace(/\n/g, ' ').trim()
          const snippet = (text || attachmentText).slice(0, 80)
          const actor = formatActorDisplay(item.senderName, item.senderId)
          return snippet ? `${actor}: ${snippet}` : ''
        })
        .filter(Boolean)
        .slice(-2)

  const lines: string[] = [
    header,
    `摘要：${summaryText}`,
  ]
  if (quotes.length > 0)
    lines.push(`关键原话：${quotes.map(q => `「${q}」`).join('；')}`)

  const firstMsg = state.messages[0]
  const lastMsg = state.messages.at(-1)
  if (firstMsg && lastMsg) {
    const lastActor = formatActorDisplay(lastMsg.senderName, lastMsg.senderId)
    lines.push(`范围：共 ${state.messages.length} 条消息（${firstMsg.createdAt} ~ ${lastMsg.createdAt}，最新发言：${lastActor}）`)
  }
  return lines.join('\n')
}

export type ObserverModelResolver = () => Promise<RoleModel | null | undefined> | RoleModel | null | undefined

async function resolveObserverRoute(
  ctx: Context,
  resolveModel?: ObserverModelResolver,
): Promise<{ provider: string, model: string, explicitObserverEffort?: string }> {
  if (resolveModel) {
    const selected = await resolveModel()
    if (selected?.provider && selected.model) {
      return {
        provider: selected.provider,
        model: selected.model,
        ...(selected.reasoningEffort ? { explicitObserverEffort: selected.reasoningEffort } : {}),
      }
    }
  }
  else {
    const resolved = await roleModel.resolveEffective('observer').catch(() => null)
    if (resolved?.provider && resolved.model) {
      return {
        provider: resolved.provider,
        model: resolved.model,
        ...(resolved.reasoningEffort ? { explicitObserverEffort: resolved.reasoningEffort } : {}),
      }
    }
  }

  const defaultModelSvc = ctx.get('agentDefaultModel') as Context['agentDefaultModel'] | undefined
  const defaultSel = defaultModelSvc?.currentSelection()
  if (defaultSel?.provider && defaultSel.model) {
    return {
      provider: defaultSel.provider,
      model: defaultSel.model,
    }
  }

  throw new Error('observer_model_unconfigured')
}

export function createDshLlmObserverEvaluator(resolveModel?: ObserverModelResolver): ChatObserverEvaluator {
  return async (input: ChatObserverInput, signal?: AbortSignal): Promise<ChatObserverDecision> => {
    const ctx = getServerContext<Context>(server)
    const llm = ctx.get('llm') as Context['llm'] | undefined
    if (!llm)
      throw new Error('llm_unavailable')

    const route = await resolveObserverRoute(ctx, resolveModel)
    const configure: ConfigureCall = (controls, modelInfo) => {
      const efforts = modelInfo.reasoning?.efforts
      const explicitEffort = route.explicitObserverEffort
        ? ReasoningEffortId(route.explicitObserverEffort)
        : undefined
      const selectedEffort = explicitEffort && efforts?.some(item => item.id === explicitEffort)
        ? explicitEffort
        : efforts?.[0]?.id
      return {
        ...controls,
        ...(selectedEffort === undefined ? {} : { reasoningEffort: selectedEffort }),
        maxTokens: OBSERVER_MAX_TOKENS,
      }
    }

    const prepared = await llm.prepareCall(
      { provider: route.provider, model: route.model },
      signal,
      configure,
    )
    const { system, user } = buildObserverPrompt(input)

    let rawText = ''
    for await (const chunk of prepared.stream({
      ...prepared.config,
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: user }] }],
      ...(signal ? { signal } : {}),
    })) {
      if (chunk.type === 'text-delta')
        rawText += chunk.text
      else if (chunk.type === 'finish' && (chunk.reason.kind === 'error' || chunk.reason.kind === 'aborted'))
        throw LlmError.fromFailure(chunk.reason.failure)
    }

    const decision = parseObserverVerdict(rawText)
    return {
      ...decision,
      model: `${route.provider}/${route.model}`,
    }
  }
}
