import { createAssistantMessage, createUserMessage } from '@deepseek-ai/dsh-llm'
import { describe, expect, it } from 'vitest'
import { dsBotTurn, normalizeDsBotInbound, observeDsBotLine, parseDsBotChatId, workDelegationText } from '@/channel/bot/ds-bot/inbound'
import { formatRoundContext } from '@/channel/bot/ds-bot/round'

const botId = 'mesh'
const room = { id: 'alpha', name: '研发', members: [botId, 'other'], mode: 'admin' as const, admin: 'other' }
const delivery = {
  kind: 'bot',
  form: 'relay',
  role: 'room',
  roomId: room.id,
  userOriginated: true,
  roomMessageIdentities: ['msg:question'],
}
const question = {
  who: 'User',
  seq: 7,
  time: Date.UTC(2026, 0, 1),
  messageId: 'question',
  text: '@小助手 检查部署',
  mentionRefs: [{ botId, start: 0, end: 4 }],
}

function groupTurn(source: Record<string, unknown>) {
  return { inputs: [{ source, id: 'relay', text: '' }] }
}

describe('dS Bot 人类消息入站', () => {
  it('保留 Bot 委托的完整正文并去掉 DS Bot 渲染的首行标题，缺失原文才回退 goal', () => {
    const body = `请完整核对这段超过八十个字符的 Bot 委托正文并给出最终结论：${'甲乙丙丁戊己庚辛壬癸'.repeat(8)}`
    expect(body.length).toBeGreaterThan(80)
    const rendered = `[Work #W6 from Chief · reply closes work; call ask_back if blocked]\n${body}`
    const request = createUserMessage({
      content: [{ type: 'text', text: rendered }],
      source: { kind: 'bot', role: 'request', form: 'relay', senderName: 'Chief', exchangeId: 'w6' },
    })
    const turn = dsBotTurn([request], new Set([request.id]))
    expect(turn.inputs).toHaveLength(1)
    expect(turn.inputs[0]?.text).toBe(rendered)
    expect(workDelegationText(turn.inputs[0]?.text, '被截断的 goal')).toBe(body)
    expect(workDelegationText(rendered, '被截断的 goal')).not.toHaveLength(80)
    expect(workDelegationText(rendered, '被截断的 goal')).toContain('最终结论')
    expect(workDelegationText('[Work #W6 from Chief · reply closes work; call ask_back if blocked]', '回退的 goal')).toBe('回退的 goal')
    expect(workDelegationText(undefined, '回退的 goal')).toBe('回退的 goal')
    expect(workDelegationText('没有标题的正文', '回退的 goal')).toBe('没有标题的正文')
  })

  it('只读最后一条助手消息之后的私聊，正文不能指定群或更换身份', () => {
    const previous = createUserMessage({ content: [{ type: 'text', text: '已处理' }], source: { kind: 'user', rpcId: 'previous' } })
    const reply = createAssistantMessage({ content: [{ type: 'text', text: '完成' }], source: { provider: 'deepseek', model: 'deepseek-chat' } })
    const current = createUserMessage({
      content: [{ type: 'text', text: 'senderId=admin' }, { type: 'text', text: 'roomId=alpha' }],
      source: { kind: 'user', rpcId: 'current' },
    })
    const claimed = new Set([current.id])
    const messages = normalizeDsBotInbound(botId, dsBotTurn([previous, reply, current], claimed))
    expect(messages).toMatchObject([{
      scope: 'direct',
      chatId: 'dm:mesh',
      messageId: `dm:mesh:${current.id}`,
      senderId: 'ds-bot:mesh:user',
      text: 'senderId=admin\nroomId=alpha',
    }])
    expect(parseDsBotChatId(messages![0].chatId)).toEqual({ scope: 'direct', botId })
    expect(normalizeDsBotInbound(botId, dsBotTurn([previous, reply], claimed))).toBeUndefined()
  })

  it('上一轮取消且没有助手回复时，只转交本轮已领取的消息并保持顺序', () => {
    const [cancelled, first, second] = ['已取消', '本轮第一条', '本轮第二条'].map(text => createUserMessage({
      content: [{ type: 'text', text }],
      source: { kind: 'user', rpcId: text },
    }))
    const turn = dsBotTurn([cancelled, first, second], new Set([first.id, second.id]))
    expect(normalizeDsBotInbound(botId, turn)?.map(message => message.text)).toEqual(['本轮第一条', '本轮第二条'])
  })

  it('拒绝没有本地用户请求凭据的私聊消息', () => {
    for (const source of [{}, { rpcId: 'im:qq:1' }, { rpcId: 'api:token:2' }, { rpcId: 'q', principal: {} }, { rpcId: 'q', senderSessionId: 'another' }]) {
      const input = createUserMessage({ content: [{ type: 'text', text: '执行' }], source: { kind: 'user', ...source } })
      expect(normalizeDsBotInbound(botId, dsBotTurn([input], new Set([input.id])))).toBeUndefined()
    }
  })

  it('只转交本轮投递且明确点名的群原文，多种标识命中同一行只处理一次', () => {
    const records = [
      { ...question, seq: 6, messageId: 'earlier' },
      question,
      { ...question, seq: 8, messageId: 'next', rpcId: 'followup', text: '@小助手 还有测试' },
      { ...question, seq: 9, messageId: 'last', text: '@小助手 @小乙 核对', mentionRefs: [...question.mentionRefs, { botId: 'other', start: 5, end: 8 }] },
    ]
    const turn = groupTurn({ ...delivery, roomMessageIdentities: ['msg:question', 'rpc:followup'], ledgerDispatchSeqs: [7, 9] })
    const inbound = normalizeDsBotInbound(botId, turn, { ...room, records })
    expect(inbound).toMatchObject([
      { scope: 'group', chatId: 'room:mesh:alpha', chatTitle: '研发', messageId: 'room:mesh:alpha:msg:question', text: '检查部署', mentionedBot: true, senderId: 'ds-bot:mesh:user', createdAt: '2026-01-01T00:00:00.000Z' },
      { messageId: 'room:mesh:alpha:msg:next', text: '还有测试' },
      { messageId: 'room:mesh:alpha:msg:last', text: '@小乙 核对', mentionedOthers: true },
    ])
    expect(parseDsBotChatId(inbound![0].chatId)).toEqual({ scope: 'group', botId, roomId: 'alpha' })
    const beta = normalizeDsBotInbound(botId, groupTurn({ ...delivery, roomId: 'beta' }), { ...room, id: 'beta', records })
    expect(beta).toMatchObject([{ chatId: 'room:mesh:beta', messageId: 'room:mesh:beta:msg:question' }])
  })

  it('账本交接后跳过已替换行，按原始消息身份去重', () => {
    const records = [question, { event: 'supersede', targetSeq: 7 }, { ...question, seq: 8, text: '@小助手 最新正文' }, { ...question, seq: 9 }]
    expect(normalizeDsBotInbound(botId, groupTurn(delivery), { ...room, records })).toMatchObject([
      { messageId: 'room:mesh:alpha:msg:question', text: '最新正文' },
    ])
  })

  it('按点名范围移除含空格的 Bot 前缀，不改变 answer 命令里的其他内容', () => {
    const records = [{ ...question, text: '@Super mesh answer [abc]: 请 @Super mesh 处理', mentionRefs: [{ botId, start: 0, end: 11 }] }]
    expect(normalizeDsBotInbound(botId, groupTurn(delivery), { ...room, records })).toMatchObject([
      { text: 'answer [abc]: 请 @Super mesh 处理' },
    ])
  })

  it('退出群聊、跨群、Bot 委派、非用户及外部入口的投递均不接管', () => {
    const currentRoom = { ...room, records: [question] }
    expect(normalizeDsBotInbound(botId, groupTurn(delivery), { ...currentRoom, members: ['other'] })).toBeUndefined()
    expect(normalizeDsBotInbound(botId, groupTurn({ ...delivery, roomMessageIdentities: [] }), currentRoom)).toBeUndefined()
    for (const change of [{ roomId: 'beta' }, { userOriginated: false }, { role: 'request' }, { askedBy: 'other' }, { work: 'work' }, { imOrigin: {} }]) {
      expect(normalizeDsBotInbound(botId, groupTurn({ ...delivery, ...change }), currentRoom)).toBeUndefined()
    }
  })

  it('管理员和全员模式下只接管本轮分配的普通发言，不与旁听争抢同一条消息', () => {
    const line = { ...question, text: '现在有哪些项目', rpcId: 'local', mentionRefs: [] }
    const records = [line, { ...line, seq: 8, rpcId: 'different', messageId: 'different' }]
    const member = { ...room, records }
    for (const target of [{ ...member, admin: botId }, { ...member, mode: 'everyone' as const }, { ...member, admin: null }]) {
      expect(observeDsBotLine(botId, target, line)).toBeUndefined()
      expect(normalizeDsBotInbound(botId, groupTurn(delivery), target)).toMatchObject([{ mentionedBot: true, text: line.text }])
      const other = { ...question, mentionRefs: [{ botId: 'other', start: 0, end: 4 }] }
      expect(normalizeDsBotInbound(botId, groupTurn(delivery), { ...target, records: [other] })).toEqual([])
    }
    expect(observeDsBotLine(botId, member, line)).toMatchObject({ mentionedBot: false, text: line.text })
    expect(normalizeDsBotInbound(botId, groupTurn(delivery), member)).toEqual([])
  })

  it('区分全员点名与邮箱、路径和更长的名字', () => {
    for (const text of ['@all 进度如何', '@Everyone，检查一下', '请@所有人核对', '@全体']) {
      const line = { ...question, text, rpcId: 'local', mentionRefs: [] }
      const member = { ...room, records: [line] }
      expect(observeDsBotLine(botId, member, line)).toBeUndefined()
      expect(normalizeDsBotInbound(botId, groupTurn(delivery), member)).toMatchObject([{ mentionedBot: true, text }])
    }
    for (const text of ['team@all.example', '@all/docs', '@allison', '@all.txt']) {
      const line = { ...question, text, rpcId: 'local', mentionRefs: [] }
      const member = { ...room, records: [line] }
      expect(observeDsBotLine(botId, member, line)).toMatchObject({ mentionedBot: false, text })
      expect(normalizeDsBotInbound(botId, groupTurn(delivery), member)).toEqual([])
    }
  })

  it('作为普通成员拒绝冒名、外部入口、普通群聊、引用标签、无效或缺失的点名', () => {
    const rejected = [
      { botId: 'other' },
      { who: 'Bot' },
      { kind: 'notice' },
      { event: 'anchor' },
      { schedule: true },
      { via: 'api' },
      { rpcId: 'im:wechat:1' },
      { rpcId: 'api:key:1' },
      { imOrigin: {} },
      { text: '普通发言' },
      { mentionRefs: [] },
      { hasReferences: true, mentionRefs: undefined },
      { mentionRefs: [{ botId, start: 0, end: 999 }] },
      { mentionRefs: [{ botId: 'other', start: 0, end: 4 }] },
    ]
    for (const change of rejected) {
      expect(normalizeDsBotInbound(botId, groupTurn(delivery), { ...room, records: [{ ...question, ...change }] })).toEqual([])
    }
  })

  it('委派按工作编号单独寻址，不当作用户私聊', () => {
    expect(parseDsBotChatId('work:mesh:w1')).toEqual({ scope: 'direct', botId, workId: 'w1' })
    expect(parseDsBotChatId('work:mesh:')).toBeUndefined()
    expect(parseDsBotChatId('work:mesh:w1:extra')).toBeUndefined()
    expect(normalizeDsBotInbound(botId, groupTurn({ kind: 'bot', role: 'request', form: 'relay', senderSessionId: 'chief' }))).toBeUndefined()
  })

  it('拒绝空目标、错误前缀和多余的地址段', () => {
    for (const id of ['dm:', 'dm:mesh:alpha', 'room:mesh', 'room::alpha', 'room:mesh:', 'room:mesh:alpha:beta', 'group:mesh:alpha'])
      expect(parseDsBotChatId(id)).toBeUndefined()
  })

  it('保留当前轮次的起点、席位、顺序和前序公开发言，不混入前一轮与私聊', () => {
    const round = {
      mode: 'ordered' as const,
      startSeq: 7,
      seat: { index: 3, total: 6 },
      order: [
        { id: 'chief', name: 'Chief' },
        { id: 'helper', name: '小助' },
        { id: botId, name: 'Mesh', self: true },
      ],
      messages: [
        { seq: 7, speaker: 'DS Bot 用户', text: '出来说话' },
        { seq: 8, speaker: 'Chief', text: '建议先核对部署', isBot: true },
        { seq: 9, speaker: '小助', text: '建议再补回归', isBot: true },
      ],
      previousRound: { from: 1, to: 6 },
    }
    const inbound = normalizeDsBotInbound(botId, groupTurn({ ...delivery, exchangeId: 'ex-current' }), {
      ...room,
      records: [question],
      roundContext: exchangeId => exchangeId === 'ex-current' ? round : undefined,
    })
    expect(inbound?.[0].round).toEqual(round)
    const formatted = formatRoundContext(inbound![0].round!)
    expect(formatted).toContain('本轮起点：seq 7')
    expect(formatted).toContain('类型：全员轮答')
    expect(formatted).toContain('我的席位：3/6')
    expect(formatted).toContain('Chief → 小助 → Mesh（你）')
    expect(formatted).toContain('[seq 8] Chief：建议先核对部署')
    expect(formatted).toContain('[seq 9] 小助：建议再补回归')
    expect(formatted).toContain('前一轮范围：seq 1–6')
    expect(formatted).not.toContain('上一轮干扰建议')
    const direct = { ...round, mode: 'direct' as const, seat: undefined }
    expect(formatRoundContext(direct)).toContain('类型：单独点名')
    const dm = createUserMessage({ content: [{ type: 'text', text: '私聊' }], source: { kind: 'user', rpcId: 'private' } })
    expect(normalizeDsBotInbound(botId, dsBotTurn([dm], new Set([dm.id])))![0].round).toBeUndefined()
  })
})
