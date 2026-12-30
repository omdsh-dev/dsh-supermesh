import type { Selectable } from 'kysely'
import type { DB } from '@/database/types'
import type { MonorepoInfo } from '@/utils/monorepo'
import type { ShortIds } from '@/utils/short-ids'
import { formatChannelName, isOpaqueIdentifier, middleEllipsis, parseThreadTarget, sanitizeChatTitle } from '@/utils/display'
import { formatMonorepoSummary } from '@/utils/monorepo'

const REVISION_SUFFIX_RE = /:revision:(\d+)$/
const SOURCE_ID_RE = /\b(?:th|tr):[a-f0-9]+\b/g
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

export interface WorkerPromptRepository {
  name: string
  slug: string
  branch: string | null
  baseBranch: string | null
  remoteUrl: string | null
  worktreePath: string | null
  monorepo?: MonorepoInfo | null
}

export interface WorkerPromptMedia {
  name: string
  path: string
  caption?: string | null
}

export interface WorkerDispatchPromptInput {
  ticket: Pick<Selectable<DB['ticket']>, 'id' | 'title' | 'description' | 'workspaceDir'> & { deliveryMode?: Selectable<DB['ticket']>['deliveryMode'] }
  settings: { autoMerge: boolean, autoMergeMaxLines: number, uiVideoDemo?: boolean }
  sources: readonly WorkerPromptSource[]
  repositories?: readonly WorkerPromptRepository[]
  inputMedia?: readonly WorkerPromptMedia[]
  dispatched: boolean
  worktree?: boolean
  plainDirectory?: boolean
  recoveryNote?: string | null
  resumeNote: string
}

const UI_VIDEO_DEMO_HINT = 'UI 演示视频：开启（涉及交互、动效、多步 UI 流程或用户明确要求时，交付前按 ui-demo-video skill 委托 subagent 单脚本连续录制突出重点的演示视频，控制在 60 秒内，并附入 deliverables.artifacts）'

export function formatWorkerExecutionConfig(
  settings: { autoMerge: boolean, autoMergeMaxLines: number, uiVideoDemo?: boolean },
  options?: { deliveryMode?: Selectable<DB['ticket']>['deliveryMode'] },
): string {
  const lines: string[] = []
  if (options?.deliveryMode !== 'task') {
    lines.push(`Auto Merge：${settings.autoMerge ? '开启' : '关闭'}`)
    if (settings.autoMerge)
      lines.push(`Auto Merge Max Lines：${settings.autoMergeMaxLines}`)
  }
  if (settings.uiVideoDemo)
    lines.push(UI_VIDEO_DEMO_HINT)
  return lines.length ? ['执行配置：', ...lines].join('\n') : ''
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

function sourceHeadline(source: WorkerPromptSource): string {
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
    const channelName = formatChannelName(channelId)
    const scopeName = target.scope === 'direct' ? '私聊' : '群聊'
    const cleanTitle = source.thread?.title ? sanitizeChatTitle(source.thread.title) : ''
    const base = !cleanTitle || cleanTitle === target.chatId || isOpaqueIdentifier(cleanTitle) ? `${channelName}${scopeName}` : cleanTitle
    headline = detail ? `${base}（${detail}）` : base
  }
  else {
    const cleanTitle = source.thread?.title ? sanitizeChatTitle(source.thread.title) : ''
    const base = !cleanTitle || isOpaqueIdentifier(cleanTitle) ? formatChannelName(source.thread?.channelId ?? '话题') : cleanTitle
    headline = detail ? `${base}（${detail}）` : base
  }

  return headline
}

export function formatWorkerSourceLines(sources: readonly WorkerPromptSource[], refs: ShortIds, context = ''): string[] {
  const lines: string[] = []
  const mentioned = new Set(context.match(SOURCE_ID_RE))
  for (const [threadId, group] of Map.groupBy(sources, source => source.threadId)) {
    const ids = new Set([refs.short('th', threadId)])
    for (const { latest } of group) {
      if (latest)
        ids.add(refs.short('tr', latest.id))
    }
    const missing = [...ids].filter(id => !mentioned.has(id))
    if (!missing.length)
      continue
    const headline = refs.text(sourceHeadline(group[0]!))
    lines.push(headline)
    const inTitle = headline.match(SOURCE_ID_RE)
    const labels = missing.filter(id => !inTitle?.includes(id))
    if (labels.length)
      lines.push(labels.join(' '))
  }
  return lines
}

