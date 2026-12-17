import type { ReactNode } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { postApiSupermeshAdministratorMigrate, putApiSupermeshChannelIdAdministrators } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { AdministratorsInput, isValidChannelAdministrator } from '@/client/pages/setting/components/administrators-input'
import { administratorSignature } from '@/client/store/setting'

export function ChannelAdministratorRow({ channel, identities, legacy }: {
  channel: { id: string, name: string }
  identities: string[]
  legacy: string[]
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const [draft, setDraft] = useState<string[] | null>(null)
  const [notice, setNotice] = useState<'saved' | 'failed' | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [migration, setMigration] = useState<{ imported: string[], skipped: string[] } | null>(null)
  const value = draft ?? identities
  const dirty = draft !== null && administratorSignature(draft) !== administratorSignature(identities)
  const invalid = value.length > 100 || value.some(name => !isValidChannelAdministrator(name))
  const save = useMutation({
    mutationFn: () => putApiSupermeshChannelIdAdministrators({ id: channel.id }, { administrators: value }),
    onMutate: () => {
      setNotice(null)
      setMigration(null)
    },
    onSuccess: () => {
      setDraft(null)
      setNotice('saved')
    },
    onError: () => setNotice('failed'),
    onSettled: () => client.invalidateQueries({ queryKey: keys.administrator }),
  })
  const migrate = useMutation({
    mutationFn: () => postApiSupermeshAdministratorMigrate({ channelId: channel.id, confirm: true }),
    onSuccess: (result) => {
      setConfirming(false)
      setNotice(null)
      setMigration({ imported: result.imported, skipped: result.skipped })
      setDraft(null)
    },
    onError: () => {
      setConfirming(false)
      setNotice('failed')
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.administrator }),
  })
  return (
    <div className="flex min-w-0 flex-col gap-2 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{channel.name}</h4>
        {legacy.length > 0 && (
          <Button size="sm" variant="outline" disabled={migrate.isPending || save.isPending} onClick={() => setConfirming(true)}>
            {t('settingChannelAdministratorsMigrate', { name: channel.name })}
          </Button>
        )}
      </div>
      <AdministratorsInput
        id={`${id}-${channel.id}-administrators`}
        value={value}
        disabled={save.isPending || migrate.isPending}
        invalid={invalid}
        describedBy={`${id}-${channel.id}-help`}
        onChange={(next) => {
          setDraft(next)
          setNotice(null)
          setMigration(null)
        }}
        opaque
        placeholderKey="settingChannelAdministratorsPlaceholder"
        invalidKey="settingChannelAdministratorsInvalid"
      />
      <p id={`${id}-${channel.id}-help`} className="m-0 text-[11px] leading-4 text-(--dsw-alias-label-tertiary)">{t('settingChannelAdministratorsRowHelp', { name: channel.name })}</p>
      {dirty && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" disabled={save.isPending || invalid} onClick={() => save.mutate()}>{t(save.isPending ? 'channelSaving' : 'settingSave')}</Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={save.isPending}
            onClick={() => {
              setDraft(null)
              setNotice(null)
            }}
          >
            {t('settingDiscard')}
          </Button>
        </div>
      )}
      {notice === 'saved' && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingChannelAdministratorsSaved', { name: channel.name })}</p>}
      {notice === 'failed' && <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{t('settingChannelAdministratorsSaveFailed')}</p>}
      {migration && (
        <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
          {t(migration.skipped.length ? 'settingLegacyAdministratorsMigratedSkipped' : 'settingLegacyAdministratorsMigrated', { name: channel.name, count: migration.imported.length, skipped: migration.skipped.length })}
        </p>
      )}
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title={t('settingLegacyAdministratorsMigrateTitle', { name: channel.name })}
        closeLabel={t('settingCancel')}
        description={t('settingLegacyAdministratorsMigrateDescription', { name: channel.name, names: legacy.join(', ') })}
        footer={(
          <>
            <Button variant="outline" disabled={migrate.isPending} onClick={() => setConfirming(false)}>{t('settingCancel')}</Button>
            <Button variant="primary" disabled={migrate.isPending} onClick={() => migrate.mutate()}>{t(migrate.isPending ? 'settingLegacyAdministratorsMigrating' : 'settingLegacyAdministratorsMigrateConfirm')}</Button>
          </>
        )}
      />
    </div>
  )
}
