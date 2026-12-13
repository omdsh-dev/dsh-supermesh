export const questionReplyHint = '有多个问题时，请用「关于“问题关键词”：你的回答」。'

export function resolveQuestionReply<T extends { message: string }>(text: string, pending: readonly T[]): { ask: T, answer: string } | undefined {
  let answer = text.trim()
  let matches = pending
  if (/^关于\s*[“"「]/u.test(answer)) {
    const match = /^关于\s*(?:“([^”]+)”|"([^"]+)"|「([^」]+)」)\s*[:：]([\s\S]+)$/u.exec(answer)
    const keyword = (match?.[1] ?? match?.[2] ?? match?.[3])?.trim().toLowerCase()
    if (!match || !keyword)
      return
    matches = pending.filter(ask => ask.message.toLowerCase().includes(keyword))
    answer = match[4]!.trim()
  }
  if (answer && matches.length === 1)
    return { ask: matches[0]!, answer }
}

/** 逐行产出回答候选，跳过围栏代码块里的内容。 */
export function* answerLines(body: string): Generator<string> {
  let fenced = false
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*~{3}|^\s*```/.test(line)) {
      fenced = !fenced
      continue
    }
    if (fenced)
      continue
    yield line
  }
}
