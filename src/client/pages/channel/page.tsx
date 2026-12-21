import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import type { ChannelCategory } from '@/client/config/channels'
import type { DshSupermeshKey } from '@/client/locale'
import type { OverviewChannelKind } from '@/client/types'
import type { ChatPlatformId } from '@/types/chat'
import { Button, IconPlusOutlineRegular, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { isChatPlatformId } from '@/channel/chat/registry'
import { getApiSupermeshChannel, getApiSupermeshMainAgent, postApiSupermeshChannel } from '@/client/apis'
import { channelKindOf, channelKinds, CHANNELS } from '@/client/config/channels'
import { keys } from '@/client/config/query-keys'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Card } from '@/client/pages/channel/components/card'

type ChannelItem = GetApiSupermeshChannelResponse[number]

const CATEGORY_SECTIONS: readonly { category: ChannelCategory, label: DshSupermeshKey }[] = [
  { category: 'chat', label: 'channelCategoryChat' },
  { category: 'git', label: 'channelCategoryGit' },
  { category: 'bot', label: 'channelCategoryBot' },
]

const SECTION_SPAN: Record<ChannelCategory, string> = {
  chat: 'col-span-full',
  git: 'col-span-full @min-[880px]:col-span-2',
  bot: 'col-span-full @min-[880px]:col-span-1',
}

interface CardEntry {
  key: string
  kind: OverviewChannelKind
  channelId: string
  channel?: ChannelItem
  mainAgentName: string | null
}

