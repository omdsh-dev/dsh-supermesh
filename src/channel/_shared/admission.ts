import type { AdmissionRow, InferredMode, TriggerStrength } from '@/types/admission'

export interface AdmissionInput {
  self: boolean
  human: boolean
  historical: boolean
  subscribed: boolean
  admin: boolean
  mentioned: boolean
  kind: string
  issue: boolean
  ignored: boolean
  inferred: InferredMode
  cells?: AdmissionRow
  botListed?: boolean
  receivesAll?: boolean
}

type Admission = { strength: TriggerStrength } | { reason: string }

export function gitAdmissionScope(kind: string, threadKind?: string): string {
  if (kind === 'ci')
    return 'ci'
  if (kind === 'open')
    return threadKind === 'pull' ? 'pull' : 'issue'
  return 'comment'
}

export function chatAdmissionScope(scope: 'group' | 'direct', chatId: string): string {
  return scope === 'direct' ? 'direct' : `group:${chatId}`
}

function fallbackCells(input: AdmissionInput): Required<AdmissionRow> {
  return {
    listedAddressed: 'explicit',
    listedUnaddressed: input.kind === 'open' ? 'inferred' : 'ignore',
    unlistedAddressed: 'ignore',
    unlistedUnaddressed: 'ignore',
  }
}

function selectedCell(input: AdmissionInput, cells: Required<AdmissionRow>) {
  if (input.admin)
    return input.mentioned ? cells.listedAddressed : cells.listedUnaddressed
  return input.mentioned ? cells.unlistedAddressed : cells.unlistedUnaddressed
}

function evaluate(input: AdmissionInput): Admission {
  if (input.self)
    return input.kind === 'open' && input.issue && !input.subscribed ? { strength: 'self' } : { reason: 'self_actor' }
  const cells = { ...fallbackCells(input), ...input.cells }
  if (!input.human) {
    if (input.subscribed)
      return { strength: 'inferred' }
    if (input.historical)
      return { reason: 'historical' }
    if (input.ignored && !input.mentioned)
      return { reason: 'ignored_thread' }
    if (!input.botListed)
      return { reason: 'bot_actor' }
    if (!input.mentioned && input.receivesAll === false)
      return { reason: 'not_mentioned' }
    return input.inferred === 'off' ? { reason: 'inference_disabled' } : { strength: 'inferred' }
  }
  if (input.subscribed) {
    if (input.admin)
      return { strength: 'explicit' }
    const cell = input.mentioned ? cells.unlistedAddressed : cells.unlistedUnaddressed
    return { strength: cell === 'explicit' ? 'explicit' : 'inferred' }
  }
  if (input.historical)
    return { reason: 'historical' }
  if (input.ignored && !input.mentioned)
    return { reason: 'ignored_thread' }
  const cell = selectedCell(input, cells)
  if (cell === 'ignore') {
    if (input.mentioned && !input.admin)
      return { reason: 'not_administrator' }
    if (!input.mentioned)
      return { reason: 'not_mentioned' }
    return { reason: 'admission_ignored' }
  }
  if (cell === 'inferred' && input.inferred === 'off')
    return { reason: 'inference_disabled' }
  return { strength: cell }
}

export function channelTriggerStrength(input: AdmissionInput): TriggerStrength | null {
  const outcome = evaluate(input)
  return 'strength' in outcome ? outcome.strength : null
}

export function channelTriggerRejection(input: AdmissionInput): string | null {
  const outcome = evaluate(input)
  return 'reason' in outcome ? outcome.reason : null
}

export function latestTrigger<T extends { id: string, at: string, human: number, mentioned: number }>(rows: T[]): T | undefined {
  const human = rows.filter(row => row.human === 1)
  return [...(human.length ? human : rows)].sort((left, right) =>
    right.at.localeCompare(left.at) || right.mentioned - left.mentioned || right.id.localeCompare(left.id))[0]
}

export function ticketAllowed(strength: TriggerStrength | undefined, inferred: InferredMode, authorized = false, matchedRuleCount = 0): boolean {
  if (authorized)
    return true
  if (strength !== 'inferred')
    return true
  return inferred === 'auto' && matchedRuleCount > 0
}

export function ticketAuthorizationRequired(strength: TriggerStrength | undefined, inferred: InferredMode, matchedRuleCount = 0): boolean {
  return strength !== undefined && !ticketAllowed(strength, inferred, false, matchedRuleCount)
}

export function addressedToBot(input: { mentioned: boolean, subscribed: boolean }): boolean {
  return input.mentioned || input.subscribed
}
