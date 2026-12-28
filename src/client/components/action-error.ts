import type { DshSupermeshKey, T } from '@/client/locale'

const CODE_KEYS: Record<string, DshSupermeshKey> = {
  ticket_not_found: 'recoveryErrorNotFound',
  thread_not_found: 'recoveryErrorNotFound',
  trigger_not_found: 'recoveryErrorNotFound',
  worker_not_found: 'recoveryErrorNotFound',
  ticket_closed: 'recoveryErrorTicketClosed',
  ticket_paused: 'recoveryErrorTicketPaused',
  ticket_not_retryable: 'recoveryErrorTicketNotRetryable',
  processing_paused: 'recoveryErrorProcessingPaused',
  trigger_not_reevaluatable: 'recoveryErrorTriggerNotReevaluatable',
}

export function formatActionError(error: unknown, t: T): string {
  const raw = error instanceof Error ? error.message : String(error ?? '')
  const matched = /"message"\s*:\s*"([^"]+)"/.exec(raw)?.[1]
  const code = matched ?? raw.trim()
  if (code.startsWith('authorization_denied'))
    return t('recoveryErrorAuthorizationDenied')
  const key = CODE_KEYS[code]
  if (key)
    return t(key)
  return raw.trim() || t('commonError')
}
