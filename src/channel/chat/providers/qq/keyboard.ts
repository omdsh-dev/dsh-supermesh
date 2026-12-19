import type { InlineKeyboard, InteractionEvent } from '@tencent-connect/qqbot-nodejs'
import type { ChatInteractionAction, ChatRepoAddPrompt, ChatResultCardData } from '@/channel/chat/types'
import type { ChatApprovalSummary } from '@/types/chat'
import {
  formatPlainRepoAddPrompt,
  formatPlainResultCard,
  formatRepoActionSummaryLines,
  isAbsoluteHttpUrl,
  REPO_SOURCE_KIND_LABELS,
  REPO_STATUS_LABELS,
  RESULT_STATUS_LABELS,
} from '@/channel/chat/result-card'

export type QqButtonPayload
  = | {
    t: 'approval'
    a: 'approve' | 'reject'
    id: string
  }
  | {
    t: 'result'
    a: 'merge' | 'dismiss'
    id: string
  }
  | {
    t: 'repo_add'
    a: 'approve' | 'reject'
    id: string
  }

export interface QqApprovalButtonPayload {
  t: 'approval'
  a: 'approve' | 'reject'
  id: string
}

export type QqInteractionEventLike = Pick<InteractionEvent, 'id'> & Partial<Omit<InteractionEvent, 'id' | 'data'>> & {
  data?: {
    type?: number
    resolved?: {
      button_data?: string
      button_id?: string
      user_id?: string
      message_id?: string
      [key: string]: unknown
    }
    [key: string]: unknown
  }
}

function nonEmpty(value: unknown): string | undefined {
  if (typeof value !== 'string')
    return undefined
  const trimmed = value.trim()
  return trimmed || undefined
}

export function buildQqApprovalKeyboard(approval: ChatApprovalSummary): InlineKeyboard {
  const approvePayload: QqApprovalButtonPayload = {
    t: 'approval',
    a: 'approve',
    id: approval.askId,
  }
  const rejectPayload: QqApprovalButtonPayload = {
    t: 'approval',
    a: 'reject',
    id: approval.askId,
  }

  return {
    content: {
      rows: [
        {
          buttons: [
            {
              id: 'approval-approve',
              render_data: {
                label: '允许建单',
                visited_label: '已允许',
                style: 1,
              },
              action: {
                type: 1,
                permission: { type: 2 },
                click_limit: 1,
                data: JSON.stringify(approvePayload),
              },
              group_id: 'approval',
            },
            {
              id: 'approval-reject',
              render_data: {
                label: '忽略',
                visited_label: '已忽略',
                style: 0,
              },
              action: {
                type: 1,
                permission: { type: 2 },
                click_limit: 1,
                data: JSON.stringify(rejectPayload),
              },
              group_id: 'approval',
            },
          ],
        },
      ],
    },
  }
}

export function formatQqApprovalMarkdown(approval: ChatApprovalSummary, question: string): string {
  const lines: string[] = [
    approval.title ? `**【建单确认】${approval.title}**` : '**【建单确认】检测到可跟进事项**',
  ]
  if (approval.requesterName?.trim())
    lines.push(`发起人：${approval.requesterName.trim()}${approval.scope === 'direct' ? '（私聊）' : ''}`)
  if (approval.projectId)
    lines.push(`项目：\`${approval.projectId}\``)
  const detail = nonEmpty(approval.summary) ?? nonEmpty(question)
  if (detail) {
    lines.push('')
    lines.push(detail)
  }
  lines.push('')
  lines.push('> 请点击下方按钮，或引用本消息回复「允许」或「忽略」。')
  return lines.join('\n')
}

export function formatQqApprovalFallbackText(approval: ChatApprovalSummary, question: string): string {
  const lines: string[] = [
    approval.title ? `【建单确认】${approval.title}` : '【建单确认】检测到可跟进事项',
  ]
  if (approval.requesterName?.trim())
    lines.push(`发起人：${approval.requesterName.trim()}${approval.scope === 'direct' ? '（私聊）' : ''}`)
  if (approval.projectId)
    lines.push(`项目：${approval.projectId}`)
  const detail = nonEmpty(approval.summary) ?? nonEmpty(question)
  if (detail)
    lines.push(detail)
  lines.push('')
  lines.push('请引用本消息回复「允许」确认建单，或回复「忽略」取消。')
  return lines.join('\n')
}

export function buildQqResultKeyboard(data: ChatResultCardData): InlineKeyboard {
  const buttons: NonNullable<InlineKeyboard['content']['rows'][number]['buttons']> = []
  if (data.status === 'ready') {
    const mergePayload: QqButtonPayload = { t: 'result', a: 'merge', id: data.ticketId }
    const dismissPayload: QqButtonPayload = { t: 'result', a: 'dismiss', id: data.ticketId }
    buttons.push(
      {
        id: 'result-merge',
        render_data: {
          label: data.repositories.length > 0 ? '一键合入' : '确认完成',
          visited_label: '已处理',
          style: 1,
        },
        action: {
          type: 1,
          permission: { type: 2 },
          click_limit: 1,
          data: JSON.stringify(mergePayload),
        },
        group_id: 'result',
      },
      {
        id: 'result-dismiss',
        render_data: {
          label: '放弃',
          visited_label: '已放弃',
          style: 0,
        },
        action: {
          type: 1,
          permission: { type: 2 },
          click_limit: 1,
          data: JSON.stringify(dismissPayload),
        },
        group_id: 'result',
      },
    )
  }
  if (isAbsoluteHttpUrl(data.resultUrl)) {
    buttons.push({
      id: 'result-view',
      render_data: {
        label: '查看结果',
        visited_label: '查看结果',
        style: 0,
      },
      action: {
        type: 0,
        permission: { type: 2 },
        data: data.resultUrl,
      },
      group_id: 'result',
    })
  }
  return {
    content: {
      rows: buttons.length ? [{ buttons }] : [],
    },
  }
}

