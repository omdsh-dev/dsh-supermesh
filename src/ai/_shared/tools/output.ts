import { encode } from '@toon-format/toon'

export type ResponseFormat = 'concise' | 'detailed'

export const responseFormat = {
  type: 'string',
  enum: ['concise', 'detailed'],
  default: 'concise',
  description: 'detailed 返回授权范围内的完整 JSON；concise 返回精简文本。',
} as const

export function wantsDetailed(format: ResponseFormat | undefined): boolean {
  return format === 'detailed'
}

export function toon(value: Record<string, unknown>): string {
  return encode(value)
}

export function field(value: unknown): string {
  if (value === null)
    return 'null'
  if (value === undefined)
    return '-'
  if (typeof value === 'boolean' || typeof value === 'number')
    return String(value)
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.replace(/\s+/g, ' ').trim() || '-'
}

export function line(...parts: (string | false | null | undefined)[]): string {
  return parts.filter((part): part is string => Boolean(part)).join(' · ')
}

export function excerpt(text: string, max = 120): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max)}…` : flat
}

export function truncate(text: string, max: number): { text: string, truncated: boolean } {
  return text.length > max ? { text: text.slice(0, max), truncated: true } : { text, truncated: false }
}

export function quote(text: string): string {
  return text.split('\n').map(row => row ? `> ${row}` : '>').join('\n')
}

export function indent(text: string, prefix = '  '): string {
  return text.split('\n').map(row => `${prefix}${row}`).join('\n')
}

export function footer(next_offset: number | null, next_resource: string | null): string {
  return `next_offset=${next_offset === null ? 'null' : next_offset}\nnext_resource=${next_resource === null ? 'null' : next_resource}`
}

export interface FollowupLike {
  relation?: string | null
  state?: string
  read?: boolean
  claimed?: boolean
  ownerRole?: string | null
  ownerTicketId?: string | null
  owners?: readonly { ticketId: string, role: string, read?: boolean, claimed?: boolean }[]
  needsAction?: boolean
}

export function formatFollowup(followup: FollowupLike): string {
  return line(
    `relation=${followup.relation ?? 'null'}`,
    `state=${followup.state ?? 'null'}`,
    `read=${Boolean(followup.read)}`,
    `claimed=${Boolean(followup.claimed)}`,
    `owner=${followup.ownerRole ? `${followup.ownerRole}:${followup.ownerTicketId ?? 'null'}` : 'null'}`,
    `needsAction=${Boolean(followup.needsAction)}`,
    followup.owners?.length ? `owners=${followup.owners.map(owner => `${owner.role}:${owner.ticketId}`).join(',')}` : undefined,
  )
}
