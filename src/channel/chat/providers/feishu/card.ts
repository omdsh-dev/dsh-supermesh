import type { ChatInteractionAction, ChatRepoAddPrompt, ChatResultCardData, ChatResultCardRepo } from '@/channel/chat/types'
import type { TicketRepositoryStatus, TicketStatus } from '@/database/types'
import type {
  ChangeRadarDimension,
  DeliveryChangeOverview,
  DeliveryMetric,
  DeliveryPackage,
  DeliveryVisual,
  VerificationBadge,
  VisualPlanStepStatus,
} from '@/service/deliverable.types'
import type { RepoActionPayload } from '@/service/repository.types'
import type { MergeMethod } from '@/service/result.types'
import type { TimelineReportItem, TimelineSnapshot, TimelineTaskItem } from '@/service/timeline.types'
import type { ChatApprovalSummary } from '@/types/chat'
import { CHAT_SCENARIO_PRESET_LABELS } from '@/channel/chat/config'
import { CHANGE_MODULE_ACTION_LABELS } from '@/channel/chat/deliverable-media'
import {
  formatRepoActionSummaryLines,
  isAbsoluteHttpUrl,
  REPO_SOURCE_KIND_LABELS,
  REPO_STATUS_LABELS,
  RESULT_STATUS_LABELS,
} from '@/channel/chat/result-card'
import { filterValidTimelineReports } from '@/service/timeline'

export type FeishuCardActionValue
  = | {
    action: 'approve' | 'reject'
    askId: string
    channelId: 'feishu'
  }
  | {
    action: 'answer'
    askId: string
    optionText: string
    channelId: 'feishu'
  }
  | {
    action: 'ask_dismiss'
    askId: string
    channelId: 'feishu'
  }
  | {
    action: 'result_merge' | 'result_dismiss' | 'result_reject'
    ticketId: string
    mergeMethod?: MergeMethod
    channelId: 'feishu'
  }
  | {
    action: 'repo_add_approve' | 'repo_add_reject'
    askId: string
    channelId: 'feishu'
  }

export interface FeishuParsedOption {
  label: string
  value: string
  recommended: boolean
}

export interface FeishuCardButton {
  tag: 'button'
  text: {
    tag: 'plain_text'
    content: string
  }
  type: 'primary' | 'danger' | 'default'
  value: FeishuCardActionValue
}

export interface FeishuV1Card {
  config: {
    wide_screen_mode?: boolean
    update_multi?: boolean
  }
  header: {
    title: {
      tag: 'plain_text'
      content: string
    }
    template: 'blue' | 'green' | 'grey' | 'orange' | 'red'
  }
  elements: Record<string, unknown>[]
}

export interface FeishuV2Card {
  schema: '2.0'
  config: {
    wide_screen_mode?: boolean
    update_multi?: boolean
    streaming_mode?: boolean
    summary?: {
      content: string
    }
    streaming_config?: {
      print_frequency_ms?: { default: number }
      print_step?: { default: number }
      print_strategy?: 'fast' | 'delay'
    }
  }
  header?: {
    title: {
      tag: 'plain_text'
      content: string
    }
    template: 'blue' | 'green' | 'grey' | 'orange' | 'red'
  }
  body: {
    elements: Record<string, unknown>[]
  }
}

export const FEISHU_PROGRESS_ELEMENT_ID = 'progress_md'

export interface FeishuProgressCardData {
  ticketId: string
  title: string
  description?: string | null
  projectName: string
  status: TicketStatus | 'failed'
  paused?: boolean
  startedAt: string
  nowMs?: number
  detailUrl: string
  repositories: Array<{ name: string, branch?: string | null }>
  timeline: TimelineSnapshot | null
  note?: string
}

export type FeishuInteractiveCard = FeishuV1Card | FeishuV2Card

export interface FeishuCardCallbackResponse {
  toast?: {
    type: 'success' | 'info' | 'warning' | 'error'
    content: string
  }
  card?: {
    type: 'raw'
    data: FeishuInteractiveCard
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function parseValueRecord(raw: unknown): Record<string, unknown> | null {
  if (isRecord(raw))
    return raw
  if (typeof raw !== 'string' || !raw.trim())
    return null
  try {
    const parsed: unknown = JSON.parse(raw)
    return isRecord(parsed) ? parsed : null
  }
  catch {
    return null
  }
}

function buildApprovalBodyMarkdown(approval: ChatApprovalSummary, question?: string): string {
  const lines: string[] = []
  if (approval.kind === 'group_preset') {
    const presetLabel = approval.targetPreset ? CHAT_SCENARIO_PRESET_LABELS[approval.targetPreset] : '自定义'
    if (approval.chatName?.trim())
      lines.push(`**目标群聊：** ${approval.chatName.trim()}`)
    lines.push(`**拟切换预设：** ${presetLabel}`)
    const detail = approval.summary?.trim() || question?.trim() || approval.question.trim()
    if (detail) {
      lines.push('', detail)
    }
    return lines.join('\n')
  }
  if (approval.title?.trim())
    lines.push(`**拟建工单：** ${approval.title.trim()}`)
  if (approval.requesterName?.trim())
    lines.push(`**发起人：** ${approval.requesterName.trim()}${approval.scope === 'direct' ? '（私聊）' : ''}`)
  if (approval.projectId?.trim())
    lines.push(`**所属项目：** \`${approval.projectId.trim()}\``)

  const detail = approval.summary?.trim() || question?.trim() || approval.question.trim()
  if (detail) {
    if (lines.length > 0)
      lines.push('')
    lines.push(detail)
  }

  return lines.join('\n') || '检测到可跟进事项，请确认是否创建工单。'
}

function buildFeishuInputImageElements(
  inputImages: readonly { name?: string, path: string, caption?: string | null }[] | undefined,
  feishuInputImageKeys: Record<string, string> | undefined,
  sectionLabel = '工单发起图片',
): Record<string, unknown>[] {
  if (!inputImages?.length || !feishuInputImageKeys)
    return []
  const items: Array<{ imageKey: string, alt: string }> = []
  for (const img of inputImages) {
    const key = feishuInputImageKeys[img.path]
    if (!key)
      continue
    items.push({ imageKey: key, alt: clampSingleLine(img.caption?.trim() || img.name?.trim() || sectionLabel, 60) })
  }
  if (!items.length)
    return []
  const elements: Record<string, unknown>[] = [
    {
      tag: 'markdown',
      content: `**${sectionLabel}**`,
    },
  ]
  for (const item of items) {
    elements.push({
      tag: 'img',
      img_key: item.imageKey,
      alt: { tag: 'plain_text', content: item.alt },
      mode: 'fit_horizontal',
      preview: true,
    })
  }
  return elements
}

export function buildFeishuApprovalCard(
  approval: ChatApprovalSummary,
  question?: string,
): FeishuV1Card
export function buildFeishuApprovalCard(
  approval: ChatApprovalSummary,
  question: string | undefined,
  options: { visualPackage?: DeliveryPackage | null, feishuImageKeys?: Record<string, string>, inputImages?: readonly { name?: string, path: string, caption?: string | null }[], feishuInputImageKeys?: Record<string, string> },
): FeishuInteractiveCard
export function buildFeishuApprovalCard(
  approval: ChatApprovalSummary,
  question?: string,
  options?: { visualPackage?: DeliveryPackage | null, feishuImageKeys?: Record<string, string>, inputImages?: readonly { name?: string, path: string, caption?: string | null }[], feishuInputImageKeys?: Record<string, string> },
): FeishuInteractiveCard {
  const isPreset = approval.kind === 'group_preset'
  const presetLabel = approval.targetPreset ? CHAT_SCENARIO_PRESET_LABELS[approval.targetPreset] : '自定义'
  const headerTitle = isPreset
    ? `群聊预设切换确认 · ${presetLabel}`
    : (approval.title?.trim() ? `建单确认 · ${approval.title.trim()}` : '建单确认')
  const markdown = buildApprovalBodyMarkdown(approval, question)
  const inputImageElements = buildFeishuInputImageElements(options?.inputImages, options?.feishuInputImageKeys, '发起附图')

  if (options?.visualPackage || inputImageElements.length > 0) {
    const visualElements = options?.visualPackage
      ? buildFeishuVisualElements(
          options.visualPackage,
          options.feishuImageKeys ?? {},
          { fallbackAlt: headerTitle },
        )
      : []
    return {
      schema: '2.0',
      config: {
        wide_screen_mode: true,
        update_multi: true,
      },
      header: {
        title: {
          tag: 'plain_text',
          content: headerTitle.slice(0, 80),
        },
        template: 'blue',
      },
      body: {
        elements: [
          {
            tag: 'markdown',
            content: markdown,
          },
          ...visualElements,
          ...inputImageElements,
          { tag: 'hr' },
          {
            tag: 'column_set',
            flex_mode: 'none',
            horizontal_spacing: 'small',
            columns: [
              v2ButtonColumn({
                tag: 'button',
                text: { tag: 'plain_text', content: isPreset ? '同意切换' : '确认执行' },
                type: 'primary',
                behaviors: [
                  {
                    type: 'callback',
                    value: {
                      action: 'approve',
                      askId: approval.askId,
                      channelId: 'feishu',
                    } satisfies FeishuCardActionValue,
                  },
                ],
              }),
              v2ButtonColumn({
                tag: 'button',
                text: { tag: 'plain_text', content: isPreset ? '保持不变' : '忽略' },
                type: 'danger',
                behaviors: [
                  {
                    type: 'callback',
                    value: {
                      action: 'reject',
                      askId: approval.askId,
                      channelId: 'feishu',
                    } satisfies FeishuCardActionValue,
                  },
                ],
              }),
            ],
          },
          {
            tag: 'markdown',
            content: `<font color="grey">${
              isPreset
                ? `仅管理员可操作；也可引用回复「同意」或「保持不变」（ID: ${approval.askId}）`
                : `也可引用回复「同意」或「忽略」（ID: ${approval.askId}）`
            }</font>`,
            text_size: 'notation',
          },
        ],
      },
    }
  }

  const actions: FeishuCardButton[] = [
    {
      tag: 'button',
      text: { tag: 'plain_text', content: isPreset ? '同意切换' : '允许建单' },
      type: 'primary',
      value: {
        action: 'approve',
        askId: approval.askId,
        channelId: 'feishu',
      },
    },
    {
      tag: 'button',
      text: { tag: 'plain_text', content: isPreset ? '保持不变' : '忽略' },
      type: 'danger',
      value: {
        action: 'reject',
        askId: approval.askId,
        channelId: 'feishu',
      },
    },
  ]

  return {
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    header: {
      title: {
        tag: 'plain_text',
        content: headerTitle,
      },
      template: 'blue',
    },
    elements: [
      {
        tag: 'markdown',
        content: markdown,
      },
      {
        tag: 'hr',
      },
      {
        tag: 'action',
        actions,
      },
      {
        tag: 'note',
        elements: [
          {
            tag: 'plain_text',
            content: isPreset
              ? `仅管理员可操作；也可引用回复「同意」或「保持不变」（ID: ${approval.askId}）`
              : `也可引用回复「同意」或「忽略」（ID: ${approval.askId}）`,
          },
        ],
      },
    ],
  }
}

export function buildFeishuApprovalDecisionCard(
  summary: ChatApprovalSummary,
  statusText: string,
  preservedImages?: readonly { imageKey: string, caption?: string }[],
): FeishuV1Card {
  const isApproved = summary.status === 'approved'
  const isRejected = summary.status === 'rejected'
  const isPreset = summary.kind === 'group_preset'
  const presetLabel = summary.targetPreset ? CHAT_SCENARIO_PRESET_LABELS[summary.targetPreset] : '自定义'
  const template = isApproved ? 'green' : (isRejected ? 'grey' : 'blue')
  const titlePrefix = isPreset
    ? (isApproved ? `已切换群聊预设 · ${presetLabel}` : (isRejected ? '已保持原预设' : '群聊预设切换确认'))
    : (isApproved ? '已允许建单' : (isRejected ? '已忽略建单' : '建单确认'))
  const headerTitle = isPreset
    ? titlePrefix
    : (summary.title?.trim() ? `${titlePrefix} · ${summary.title.trim()}` : titlePrefix)

  const markdown = buildApprovalBodyMarkdown(summary)
  const noteParts = [statusText.trim() || titlePrefix]
  if (summary.decidedBy?.trim() && !noteParts[0]!.includes(summary.decidedBy.trim()))
    noteParts.push(`操作人：${summary.decidedBy.trim()}`)

  const imageElements: Record<string, unknown>[] = (preservedImages ?? []).slice(0, 4).map(item => ({
    tag: 'img',
    img_key: item.imageKey,
    alt: { tag: 'plain_text', content: clampSingleLine(item.caption || '原附图', 60) },
    mode: 'fit_horizontal',
    preview: true,
  }))

  return {
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    header: {
      title: {
        tag: 'plain_text',
        content: headerTitle,
      },
      template,
    },
    elements: [
      {
        tag: 'markdown',
        content: markdown,
      },
      ...imageElements,
      {
        tag: 'hr',
      },
      {
        tag: 'note',
        elements: [
          {
            tag: 'plain_text',
            content: noteParts.join(' · '),
          },
        ],
      },
    ],
  }
}

const OPTION_LINE_RE = /^\s*(?:\d+[.)、]|[A-D][.)、]|[-*]\s*\[?\d+\]?)\s+(\S.*)$/i
const RECOMMENDED_MARKER_RE = /\((?:recommended|推荐)\)|（推荐）|【推荐】/i