export function formatQqResultMarkdown(data: ChatResultCardData): string {
  const badge = data.status === 'ready' ? '结果待验收' : (RESULT_STATUS_LABELS[data.status] ?? data.status)
  const lines: string[] = [`**【${badge}】${data.ticketId} · ${data.title}**`]
  if (data.projectName)
    lines.push(`项目：${data.projectName}`)
  if (data.summary)
    lines.push('', data.summary.slice(0, 600))
  if (data.repositories.length > 0) {
    lines.push('')
    for (const repo of data.repositories) {
      const ref = repo.branch ? ` (\`${repo.branch}\`)` : ''
      const stat = `+${repo.additions}/-${repo.deletions} · ${repo.filesChanged} 文件`
      const status = REPO_STATUS_LABELS[repo.status] ?? repo.status
      const pr = repo.prUrl ? ` · [PR](${repo.prUrl})` : ''
      lines.push(`- **${repo.name}**${ref}：${stat} · ${status}${pr}`)
    }
  }
  lines.push('')
  lines.push(isAbsoluteHttpUrl(data.resultUrl) ? `[查看完整结果](${data.resultUrl})` : `结果页：\`${data.resultUrl}\``)
  if (data.status === 'ready')
    lines.push('> 可点击下方按钮操作，或回复「合入」「放弃」「修改：<意见>」。')
  return lines.join('\n')
}

export function formatQqResultFallbackText(data: ChatResultCardData): string {
  return formatPlainResultCard(data, { channelPlatform: 'qq' })
}

export function buildQqRepoAddKeyboard(prompt: ChatRepoAddPrompt): InlineKeyboard {
  const approvePayload: QqButtonPayload = { t: 'repo_add', a: 'approve', id: prompt.askId }
  const rejectPayload: QqButtonPayload = { t: 'repo_add', a: 'reject', id: prompt.askId }
  return {
    content: {
      rows: [
        {
          buttons: [
            {
              id: 'repo-add-approve',
              render_data: {
                label: '批准执行',
                visited_label: '已批准',
                style: 1,
              },
              action: {
                type: 1,
                permission: { type: 2 },
                click_limit: 1,
                data: JSON.stringify(approvePayload),
              },
              group_id: 'repo_add',
            },
            {
              id: 'repo-add-reject',
              render_data: {
                label: '拒绝',
                visited_label: '已拒绝',
                style: 0,
              },
              action: {
                type: 1,
                permission: { type: 2 },
                click_limit: 1,
                data: JSON.stringify(rejectPayload),
              },
              group_id: 'repo_add',
            },
          ],
        },
      ],
    },
  }
}

export function formatQqRepoAddMarkdown(prompt: ChatRepoAddPrompt): string {
  const lines: string[] = [
    `**【仓库变更确认】${REPO_SOURCE_KIND_LABELS[prompt.payload.sourceKind]}**`,
    ...formatRepoActionSummaryLines(prompt.payload),
  ]
  if (prompt.question.trim())
    lines.push('', prompt.question.trim())
  lines.push('', '> 仅管理员可操作，请点击下方按钮或引用回复「批准」/「拒绝」。')
  return lines.join('\n')
}

export function formatQqRepoAddFallbackText(prompt: ChatRepoAddPrompt): string {
  return formatPlainRepoAddPrompt(prompt, '请引用本消息')
}

export function parseQqInteractionAction(event: QqInteractionEventLike): ChatInteractionAction | null {
  const rawData = nonEmpty(event?.data?.resolved?.button_data)
  if (!rawData)
    return null

  let parsed: unknown
  try {
    parsed = JSON.parse(rawData)
  }
  catch {
    return null
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    return null

  const record = parsed as Record<string, unknown>
  let decision: ChatInteractionAction['decision'] | null = null
  let ticketId: string | undefined
  if (record.t === 'approval' && (record.a === 'approve' || record.a === 'reject')) {
    decision = record.a
  }
  else if (record.t === 'result' && (record.a === 'merge' || record.a === 'dismiss')) {
    decision = record.a === 'merge' ? 'result_merge' : 'result_dismiss'
    ticketId = nonEmpty(record.id)
  }
  else if (record.t === 'repo_add' && (record.a === 'approve' || record.a === 'reject')) {
    decision = record.a === 'approve' ? 'repo_add_approve' : 'repo_add_reject'
  }
  if (!decision)
    return null
  const askId = nonEmpty(record.id)
  if (!askId)
    return null

  const senderId = nonEmpty(event.group_member_openid)
    ?? nonEmpty(event.user_openid)
    ?? nonEmpty(event.data?.resolved?.user_id)
  if (!senderId)
    return null

  const chatId = nonEmpty(event.group_openid)
    ?? nonEmpty(event.channel_id)
    ?? nonEmpty(event.user_openid)
    ?? senderId
  const actionId = nonEmpty(event.id)
  const messageId = nonEmpty(event.data?.resolved?.message_id)
  const createdAt = nonEmpty(event.timestamp)

  return {
    ...(actionId ? { actionId } : {}),
    askId,
    ...(ticketId ? { ticketId } : {}),
    decision,
    senderId,
    ...(chatId ? { chatId } : {}),
    ...(messageId ? { messageId } : {}),
    ...(createdAt ? { createdAt } : {}),
  }
}
