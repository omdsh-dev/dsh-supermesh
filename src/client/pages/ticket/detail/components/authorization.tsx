import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { postApiSupermeshTicketIdAuthorization } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { parseAuthorizationScope, summarizeAuthorization } from '@/utils/authorization'

type AuthorizationRow = GetApiSupermeshTicketidResponse['authorizations'][number]

const BASIS_KEYS: Record<string, DshSupermeshKey> = {
  admin_mention: 'authorizationBasisAdminMention',
  subscribed_follow: 'authorizationBasisSubscribedFollow',
  admission: 'authorizationBasisAdmission',
  inferred: 'authorizationBasisInferred',
  approval: 'authorizationBasisApproval',
  self: 'authorizationBasisSelf',
  manual: 'authorizationBasisManual',
}

const REASON_KEYS: Record<string, DshSupermeshKey> = {
  administrator_removed: 'authorizationReasonAdministratorRemoved',
  admission_revoked: 'authorizationReasonAdmissionRevoked',
  permission_denied: 'authorizationReasonPermissionDenied',
  group_disabled: 'authorizationReasonGroupDisabled',
  inference_disabled: 'authorizationReasonInferenceDisabled',
  approval_invalid: 'authorizationReasonApprovalInvalid',
  trigger_missing: 'authorizationReasonTriggerMissing',
  actor_mismatch: 'authorizationReasonActorMismatch',
  source_unlinked: 'authorizationReasonSourceUnlinked',
}

