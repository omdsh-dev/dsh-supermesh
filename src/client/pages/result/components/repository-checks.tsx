import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResultResponse } from '@/client/apis/index.type'
import { useTranslation } from '@/client/hooks/use-translation'
import { PrStatus } from '@/client/pages/ticket/detail/components/pr-status'

type Checks = Pick<GetApiSupermeshTicketidResultResponse, 'prUrl' | 'prState' | 'ciState'>

export function RepositoryChecks({ checks }: { checks: Checks }): ReactNode {
  const { t } = useTranslation()
  return (
    <>
      <PrStatus prSummary={checks} />
      {checks.ciState === 'failing' && (!checks.prUrl || checks.prState !== 'open') && (
        <span className="text-xs text-(--dsw-alias-state-error-primary)">
          {`CI ${t('resultPageVerifyStatusFailed')}`}
        </span>
      )}
    </>
  )
}
