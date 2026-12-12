import type { DsBotHost } from './driver.types'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { ChannelError } from '@/channel/_shared/error'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    bot: {
      kind: 'bot'
      form: 'relay'
      role: 'post'
      silent: true
      senderName: string
      senderSessionId: string
      exchangeId: string
    }
  }
}

export async function sendDirectNotice(
  rt: DsBotHost['rt'],
  botId: string,
  text: string,
  signal: AbortSignal | undefined,
  inboxId: string,
  revalidate: () => boolean,
): Promise<{ remoteId: string }> {
  const sessionId = rt.chatOf(botId)
  const exchangeId = `supermesh:notice:${inboxId}`
  return rt.withSessionLease(sessionId, async () => {
    const { session } = await rt.resolveAgent(sessionId)
    const bot = rt.botOf(botId)
    signal?.throwIfAborted()
    if (!bot || session.id !== sessionId || rt.chatOf(botId) !== sessionId || !revalidate())
      throw new ChannelError('delivery_superseded')
    const message = createUserMessage({
      source: { kind: 'bot', form: 'relay', role: 'post', silent: true, senderName: bot.name, senderSessionId: botId, exchangeId },
      content: [{ type: 'text', text: rt.redactSecrets(text) }],
    })
    session.append('user/message', message, { surfaceOp: 'append' })
    await rt.ctx.sessions.flush(session)
    return { remoteId: `post:${exchangeId}` }
  })
}
