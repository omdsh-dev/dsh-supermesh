import type { ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useTranslation } from '@/client/hooks/use-translation'

export function StickySaveBar({
  dirty,
  valid = true,
  pending,
  submit = false,
  saveLabel,
  notice,
  error,
  onDiscard,
  onSave,
}: {
  dirty: boolean
  valid?: boolean
  pending: boolean
  submit?: boolean
  saveLabel?: string
  notice?: string | null
  error?: string | null
  onDiscard: () => void
  onSave?: () => void
}): ReactNode {
  const { t } = useTranslation()
  return (
    <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-end gap-2.5 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)/95 px-5 py-3 shadow-sm backdrop-blur-sm">
      {error && (
        <p role="alert" className="m-0 mr-auto text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {error}
        </p>
      )}
      {!error && notice && (
        <p role="status" className="m-0 mr-auto text-xs leading-5 text-(--dsw-alias-label-secondary)">
          {notice}
        </p>
      )}
      {!error && !notice && dirty && (
        <span className="mr-auto inline-flex items-center gap-1.5 text-xs text-(--dsw-alias-label-secondary)">
          <span className="size-1.5 rounded-full bg-(--dsw-alias-state-business-primary)" aria-hidden="true" />
          <span>{t('settingUnsavedHint')}</span>
        </span>
      )}
      <Button type="button" size="sm" variant="ghost" disabled={pending || !dirty} onClick={onDiscard}>
        {t('settingDiscard')}
      </Button>
      <Button
        type={submit ? 'submit' : 'button'}
        size="sm"
        variant="primary"
        disabled={pending || !dirty || !valid}
        onClick={submit ? undefined : onSave}
      >
        {pending ? t('channelSaving') : (saveLabel ?? t('settingSave'))}
      </Button>
    </div>
  )
}