export function parseFeishuAskOptions(question: string): { prompt: string, options: FeishuParsedOption[] } {
  const lines = question.split(/\r?\n/)
  const options: FeishuParsedOption[] = []
  const promptLines: string[] = []
  for (const rawLine of lines) {
    const match = OPTION_LINE_RE.exec(rawLine)
    if (match && options.length < 4) {
      const text = match[1]!.trim()
      const recommended = RECOMMENDED_MARKER_RE.test(text)
      const cleaned = text.replace(RECOMMENDED_MARKER_RE, '').replace(/\s+/g, ' ').replace(/\s+([：:,，])/g, '$1').trim()
      const labelSource = cleaned || text
      const labelText = labelSource.split(/[：:]/, 1)[0]?.trim() || labelSource
      options.push({
        label: recommended ? `${labelText} (推荐)` : labelText,
        value: labelSource,
        recommended,
      })
      continue
    }
    promptLines.push(rawLine)
  }
  if (options.length < 2)
    return { prompt: question.trim(), options: [] }
  return {
    prompt: promptLines.join('\n').trim() || question.trim(),
    options,
  }
}

export function buildFeishuAskCard(
  askId: string,
  question: string,
  explicitOptions?: readonly FeishuParsedOption[],
): FeishuV1Card
export function buildFeishuAskCard(
  askId: string,
  question: string,
  explicitOptions: readonly FeishuParsedOption[] | undefined,
  options: { visualPackage?: DeliveryPackage | null, feishuImageKeys?: Record<string, string>, inputImages?: readonly { name?: string, path: string, caption?: string | null }[], feishuInputImageKeys?: Record<string, string> },
): FeishuInteractiveCard
export function buildFeishuAskCard(
  askId: string,
  question: string,
  explicitOptions?: readonly FeishuParsedOption[],
  options?: { visualPackage?: DeliveryPackage | null, feishuImageKeys?: Record<string, string>, inputImages?: readonly { name?: string, path: string, caption?: string | null }[], feishuInputImageKeys?: Record<string, string> },
): FeishuInteractiveCard {
  const parsed = explicitOptions?.length
    ? { prompt: question.trim(), options: [...explicitOptions] }
    : parseFeishuAskOptions(question)

  const hasOptions = parsed.options.length >= 2
  const inputImageElements = buildFeishuInputImageElements(options?.inputImages, options?.feishuInputImageKeys, '关联发起图片')

  if (options?.visualPackage || inputImageElements.length > 0) {
    const visualElements = options?.visualPackage
      ? buildFeishuVisualElements(
          options.visualPackage,
          options.feishuImageKeys ?? {},
          { fallbackAlt: options.visualPackage.headline || '附图' },
        )
      : []
    const v2Elements: Record<string, unknown>[] = [
      {
        tag: 'markdown',
        content: question.trim(),
      },
      ...visualElements,
      ...inputImageElements,
      { tag: 'hr' },
    ]
    if (hasOptions) {
      v2Elements.push({
        tag: 'column_set',
        flex_mode: 'none',
        horizontal_spacing: 'small',
        columns: parsed.options.slice(0, 4).map(opt => v2ButtonColumn({
          tag: 'button',
          text: { tag: 'plain_text', content: opt.label },
          type: opt.recommended ? 'primary' : 'default',
          behaviors: [
            {
              type: 'callback',
              value: {
                action: 'answer',
                askId,
                optionText: opt.value,
                channelId: 'feishu',
              } satisfies FeishuCardActionValue,
            },
          ],
        })),
      })
    }
    v2Elements.push(
      {
        tag: 'column_set',
        flex_mode: 'none',
        horizontal_spacing: 'small',
        columns: [
          v2ButtonColumn({
            tag: 'button',
            text: { tag: 'plain_text', content: '关闭 / 忽略' },
            type: 'default',
            behaviors: [
              {
                type: 'callback',
                value: {
                  action: 'ask_dismiss',
                  askId,
                  channelId: 'feishu',
                } satisfies FeishuCardActionValue,
              },
            ],
          }),
        ],
      },
      {
        tag: 'markdown',
        content: `<font color="grey">${
          hasOptions
            ? `点击按钮作答或关闭，也可在话题内直接回复（ID: ${askId}）`
            : `直接在话题内回复即可作答；无需处理可点击关闭（ID: ${askId}）`
        }</font>`,
        text_size: 'notation',
      },
    )
    return {
      schema: '2.0',
      config: {
        wide_screen_mode: true,
        update_multi: true,
      },
      header: {
        title: {
          tag: 'plain_text',
          content: hasOptions ? '需要你确认选择' : '需要你的回复',
        },
        template: 'blue',
      },
      body: {
        elements: v2Elements,
      },
    }
  }

  const dismissButton: FeishuCardButton = {
    tag: 'button',
    text: { tag: 'plain_text', content: '关闭 / 忽略' },
    type: 'default',
    value: {
      action: 'ask_dismiss',
      askId,
      channelId: 'feishu',
    },
  }

  const optionActions: FeishuCardButton[] = hasOptions
    ? parsed.options.slice(0, 4).map(opt => ({
        tag: 'button',
        text: { tag: 'plain_text', content: opt.label },
        type: opt.recommended ? 'primary' : 'default',
        value: {
          action: 'answer',
          askId,
          optionText: opt.value,
          channelId: 'feishu',
        },
      }))
    : []

  const elements: Record<string, unknown>[] = [
    {
      tag: 'markdown',
      content: question.trim(),
    },
    {
      tag: 'hr',
    },
  ]

  if (hasOptions) {
    elements.push(
      {
        tag: 'action',
        actions: optionActions,
      },
      {
        tag: 'action',
        actions: [dismissButton],
      },
    )
  }
  else {
    elements.push({
      tag: 'action',
      actions: [dismissButton],
    })
  }

  elements.push({
    tag: 'note',
    elements: [
      {
        tag: 'plain_text',
        content: hasOptions
          ? `点击按钮作答或关闭，也可在话题内直接回复（ID: ${askId}）`
          : `直接在话题内回复即可作答；无需处理可点击关闭（ID: ${askId}）`,
      },
    ],
  })

  return {
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    header: {
      title: {
        tag: 'plain_text',
        content: hasOptions ? '需要你确认选择' : '需要你的回复',
      },
      template: 'blue',
    },
    elements,
  }
}

