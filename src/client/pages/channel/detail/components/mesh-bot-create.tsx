import type { ReactNode } from 'react'
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'

export function MeshBotCreate({ available, recreate, busy, error, onClearError, onCreate }: {
  available: boolean
  recreate: boolean
  busy: boolean
  error: Error | null
  onClearError: () => void
  onCreate: (name: string) => void
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const [name, setName] = useState('Mesh')
  const trimmed = name.trim()
  const nameError = error?.message.includes('bot_name_taken')
    ? 'channelDsBotNameTaken'
    : error?.message.includes('invalid_mesh_bot_name') ? 'channelDsBotNameInvalid' : null

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (available && !busy && trimmed)
          onCreate(trimmed)
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-1 basis-44 flex-col gap-1.5">
          <label htmlFor={id} className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelDsBotName')}</label>
          <Input
            id={id}
            value={name}
            maxLength={40}
            autoComplete="off"
            disabled={!available || busy}
            aria-invalid={!!nameError || !trimmed}
            aria-describedby={error ? `${id}-error` : undefined}
            className="!text-xs"
            onChange={(event) => {
              setName(event.target.value)
              if (error)
                onClearError()
            }}
          />
        </div>
        <Button type="submit" size="sm" variant="primary" disabled={!available || busy || !trimmed}>
          {t(busy ? 'channelDsBotCreating' : recreate ? 'channelDsBotRecreate' : 'channelDsBotCreate')}
        </Button>
      </div>
      {!available && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('channelDsBotSetup')}</p>}
      {error && <p id={`${id}-error`} role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{t(nameError ?? 'channelDsBotCreateFailed')}</p>}
    </form>
  )
}
