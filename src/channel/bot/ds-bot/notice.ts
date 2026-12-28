import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-llm/types'
import type { DsBotHost } from './driver.types'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { ChannelError } from '@/channel/_shared/error'

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    bot: {
      kind: 'bot'
      form: 'relay'
      role: 'post' | 'request' | 'room'
      senderName?: string
      senderSessionId?: string
      exchangeId?: string
    }
  }
}

const notices = new Map<string, { sessionId: string, commit: () => void }>()

export function registerDirectNotices(ctx: Context) {
  // DS Bot 只在轮次内显示 post；在模型步骤之前提交气泡，结束该轮而不发起推理。
  ctx.on('agent/pre-step', async ({ agent, messages }, next) => {
    const notice = messages.length === 1 && notices.get(messages[0]!.id)
    if (!notice || notice.sessionId !== agent.session.id)
      return next()
    notice.commit()
    return { kind: 'reject' }
  }, { prepend: true })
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
    const agent = await rt.resolveAgent(sessionId)
    const { session } = agent
    const bot = rt.botOf(botId)
    signal?.throwIfAborted()
    if (!bot || session.id !== sessionId || rt.chatOf(botId) !== sessionId || !revalidate())
      throw new ChannelError('delivery_superseded')
    const message = createUserMessage({
      source: { kind: 'bot', form: 'relay', role: 'post', senderName: bot.name, senderSessionId: botId, exchangeId },
      content: [{ type: 'text', text: rt.redactSecrets(text) }],
    })
    const receipt = Promise.withResolvers<void>()
    notices.set(message.id, {
      sessionId,
      commit() {
        if (signal?.aborted || !revalidate()) {
          receipt.reject(new ChannelError('delivery_superseded'))
          return
        }
        session.append('user/message', message, { surfaceOp: 'append' })
        receipt.resolve()
      },
    })
    try {
      agent.followup(message)
      const idle = agent.whenIdle().then(() => {
        throw new ChannelError('transport_unknown')
      })
      await Promise.race([receipt.promise, idle])
      await rt.ctx.sessions.flush(session)
      return { remoteId: `post:${exchangeId}` }
    }
    finally {
      notices.delete(message.id)
    }
  })
}
