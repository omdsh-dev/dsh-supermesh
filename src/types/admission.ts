export type TriggerStrength = 'explicit' | 'inferred' | 'self'

export type InferredMode = 'off' | 'observe' | 'auto'

export type AdmissionDecision = 'explicit' | 'inferred' | 'ignore'

export type AdmissionCell = 'listedAddressed' | 'listedUnaddressed' | 'unlistedAddressed' | 'unlistedUnaddressed'

export const ADMISSION_CELLS: readonly AdmissionCell[] = ['listedAddressed', 'listedUnaddressed', 'unlistedAddressed', 'unlistedUnaddressed']

export const ADMISSION_DECISIONS: readonly AdmissionDecision[] = ['explicit', 'inferred', 'ignore']

export type AdmissionRow = Partial<Record<AdmissionCell, AdmissionDecision>>

export interface SourceAdmissionConfig {
  scopes?: Record<string, AdmissionRow>
  bots?: string[]
  syncChat?: string
}

export type SourceAdmissionConfigs = Record<string, SourceAdmissionConfig>

export interface AutoAcceptRule {
  id: string
  name: string
  description: string
  enabled: boolean
}

export interface AutoAcceptMatchInput {
  ruleId: string
  reason: string
}

export interface AutoAcceptMatch {
  rule: AutoAcceptRule
  reason: string
}

const GIT_CHANNELS = new Set(['github', 'gitlab'])

export function isGitAdmissionChannel(channelId: string): boolean {
  return GIT_CHANNELS.has(channelId)
}

export function defaultAdmissionRow(channelId: string, scope: string): Required<AdmissionRow> {
  if (isGitAdmissionChannel(channelId)) {
    return {
      listedAddressed: 'explicit',
      listedUnaddressed: scope === 'issue' || scope === 'pull' ? 'inferred' : 'ignore',
      unlistedAddressed: 'ignore',
      unlistedUnaddressed: 'ignore',
    }
  }
  return {
    listedAddressed: 'explicit',
    listedUnaddressed: 'inferred',
    unlistedAddressed: 'inferred',
    unlistedUnaddressed: 'inferred',
  }
}

function admissionRowLookup(scopes: Record<string, AdmissionRow> | undefined, scope: string): AdmissionRow | undefined {
  if (!scopes)
    return undefined
  if (scopes[scope])
    return scopes[scope]
  if (scope.startsWith('group:'))
    return scopes['group:*']
  return undefined
}

export function resolveAdmissionRow(source: SourceAdmissionConfig | undefined, channelId: string, scope: string): Required<AdmissionRow> {
  const base = defaultAdmissionRow(channelId, scope)
  const configured = admissionRowLookup(source?.scopes, scope)
  if (!configured)
    return base
  return {
    listedAddressed: configured.listedAddressed ?? base.listedAddressed,
    listedUnaddressed: configured.listedUnaddressed ?? base.listedUnaddressed,
    unlistedAddressed: configured.unlistedAddressed ?? base.unlistedAddressed,
    unlistedUnaddressed: configured.unlistedUnaddressed ?? base.unlistedUnaddressed,
  }
}

export function isBotListed(source: SourceAdmissionConfig | undefined, identities: readonly (string | null | undefined)[]): boolean {
  const bots = source?.bots
  if (!bots?.length)
    return false
  const candidates = identities
    .map(value => value?.trim().toLowerCase() ?? '')
    .filter(Boolean)
  return candidates.some(candidate => bots.some(bot => bot.trim().toLowerCase() === candidate))
}

export function enabledAutoAcceptRules(rules: readonly AutoAcceptRule[]): AutoAcceptRule[] {
  return rules.filter(rule => rule.enabled)
}

export function resolveAutoAcceptMatches(rules: readonly AutoAcceptRule[], input: readonly AutoAcceptMatchInput[] | undefined): AutoAcceptMatch[] {
  if (input === undefined)
    return []
  if (!Array.isArray(input))
    throw new Error('matchedRules 必须是规则命中列表')
  const matches: AutoAcceptMatch[] = []
  const seen = new Set<string>()
  for (const raw of input) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      throw new Error('matchedRules 的每一项都必须包含 ruleId 与 reason')
    const ruleId = typeof raw.ruleId === 'string' ? raw.ruleId.trim() : ''
    const reason = typeof raw.reason === 'string' ? raw.reason.trim() : ''
    if (!ruleId)
      throw new Error('matchedRules 缺少 ruleId')
    if (!reason || reason.length > 1000)
      throw new Error(`规则 ${ruleId} 缺少命中理由或理由超过 1000 字`)
    if (seen.has(ruleId))
      throw new Error(`规则 ${ruleId} 重复记录`)
    seen.add(ruleId)
    const rule = rules.find(item => item.id === ruleId)
    if (!rule)
      throw new Error(`命中规则不存在：${ruleId}`)
    if (!rule.enabled)
      throw new Error(`规则未启用，不能作为自动接单依据：${rule.name}`)
    matches.push({ rule, reason })
  }
  return matches
}
