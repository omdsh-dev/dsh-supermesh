import type { StreamChunk, ToolCallBlock } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-llm/types'
import type { UserQuestion } from '@/channel/_shared/question'
import { randomUUID } from 'node:crypto'
import { ToolCallId } from '@deepseek-ai/dsh-llm'

declare module '@deepseek-ai/dsh-llm/types' {
  interface MessageSourceMap {
    'user-question-reply': { kind: 'user-question-reply', callId: string, outcome: string, rpcId?: string }
  }
}

export function questionCall({ question, detail, options, multiSelect, allowCustom }: UserQuestion, tools: readonly { name: string }[]): ToolCallBlock | undefined {
  const direct = tools.some(tool => tool.name === 'ask_user')
  if (!direct && !tools.some(tool => tool.name === 'run_code'))
    return
  if (!options?.length || options.length > 6 || !question.trim())
    return
  const labels = new Set(options.map(option => option.label.trim()))
  if (labels.has('') || labels.size !== options.length)
    return
  const args = JSON.stringify({ question, detail, options, multiSelect, allowCustom })
  return {
    type: 'tool-call',
    id: ToolCallId(`toolu_mesh_${randomUUID().replaceAll('-', '')}`),
    name: direct ? 'ask_user' : 'run_code',
    arguments: direct ? args : JSON.stringify({ description: '向用户提问', code: `await tools.ask_user(${args})` }),
  }
}

export function* questionStream(block: ToolCallBlock): Generator<StreamChunk> {
  yield { type: 'block-start', index: 0, blockType: 'tool-call' }
  yield { type: 'tool-call-delta', index: 0, id: block.id, name: block.name, argumentsDelta: block.arguments }
  yield { type: 'block-end', index: 0, block }
  yield { type: 'finish', reason: { kind: 'tool-calls' } }
}

function questionId(chatId: string, callId: string, id: unknown) {
  if (/^toolu_mesh_[\da-f]{32}(?::ptc:1)?$/.test(callId) && typeof id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id))
    return `question:${chatId}:${callId}:${id}`
}

export function questionReceipt(chatId: string, block: ToolCallBlock, card?: { id: string, callId?: string }) {
  const callId = block.name === 'run_code' ? `${block.id}:ptc:1` : block.id
  if (card?.callId === callId)
    return questionId(chatId, callId, card.id)
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function questionAnswer(chatId: string, source: Record<string, unknown>, text: string) {
  if (source.kind !== 'user-question-reply' || source.outcome !== 'answered' || typeof source.callId !== 'string'
    || (source.rpcId !== undefined && (typeof source.rpcId !== 'string' || !source.rpcId.trim() || /^(?:im|api):/.test(source.rpcId.trim())))
    || source.coordDirectContinuation || source.coordDiscardContinuation) {
    return
  }
  let body: unknown
  try {
    body = JSON.parse(text)
  }
  catch {
    return
  }
  if (!record(body) || body.kind !== 'answer_to_pending_question' || body.tool !== 'ask_user' || body.callId !== source.callId
    || !Array.isArray(body.questions) || body.questions.length !== 1 || !Array.isArray(body.answers) || body.answers.length !== 1) {
    return
  }
  const question: unknown = body.questions[0]
  const answer: unknown = body.answers[0]
  if (!record(question) || !record(answer) || question.id !== answer.id || !Array.isArray(question.options) || !Array.isArray(answer.selected)
    || (answer.custom !== undefined && typeof answer.custom !== 'string')) {
    return
  }
  const replyToMessageId = questionId(chatId, source.callId, question.id)
  const labels = new Set(question.options.map((option: unknown) => record(option) && option.label))
  if (!replyToMessageId || !answer.selected.every(label => typeof label === 'string' && labels.has(label))
    || (answer.selected.length > 1 && question.multiSelect !== true)) {
    return
  }
  const value = [...answer.selected, answer.custom].filter(Boolean).join('\n').trim()
  if (value)
    return { replyToMessageId, text: value, nativeAnswer: true }
}
