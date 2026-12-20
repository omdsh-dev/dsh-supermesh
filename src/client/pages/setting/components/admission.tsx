import type { ReactNode } from 'react'
import type { PatchApiSupermeshSettingBody } from '@/client/apis/index.type'
import type { DshSupermeshKey } from '@/client/locale'
import type { RuntimeSettings } from '@/client/store/setting'
import type { AdmissionCell, AdmissionDecision, AutoAcceptRule, SourceAdmissionConfig } from '@/types/admission'
import { Button, IconChevronDownOutlineRegular, IconCloseOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular, Switch, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useMemo, useState } from 'react'
import { getApiSupermeshAdministrator, getApiSupermeshChannel, postApiSupermeshChannelIdAdministratorsSync } from '@/client/apis'
import { StickySaveBar } from '@/client/components/sticky-save-bar'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { AdministratorsInput } from '@/client/pages/setting/components/administrators-input'
import { ADMISSION_CELLS, ADMISSION_DECISIONS, resolveAdmissionRow } from '@/types/admission'

const CELL_LABELS: Record<AdmissionCell, DshSupermeshKey> = {
  listedAddressed: 'settingAdmissionCellListedAddressed',
  listedUnaddressed: 'settingAdmissionCellListedUnaddressed',
  unlistedAddressed: 'settingAdmissionCellUnlistedAddressed',
  unlistedUnaddressed: 'settingAdmissionCellUnlistedUnaddressed',
}

const DECISION_LABELS: Record<AdmissionDecision, DshSupermeshKey> = {
  explicit: 'settingAdmissionDecisionExplicit',
  inferred: 'settingAdmissionDecisionInferred',
  ignore: 'settingAdmissionDecisionIgnore',
}

const GIT_SCOPES: readonly { id: string, label: DshSupermeshKey }[] = [
  { id: 'issue', label: 'settingAdmissionScopeIssue' },
  { id: 'pull', label: 'settingAdmissionScopePull' },
  { id: 'comment', label: 'settingAdmissionScopeComment' },
  { id: 'ci', label: 'settingAdmissionScopeCi' },
]

interface ScopeRow {
  id: string
  label: string
}

function validRules(rules: readonly AutoAcceptRule[]): boolean {
  const ids = new Set<string>()
  return rules.every((rule) => {
    const id = rule.id.trim()
    const name = rule.name.trim()
    const description = rule.description.trim()
    if (!id || ids.has(id) || !name || name.length > 80 || !description || description.length > 2000)
      return false
    ids.add(id)
    return true
  })
}

