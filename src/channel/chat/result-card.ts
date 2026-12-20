import type { ChatRepoAddPrompt, ChatResultCardData, ChatResultCardRepo } from '@/channel/chat/types'
import type { TicketRepositoryStatus, TicketStatus } from '@/database/types'
import type { RepoActionPayload } from '@/service/repository.types'
import type { MergeMethod } from '@/service/result.types'
import type { BotPlatformId } from '@/types/bot'
import type { ChatPlatformId } from '@/types/chat'
import { extractBotScopeAndId, isBotChannelId } from '@/channel/bot'
import { extractChatScopeAndId } from '@/channel/chat/config'
import {
  formatChangeOverviewLines,
  formatDeliveryMetricLine,
  formatVisualPlanStepLines,
  summarizeDeliverableAttachments,
} from '@/channel/chat/deliverable-media'
import { finalizeFeishuProgressCard, refreshFeishuCardKitResult } from '@/channel/chat/progress-card'
import { chatPlatformOf, isChatChannelId } from '@/channel/chat/registry'
import { db } from '@/database'
import { deliverable } from '@/service/deliverable'
import { result } from '@/service/result'

export const RESULT_STATUS_LABELS: Record<TicketStatus, string> = {
  queued: '排队中',
  running: '执行中',
  ready: '待验收',
  done: '已完成',
  cancelled: '已放弃',
}

export const REPO_STATUS_LABELS: Record<TicketRepositoryStatus, string> = {
  pending: '待处理',
  ready: '待合入',
  merged: '已合入',
  closed: '已关闭',
  rejected: '已打回',
}

export const REPO_SOURCE_KIND_LABELS: Record<RepoActionPayload['sourceKind'], string> = {
  local: '绑定本地仓库',
  clone: '克隆远程仓库',
  init: '初始化新本地仓库',
}

export interface ParsedNaturalResultReply {
  action: 'merge' | 'dismiss' | 'reject'
  mergeMethod?: MergeMethod
  feedback?: string
}

const MERGE_PR_REPLY_RE = /^(?:(?:合入|合并|同意合入|确认合入)\s*pr|merge\s+pr|pr\s*(?:合入|合并))$/i
const MERGE_SQUASH_REPLY_RE = /^(?:squash(?:\s*(?:合入|合并|merge))?|压缩(?:合入|合并))$/i
const MERGE_EXPLICIT_REPLY_RE = /^(?:merge\s*(?:合入|合并)|(?:普通|直接)(?:合入|合并))$/i
const MERGE_REPLY_RE = /^(?:合入|一键合入|同意合入|确认合入|合并|确认合并|验收通过|通过|merge|accept)$/i
const DISMISS_REPLY_RE = /^(?:放弃|取消工单|放弃结果|dismiss|drop)$/i
const REJECT_REPLY_RE = /^(?:修改|打回|重做|改一下|拒绝|不同意|驳回|reject)(?:\s*[:：,，]\s*|\s+)(\S[\s\S]*)$/i

export function parseNaturalResultReply(body: string): ParsedNaturalResultReply | null {
  const cleaned = body
    .trim()
    .replace(/^(?:@\S+\s+)+/, '')
    .trim()
  if (!cleaned)
    return null
  const rejectMatch = REJECT_REPLY_RE.exec(cleaned)
  if (rejectMatch) {
    const feedback = rejectMatch[1]!.trim()
    return feedback ? { action: 'reject', feedback } : null
  }
  const single = cleaned.replace(/[。.!！,，~～]+$/g, '').trim()
  if (!single || /[\r\n]/.test(single))
    return null
  if (MERGE_PR_REPLY_RE.test(single))
    return { action: 'merge', mergeMethod: 'pr' }
  if (MERGE_SQUASH_REPLY_RE.test(single))
    return { action: 'merge', mergeMethod: 'squash' }
  if (MERGE_EXPLICIT_REPLY_RE.test(single))
    return { action: 'merge', mergeMethod: 'merge' }
  if (MERGE_REPLY_RE.test(single))
    return { action: 'merge' }
  if (DISMISS_REPLY_RE.test(single))
    return { action: 'dismiss' }
  return null
}