export function Channel(): ReactNode {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { openChannel } = useActions()
  const { data: channels, isLoading, error } = useQuery({ queryKey: keys.channel, queryFn: () => getApiSupermeshChannel() })
  const mainAgentsQuery = useQuery({ queryKey: keys.mainAgent, queryFn: () => getApiSupermeshMainAgent() })
  const mainAgents = mainAgentsQuery.data ?? []
  const hasMultiAgents = mainAgents.length >= 2

  const [agentFilter, setAgentFilter] = useState<string>('all')
  const [creating, setCreating] = useState(false)
  const [selectedPlatform, setSelectedPlatform] = useState<ChatPlatformId | null>(null)
  const [instanceName, setInstanceName] = useState('')
  const [targetMainAgentId, setTargetMainAgentId] = useState<string>('')
  const [createError, setCreateError] = useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (body: { platform: ChatPlatformId, name?: string, mainAgentId: string }) => postApiSupermeshChannel(body),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.channel })
      void client.invalidateQueries({ queryKey: keys.mainAgent })
    },
  })

  const channelList = channels ?? []
  const dynamicPlatforms: ChatPlatformId[] = []
  for (const item of channelList) {
    if (item.category === 'chat' && item.supportsMultiInstance && isChatPlatformId(item.kind) && !dynamicPlatforms.includes(item.kind))
      dynamicPlatforms.push(item.kind)
  }
  const availablePlatforms: ChatPlatformId[] = dynamicPlatforms.length > 0
    ? dynamicPlatforms
    : channelKinds.filter((kind): kind is ChatPlatformId => CHANNELS[kind].category === 'chat' && isChatPlatformId(kind))

  const platform: ChatPlatformId = selectedPlatform && availablePlatforms.includes(selectedPlatform)
    ? selectedPlatform
    : (availablePlatforms[0] ?? 'feishu')

  const effectiveTargetAgent = targetMainAgentId || mainAgents.find(a => !a.isDefault)?.id || mainAgents[0]?.id || 'default'

  const handleCreate = (): void => {
    if (createMutation.isPending)
      return
    setCreateError(null)
    createMutation.mutate(
      {
        platform,
        mainAgentId: effectiveTargetAgent,
        ...(instanceName.trim() ? { name: instanceName.trim() } : {}),
      },
      {
        onSuccess: (created) => {
          setInstanceName('')
          setCreating(false)
          if (created?.channel?.id)
            openChannel(created.channel.id)
        },
        onError: (err: unknown) => setCreateError(err instanceof Error ? err.message : t('channelSaveFailed')),
      },
    )
  }

  const agentNameById = new Map(mainAgents.map(agent => [agent.id, agent.name]))

  const entriesByCategory = (category: ChannelCategory): CardEntry[] => {
    if (channelList.length === 0) {
      return channelKinds
        .filter(kind => CHANNELS[kind].category === category)
        .map(kind => ({
          key: kind,
          kind,
          channelId: kind,
          channel: undefined,
          mainAgentName: null,
        }))
    }

    return channelList
      .filter((item) => {
        if (item.category !== category)
          return false
        if (category === 'git' || !hasMultiAgents || agentFilter === 'all')
          return true
        return (item.mainAgentId ?? 'default') === agentFilter
      })
      .map(item => ({
        key: item.id,
        kind: item.kind ?? channelKindOf(item.id),
        channelId: item.id,
        channel: item,
        mainAgentName: hasMultiAgents && category !== 'git'
          ? (agentNameById.get(item.mainAgentId ?? 'default') ?? null)
          : null,
      }))
  }

  return (
    <section className="@container flex flex-col gap-5 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <h2 className="m-0 text-base font-medium">{t('tabChannels')}</h2>
          <p className="m-0 text-[13px] leading-5 text-(--dsw-alias-label-secondary)">{t('channelDescription')}</p>
        </div>
        {hasMultiAgents && availablePlatforms.length > 0 && (
          <Button size="sm" variant="outline" icon={<IconPlusOutlineRegular size={14} />} onClick={() => setCreating(prev => !prev)}>
            {t(creating ? 'settingCancel' : 'channelAddInstance')}
          </Button>
        )}
      </header>

      {hasMultiAgents && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAgentFilter('all')}
            className={`cursor-pointer rounded-lg border px-2.5 py-1 font-[inherit] text-xs transition-colors ${agentFilter === 'all' ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-card-fill) font-medium text-(--dsw-alias-label-primary)' : 'border-(--dsw-alias-border-l3) bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-card-fill)'}`}
          >
            {t('channelFilterAllMainAgents')}
          </button>
          {mainAgents.map(agent => (
            <button
              key={agent.id}
              type="button"
              onClick={() => setAgentFilter(agent.id)}
              className={`cursor-pointer rounded-lg border px-2.5 py-1 font-[inherit] text-xs transition-colors ${agentFilter === agent.id ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-card-fill) font-medium text-(--dsw-alias-label-primary)' : 'border-(--dsw-alias-border-l3) bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-card-fill)'}`}
            >
              {agent.name}
            </button>
          ))}
        </div>
      )}

      {creating && hasMultiAgents && availablePlatforms.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) p-4">
          <h3 className="m-0 text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelAddInstanceTitle')}</h3>
          <div className="grid gap-3 @min-[600px]:grid-cols-3">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-(--dsw-alias-label-secondary)">{t('channelAddInstancePlatform')}</span>
              <div className="flex flex-wrap gap-1.5">
                {availablePlatforms.map(item => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setSelectedPlatform(item)}
                    className={`flex-1 cursor-pointer rounded-lg border px-2.5 py-1.5 font-[inherit] text-xs transition-colors ${platform === item ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-bg-layer-1) font-medium text-(--dsw-alias-label-primary)' : 'border-(--dsw-alias-border-l3) bg-transparent text-(--dsw-alias-label-secondary)'}`}
                  >
                    {t(CHANNELS[item].label)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-(--dsw-alias-label-secondary)">{t('channelAddInstanceMainAgent')}</span>
              <select
                value={effectiveTargetAgent}
                onChange={e => setTargetMainAgentId(e.target.value)}
                className="h-8 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 font-[inherit] text-xs text-(--dsw-alias-label-primary) outline-none focus:border-(--dsw-alias-state-business-primary)"
              >
                {mainAgents.map(agent => (
                  <option key={agent.id} value={agent.id}>{agent.name}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-(--dsw-alias-label-secondary)">{t('channelAddInstanceName')}</span>
              <Input
                value={instanceName}
                maxLength={80}
                placeholder={t('channelAddInstanceNamePlaceholder')}
                className="!text-xs"
                onChange={e => setInstanceName(e.target.value)}
              />
            </div>
          </div>
          {createError && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{createError}</p>}
          <div className="flex items-center justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setCreating(false)}>{t('settingCancel')}</Button>
            <Button type="button" size="sm" variant="primary" disabled={createMutation.isPending} onClick={handleCreate}>
              {t(createMutation.isPending ? 'channelSaving' : 'channelAddInstanceCreate')}
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-x-4 gap-y-6 @min-[500px]:grid-cols-2 @min-[880px]:grid-cols-3">
        {CATEGORY_SECTIONS.map(({ category, label }) => {
          const entries = entriesByCategory(category)
          if (entries.length === 0)
            return null
          return (
            <div key={category} className={`grid min-w-0 grid-cols-subgrid gap-x-4 gap-y-2.5 ${SECTION_SPAN[category]}`}>
              <h3 className="col-span-full m-0 text-xs font-medium tracking-wide text-(--dsw-alias-label-secondary)">
                {t(label)}
              </h3>
              {entries.map(entry => (
                <Card
                  key={entry.key}
                  kind={entry.kind}
                  channelId={entry.channelId}
                  mainAgentName={entry.mainAgentName}
                  channel={entry.channel}
                  isLoading={isLoading}
                  error={error}
                />
              ))}
            </div>
          )
        })}
      </div>

      <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('channelSingleAccount')}</p>
    </section>
  )
}
