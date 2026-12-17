import type { DefineToolOptions, ParameterSchemaSpec, ToolDefinition, ToolRunContext, ValueSchemaSpec } from '@deepseek-ai/dsh-tools'
import { defineTool as dshDefineTool } from '@deepseek-ai/dsh-tools'
import { ChannelError } from '@/channel/_shared/error'

export class ToolError extends Error {
  constructor(readonly code: string, readonly reason: string, readonly next: string) {
    super(`${code} · ${reason} · ${next}`)
    this.name = 'ToolError'
  }
}

export function fail(code: string, reason: string, next: string): never {
  throw new ToolError(code, reason, next)
}

const REASONS: [RegExp, string, string][] = [
  [/短 ID|未知短 ID/, 'invalid_reference', '使用最近一次工具返回的原始短 ID；有歧义、过期或不可见时重新读取来源。'],
  [/仅.*可调用|仅.*可派|仅.*可通知|仅.*可以|无权|不属于当前|没有 Supermesh 身份|没有收件箱|不能读取非本任务|不能将群聊|没有.*权限|只能交回|只能属于/, 'forbidden', '确认当前角色与对象归属，由有权限的角色处理；不要换身份或绕过权限。'],
  [/未启用|已停用|不可用|未配置|未登录|没有.*可用/, 'unavailable', '先由人恢复渠道、项目或服务状态后再试。'],
  [/已经绑定|已有 pending ask|已有.*订阅|已分诊|不能关联自己|不能摘掉触发来源|已经存在|一个 PR 只能/, 'conflict', '先读取最新状态并处理现有归属或进行中的操作，再决定是否重试。'],
  [/已结束|已关闭|已 cancelled|已归档/, 'ended', '核对最新状态与结果；不要重复执行副作用。'],
  [/不存在|找不到|未知/, 'not_found', '核对对象编号或先读取来源；不要猜测 ID。'],
  [/不能为空|必须|不支持|仅支持|不适用|参数|至少需要|请提供|负数|非负|1–100|1–50|不是这个项目仓库|格式/, 'invalid_argument', '按工具参数说明修正后重试。'],
]

function channelNext(error: ChannelError): string {
  if (['transport_unknown', 'delivery_unknown', 'timeout', 'interrupted'].includes(error.code))
    return '结果未知：先核实送达记录或对象状态，不要盲目重发。'
  if (error.retryAfterSeconds !== undefined)
    return `可重试：等待 ${error.retryAfterSeconds} 秒后重试。`
  if (error.code === 'not_logged_in' || error.code === 'channel_disabled')
    return '需要人在设置页恢复渠道登录或启用渠道后再试。'
  if (error.code === 'scope_denied' || error.code === 'invalid_resource')
    return '核对资源地址、权限或参数；无法访问时说明缺少的条件，不要改用其他身份。'
  return '核对渠道状态与参数后再决定是否重试；结果未知时先核实。'
}

function describeError(error: unknown): string {
  if (error instanceof ToolError)
    return error.message
  if (error instanceof ChannelError) {
    const reason = error.hint && error.hint !== error.code ? error.hint : error.code
    return `${error.code} · ${reason} · ${channelNext(error)}`
  }
  const message = error instanceof Error ? error.message : String(error)
  if (/^[a-z][a-z0-9_]+$/.test(message))
    return `${message} · 操作未完成 · 核对当前状态与参数后再决定是否重试；有副作用的操作先核实结果。`
  for (const [pattern, code, next] of REASONS) {
    if (pattern.test(message))
      return `${code} · ${message} · ${next}`
  }
  return `tool_failed · ${message} · 先核对状态、参数和权限；副作用结果未知时先核实，不要盲目重发。`
}

interface AnyToolOptions {
  execute: (args: never, exec: ToolRunContext) => Promise<unknown>
  [key: string]: unknown
}

export const defineTool = ((options: AnyToolOptions): ToolDefinition => {
  const execute = options.execute
  const wrapped = {
    ...options,
    execute: async (args: unknown, exec: ToolRunContext) => {
      try {
        return await execute(args as never, exec)
      }
      catch (error) {
        if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError'))
          throw error
        if (error instanceof Error && error.name === 'ChannelNotObserved')
          throw new Error(`channel_not_observed · ${error.message}`, { cause: error })
        throw new Error(describeError(error), { cause: error })
      }
    },
  } as unknown as DefineToolOptions<ParameterSchemaSpec, ValueSchemaSpec>
  return dshDefineTool(wrapped as never)
}) as unknown as typeof dshDefineTool
