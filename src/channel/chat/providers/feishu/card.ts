import type { ChatInteractionAction, ChatRepoAddPrompt, ChatResultCardData } from '@/channel/chat/types'
import type { RepoActionPayload } from '@/service/repository.types'
import type { ChatApprovalSummary } from '@/types/chat'
import { CHAT_SCENARIO_PRESET_LABELS } from '@/channel/chat/config'
import {
  formatRepoActionSummaryLines,
  isAbsoluteHttpUrl,
  REPO_SOURCE_KIND_LABELS,
  REPO_STATUS_LABELS,
  RESULT_STATUS_LABELS,
} from '@/channel/chat/result-card'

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
    action: 'result_merge' | 'result_dismiss'
    ticketId: string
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

export function buildFeishuApprovalCard(
  approval: ChatApprovalSummary,
  question?: string,
): FeishuV1Card {
  const isPreset = approval.kind === 'group_preset'
  const presetLabel = approval.targetPreset ? CHAT_SCENARIO_PRESET_LABELS[approval.targetPreset] : '自定义'
  const headerTitle = isPreset
    ? `群聊预设切换确认 · ${presetLabel}`
    : (approval.title?.trim() ? `建单确认 · ${approval.title.trim()}` : '建单确认')
  const markdown = buildApprovalBodyMarkdown(approval, question)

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

/**
 * 从 ask_user 提问正文中提取 2–4 个结构化选项（兼容编号 1./2.、字母 A./B. 与推荐标记），
 * 用于在飞书直接渲染可点击选项按钮卡片。
 */
export function parseFeishuAskOptions(question: string): { prompt: string, options: FeishuParsedOption[] } {
  const lines = question.split(/\r?\n/)
  const options: FeishuParsedOption[] = []
  const promptLines: string[] = []
  for (const rawLine of lines) {
    const match = OPTION_LINE_RE.exec(rawLine)
    if (match && options.length < 4) {
      const text = match[1]!.trim()
      const recommended = RECOMMENDED_MARKER_RE.test(text)
      const cleaned = text.replace(RECOMMENDED_MARKER_RE, '').replace(/\s+/g, ' ').trim()
      const labelSource = cleaned || text
      const shortLabel = labelSource.length > 24 ? `${labelSource.slice(0, 23)}…` : labelSource
      options.push({
        label: recommended ? `${shortLabel} (推荐)` : shortLabel,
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
): FeishuV1Card | null {
  const parsed = explicitOptions?.length
    ? { prompt: question.trim(), options: [...explicitOptions] }
    : parseFeishuAskOptions(question)
  if (parsed.options.length < 2)
    return null

  const actions: FeishuCardButton[] = parsed.options.slice(0, 4).map(opt => ({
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

  return {
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    header: {
      title: {
        tag: 'plain_text',
        content: '需要你确认选择',
      },
      template: 'blue',
    },
    elements: [
      {
        tag: 'markdown',
        content: question.trim(),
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
            content: `点击上方按钮快速作答，也可引用本卡片自由补充（ID: ${askId}）`,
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
): FeishuV1Card {
  const noteParts = [`已选择：${selectedText}`]
  if (actor?.trim())
    noteParts.push(`操作人：${actor.trim()}`)
  return {
    config: {
      wide_screen_mode: true,
      update_multi: true,
    },
    header: {
      title: {
        tag: 'plain_text',
        content: '已确认选择',
      },
      template: 'green',
    },
    elements: [
      {
        tag: 'markdown',
        content: question.trim() || `已确认：${selectedText}`,
      },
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

function v2ButtonColumn(button: Record<string, unknown>): Record<string, unknown> {
  return {
    tag: 'column',
    width: 'auto',
    elements: [button],
  }
}

export function buildFeishuResultCard(
  data: ChatResultCardData,
  options?: { note?: string },
): FeishuV2Card {
  const isReady = data.status === 'ready'
  const isDone = data.status === 'done'
  const isCancelled = data.status === 'cancelled'
  const isRunning = data.status === 'running'
  const template: 'blue' | 'green' | 'grey' | 'orange' | 'red' = isDone
    ? 'green'
    : isCancelled
      ? 'grey'
      : data.hasConflicts || isRunning
        ? 'orange'
        : 'blue'
  const headerPrefix = isDone
    ? '已合入完成'
    : isCancelled
      ? '已放弃'
      : isRunning
        ? '已打回修改'
        : data.hasConflicts
          ? '合入遇冲突'
          : (RESULT_STATUS_LABELS[data.status] || '结果待验收')
  const headerTitle = `${headerPrefix} · ${data.ticketId} ${data.title}`.slice(0, 80)

  const lines: string[] = []
  if (data.projectName)
    lines.push(`**所属项目：** ${data.projectName}`)
  if (data.summary)
    lines.push('', data.summary.slice(0, 1200))
  else
    lines.push('', '已完成执行，请查看结果详情。')

  if (data.repositories.length > 0) {
    lines.push('', '**仓库改动：**')
    for (const repo of data.repositories) {
      const ref = repo.branch ? ` (\`${repo.branch}\`)` : ''
      const stat = `+${repo.additions}/-${repo.deletions} · ${repo.filesChanged} 个文件`
      const status = REPO_STATUS_LABELS[repo.status] ?? repo.status
      const pr = repo.prUrl ? ` · [查看 PR](${repo.prUrl})` : ''
      const err = repo.mergeError ? ` · **冲突/错误：** ${repo.mergeError}` : ''
      lines.push(`- **${repo.name}**${ref}：${stat} · ${status}${pr}${err}`)
    }
  }

  const hasHttpUrl = isAbsoluteHttpUrl(data.resultUrl)
  if (!hasHttpUrl && data.resultUrl)
    lines.push('', `**结果页路径：** \`${data.resultUrl}\``)

  const elements: Record<string, unknown>[] = [
    {
      tag: 'markdown',
      content: lines.join('\n'),
    },
  ]

  const actionColumns: Record<string, unknown>[] = []
  if (hasHttpUrl) {
    actionColumns.push(v2ButtonColumn({
      tag: 'button',
      text: { tag: 'plain_text', content: '查看结果' },
      type: isReady ? 'default' : 'primary',
      behaviors: [{ type: 'open_url', default_url: data.resultUrl }],
    }))
  }
  if (isReady) {
    actionColumns.push(v2ButtonColumn({
      tag: 'button',
      text: { tag: 'plain_text', content: data.repositories.length > 0 ? '一键合入' : '确认完成' },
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

  const footerNote = options?.note?.trim()
    || (isDone
      ? `工单 ${data.ticketId} 已完成收口`
      : isCancelled
        ? `工单 ${data.ticketId} 已放弃并清理工作区`
        : isRunning
          ? `工单 ${data.ticketId} 已打回 Worker 继续修改`
          : data.hasConflicts
            ? '检测到合入冲突，请前往 Web 结果页解冲突或交回 Worker 处理'
            : '也可引用回复「修改：<意见>」打回继续修改')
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
  options?: { title?: string, mentionUserIds?: readonly string[] },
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
      elements.push({
        tag: 'collapsible_panel',
        expanded: false,
        header: {
          title: {
            tag: 'plain_text',
            content: '展开完整详情',
          },
        },
        elements: [
          {
            tag: 'markdown',
            content: detailPart.slice(0, 12_000),
          },
        ],
      })
    }
  }
  else {
    elements.push({
      tag: 'markdown',
      content: `${mentionLine}${text}`,
    })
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
  else if (rawAction === 'result_merge')
    decision = 'result_merge'
  else if (rawAction === 'result_dismiss')
    decision = 'result_dismiss'
  else if (rawAction === 'repo_add_approve')
    decision = 'repo_add_approve'
  else if (rawAction === 'repo_add_reject')
    decision = 'repo_add_reject'

  if (!decision)
    return null

  const isResultAction = decision === 'result_merge' || decision === 'result_dismiss'
  const ticketId = typeof value.ticketId === 'string' ? value.ticketId.trim() : ''
  const askId = isResultAction
    ? ticketId
    : (typeof value.askId === 'string' ? value.askId.trim() : '')
  if (!askId)
    return null

  const answerText = decision === 'answer' && typeof value.optionText === 'string' ? value.optionText.trim() : undefined
  if (decision === 'answer' && !answerText)
    return null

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
    ...(answerText ? { answerText } : {}),
    senderId,
    ...(senderName ? { senderName } : {}),
    ...(chatId ? { chatId } : {}),
    ...(messageId ? { messageId } : {}),
    ...(triggerId ? { triggerId } : {}),
    ...(threadId ? { threadId } : {}),
  }
}
