import type { StreamChunk } from '@deepseek-ai/dsh-llm'

// DS Bot 0.4.12 生成的群转发调用带顶层 return，DSH 的脚本模式只允许顶层 await。
function relayArgs(id: string, name: string | undefined, args: string) {
  if (name !== 'run_code' || !/^toolu_relay_[\da-f]{32}$/.test(id))
    return args
  const round = /\((\d+-[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})\)/.exec(args)?.[1]
  if (!round)
    return args
  const description = `Relay the group chat to its Bots (${round})`
  const call = `await tools.group_relay({ roundId: "${round}" })`
  const encode = (code: string) => JSON.stringify({ description, code, timeoutMs: 600_000 })
  return args === encode(`return ${call}`) ? encode(`inspect(${call})`) : args
}

export async function* relayStream(stream: AsyncIterable<StreamChunk>): AsyncGenerator<StreamChunk> {
  for await (const chunk of stream) {
    if (chunk.type === 'tool-call-delta') {
      const argumentsDelta = relayArgs(chunk.id, chunk.name, chunk.argumentsDelta)
      yield argumentsDelta === chunk.argumentsDelta ? chunk : { ...chunk, argumentsDelta }
    }
    else if (chunk.type === 'block-end' && chunk.block.type === 'tool-call') {
      const block = chunk.block
      const args = relayArgs(block.id, block.name, block.arguments)
      yield args === block.arguments ? chunk : { ...chunk, block: { ...block, arguments: args } }
    }
    else {
      yield chunk
    }
  }
}