export function parseRepoActionPayload(raw: string | null | undefined): RepoActionPayload | null {
  if (!raw?.trim())
    return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return null
    const obj = parsed as Record<string, unknown>
    if (obj.sourceKind !== 'local' && obj.sourceKind !== 'clone' && obj.sourceKind !== 'init')
      return null
    return {
      sourceKind: obj.sourceKind,
      ...(typeof obj.projectId === 'string' && obj.projectId.trim() ? { projectId: obj.projectId.trim() } : {}),
      ...(typeof obj.projectName === 'string' && obj.projectName.trim() ? { projectName: obj.projectName.trim() } : {}),
      ...(typeof obj.directory === 'string' && obj.directory.trim() ? { directory: obj.directory.trim() } : {}),
      ...(typeof obj.url === 'string' && obj.url.trim() ? { url: obj.url.trim() } : {}),
      ...(typeof obj.name === 'string' && obj.name.trim() ? { name: obj.name.trim() } : {}),
      ...(typeof obj.slug === 'string' && obj.slug.trim() ? { slug: obj.slug.trim() } : {}),
      ...(typeof obj.defaultBranch === 'string' && obj.defaultBranch.trim() ? { defaultBranch: obj.defaultBranch.trim() } : {}),
    }
  }
  catch {
    return null
  }
}

export function formatRepoActionSummaryLines(payload: RepoActionPayload): string[] {
  const lines: string[] = [`操作类型：${REPO_SOURCE_KIND_LABELS[payload.sourceKind]}`]
  if (payload.projectName)
    lines.push(`所属项目：${payload.projectName}${payload.projectId ? ` (${payload.projectId})` : ''}`)
  else if (payload.projectId)
    lines.push(`所属项目：${payload.projectId}`)
  if (payload.name)
    lines.push(`仓库名称：${payload.name}${payload.slug ? ` (${payload.slug})` : ''}`)
  if (payload.directory)
    lines.push(`本地目录：${payload.directory}`)
  if (payload.url)
    lines.push(`远端地址：${payload.url}`)
  if (payload.defaultBranch)
    lines.push(`默认分支：${payload.defaultBranch}`)
  return lines
}

export function formatPlainRepoAddPrompt(prompt: ChatRepoAddPrompt, replyHint: string): string {
  const lines = [
    `【仓库变更确认】${REPO_SOURCE_KIND_LABELS[prompt.payload.sourceKind]}`,
    ...formatRepoActionSummaryLines(prompt.payload),
  ]
  if (prompt.question.trim()) {
    lines.push('', prompt.question.trim())
  }
  lines.push('', `${replyHint}回复「批准」执行落地，或回复「拒绝」取消。`)
  return lines.join('\n')
}

export function isAbsoluteHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim())
}

export function formatPlainResultCard(data: ChatResultCardData, options?: { channelPlatform?: ChatPlatformId | BotPlatformId }): string {
  const badge = data.status === 'ready'
    ? '结果待验收'
    : data.status === 'done'
      ? '已合入完成'
      : data.status === 'cancelled'
        ? '已放弃'
        : data.status === 'running'
          ? '已打回修改'
          : RESULT_STATUS_LABELS[data.status]
  const lines: string[] = [`【${badge}】${data.ticketId} · ${data.title}`]
  if (data.projectName)
    lines.push(`项目：${data.projectName}`)

  const pkg = data.deliverables ?? null
  const headline = pkg?.headline?.trim() || data.summary.trim().slice(0, 600)
  if (headline)
    lines.push('', headline)

  if (pkg?.highlights.length) {
    lines.push('', '核心要点：')
    for (const item of pkg.highlights.slice(0, 4))
      lines.push(`• ${item}`)
  }

  const overviewLines = formatChangeOverviewLines(pkg?.changeOverview)
  if (overviewLines.length)
    lines.push('', ...overviewLines)

  const stepLines = formatVisualPlanStepLines(pkg?.steps)
  if (stepLines.length)
    lines.push('', '执行步骤：', ...stepLines)

  if (pkg?.metrics.length) {
    lines.push('', '关键指标：')
    for (const metric of pkg.metrics)
      lines.push(`• ${formatDeliveryMetricLine(metric)}`)
  }

  const attachmentSummary = summarizeDeliverableAttachments(pkg)
  if (attachmentSummary)
    lines.push('', attachmentSummary)

  if (data.repositories.length > 0) {
    lines.push('', '涉及仓库：')
    for (const repo of data.repositories) {
      const status = REPO_STATUS_LABELS[repo.status] ?? repo.status
      const pr = repo.prUrl ? ` · PR: ${repo.prUrl}` : ''
      const err = repo.mergeError ? ` · 冲突/错误: ${repo.mergeError}` : ''
      lines.push(`- ${repo.name} · ${status}${pr}${err}`)
    }
  }
  lines.push('', `查看结果：${data.resultUrl}`)
  if (data.status === 'ready') {
    const isTextFirst = options?.channelPlatform === 'ds-bot' || options?.channelPlatform === 'wechat'
    lines.push(isTextFirst
      ? '可回复「合入」一键合入、回复「放弃」取消，或回复「拒绝：<原因>」/「修改：<你的意见>」打回继续修改。'
      : '可点击卡片按钮操作，或回复「合入」/「拒绝：<原因>」/「放弃」。')
  }
  return lines.join('\n')
}

