import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshMainAgentResponse, GetApiSupermeshProjectResponse } from '@/client/apis/index.type'
import type { UiVideoDemoChoice } from '@/client/pages/project/model'
import { Button, IconChevronDownOutlineRegular, Input, Menu, Modal, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { patchApiSupermeshProjectId, postApiSupermeshProject } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { fromUiVideoDemoChoice, toUiVideoDemoChoice } from '@/client/pages/project/model'

type ProjectItem = GetApiSupermeshProjectResponse[number]
type MainAgentItem = GetApiSupermeshMainAgentResponse[number]

export function ProjectModal({
  open,
  project,
  mainAgents,
  onClose,
}: {
  open: boolean
  project: ProjectItem | null
  mainAgents: readonly MainAgentItem[]
  onClose: () => void
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const [name, setName] = useState('')
  const [mainAgentId, setMainAgentId] = useState<string>('__auto__')
  const [uiVideoDemo, setUiVideoDemo] = useState<UiVideoDemoChoice>('inherit')
  const [agentMenuOpen, setAgentMenuOpen] = useState(false)
  const [error, setError] = useState('')

  // keep:effect Reset modal form fields whenever the modal opens or target project changes.
  useEffect(() => {
    if (!open)
      return
    setName(project?.name ?? '')
    setMainAgentId(project?.defaultMainAgentId ?? '__auto__')
    setUiVideoDemo(toUiVideoDemoChoice(project?.uiVideoDemo))
    setError('')
  }, [open, project])

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmed = name.trim()
      const resolvedAgent = mainAgentId === '__auto__' ? null : mainAgentId
      const resolvedUiVideoDemo = fromUiVideoDemoChoice(uiVideoDemo)
      if (project) {
        return patchApiSupermeshProjectId({ id: encodeURIComponent(project.id) }, {
          name: trimmed,
          defaultMainAgentId: resolvedAgent,
          uiVideoDemo: resolvedUiVideoDemo,
        })
      }
      return postApiSupermeshProject({
        name: trimmed,
        ...(resolvedAgent ? { defaultMainAgentId: resolvedAgent } : {}),
        ...(resolvedUiVideoDemo !== null ? { uiVideoDemo: resolvedUiVideoDemo } : {}),
      })
    },
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.project }),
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

  const handleSave = async (): Promise<void> => {
    if (!name.trim() || saveMutation.isPending)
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
          <Button variant="primary" disabled={saveMutation.isPending || !name.trim()} onClick={() => void handleSave()}>
            {t(saveMutation.isPending ? 'commonSaving' : project ? 'commonSave' : 'projectCreateSubmit')}
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-4">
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

        {error && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{error}</p>}
      </div>
    </Modal>
  )
}