export function formatWorkerDispatchPrompt(input: WorkerDispatchPromptInput, refs: ShortIds): string {
  const checkout = input.worktree === false
    ? input.plainDirectory
      ? '工作目录：原目录直推模式（worktree: false）。参与目录中含普通非 Git 目录：普通目录不要执行 git init、分支、提交或 PR/MR，直接在该目录内完成工作并验证；Git 仓库仍按既有分支/交付流程处理。需要 Git 的独立 worktree、分支与 PR/MR 对普通目录不可用。'
      : '工作目录：项目原目录（worktree: false）。先核对当前分支和已有改动，不切分支、不覆盖或提交他人改动；仅按明确授权直推或发布，不默认开 PR。'
    : ''
  const repoLines = !input.dispatched && input.worktree !== false && input.repositories?.length
    ? [
        `工作目录：${input.ticket.workspaceDir ?? '.'}`,
        '参与仓库（各自为独立的 Git worktree，按下列路径访问）：',
        ...input.repositories.map(repo => `- ${repo.slug} (${repo.name}) | path=${repo.worktreePath ?? '-'} | branch=${repo.branch ?? '-'} | base=${repo.baseBranch ?? '-'} | mode=${repo.remoteUrl ? 'remote' : 'local'}`),
      ].join('\n')
    : ''
  const monorepoRepos = !input.dispatched && input.repositories?.length
    ? input.repositories.filter(repo => Boolean(repo.monorepo))
    : []
  const hasGitSubmodules = monorepoRepos.some(repo => repo.monorepo?.tools.includes('git-submodules'))
  const monorepoLines = monorepoRepos.length
    ? [
        'Monorepo 工作区结构（请聚焦任务涉及的子包改动并优先运行对应子包的检查/测试，避免无关修改其他子包）：',
        ...monorepoRepos.map(repo => `- ${repo.slug}: ${formatMonorepoSummary(repo.monorepo!, 20)}`),
        ...(hasGitSubmodules ? ['提示：仓库包含 Git 子模块（.gitmodules）；若目标子模块目录为空，请先执行 `git submodule update --init --recursive` 初始化后再查看与修改。'] : []),
      ].join('\n')
    : ''
  const modeLine = !input.dispatched && input.ticket.deliveryMode === 'task'
    ? '交付模式：task（非代码执行，如 OPS 运维/排障/调研/报告/评审）。挂载仓库仅作工作区与参考，不要提交代码或开 PR，完成后通过 report(ready) 交付摘要与 deliverables 产物即可自动收口。'
    : ''
  const mediaLines = !input.dispatched && input.inputMedia?.length
    ? [
        '工单发起图片（可直接用读图工具查看）：',
        ...input.inputMedia.map(item => `- ${item.path}${item.caption ? ` (${item.caption})` : ''}`),
      ].join('\n')
    : ''
  const context = refs.text([
    `${input.ticket.id}: ${input.ticket.title}`,
    !input.dispatched && input.ticket.description,
    modeLine,
    mediaLines,
    repoLines,
    monorepoLines,
    !input.dispatched && formatWorkerExecutionConfig(input.settings, { deliveryMode: input.ticket.deliveryMode }),
    !input.dispatched && checkout,
    input.dispatched && (input.recoveryNote ?? input.resumeNote),
  ].filter(Boolean).join('\n'))
  const note = !input.dispatched && input.recoveryNote ? refs.text(input.recoveryNote) : ''
  const sourceLines = formatWorkerSourceLines(input.sources, refs, `${context}\n${note}`)
  return [context, ...(sourceLines.length ? ['来源话题：', ...sourceLines] : []), note].filter(Boolean).join('\n')
}