export function buildFeishuAskClosedCard(input: {
  question: string
  status: 'answered' | 'dismissed'
  answer?: string
  note: string
  preservedImages?: readonly { imageKey: string, caption?: string }[]
}): FeishuV1Card {
  const isAnswered = input.status === 'answered'
  const baseQuestion = input.question.trim()
  const answerText = input.answer?.trim()
  const markdownParts: string[] = []
  if (baseQuestion)
    markdownParts.push(baseQuestion)
  if (isAnswered && answerText)
    markdownParts.push(`**已回复：** ${answerText.slice(0, 500)}`)
  const content = markdownParts.join('\n\n') || (isAnswered ? '该提问已回答。' : '该提问已关闭/忽略。')
  const noteText = input.note.trim() || (isAnswered ? '已回答' : '已关闭 / 已忽略')
  const imageElements: Record<string, unknown>[] = (input.preservedImages ?? []).slice(0, 4).map(item => ({
    tag: 'img',
    img_key: item.imageKey,
    alt: { tag: 'plain_text', content: clampSingleLine(item.caption || '原附图', 60) },
    mode: 'fit_horizontal',
    preview: true,
  }))

  return {
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    header: {
      title: {
        tag: 'plain_text',
        content: isAnswered ? '已回答' : '已关闭',
      },
      template: isAnswered ? 'green' : 'grey',
    },
    elements: [
      {
        tag: 'markdown',
        content,
      },
      ...imageElements,
      {
        tag: 'hr',
      },
      {
        tag: 'note',
        elements: [
          {
            tag: 'plain_text',
            content: noteText,
          },
        ],
      },
    ],
  }
}

export function buildFeishuAskAnsweredCard(
  question: string,
  selectedText: string,
  actor?: string,
  preservedImages?: readonly { imageKey: string, caption?: string }[],
): FeishuV1Card {
  const noteParts = [`已选择：${selectedText}`]
  if (actor?.trim())
    noteParts.push(`操作人：${actor.trim()}`)
  return buildFeishuAskClosedCard({
    question,
    status: 'answered',
    answer: selectedText,
    note: noteParts.join(' · '),
    preservedImages,
  })
}

function v2ButtonColumn(button: Record<string, unknown>): Record<string, unknown> {
  return {
    tag: 'column',
    width: 'auto',
    elements: [button],
  }
}

function formatElapsedDuration(startedAt: string, nowMs: number): string {
  const startMs = Date.parse(startedAt)
  if (!Number.isFinite(startMs))
    return '0s'
  const seconds = Math.max(0, Math.floor((nowMs - startMs) / 1000))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hours > 0)
    return `${hours}h ${minutes}m`
  if (minutes > 0)
    return `${minutes}m ${secs}s`
  return `${secs}s`
}

function clampSingleLine(value: string, maxLen: number): string {
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (normalized.length <= maxLen)
    return normalized
  return `${normalized.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`
}

