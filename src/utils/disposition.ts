const ADMISSION_REASONS: Record<string, string> = {
  self_actor: '我方账号发出的消息不作为外部触发',
  bot_actor: '机器人消息只作上下文，不唤醒代理',
  bot_message: '机器人消息只作上下文，不唤醒代理',
  historical: '早于采集基线的历史消息，已跳过',
  not_administrator: '发送者不在管理员名单中；请由管理员发起，或将其加入管理员名单',
  ignored_thread: '话题已忽略且未重新 @ 提及；如需处理，请重新 @ 提及',
  not_mentioned: '未 @ 提及，只记录为时间线；如需处理，请 @ 提及机器人',
  admission_ignored: '来源准入规则设为忽略，消息不进入流程',
  inference_disabled: '候选自动接单已关闭（off），只保留时间线',
  user_denied: '发送者已被加入黑名单；请调整渠道黑名单后再试',
  user_not_allowed: '发送者不在允许名单中；请由管理员将其加入渠道允许名单',
  group_not_listened: '群聊未开启监听；请在渠道设置中监听该群',
  passive_disabled: '未 @ 提及且未开启群聊旁听；请 @ 提及机器人或开启旁听',
  group_unsupported: '该渠道不支持群聊',
  direct_disabled: '该会话的私聊触发已关闭；请在渠道设置中开启',
  direct_not_mentioned: '私聊未提及机器人',
  empty_message: '消息没有可处理的正文',
  self_message: '机器人自己的消息不触发',
  wrong_thread: '消息不属于当前机器人或会话',
  unmatched_answer: '未匹配到待回答的问题',
  already_answered: '问题已回答，不再重复处理',
  channel_disabled: '渠道未开启监听',
  duplicate_event: '重复事件，不重复处理',
  duplicate_message: '重复消息，不重复处理',
  observer_ignored: '群聊旁听判定为无需处理',
  observer_error: '群聊旁听评估失败，消息已暂存',
  hourly_budget_exceeded: '群聊旁听达到每小时预算，消息已暂存',
  rejected: '未通过来源准入',
}

export function admissionReason(code: string): string {
  return ADMISSION_REASONS[code] ?? '未通过来源准入'
}

export function conciseReason(value: string, fallback: string, maxLength = 160): string {
  const visible = Array.from(value, char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? ' ' : char).join('')
  const normalized = visible
    .replace(/\s+/g, ' ')
    .replace(/([?&](?:access_token|token|secret|password|key)=)[^&\s]+/gi, '$1***')
    .trim()
    .slice(0, maxLength)
  return normalized || fallback
}
