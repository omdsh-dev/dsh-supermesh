import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'

export class ChiefModel extends LlmAdapter {
  scripts = new Map()
  rooms = new Map()

  async listModels(provider) {
    return [{ provider, id: 'chief', name: 'Chief' }]
  }

  plan(room, ...steps) {
    assert.equal(this.scripts.get(room.id)?.length ?? 0, 0)
    this.scripts.set(room.id, steps)
  }

  async* stream(options) {
    options.signal?.throwIfAborted()
    const step = this.scripts.get(this.rooms.get(options.sessionId))?.shift()
    if (!step?.goal) {
      const text = step?.text ?? '收到。'
      if (step?.expected)
        assert.ok(options.messages.some(message => message.role === 'user' && JSON.stringify(message.content).includes(step.expected)), `Chief 未收到 ${step.expected}`)
      yield { type: 'block-start', index: 0, blockType: 'text' }
      yield { type: 'text-delta', index: 0, text }
      yield { type: 'block-end', index: 0, block: { type: 'text', text } }
      yield { type: 'finish', reason: { kind: 'stop' } }
      return
    }
    const ptc = options.tools.some(tool => tool.name === 'run_code')
    const args = { to: 'Mesh Atlas', goal: step.goal }
    const block = {
      type: 'tool-call',
      id: `toolu_${randomUUID().replaceAll('-', '')}`,
      name: ptc ? 'run_code' : 'delegate_work',
      arguments: JSON.stringify(ptc ? { description: '委派 Mesh', code: `inspect(await tools.delegate_work(${JSON.stringify(args)}))` } : args),
    }
    yield { type: 'block-start', index: 0, blockType: 'tool-call' }
    yield { type: 'tool-call-delta', index: 0, id: block.id, name: block.name, argumentsDelta: block.arguments }
    yield { type: 'block-end', index: 0, block }
    yield { type: 'finish', reason: { kind: 'tool-calls' } }
  }
}