function normalizeInline(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function clickablePanelTitle(label: string): string {
  return `▸ 点击展开/收起 · ${label}`
}

function splitMarkdownChunks(text: string, maxChars = 4000): string[] {
  const normalized = text.trim()
  if (!normalized)
    return []
  if (normalized.length <= maxChars)
    return [normalized]
  const chunks: string[] = []
  let current = ''
  const pushCurrent = () => {
    if (current)
      chunks.push(current)
    current = ''
  }
  for (const paragraph of normalized.split(/\n{2,}/)) {
    const candidate = current ? `${current}\n\n${paragraph}` : paragraph
    if (candidate.length <= maxChars) {
      current = candidate
      continue
    }
    pushCurrent()
    if (paragraph.length <= maxChars) {
      current = paragraph
      continue
    }
    for (let index = 0; index < paragraph.length; index += maxChars)
      chunks.push(paragraph.slice(index, index + maxChars))
  }
  pushCurrent()
  return chunks
}

function renderProgressDots(done: number, total: number): string {
  if (total <= 0)
    return ''
  const ratio = Math.max(0, Math.min(1, done / total))
  const slots = 5
  const filled = Math.round(ratio * slots)
  const pct = Math.round(ratio * 100)
  const dots = `${'●'.repeat(filled)}${'○'.repeat(slots - filled)}`
  return `${done} / ${total}（${pct}%） ${dots}`
}

function renderCompactDots(done: number, total: number): string {
  if (total <= 0)
    return ''
  const ratio = Math.max(0, Math.min(1, done / total))
  const slots = 5
  const filled = Math.round(ratio * slots)
  return `${'●'.repeat(filled)}${'○'.repeat(slots - filled)}`
}

interface OrderedProgressChild {
  task: TimelineTaskItem
  depth: number
  isLast: boolean
}

interface OrderedProgressPhase {
  root: TimelineTaskItem
  children: OrderedProgressChild[]
}

function groupProgressPhases(tasks: readonly TimelineTaskItem[]): OrderedProgressPhase[] {
  const activeTasks = tasks.filter(item => item.status !== 'retired')
  const ids = new Set(activeTasks.map(item => item.id))
  const byParent = new Map<string | null, TimelineTaskItem[]>()
  for (const task of activeTasks) {
    const key = task.parent && ids.has(task.parent) ? task.parent : null
    const list = byParent.get(key)
    if (list)
      list.push(task)
    else
      byParent.set(key, [task])
  }

  const visited = new Set<string>()
  const phases: OrderedProgressPhase[] = []

  const collectChildren = (parentId: string, depth: number, acc: Array<{ task: TimelineTaskItem, depth: number }>): void => {
    const siblings = byParent.get(parentId) ?? []
    for (const item of siblings) {
      if (visited.has(item.id))
        continue
      visited.add(item.id)
      acc.push({ task: item, depth })
      collectChildren(item.id, Math.min(depth + 1, 2), acc)
    }
  }

  const addRoot = (root: TimelineTaskItem): void => {
    if (visited.has(root.id))
      return
    visited.add(root.id)
    const rawChildren: Array<{ task: TimelineTaskItem, depth: number }> = []
    collectChildren(root.id, 1, rawChildren)
    const children: OrderedProgressChild[] = rawChildren.map((entry, idx) => ({
      task: entry.task,
      depth: entry.depth,
      isLast: idx === rawChildren.length - 1,
    }))
    phases.push({ root, children })
  }

  for (const root of byParent.get(null) ?? [])
    addRoot(root)
  for (const task of activeTasks) {
    if (!visited.has(task.id))
      addRoot(task)
  }

  return phases
}

function formatRootIcon(status: TimelineTaskItem['status']): string {
  switch (status) {
    case 'done':
      return '<font color="green">✓</font>'
    case 'active':
      return '<font color="blue">▸</font>'
    case 'paused':
      return '<font color="orange">‖</font>'
    case 'blocked':
      return '<font color="red">✕</font>'
    default:
      return '<font color="grey">●</font>'
  }
}

function formatAttentionTag(status: TimelineTaskItem['status']): string {
  if (status === 'active')
    return ' <text_tag color=\'blue\'>进行中</text_tag>'
  if (status === 'blocked')
    return ' <text_tag color=\'red\'>受阻</text_tag>'
  if (status === 'paused')
    return ' <text_tag color=\'orange\'>已暂停</text_tag>'
  return ''
}

function formatProgressTreeLines(phases: readonly OrderedProgressPhase[]): string[] {
  const lines: string[] = []
  const hasAnyChildren = phases.some(phase => phase.children.length > 0)
  for (let i = 0; i < phases.length; i += 1) {
    const phase = phases[i]!
    if (hasAnyChildren && i > 0)
      lines.push('')

    const root = phase.root
    const icon = formatRootIcon(root.status)
    const priority = root.priority ? ` \`${root.priority}\`` : ''
    const childTotal = phase.children.length
    const childDone = phase.children.filter(c => c.task.status === 'done').length
    const countSuffix = childTotal > 0 ? ` <font color="grey">(${childDone}/${childTotal})</font>` : ''
    const tag = formatAttentionTag(root.status)
    const rootNote = childTotal === 0 && root.note?.trim() && (root.status === 'active' || root.status === 'blocked' || root.status === 'paused')
      ? ` <font color="grey">— ${normalizeInline(root.note)}</font>`
      : ''
    lines.push(`${icon} **${i + 1}. ${root.title}**${priority}${countSuffix}${tag}${rootNote}`)

    for (const child of phase.children) {
      const indent = child.depth > 1 ? '\u00A0\u00A0\u00A0\u00A0' : '\u00A0\u00A0'
      const branch = child.isLast ? '└ ' : '│ '
      const prefix = `${indent}${branch}`
      const t = child.task
      const shortNote = t.note?.trim() ? ` <font color="grey">— ${normalizeInline(t.note)}</font>` : ''

      if (t.status === 'done') {
        lines.push(`${prefix}<font color="green">✓</font> <font color="grey">${t.title}</font>`)
      }
      else if (t.status === 'active') {
        lines.push(`${prefix}<font color="blue">●</font> **${t.title}**${shortNote}`)
      }
      else if (t.status === 'blocked') {
        lines.push(`${prefix}<font color="red">✕</font> <text_tag color='red'>受阻</text_tag> **${t.title}**${shortNote}`)
      }
      else if (t.status === 'paused') {
        lines.push(`${prefix}<font color="orange">‖</font> <text_tag color='orange'>已暂停</text_tag> **${t.title}**${shortNote}`)
      }
      else {
        lines.push(`${prefix}<font color="grey">○ ${t.title}</font>`)
      }
    }
  }

  return lines
}

function extractAttentionItems(reports: readonly TimelineReportItem[]): string[] {
  const latest = reports.at(-1)
  if (!latest)
    return []
  return [
    ...latest.summary.uncertainties,
    ...latest.summary.userActions,
  ]
    .map(item => item.trim())
    .filter(Boolean)
}

function formatReportClock(report: TimelineReportItem): string {
  const raw = report.createdAt ?? report.end ?? report.start
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0)
    return ''
  const ms = raw >= 1_000_000_000_000
    ? raw
    : (raw >= 1_000_000_000 ? raw * 1000 : 0)
  if (!ms)
    return ''
  const date = new Date(ms)
  if (Number.isNaN(date.getTime()))
    return ''
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function buildStageReportPanelTitle(reports: readonly TimelineReportItem[]): string {
  const latest = reports.at(-1)
  const base = `阶段播报（${reports.length}）`
  if (!latest)
    return base
  const clock = formatReportClock(latest)
  return clock ? `${base} · ${clock}` : base
}

function formatTimelineReportsMarkdown(reports: readonly TimelineReportItem[], isFinished: boolean): string {
  const latest = reports.at(-1)
  if (!latest)
    return ''
  const lines: string[] = []
  const latestClock = formatReportClock(latest)
  lines.push(latestClock ? `**最新进展** <font color="grey">· ${latestClock}</font>` : '**最新进展**')
  for (const item of latest.summary.progress) {
    const cleaned = normalizeInline(item)
    if (cleaned)
      lines.push(`• ${cleaned}`)
  }
  if (!isFinished && latest.summary.uncertainties.length > 0) {
    const items = latest.summary.uncertainties.map(s => normalizeInline(s)).filter(Boolean)
    if (items.length > 0)
      lines.push(`<font color="orange">风险/待确认：</font>${items.join('；')}`)
  }
  if (!isFinished && latest.summary.userActions.length > 0) {
    const items = latest.summary.userActions.map(s => normalizeInline(s)).filter(Boolean)
    if (items.length > 0)
      lines.push(`<font color="orange">建议关注：</font>${items.join('；')}`)
  }

  if (reports.length > 1) {
    const earlier = reports.slice(0, -1)
    const recentEarlier = earlier.slice(-3).reverse()
    lines.push('')
    for (let i = 0; i < recentEarlier.length; i += 1) {
      const report = recentEarlier[i]!
      const num = earlier.length - i
      const clock = formatReportClock(report)
      const firstBullet = report.summary.progress.map(item => item.trim()).find(Boolean)
      const teaser = firstBullet ? normalizeInline(firstBullet) : '阶段更新'
      const prefix = clock ? `历史 #${num} · ${clock} ` : `历史 #${num} · `
      lines.push(`<font color="grey">${prefix}${teaser}</font>`)
    }
  }

  return lines.join('\n')
}

function resolveProgressStatusMeta(data: FeishuProgressCardData): {
  template: 'blue' | 'green' | 'grey' | 'orange' | 'red'
  headerPrefix: string
  statusTag: string
} {
  const hasBlocked = Boolean(data.timeline?.tasks.some(task => task.status === 'blocked'))
  if (data.status === 'failed') {
    return {
      template: 'red',
      headerPrefix: '执行失败',
      statusTag: '<text_tag color=\'red\'>执行失败</text_tag>',
    }
  }
  if (data.status === 'cancelled') {
    return {
      template: 'grey',
      headerPrefix: '已取消',
      statusTag: '<text_tag color=\'neutral\'>已取消</text_tag>',
    }
  }
  if (data.status === 'done') {
    return {
      template: 'green',
      headerPrefix: '已完成',
      statusTag: '<text_tag color=\'green\'>已完成</text_tag>',
    }
  }
  if (data.status === 'ready') {
    return {
      template: 'green',
      headerPrefix: '已完成执行',
      statusTag: '<text_tag color=\'green\'>已完成执行</text_tag>',
    }
  }
  if (data.paused) {
    return {
      template: 'orange',
      headerPrefix: '已暂停',
      statusTag: '<text_tag color=\'orange\'>已暂停</text_tag>',
    }
  }
  if (hasBlocked) {
    return {
      template: 'orange',
      headerPrefix: '执行受阻',
      statusTag: '<text_tag color=\'orange\'>执行受阻</text_tag>',
    }
  }
  if (data.status === 'queued') {
    return {
      template: 'blue',
      headerPrefix: '已创建工单',
      statusTag: '<text_tag color=\'blue\'>排队中</text_tag>',
    }
  }
  return {
    template: 'blue',
    headerPrefix: '执行中',
    statusTag: '<text_tag color=\'blue\'>执行中</text_tag>',
  }
}

function isProgressFinished(data: FeishuProgressCardData): boolean {
  const [done, total] = data.timeline?.progress ?? [0, 0]
  return data.status === 'ready'
    || data.status === 'done'
    || data.status === 'cancelled'
    || (total > 0 && done >= total)
}

function buildProgressBodyMarkdown(data: FeishuProgressCardData, validReports: readonly TimelineReportItem[]): string {
  const lines: string[] = []
  const phases = data.timeline ? groupProgressPhases(data.timeline.tasks) : []
  const finished = isProgressFinished(data)
  if (phases.length > 0) {
    lines.push(...formatProgressTreeLines(phases))
  }
  else {
    const desc = data.description?.trim()
    if (desc) {
      lines.push(`**${data.title}**`, desc, '')
    }
    else {
      lines.push(`**${data.title}**`, '')
    }
    if (!finished) {
      lines.push(
        data.status === 'queued'
          ? '<font color="grey">排队中，等待 Worker 接单执行…</font>'
          : '<font color="grey">Worker 已启动，正在分析需求并规划执行步骤…</font>',
      )
    }
  }

  const attention = finished ? [] : extractAttentionItems(validReports)
  if (attention.length > 0)
    lines.push('', `<font color="orange">⚠ 待关注：${attention.map(item => normalizeInline(item)).join('；')}</font>`)

  if (data.note?.trim())
    lines.push('', `**说明：** ${data.note.trim()}`)

  return lines.join('\n')
}

export function formatFeishuProgressMarkdown(data: FeishuProgressCardData): string {
  const nowMs = data.nowMs ?? Date.now()
  const elapsed = formatElapsedDuration(data.startedAt, nowMs)
  const [done, total] = data.timeline?.progress ?? [0, 0]
  const progressText = renderProgressDots(done, total)
  const validReports = filterValidTimelineReports(data.timeline?.reports ?? [])

  const metaParts = [
    data.projectName ? `**项目：** ${data.projectName}` : '',
    progressText ? `**进度：** ${progressText}` : '',
    `**已耗时：** ${elapsed}`,
  ].filter(Boolean)

  const lines: string[] = [metaParts.join(' · ')]

  if (data.repositories.length > 0) {
    const repoText = data.repositories
      .slice(0, 4)
      .map(repo => repo.branch ? `\`${repo.name}\` (${repo.branch})` : `\`${repo.name}\``)
      .join('、')
    lines.push(`**仓库：** ${repoText}${data.repositories.length > 4 ? ` 等 ${data.repositories.length} 个` : ''}`)
  }

  lines.push('', buildProgressBodyMarkdown(data, validReports))
  if (!isAbsoluteHttpUrl(data.detailUrl) && data.detailUrl)
    lines.push('', `<font color="grey">详情：${data.detailUrl}</font>`)
  return lines.join('\n')
}

export function buildFeishuProgressCard(
  data: FeishuProgressCardData,
  _options?: { streaming?: boolean },
): FeishuV2Card {
  const nowMs = data.nowMs ?? Date.now()
  const elapsed = formatElapsedDuration(data.startedAt, nowMs)
  const [done, total] = data.timeline?.progress ?? [0, 0]
  const validReports = filterValidTimelineReports(data.timeline?.reports ?? [])
  const finished = isProgressFinished(data)
  const { template, headerPrefix, statusTag } = resolveProgressStatusMeta(data)
  const headerTitle = clampSingleLine(`${headerPrefix} · ${data.ticketId} ${data.title}`, 72)

  const compactRepoSummary = data.repositories.length > 0
    ? `${data.repositories.slice(0, 2).map(repo => repo.branch ? `\`${repo.name}\` (${repo.branch})` : `\`${repo.name}\``).join('、')}${data.repositories.length > 2 ? ` 等 ${data.repositories.length} 个` : ''}`
    : '<font color="grey">无绑定仓库</font>'

  const compactDots = renderCompactDots(done, total)
  const progressColumnContent = total > 0
    ? `<font color="grey">执行进度</font>\n**${done} / ${total}** ${compactDots}\n${statusTag}`
    : `<font color="grey">执行进度</font>\n${statusTag}`

  const metricsColumnSet: Record<string, unknown> = {
    tag: 'column_set',
    flex_mode: 'trisect',
    background_style: 'grey',
    horizontal_spacing: 'small',
    columns: [
      {
        tag: 'column',
        width: 'weighted',
        weight: 1,
        elements: [
          {
            tag: 'markdown',
            content: `<font color="grey">项目与仓库</font>\n**${data.projectName || '未指定'}**\n${compactRepoSummary}`,
          },
        ],
      },
      {
        tag: 'column',
        width: 'weighted',
        weight: 1,
        elements: [
          {
            tag: 'markdown',
            content: progressColumnContent,
          },
        ],
      },
      {
        tag: 'column',
        width: 'weighted',
        weight: 1,
        elements: [
          {
            tag: 'markdown',
            content: `<font color="grey">已耗时</font>\n**${elapsed}**`,
          },
        ],
      },
    ],
  }

  const elements: Record<string, unknown>[] = [
    metricsColumnSet,
    {
      tag: 'markdown',
      element_id: FEISHU_PROGRESS_ELEMENT_ID,
      content: buildProgressBodyMarkdown(data, validReports),
    },
  ]

  if (validReports.length > 0) {
    elements.push({
      tag: 'collapsible_panel',
      expanded: false,
      border: { color: 'grey', corner_radius: '8px' },
      header: {
        title: {
          tag: 'plain_text',
          content: clickablePanelTitle(buildStageReportPanelTitle(validReports)),
        },
      },
      elements: [
        {
          tag: 'markdown',
          content: formatTimelineReportsMarkdown(validReports, finished),
        },
      ],
    })
  }

  const hasHttpDetailUrl = isAbsoluteHttpUrl(data.detailUrl)
  if (hasHttpDetailUrl) {
    elements.push(
      { tag: 'hr' },
      {
        tag: 'column_set',
        flex_mode: 'none',
        horizontal_spacing: 'small',
        columns: [
          v2ButtonColumn({
            tag: 'button',
            text: { tag: 'plain_text', content: '查看详情' },
            type: 'default',
            behaviors: [{ type: 'open_url', default_url: data.detailUrl }],
          }),
        ],
      },
    )
  }

  const baseFooter = data.status === 'failed'
    ? `工单 ${data.ticketId} 执行异常，请前往 Web 详情页排查`
    : data.status === 'cancelled'
      ? `工单 ${data.ticketId} 已取消`
      : data.status === 'ready'
        ? `工单 ${data.ticketId} 已完成执行，请在验收卡片确认合入或打回`
        : data.status === 'done'
          ? `工单 ${data.ticketId} 已完成`
          : data.status === 'queued'
            ? `工单 ${data.ticketId} 已创建并排队 · Worker 启动后将自动原地更新`
            : '时间线变化或每分钟自动刷新'
  const footerNote = !hasHttpDetailUrl && data.detailUrl
    ? `${baseFooter} · 详情：${data.detailUrl}`
    : baseFooter

  elements.push({
    tag: 'markdown',
    content: `<font color="grey">${footerNote}</font>`,
    text_size: 'notation',
  })

  return {
    schema: '2.0',
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    header: {
      title: {
        tag: 'plain_text',
        content: headerTitle,
      },
      template,
    },
    body: {
      elements,
    },
  }
}

const RESULT_REPO_STATUS_TAGS: Record<TicketRepositoryStatus, string> = {
  pending: '<text_tag color=\'neutral\'>待处理</text_tag>',
  ready: '<text_tag color=\'blue\'>待合入</text_tag>',
  merged: '<text_tag color=\'green\'>已合入</text_tag>',
  closed: '<text_tag color=\'neutral\'>已关闭</text_tag>',
  rejected: '<text_tag color=\'orange\'>已打回</text_tag>',
}

function buildFeishuStatColumn(content: string): Record<string, unknown> {
  return {
    tag: 'column',
    width: 'weighted',
    weight: 1,
    elements: [
      {
        tag: 'markdown',
        content,
      },
    ],
  }
}

function formatCompactMetricColumn(metric: DeliveryMetric): Record<string, unknown> {
  const lines = [`<font color="grey">${normalizeInline(metric.label)}</font>`]
  const valuePart = metric.before
    ? `${normalizeInline(metric.before)} → **${normalizeInline(metric.value)}**`
    : `**${normalizeInline(metric.value)}**`
  lines.push(valuePart)
  if (metric.delta) {
    const color = metric.tone === 'good' ? 'green' : metric.tone === 'warn' ? 'orange' : 'neutral'
    lines.push(`<text_tag color='${color}'>${normalizeInline(metric.delta)}</text_tag>`)
  }
  return buildFeishuStatColumn(lines.join('\n'))
}

function buildDynamicStatColumns(
  pkg: DeliveryPackage | null,
  repositories: readonly ChatResultCardRepo[],
): Record<string, unknown>[] {
  const columns: Record<string, unknown>[] = []
  const metrics = pkg?.metrics ?? []
  for (const metric of metrics.slice(0, 2))
    columns.push(formatCompactMetricColumn(metric))

  const verifications = pkg?.changeOverview?.verifications ?? []
  if (columns.length < 3 && verifications.length > 0) {
    const passed = verifications.filter(item => item.status === 'passed').length
    const failed = verifications.filter(item => item.status === 'failed').length
    const valueLine = failed > 0
      ? '<font color="red">**有失败项**</font>'
      : `<font color="green">**${passed}/${verifications.length} 通过**</font>`
    columns.push(buildFeishuStatColumn(`<font color="grey">验证</font>\n${valueLine}`))
  }

  const dimensions = pkg?.changeOverview?.dimensions ?? []
  if (columns.length < 3 && dimensions.length > 0) {
    const fw = dimensions.find(dim => dim.key === 'framework')
    const deps = dimensions.find(dim => dim.key === 'dependencies')
    const risk = dimensions.find(dim => dim.status === 'risk')
    const changed = dimensions.filter(dim => dim.status === 'changed')
    if (fw?.status === 'unchanged' && deps?.status === 'unchanged') {
      columns.push(buildFeishuStatColumn('<font color="grey">框架与依赖</font>\n**均未变更**'))
    }
    else if (risk) {
      columns.push(buildFeishuStatColumn(`<font color="grey">风险提示</font>\n<font color="orange">**${normalizeInline(risk.label)}**</font>`))
    }
    else if (changed.length > 0) {
      const label = normalizeInline(changed.map(dim => dim.label).join(' / '))
      columns.push(buildFeishuStatColumn(`<font color="grey">主要变更</font>\n**${label}**`))
    }
  }

  if (columns.length < 3 && repositories.length > 0) {
    const prRepo = repositories.find(repo => repo.prUrl)
    if (prRepo?.prUrl) {
      const match = /\/(?:pull|pulls|merge_requests)\/(\d+)/i.exec(prRepo.prUrl)
      const label = match ? `PR #${match[1]}` : '待合入'
      columns.push(buildFeishuStatColumn(`<font color="grey">变更请求</font>\n**${label}**`))
    }
  }

  return columns.slice(0, 3)
}

