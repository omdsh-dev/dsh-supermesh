import type { ReactNode } from 'react'
import type { GetApiSupermeshProjectResponse } from '@/client/apis/index.type'
import type { UiVideoDemoChoice } from '@/client/pages/project/model'
import { Button, Input, Modal, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { patchApiSupermeshProjectId, patchApiSupermeshRepositoryId } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { fromUiVideoDemoChoice, toUiVideoDemoChoice } from '@/client/pages/project/model'

type ProjectItem = GetApiSupermeshProjectResponse[number]
type RepoItem = ProjectItem['repositories'][number]

export function EditRepositoryModal({
  open,
  repository,
  project = null,
  onClose,
}: {
  open: boolean
  repository: RepoItem | null
  project?: ProjectItem | null
  onClose: () => void
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const [name, setName] = useState('')
  const [defaultBranch, setDefaultBranch] = useState('')
  const [uiVideoDemo, setUiVideoDemo] = useState<UiVideoDemoChoice>('inherit')
  const [error, setError] = useState('')

  // keep:effect Reset repository edit form whenever target repository changes.
  useEffect(() => {
    if (!open || !repository)
      return
    setName(repository.name)
    setDefaultBranch(repository.defaultBranch ?? '')
    setUiVideoDemo(toUiVideoDemoChoice(project?.uiVideoDemo))
    setError('')
  }, [open, repository, project])

  const saveMutation = useMutation({
    mutationFn: async () => {
      await patchApiSupermeshRepositoryId({ id: encodeURIComponent(repository!.id) }, {
        name: name.trim(),
        defaultBranch: defaultBranch.trim() || null,
      })
      if (project) {
        const resolvedUiVideoDemo = fromUiVideoDemoChoice(uiVideoDemo)
        if (resolvedUiVideoDemo !== (project.uiVideoDemo ?? null))
          await patchApiSupermeshProjectId({ id: encodeURIComponent(project.id) }, { uiVideoDemo: resolvedUiVideoDemo })
      }
    },
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.repository }),
      client.invalidateQueries({ queryKey: keys.ticket }),
      client.invalidateQueries({ queryKey: keys.pending }),
    ]),
  })

  const handleSave = async (): Promise<void> => {
    if (!repository || !name.trim() || saveMutation.isPending)
      return
    setError('')
    try {
      await saveMutation.mutateAsync()
      onClose()
    }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : t('commonError'))
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saveMutation.isPending && onClose()}
      title={t('projectRepoEditTitle')}
      closeLabel={t('commonCancel')}
      footer={(
        <>
          <Button variant="outline" disabled={saveMutation.isPending} onClick={onClose}>{t('commonCancel')}</Button>
          <Button variant="primary" disabled={saveMutation.isPending || !name.trim()} onClick={() => void handleSave()}>
            {t(saveMutation.isPending ? 'commonSaving' : 'commonSave')}
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-name`} className="text-xs font-medium">{t('projectAddRepoName')}</label>
          <Input id={`${id}-name`} value={name} disabled={saveMutation.isPending} onChange={event => setName(event.currentTarget.value)} />
        </div>

        {repository && !repository.gitAvailable
          ? <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('projectRepoPlainEditHint')}</p>
          : (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-branch`} className="text-xs font-medium">{t('projectAddRepoDefaultBranch')}</label>
                <Input
                  id={`${id}-branch`}
                  value={defaultBranch}
                  disabled={saveMutation.isPending}
                  placeholder={t('projectAddRepoDefaultBranchPlaceholder')}
                  onChange={event => setDefaultBranch(event.currentTarget.value)}
                />
              </div>
            )}

        {project && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium">{t('projectUiVideoDemo')}</span>
            <SegmentedControl
              id={`${id}-ui-video-demo`}
              label={t('projectUiVideoDemo')}
              value={uiVideoDemo}
              disabled={saveMutation.isPending}
              onChange={setUiVideoDemo}
              options={[
                { value: 'inherit', label: t('projectUiVideoDemoInherit') },
                { value: 'on', label: t('projectUiVideoDemoOn') },
                { value: 'off', label: t('projectUiVideoDemoOff') },
              ]}
            />
            <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('projectUiVideoDemoHelp')}</p>
          </div>
        )}

        {error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{error}</p>}
      </div>
    </Modal>
  )
}
