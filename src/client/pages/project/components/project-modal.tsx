import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshMainAgentResponse, GetApiSupermeshProjectResponse } from '@/client/apis/index.type'
import type { WorktreeHooksDraft } from '@/client/components/worktree-hooks-editor'
import type { UiVideoDemoChoice } from '@/client/pages/project/model'
import type { GitPoolAccount } from '@/types/git'
import type { ProjectWorktreeHookMode } from '@/types/worktree-hooks'
import { Button, IconChevronDownOutlineRegular, Input, Menu, Modal, SegmentedControl, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { patchApiSupermeshProjectId, postApiSupermeshProject } from '@/client/apis'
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
type MainAgentItem = GetApiSupermeshMainAgentResponse[number]

export function ProjectModal({
  open,
  project,
  mainAgents,
  githubAccounts = [],
  onClose,
}: {
  open: boolean
  project: ProjectItem | null
  mainAgents: readonly MainAgentItem[]
  githubAccounts?: readonly GitPoolAccount[]
  onClose: () => void
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const [name, setName] = useState('')
  const [mainAgentId, setMainAgentId] = useState<string>('__auto__')
  const [monitorEnabled, setMonitorEnabled] = useState(true)
  const [monitorAccountId, setMonitorAccountId] = useState<string>('__global__')
  const [hookMode, setHookMode] = useState<ProjectWorktreeHookMode>('inherit')
  const [hooksDraft, setHooksDraft] = useState<WorktreeHooksDraft>(() => toWorktreeHooksDraft(null))
  const [uiVideoDemo, setUiVideoDemo] = useState<UiVideoDemoChoice>('inherit')
  const [agentMenuOpen, setAgentMenuOpen] = useState(false)
  const [monitorAccountMenuOpen, setMonitorAccountMenuOpen] = useState(false)
  const [error, setError] = useState('')

  // keep:effect Reset modal form fields whenever the modal opens or target project changes.
  useEffect(() => {
    if (!open)
      return
    setName(project?.name ?? '')
    setMainAgentId(project?.defaultMainAgentId ?? '__auto__')
    setMonitorEnabled(project ? Boolean(project.monitorEnabled) : true)
    setMonitorAccountId(project?.monitorAccountId ?? '__global__')
    const parsedHooks = toProjectHooksDraft(project?.worktreeHooks)
    setHookMode(parsedHooks.mode)
    setHooksDraft(parsedHooks.hooks)
    setUiVideoDemo(toUiVideoDemoChoice(project?.uiVideoDemo))
    setError('')
  }, [open, project])

  const hooksValid = hookMode !== 'override' || isWorktreeHooksDraftValid(hooksDraft)

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmed = name.trim()
      const resolvedAgent = mainAgentId === '__auto__' ? null : mainAgentId
      const resolvedMonitorAccount = monitorAccountId === '__global__' ? null : monitorAccountId
      const resolvedHooks = fromProjectHooksDraft(hookMode, hooksDraft)
      const resolvedUiVideoDemo = fromUiVideoDemoChoice(uiVideoDemo)
      if (project) {
        return patchApiSupermeshProjectId({ id: encodeURIComponent(project.id) }, {
          name: trimmed,
          defaultMainAgentId: resolvedAgent,
          monitorEnabled,
          monitorAccountId: resolvedMonitorAccount,
          worktreeHooks: resolvedHooks,
          uiVideoDemo: resolvedUiVideoDemo,
        })
      }
      return postApiSupermeshProject({
        name: trimmed,
        monitorEnabled,
        ...(resolvedMonitorAccount ? { monitorAccountId: resolvedMonitorAccount } : {}),
        ...(resolvedHooks ? { worktreeHooks: resolvedHooks } : {}),
        ...(resolvedAgent ? { defaultMainAgentId: resolvedAgent } : {}),
        ...(resolvedUiVideoDemo !== null ? { uiVideoDemo: resolvedUiVideoDemo } : {}),
      })
    },
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
      client.invalidateQueries({ queryKey: keys.mainAgent }),
      project && client.invalidateQueries({ queryKey: keys.ticket }),
      project && client.invalidateQueries({ queryKey: keys.pending }),
      project && client.invalidateQueries({ queryKey: keys.node }),
    ]),
  })

  const agentMenuItems: MenuEntry[] = [
    { id: '__auto__', label: t('settingProjectMainAgentAuto') },
    ...mainAgents.map(agent => ({ id: agent.id, label: agent.name })),
  ]
  const currentAgentLabel = mainAgentId === '__auto__'
    ? t('settingProjectMainAgentAuto')
    : (mainAgents.find(item => item.id === mainAgentId)?.name ?? mainAgentId)

  const monitorAccountItems: MenuEntry[] = [
    { id: '__global__', label: t('projectMonitorAccountInherit') },
    ...githubAccounts.map(account => ({ id: account.id, label: account.login })),
  ]
  const currentMonitorAccountLabel = monitorAccountId === '__global__'
    ? t('projectMonitorAccountInherit')
    : (githubAccounts.find(item => item.id === monitorAccountId)?.login ?? monitorAccountId)

  const handleSave = async (): Promise<void> => {
    if (!name.trim() || !hooksValid || saveMutation.isPending)
      return
    setError('')
    try {
      await saveMutation.mutateAsync()
      onClose()
    }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : t(project ? 'projectEditFailed' : 'projectCreateFailed'))
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saveMutation.isPending && onClose()}
      title={t(project ? 'projectEditTitle' : 'projectCreateTitle')}
      closeLabel={t('commonCancel')}
      footer={(
        <>
          <Button variant="outline" disabled={saveMutation.isPending} onClick={onClose}>{t('commonCancel')}</Button>
          <Button variant="primary" disabled={saveMutation.isPending || !name.trim() || !hooksValid} onClick={() => void handleSave()}>
            {t(saveMutation.isPending ? 'commonSaving' : project ? 'commonSave' : 'projectCreateSubmit')}
          </Button>
        </>
      )}
    >
      <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto pr-1">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-name`} className="text-xs font-medium">{t('projectCreateName')}</label>
          <Input
            id={`${id}-name`}
            value={name}
            disabled={saveMutation.isPending}
            placeholder={t('projectCreateNamePlaceholder')}
            maxLength={120}
            onChange={(event) => {
              setName(event.currentTarget.value)
              setError('')
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-(--dsw-alias-border-l3) pt-3">
          <div className="min-w-0">
            <span className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('projectMonitorEnabled')}</span>
            <p className="m-0 mt-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">{t('projectMonitorEnabledHelp')}</p>
          </div>
          <Switch
            checked={monitorEnabled}
            disabled={saveMutation.isPending}
            label={t('projectMonitorEnabled')}
            onChange={setMonitorEnabled}
          />
        </div>

        {githubAccounts.length > 0 && (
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
                <Button type="button" size="sm" variant="outline" disabled={saveMutation.isPending || !monitorEnabled} onClick={() => setMonitorAccountMenuOpen(open => !open)}>
                  <span>{currentMonitorAccountLabel}</span>
                  <IconChevronDownOutlineRegular size={14} />
                </Button>
              )}
            />
          </div>
        )}

        {mainAgents.length >= 2 && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium">{t('projectCreateMainAgent')}</span>
            <Menu
              open={agentMenuOpen}
              onClose={() => setAgentMenuOpen(false)}
              items={agentMenuItems}
              selectedId={mainAgentId}
              onSelect={(value) => {
                setAgentMenuOpen(false)
                setMainAgentId(value)
              }}
              align="start"
              portal
              dense
              anchor={(
                <Button type="button" size="sm" variant="outline" disabled={saveMutation.isPending} onClick={() => setAgentMenuOpen(open => !open)}>
                  <span>{currentAgentLabel}</span>
                  <IconChevronDownOutlineRegular size={14} />
                </Button>
              )}
            />
          </div>
        )}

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

        <ProjectWorktreeHooksSection
          mode={hookMode}
          hooks={hooksDraft}
          disabled={saveMutation.isPending}
          onModeChange={setHookMode}
          onHooksChange={patch => setHooksDraft(prev => ({ ...prev, ...patch }))}
        />

        {error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{error}</p>}
      </div>
    </Modal>
  )
}