function buildCompactRadarTagStrip(dimensions: readonly ChangeRadarDimension[]): string | null {
  if (!dimensions.length)
    return null
  const ordered = [
    ...dimensions.filter(dim => dim.status === 'risk'),
    ...dimensions.filter(dim => dim.status === 'changed'),
    ...dimensions.filter(dim => dim.status === 'unchanged'),
  ].slice(0, 6)
  return ordered.map((dim) => {
    if (dim.status === 'risk')
      return `<text_tag color='orange'>! ${dim.label}</text_tag>`
    if (dim.status === 'changed')
      return `<text_tag color='blue'>● ${dim.label}</text_tag>`
    return `<text_tag color='neutral'>${dim.label}未变</text_tag>`
  }).join(' ')
}

function buildVerificationBullets(verifications: readonly VerificationBadge[]): string[] {
  return verifications.map((item) => {
    const detail = item.detail ? ` <font color="grey">· ${normalizeInline(item.detail)}</font>` : ''
    if (item.status === 'passed')
      return `<font color="green">✓</font> ${normalizeInline(item.name)}${detail}`
    if (item.status === 'failed')
      return `<font color="red">✕</font> ${normalizeInline(item.name)}${detail}`
    return `<font color="grey">○ ${normalizeInline(item.name)}${item.detail ? ` · ${normalizeInline(item.detail)}` : ''}</font>`
  })
}

function buildRenderableVisualBlocks(
  visuals: readonly DeliveryVisual[],
  imageKeys: Record<string, string>,
): Record<string, unknown>[][] {
  const blocks: Record<string, unknown>[][] = []
  for (const visual of visuals) {
    const shortTitle = normalizeInline(visual.title)
    if (visual.kind === 'image') {
      const imgKey = imageKeys[visual.fileName]
      if (!imgKey)
        continue
      blocks.push([
        { tag: 'markdown', content: `**${shortTitle}**` },
        {
          tag: 'img',
          img_key: imgKey,
          alt: { tag: 'plain_text', content: shortTitle },
          preview: true,
        },
      ])
    }
    else if (visual.kind === 'mermaid') {
      const imgKey = visual.renderedFileName ? imageKeys[visual.renderedFileName] : undefined
      if (!imgKey)
        continue
      blocks.push([
        { tag: 'markdown', content: `**${shortTitle}**` },
        {
          tag: 'img',
          img_key: imgKey,
          alt: { tag: 'plain_text', content: shortTitle },
          preview: true,
        },
      ])
    }
    else if (visual.kind === 'compare') {
      const beforeKey = imageKeys[visual.beforeFileName]
      const afterKey = imageKeys[visual.afterFileName]
      const beforeLabel = normalizeInline(visual.beforeLabel || '改动前')
      const afterLabel = normalizeInline(visual.afterLabel || '改动后')
      if (beforeKey && afterKey) {
        blocks.push([
          { tag: 'markdown', content: `**${shortTitle}**` },
          {
            tag: 'column_set',
            flex_mode: 'bisect',
            horizontal_spacing: 'small',
            columns: [
              {
                tag: 'column',
                width: 'weighted',
                weight: 1,
                elements: [
                  { tag: 'markdown', content: `<font color="grey">${beforeLabel}</font>` },
                  {
                    tag: 'img',
                    img_key: beforeKey,
                    alt: { tag: 'plain_text', content: beforeLabel },
                    preview: true,
                  },
                ],
              },
              {
                tag: 'column',
                width: 'weighted',
                weight: 1,
                elements: [
                  { tag: 'markdown', content: `<font color="grey">${afterLabel}</font>` },
                  {
                    tag: 'img',
                    img_key: afterKey,
                    alt: { tag: 'plain_text', content: afterLabel },
                    preview: true,
                  },
                ],
              },
            ],
          },
        ])
      }
      else if (afterKey || beforeKey) {
        const singleKey = afterKey ?? beforeKey!
        blocks.push([
          { tag: 'markdown', content: `**${shortTitle}**` },
          {
            tag: 'img',
            img_key: singleKey,
            alt: { tag: 'plain_text', content: shortTitle },
            preview: true,
          },
        ])
      }
    }
  }
  return blocks
}

function buildChangeOverviewDetailLines(overview: DeliveryChangeOverview | undefined): string[] {
  if (!overview)
    return []
  const sections: string[] = []

  if (overview.dimensions.length > 0) {
    const dimLines: string[] = ['**改动明细**']
    const active = overview.dimensions.filter(dim => dim.status !== 'unchanged')
    for (const dim of active) {
      const prefix = dim.status === 'risk' ? '<font color="orange">!</font> ' : '<font color="blue">●</font> '
      dimLines.push(`${prefix}**${dim.label}**：${normalizeInline(dim.detail)}`)
    }
    const unchanged = overview.dimensions.filter(dim => dim.status === 'unchanged')
    if (unchanged.length > 0)
      dimLines.push(`<font color="grey">未变更：${unchanged.map(dim => dim.label).join('、')}</font>`)
    sections.push(dimLines.join('\n'))
  }

  if (overview.modules.length > 0) {
    const modLines: string[] = ['**涉及模块**']
    for (const mod of overview.modules) {
      const actionLabel = CHANGE_MODULE_ACTION_LABELS[mod.action] ?? mod.action
      modLines.push(`• [${actionLabel}] **${normalizeInline(mod.area)}** — ${normalizeInline(mod.summary)}`)
    }
    sections.push(modLines.join('\n'))
  }

  if (overview.verifications.length > 0) {
    const verifyLines = ['**验证记录**', ...buildVerificationBullets(overview.verifications)]
    sections.push(verifyLines.join('\n'))
  }

  return sections
}

