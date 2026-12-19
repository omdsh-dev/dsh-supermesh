import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshProjectResponse } from '@/client/apis/index.type'
import { Button, IconChevronDownOutlineRegular, Input, Menu, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { patchApiSupermeshRepositoryId } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'

type ProjectItem = GetApiSupermeshProjectResponse[number]
type RepoItem = ProjectItem['repositories'][number]

export function EditRepositoryModal({
  open,
  repository,
  projects,
  onClose,
}: {
  open: boolean
  repository: RepoItem | null
  projects: readonly ProjectItem[]
  onClose: () => void
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const [name, setName] = useState('')
  const [defaultBranch, setDefaultBranch] = useState('')
  const [projectId, setProjectId] = useState('')
  const [projectMenuOpen, setProjectMenuOpen] = useState(false)
  const [error, setError] = useState('')

  // keep:effect Reset repository edit form whenever target repository changes.
  useEffect(() => {
    if (!open || !repository)
      return
    setName(repository.name)
    setDefaultBranch(repository.defaultBranch ?? '')
    setProjectId(repository.projectId)
    setError('')
  }, [open, repository])

  const saveMutation = useMutation({
    mutationFn: () => patchApiSupermeshRepositoryId({ id: encodeURIComponent(repository!.id) }, {
      name: name.trim(),
      defaultBranch: defaultBranch.trim() || null,
      projectId,
    }),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.project })
      void client.invalidateQueries({ queryKey: keys.repository })
    },
  })

  const projectItems: MenuEntry[] = projects.map(item => ({ id: item.id, label: item.name }))
  const currentProjectName = projects.find(item => item.id === projectId)?.name ?? projectId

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

        {projects.length > 1 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium">{t('projectRepoMoveProject')}</span>
            <Menu
              open={projectMenuOpen}
              onClose={() => setProjectMenuOpen(false)}
              items={projectItems}
              selectedId={projectId}
              onSelect={(value) => {
                setProjectMenuOpen(false)
                setProjectId(value)
              }}
              align="start"
              portal
              dense
              anchor={(
                <Button type="button" size="sm" variant="outline" disabled={saveMutation.isPending} onClick={() => setProjectMenuOpen(open => !open)}>
                  <span>{currentProjectName}</span>
                  <IconChevronDownOutlineRegular size={14} />
                </Button>
              )}
            />
          </div>
        )}

        {error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{error}</p>}
      </div>
    </Modal>
  )
}
