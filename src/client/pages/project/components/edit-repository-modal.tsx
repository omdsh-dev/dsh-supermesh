import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshProjectResponse } from '@/client/apis/index.type'
import type { WorktreeHooksDraft } from '@/client/components/worktree-hooks-editor'
import type { UiVideoDemoChoice } from '@/client/pages/project/model'
import type { GitPoolAccount } from '@/types/git'
import type { ProjectWorktreeHookMode } from '@/types/worktree-hooks'
import { Button, IconChevronDownOutlineRegular, Input, Menu, Modal, SegmentedControl, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { patchApiSupermeshProjectId, patchApiSupermeshRepositoryId } from '@/client/apis'
import {
  fromProjectHooksDraft,
  isWorktreeHooksDraftValid,
  ProjectWorktreeHooksSection,
  toProjectHooksDraft,
  toWorktreeHooksDraft,
} from '@/client/components/worktree-hooks-editor'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { fromUiVideoDemoChoice, toUiVideoDemoChoice } from '@/client/pages/project/model'

type ProjectItem = GetApiSupermeshProjectResponse[number]
type RepoItem = ProjectItem['repositories'][number]

export function EditRepositoryModal({
  open,
  repository,
  project = null,
  githubAccounts = [],
  onClose,
}: {
  open: boolean
  repository: RepoItem | null
  project?: ProjectItem | null
  githubAccounts?: readonly GitPoolAccount[]
  onClose: () => void
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const [name, setName] = useState('')
  const [defaultBranch, setDefaultBranch] = useState('')
  const [repoMonitorEnabled, setRepoMonitorEnabled] = useState(true)
  const [monitorAccountId, setMonitorAccountId] = useState<string>('__global__')
  const [monitorAccountMenuOpen, setMonitorAccountMenuOpen] = useState(false)
  const [hookMode, setHookMode] = useState<ProjectWorktreeHookMode>('inherit')
  const [hooksDraft, setHooksDraft] = useState<WorktreeHooksDraft>(() => toWorktreeHooksDraft(null))
  const [uiVideoDemo, setUiVideoDemo] = useState<UiVideoDemoChoice>('inherit')
  const [error, setError] = useState('')

  // keep:effect Reset repository edit form whenever target repository changes.
  useEffect(() => {
    if (!open || !repository)
      return
    setName(repository.name)
    setDefaultBranch(repository.defaultBranch ?? '')
    setRepoMonitorEnabled(Boolean(repository.monitorEnabled) && (!project || Boolean(project.monitorEnabled)))
    setMonitorAccountId(project?.monitorAccountId ?? '__global__')
    const parsedHooks = toProjectHooksDraft(project?.worktreeHooks)
    setHookMode(parsedHooks.mode)
    setHooksDraft(parsedHooks.hooks)
    setUiVideoDemo(toUiVideoDemoChoice(project?.uiVideoDemo))
    setError('')
  }, [open, repository, project])

  const hooksValid = !project || hookMode !== 'override' || isWorktreeHooksDraftValid(hooksDraft)

  const saveMutation = useMutation({
    mutationFn: async () => {
      await patchApiSupermeshRepositoryId({ id: encodeURIComponent(repository!.id) }, {
        name: name.trim(),
        defaultBranch: defaultBranch.trim() || null,
        monitorEnabled: repoMonitorEnabled,
      })
      if (project) {
        const resolvedUiVideoDemo = fromUiVideoDemoChoice(uiVideoDemo)
        const resolvedMonitorAccount = monitorAccountId === '__global__' ? null : monitorAccountId
        const resolvedHooks = fromProjectHooksDraft(hookMode, hooksDraft)
        await patchApiSupermeshProjectId({ id: encodeURIComponent(project.id) }, {
          monitorEnabled: repoMonitorEnabled,
          monitorAccountId: resolvedMonitorAccount,
          worktreeHooks: resolvedHooks,
          ...(resolvedUiVideoDemo !== (project.uiVideoDemo ?? null) ? { uiVideoDemo: resolvedUiVideoDemo } : {}),
        })
      }
    },
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.repository }),
      client.invalidateQueries({ queryKey: keys.ticket }),
      client.invalidateQueries({ queryKey: keys.pending }),
    ]),
  })

  const monitorAccountItems: MenuEntry[] = [
    { id: '__global__', label: t('projectMonitorAccountInherit') },
    ...githubAccounts.map(account => ({ id: account.id, label: account.login })),
  ]
  const currentMonitorAccountLabel = monitorAccountId === '__global__'
    ? t('projectMonitorAccountInherit')
    : (githubAccounts.find(item => item.id === monitorAccountId)?.login ?? monitorAccountId)

  const handleSave = async (): Promise<void> => {
    if (!repository || !name.trim() || !hooksValid || saveMutation.isPending)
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
          <Button variant="primary" disabled={saveMutation.isPending || !name.trim() || !hooksValid} onClick={() => void handleSave()}>
            {t(saveMutation.isPending ? 'commonSaving' : 'commonSave')}
          </Button>
        </>
      )}
    >
      <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto pr-1">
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

        <div className="flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-3">
          <div className="min-w-0">
            <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('projectRepoMonitorEnabled')}</span>
            <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('projectRepoMonitorHelp')}</p>
          </div>
          <Switch
            checked={repoMonitorEnabled}
            disabled={saveMutation.isPending}
            label={t('projectRepoMonitorEnabled')}
            onChange={setRepoMonitorEnabled}
          />
        </div>

        {project && githubAccounts.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium">{t('projectMonitorAccount')}</span>
            <Menu
              open={monitorAccountMenuOpen}
              onClose={() => setMonitorAccountMenuOpen(false)}
              items={monitorAccountItems}
              selectedId={monitorAccountId}
              onSelect={(value) => {
                setMonitorAccountMenuOpen(false)
                setMonitorAccountId(value)
              }}
              align="start"
              portal
              dense
              anchor={(
                <Button type="button" size="sm" variant="outline" disabled={saveMutation.isPending || !repoMonitorEnabled} onClick={() => setMonitorAccountMenuOpen(open => !open)}>
                  <span>{currentMonitorAccountLabel}</span>
                  <IconChevronDownOutlineRegular size={14} />
                </Button>
              )}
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

        {project && (
          <ProjectWorktreeHooksSection
            mode={hookMode}
            hooks={hooksDraft}
            disabled={saveMutation.isPending}
            onModeChange={setHookMode}
            onHooksChange={patch => setHooksDraft(prev => ({ ...prev, ...patch }))}
          />
        )}

        {error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{error}</p>}
      </div>
    </Modal>
  )
}
