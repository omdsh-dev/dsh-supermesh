import type { FollowupLike } from '@/ai/_shared/tools/output'
import type { ShortIds } from '@/utils/short-ids'
import { formatFollowup, line, toon } from '@/ai/_shared/tools/output'
import { shortenValue } from '@/ai/_shared/tools/rows'

interface IssueError {
  issueRef?: number
  reason: string
}

export interface TicketIssueResult {
  ticketId?: string
  id?: string
  projectId?: string
  issueRefs?: number[]
  added?: number[]
  removed?: number[]
  unchanged?: number[]
  errors?: IssueError[]
  warning?: string | false
  linked?: boolean
  existing?: boolean
  unlinked?: boolean
  triggerId?: string
  reopened?: boolean
}

function list(values: readonly number[] | undefined): string {
  return `[${(values ?? []).join(',')}]`
}

function errorsOf(refs: ShortIds, errors: readonly IssueError[] | undefined): IssueError[] {
  return (errors ?? []).map(error => ({ ...error, reason: refs.text(error.reason) }))
}

export function formatTicketCreated(refs: ShortIds, result: TicketIssueResult): string {
  if (!result.id) {
    const lines = [`not_created · issueRefs=${list(result.issueRefs)}`]
    const errors = errorsOf(refs, result.errors)
    lines.push(errors.length ? toon({ errors }) : 'errors=none')
    return lines.join('\n')
  }
  const projectId = result.projectId ? refs.short('p', result.projectId) : 'null'
  const lines = [
    `created ${result.id} · project=${projectId}`,
    `issueRefs=${list(result.issueRefs)} · added=${list(result.added)} · removed=${list(result.removed)} · unchanged=${list(result.unchanged)} · errors=${result.errors?.length ?? 0}`,
  ]
  const errors = errorsOf(refs, result.errors)
  if (errors.length)
    lines.push(toon({ errors }))
  if (result.warning)
    lines.push(`warning: ${refs.text(result.warning)}`)
  return lines.join('\n')
}

export function formatTicketChange(refs: ShortIds, action: 'attach' | 'unlink', result: TicketIssueResult): string {
  const ticketId = result.ticketId ?? 'null'
  const errors = errorsOf(refs, result.errors)
  const verb = action === 'unlink'
    ? errors.length ? 'unlink_failed' : 'unlinked'
    : errors.length ? 'attach_failed' : 'attached'
  const flags = [
    result.linked !== undefined ? `linked=${result.linked}` : undefined,
    result.existing !== undefined ? `existing=${result.existing}` : undefined,
    result.unlinked !== undefined ? `unlinked=${result.unlinked}` : undefined,
    result.triggerId !== undefined ? `trigger=${refs.short('tr', result.triggerId)}` : undefined,
    result.reopened !== undefined ? `reopened=${result.reopened}` : undefined,
  ].filter(Boolean)
  const lines = [
    `${verb} ${ticketId}${flags.length ? ` · ${flags.join(' · ')}` : ''}`,
    `issueRefs=${list(result.issueRefs)} · added=${list(result.added)} · removed=${list(result.removed)} · unchanged=${list(result.unchanged)} · errors=${errors.length}`,
  ]
  if (errors.length)
    lines.push(toon({ errors }))
  return lines.join('\n')
}

export function formatTicketList(refs: ShortIds, rows: readonly unknown[]): string {
  const view = shortenValue(refs, rows) as (Record<string, unknown> & { id: string, prepareError?: string | null })[]
  const followupsOf = (row: Record<string, unknown>): string | null => {
    const entries = row.followups
    if (!Array.isArray(entries) || !entries.length)
      return null
    return entries.map((entry) => {
      const item = entry as FollowupLike & { triggerId?: string | null, threadId?: string | null }
      return line(
        `trigger=${item.triggerId ?? 'null'}`,
        `thread=${item.threadId ?? 'null'}`,
        formatFollowup(item),
      )
    }).join('; ')
  }
  const hasFollowups = view.some(row => Array.isArray(row.followups) && row.followups.length > 0)
  const lines = [
    toon({
      tickets: view.map(row => ({
        id: row.id,
        projectId: row.projectId ?? null,
        title: row.title ?? null,
        status: row.status ?? null,
        prState: row.prState ?? null,
        ciState: row.ciState ?? null,
        paused: Boolean(row.paused),
        attention: Boolean(row.attention),
        ...(hasFollowups ? { followups: followupsOf(row) } : {}),
      })),
    }),
  ]
  for (const row of view) {
    if (row.prepareError)
      lines.push(`blocked ${row.id}: prepareError=${row.prepareError}`)
  }
  return lines.join('\n')
}
