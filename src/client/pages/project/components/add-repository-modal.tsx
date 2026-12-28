import type { ReactNode } from 'react'
import { Button, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { postApiSupermeshRepository } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { parseRepositoryRemote } from '@/utils/repository'

export function AddRepositoryModal({ gitlabHost, onClose, onAdded }: { gitlabHost: string, onClose: () => void, onAdded: () => void }): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const [remote, setRemote] = useState('')
  const [name, setName] = useState<string | null>(null)
  const [directory, setDirectory] = useState('')
  const url = remote.trim()
  const path = directory.trim()
  let repository: ReturnType<typeof parseRepositoryRemote> | null = null
  try {
    if (url)
      repository = parseRepositoryRemote(url, gitlabHost)
  }
  catch {}
  const workspaceName = name ?? (url ? repository?.defaultName ?? '' : path.split(/[\\/]/).filter(Boolean).at(-1) ?? '')
  const valid = (url ? Boolean(repository) : Boolean(path)) && Boolean(workspaceName.trim())
  const addMutation = useMutation({
    mutationFn: () => postApiSupermeshRepository({
      sourceKind: url ? 'clone' : 'local',
      remoteUrl: url || undefined,
      directory: path || undefined,
      name: workspaceName.trim(),
    }),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.repository }),
    ]),
  })
  const errorMessage = addMutation.error instanceof Error
    ? (addMutation.error.message === 'invalid_repository_directory' ? t('projectAddRepoDirectoryInvalid') : addMutation.error.message)
    : t(url ? 'settingRepositoryAddFailed' : 'projectAddRepoFailed')

  return (
    <Modal
      open
      onClose={() => !addMutation.isPending && onClose()}
      title={t('projectAddRepoTitle')}
      description={t('projectAddRepoDesc')}
      closeLabel={t('commonCancel')}
      footer={(
        <>
          <Button variant="outline" disabled={addMutation.isPending} onClick={onClose}>{t('commonCancel')}</Button>
          <Button variant="primary" disabled={addMutation.isPending || !valid} onClick={() => addMutation.mutate(undefined, { onSuccess: onAdded })}>
            {t(addMutation.isPending ? 'projectAddRepoSubmitting' : 'projectAddRepoButton')}
          </Button>
        </>
      )}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-remote`} className="text-xs font-medium">{t('settingRemoteUrl')}</label>
          <Input
            id={`${id}-remote`}
            value={remote}
            onChange={(event) => {
              setRemote(event.currentTarget.value)
              if (addMutation.isError)
                addMutation.reset()
            }}
            disabled={addMutation.isPending}
            placeholder="https://github.com/owner/repository.git"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={Boolean(url) && !repository}
            aria-describedby={`${id}-remote-help`}
          />
          <p id={`${id}-remote-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingRepositoryRemoteHelp')}</p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-name`} className="text-xs font-medium">{t('settingWorkspaceName')}</label>
          <Input
            id={`${id}-name`}
            value={workspaceName}
            placeholder={t('settingWorkspaceNamePlaceholder')}
            onChange={(event) => {
              setName(event.currentTarget.value)
              if (addMutation.isError)
                addMutation.reset()
            }}
            disabled={addMutation.isPending}
            maxLength={120}
            aria-describedby={`${id}-name-help`}
          />
          <p id={`${id}-name-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(url ? 'settingRepositoryNameHelp' : 'projectLocalNameHelp')}</p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor={id} className="text-xs font-medium">{t('projectAddRepoDirectory')}</label>
          <Input
            id={id}
            aria-describedby={`${id}-path-help`}
            value={directory}
            disabled={addMutation.isPending}
            placeholder={t('projectAddRepoDirectoryPlaceholder')}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setDirectory(event.currentTarget.value)
              if (addMutation.isError)
                addMutation.reset()
            }}
          />
          <p id={`${id}-path-help`} className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t(url ? 'projectClonePathHelp' : 'projectLocalPathHelp')}</p>
        </div>
        {addMutation.isError && (
          <p role="alert" className="m-0 break-words text-xs text-(--dsw-alias-state-error-primary)">
            {errorMessage}
          </p>
        )}
      </div>
    </Modal>
  )
}
