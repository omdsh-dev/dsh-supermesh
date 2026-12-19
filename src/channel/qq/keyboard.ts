import type { InlineKeyboard, InteractionEvent } from '@tencent-connect/qqbot-nodejs'
import type { ChatInteractionAction } from '@/channel/chat/types'
import type { ChatApprovalSummary } from '@/types/chat'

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
  if (record.t !== 'approval')
    return null
  if (record.a !== 'approve' && record.a !== 'reject')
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
    decision: record.a,
    senderId,
    ...(chatId ? { chatId } : {}),
    ...(messageId ? { messageId } : {}),
    ...(createdAt ? { createdAt } : {}),
  }
}