function extractHeadlineFromSummary(raw: string): string {
  const firstLine = raw
    .split(/\r?\n/)
    .map(line => line.replace(/^[#>*\-\s]+/, '').trim())
    .find(Boolean)
  const candidate = firstLine ?? raw.trim()
  if (candidate.length <= 240)
    return candidate
  const sentence = /^(.{1,240}?[。！？!?])/.exec(candidate)
  return sentence?.[1] ?? candidate
}

const VISUAL_STEP_STATUS_TAGS: Record<VisualPlanStepStatus, string> = {
  pending: '<text_tag color=\'neutral\'>待执行</text_tag>',
  active: '<text_tag color=\'blue\'>进行中</text_tag>',
  done: '<text_tag color=\'green\'>已完成</text_tag>',
  risk: '<text_tag color=\'orange\'>需关注</text_tag>',
}

function collectAvailableMergeMethods(repositories: readonly ChatResultCardRepo[]): MergeMethod[] {
  const actionable = repositories.filter(repo => repo.status === 'ready' || repo.status === 'rejected')
  const source = actionable.length > 0 ? actionable : repositories
  const found = new Set<MergeMethod>()
  for (const repo of source) {
    for (const method of repo.availableMergeMethods ?? [])
      found.add(method)
  }
  const ordered: MergeMethod[] = []
  if (found.has('pr'))
    ordered.push('pr')
  if (found.has('merge'))
    ordered.push('merge')
  if (found.has('squash'))
    ordered.push('squash')
  return ordered
}

export function buildFeishuVisualElements(
  pkg: DeliveryPackage,
  imageKeys: Record<string, string> = {},
  options?: {
    fallbackAlt?: string
    includeHeadlineAndHighlights?: boolean
    includeArtifactNote?: boolean
  },
): Record<string, unknown>[] {
  const elements: Record<string, unknown>[] = []
  const detailSections: string[] = []

  if (options?.includeHeadlineAndHighlights !== false) {
    if (pkg.headline?.trim()) {
      elements.push({
        tag: 'column_set',
        flex_mode: 'none',
        background_style: 'grey',
        columns: [
          {
            tag: 'column',
            width: 'weighted',
            weight: 1,
            elements: [
              {
                tag: 'markdown',
                content: `**${normalizeInline(pkg.headline)}**`,
              },
            ],
          },
        ],
      })
    }
    if (pkg.highlights.length > 0) {
      const topHighlights = pkg.highlights.slice(0, 3)
      elements.push({
        tag: 'markdown',
        content: topHighlights.map(item => `• ${normalizeInline(item)}`).join('\n'),
      })
      const hasOverflow = pkg.highlights.length > 3
      if (hasOverflow) {
        detailSections.push([
          '**全部核心要点**',
          ...pkg.highlights.map(item => `• ${normalizeInline(item)}`),
        ].join('\n'))
      }
    }
  }

  const statColumns = buildDynamicStatColumns(pkg, [])
  if (statColumns.length > 0) {
    elements.push({
      tag: 'column_set',
      flex_mode: statColumns.length === 3 ? 'trisect' : statColumns.length === 2 ? 'bisect' : 'none',
      background_style: 'grey',
      horizontal_spacing: 'small',
      columns: statColumns,
    })
  }
  if (pkg.metrics.length > 2) {
    detailSections.push([
      '**更多指标**',
      ...pkg.metrics.slice(2).map((m) => {
        const val = m.before ? `${m.before} → ${m.value}` : m.value
        const delta = m.delta ? ` (${m.delta})` : ''
        return `• **${m.label}**：${val}${delta}`
      }),
    ].join('\n'))
  }

  const radarStrip = buildCompactRadarTagStrip(pkg.changeOverview?.dimensions ?? [])
  if (radarStrip) {
    elements.push({
      tag: 'markdown',
      content: radarStrip,
    })
  }

  if (pkg.steps?.length) {
    const stepLines = ['**执行步骤**']
    pkg.steps.forEach((step, idx) => {
      const tag = step.status ? `${VISUAL_STEP_STATUS_TAGS[step.status]} ` : ''
      const detail = step.detail?.trim() ? ` — ${normalizeInline(step.detail)}` : ''
      stepLines.push(`${idx + 1}. ${tag}**${normalizeInline(step.title)}**${detail}`)
    })
    elements.push({
      tag: 'markdown',
      content: stepLines.join('\n'),
    })
  }

  const visualBlocks = buildRenderableVisualBlocks(pkg.visuals, imageKeys)
  if (visualBlocks.length > 0)
    elements.push(...visualBlocks[0]!)

  detailSections.push(...buildChangeOverviewDetailLines(pkg.changeOverview))
  const extraVisualBlocks = visualBlocks.slice(1)
  if (detailSections.length > 0 || extraVisualBlocks.length > 0) {
    const panelElements: Record<string, unknown>[] = []
    if (detailSections.length > 0) {
      for (const chunk of splitMarkdownChunks(detailSections.join('\n\n')))
        panelElements.push({ tag: 'markdown', content: chunk })
    }
    for (const block of extraVisualBlocks)
      panelElements.push(...block)
    elements.push({
      tag: 'collapsible_panel',
      expanded: false,
      border: { color: 'grey', corner_radius: '8px' },
      header: {
        title: {
          tag: 'plain_text',
          content: clickablePanelTitle(extraVisualBlocks.length > 0 ? '查看改动明细、验证与更多截图' : '查看改动明细与验证'),
        },
      },
      elements: panelElements,
    })
  }

  if (options?.includeArtifactNote !== false) {
    const urlArtifacts = (pkg.artifacts ?? []).filter(artifact => artifact.kind === 'url' && isAbsoluteHttpUrl(artifact.url))
    if (urlArtifacts.length > 0) {
      elements.push({
        tag: 'markdown',
        content: `**相关链接：** ${urlArtifacts.slice(0, 4).map(a => `[${a.title}](${a.url})`).join(' · ')}`,
      })
    }
  }

  return elements
}

export function buildFeishuResultCard(
  data: ChatResultCardData,
  options?: { note?: string },
): FeishuV2Card {
  const isTask = data.deliveryMode === 'task'
  const isReady = data.status === 'ready'
  const isDone = data.status === 'done'
  const isCancelled = data.status === 'cancelled'
  const isRunning = data.status === 'running'
  const hasConflictKeyword = data.conflictFiles.some(item => /conflict|冲突/i.test(item))
  const hasMergeError = data.hasConflicts || data.conflictFiles.length > 0
  const template: 'blue' | 'green' | 'grey' | 'orange' | 'red' = isDone
    ? 'green'
    : isCancelled
      ? 'grey'
      : hasMergeError
        ? (hasConflictKeyword ? 'orange' : 'red')
        : isRunning
          ? 'orange'
          : 'blue'
  const headerPrefix = isDone
    ? (isTask ? '任务已完成' : '已合入完成')
    : isCancelled
      ? '已放弃'
      : isRunning
        ? '已打回修改'
        : hasMergeError
          ? (hasConflictKeyword ? '合入遇冲突' : '合入失败')
          : (RESULT_STATUS_LABELS[data.status] || '结果待验收')
  const headerTitle = clampSingleLine(`${headerPrefix} · ${data.ticketId} ${data.title}`, 72)

  const pkg = data.deliverables ?? null
  const imageKeys = data.feishuImageKeys ?? {}
  const summaryTrimmed = (data.summary || '').trim()
  const rawHeadline = pkg?.headline?.trim() || extractHeadlineFromSummary(summaryTrimmed) || '已完成执行，请查看结果详情。'
  const headlineText = normalizeInline(rawHeadline)
  const topHeadlineContent = data.projectName
    ? `**${headlineText}**\n<font color="grey">项目：${data.projectName}</font>`
    : `**${headlineText}**`

  const elements: Record<string, unknown>[] = [
    {
      tag: 'column_set',
      flex_mode: 'none',
      background_style: 'grey',
      columns: [
        {
          tag: 'column',
          width: 'weighted',
          weight: 1,
          elements: [
            {
              tag: 'markdown',
              content: topHeadlineContent,
            },
          ],
        },
      ],
    },
  ]

  const statColumns = buildDynamicStatColumns(pkg, data.repositories)
  if (statColumns.length > 0) {
    elements.push({
      tag: 'column_set',
      flex_mode: statColumns.length === 3 ? 'trisect' : statColumns.length === 2 ? 'bisect' : 'none',
      background_style: 'grey',
      horizontal_spacing: 'small',
      columns: statColumns,
    })
  }

  const detailSections: string[] = []

  if (pkg?.highlights.length) {
    const topHighlights = pkg.highlights.slice(0, 3)
    elements.push({
      tag: 'markdown',
      content: topHighlights.map(item => `• ${normalizeInline(item)}`).join('\n'),
    })
    const hasHighlightOverflow = pkg.highlights.length > 3
    if (hasHighlightOverflow) {
      detailSections.push([
        '**全部核心要点**',
        ...pkg.highlights.map(item => `• ${normalizeInline(item)}`),
      ].join('\n'))
    }
  }

  if (pkg && pkg.metrics.length > 2) {
    detailSections.push([
      '**更多指标**',
      ...pkg.metrics.slice(2).map((m) => {
        const val = m.before ? `${m.before} → ${m.value}` : m.value
        const delta = m.delta ? ` (${m.delta})` : ''
        return `• **${m.label}**：${val}${delta}`
      }),
    ].join('\n'))
  }

  const radarStrip = buildCompactRadarTagStrip(pkg?.changeOverview?.dimensions ?? [])
  if (radarStrip) {
    elements.push({
      tag: 'markdown',
      content: radarStrip,
    })
  }

  const visualBlocks = pkg ? buildRenderableVisualBlocks(pkg.visuals, imageKeys) : []
  const inputImageElements = buildFeishuInputImageElements(data.inputImages, data.feishuInputImageKeys, '工单发起图片')
  if (visualBlocks.length > 0)
    elements.push(...visualBlocks[0]!)
  else if (inputImageElements.length > 0)
    elements.push(...inputImageElements.slice(0, 3))

  detailSections.push(...buildChangeOverviewDetailLines(pkg?.changeOverview))

  if (pkg?.steps?.length) {
    const stepLines = ['**执行步骤**']
    pkg.steps.forEach((step, idx) => {
      const detail = step.detail?.trim() ? ` — ${normalizeInline(step.detail)}` : ''
      stepLines.push(`${idx + 1}. **${normalizeInline(step.title)}**${detail}`)
    })
    detailSections.push(stepLines.join('\n'))
  }

  if (summaryTrimmed && normalizeInline(summaryTrimmed) !== headlineText)
    detailSections.push(`**完整报告**\n${summaryTrimmed}`)

  const extraVisualBlocks = visualBlocks.slice(1)
  const foldedInputImages = visualBlocks.length > 0 ? inputImageElements : inputImageElements.slice(3)
  if (detailSections.length > 0 || extraVisualBlocks.length > 0 || foldedInputImages.length > 0) {
    const panelElements: Record<string, unknown>[] = []
    if (detailSections.length > 0) {
      for (const chunk of splitMarkdownChunks(detailSections.join('\n\n')))
        panelElements.push({ tag: 'markdown', content: chunk })
    }
    for (const block of extraVisualBlocks)
      panelElements.push(...block)
    if (foldedInputImages.length > 0)
      panelElements.push(...foldedInputImages)
    const hasMoreImages = extraVisualBlocks.length > 0 || foldedInputImages.length > 0
    elements.push({
      tag: 'collapsible_panel',
      expanded: false,
      border: { color: 'grey', corner_radius: '8px' },
      header: {
        title: {
          tag: 'plain_text',
          content: clickablePanelTitle(hasMoreImages ? '查看明细、发起图片与更多截图' : '查看改动明细与验证'),
        },
      },
      elements: panelElements,
    })
  }

  const tailLines: string[] = []
  const urlArtifacts = (pkg?.artifacts ?? []).filter(artifact => artifact.kind === 'url' && isAbsoluteHttpUrl(artifact.url))
  if (urlArtifacts.length > 0) {
    tailLines.push(`**相关链接：** ${urlArtifacts.slice(0, 4).map(a => `[${a.title}](${a.url})`).join(' · ')}`)
  }

  if (!isTask && data.repositories.length > 0) {
    if (tailLines.length > 0)
      tailLines.push('')
    for (const repo of data.repositories) {
      const statusTag = RESULT_REPO_STATUS_TAGS[repo.status] ?? `<text_tag color='neutral'>${REPO_STATUS_LABELS[repo.status] ?? repo.status}</text_tag>`
      const pr = repo.prUrl ? ` · [PR](${repo.prUrl})` : ''
      const err = repo.mergeError ? `\n<font color="red">⚠ ${repo.mergeError.trim()}</font>` : ''
      tailLines.push(`• **${repo.name}** ${statusTag}${pr}${err}`)
    }
  }

  const hasHttpUrl = isAbsoluteHttpUrl(data.resultUrl)
  if (!hasHttpUrl && data.resultUrl) {
    if (tailLines.length > 0)
      tailLines.push('')
    tailLines.push(`<font color="grey">结果路径：\`${data.resultUrl}\`</font>`)
  }

  if (tailLines.length > 0) {
    elements.push({
      tag: 'markdown',
      content: tailLines.join('\n'),
    })
  }

  const actionColumns: Record<string, unknown>[] = []
  if (isReady && !isTask) {
    if (data.repositories.length === 0) {
      actionColumns.push(v2ButtonColumn({
        tag: 'button',
        text: { tag: 'plain_text', content: '确认完成' },
        type: 'primary',
        behaviors: [
          {
            type: 'callback',
            value: {
              action: 'result_merge',
              ticketId: data.ticketId,
              channelId: 'feishu',
            } satisfies FeishuCardActionValue,
          },
        ],
      }))
    }
    else {
      const methods = collectAvailableMergeMethods(data.repositories)
      if (methods.length === 0) {
        actionColumns.push(v2ButtonColumn({
          tag: 'button',
          text: { tag: 'plain_text', content: '同意合入' },
          type: 'primary',
          behaviors: [
            {
              type: 'callback',
              value: {
                action: 'result_merge',
                ticketId: data.ticketId,
                channelId: 'feishu',
              } satisfies FeishuCardActionValue,
            },
          ],
        }))
      }
      else {
        const hasPr = methods.includes('pr')
        if (hasPr) {
          actionColumns.push(v2ButtonColumn({
            tag: 'button',
            text: { tag: 'plain_text', content: '合入 PR' },
            type: 'primary',
            behaviors: [
              {
                type: 'callback',
                value: {
                  action: 'result_merge',
                  ticketId: data.ticketId,
                  mergeMethod: 'pr',
                  channelId: 'feishu',
                } satisfies FeishuCardActionValue,
              },
            ],
          }))
        }
        if (methods.includes('merge')) {
          actionColumns.push(v2ButtonColumn({
            tag: 'button',
            text: { tag: 'plain_text', content: 'Merge 合入' },
            type: hasPr ? 'default' : 'primary',
            behaviors: [
              {
                type: 'callback',
                value: {
                  action: 'result_merge',
                  ticketId: data.ticketId,
                  mergeMethod: 'merge',
                  channelId: 'feishu',
                } satisfies FeishuCardActionValue,
              },
            ],
          }))
        }
        if (methods.includes('squash')) {
          actionColumns.push(v2ButtonColumn({
            tag: 'button',
            text: { tag: 'plain_text', content: 'Squash 合入' },
            type: 'default',
            behaviors: [
              {
                type: 'callback',
                value: {
                  action: 'result_merge',
                  ticketId: data.ticketId,
                  mergeMethod: 'squash',
                  channelId: 'feishu',
                } satisfies FeishuCardActionValue,
              },
            ],
          }))
        }
      }
    }
    actionColumns.push(v2ButtonColumn({
      tag: 'button',
      text: { tag: 'plain_text', content: '放弃' },
      type: 'danger',
      behaviors: [
        {
          type: 'callback',
          value: {
            action: 'result_dismiss',
            ticketId: data.ticketId,
            channelId: 'feishu',
          } satisfies FeishuCardActionValue,
        },
      ],
    }))
  }
  if (hasHttpUrl) {
    actionColumns.push(v2ButtonColumn({
      tag: 'button',
      text: { tag: 'plain_text', content: '查看详情' },
      type: isReady ? 'default' : 'primary',
      behaviors: [{ type: 'open_url', default_url: data.resultUrl }],
    }))
  }

  if (actionColumns.length > 0) {
    elements.push(
      { tag: 'hr' },
      {
        tag: 'column_set',
        flex_mode: 'none',
        horizontal_spacing: 'small',
        columns: actionColumns,
      },
    )
  }

  if (isReady || (isTask && isDone)) {
    elements.push({
      tag: 'form',
      name: `result_reject_form_${data.ticketId.replace(/[^\w-]/g, '_')}`,
      elements: [
        {
          tag: 'input',
          name: 'reject_reason',
          placeholder: {
            tag: 'plain_text',
            content: isTask ? '如需继续处理或补充修改，请填写反馈意见…' : '如需打回修改，请填写修改原因或具体意见…',
          },
          width: 'fill',
        },
        {
          tag: 'button',
          name: 'submit_reject',
          text: { tag: 'plain_text', content: isTask ? '继续处理' : '提交打回' },
          type: isTask ? 'default' : 'danger',
          form_action_type: 'submit',
          behaviors: [
            {
              type: 'callback',
              value: {
                action: 'result_reject',
                ticketId: data.ticketId,
                channelId: 'feishu',
              } satisfies FeishuCardActionValue,
            },
          ],
        },
      ],
    })
  }

  const footerNote = options?.note?.trim()
    || (isDone
      ? `工单 ${data.ticketId} 已完成收口`
      : isCancelled
        ? `工单 ${data.ticketId} 已放弃并清理工作区`
        : isRunning
          ? `工单 ${data.ticketId} 已打回 Worker 继续修改`
          : data.hasConflicts
            ? '检测到合入冲突，请前往 Web 结果页解冲突或交回 Worker 处理'
            : '也可直接 @bot 回复「合入」/「拒绝：<原因>」/「放弃」')
  elements.push({
    tag: 'markdown',
    content: `<font color="grey">${footerNote}</font>`,
    text_size: 'notation',
  })

  return {
    schema: '2.0',
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    header: {
      title: {
        tag: 'plain_text',
        content: headerTitle,
      },
      template,
    },
    body: {
      elements,
    },
  }
}

export function buildFeishuRepoAddCard(prompt: ChatRepoAddPrompt): FeishuV2Card {
  const kindLabel = REPO_SOURCE_KIND_LABELS[prompt.payload.sourceKind]
  const lines = [
    ...formatRepoActionSummaryLines(prompt.payload).map((line) => {
      const idx = line.indexOf('：')
      return idx > 0 ? `**${line.slice(0, idx + 1)}** ${line.slice(idx + 1)}` : line
    }),
  ]
  if (prompt.question.trim())
    lines.push('', prompt.question.trim())

  return {
    schema: '2.0',
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    header: {
      title: {
        tag: 'plain_text',
        content: `仓库变更确认 · ${kindLabel}`.slice(0, 80),
      },
      template: 'orange',
    },
    body: {
      elements: [
        {
          tag: 'markdown',
          content: lines.join('\n'),
        },
        { tag: 'hr' },
        {
          tag: 'column_set',
          flex_mode: 'none',
          horizontal_spacing: 'small',
          columns: [
            v2ButtonColumn({
              tag: 'button',
              text: { tag: 'plain_text', content: '批准执行' },
              type: 'primary',
              behaviors: [
                {
                  type: 'callback',
                  value: {
                    action: 'repo_add_approve',
                    askId: prompt.askId,
                    channelId: 'feishu',
                  } satisfies FeishuCardActionValue,
                },
              ],
            }),
            v2ButtonColumn({
              tag: 'button',
              text: { tag: 'plain_text', content: '拒绝' },
              type: 'danger',
              behaviors: [
                {
                  type: 'callback',
                  value: {
                    action: 'repo_add_reject',
                    askId: prompt.askId,
                    channelId: 'feishu',
                  } satisfies FeishuCardActionValue,
                },
              ],
            }),
          ],
        },
        {
          tag: 'markdown',
          content: `<font color="grey">仅管理员可批准；也可引用回复「批准」或「拒绝」（ID: ${prompt.askId}）</font>`,
          text_size: 'notation',
        },
      ],
    },
  }
}

export function buildFeishuRepoAddDecisionCard(
  payload: RepoActionPayload,
  status: 'approved' | 'rejected' | 'failed',
  note: string,
): FeishuV2Card {
  const kindLabel = REPO_SOURCE_KIND_LABELS[payload.sourceKind]
  const titlePrefix = status === 'approved' ? '已批准仓库变更' : status === 'rejected' ? '已拒绝仓库变更' : '仓库变更执行失败'
  const template = status === 'approved' ? 'green' : status === 'rejected' ? 'grey' : 'red'
  const lines = formatRepoActionSummaryLines(payload).map((line) => {
    const idx = line.indexOf('：')
    return idx > 0 ? `**${line.slice(0, idx + 1)}** ${line.slice(idx + 1)}` : line
  })
  return {
    schema: '2.0',
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    header: {
      title: {
        tag: 'plain_text',
        content: `${titlePrefix} · ${kindLabel}`.slice(0, 80),
      },
      template,
    },
    body: {
      elements: [
        {
          tag: 'markdown',
          content: lines.join('\n'),
        },
        { tag: 'hr' },
        {
          tag: 'markdown',
          content: `<font color="grey">${note}</font>`,
          text_size: 'notation',
        },
      ],
    },
  }
}

const LONG_CARD_THRESHOLD_CHARS = 800
const COLLAPSE_DETAIL_THRESHOLD_CHARS = 1500

export function shouldUseFeishuRichCard(text: string): boolean {
  if (text.length >= LONG_CARD_THRESHOLD_CHARS)
    return true
  if (/```[\s\S]*```/.test(text) && text.length >= 300)
    return true
  if (/^\|.+\|\n\|[-:| ]+\|/m.test(text))
    return true
  return false
}

export function buildFeishuRichReplyCard(
  text: string,
  options?: {
    title?: string
    mentionUserIds?: readonly string[]
    visualPackage?: DeliveryPackage | null
    feishuImageKeys?: Record<string, string>
  },
): FeishuV2Card {
  const mentions = [...new Set((options?.mentionUserIds ?? []).map(id => id.trim()).filter(Boolean))]
  const mentionLine = mentions.length > 0 ? `${mentions.map(id => `<at id="${id}"></at>`).join(' ')}\n\n` : ''
  const elements: Record<string, unknown>[] = []

  if (text.length > COLLAPSE_DETAIL_THRESHOLD_CHARS) {
    const splitAt = text.indexOf('\n\n', 400)
    const cut = splitAt > 0 && splitAt < 900 ? splitAt : 600
    const summaryPart = `${mentionLine}${text.slice(0, cut).trim()}`
    const detailPart = text.slice(cut).trim()
    elements.push({
      tag: 'markdown',
      content: summaryPart,
    })
    if (detailPart) {
      const detailElements: Record<string, unknown>[] = splitMarkdownChunks(detailPart).map(content => ({
        tag: 'markdown',
        content,
      }))
      elements.push({
        tag: 'collapsible_panel',
        expanded: false,
        header: {
          title: {
            tag: 'plain_text',
            content: '▸ 点击展开/收起完整详情',
          },
        },
        elements: detailElements,
      })
    }
  }
  else {
    elements.push({
      tag: 'markdown',
      content: `${mentionLine}${text}`,
    })
  }

  if (options?.visualPackage) {
    elements.push(...buildFeishuVisualElements(
      options.visualPackage,
      options.feishuImageKeys ?? {},
      { fallbackAlt: options.title || options.visualPackage.headline || '附图' },
    ))
  }

  return {
    schema: '2.0',
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    ...(options?.title?.trim()
      ? {
          header: {
            title: { tag: 'plain_text', content: options.title.trim().slice(0, 80) },
            template: 'blue',
          },
        }
      : {}),
    body: {
      elements,
    },
  }
}

export function parseFeishuCardAction(event: unknown): ChatInteractionAction | null {
  if (!isRecord(event))
    return null

  const header = isRecord(event.header) ? event.header : undefined
  const body = isRecord(event.event) ? event.event : event
  const actionObj = isRecord(body.action)
    ? body.action
    : (isRecord(event.action) ? event.action : null)
  if (!actionObj)
    return null

  const value = parseValueRecord(actionObj.value)
  if (!value)
    return null

  if (typeof value.channelId === 'string' && value.channelId !== 'feishu')
    return null

  const rawAction = typeof value.action === 'string'
    ? value.action.trim().toLowerCase()
    : (typeof value.decision === 'string' ? value.decision.trim().toLowerCase() : '')

  let decision: ChatInteractionAction['decision'] | null = null
  if (rawAction === 'approve' || rawAction === 'approved')
    decision = 'approve'
  else if (rawAction === 'reject' || rawAction === 'rejected' || rawAction === 'ignore')
    decision = 'reject'
  else if (rawAction === 'answer' || rawAction === 'select')
    decision = 'answer'
  else if (rawAction === 'ask_dismiss')
    decision = 'ask_dismiss'
  else if (rawAction === 'result_merge')
    decision = 'result_merge'
  else if (rawAction === 'result_dismiss')
    decision = 'result_dismiss'
  else if (rawAction === 'result_reject')
    decision = 'result_reject'
  else if (rawAction === 'repo_add_approve')
    decision = 'repo_add_approve'
  else if (rawAction === 'repo_add_reject')
    decision = 'repo_add_reject'

  if (!decision)
    return null

  const isResultAction = decision === 'result_merge' || decision === 'result_dismiss' || decision === 'result_reject'
  const ticketId = typeof value.ticketId === 'string' ? value.ticketId.trim() : ''
  const askId = isResultAction
    ? ticketId
    : (typeof value.askId === 'string' ? value.askId.trim() : '')
  if (!askId)
    return null

  let mergeMethod: MergeMethod | undefined
  if (decision === 'result_merge') {
    const rawMethod = typeof value.mergeMethod === 'string' ? value.mergeMethod.trim().toLowerCase() : ''
    if (rawMethod === 'pr' || rawMethod === 'merge' || rawMethod === 'squash')
      mergeMethod = rawMethod
  }

  const formValue = isRecord(actionObj.form_value) ? actionObj.form_value : undefined
  let answerText: string | undefined
  if (decision === 'answer') {
    answerText = typeof value.optionText === 'string' ? value.optionText.trim() : undefined
    if (!answerText)
      return null
  }
  else if (decision === 'result_reject') {
    const rawReason = (typeof formValue?.reject_reason === 'string' && formValue.reject_reason.trim())
      || (typeof value.reject_reason === 'string' && value.reject_reason.trim())
      || (typeof value.reason === 'string' && value.reason.trim())
      || ''
    answerText = rawReason
  }

  const operator = isRecord(body.operator)
    ? body.operator
    : (isRecord(event.operator) ? event.operator : undefined)

  const senderId = (typeof operator?.open_id === 'string' && operator.open_id.trim())
    || (typeof operator?.user_id === 'string' && operator.user_id.trim())
    || (typeof operator?.union_id === 'string' && operator.union_id.trim())
    || (typeof body.open_id === 'string' && body.open_id.trim())
    || (typeof body.user_id === 'string' && body.user_id.trim())
    || ''

  if (!senderId)
    return null

  const senderName = typeof operator?.name === 'string' && operator.name.trim()
    ? operator.name.trim()
    : undefined

  const context = isRecord(body.context)
    ? body.context
    : (isRecord(event.context) ? event.context : undefined)

  const messageId = (typeof context?.open_message_id === 'string' && context.open_message_id.trim())
    || (typeof body.open_message_id === 'string' && body.open_message_id.trim())
    || (typeof event.open_message_id === 'string' && event.open_message_id.trim())
    || undefined

  const chatId = (typeof context?.open_chat_id === 'string' && context.open_chat_id.trim())
    || (typeof body.open_chat_id === 'string' && body.open_chat_id.trim())
    || (typeof event.open_chat_id === 'string' && event.open_chat_id.trim())
    || undefined

  const actionId = (typeof header?.event_id === 'string' && header.event_id.trim())
    || (typeof event.event_id === 'string' && event.event_id.trim())
    || (typeof body.token === 'string' && body.token.trim())
    || (typeof event.token === 'string' && event.token.trim())
    || undefined

  const triggerId = typeof value.triggerId === 'string' && value.triggerId.trim() ? value.triggerId.trim() : undefined
  const threadId = typeof value.threadId === 'string' && value.threadId.trim() ? value.threadId.trim() : undefined

  return {
    ...(actionId ? { actionId } : {}),
    askId,
    ...(ticketId ? { ticketId } : {}),
    decision,
    ...(mergeMethod ? { mergeMethod } : {}),
    ...(answerText ? { answerText } : {}),
    senderId,
    ...(senderName ? { senderName } : {}),
    ...(chatId ? { chatId } : {}),
    ...(messageId ? { messageId } : {}),
    ...(triggerId ? { triggerId } : {}),
    ...(threadId ? { threadId } : {}),
  }
}
