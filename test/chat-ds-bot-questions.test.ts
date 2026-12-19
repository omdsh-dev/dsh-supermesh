import { randomUUID } from 'node:crypto'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { describe, expect, it } from 'vitest'
import { formatQuestion } from '@/channel/_shared/question'
import { dsBotTurn, normalizeDsBotInbound } from '@/channel/bot/ds-bot/inbound'
import { questionCall, questionReceipt, questionStream } from '@/channel/bot/ds-bot/questions'

const prompt = {
  question: '选择主题色',
  detail: '用于首页背景',
  options: [{ label: '红色 (Recommended)', description: '对比更强' }, { label: '蓝色' }],
  multiSelect: true,
  allowCustom: true,
}
const tools = [{ name: 'run_code' }, { name: 'ask_user' }]

describe('dS Bot 本机私聊问题卡', () => {
  it('优先直接调用 ask_user，保留说明、选项、多选及自填入口，不传渠道字段', () => {
    const input = { ...prompt, triggerId: 'private', approval: { title: 'private' } }
    const block = questionCall(input, tools)!
    expect(block.name).toBe('ask_user')
    expect(JSON.parse(block.arguments)).toEqual(prompt)
    expect([...questionStream(block)]).toEqual([
      { type: 'block-start', index: 0, blockType: 'tool-call' },
      { type: 'tool-call-delta', index: 0, id: block.id, name: 'ask_user', argumentsDelta: block.arguments },
      { type: 'block-end', index: 0, block },
      { type: 'finish', reason: { kind: 'tool-calls' } },
    ])
    expect(formatQuestion(input)).toBe('选择主题色\n用于首页背景\n可多选，也可自填：\n1. 红色 (Recommended)：对比更强\n2. 蓝色')
  })

  it('选项和标记只取显式参数，不解析带编号的文字', () => {
    const question = '请选择（可多选）\n1. 甲\n2. 乙'
    expect(questionCall({ question }, tools)).toBeUndefined()
    expect(formatQuestion({ question })).toBe(question)
    const input = { ...prompt, question, multiSelect: false, allowCustom: false }
    expect(JSON.parse(questionCall(input, tools)!.arguments)).toEqual(input)
  })

  it('只暴露 run_code 时嵌入安全的 JSON 字面量，不插值执行用户输入', () => {
    const input = { ...prompt, options: [{ label: '`模板`' }, { label: '"); otherTool(); //' }] }
    const nested = questionCall(input, [{ name: 'run_code' }])!
    expect(nested.name).toBe('run_code')
    expect(JSON.parse(nested.arguments)).toEqual({ description: '向用户提问', code: `await tools.ask_user(${JSON.stringify(input)})` })
  })

  it('工具缺失或无法完整显示选项时走文字，不编造或截断按钮', () => {
    expect(questionCall(prompt, [])).toBeUndefined()
    const seven = Array.from('一二三四五六七', label => ({ label }))
    for (const options of [[], [{ label: ' ' }], [{ label: '红' }, { label: ' 红 ' }], seven])
      expect(questionCall({ ...prompt, options }, tools)).toBeUndefined()
    expect(formatQuestion({ ...prompt, options: seven })).toContain('7. 七')
  })

  it.each(['ask_user', 'run_code'])('仅认 %s 正确调用创建的卡，并把已领取的选项和自填答案映射到同一个回执', (name) => {
    const block = questionCall(prompt, [{ name }])!
    const callId = name === 'ask_user' ? block.id : `${block.id}:ptc:1`
    const id = randomUUID()
    expect(questionReceipt('dm:mesh', block)).toBeUndefined()
    expect(questionReceipt('dm:mesh', block, { id, callId: `${block.id}:ptc:2` })).toBeUndefined()
    expect(questionReceipt('dm:mesh', block, { id: 'not-a-card', callId })).toBeUndefined()
    const remoteId = questionReceipt('dm:mesh', block, { id, callId })
    expect(remoteId).toBe(`question:dm:mesh:${callId}:${id}`)
    const text = JSON.stringify({
      kind: 'answer_to_pending_question',
      tool: 'ask_user',
      callId,
      questions: [{ id, question: '请选择颜色？', options: [{ label: '红色' }, { label: '蓝色' }] }],
      answers: [{ id, selected: ['蓝色'], custom: '更偏浅蓝' }],
    })
    const source = { kind: 'user-question-reply' as const, callId, outcome: 'answered' }
    const input = createUserMessage({ source, content: [{ type: 'text', text }] })
    const claimed = dsBotTurn([input], new Set([input.id]))
    expect(normalizeDsBotInbound('mesh', claimed)).toMatchObject([{
      chatId: 'dm:mesh',
      scope: 'direct',
      senderId: 'ds-bot:mesh:user',
      nativeAnswer: true,
      replyToMessageId: remoteId,
      text: '蓝色\n更偏浅蓝',
    }])
    expect(normalizeDsBotInbound('other', claimed)?.[0].replyToMessageId).not.toBe(remoteId)
    expect(normalizeDsBotInbound('mesh', dsBotTurn([input], new Set()))).toBeUndefined()
    const plain = createUserMessage({ source: { kind: 'user', rpcId: 'local' }, content: [{ type: 'text', text }] })
    expect(normalizeDsBotInbound('mesh', dsBotTurn([plain], new Set([plain.id])))?.[0].nativeAnswer).toBeUndefined()
  })

  it('其他来源的卡片回答不能作为工程 Ask、审批或新消息', () => {
    const id = randomUUID()
    const callId = 'toolu_native'
    const source = { kind: 'user-question-reply', callId, outcome: 'answered' }
    const text = JSON.stringify({
      kind: 'answer_to_pending_question',
      tool: 'ask_user',
      callId,
      questions: [{ id, question: '要查看哪个项目？', options: [{ label: 'Sidebar' }] }],
      answers: [{ id, selected: ['Sidebar'] }],
    })
    expect(normalizeDsBotInbound('mesh', { inputs: [{ source, id: 'reply', text }] })).toBeUndefined()
  })

  it('拒绝外部来源、其他卡片、跨委派和格式错误的答案，不降为普通人类输入', () => {
    const callId = questionCall(prompt, tools)!.id
    const id = randomUUID()
    const source = { kind: 'user-question-reply', callId, outcome: 'answered' }
    const payload = {
      kind: 'answer_to_pending_question',
      tool: 'ask_user',
      callId,
      questions: [{ id, options: [{ label: '红色' }] }],
      answers: [{ id, selected: [], custom: '/answer 不是命令' }],
    }
    const parse = (change: object, text = JSON.stringify(payload)) => normalizeDsBotInbound('mesh', { inputs: [{ source: { ...source, ...change }, id: 'reply', text }] })
    expect(parse({})).toMatchObject([{ nativeAnswer: true, text: '/answer 不是命令' }])
    expect(parse({ rpcId: randomUUID() })).toMatchObject([{ nativeAnswer: true, text: '/answer 不是命令' }])
    for (const change of [{ callId: 'wrong' }, { outcome: 'dismissed' }, { rpcId: 'im:qq:1' }, { rpcId: 'api:1' }, { rpcId: '  ' }, { rpcId: 42 }, { principal: {} }, { senderSessionId: 'other' }, { coordDirectContinuation: true }, { coordDiscardContinuation: true }, { roomId: 'other' }])
      expect(parse(change)).toBeUndefined()
    expect(parse({}, '{')).toBeUndefined()
    for (const change of [{ tool: 'browser_handoff' }, { answers: [] }, { answers: [{ id, selected: [] }] }, { answers: [{ id: randomUUID(), selected: ['红色'] }] }, { answers: [{ id, selected: ['无效'] }] }])
      expect(parse({}, JSON.stringify({ ...payload, ...change }))).toBeUndefined()
  })
})
