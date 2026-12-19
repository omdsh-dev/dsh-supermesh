import type { BotRoundContext } from '@/channel/bot/types'

export function formatRoundContext(round: BotRoundContext): string {
  const lines = [
    '[本轮上下文]',
    `本轮起点：seq ${round.startSeq}（更早消息属于前一轮，不列入本轮公开发言）`,
    `类型：${round.mode === 'ordered' ? '全员轮答' : '单独点名'}`,
  ]
  if (round.previousRound)
    lines.push(`前一轮范围：seq ${round.previousRound.from}–${round.previousRound.to}（仅作历史，不属于本轮）`)
  if (round.order.length > 0)
    lines.push(`应答顺序：${round.order.map(item => `${item.name}${item.self ? '（你）' : ''}`).join(' → ')}`)
  lines.push(round.seat ? `我的席位：${round.seat.index}/${round.seat.total}` : '我的席位：单独点名，不按轮答编号')
  lines.push('本轮前序公开发言（按顺序）：')
  if (round.messages.length === 0) {
    lines.push('（暂无）')
  }
  else {
    for (const [index, message] of round.messages.entries())
      lines.push(`${index + 1}. [seq ${message.seq}] ${message.speaker}${message.self ? '（你）' : ''}：${message.text}`)
  }
  return lines.join('\n')
}
