import type { StreamChunk } from '@deepseek-ai/dsh-llm'
import { ToolCallId } from '@deepseek-ai/dsh-llm'
import { describe, expect, it } from 'vitest'
import { relayStream } from '@/channel/bot/ds-bot/relay'

const round = '1797107982377-9ee88d0e-4bf4-4d74-b2c1-77039a8f14e3'
const call = `await tools.group_relay({ roundId: "${round}" })`
const description = `Relay the group chat to its Bots (${round})`
const args = JSON.stringify({ description, code: `return ${call}`, timeoutMs: 600_000 })
const id = ToolCallId('toolu_relay_1234567890abcdef1234567890abcdef')

async function* frames(argumentsDelta: string, name = 'run_code', toolId = id): AsyncGenerator<StreamChunk> {
  yield { type: 'tool-call-delta', index: 0, id: toolId, name, argumentsDelta }
  yield { type: 'block-end', index: 0, block: { type: 'tool-call', id: toolId, name, arguments: argumentsDelta } }
  yield { type: 'finish', reason: { kind: 'tool-calls' } }
}

describe('dS Bot 旧群脚本转发', () => {
  it('同一轮的增量和最终调用使用相同的顶层 await', async () => {
    const expected = JSON.stringify({ description, code: `inspect(${call})`, timeoutMs: 600_000 })
    expect(await Array.fromAsync(relayStream(frames(args)))).toEqual(await Array.fromAsync(frames(expected)))
  })

  it('不修改其他工具、普通程序、额外代码或不完整的参数', async () => {
    for (const chunks of [frames(args, 'group_relay'), frames(args, 'run_code', ToolCallId('other')), frames(args.replace('return', 'foo(); return')), frames(args.slice(0, -1))]) {
      const input = await Array.fromAsync(chunks)
      const output = await Array.fromAsync(relayStream((async function* () {
        yield* input
      })()))
      output.forEach((chunk, i) => expect(chunk).toBe(input[i]))
      expect(output).toHaveLength(input.length)
    }
  })
})