function formatTime(value: string | null): string {
  if (!value)
    return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function Authorization({ ticketId, authorizations, closed }: {
  ticketId: string
  authorizations: AuthorizationRow[]
  closed: boolean
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [failed, setFailed] = useState(false)
  const summary = summarizeAuthorization(authorizations)
  const confirm = useMutation({
    mutationFn: () => postApiSupermeshTicketIdAuthorization({ id: ticketId }, { confirm: true }),
    onMutate: () => setFailed(false),
    onError: () => setFailed(true),
    onSettled: () => client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) }),
  })
  const basisLabel = (basis: string): string => {
    const key = BASIS_KEYS[basis]
    return key ? t(key) : basis
  }
  const reasonLabel = (reason: string | null): string => {
    const key = reason ? REASON_KEYS[reason] : undefined
    return key ? t(key) : t('authorizationReasonUnknown')
  }
  const current = summary.current
  const scope = current ? parseAuthorizationScope(current.scope) : null
  const stateLabel = summary.state === 'allowed'
    ? t('authorizationStateAllowed')
    : summary.state === 'denied' ? t('authorizationStateDenied') : t('authorizationStatePending')
  return (
    <Section title={t('authorizationTitle')}>
      {!current
        ? <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('authorizationEmpty')}</p>
        : (
            <>
              {summary.state === 'denied' && (
                <div role="alert" className="flex flex-col gap-2 rounded-xl border border-(--dsw-alias-state-error-primary) px-4 py-3 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
                  <span className="font-medium">{t('authorizationDeniedTitle')}</span>
                  <span>{reasonLabel(summary.reason)}</span>
                  <span className="text-(--dsw-alias-label-secondary)">{t('authorizationReconfirmHelp')}</span>
                  {!closed && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="outline" disabled={confirm.isPending} onClick={() => confirm.mutate()}>
                        {t(confirm.isPending ? 'authorizationReconfirming' : 'authorizationReconfirm')}
                      </Button>
                      {failed && <span role="alert">{t('authorizationReconfirmFailed')}</span>}
                    </div>
                  )}
                </div>
              )}
              <dl className="m-0 grid gap-2 text-xs leading-5 @min-[520px]:grid-cols-2">
                <div>
                  <dt className="text-(--dsw-alias-label-tertiary)">{t('authorizationBasis')}</dt>
                  <dd className="m-0 mt-0.5">{basisLabel(current.basis)}</dd>
                </div>
                <div>
                  <dt className="text-(--dsw-alias-label-tertiary)">{t('authorizationActor')}</dt>
                  <dd className="m-0 mt-0.5 [overflow-wrap:anywhere]">
                    {current.actorName ?? t('authorizationActorUnknown')}
                    {current.actorId && current.actorId !== current.actorName ? ` (${current.actorId})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-(--dsw-alias-label-tertiary)">{t('authorizationSource')}</dt>
                  <dd className="m-0 mt-0.5 [overflow-wrap:anywhere]">
                    {current.channelId}
                    {current.triggerId ? ` · ${current.triggerId}` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-(--dsw-alias-label-tertiary)">{t('authorizationScope')}</dt>
                  <dd className="m-0 mt-0.5 [overflow-wrap:anywhere]">{scope ? `${scope.projectId}${scope.chatId ? ` · ${scope.chatId}` : ''} · ${t('authorizationThreadCount', { count: scope.threadIds.length })}` : current.scope}</dd>
                </div>
                <div>
                  <dt className="text-(--dsw-alias-label-tertiary)">{t('authorizationLatestRecheck')}</dt>
                  <dd className="m-0 mt-0.5">
                    <span>{stateLabel}</span>
                    {summary.latestRecheck && <span className="text-(--dsw-alias-label-tertiary)">{` · ${formatTime(summary.latestRecheck.recheckedAt ?? summary.latestRecheck.createdAt)}`}</span>}
                  </dd>
                </div>
                <div>
                  <dt className="text-(--dsw-alias-label-tertiary)">{t('authorizationDigest')}</dt>
                  <dd className="m-0 mt-0.5 font-mono text-[11px] text-(--dsw-alias-label-secondary)" title={current.policyDigest}>{current.policyDigest.slice(0, 16)}</dd>
                </div>
              </dl>
              {summary.state === 'allowed' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-(--dsw-alias-label-secondary)">{t('authorizationAllowedHelp')}</span>
                  {!closed && (
                    <Button size="sm" variant="outline" disabled={confirm.isPending} onClick={() => confirm.mutate()}>
                      {t(confirm.isPending ? 'authorizationReconfirming' : 'authorizationReconfirm')}
                    </Button>
                  )}
                  {failed && <span role="alert" className="text-xs text-(--dsw-alias-state-error-primary)">{t('authorizationReconfirmFailed')}</span>}
                </div>
              )}
            </>
          )}
      {summary.history.length > 0 && (
        <details className="min-w-0" open={summary.state !== 'pending' && summary.state === 'denied'}>
          <summary className="cursor-pointer text-xs text-(--dsw-alias-label-secondary)">{t('authorizationHistory', { count: summary.history.length })}</summary>
          <ol className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
            {[...summary.history].reverse().map((row) => {
              const isRecheck = row.recheckResult !== null
              const denied = row.recheckResult === 'denied'
              return (
                <li key={row.id} className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px] leading-5 text-(--dsw-alias-label-secondary)">
                  <time dateTime={row.createdAt} className="shrink-0 tabular-nums text-(--dsw-alias-label-tertiary)">{formatTime(isRecheck ? row.recheckedAt ?? row.createdAt : row.createdAt)}</time>
                  <span className={denied ? 'text-(--dsw-alias-state-error-primary)' : undefined}>
                    {isRecheck
                      ? `${t('authorizationRecheckEvent')} · ${denied ? t('authorizationStateDenied') : t('authorizationStateAllowed')}${denied ? ` · ${reasonLabel(row.recheckReason)}` : ''}`
                      : `${t('authorizationGrantEvent')} · ${basisLabel(row.basis)}${row.actorName ? ` · ${row.actorName}` : ''}`}
                  </span>
                  <span className="font-mono text-[10px] text-(--dsw-alias-label-tertiary)" title={row.policyDigest}>{row.policyDigest.slice(0, 8)}</span>
                </li>
              )
            })}
          </ol>
        </details>
      )}
    </Section>
  )
}