export function Admission({ value, baseline, pending, failed, onChange, onDiscard, onSave }: {
  value: RuntimeSettings
  baseline: RuntimeSettings
  pending: boolean
  failed: boolean
  onChange: (patch: Partial<RuntimeSettings>) => void
  onDiscard: () => void
  onSave: (patch: PatchApiSupermeshSettingBody) => Promise<void>
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const client = useQueryClient()
  const [selectedChannelId, setSelectedChannelId] = useState('')
  const [syncNotice, setSyncNotice] = useState<'saved' | 'failed' | null>(null)
  const [channelsOpen, setChannelsOpen] = useState(false)
  const channels = useQuery({ queryKey: keys.channel, queryFn: () => getApiSupermeshChannel() })
  const administrators = useQuery({ queryKey: keys.administrator, queryFn: () => getApiSupermeshAdministrator() })
  const channelList = useMemo(() => channels.data ?? [], [channels.data])
  const channelId = channelList.some(channel => channel.id === selectedChannelId)
    ? selectedChannelId
    : (channelList.find(channel => channel.id === 'github')?.id ?? channelList[0]?.id ?? '')
  const channel = channelList.find(item => item.id === channelId)
  const source: SourceAdmissionConfig = value.admission[channelId] ?? {}
  const rules = value.autoAcceptRules
  const rulesValid = validRules(rules)
  const syncChat = source.syncChat ?? ''
  const syncChatValid = syncChat.trim() === '' || /^oc_[A-Za-z0-9]+$/.test(syncChat.trim())
  const valid = rulesValid && syncChatValid
  const dirty = JSON.stringify(value.admission) !== JSON.stringify(baseline.admission)
    || JSON.stringify(value.autoAcceptRules) !== JSON.stringify(baseline.autoAcceptRules)
  const channelAdmins = (administrators.data ?? []).filter(row => row.channelId === channelId && row.enabled)
  const isFeishu = channelId === 'feishu' || channelId.startsWith('feishu:')

  const scopeRows: ScopeRow[] = (() => {
    if (channel?.category === 'git')
      return GIT_SCOPES.map(scope => ({ id: scope.id, label: t(scope.label) }))
    const groups = new Map<string, string>()
    for (const group of channel?.chatConfig?.groups ?? [])
      groups.set(group.chatId, group.name?.trim() || group.chatId)
    for (const room of channel?.knownRooms ?? []) {
      if (!groups.has(room.chatId))
        groups.set(room.chatId, room.name)
    }
    for (const room of channel?.meshRooms ?? []) {
      if (!groups.has(room.chatId))
        groups.set(room.chatId, room.name)
    }
    return [
      ...[...groups].map(([chatId, name]) => ({ id: `group:${chatId}`, label: name })),
      { id: 'group:*', label: t('settingAdmissionScopeOtherGroups') },
      { id: 'direct', label: t('settingAdmissionScopeDirect') },
    ]
  })()

  const setSource = (next: SourceAdmissionConfig): void => {
    onChange({ admission: { ...value.admission, [channelId]: next } })
  }
  const setCell = (scope: string, cell: AdmissionCell, decision: AdmissionDecision): void => {
    const scopes = { ...(source.scopes ?? {}) }
    scopes[scope] = { ...(scopes[scope] ?? {}), [cell]: decision }
    setSource({ ...source, scopes })
  }
  const setSourcePatch = (patch: Partial<SourceAdmissionConfig>): void => {
    setSource({ ...source, ...patch })
  }
  const updateRule = (ruleId: string, patch: Partial<AutoAcceptRule>): void => {
    onChange({ autoAcceptRules: rules.map(rule => rule.id === ruleId ? { ...rule, ...patch } : rule) })
  }
  const addRule = (): void => {
    onChange({ autoAcceptRules: [...rules, { id: crypto.randomUUID(), name: '', description: '', enabled: true }] })
  }
  const removeRule = (ruleId: string): void => {
    onChange({ autoAcceptRules: rules.filter(rule => rule.id !== ruleId) })
  }
  const sync = useMutation({
    mutationFn: (chatId: string) => postApiSupermeshChannelIdAdministratorsSync({ id: encodeURIComponent(channelId) }, { chatId }),
    onMutate: () => setSyncNotice(null),
    onSuccess: () => setSyncNotice('saved'),
    onError: () => setSyncNotice('failed'),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.administrator })
      void client.invalidateQueries({ queryKey: keys.channel })
    },
  })

  const syncChatId = `${id}-sync-chat`
  const syncHelpId = `${id}-sync-chat-help`

  return (
    <form
      className="flex flex-col gap-4"
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => {
        event.preventDefault()
        if (!dirty || !valid || pending)
          return
        const admission = Object.fromEntries(Object.entries(value.admission).map(([sourceId, config]) => {
          const { syncChat: rawSyncChat, ...rest } = config
          const bots = (rest.bots ?? []).map(bot => bot.trim()).filter(Boolean)
          const syncChat = rawSyncChat?.trim() ?? ''
          return [sourceId, { ...rest, ...(bots.length ? { bots } : {}), ...(syncChat ? { syncChat } : {}) }]
        }))
        const autoAcceptRules = value.autoAcceptRules.map(rule => ({ ...rule, id: rule.id.trim(), name: rule.name.trim(), description: rule.description.trim() }))
        onChange({ admission, autoAcceptRules })
        void onSave({ admission, autoAcceptRules })
      }}
    >
      <div className="rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
        <header className="px-5 py-4">
          <h3 id={`${id}-title`} className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t('settingAdmissionTitle')}</h3>
          <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAdmissionDescription')}</p>
        </header>
        <div className="flex flex-col gap-3 border-t border-(--dsw-alias-border-l3) px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('settingAutoAcceptRules')}</h4>
              <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAutoAcceptRulesHelp')}</p>
            </div>
            <Button type="button" size="sm" variant="outline" disabled={pending || rules.length >= 50} onClick={addRule} icon={<IconPlusOutlineRegular size={13} />}>
              {t('settingAutoAcceptRulesAdd')}
            </Button>
          </div>
          {!rulesValid && <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{t('settingAutoAcceptRulesInvalid')}</p>}
          {rules.length === 0
            ? <p role="status" className="m-0 rounded-xl border border-dashed border-(--dsw-alias-border-l2) px-3 py-3 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAutoAcceptRulesEmpty')}</p>
            : (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {rules.map((rule, index) => (
                    <li key={rule.id} className="flex min-w-0 flex-col gap-2 rounded-xl border border-(--dsw-alias-border-l3) px-3 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Switch checked={rule.enabled} disabled={pending} label={t('settingAutoAcceptRuleEnabled', { index: index + 1 })} onChange={enabled => updateRule(rule.id, { enabled })} />
                        <input
                          aria-label={t('settingAutoAcceptRuleName', { index: index + 1 })}
                          value={rule.name}
                          disabled={pending}
                          maxLength={80}
                          placeholder={t('settingAutoAcceptRuleNamePlaceholder')}
                          onChange={event => updateRule(rule.id, { name: event.target.value })}
                          className="h-8 min-w-0 flex-1 basis-44 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-primary) outline-none focus:border-(--dsw-alias-state-business-primary)"
                        />
                        <Button type="button" size="sm" variant="ghost" disabled={pending} aria-label={t('settingAutoAcceptRuleRemove', { name: rule.name || String(index + 1) })} onClick={() => removeRule(rule.id)} icon={<IconCloseOutlineRegular size={13} />} />
                      </div>
                      <textarea
                        aria-label={t('settingAutoAcceptRuleDescription', { index: index + 1 })}
                        value={rule.description}
                        disabled={pending}
                        rows={2}
                        maxLength={2000}
                        placeholder={t('settingAutoAcceptRuleDescriptionPlaceholder')}
                        onChange={event => updateRule(rule.id, { description: event.target.value })}
                        className="w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-2 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none focus:border-(--dsw-alias-state-business-primary)"
                      />
                    </li>
                  ))}
                </ul>
              )}
        </div>
      </div>

      <div className="rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
        <header className="px-5 py-4">
          <h3 className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t('settingAdmissionSourceTitle')}</h3>
          <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAdmissionSourceHelp')}</p>
        </header>
        <div className="flex flex-col gap-4 border-t border-(--dsw-alias-border-l3) px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAdmissionChannel')}</span>
            <div className="relative">
              <Button type="button" size="sm" variant="outline" disabled={pending || channelList.length === 0} aria-haspopup="listbox" aria-expanded={channelsOpen} onClick={() => setChannelsOpen(open => !open)}>
                <span>{channel ? (channel.name || channel.id) : t('settingAdmissionChannelEmpty')}</span>
                <IconChevronDownOutlineRegular size={14} className="text-(--dsw-alias-label-tertiary)" />
              </Button>
              {channelsOpen && (
                <ul role="listbox" aria-label={t('settingAdmissionChannel')} className="absolute z-20 mt-1 flex max-h-64 min-w-52 flex-col overflow-y-auto rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-1 shadow-lg">
                  {channelList.map(item => (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={item.id === channelId}
                        className={`w-full cursor-pointer rounded-lg border-0 bg-transparent px-2.5 py-1.5 text-left font-[inherit] text-xs ${item.id === channelId ? 'bg-(--dsw-alias-card-fill) text-(--dsw-alias-label-primary)' : 'text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-interactive-bg-hover)'}`}
                        onClick={() => {
                          setSelectedChannelId(item.id)
                          setChannelsOpen(false)
                          setSyncNotice(null)
                        }}
                      >
                        {item.name || item.id}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {channel && <Tag tone="quiet">{channel.id}</Tag>}
          </div>
          {!channel
            ? <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{channels.isLoading ? t('settingAdmissionChannelsLoading') : t('settingAdmissionChannelEmpty')}</p>
            : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] border-separate border-spacing-0 text-left text-xs">
                      <thead>
                        <tr className="text-(--dsw-alias-label-tertiary)">
                          <th className="border-b border-(--dsw-alias-border-l3) pb-2 pr-3 font-normal">{t('settingAdmissionScope')}</th>
                          {ADMISSION_CELLS.map(cell => (
                            <th key={cell} className="border-b border-(--dsw-alias-border-l3) px-2 pb-2 font-normal">{t(CELL_LABELS[cell])}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {scopeRows.map((scope) => {
                          const resolved = resolveAdmissionRow(source, channelId, scope.id)
                          return (
                            <tr key={scope.id}>
                              <th scope="row" className="border-b border-(--dsw-alias-border-l3) py-2 pr-3 align-middle font-normal text-(--dsw-alias-label-primary)">
                                <span className="block max-w-56 truncate" title={scope.label}>{scope.label}</span>
                                <span className="block font-mono text-[10px] text-(--dsw-alias-label-tertiary)">{scope.id}</span>
                              </th>
                              {ADMISSION_CELLS.map(cell => (
                                <td key={cell} className="border-b border-(--dsw-alias-border-l3) px-2 py-2">
                                  <select
                                    aria-label={`${scope.label} · ${t(CELL_LABELS[cell])}`}
                                    value={resolved[cell]}
                                    disabled={pending}
                                    onChange={event => setCell(scope.id, cell, event.target.value as AdmissionDecision)}
                                    className="h-8 w-full min-w-24 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2 font-[inherit] text-xs text-(--dsw-alias-label-primary) outline-none focus:border-(--dsw-alias-state-business-primary)"
                                  >
                                    {ADMISSION_DECISIONS.map(decision => <option key={decision} value={decision}>{t(DECISION_LABELS[decision])}</option>)}
                                  </select>
                                </td>
                              ))}
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
                    <div>
                      <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('settingAdmissionBots')}</h4>
                      <p id={`${id}-bots-help`} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAdmissionBotsHelp')}</p>
                    </div>
                    <AdministratorsInput
                      id={`${id}-bots`}
                      value={source.bots ?? []}
                      disabled={pending}
                      invalid={(source.bots ?? []).length > 100}
                      describedBy={`${id}-bots-help`}
                      onChange={bots => setSourcePatch({ bots })}
                      opaque
                      placeholderKey="settingAdmissionBotsPlaceholder"
                      invalidKey="settingAdmissionBotsInvalid"
                    />
                  </div>
                  {isFeishu && (
                    <div className="flex flex-col gap-2 border-t border-(--dsw-alias-border-l3) pt-4">
                      <div>
                        <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">{t('settingAdmissionSyncTitle')}</h4>
                        <p id={syncHelpId} className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAdmissionSyncHelp')}</p>
                      </div>
                      <div className="flex flex-wrap items-end gap-2">
                        <label htmlFor={syncChatId} className="flex min-w-56 flex-1 flex-col gap-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">
                          {t('settingAdmissionSyncChat')}
                          <input
                            id={syncChatId}
                            value={syncChat}
                            disabled={pending}
                            aria-describedby={syncHelpId}
                            aria-invalid={!syncChatValid}
                            placeholder="oc_..."
                            onChange={event => setSourcePatch(event.target.value.trim() === '' ? { syncChat: undefined } : { syncChat: event.target.value })}
                            className={`h-8 rounded-lg border bg-(--dsw-alias-bg-layer-1) px-2.5 font-mono text-xs text-(--dsw-alias-label-primary) outline-none ${syncChatValid ? 'border-(--dsw-alias-border-l3) focus:border-(--dsw-alias-state-business-primary)' : 'border-(--dsw-alias-state-error-primary)'}`}
                          />
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={pending || sync.isPending || !syncChatValid || syncChat.trim() === ''}
                          icon={<IconRefreshOutlineRegular size={13} />}
                          onClick={() => {
                            setSyncNotice(null)
                            sync.mutate(syncChat.trim())
                          }}
                        >
                          {t(sync.isPending ? 'settingAdmissionSyncRunning' : 'settingAdmissionSyncNow')}
                        </Button>
                      </div>
                      {syncNotice === 'saved' && <p role="status" className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingAdmissionSyncSaved')}</p>}
                      {syncNotice === 'failed' && <p role="alert" className="m-0 text-xs leading-5 text-(--dsw-alias-state-error-primary)">{t('settingAdmissionSyncFailed')}</p>}
                      <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('settingAdmissionSyncMembers', { count: channelAdmins.length })}</p>
                    </div>
                  )}
                  {!isFeishu && (
                    <p className="m-0 border-t border-(--dsw-alias-border-l3) pt-3 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('settingAdmissionSyncUnsupported')}</p>
                  )}
                </>
              )}
        </div>
      </div>
      <StickySaveBar
        dirty={dirty}
        valid={valid}
        pending={pending}
        submit
        error={failed ? t('settingAdmissionSaveFailed') : null}
        onDiscard={onDiscard}
      />
    </form>
  )
}
