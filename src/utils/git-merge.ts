export interface FormatMergeCommitInput {
  ticketId: string
  title: string
  summary?: string | null
  branch?: string | null
  method: 'merge' | 'squash'
}

const CONVENTIONAL_RE = /^(?:feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(?:\([^)]+\))?!?:\s+/i

export function formatMergeCommitMessage(input: FormatMergeCommitInput): string {
  const cleanTitle = input.title.replace(/[\r\n]+/g, ' ').trim() || input.ticketId
  const hasTicketPrefix = cleanTitle.toLowerCase().includes(input.ticketId.toLowerCase())
  const subject = input.method === 'squash'
    ? CONVENTIONAL_RE.test(cleanTitle)
      ? hasTicketPrefix ? cleanTitle : `${cleanTitle} (${input.ticketId})`
      : hasTicketPrefix ? cleanTitle : `${input.ticketId}: ${cleanTitle}`
    : hasTicketPrefix
      ? `Merge ${input.branch || 'ticket'}: ${cleanTitle}`
      : `Merge ${input.branch || 'ticket'} (${input.ticketId}): ${cleanTitle}`

  const bodyLines: string[] = []
  const cleanedSummary = input.summary
    ?.replace(/\r\n/g, '\n')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .slice(0, 6)
    .join('\n')
    .slice(0, 400)
    .trim()
  if (cleanedSummary)
    bodyLines.push(cleanedSummary)

  const trailers: string[] = [`Ticket: ${input.ticketId}`]
  if (input.branch?.trim())
    trailers.push(`Source-Branch: ${input.branch.trim()}`)

  if (bodyLines.length)
    return `${subject}\n\n${bodyLines.join('\n')}\n\n${trailers.join('\n')}`
  return `${subject}\n\n${trailers.join('\n')}`
}
