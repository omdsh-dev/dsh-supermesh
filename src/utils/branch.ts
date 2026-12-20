export const PROJECT_CHECKOUT = ''

export function ticketBranch(ticketId: string): string {
  const cleaned = ticketId.trim().replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '')
  return `supermesh/${cleaned || 'ticket'}`
}

export function worktreeBranch(_title: string, ticketId: string): string {
  return ticketBranch(ticketId)
}
