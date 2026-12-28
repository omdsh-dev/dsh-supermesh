import { describe, expect, it } from 'vitest'
import { isSessionContentionError, isSessionContentionMessage, isSessionWriterHeld } from '@/utils/session-errors'

describe('会话争用错误分类', () => {
  it('识别远端 session/writer-held 与底层写句柄占用', () => {
    expect(isSessionWriterHeld(Object.assign(new Error('busy'), { isDSHRemoteError: true, code: 'session/writer-held' }))).toBe(true)
    expect(isSessionWriterHeld(Object.assign(new Error('session "x" is already owned by an active write handle'), { name: 'SessionAlreadyOwnedError' }))).toBe(true)
    expect(isSessionContentionError(new Error('Session b is already owned by an active write handle'))).toBe(true)
    expect(isSessionContentionError(Object.assign(new Error('busy'), { code: 'runtime_stopping' }))).toBe(true)
    expect(isSessionContentionError(Object.assign(new Error('busy'), { isDSHRemoteError: true, code: 'session/agent-busy' }))).toBe(false)
    expect(isSessionContentionError(new Error('invalid_inbox_recipient'))).toBe(false)
  })

  it('识别已落盘的争用失败原因', () => {
    expect(isSessionContentionMessage('session "x" is already owned by an active write handle')).toBe(true)
    expect(isSessionContentionMessage('remote_rejected')).toBe(false)
    expect(isSessionContentionMessage(null)).toBe(false)
  })
})
