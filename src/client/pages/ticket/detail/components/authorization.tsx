import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { postApiSupermeshTicketIdAuthorization } from '@/client/apis'
import { CHANNELS, isChannelKind } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { parseAuthorizationScope, summarizeAuthorization } from '@/utils/authorization'
import { isOpaqueIdentifier } from '@/utils/display'

type AuthorizationRow = GetApiSupermeshTicketidResponse['authorizations'][number]

const BASIS_KEYS: Record<AuthorizationRow['basis'], DshSupermeshKey> = {
  admin_mention: 'authorizationBasisAdminMention',
  subscribed_follow: 'authorizationBasisSubscribedFollow',
  inferred: 'authorizationBasisInferred',
  approval: 'authorizationBasisApproval',
  self: 'authorizationBasisSelf',
  manual: 'authorizationBasisManual',
}

const REASON_KEYS: Record<string, DshSupermeshKey> = {
  administrator_removed: 'authorizationReasonAdministratorRemoved',
  permission_denied: 'authorizationReasonPermissionDenied',
  group_disabled: 'authorizationReasonGroupDisabled',
  inference_disabled: 'authorizationReasonInferenceDisabled',
  approval_invalid: 'authorizationReasonApprovalInvalid',
  trigger_missing: 'authorizationReasonTriggerMissing',
  actor_mismatch: 'authorizationReasonActorMismatch',
  source_unlinked: 'authorizationReasonSourceUnlinked',
}

function actorName(row: AuthorizationRow): string | null {
  return row.actorName !== row.actorId && !isOpaqueIdentifier(row.actorName) ? row.actorName : null
}

