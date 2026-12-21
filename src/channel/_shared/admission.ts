import type { InferredMode, TriggerStrength } from '@/types/admission'

export interface AdmissionInput {
  /** 我们自己账号发的消息默认不产生触发；自己新开的 issue 是例外，会以 self 强度回到主编排。 */
  self: boolean
  human: boolean
  historical: boolean
  subscribed: boolean
  admin: boolean
  mentioned: boolean
  mentionedOthers: boolean
  kind: string
  /** 这条话题是不是 issue：只有自己开的 issue 才算主编排自己的活。 */
  issue: boolean
  ignored: boolean
  inferred: InferredMode
}

type Admission = { strength: TriggerStrength } | { reason: string }

/**
 * 准入只回答「这条消息能不能进流程」，强度回答「它算不算开工请求」。
 * 订阅话题上的消息按官方语义绕过准入：不查 @、不查发送者、不受 inferred 档位影响，只排除我们自己发的那条。
 * 没 @ bot 的消息最多是 inferred 候选，只有管理员点名或已订阅话题上的跟进才是 explicit。
 * 自己新开的 issue 是 self：只说明这是自己在别的仓库开的活，不表示有人批准过。
 */
export function channelTriggerStrength(input: AdmissionInput): TriggerStrength | null {
  const outcome = evaluate(input)
  return 'strength' in outcome ? outcome.strength : null
}

/** 被准入拒绝的原因码，用于把「消息被静默丢弃」变成可诊断的痕迹。 */
export function channelTriggerRejection(input: AdmissionInput): string | null {
  const outcome = evaluate(input)
  return 'reason' in outcome ? outcome.reason : null
}

function evaluate(input: AdmissionInput): Admission {
  // self 必须排在 subscribed 之前：订阅只放行别人的跟进，不能把自己发的消息漏进来。
  if (input.self)
    return input.kind === 'open' && input.issue && !input.subscribed ? { strength: 'self' } : { reason: 'self_actor' }
  if (input.kind === 'comment' && input.human && input.mentionedOthers && !input.mentioned)
    return { reason: 'addressed_elsewhere' }
  if (input.subscribed)
    return { strength: input.human && input.admin ? 'explicit' : 'inferred' }
  if (!input.human)
    return { reason: 'bot_actor' }
  if (input.historical)
    return { reason: 'historical' }
  if (!input.admin)
    return { reason: 'not_administrator' }
  if (input.ignored && !input.mentioned)
    return { reason: 'ignored_thread' }
  if (input.mentioned)
    return { strength: 'explicit' }
  return input.kind === 'open' && input.inferred !== 'off' ? { strength: 'inferred' } : { reason: 'not_mentioned' }
}

/** 已投递的触发按当前事实判强度，供收件箱与建票闸使用；机器人不授予开工权限，只有自己新开的 issue 例外（self）。 */
export function triggerStrengthOf(input: { self: boolean, kind: string, issue: boolean, human: boolean, mentioned: boolean, subscribed: boolean, admin: boolean }): TriggerStrength {
  if (input.self)
    return input.kind === 'open' && input.issue && !input.subscribed ? 'self' : 'inferred'
  return input.human && input.admin && (input.mentioned || input.subscribed) ? 'explicit' : 'inferred'
}

/**
 * 建票闸挑触发：先按发生时间，同一时刻优先真正点名的那条。
 * issue 正文和它的评论可能落在同一秒，不点名的那条不是开工请求。
 */
export function latestTrigger<T extends { id: string, at: string, human: number, mentioned: number }>(rows: T[]): T | undefined {
  const human = rows.filter(row => row.human === 1)
  return [...(human.length ? human : rows)].sort((left, right) =>
    right.at.localeCompare(left.at) || right.mentioned - left.mentioned || right.id.localeCompare(left.id))[0]
}

/**
 * 建票闸：没有触发来源（人工建票）放行，inferred 候选只有 auto 模式才允许开票；
 * self 是自己开的活，不等于 explicit，也不受 inferred 档位限制。
 * authorized 表示调用方带来了经数据校验的管理员开工指令，按 explicit 处理。
 */
export function ticketAllowed(strength: TriggerStrength | undefined, inferred: InferredMode, authorized = false): boolean {
  if (authorized)
    return true
  return strength !== 'inferred' || inferred === 'auto'
}

/**
 * authorizedBy 只在「当前闸门本来会拒绝」时才需要校验：
 * explicit、self、inferred=auto 与无触发本来就放行，多传的名字直接忽略，不能让建票失败。
 */
export function ticketAuthorizationRequired(strength: TriggerStrength | undefined, inferred: InferredMode): boolean {
  return strength !== undefined && !ticketAllowed(strength, inferred)
}

/**
 * 进流程不等于被点名。没 @ bot 的消息只是时间线记录：可以分诊，但不建票、不派工、也不在渠道上发言。
 * 只有明确 @、或者这条话题已经被票订阅（人在跟进已有任务）且没有只 @ 其他人，才算在跟 bot 说话。
 */
export function addressedToBot(input: { mentioned: boolean, subscribed: boolean, mentionedOthers?: boolean }): boolean {
  return input.mentioned || (input.subscribed && !input.mentionedOthers)
}
