import { answerLines, questionReplyHint, resolveQuestionReply } from '@/channel/_shared/answers'
import { escapeRegex } from '@/channel/_shared/primitives'

export function repositoryQuestion(message: string, login: string): string {
  return `${message}\n\n请在本话题评论开头 @${login} 直接回答。${questionReplyHint}`
}

export function repositoryReplies(body: string, login: string): { id?: string, text: string }[] {
  const mention = new RegExp(`^ {0,3}@${escapeRegex(login)}(?=[\\s:：,，]|$)[\\s:：,，]*`, 'i')
  const direct = mention.exec(body)
  const content = direct ? body.slice(direct[0].length).trim() : body
  const replies: { id?: string, text: string }[] = []
  for (const line of answerLines(content)) {
    if (!/^answer(?:[ \t:：]|$)/i.test(line))
      continue
    const rest = line.slice(6).trim()
    const explicit = /^(?:\[([\w:-]+)\]|([\w-]+))\s*[:：]/u.exec(rest)
    if (explicit) {
      replies.push({ id: explicit[1] ?? explicit[2], text: rest.slice(explicit[0].length).trim() })
      continue
    }
    if (!rest.startsWith('['))
      replies.push({ text: rest.replace(/^[:：]/, '').trim() })
  }
  if (!replies.length && direct && content && !/^answer(?:[ \t:：]|$)|^(?:>|```|~~~)/i.test(content))
    replies.push({ text: content })
  return replies.filter(reply => reply.text)
}

export function repositoryAnswers(replies: ReturnType<typeof repositoryReplies>, pending: readonly { id: string, message: string }[]): Map<string, string> {
  const answers = new Map<string, string>()
  const conflicts = new Set<string>()
  for (const reply of replies) {
    const resolved = reply.id
      ? { ask: pending.find(ask => ask.id === reply.id), answer: reply.text }
      : resolveQuestionReply(reply.text, pending)
    if (!resolved?.ask)
      continue
    const id = resolved.ask.id
    if (answers.has(id) && answers.get(id) !== resolved.answer)
      conflicts.add(id)
    answers.set(id, resolved.answer)
  }
  for (const id of conflicts)
    answers.delete(id)
  return answers
}
