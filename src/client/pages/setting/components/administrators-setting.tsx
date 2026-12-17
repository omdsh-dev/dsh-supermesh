import type { ReactNode } from 'react'
import type { DshSupermeshKey } from '@/client/locale'
import { Button, IconChevronDownOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { getApiSupermeshAdministrator, putApiSupermeshChannelIdAdministrators } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { AdministratorsInput, isValidChannelAdministrator } from '@/client/pages/setting/components/administrators-input'
import { administratorSignature } from '@/client/store/setting'

const CHANNEL_SCOPES = [
  { id: 'github', labelKey: 'triggerGithub' },
  { id: 'gitlab', labelKey: 'triggerGitlab' },
  { id: 'feishu', labelKey: 'triggerFeishu' },
  { id: 'qq', labelKey: 'triggerQq' },
  { id: 'wechat', labelKey: 'triggerWechat' },
  { id: 'ds-bot', labelKey: 'triggerDsBot' },
] as const satisfies readonly { id: string, labelKey: DshSupermeshKey }[]

type ChannelScope = (typeof CHANNEL_SCOPES)[number]['id']
type Scope = 'all' | ChannelScope

export function AdministratorsSetting({
  value,
  disabled,
  invalid,
  describedBy,
  onChange,
}: {
  value: string[]
  disabled: boolean
  invalid: boolean
  describedBy: string
  onChange: (next: string[]) => void
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const client = useQueryClient()
  const [scope, setScope] = useState<Scope>('all')
  const [scopeOpen, setScopeOpen] = useState(false)
  const [channelDraft, setChannelDraft] = useState<{ channelId: ChannelScope, value: string[] } | null>(null)
  const [notice, setNotice] = useState<'saved' | 'failed' | null>(null)
  const administrators = useQuery({ queryKey: keys.administrator, queryFn: () => getApiSupermeshAdministrator() })
  const channel = scope === 'all' ? null : scope
  const channelHelpId = `${id}-channel-help`
  const saved = channel
    ? (administrators.data ?? []).filter(row => row.channelId === channel && row.enabled).map(row => row.identity)
    : []
  const channelValue = channel && channelDraft?.channelId === channel ? channelDraft.value : saved
  const channelDirty = channel !== null
    && channelDraft?.channelId === channel
    && administratorSignature(channelValue) !== administratorSignature(saved)
  const channelInvalid = channelValue.length > 100 || channelValue.some(name => !isValidChannelAdministrator(name))
  const save = useMutation({
    mutationFn: (input: { channelId: ChannelScope, administrators: string[] }) => putApiSupermeshChannelIdAdministrators({ id: input.channelId }, { administrators: input.administrators }),
    onMutate: () => setNotice(null),
    onSuccess: () => {
      setChannelDraft(null)
      setNotice('saved')
    },
    onError: () => setNotice('failed'),
    onSettled: () => client.invalidateQueries({ queryKey: keys.administrator }),
  })
  const options = [
    { id: 'all', label: t('settingAdministratorsAllChannels') },
    ...CHANNEL_SCOPES.map(item => ({ id: item.id, label: t(item.labelKey) })),
  ]
  const currentLabel = options.find(item => item.id === scope)?.label ?? ''
  const selectScope = (next: Scope): void => {
    setScope(next)
    setScopeOpen(false)
    setChannelDraft(null)
    setNotice(null)
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAdministratorsScope')}</span>
        <Menu
          open={scopeOpen}
          onClose={() => setScopeOpen(false)}
          items={options.map(option => ({ id: option.id, label: option.label }))}
          selectedId={scope}
          onSelect={selected => selectScope(selected as Scope)}
          align="start"
          side="bottom"
          portal
          anchor={(
            <button
              type="button"
              disabled={disabled || save.isPending}
              aria-haspopup="menu"
              aria-expanded={scopeOpen}
              aria-label={t('settingAdministratorsScope')}
              onClick={() => setScopeOpen(open => !open)}
              className="inline-flex h-8 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2) pr-2 pl-2.5 text-xs leading-4 font-normal text-(--dsw-alias-label-primary) outline-none transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) aria-[expanded=true]:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
            >
              <span className="truncate">{currentLabel}</span>
              <IconChevronDownOutlineRegular size={15} className={`flex-none translate-y-[0.5px] text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${scopeOpen ? 'rotate-180' : ''}`} />
            </button>
          )}
        />
      </div>
      {scope === 'all'
        ? (
            <>
              <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('settingAdministratorsAllHelp')}</p>
              <AdministratorsInput
                id={`${id}-all-administrators`}
                value={value}
                disabled={disabled}
                invalid={invalid}
                describedBy={describedBy}
                onChange={onChange}
              />
            </>
          )
        : (
            <>
              <p id={channelHelpId} className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('settingAdministratorsChannelHelp', { name: currentLabel })}</p>
              {administrators.error && <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{t('settingChannelAdministratorsLoadFailed')}</p>}
              {!administrators.error && !administrators.data && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">加载中…</p>}
              {!administrators.error && administrators.data && channel && (
                <>
                  <AdministratorsInput
                    id={`${id}-${channel}-administrators`}
                    value={channelValue}
                    disabled={disabled || save.isPending}
                    invalid={channelInvalid}
                    describedBy={channelHelpId}
                    onChange={(next) => {
                      setChannelDraft({ channelId: channel, value: next })
                      setNotice(null)
                    }}
                    opaque
                    placeholderKey="settingChannelAdministratorsPlaceholder"
                    invalidKey="settingChannelAdministratorsInvalid"
                  />
                  {channelDirty && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="primary" disabled={disabled || save.isPending || channelInvalid} onClick={() => save.mutate({ channelId: channel, administrators: channelValue })}>
                        {t(save.isPending ? 'channelSaving' : 'settingSave')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={save.isPending}
                        onClick={() => {
                          setChannelDraft(null)
                          setNotice(null)
                        }}
                      >
                        {t('settingDiscard')}
                      </Button>
                    </div>
                  )}
                  {notice === 'saved' && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingChannelAdministratorsSaved', { name: currentLabel })}</p>}
                  {notice === 'failed' && <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{t('settingChannelAdministratorsSaveFailed')}</p>}
                </>
              )}
            </>
          )}
    </div>
  )
}