export async function buildResultCardData(ticketId: string): Promise<ChatResultCardData | null> {
  const ticket = await db.ticket.findById(ticketId)
  if (!ticket)
    return null
  try {
    const view = await result.getTicketResult(ticketId)
    const repositories: ChatResultCardRepo[] = view.repositories.map(repo => ({
      repositoryId: repo.repositoryId,
      name: repo.repositoryName,
      slug: repo.repositorySlug,
      status: repo.status,
      sourceKind: repo.sourceKind,
      branch: repo.branch,
      baseBranch: repo.baseBranch,
      prUrl: repo.prUrl,
      prState: repo.prState,
      ciState: repo.ciState,
      filesChanged: repo.diff.filesChanged,
      additions: repo.diff.additions,
      deletions: repo.diff.deletions,
      mergeError: repo.mergeError,
      availableMergeMethods: repo.availableMergeMethods,
    }))
    const conflictFiles = repositories
      .map(repo => repo.mergeError)
      .filter((err): err is string => Boolean(err?.trim()))
    const summary = view.resultSummary?.trim() || view.latestWorkerReport?.trim() || ''
    return {
      ticketId: view.ticketId,
      title: view.title,
      projectName: view.projectName,
      status: view.status,
      summary,
      resultUrl: view.resultUrl,
      repositories,
      totals: view.totals,
      hasConflicts: conflictFiles.length > 0,
      conflictFiles,
      canMerge: view.status === 'ready' && (repositories.length === 0 || repositories.some(repo => repo.status === 'ready' || repo.status === 'rejected')),
      deliverables: view.deliverables ?? null,
    }
  }
  catch {
    const [project, repoLinks, workers, deliverables] = await Promise.all([
      db.project.findById(ticket.projectId),
      db.ticketRepository.listWithRepositoryByTicket(ticket.id),
      db.worker.listByTicket(ticket.id),
      deliverable.load(ticket.id).catch(() => null),
    ])
    const latestWorker = workers.at(-1)
    const repositories: ChatResultCardRepo[] = repoLinks.map(repo => ({
      repositoryId: repo.repositoryId,
      name: repo.repositoryName,
      slug: repo.repositorySlug,
      status: repo.status,
      sourceKind: repo.sourceKind,
      branch: repo.branch,
      baseBranch: repo.baseBranch,
      prUrl: repo.prUrl,
      prState: repo.prState,
      ciState: repo.ciState,
      filesChanged: 0,
      additions: 0,
      deletions: 0,
      mergeError: repo.mergeError,
      availableMergeMethods: repo.status === 'merged' || repo.status === 'closed'
        ? []
        : (repo.prUrl && repo.prState !== 'merged' && repo.prState !== 'closed'
            ? ['pr', 'merge', 'squash']
            : ['merge', 'squash']),
    }))
    const conflictFiles = repositories
      .map(repo => repo.mergeError)
      .filter((err): err is string => Boolean(err?.trim()))
    return {
      ticketId: ticket.id,
      title: ticket.title,
      projectName: project?.name ?? ticket.projectId,
      status: ticket.status,
      summary: ticket.resultSummary?.trim() || latestWorker?.report?.trim() || '',
      resultUrl: result.buildResultUrl(ticket.id),
      repositories,
      totals: { filesChanged: 0, additions: 0, deletions: 0 },
      hasConflicts: conflictFiles.length > 0,
      conflictFiles,
      canMerge: ticket.status === 'ready' && (repositories.length === 0 || repositories.some(repo => repo.status === 'ready' || repo.status === 'rejected')),
      deliverables,
    }
  }
}

export async function resolveResultChatTarget(ticketId: string, channelId: string, preferredTriggerId?: string) {
  if (preferredTriggerId) {
    const trigger = await db.trigger.findById(preferredTriggerId)
    if (trigger) {
      const thread = await db.thread.findById(trigger.threadId)
      if (thread && thread.kind === 'chat' && thread.channelId === channelId)
        return { thread, trigger }
    }
  }
  const links = await db.ticketThread.listByTicket(ticketId)
  const ordered = [
    ...links.filter(link => link.relation === 'source'),
    ...links.filter(link => link.relation !== 'source'),
  ]
  for (const link of ordered) {
    const thread = await db.thread.findById(link.threadId)
    if (!thread || thread.kind !== 'chat' || thread.channelId !== channelId)
      continue
    const triggers = await db.trigger.listByThread(thread.id)
    const trigger = triggers.find(item => item.human === 1) ?? triggers[0]
    return { thread, trigger }
  }
  return null
}

