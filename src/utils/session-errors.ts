const WRITER_HELD_PATTERN = /is already owned by an active write handle|session\/writer-held/i
const CONTENTION_PATTERN = /is already owned by an active write handle|session\/writer-held|session\/agent-busy|session_busy|agent is busy|runtime_stopping|session_stopped/i

function errorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null)
    return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}

function errorName(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null)
    return undefined
  const name = (error as { name?: unknown }).name
  return typeof name === 'string' ? name : undefined
}

export function sessionErrorMessage(error: unknown): string {
  if (error instanceof Error)
    return error.message
  if (typeof error === 'string')
    return error
  if (typeof error === 'object' && error !== null) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string')
      return message
  }
  return String(error)
}

export function isSessionWriterHeld(error: unknown): boolean {
  const code = errorCode(error)
  if (code === 'session/writer-held')
    return true
  const name = errorName(error)
  if (name === 'SessionAlreadyOwnedError')
    return true
  return WRITER_HELD_PATTERN.test(sessionErrorMessage(error))
}

export function isSessionContentionError(error: unknown): boolean {
  const code = errorCode(error)
  if (code === 'session/writer-held' || code === 'session/agent-busy' || code === 'runtime_stopping')
    return true
  const name = errorName(error)
  if (name === 'SessionAlreadyOwnedError')
    return true
  return CONTENTION_PATTERN.test(sessionErrorMessage(error))
}

export function isSessionContentionMessage(message: string | null | undefined): boolean {
  return typeof message === 'string' && CONTENTION_PATTERN.test(message)
}