export function Authorization({ ticketId, authorizations, closed }: {
  ticketId: string
  authorizations: AuthorizationRow[]
  closed: boolean
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { state, current, reason, latestRecheck, history } = summarizeAuthorization(authorizations)
  const confirm = useMutation({
    mutationFn: () => postApiSupermeshTicketIdAuthorization({ id: encodeURIComponent(ticketId) }, { confirm: true }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.ticketDetail(ticketId) }),
  })
  if (!history.length)
    return null

  const reasonLabel = (value: string | null) => t((value && REASON_KEYS[value]) || 'authorizationReasonUnknown')
  const scope = current ? parseAuthorizationScope(current.scope) : null
  const channel = current?.channelId.split(':')[0]
  const recheckedAt = latestRecheck?.recheckedAt ?? latestRecheck?.createdAt
  const stateLabel = state === 'allowed' ? t('authorizationStateAllowed') : state === 'denied' ? t('authorizationStateDenied') : t('authorizationStatePending')
  const newestFirst = [...history].reverse()
  const action = !closed && current && state !== 'pending' && (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant={state === 'denied' ? 'primary' : 'outline'} disabled={confirm.isPending} onClick={() => confirm.mutate()}>
        {t(confirm.isPending ? 'authorizationReconfirming' : 'authorizationReconfirm')}
      </Button>
      {confirm.isError && <span role="alert" className="text-xs text-(--dsw-alias-state-error-primary)">{t('authorizationReconfirmFailed')}</span>}
    </div>
  )
  return (
    <Section
      title={t('authorizationTitle')}
      meta={current && <Tag className="ml-auto" tone={state === 'denied' ? 'danger' : state === 'allowed' ? 'success' : 'quiet'}>{stateLabel}</Tag>}
    >
      {state === 'denied' && (
        <div className="flex flex-col gap-2 border-l-2 border-(--dsw-alias-state-error-primary) pl-3">
          <div role="alert" className="flex flex-col gap-1 text-[13px] leading-5 [overflow-wrap:anywhere]">
            <strong className="font-medium text-(--dsw-alias-state-error-primary)">{t('authorizationDeniedTitle')}</strong>
            <span>{reasonLabel(reason)}</span>
            {!closed && <span className="text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('authorizationReconfirmHelp')}</span>}
          </div>
          {action}
        </div>
      )}
      {current && (
        <dl className="m-0 grid min-w-0 grid-cols-[fit-content(38%)_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1.5 text-[13px] leading-5 [overflow-wrap:anywhere] [&_dd]:m-0 [&_dt]:text-xs [&_dt]:text-(--dsw-alias-label-secondary)">
          <dt>{t('authorizationBasis')}</dt>
          <dd>{t(BASIS_KEYS[current.basis])}</dd>
          <dt>{t('authorizationActor')}</dt>
          <dd>{actorName(current) || t('authorizationActorUnknown')}</dd>
          {channel && isChannelKind(channel) && (
            <>
              <dt>{t('ticketChannel')}</dt>
              <dd>{t(CHANNELS[channel].label)}</dd>
            </>
          )}
          {scope && (
            <>
              <dt>{t('authorizationScope')}</dt>
              <dd>{t('authorizationThreadCount', { count: scope.threadIds.length })}</dd>
            </>
          )}
          {recheckedAt && (
            <>
              <dt>{t('authorizationLatestRecheck')}</dt>
              <dd><time dateTime={recheckedAt} className="tabular-nums">{new Date(recheckedAt).toLocaleString()}</time></dd>
            </>
          )}
        </dl>
      )}
      {state === 'allowed' && action}
      <div className="flex min-w-0 flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-2.5 text-xs leading-5 text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere] [&_details]:min-w-0 [&_details[open]]:w-full [&_summary]:w-fit [&_summary]:cursor-pointer [&_summary:hover]:text-(--dsw-alias-label-primary)">
        <details>
          <summary>{t('authorizationHistory', { count: history.length })}</summary>
          <ol className="m-0 mt-2 list-none divide-y divide-(--dsw-alias-border-l3) p-0">
            {newestFirst.map((row) => {
              const at = row.recheckedAt ?? row.createdAt
              const denied = row.recheckResult === 'denied'
              return (
                <li key={row.id} className="flex flex-wrap items-baseline justify-between gap-x-2 py-2 first:pt-0 last:pb-0">
                  <span className={denied ? 'text-(--dsw-alias-state-error-primary)' : 'text-(--dsw-alias-label-primary)'}>
                    {row.recheckResult !== null
                      ? `${t('authorizationRecheckEvent')} · ${denied ? t('authorizationStateDenied') : t('authorizationStateAllowed')}`
                      : [t('authorizationGrantEvent'), t(BASIS_KEYS[row.basis]), actorName(row)].filter(Boolean).join(' · ')}
                  </span>
                  <time dateTime={at} className="tabular-nums">{new Date(at).toLocaleString()}</time>
                  {denied && <span className="w-full">{reasonLabel(row.recheckReason)}</span>}
                </li>
              )
            })}
          </ol>
        </details>
        <details>
          <summary>{t('ticketTechnicalDetails')}</summary>
          <ol className="m-0 mt-2 list-none divide-y divide-(--dsw-alias-border-l3) p-0">
            {newestFirst.map(row => (
              <li key={row.id} className="flex min-w-0 flex-col gap-1 py-2 first:pt-0 last:pb-0 [&_code]:select-all">
                <span className="tabular-nums text-(--dsw-alias-label-primary)">{new Date(row.recheckedAt ?? row.createdAt).toLocaleString()}</span>
                <code>{row.id}</code>
                <div>{t('authorizationSource')}</div>
                <code>{[row.channelId, row.triggerId, row.threadId].filter(Boolean).join(' · ')}</code>
                {(row.actorName || row.actorId) && (
                  <>
                    <div>{t('authorizationActor')}</div>
                    <code>{[row.actorName, row.actorId].filter(Boolean).join(' · ')}</code>
                  </>
                )}
                <div>{t('authorizationScope')}</div>
                <code>{row.scope}</code>
                <div>{t('authorizationDigest')}</div>
                <code>{row.policyDigest}</code>
                <code>{[row.basis, row.recheckResult, row.recheckReason].filter(Boolean).join(' · ')}</code>
              </li>
            ))}
          </ol>
        </details>
      </div>
    </Section>
  )
}
