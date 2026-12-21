import type { InlineKeyboard, InteractionEvent } from '@tencent-connect/qqbot-nodejs'
import type { ChatInteractionAction, ChatRepoAddPrompt, ChatResultCardData, ChatResultCardRepo } from '@/channel/chat/types'
import type { DeliveryPackage } from '@/service/deliverable.types'
import type { MergeMethod } from '@/service/result.types'
import type { ChatApprovalSummary } from '@/types/chat'
import {
  formatChangeOverviewLines,
  formatDeliveryMetricLine,
  formatVisualPackageSummaryLines,
  formatVisualPlanStepLines,
  summarizeDeliverableAttachments,
} from '@/channel/chat/deliverable-media'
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
    m?: MergeMethod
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

export function formatQqApprovalMarkdown(
  approval: ChatApprovalSummary,
  question: string,
  visualPackage?: DeliveryPackage | null,
): string {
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
  if (visualPackage) {
    const visualLines = formatVisualPackageSummaryLines(visualPackage, {
      omitHeadline: Boolean(detail && visualPackage.headline?.trim() && detail.includes(visualPackage.headline.trim())),
    })
    if (visualLines.length > 0)
      lines.push('', ...visualLines)
  }
  lines.push('')
  lines.push('> 请点击下方按钮，或引用本消息回复「允许」或「忽略」。')
  return lines.join('\n')
}

export function formatQqApprovalFallbackText(
  approval: ChatApprovalSummary,
  question: string,
  visualPackage?: DeliveryPackage | null,
): string {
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
  if (visualPackage) {
    const visualLines = formatVisualPackageSummaryLines(visualPackage, {
      omitHeadline: Boolean(detail && visualPackage.headline?.trim() && detail.includes(visualPackage.headline.trim())),
    })
    if (visualLines.length > 0)
      lines.push('', ...visualLines)
  }
  lines.push('')
  lines.push('请引用本消息回复「允许」确认建单，或回复「忽略」取消。')
  return lines.join('\n')
}

export function formatQqVisualMarkdown(text: string, pkg: DeliveryPackage): string {
  const lines: string[] = []
  const trimmed = text.trim()
  if (trimmed)
    lines.push(trimmed)
  const visualLines = formatVisualPackageSummaryLines(pkg, {
    omitHeadline: Boolean(trimmed && pkg.headline?.trim() && trimmed.includes(pkg.headline.trim())),
  })
  if (visualLines.length > 0) {
    if (lines.length > 0)
      lines.push('')
    lines.push(...visualLines)
  }
  const urlArtifacts = (pkg.artifacts ?? []).filter(artifact => artifact.kind === 'url' && isAbsoluteHttpUrl(artifact.url))
  if (urlArtifacts.length > 0) {
    lines.push('', urlArtifacts.slice(0, 3).map(artifact => `[${artifact.title}](${artifact.url})`).join(' · '))
  }
  return lines.join('\n')
}

export function formatQqVisualFallbackText(text: string, pkg: DeliveryPackage): string {
  const lines: string[] = []
  const trimmed = text.trim()
  if (trimmed)
    lines.push(trimmed)
  const visualLines = formatVisualPackageSummaryLines(pkg, {
    omitHeadline: Boolean(trimmed && pkg.headline?.trim() && trimmed.includes(pkg.headline.trim())),
  })
  if (visualLines.length > 0) {
    if (lines.length > 0)
      lines.push('')
    lines.push(...visualLines)
  }
  return lines.join('\n')
}

