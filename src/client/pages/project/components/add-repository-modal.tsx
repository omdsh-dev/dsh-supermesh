import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshProjectResponse, PostApiSupermeshRepositoryBody } from '@/client/apis/index.type'
import { Button, IconChevronDownOutlineRegular, Input, Menu, Modal, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { postApiSupermeshRepository } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'

type ProjectItem = GetApiSupermeshProjectResponse[number]
type SourceKind = 'local' | 'clone' | 'init'

export function AddRepositoryModal({
  open,
  defaultProjectId,
  projects,
  onClose,
}: {
  open: boolean
  defaultProjectId: string | null
  projects: readonly ProjectItem[]
  onClose: () => void
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const [sourceKind, setSourceKind] = useState<SourceKind>('local')
  const [targetProjectId, setTargetProjectId] = useState<string>('__new__')
  const [newProjectName, setNewProjectName] = useState('')
  const [directory, setDirectory] = useState('')
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [defaultBranch, setDefaultBranch] = useState('')
  const [projectMenuOpen, setProjectMenuOpen] = useState(false)
  const [error, setError] = useState('')

  // keep:effect Reset form state when modal opens.
  useEffect(() => {
    if (!open)
      return
    setSourceKind('local')
    setTargetProjectId(defaultProjectId ?? (projects[0]?.id ?? '__new__'))
    setNewProjectName('')
    setDirectory('')
    setUrl('')
    setName('')
    setSlug('')
    setDefaultBranch('')
    setError('')
  }, [open, defaultProjectId, projects])

  const addMutation = useMutation({
    mutationFn: (body: PostApiSupermeshRepositoryBody) => postApiSupermeshRepository(body),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.project })
      void client.invalidateQueries({ queryKey: keys.repository })
    },
  })

  const projectItems: MenuEntry[] = [
    ...projects.map(item => ({ id: item.id, label: item.name })),
    { id: '__new__', label: t('projectAddRepoNewProjectOption') },
  ]
  const selectedProjectLabel = targetProjectId === '__new__'
    ? t('projectAddRepoNewProjectOption')
    : (projects.find(item => item.id === targetProjectId)?.name ?? targetProjectId)

  const canSubmit = (() => {
    if (sourceKind === 'local')
      return Boolean(directory.trim())
    if (sourceKind === 'clone')
      return Boolean(url.trim())
    return Boolean(name.trim() || (targetProjectId === '__new__' && newProjectName.trim()))
  })()

  const handleSubmit = async (): Promise<void> => {
    if (!canSubmit || addMutation.isPending)
      return
    setError('')
    const body: PostApiSupermeshRepositoryBody = {
      sourceKind,
      ...(targetProjectId !== '__new__' ? { projectId: targetProjectId } : {}),
      ...(targetProjectId === '__new__' && newProjectName.trim() ? { projectName: newProjectName.trim() } : {}),
      ...(directory.trim() ? { directory: directory.trim() } : {}),
      ...(url.trim() ? { url: url.trim() } : {}),
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(slug.trim() ? { slug: slug.trim() } : {}),
      ...(defaultBranch.trim() ? { defaultBranch: defaultBranch.trim() } : {}),
    }
    try {
      await addMutation.mutateAsync(body)
      onClose()
    }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : t('projectAddRepoFailed'))
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !addMutation.isPending && onClose()}
      title={t('projectAddRepoTitle')}
      description={t('projectAddRepoDesc')}
      closeLabel={t('commonCancel')}
      footer={(
        <>
          <Button variant="outline" disabled={addMutation.isPending} onClick={onClose}>{t('commonCancel')}</Button>
          <Button variant="primary" disabled={addMutation.isPending || !canSubmit} onClick={() => void handleSubmit()}>
            {t(addMutation.isPending ? 'projectAddRepoSubmitting' : 'projectAddRepoButton')}
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-4">
        <SegmentedControl
          id={`${id}-source-kind`}
          label={t('projectAddRepoTitle')}
          value={sourceKind}
          onChange={(value) => {
            setSourceKind(value as SourceKind)
            setError('')
          }}
          options={[
            { value: 'local', label: t('projectAddRepoModeLocal') },
            { value: 'clone', label: t('projectAddRepoModeClone') },
            { value: 'init', label: t('projectAddRepoModeInit') },
          ]}
        />

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium">{t('projectAddRepoTargetProject')}</span>
          <Menu
            open={projectMenuOpen}
            onClose={() => setProjectMenuOpen(false)}
            items={projectItems}
            selectedId={targetProjectId}
            onSelect={(value) => {
              setProjectMenuOpen(false)
              setTargetProjectId(value)
            }}
            align="start"
            portal
            dense
            anchor={(
              <Button type="button" size="sm" variant="outline" disabled={addMutation.isPending} onClick={() => setProjectMenuOpen(open => !open)}>
                <span>{selectedProjectLabel}</span>
                <IconChevronDownOutlineRegular size={14} />
              </Button>
            )}
          />
          {targetProjectId === '__new__' && (
            <Input
              value={newProjectName}
              disabled={addMutation.isPending}
              placeholder={t('projectAddRepoNewProjectName')}
              onChange={event => setNewProjectName(event.currentTarget.value)}
              className="mt-1 !text-xs"
            />
          )}
        </div>

        {sourceKind === 'clone' && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-url`} className="text-xs font-medium">{t('projectAddRepoUrl')}</label>
            <Input
              id={`${id}-url`}
              value={url}
              disabled={addMutation.isPending}
              placeholder={t('projectAddRepoUrlPlaceholder')}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => {
                setUrl(event.currentTarget.value)
                setError('')
              }}
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-dir`} className="text-xs font-medium">{t('projectAddRepoDirectory')}</label>
          <Input
            id={`${id}-dir`}
            value={directory}
            disabled={addMutation.isPending}
            placeholder={t(sourceKind === 'local' ? 'projectAddRepoDirectoryPlaceholder' : 'projectAddRepoDirectoryOptionalPlaceholder')}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setDirectory(event.currentTarget.value)
              setError('')
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-name`} className="text-xs font-medium">{t('projectAddRepoName')}</label>
            <Input
              id={`${id}-name`}
              value={name}
              disabled={addMutation.isPending}
              placeholder={t('projectAddRepoNamePlaceholder')}
              maxLength={120}
              onChange={event => setName(event.currentTarget.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-slug`} className="text-xs font-medium">{t('projectAddRepoSlug')}</label>
            <Input
              id={`${id}-slug`}
              value={slug}
              disabled={addMutation.isPending}
              placeholder={t('projectAddRepoSlugPlaceholder')}
              maxLength={80}
              onChange={event => setSlug(event.currentTarget.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-branch`} className="text-xs font-medium">{t('projectAddRepoDefaultBranch')}</label>
          <Input
            id={`${id}-branch`}
            value={defaultBranch}
            disabled={addMutation.isPending}
            placeholder={t('projectAddRepoDefaultBranchPlaceholder')}
            onChange={event => setDefaultBranch(event.currentTarget.value)}
          />
        </div>

        {error && <p role="alert" className="m-0 break-words text-xs text-(--dsw-alias-state-error-primary)">{error}</p>}
      </div>
    </Modal>
  )
}
