export interface ChannelErrorPlatform {
  /** 平台返回的错误码：业务码优先，没有业务码时用 HTTP 状态。 */
  code?: string
  /** 平台返回的原文，写入失败原因前先脱敏、压空白并截断。 */
  text?: string
}

const MAX_PLATFORM_TEXT = 300
const SECRET_PARAM_RE = /\b(access_token|accessToken|token|secret|app_secret|appSecret|authorization)=([^&\s]+)/gi
/** 去掉终端转义序列与控制字符；换行压成空格，其余空白随后统一收敛。 */
function stripAnsiAndControls(value: string): string {
  let output = ''
  let index = 0
  while (index < value.length) {
    const code = value.charCodeAt(index)
    if (code === 0x1B) {
      index += 1
      if (value[index] === '[') {
        index += 1
        while (index < value.length) {
          const next = value.charCodeAt(index)
          index += 1
          if (next >= 0x40 && next <= 0x7E)
            break
        }
      }
      continue
    }
    if (code === 0x09 || code === 0x0A || code === 0x0D)
      output += ' '
    else if (code >= 0x20 && code !== 0x7F)
      output += value[index]
    index += 1
  }
  return output
}

/** 平台原文要落库、进面板：去掉控制字符与凭据类参数，压平空白并截断，不能把整段响应塞进原因。 */
export function sanitizePlatformText(value: string): string {
  return stripAnsiAndControls(value)
    .replace(SECRET_PARAM_RE, '$1=***')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PLATFORM_TEXT)
}

export class ChannelError extends Error {
  location?: string

  readonly platform?: ChannelErrorPlatform

  readonly cause?: unknown

  /** hint 是给人看的补充说明，不参与失败分类，只随原因码一起显示。 */
  constructor(readonly code: string, readonly retryAfterSeconds?: number, location?: string, readonly hint?: string, platform?: ChannelErrorPlatform, cause?: unknown) {
    super(code)
    this.location = location
    this.platform = platform
    if (cause !== undefined)
      this.cause = cause
  }
}