function collectQqAvailableMergeMethods(repositories: readonly ChatResultCardRepo[]): MergeMethod[] {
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

export function buildQqResultKeyboard(data: ChatResultCardData): InlineKeyboard {
  type QqButton = NonNullable<InlineKeyboard['content']['rows'][number]['buttons']>[number]
  const mergeButtons: QqButton[] = []
  const secondaryButtons: QqButton[] = []

  if (data.status === 'ready' && data.deliveryMode !== 'task') {
    if (data.repositories.length === 0) {
      const mergePayload: QqButtonPayload = { t: 'result', a: 'merge', id: data.ticketId }
      mergeButtons.push({
        id: 'result-merge',
        render_data: {
          label: '确认完成',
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
      })
    }
    else {
      const methods = collectQqAvailableMergeMethods(data.repositories)
      if (methods.length === 0) {
        const mergePayload: QqButtonPayload = { t: 'result', a: 'merge', id: data.ticketId }
        mergeButtons.push({
          id: 'result-merge',
          render_data: {
            label: '一键合入',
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
        })
      }
      else {
        const hasPr = methods.includes('pr')
        if (hasPr) {
          const payload: QqButtonPayload = { t: 'result', a: 'merge', id: data.ticketId, m: 'pr' }
          mergeButtons.push({
            id: 'result-merge-pr',
            render_data: {
              label: '合入 PR',
              visited_label: '已处理',
              style: 1,
            },
            action: {
              type: 1,
              permission: { type: 2 },
              click_limit: 1,
              data: JSON.stringify(payload),
            },
            group_id: 'result',
          })
        }
        if (methods.includes('merge')) {
          const payload: QqButtonPayload = { t: 'result', a: 'merge', id: data.ticketId, m: 'merge' }
          mergeButtons.push({
            id: 'result-merge',
            render_data: {
              label: 'Merge 合入',
              visited_label: '已处理',
              style: hasPr ? 0 : 1,
            },
            action: {
              type: 1,
              permission: { type: 2 },
              click_limit: 1,
              data: JSON.stringify(payload),
            },
            group_id: 'result',
          })
        }
        if (methods.includes('squash')) {
          const payload: QqButtonPayload = { t: 'result', a: 'merge', id: data.ticketId, m: 'squash' }
          mergeButtons.push({
            id: 'result-merge-squash',
            render_data: {
              label: 'Squash 合入',
              visited_label: '已处理',
              style: 0,
            },
            action: {
              type: 1,
              permission: { type: 2 },
              click_limit: 1,
              data: JSON.stringify(payload),
            },
            group_id: 'result',
          })
        }
      }
    }

    const dismissPayload: QqButtonPayload = { t: 'result', a: 'dismiss', id: data.ticketId }
    secondaryButtons.push({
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
    })
  }
  if (isAbsoluteHttpUrl(data.resultUrl)) {
    secondaryButtons.push({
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
  const combined = [...mergeButtons, ...secondaryButtons]
  const rows: InlineKeyboard['content']['rows'] = combined.length === 0
    ? []
    : combined.length <= 4
      ? [{ buttons: combined }]
      : [
          ...(mergeButtons.length ? [{ buttons: mergeButtons }] : []),
          ...(secondaryButtons.length ? [{ buttons: secondaryButtons }] : []),
        ]
  return {
    content: { rows },
  }
}

export function formatQqResultMarkdown(data: ChatResultCardData): string {
  const isTask = data.deliveryMode === 'task'
  const badge = data.status === 'ready'
    ? '结果待验收'
    : (data.status === 'done' && isTask ? '任务已完成' : (RESULT_STATUS_LABELS[data.status] ?? data.status))
  const lines: string[] = [`**【${badge}】${data.ticketId} · ${data.title}**`]
  if (data.projectName)
    lines.push(`项目：${data.projectName}`)

  const pkg = data.deliverables ?? null
  const headline = pkg?.headline?.trim() || data.summary.trim().slice(0, 600)
  if (headline)
    lines.push('', headline)

  if (pkg?.highlights.length) {
    lines.push('')
    for (const item of pkg.highlights.slice(0, 4))
      lines.push(`- ${item}`)
  }

  const overviewLines = formatChangeOverviewLines(pkg?.changeOverview)
  if (overviewLines.length)
    lines.push('', ...overviewLines)

  const stepLines = formatVisualPlanStepLines(pkg?.steps)
  if (stepLines.length)
    lines.push('', '**执行步骤**', ...stepLines)

  if (pkg?.metrics.length) {
    lines.push('')
    for (const metric of pkg.metrics)
      lines.push(`- ${formatDeliveryMetricLine(metric)}`)
  }

  const attachmentSummary = summarizeDeliverableAttachments(pkg)
  const urlArtifacts = (pkg?.artifacts ?? []).filter(artifact => artifact.kind === 'url' && isAbsoluteHttpUrl(artifact.url))
  if (attachmentSummary || urlArtifacts.length > 0) {
    const parts: string[] = []
    if (attachmentSummary)
      parts.push(attachmentSummary)
    for (const artifact of urlArtifacts.slice(0, 3))
      parts.push(`[${artifact.title}](${artifact.url})`)
    lines.push('', parts.join(' · '))
  }

  if (!isTask && data.repositories.length > 0) {
    lines.push('')
    for (const repo of data.repositories) {
      const status = REPO_STATUS_LABELS[repo.status] ?? repo.status
      const pr = repo.prUrl ? ` · [PR](${repo.prUrl})` : ''
      const err = repo.mergeError ? ` · 冲突/错误：${repo.mergeError}` : ''
      lines.push(`- **${repo.name}** · ${status}${pr}${err}`)
    }
  }
  lines.push('')
  lines.push(isAbsoluteHttpUrl(data.resultUrl) ? `[查看完整结果](${data.resultUrl})` : `结果页：\`${data.resultUrl}\``)
  if (data.status === 'ready' && !isTask)
    lines.push('> 可点击下方按钮操作，或回复「合入」「拒绝：<原因>」「放弃」。')
  else if (data.status === 'done' && isTask)
    lines.push('> 如需补充修改或继续处理，可回复「修改：<你的意见>」。')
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
  let mergeMethod: MergeMethod | undefined
  if (record.t === 'approval' && (record.a === 'approve' || record.a === 'reject')) {
    decision = record.a
  }
  else if (record.t === 'result' && (record.a === 'merge' || record.a === 'dismiss')) {
    decision = record.a === 'merge' ? 'result_merge' : 'result_dismiss'
    ticketId = nonEmpty(record.id)
    if (record.a === 'merge') {
      const rawMethod = nonEmpty(record.m)?.toLowerCase()
      if (rawMethod === 'pr' || rawMethod === 'merge' || rawMethod === 'squash')
        mergeMethod = rawMethod
    }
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
    ...(mergeMethod ? { mergeMethod } : {}),
    senderId,
    ...(chatId ? { chatId } : {}),
    ...(messageId ? { messageId } : {}),
    ...(createdAt ? { createdAt } : {}),
  }
}
