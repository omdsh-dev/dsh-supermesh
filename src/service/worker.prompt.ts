import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import { middleEllipsis, parseThreadTarget, sanitizeChatTitle } from '@/utils/display'

const REVISION_SUFFIX_RE = /:revision:(\d+)$/
const CHANNEL_LABELS: Record<string, string> = {
  github: 'GitHub',
  gitlab: 'GitLab',
  feishu: '飞书',
  qq: 'QQ',
  wechat: '微信',
}
const TRIGGER_KIND_LABELS: Record<string, string> = {
  comment: '评论',
  open: '新建',
  close: '关闭',
  ci: 'CI 变化',
  push: '推送',
}

export interface WorkerPromptSource {
  threadId: string
  thread?: Pick<Selectable<DB['thread']>, 'id' | 'channelId' | 'kind' | 'refId' | 'title' | 'url'> | null
  latest?: Pick<Selectable<DB['trigger']>, 'id' | 'kind' | 'ref' | 'actorName'> | null
}

export interface WorkerDispatchPromptInput {
  ticket: Pick<Selectable<DB['ticket']>, 'id' | 'title' | 'description'>
  settings: { autoMerge: boolean, autoMergeMaxLines: number }
  sources: readonly WorkerPromptSource[]
  dispatched: boolean
  worktree?: boolean
  recoveryNote?: string | null
  resumeNote: string
}

export function formatWorkerExecutionConfig(settings: { autoMerge: boolean, autoMergeMaxLines: number }): string {
  const lines = [
    '执行配置：',
    `Auto Merge：${settings.autoMerge ? '开启' : '关闭'}`,
  ]
  if (settings.autoMerge)
    lines.push(`Auto Merge Max Lines：${settings.autoMergeMaxLines}`)
  return lines.join('\n')
}

function triggerDetailLabel(latest: WorkerPromptSource['latest']): string | null {
  if (!latest)
    return null
  const revision = REVISION_SUFFIX_RE.exec(latest.id)?.[1]
  if (revision)
    return `第 ${revision} 次修订`
  if (latest.ref === 'passive_batch')
    return '群聊旁听'
  return TRIGGER_KIND_LABELS[latest.kind] ?? latest.kind
}

export function formatWorkerSourceLines(source: WorkerPromptSource): string[] {
  const target = parseThreadTarget({
    channelId: source.thread?.channelId,
    kind: source.thread?.kind,
    refId: source.thread?.refId,
    threadId: source.threadId,
    url: source.thread?.url,
  })
  const detail = triggerDetailLabel(source.latest)
  let headline: string

  if (target.type === 'forge') {
    const isPull = target.kind === 'pull'
      || source.thread?.kind === 'pull'
      || /^github:pull:/i.test(source.latest?.id ?? '')
    const kindLabel = target.symbol === '!' ? 'MR' : isPull ? 'PR' : 'Issue'
    const meta = [kindLabel, detail].filter(Boolean).join(' · ')
    headline = `${target.repo}${target.symbol}${target.number}（${meta}）`
  }
  else if (target.type === 'branch_ci') {
    const meta = ['分支 CI', detail].filter(Boolean).join(' · ')
    headline = `${middleEllipsis(`${target.repo}:${target.branch}`, 48)}（${meta}）`
  }
  else if (target.type === 'chat') {
    const channelId = source.thread?.channelId ?? source.threadId.split(':')[0] ?? ''
    const channelName = CHANNEL_LABELS[channelId] ?? channelId
    const scopeName = target.scope === 'direct' ? '私聊' : '群聊'
    const cleanTitle = source.thread?.title ? sanitizeChatTitle(source.thread.title) : ''
    const base = cleanTitle || `${channelName}${scopeName} ${middleEllipsis(target.chatId, { head: 8, tail: 6 })}`
    headline = detail ? `${base}（${detail}）` : base
  }
  else {
    const cleanTitle = source.thread?.title ? sanitizeChatTitle(source.thread.title) : ''
    const base = cleanTitle || middleEllipsis(target.value || source.threadId, 32)
    headline = detail ? `${base}（${detail}）` : base
  }

  const idsLine = source.latest
    ? `threadId=${source.threadId} triggerId=${source.latest.id}`
    : `threadId=${source.threadId}`

  return [headline, idsLine]
}

export function formatWorkerDispatchPrompt(input: WorkerDispatchPromptInput): string {
  const sourceLines = input.sources.flatMap(formatWorkerSourceLines)
  const checkout = input.worktree === false ? '工作目录：项目原目录（worktree: false）。先核对当前分支和已有改动，不切分支、不覆盖或提交他人改动；仅按明确授权直推或发布，不默认开 PR。' : ''
  if (input.dispatched) {
    return [
      `${input.ticket.id}: ${input.ticket.title}`,
      checkout,
      input.recoveryNote ?? input.resumeNote,
      ...(sourceLines.length ? ['来源话题：', ...sourceLines] : []),
    ].filter(Boolean).join('\n')
  }
  return [
    `${input.ticket.id}: ${input.ticket.title}`,
    input.ticket.description ?? '',
    formatWorkerExecutionConfig(input.settings),
    checkout,
    ...(sourceLines.length ? ['来源话题：', ...sourceLines] : []),
    input.recoveryNote ?? '',
  ].filter(Boolean).join('\n')
}
