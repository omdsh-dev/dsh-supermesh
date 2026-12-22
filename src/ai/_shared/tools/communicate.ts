import { defineTool } from '@/ai/_shared/tools/define'
import { isChatChannelId } from '@/channel/chat/registry'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { askWait } from '@/service/ask-wait'
import { chat } from '@/service/chat'
import { inbox } from '@/service/inbox'
import { references } from '@/service/references'
import { session } from '@/service/session'

export const answer = defineTool({
  name: 'answer',
  description: '回答下面升上来的 ask，或由前台接待/主编排代为结案或关闭用户侧待答卡片（传入 dismiss: true 可直接忽略并关闭异常/过期提问卡）。回答后由投递队列送回发起方，Worker 这一轮已结束也会被重新拉起。',
  parameters: {
    askId: {
      type: 'string',
      required: true,
      description: '要回答或关闭的那条 ask 的 Inbox id（支持 i: 短 ID）。',
    },
    text: {
      type: 'string',
      description: '答案正文或关闭原因。普通回答时必填；dismiss=true 时可选。',
    },
    dismiss: {
      type: 'boolean',
      description: 'true 时关闭/忽略用户侧待答提问卡（原地更新飞书卡片并级联收口关联 ask），不把正文当作有效答复送回执行层。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：答案已记录并进入投递队列，或待答卡片已关闭。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role === 'worker')
      throw new Error('Worker 没有收件箱')
    const scope = references.scope(identity)
    if (!scope)
      throw new Error('会话身份不完整')
    const refs = await references.load(identity)
    const askId = refs.resolve('i', args.askId)
    const text = (args.text ?? '').trim()
    const target = await db.inbox.findById(askId)
    const now = new Date().toISOString()

    if (args.dismiss) {
      const reason = text || '已由编排关闭/撤回该提问'
      const outcome = await inbox.dismissAskByScope(askId, scope, reason, now)
      if (!outcome)
        throw new Error('提问已处理或已关闭')
      for (const item of [outcome.inbox, ...outcome.related]) {
        if (item.externalMessageId && item.channelId && isChatChannelId(item.channelId)) {
          const channel = chat.getChannel(item.channelId)
          const buildAskClosed = channel?.driver.facets.interactive?.buildAskClosedCard
          if (buildAskClosed && channel?.updateMessage) {
            await channel.updateMessage(
              item.externalMessageId,
              buildAskClosed({ question: item.message, status: 'dismissed', note: reason }),
            ).catch(() => undefined)
          }
        }
      }
      return `dismissed ${refs.short('i', askId)} · cancelled`
    }

    if (
      target
      && target.type === 'user'
      && target.kind === 'ask'
      && isOpenAsk(target)
      && (identity.role === 'reception' || identity.role === 'orchestrator')
      && (!identity.mainAgentId || !target.mainAgentId || target.mainAgentId === identity.mainAgentId)
    ) {
      if (!text)
        throw new Error('回答待答问题时必须提供 text')
      const answered = await inbox.answerAskByUser(askId, text, now)
      if (!answered)
        throw new Error('提问已处理或已关闭')
      if (target.externalMessageId && target.channelId && isChatChannelId(target.channelId)) {
        const channel = chat.getChannel(target.channelId)
        const buildAskClosed = channel?.driver.facets.interactive?.buildAskClosedCard
        if (buildAskClosed && channel?.updateMessage) {
          await channel.updateMessage(
            target.externalMessageId,
            buildAskClosed({ question: target.message, status: 'answered', answer: text, note: '已收口回答' }),
          ).catch(() => undefined)
        }
      }
      await inbox.deliverAnswers()
      return `answered ${refs.short('i', askId)} · done · delivery=queued`
    }

    if (!text)
      throw new Error('回答待答问题时必须提供 text')
    const answered = await db.inbox.answerScoped(askId, text, scope, now)
    if (askWait.resolveAnswered(askId, text)) {
      if (answered.origin === 'worker')
        await db.inbox.finishAnswer(askId, now)
      else
        await db.inbox.settleAnswer(askId, now)
    }
    return `answered ${refs.short('i', askId)} · done · delivery=queued`
  },
})
