import type { ReactNode } from 'react'
import type { PatchApiSupermeshChatObserverCriteriaBody } from '@/client/apis/index.type'
import type { ChatRoomDetailData } from '@/client/pages/chat/model'
import { Button, IconChevronDownOutlineRegular, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { isChatChannelId } from '@/channel/chat/registry'
import { patchApiSupermeshChatObserverCriteria } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import {
  isTopicListValid,
  MAX_OBSERVER_INSTRUCTIONS_LENGTH,
  ObserverTopicList,
} from '@/client/pages/channel/detail/components/chat-groups'
import { formatShortTime } from '@/client/pages/chat/model'

interface CriteriaDraft {
  instructions: string
  focusTopics: string[]
  ignoreTopics: string[]
  triggerKeywords: string[]
  reason: string
}

function sameDraft(left: Omit<CriteriaDraft, 'reason'>, right: Omit<CriteriaDraft, 'reason'>): boolean {
  return JSON.stringify({
    instructions: left.instructions.trim(),
    focusTopics: left.focusTopics.map(item => item.trim()).filter(Boolean),
    ignoreTopics: left.ignoreTopics.map(item => item.trim()).filter(Boolean),
    triggerKeywords: left.triggerKeywords.map(item => item.trim()).filter(Boolean),
  }) === JSON.stringify({
    instructions: right.instructions.trim(),
    focusTopics: right.focusTopics.map(item => item.trim()).filter(Boolean),
    ignoreTopics: right.ignoreTopics.map(item => item.trim()).filter(Boolean),
    triggerKeywords: right.triggerKeywords.map(item => item.trim()).filter(Boolean),
  })
}

export function ObserverRules({
  detail,
}: {
  detail: ChatRoomDetailData
}): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const baseId = useId()
  const { room, channel, rules } = detail

  const groupBaseline: Omit<CriteriaDraft, 'reason'> = {
    instructions: rules.groupCriteria.instructions ?? '',
    focusTopics: [...(rules.groupCriteria.focusTopics ?? [])],
    ignoreTopics: [...(rules.groupCriteria.ignoreTopics ?? [])],
    triggerKeywords: [...(rules.groupCriteria.triggerKeywords ?? [])],
  }
  const channelBaseline: Omit<CriteriaDraft, 'reason'> = {
    instructions: rules.channelCriteria.instructions,
    focusTopics: [...rules.channelCriteria.focusTopics],
    ignoreTopics: [...rules.channelCriteria.ignoreTopics],
    triggerKeywords: [...(rules.channelCriteria.triggerKeywords ?? [])],
  }

  const [groupDraft, setGroupDraft] = useState<CriteriaDraft | null>(null)
  const [channelOpen, setChannelOpen] = useState(false)
  const [channelDraft, setChannelDraft] = useState<CriteriaDraft | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const effectiveGroup: CriteriaDraft = groupDraft ?? { ...groupBaseline, reason: '' }
  const effectiveChannel: CriteriaDraft = channelDraft ?? { ...channelBaseline, reason: '' }

  const groupDirty = groupDraft !== null && !sameDraft(groupDraft, groupBaseline)
  const channelDirty = channelDraft !== null && !sameDraft(channelDraft, channelBaseline)

  const groupValid = effectiveGroup.instructions.trim().length <= MAX_OBSERVER_INSTRUCTIONS_LENGTH
    && isTopicListValid(effectiveGroup.focusTopics)
    && isTopicListValid(effectiveGroup.ignoreTopics)
    && isTopicListValid(effectiveGroup.triggerKeywords)
  const channelValid = effectiveChannel.instructions.trim().length <= MAX_OBSERVER_INSTRUCTIONS_LENGTH
    && isTopicListValid(effectiveChannel.focusTopics)
    && isTopicListValid(effectiveChannel.ignoreTopics)
    && isTopicListValid(effectiveChannel.triggerKeywords)

  const saveMutation = useMutation({
    mutationFn: (body: PatchApiSupermeshChatObserverCriteriaBody) => patchApiSupermeshChatObserverCriteria(body),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: keys.chat }),
      client.invalidateQueries({ queryKey: keys.channel, exact: true }),
    ]),
  })

  const saveScope = (scope: 'group' | 'channel'): void => {
    const draft = scope === 'group' ? effectiveGroup : effectiveChannel
    const valid = scope === 'group' ? groupValid : channelValid
    if (!valid || saveMutation.isPending)
      return
    setNotice(null)
    setErrorMessage(null)
    const body: PatchApiSupermeshChatObserverCriteriaBody = {
      ...(isChatChannelId(room.channelId) ? { channelId: room.channelId } : {}),
      ...(scope === 'group' ? { chatId: room.chatId, scope: 'group' } : { scope: 'channel' }),
      instructions: draft.instructions.trim(),
      replaceFocusTopics: draft.focusTopics.map(item => item.trim()).filter(Boolean),
      replaceIgnoreTopics: draft.ignoreTopics.map(item => item.trim()).filter(Boolean),
      replaceTriggerKeywords: draft.triggerKeywords.map(item => item.trim()).filter(Boolean),
      ...(draft.reason.trim() ? { reason: draft.reason.trim() } : {}),
    }
    saveMutation.mutate(body, {
      onSuccess: () => {
        if (scope === 'group')
          setGroupDraft(null)
        else
          setChannelDraft(null)
        setNotice(t('chatRulesSaved'))
      },
      onError: (error: unknown) => {
        const message = error instanceof Error ? error.message : ''
        setErrorMessage(t('chatRulesSaveFailed', { error: message }))
      },
    })
  }

  return (
    <div className="flex min-w-0 flex-col divide-y divide-(--dsw-alias-border-l3)">
      <section className="flex flex-col gap-3 px-4 py-4">
        <div>
          <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
            {t('chatRulesEffectiveTitle')}
          </h4>
          <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
            {t('chatRulesEffectiveDescription')}
          </p>
        </div>

        <div className="grid gap-3 @min-[600px]:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] leading-4 font-medium text-(--dsw-alias-label-secondary)">
              {t('channelChatObserverFocusTopics')}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {rules.inheritedFocusTopics.map(topic => (
                <span key={`inh-f-${topic}`} className="inline-flex items-center gap-1 rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-2 py-0.5 text-xs text-(--dsw-alias-label-primary)">
                  <span>{topic}</span>
                  <span className="text-[10px] text-(--dsw-alias-label-tertiary)">{t('chatRulesInheritedTag')}</span>
                </span>
              ))}
              {rules.ownFocusTopics.map(topic => (
                <span key={`own-f-${topic}`} className="inline-flex items-center gap-1 rounded-md border border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-card-fill) px-2 py-0.5 text-xs text-(--dsw-alias-label-primary)">
                  <span>{topic}</span>
                  <span className="text-[10px] text-(--dsw-alias-state-business-primary)">{t('chatRulesGroupOwnTag')}</span>
                </span>
              ))}
              {rules.inheritedFocusTopics.length === 0 && rules.ownFocusTopics.length === 0 && (
                <span className="text-xs text-(--dsw-alias-label-tertiary)">{t('chatRulesEmptyList')}</span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] leading-4 font-medium text-(--dsw-alias-label-secondary)">
              {t('channelChatObserverIgnoreTopics')}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {rules.inheritedIgnoreTopics.map(topic => (
                <span key={`inh-i-${topic}`} className="inline-flex items-center gap-1 rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-2 py-0.5 text-xs text-(--dsw-alias-label-secondary)">
                  <span>{topic}</span>
                  <span className="text-[10px] text-(--dsw-alias-label-tertiary)">{t('chatRulesInheritedTag')}</span>
                </span>
              ))}
              {rules.ownIgnoreTopics.map(topic => (
                <span key={`own-i-${topic}`} className="inline-flex items-center gap-1 rounded-md border border-(--dsw-alias-border-l2) bg-(--dsw-alias-card-fill) px-2 py-0.5 text-xs text-(--dsw-alias-label-primary)">
                  <span>{topic}</span>
                  <span className="text-[10px] text-(--dsw-alias-state-business-primary)">{t('chatRulesGroupOwnTag')}</span>
                </span>
              ))}
              {rules.inheritedIgnoreTopics.length === 0 && rules.ownIgnoreTopics.length === 0 && (
                <span className="text-xs text-(--dsw-alias-label-tertiary)">{t('chatRulesEmptyList')}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] leading-4 font-medium text-(--dsw-alias-label-secondary)">
            {t('channelChatTriggerKeywords')}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(rules.effectiveCriteria.triggerKeywords ?? []).map(keyword => (
              <span key={`eff-kw-${keyword}`} className="inline-flex items-center gap-1 rounded-md border border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-card-fill) px-2 py-0.5 text-xs text-(--dsw-alias-label-primary)">
                <span>{keyword}</span>
              </span>
            ))}
            {(rules.effectiveCriteria.triggerKeywords ?? []).length === 0 && (
              <span className="text-xs text-(--dsw-alias-label-tertiary)">{t('chatRulesEmptyList')}</span>
            )}
          </div>
        </div>

        {rules.effectiveCriteria.instructions && (
          <p className="m-0 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-3 py-2 text-xs leading-5 whitespace-pre-wrap text-(--dsw-alias-label-secondary)">
            {rules.effectiveCriteria.instructions}
          </p>
        )}
      </section>

      {notice && (
        <p role="status" className="m-0 px-4 py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">
          {notice}
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="m-0 px-4 py-2 text-xs leading-5 text-(--dsw-alias-state-error-primary)">
          {errorMessage}
        </p>
      )}

      {room.scope === 'group' && (
        <section className="flex flex-col gap-3 px-4 py-4">
          <div>
            <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
              {t('chatRulesGroupSectionTitle')}
            </h4>
            <p className="m-0 mt-0.5 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              {t('chatRulesGroupSectionDescription')}
            </p>
          </div>

          <div className="grid gap-3 @min-[600px]:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span id={`${baseId}-g-focus-label`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                {t('channelChatObserverFocusTopics')}
              </span>
              <ObserverTopicList
                id={`${baseId}-g-focus`}
                value={effectiveGroup.focusTopics}
                disabled={saveMutation.isPending}
                describedBy={`${baseId}-g-focus-label`}
                onChange={focusTopics => setGroupDraft({ ...effectiveGroup, focusTopics })}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span id={`${baseId}-g-ignore-label`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                {t('channelChatObserverIgnoreTopics')}
              </span>
              <ObserverTopicList
                id={`${baseId}-g-ignore`}
                value={effectiveGroup.ignoreTopics}
                disabled={saveMutation.isPending}
                describedBy={`${baseId}-g-ignore-label`}
                onChange={ignoreTopics => setGroupDraft({ ...effectiveGroup, ignoreTopics })}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span id={`${baseId}-g-kw-label`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
              {t('channelChatTriggerKeywords')}
            </span>
            <ObserverTopicList
              id={`${baseId}-g-kw`}
              value={effectiveGroup.triggerKeywords}
              disabled={saveMutation.isPending}
              describedBy={`${baseId}-g-kw-label`}
              onChange={triggerKeywords => setGroupDraft({ ...effectiveGroup, triggerKeywords })}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-g-inst`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
              {t('channelChatObserverInstructions')}
            </label>
            <textarea
              id={`${baseId}-g-inst`}
              rows={2}
              maxLength={MAX_OBSERVER_INSTRUCTIONS_LENGTH}
              value={effectiveGroup.instructions}
              disabled={saveMutation.isPending}
              placeholder={t('channelChatGroupObserverInstructionsPlaceholder')}
              onChange={event => setGroupDraft({ ...effectiveGroup, instructions: event.target.value })}
              className="min-h-[56px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
            />
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div className="min-w-48 flex-1">
              <label htmlFor={`${baseId}-g-reason`} className="mb-1 block text-[11px] leading-4 text-(--dsw-alias-label-secondary)">
                {t('chatRulesReasonLabel')}
              </label>
              <Input
                id={`${baseId}-g-reason`}
                value={effectiveGroup.reason}
                disabled={saveMutation.isPending}
                placeholder={t('chatRulesReasonPlaceholder')}
                className="!text-xs"
                onChange={event => setGroupDraft({ ...effectiveGroup, reason: event.target.value })}
              />
            </div>
            <div className="flex items-center gap-2">
              {groupDirty && (
                <Button size="sm" variant="ghost" disabled={saveMutation.isPending} onClick={() => setGroupDraft(null)}>
                  {t('settingCancel')}
                </Button>
              )}
              <Button
                size="sm"
                variant="primary"
                disabled={!groupDirty || !groupValid || saveMutation.isPending}
                onClick={() => saveScope('group')}
              >
                {saveMutation.isPending ? t('chatRulesSaving') : t('chatRulesSaveGroup')}
              </Button>
            </div>
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3 px-4 py-3.5">
        <button
          type="button"
          aria-expanded={channelOpen}
          aria-controls={`${baseId}-ch-panel`}
          onClick={() => setChannelOpen(open => !open)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-1 py-1 text-left outline-none hover:bg-(--dsw-alias-interactive-bg-hover) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary)"
        >
          <span className="inline-flex items-center gap-1.5 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
            <IconChevronDownOutlineRegular size={14} className={`flex-none text-(--dsw-alias-label-tertiary) transition-transform duration-120 ${channelOpen ? '' : '-rotate-90'}`} />
            <span>{t('chatRulesChannelSectionTitle', { channel: channel.name })}</span>
          </span>
          <span className="text-[11px] text-(--dsw-alias-label-tertiary)">
            {t('chatRulesScopeChannel')}
          </span>
        </button>

        {channelOpen && (
          <div id={`${baseId}-ch-panel`} className="flex flex-col gap-3 px-1">
            <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              {t('chatRulesChannelSectionDescription')}
            </p>
            <div className="grid gap-3 @min-[600px]:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span id={`${baseId}-c-focus-label`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                  {t('channelChatObserverFocusTopics')}
                </span>
                <ObserverTopicList
                  id={`${baseId}-c-focus`}
                  value={effectiveChannel.focusTopics}
                  disabled={saveMutation.isPending}
                  describedBy={`${baseId}-c-focus-label`}
                  onChange={focusTopics => setChannelDraft({ ...effectiveChannel, focusTopics })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <span id={`${baseId}-c-ignore-label`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                  {t('channelChatObserverIgnoreTopics')}
                </span>
                <ObserverTopicList
                  id={`${baseId}-c-ignore`}
                  value={effectiveChannel.ignoreTopics}
                  disabled={saveMutation.isPending}
                  describedBy={`${baseId}-c-ignore-label`}
                  onChange={ignoreTopics => setChannelDraft({ ...effectiveChannel, ignoreTopics })}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span id={`${baseId}-c-kw-label`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                {t('channelChatTriggerKeywords')}
              </span>
              <ObserverTopicList
                id={`${baseId}-c-kw`}
                value={effectiveChannel.triggerKeywords}
                disabled={saveMutation.isPending}
                describedBy={`${baseId}-c-kw-label`}
                onChange={triggerKeywords => setChannelDraft({ ...effectiveChannel, triggerKeywords })}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-c-inst`} className="text-xs font-medium text-(--dsw-alias-label-primary)">
                {t('channelChatObserverInstructions')}
              </label>
              <textarea
                id={`${baseId}-c-inst`}
                rows={2}
                maxLength={MAX_OBSERVER_INSTRUCTIONS_LENGTH}
                value={effectiveChannel.instructions}
                disabled={saveMutation.isPending}
                placeholder={t('channelChatObserverInstructionsPlaceholder')}
                onChange={event => setChannelDraft({ ...effectiveChannel, instructions: event.target.value })}
                className="min-h-[56px] w-full resize-y rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 py-1.5 font-[inherit] text-xs leading-5 text-(--dsw-alias-label-primary) outline-none transition-colors placeholder:text-(--dsw-alias-label-dimmed) focus:border-(--dsw-alias-state-business-primary) disabled:cursor-default disabled:text-(--dsw-alias-label-dimmed)"
              />
            </div>

            <div className="flex flex-wrap items-end gap-2.5">
              <div className="min-w-48 flex-1">
                <label htmlFor={`${baseId}-c-reason`} className="mb-1 block text-[11px] leading-4 text-(--dsw-alias-label-secondary)">
                  {t('chatRulesReasonLabel')}
                </label>
                <Input
                  id={`${baseId}-c-reason`}
                  value={effectiveChannel.reason}
                  disabled={saveMutation.isPending}
                  placeholder={t('chatRulesReasonPlaceholder')}
                  className="!text-xs"
                  onChange={event => setChannelDraft({ ...effectiveChannel, reason: event.target.value })}
                />
              </div>
              <div className="flex items-center gap-2">
                {channelDirty && (
                  <Button size="sm" variant="ghost" disabled={saveMutation.isPending} onClick={() => setChannelDraft(null)}>
                    {t('settingCancel')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!channelDirty || !channelValid || saveMutation.isPending}
                  onClick={() => saveScope('channel')}
                >
                  {saveMutation.isPending ? t('chatRulesSaving') : t('chatRulesSaveChannel')}
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2.5 px-4 py-4">
        <h4 className="m-0 text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary)">
          {t('chatRulesChangesTitle')}
        </h4>
        {rules.changes.length === 0
          ? (
              <p className="m-0 text-xs text-(--dsw-alias-label-tertiary)">{t('chatRulesChangesEmpty')}</p>
            )
          : (
              <ul className="m-0 flex list-none flex-col divide-y divide-(--dsw-alias-border-l3) rounded-xl border border-(--dsw-alias-border-l3) p-0">
                {rules.changes.slice(0, 15).map(change => (
                  <li key={change.id} className="flex flex-col gap-1 px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Tag tone={change.actor === 'human' ? 'neutral' : 'info'}>
                          {t(change.actor === 'orchestrator' ? 'chatRulesActorOrchestrator' : change.actor === 'reception' ? 'chatRulesActorReception' : 'chatRulesActorHuman')}
                        </Tag>
                        <Tag tone="quiet">
                          {t(change.scope === 'group' ? 'chatRulesScopeGroup' : 'chatRulesScopeChannel')}
                        </Tag>
                      </div>
                      <span className="text-[11px] leading-4 text-(--dsw-alias-label-tertiary) tabular-nums">
                        {formatShortTime(change.at)}
                      </span>
                    </div>
                    {change.reason && (
                      <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-primary)">{change.reason}</p>
                    )}
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] leading-4 text-(--dsw-alias-label-secondary)">
                      {change.after.focusTopics && (
                        <span>{`${t('channelChatObserverFocusTopics')}：${change.after.focusTopics.join('、') || t('chatRulesEmptyList')}`}</span>
                      )}
                      {change.after.ignoreTopics && (
                        <span>{`${t('channelChatObserverIgnoreTopics')}：${change.after.ignoreTopics.join('、') || t('chatRulesEmptyList')}`}</span>
                      )}
                      {change.after.triggerKeywords && (
                        <span>{`${t('channelChatTriggerKeywords')}：${change.after.triggerKeywords.join('、') || t('chatRulesEmptyList')}`}</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
      </section>
    </div>
  )
}
