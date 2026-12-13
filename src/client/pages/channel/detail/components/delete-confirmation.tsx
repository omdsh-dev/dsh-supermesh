import type { ReactNode } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { useTranslation } from '@/client/hooks/use-translation'

export function DeleteConfirmation({ open, deleting, botName, onClose, onConfirm }: {
  open: boolean
  deleting: boolean
  botName?: string
  onClose: () => void
  onConfirm: () => void
}): ReactNode {
  const { t } = useTranslation()
  const isBot = botName !== undefined
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!deleting)
          onClose()
      }}
      title={isBot ? t('channelDsBotDeleteTitle', { name: botName }) : t('channelDeleteTitle')}
      closeLabel={t('channelCancel')}
      description={t(isBot ? 'channelDsBotDeleteDescription' : 'channelDeleteDescription')}
      footer={(
        <>
          <Button variant="outline" disabled={deleting} onClick={onClose} data-modal-autofocus>{t('channelCancel')}</Button>
          <Button
            variant="outline"
            className="[--dsh-button-outline-color:var(--dsw-alias-state-error-primary)] text-(--dsw-alias-state-error-primary)!"
            disabled={deleting}
            onClick={onConfirm}
          >
            {t(deleting ? 'channelDeleting' : isBot ? 'channelDsBotDelete' : 'channelChatClearCredentials')}
          </Button>
        </>
      )}
    />
  )
}
