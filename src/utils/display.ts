import type { InboxRow } from '@/database/inbox-roles'

export interface MiddleEllipsisOptions {
  maxLength?: number
  head?: number
  tail?: number
}

export type ParsedThreadTarget
  = | { type: 'forge', repo: string, number: string, kind: 'issue' | 'pull', symbol: '#' | '!' }
    | { type: 'branch_ci', repo: string, branch: string }
    | { type: 'chat', scope: 'group' | 'direct', chatId: string, anchorId?: string }
    | { type: 'raw', value: string }

const HEX32_MENTION_RE = /<@!?[0-9a-f]{32}>/gi
const ROBOT_ID_RE = /^ROBOT\d+\.\d+_/
const HEX32_RE = /^[0-9a-f]{32}$/i
const GIT_SHA_RE = /^[0-9a-f]{40}$/i
const FEISHU_ID_RE = /^(?:oc|ou|om|on|cli)_[a-z0-9]{12,}$/i
const INTERNAL_PREFIX_RE = /^(github|gitlab|qq|feishu|wechat|ds-bot):/i
const OPAQUE_TOKEN_RE = /^(?=.*\d)[\w.-]{28,}$/
const SYNTHETIC_CHAT_TITLE_RE = /^(?:QQ|飞书|微信|DS Bot)\s*(?:群聊|私聊)(?:\s*[：:(（]|$)/i
const GITHUB_URL_RE = /^https?:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(pull|issues)\/([1-9]\d*)(?:[/?#]|$)/i
const GITLAB_URL_RE = /^https?:\/\/[^/\s]+\/(.+?)(?:\/-)?\/(merge_requests|issues)\/([1-9]\d*)(?:[/?#]|$)/i
const GITHUB_COLON_REF_RE = /^([\w.-]+\/[\w.-]+):([1-9]\d*)$/
const FORGE_HASH_REF_RE = /^([\w.-]+\/[\w.-]+)([#!])([1-9]\d*)$/
const GITLAB_REF_RE = /^https?:\/\/[^/\s]+\/(.+?):(issue|pull):([1-9]\d*)$/i
const BRANCH_CI_REF_RE = /^(.+):branch:(.+)$/
const CHAT_SCOPE_REF_RE = /^(group|c2c|dm):(.+)$/i

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function middleEllipsis(value: string, options: number | MiddleEllipsisOptions = 20): string {
  const chars = [...value]
  let maxLength: number
  let head: number
  let tail: number

  if (typeof options === 'number') {
    maxLength = Math.max(0, Math.trunc(options))
    head = Math.ceil((maxLength - 1) * 0.6)
    tail = Math.max(1, maxLength - 1 - head)
  }
  else {
    const hasBoth = options.head !== undefined && options.tail !== undefined
    maxLength = Math.max(0, Math.trunc(options.maxLength ?? (hasBoth ? options.head! + options.tail! + 1 : 20)))
    head = options.head !== undefined ? Math.trunc(options.head) : Math.ceil((maxLength - 1) * 0.6)
    tail = options.tail !== undefined ? Math.trunc(options.tail) : Math.max(1, maxLength - 1 - head)
  }

  if (chars.length <= maxLength)
    return value
  if (maxLength <= 1)
    return chars.slice(0, maxLength).join('')
  if (maxLength <= 3)
    return `${chars.slice(0, maxLength - 1).join('')}…`

  const safeHead = Math.max(1, Math.min(head, maxLength - 2))
  const safeTail = Math.max(1, Math.min(tail, maxLength - 1 - safeHead))
  return `${chars.slice(0, safeHead).join('')}…${chars.slice(-safeTail).join('')}`
}

export function isOpaqueIdentifier(value: string | null | undefined): boolean {
  const trimmed = value?.trim()
  if (!trimmed)
    return false
  return ROBOT_ID_RE.test(trimmed)
    || HEX32_RE.test(trimmed)
    || GIT_SHA_RE.test(trimmed)
    || FEISHU_ID_RE.test(trimmed)
    || INTERNAL_PREFIX_RE.test(trimmed)
    || OPAQUE_TOKEN_RE.test(trimmed)
}

export function stripQqMentions(text: string, extraIds?: readonly (string | undefined)[]): string {
  if (!text)
    return ''
  const extraPatterns = (extraIds ?? [])
    .map(id => id?.trim())
    .filter((id): id is string => Boolean(id))
    .map(id => new RegExp(`<@!?${escapeRegex(id)}>`, 'g'))
  const patterns = [HEX32_MENTION_RE, ...extraPatterns]
  const lines = text.split('\n').map((line) => {
    let next = line
    let touched = false
    for (const pattern of patterns) {
      const replaced = next.replace(pattern, ' ')
      if (replaced !== next) {
        next = replaced
        touched = true
      }
    }
    return touched ? next.replace(/[ \t]{2,}/g, ' ').trim() : line.trimEnd()
  })
  return lines.join('\n').trim()
}

export function sanitizeChatText(text: string): string {
  return stripQqMentions(text)
}

export function sanitizeChatTitle(title: string, fallback = ''): string {
  if (!title)
    return fallback
  const stripped = stripQqMentions(title)
    .replace(/\s+/g, ' ')
    .replace(/^((?:QQ|飞书|微信|DS Bot)\s*(?:群聊|私聊))\s*([：:])\s*/, (_, prefix: string, sep: string) => sep === ':' ? `${prefix}: ` : `${prefix}：`)
    .replace(/^((?:QQ|飞书|微信|DS Bot)\s*(?:群聊|私聊))\s*[：:]\s*$/, '$1')
    .trim()
  return stripped || fallback
}

export function isSyntheticChatTitle(title: string | null | undefined): boolean {
  const trimmed = title?.trim() ?? ''
  return !trimmed || SYNTHETIC_CHAT_TITLE_RE.test(trimmed)
}

export function formatActorDisplay(actorName?: string | null, fallbackId?: string | null): string {
  const name = actorName?.trim() ?? ''
  const id = fallbackId?.trim() ?? ''
  if (name && !isOpaqueIdentifier(name))
    return name
  const raw = name || id
  if (!raw)
    return ''
  return isOpaqueIdentifier(raw) || raw.length > 20
    ? middleEllipsis(raw, { head: 8, tail: 6 })
    : raw
}

export function parseThreadTarget(input: {
  channelId?: string | null
  kind?: string | null
  refId?: string | null
  threadId?: string | null
  url?: string | null
}): ParsedThreadTarget {
  const url = input.url?.trim() ?? ''
  const ghUrl = GITHUB_URL_RE.exec(url)
  if (ghUrl) {
    return {
      type: 'forge',
      repo: ghUrl[1]!,
      kind: ghUrl[2]!.toLowerCase() === 'pull' ? 'pull' : 'issue',
      number: ghUrl[3]!,
      symbol: '#',
    }
  }
  const glUrl = GITLAB_URL_RE.exec(url)
  if (glUrl) {
    const kind = glUrl[2]!.toLowerCase() === 'merge_requests' ? 'pull' : 'issue'
    return {
      type: 'forge',
      repo: glUrl[1]!,
      kind,
      number: glUrl[3]!,
      symbol: kind === 'pull' ? '!' : '#',
    }
  }

  const channel = input.channelId?.trim().toLowerCase()
    ?? (INTERNAL_PREFIX_RE.exec(input.threadId?.trim() ?? '')?.[1]?.toLowerCase() ?? '')
  const rawRef = input.refId?.trim()
    || (input.threadId?.trim()
      ? (channel && input.threadId.trim().toLowerCase().startsWith(`${channel}:`)
          ? input.threadId.trim().slice(channel.length + 1)
          : input.threadId.trim())
      : '')

  const ghRef = GITHUB_COLON_REF_RE.exec(rawRef)
  if (ghRef) {
    return {
      type: 'forge',
      repo: ghRef[1]!,
      number: ghRef[2]!,
      kind: input.kind === 'pull' ? 'pull' : 'issue',
      symbol: '#',
    }
  }

  const hashRef = FORGE_HASH_REF_RE.exec(rawRef)
  if (hashRef) {
    const symbol = hashRef[2] as '#' | '!'
    return {
      type: 'forge',
      repo: hashRef[1]!,
      number: hashRef[3]!,
      kind: symbol === '!' || input.kind === 'pull' ? 'pull' : 'issue',
      symbol,
    }
  }

  const glRef = GITLAB_REF_RE.exec(rawRef)
  if (glRef) {
    const kind = glRef[2]!.toLowerCase() === 'pull' ? 'pull' : 'issue'
    return {
      type: 'forge',
      repo: glRef[1]!,
      kind,
      number: glRef[3]!,
      symbol: kind === 'pull' ? '!' : '#',
    }
  }

  const branchCi = BRANCH_CI_REF_RE.exec(rawRef)
  if (branchCi) {
    return {
      type: 'branch_ci',
      repo: branchCi[1]!,
      branch: branchCi[2]!,
    }
  }

  const chatScope = CHAT_SCOPE_REF_RE.exec(rawRef)
  if (chatScope) {
    const prefix = chatScope[1]!.toLowerCase()
    return {
      type: 'chat',
      scope: prefix === 'group' ? 'group' : 'direct',
      chatId: chatScope[2]!,
    }
  }

  if (input.kind === 'chat' || channel === 'feishu' || channel === 'qq' || channel === 'wechat' || channel === 'ds-bot') {
    const colon = rawRef.indexOf(':')
    if (colon > 0) {
      return {
        type: 'chat',
        scope: 'group',
        chatId: rawRef.slice(0, colon),
        anchorId: rawRef.slice(colon + 1),
      }
    }
    if (rawRef) {
      return {
        type: 'chat',
        scope: 'group',
        chatId: rawRef,
      }
    }
  }

  return { type: 'raw', value: rawRef || input.threadId?.trim() || '' }
}

export function formatThreadShortRef(input: {
  channelId?: string | null
  kind?: string | null
  refId?: string | null
  threadId?: string | null
  url?: string | null
}): string {
  const target = parseThreadTarget(input)
  switch (target.type) {
    case 'forge':
      return `${target.repo}${target.symbol}${target.number}`
    case 'branch_ci':
      return middleEllipsis(`${target.repo}:${target.branch}`, 32)
    case 'chat':
      return middleEllipsis(target.chatId, { head: 8, tail: 7 })
    case 'raw':
      return middleEllipsis(target.value, 28)
  }
}

export function formatPullArtifactTitle(url: string, title: string, threadTitle: string | undefined, ticketTitle: string): string {
  const target = parseThreadTarget({ url })
  if (target.type !== 'forge' || target.kind !== 'pull')
    return title
  const ref = `${target.symbol === '!' ? 'MR' : 'PR'} ${target.symbol}${target.number}`
  const name = [threadTitle, title, ticketTitle]
    .map(item => item?.trim())
    .find(item => item && item !== url && !/^(?:(?:PR|MR|pull request|merge request)\s*)?(?:[#!]?\d+)?$/i.test(item))
  if (!name)
    return ref
  if (name.toLowerCase().includes(ref.toLowerCase()))
    return name
  const number = `${target.symbol}${target.number}`
  return `${ref} ${name.startsWith(number) ? name.slice(number.length).trimStart() : name}`
}

export function formatForgeOutcomeTitle(ticketId: string, outcome: 'merged' | 'closed', url?: string | null): string {
  const target = parseThreadTarget({ url: url ?? null })
  if (target.type === 'forge' && target.kind === 'pull')
    return `${target.symbol === '!' ? 'MR' : 'PR'} ${target.symbol}${target.number} ${outcome} · ${ticketId}`
  return `${ticketId} ${outcome}`
}

export function formatMailboxTitle(message: { title?: string | null, message: string, ticketId?: string | null }): string {
  const title = message.title?.trim() ?? ''
  const legacy = /^(?:PR|MR) (merged|closed)$/i.exec(title)
  if (!legacy)
    return title || message.message
  const outcome = legacy[1]!.toLowerCase() as 'merged' | 'closed'
  const body = message.message.trim()
  const ticketId = message.ticketId?.trim() || /^([A-Z][\w-]*-\d+)\b/i.exec(body)?.[1] || ''
  const url = /\bhttps?:\/\/\S+/u.exec(body)?.[0]
  if (ticketId)
    return formatForgeOutcomeTitle(ticketId, outcome, url)
  if (url) {
    const target = parseThreadTarget({ url })
    if (target.type === 'forge' && target.kind === 'pull')
      return `${target.symbol === '!' ? 'MR' : 'PR'} ${target.symbol}${target.number} ${outcome}`
  }
  return body || title
}

const CHANNEL_LABELS: Record<string, string> = { 'qq': 'QQ', 'feishu': '飞书', 'wechat': '微信', 'ds-bot': 'DS Bot', 'github': 'GitHub', 'gitlab': 'GitLab' }

export function formatChannelName(channelId: string): string {
  return CHANNEL_LABELS[channelId] ?? channelId
}

const DELIVERY_CODE_NAMES = new Set(['interrupted', 'forbidden', 'remote_rejected', 'rate_limited', 'not_found', 'not_logged_in', 'transport_unknown', 'unknown_repository', 'gone'])
const QQ_GROUP_ACTIVE_MESSAGE = '请群主在 QQ 群机器人资料卡中打开「机器人主动在群聊内发言」开关'

function shortenOpaqueIdentifiers(text: string): string {
  return text
    .replace(/\b(?:group|c2c|dm|openid):([\w-]{16,})\b/gi, (_, id: string) => middleEllipsis(id, { head: 8, tail: 7 }))
    .replace(/\b[A-F0-9]{24,64}\b/gi, id => middleEllipsis(id, { head: 8, tail: 7 }))
    .replace(/\bROBOT\d+\.\d+_[\w-]+\b/g, id => middleEllipsis(id, { head: 12, tail: 6 }))
}

function deliveryChatName(title: string | null | undefined, chatId: string): string {
  const cleaned = sanitizeChatTitle(title ?? '')
  const name = cleaned
    .replace(/^(?:QQ|飞书|微信|DS Bot|钉钉|企业微信)\s*(?:群聊|私聊)\s*[：:]\s*/i, '')
    .replace(/^(?:QQ|飞书|微信|DS Bot|钉钉|企业微信)\s*(?:群聊|私聊)$/i, '')
    .trim()
  const shortened = shortenOpaqueIdentifiers(name)
  if (!shortened || shortened === chatId || isOpaqueIdentifier(shortened))
    return ''
  return shortened
}

function parseDeliveryPrefix(raw: string): { prefix: string, rest: string, platformCode?: string } {
  const match = /^([a-z]\w*)(?:\(([^)]*)\))?\s*(\[[^\]]+\])?\s*/i.exec(raw)
  if (!match)
    return { prefix: '', rest: raw }
  const code = match[1]!
  if (!code.includes('_') && !DELIVERY_CODE_NAMES.has(code.toLowerCase()))
    return { prefix: '', rest: raw }
  const hint = match[2]
  const bracket = match[3]
  return {
    prefix: `${code}${hint !== undefined ? `(${hint})` : ''}${bracket ?? ''}`,
    rest: raw.slice(match[0].length),
    ...(bracket ? { platformCode: bracket.slice(1, -1) } : {}),
  }
}

export function formatDeliveryError(value: string | null | undefined): string | undefined {
  const raw = value?.trim()
  if (!raw)
    return undefined
  if (/(?:^|\D)40034105(?:\D|$)/.test(raw) || raw.includes('机器人主动在群聊内发言') || raw.includes('群聊主动消息需要群主')) {
    const { prefix, platformCode } = parseDeliveryPrefix(raw)
    const platform = platformCode === '40034105' || /(?:^|\D)40034105(?:\D|$)/.test(raw) ? '40034105' : platformCode
    let head = prefix
    if (platform && !head.includes(platform))
      head = head ? `${head}[${platform}]` : `[${platform}]`
    return `${head || '[40034105]'} ${QQ_GROUP_ACTIVE_MESSAGE}`
  }
  const cleaned = shortenOpaqueIdentifiers(raw
    .replace(/\bAPI Error\b\s*(?:\[[^\]]*\])?\s*[:：]?/gi, ' ')
    .replace(/\[\s*\/v\d+\/[^\]]*\]\s*[:：]?/gi, ' ')
    .replace(/\/v\d+\/[^\s\]，。；;）)]*/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:：·,，;；-]+/, '')
    .trim())
  return cleaned || undefined
}

/** 投递目标的会话描述：失败回报、概览和收件箱都用同一句，别让人再从内部 id 反推是哪个群。 */
export function formatDeliveryTarget(input: { channelId: string, kind: string, refId: string, title?: string | null }): string {
  const channel = formatChannelName(input.channelId)
  if (input.kind === 'chat') {
    const target = parseThreadTarget(input)
    if (target.type === 'chat') {
      const scope = target.scope === 'direct' ? '私聊' : '群聊'
      const name = deliveryChatName(input.title, target.chatId)
      return `${channel} ${scope} · ${name || middleEllipsis(target.chatId, { head: 8, tail: 7 })}`
    }
    return `${channel} 聊天 · ${shortenOpaqueIdentifiers(input.refId)}`
  }
  const scope = input.kind === 'chat'
    ? (/^(?:c2c|dm):/i.test(input.refId) ? '私聊' : '群聊')
    : (input.kind === 'pull' ? 'PR' : input.kind)
  return `${channel} ${scope} ${input.refId}`
}

interface DeliveryViewRow {
  status: InboxRow['status'] | 'stalled'
  deliveryState?: InboxRow['deliveryState']
  deliveryError?: string | null
  nextRetryAt?: string | null
  doneAt?: string | null
}

function legacyStalled(row: DeliveryViewRow): boolean {
  return row.status === 'stalled'
}

function pendingDeliveryFailed(row: DeliveryViewRow): boolean {
  if (row.status !== 'pending')
    return false
  if (row.deliveryState === 'failed')
    return true
  return (row.deliveryState === undefined || row.deliveryState === 'none')
    && Boolean(row.deliveryError)
    && row.deliveryError !== 'publishing'
}

export function isDeliveryRetrying(row: DeliveryViewRow): boolean {
  return !legacyStalled(row) && pendingDeliveryFailed(row) && Boolean(row.nextRetryAt)
}

export function isDeliveryPermanentFailure(row: DeliveryViewRow): boolean {
  if (legacyStalled(row))
    return row.doneAt == null
  return pendingDeliveryFailed(row) && !row.nextRetryAt
}

export function isDeliveryFailed(row: DeliveryViewRow): boolean {
  return isDeliveryRetrying(row) || isDeliveryPermanentFailure(row)
}

export function isBlockedDelivery(row: DeliveryViewRow & { deliveryAcknowledged?: boolean }): boolean {
  return !row.deliveryAcknowledged && row.doneAt == null && isDeliveryFailed(row)
}

export type InboxDisplayStatus = 'pending' | 'done' | 'stalled'

export function inboxDisplayStatus(row: DeliveryViewRow): InboxDisplayStatus {
  if (legacyStalled(row))
    return row.doneAt == null ? 'stalled' : 'done'
  if (row.status === 'pending')
    return isDeliveryPermanentFailure(row) ? 'stalled' : 'pending'
  return 'done'
}
