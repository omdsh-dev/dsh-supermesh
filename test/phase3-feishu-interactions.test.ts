import type { ChatDriver, ChatOutboundRequest } from '@/channel/chat'
import type { ChatChannelConfig } from '@/types/chat'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  createChatChannel,
  formatLandedFileLines,
  landChatFiles,
  normalizeChatConfig,
} from '@/channel/chat'
import {
  buildFeishuAskCard,
  buildFeishuCardCallbackResponse,
  buildFeishuRichReplyCard,
  expandFeishuMergeForward,
  FeishuNameCache,
  formatFeishuTextOrPost,
  parseFeishuAskOptions,
  parseFeishuCardAction,
  shouldUseFeishuRichCard,
} from '@/channel/chat/providers/feishu'
import { db } from '@/database'
import { courier } from '@/service/courier'

async function ensureChannelRow(id: string): Promise<void> {
  const existing = await db.channel.findById(id)
  if (!existing) {
    await db.channel.saveConfiguration(id, id, null, true, { commitName: '', commitEmail: '' })
  }
}

describe('phase 3: Feishu interactive cards, reactions, mentions, names & file attachments', () => {
  it('parses structured ask_user options and builds interactive ask option card', () => {
    const question = [
      '这次修复你想走哪个方案？',
      '1. 仅回滚支付超时配置 (推荐)',
      '2. 同步升级 SDK 到 2.4',
      '3. 先加监控日志观察一天',
    ].join('\n')

    const parsed = parseFeishuAskOptions(question)
    expect(parsed.options).toHaveLength(3)
    expect(parsed.options[0]!.recommended).toBe(true)
    expect(parsed.options[0]!.label).toContain('(推荐)')
    expect(parsed.options[1]!.recommended).toBe(false)

    const card = buildFeishuAskCard('ask-123', question)
    expect(card).not.toBeNull()
    const actionBlock = card!.elements?.find(el => el.tag === 'action') as { actions: { type: string, value: { action: string, askId: string, optionText: string } }[] }
    expect(actionBlock.actions).toHaveLength(3)
    expect(actionBlock.actions[0]!.type).toBe('primary')
    expect(actionBlock.actions[0]!.value).toEqual({
      action: 'answer',
      askId: 'ask-123',
      optionText: '仅回滚支付超时配置',
      channelId: 'feishu',
    })

    const described = parseFeishuAskOptions([
      '评审里的待确认项要怎么处理？',
      '单选，也可自填：',
      '1. 用卡片逐条确认 (Recommended)：发送交互卡片，支持点选或补充说明',
      '2. 先只回复结论：暂不收集确认项',
    ].join('\n'))
    expect(described.options.map(option => option.label)).toEqual(['用卡片逐条确认 (推荐)', '先只回复结论'])
    expect(described.options[0]!.value).toBe('用卡片逐条确认：发送交互卡片，支持点选或补充说明')

    const plainCard = buildFeishuAskCard('ask-plain', '请问这个问题在哪个环境复现？')
    expect(plainCard).not.toBeNull()
    const plainActions = plainCard!.elements?.find(el => el.tag === 'action') as { actions: { value: { action: string, askId: string } }[] }
    expect(plainActions.actions).toHaveLength(1)
    expect(plainActions.actions[0]!.value).toMatchObject({ action: 'ask_dismiss', askId: 'ask-plain' })
  })

  it('builds Card 2.0 rich reply with collapsible_panel for long text and mentions', () => {
    expect(shouldUseFeishuRichCard('短消息')).toBe(false)
    expect(shouldUseFeishuRichCard('| a | b |\n| --- | --- |\n| 1 | 2 |')).toBe(true)

    const longBody = `${'第一段核心结论说明问题根因与修复策略。\n'.repeat(20)}\n\n${'详细堆栈与排查记录行内容。\n'.repeat(80)}`
    expect(shouldUseFeishuRichCard(longBody)).toBe(true)

    const card = buildFeishuRichReplyCard(longBody, { mentionUserIds: ['ou_alice', 'ou_bob'] })
    expect(card.schema).toBe('2.0')
    expect(card.body?.elements).toHaveLength(2)
    expect((card.body!.elements[0] as { content: string }).content).toContain('<at id="ou_alice"></at>')
    expect((card.body!.elements[0] as { content: string }).content).toContain('<at id="ou_bob"></at>')
    expect(card.body!.elements[1]).toMatchObject({
      tag: 'collapsible_panel',
      expanded: false,
      header: { title: { content: '▸ 点击展开/收起完整详情' } },
    })
  })

  it('parses answer card callback and builds answered card response', () => {
    const parsed = parseFeishuCardAction({
      header: { event_id: 'evt_card_1' },
      event: {
        operator: { open_id: 'ou_alice', name: 'Alice' },
        context: { open_chat_id: 'oc_1', open_message_id: 'om_card_1' },
        action: {
          value: {
            action: 'answer',
            askId: 'ask-99',
            optionText: '仅回滚支付超时配置',
            channelId: 'feishu',
          },
        },
      },
    })
    expect(parsed).toMatchObject({
      actionId: 'evt_card_1',
      askId: 'ask-99',
      decision: 'answer',
      answerText: '仅回滚支付超时配置',
      senderId: 'ou_alice',
      senderName: 'Alice',
    })

    const response = buildFeishuCardCallbackResponse(parsed!, {
      ok: true,
      status: 'answered',
      answerText: '仅回滚支付超时配置',
      question: '请选择方案',
    })
    expect(response.toast?.type).toBe('success')
    expect(response.card?.data.header?.template).toBe('green')
  })

  it('expands merge_forward items with name cache resolution and supports targeted mentions', () => {
    const cache = new FeishuNameCache()
    cache.set('ou_u1', '王五', 1000)
    expect(cache.get('ou_u1', 2000)).toBe('王五')
    expect(cache.get('ou_u1', 1000 + 25 * 60 * 60_000)).toBeUndefined()

    cache.set('ou_u1', '王五')
    const expanded = expandFeishuMergeForward(
      'om_parent',
      [
        { message_id: 'om_parent', msg_type: 'merge_forward' },
        { message_id: 'om_c1', msg_type: 'text', sender: { id: 'ou_u1' }, body: { content: JSON.stringify({ text: '接口超时了' }) } },
        { message_id: 'om_c2', msg_type: 'text', sender: { id: 'ou_u2' }, body: { content: JSON.stringify({ text: '我来查一下' }) } },
      ],
      id => cache.get(id),
    )
    expect(expanded).toContain('王五: 接口超时了')
    expect(expanded).toContain('ou_u2: 我来查一下')

    const plain = formatFeishuTextOrPost('请看一下进度', ['ou_u1'])
    expect(plain.msgType).toBe('text')
    expect(plain.content.text).toBe('<at user_id="ou_u1"></at> 请看一下进度')

    const md = formatFeishuTextOrPost('**结论**：已修复', ['ou_u1'])
    expect(md.msgType).toBe('post')
    const mdNode = (md.content as { zh_cn: { content: { text: string }[][] } }).zh_cn.content[0]![0]!
    expect(mdNode.text).toContain('<at id="ou_u1"></at>')
  })

  it('lands file attachments with safe UTF-8 text preview for text/log files and skips preview for binary', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'supermesh-phase3-files-'))
    try {
      const logBytes = new TextEncoder().encode('ERROR 2026-12-14 payment timeout\nstack: line 42')
      const binBytes = new Uint8Array([0x00, 0x01, 0x02, 0xFF, 0xFE])

      const landed = await landChatFiles({
        channelId: 'feishu',
        uploadDir: dir,
        attachments: [
          { kind: 'file', fileKey: 'fk_log', fileName: 'error.log', messageId: 'om_1' },
          { kind: 'file', fileKey: 'fk_bin', fileName: 'dump.bin', messageId: 'om_1' },
        ],
        downloadAttachment: async (att) => {
          return att.fileKey === 'fk_log' ? logBytes : binBytes
        },
      })

      expect(landed).toHaveLength(2)
      expect(landed[0]!.originalName).toBe('error.log')
      expect(landed[0]!.textPreview).toContain('payment timeout')
      expect(landed[1]!.originalName).toBe('dump.bin')
      expect(landed[1]!.textPreview).toBeUndefined()

      const formatted = formatLandedFileLines(landed)
      expect(formatted).toContain('[文件附件: error.log')
      expect(formatted).toContain('payment timeout')
      expect(formatted).toContain('[文件附件: dump.bin')
    }
    finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('handles ask card answer interaction and reaction + mentionUserIds lifecycle in chat adapter', async () => {
    await ensureChannelRow('feishu')
    const chatId = `oc_p3_${randomUUID().slice(0, 8)}`
    const addedReactions: { messageId: string, emojiType: string }[] = []
    const removedReactions: { messageId: string, reactionId: string }[] = []
    const sentRequests: ChatOutboundRequest[] = []

    const driver: ChatDriver = {
      id: 'feishu',
      name: '飞书',
      category: 'chat',
      credentialKeys: { appId: 'SUPERMESH_FEISHU_APP_ID', appSecret: 'SUPERMESH_FEISHU_APP_SECRET' },
      facets: {
        group: { supported: true, passiveSupported: true },
        threading: {
          perMessageRoot: true,
          parseRef: refId => refId.startsWith('dm:') ? { scope: 'direct', chatId: refId.slice(3) } : { scope: 'group', chatId: refId.split(':')[0] ?? refId, rootId: refId.includes(':') ? refId.slice(refId.indexOf(':') + 1) : undefined },
          formatDirectRef: chatId => `dm:${chatId}`,
          formatGroupRef: (chatId, rootId) => rootId ? `${chatId}:${rootId}` : chatId,
        },
        mention: { supportsOutboundMention: true },
        quote: {},
        interactive: { kind: 'card', updatable: true },
        reaction: {
          async add(messageId, emojiType) {
            addedReactions.push({ messageId, emojiType })
            return `rx_${messageId}_${emojiType}`
          },
          async remove(messageId, reactionId) {
            removedReactions.push({ messageId, reactionId })
          },
        },
      },
      async probe() {
        return { botId: 'bot-1', botName: 'TestBot' }
      },
      async connect() {
        return { async stop() {} }
      },
      async send(req) {
        sentRequests.push(req)
        return { remoteId: `om_out_${randomUUID()}` }
      },
    }

    const config: ChatChannelConfig = normalizeChatConfig({
      directEnabled: true,
      inboundDebounceSeconds: 0,
      access: { allowUsers: ['ou_admin'], denyUsers: [] },
    })

    const ch = createChatChannel(driver, {
      loadCredentials: async () => ({ appId: 'cli_0123456789abcdef', appSecret: 'sec' }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      targetRole: 'reception',
      wakeInbox: async () => {},
    })

    const msgId = `om_in_${randomUUID()}`
    const inbound = await ch.handleInbound({
      messageId: msgId,
      scope: 'group',
      chatId,
      senderId: 'ou_admin',
      senderName: 'Admin',
      mentionedBot: true,
      text: '帮我查一下订单接口报错',
      createdAt: new Date().toISOString(),
    })
    expect(inbound.action).toBe('triggered')

    // Give fire-and-forget Typing reaction a microtask to settle
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(addedReactions.some(r => r.messageId === msgId && r.emojiType === 'Typing')).toBe(true)

    // Enqueue a reply with reply_meta mentionUserIds and publish it
    const replyRow = await db.inbox.enqueue({
      id: `reply_${randomUUID()}`,
      type: 'user',
      origin: 'reception',
      kind: 'notice',
      triggerId: inbound.triggerId!,
      threadId: inbound.threadId!,
      message: '我已转交后台排查。',
    })
    await courier.record('feishu', 'reply_meta', replyRow.id, { mentionUserIds: ['ou_admin'], cardMode: 'text' })
    const delivery = await ch.publish(replyRow.id)
    expect(delivery.ok).toBe(true)
    expect(sentRequests[0]?.mentionUserIds).toEqual(['ou_admin'])
    expect(sentRequests[0]?.cardMode).toBe('text')

    await new Promise(resolve => setTimeout(resolve, 20))
    expect(removedReactions.some(r => r.messageId === msgId)).toBe(true)

    // Enqueue an ask and answer it via card button interaction
    const askRow = await db.inbox.enqueue({
      id: `ask_${randomUUID()}`,
      type: 'user',
      origin: 'orchestrator',
      kind: 'ask',
      triggerId: inbound.triggerId!,
      threadId: inbound.threadId!,
      message: '请选择方案：\n1. 回滚\n2. 热修复',
    })

    const denied = await ch.handleInteraction({
      askId: askRow.id,
      decision: 'answer',
      answerText: '回滚',
      senderId: 'ou_stranger',
      chatId,
    })
    expect(denied.ok).toBe(false)
    expect(denied.status).toBe('denied')

    const answered = await ch.handleInteraction({
      askId: askRow.id,
      decision: 'answer',
      answerText: '回滚',
      senderId: 'ou_admin',
      senderName: 'Admin',
      chatId,
    })
    expect(answered.ok).toBe(true)
    expect(answered.status).toBe('answered')
    expect(answered.answerText).toBe('回滚')

    const updatedAsk = await db.inbox.findById(askRow.id)
    expect(updatedAsk?.status).toBe('done')
    expect(updatedAsk?.answer).toBe('回滚')

    const duplicate = await ch.handleInteraction({
      askId: askRow.id,
      decision: 'answer',
      answerText: '热修复',
      senderId: 'ou_admin',
      chatId,
    })
    expect(duplicate.ok).toBe(true)
    expect(duplicate.status).toBe('already_decided')

    await ch.stop()
  })
})