export async function notifyTicketReady(
  ticketId: string,
  options?: { forceNew?: boolean, triggerId?: string },
): Promise<{ inboxId: string } | null> {
  const ticket = await db.ticket.findById(ticketId)
  if (!ticket)
    return null
  const channelId = ticket.channelId
  const isChat = isChatChannelId(channelId)
  const isBot = !isChat && isBotChannelId(channelId)
  if (!isChat && !isBot)
    return null

  const target = await resolveResultChatTarget(ticket.id, channelId, options?.triggerId)
  if (!target)
    return null

  const cardData = await buildResultCardData(ticket.id)
  if (!cardData)
    return null

  const platform: ChatPlatformId | BotPlatformId | undefined = isBot
    ? 'ds-bot'
    : (chatPlatformOf(channelId) ?? undefined)
  const message = formatPlainResultCard(cardData, { channelPlatform: platform })
  const workers = await db.worker.listByTicket(ticket.id)
  const latestWorker = workers.at(-1)
  const revisionKey = latestWorker?.reportAt ?? latestWorker?.endedAt ?? ticket.updatedAt
  const dedupeKey = options?.forceNew
    ? `result:${ticket.id}:${revisionKey}:${Date.now()}`
    : `result:${ticket.id}:${revisionKey}`

  const publishRow = async (inboxId: string) => {
    if (isBotChannelId(channelId)) {
      const { bot } = await import('@/service/bot')
      await bot.getChannel(channelId)?.publish(inboxId).catch(() => undefined)
      return
    }
    if (isChatChannelId(channelId)) {
      const { chat } = await import('@/service/chat')
      await chat.getChannel(channelId)?.publish(inboxId).catch(() => undefined)
    }
  }

  if (platform === 'feishu')
    await finalizeFeishuProgressCard(ticket.id, 'ready').catch(() => undefined)

  if (!options?.forceNew) {
    const existing = await db.inbox.findLatestResultByTicket(ticket.id, channelId)
    if (existing && (existing.status === 'pending' || existing.dedupeKey === dedupeKey)) {
      if (existing.externalMessageId) {
        await refreshResultCard(ticket.id)
        return { inboxId: existing.id }
      }
      if (existing.status === 'pending') {
        await publishRow(existing.id)
        return { inboxId: existing.id }
      }
      return { inboxId: existing.id }
    }
  }

  const extracted = isBotChannelId(channelId)
    ? extractBotScopeAndId(channelId, target.thread.refId)
    : extractChatScopeAndId(channelId, target.thread.refId)

  let effectiveTriggerId: string | null = target.trigger?.id ?? null
  if (effectiveTriggerId) {
    const triggerSlotUsed = await db.inbox.findByTriggerAndPurpose(effectiveTriggerId, 'result')
    if (triggerSlotUsed)
      effectiveTriggerId = null
  }

  const row = await db.inbox.enqueue({
    type: 'user',
    origin: 'system',
    kind: 'notice',
    replyPurpose: 'result',
    dedupeKey,
    channelId: ticket.channelId,
    mainAgentId: ticket.mainAgentId,
    projectId: ticket.projectId,
    ticketId: ticket.id,
    threadId: target.thread.id,
    triggerId: effectiveTriggerId,
    ...(!effectiveTriggerId
      ? {
          targetType: extracted.scope === 'direct' ? 'bot' as const : 'group' as const,
          targetId: extracted.chatId,
        }
      : {}),
    title: `结果待验收 · ${ticket.id} ${ticket.title}`,
    message,
  })

  await publishRow(row.id)
  return { inboxId: row.id }
}

export async function refreshResultCard(ticketId: string, options?: { note?: string }): Promise<void> {
  const ticket = await db.ticket.findById(ticketId)
  if (!ticket || !isChatChannelId(ticket.channelId))
    return

  const latest = await db.inbox.findLatestResultByTicket(ticket.id, ticket.channelId)
  if (!latest?.externalMessageId)
    return

  const cardData = await buildResultCardData(ticket.id)
  if (!cardData)
    return

  if (chatPlatformOf(ticket.channelId) === 'feishu') {
    const updated = await refreshFeishuCardKitResult(ticket.id, cardData, {
      ...options,
      messageId: latest.externalMessageId,
    }).catch(() => false)
    if (updated)
      return
  }

  const { chat } = await import('@/service/chat')
  await chat.getChannel(ticket.channelId)?.updateResultCard?.(latest.externalMessageId, cardData, options).catch(() => undefined)
}
