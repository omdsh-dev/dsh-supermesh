import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { Empty } from '@/client/components/empty'
import { useTranslation } from '@/client/hooks/use-translation'

export function DsBotBind({ bots, busy, onBind }: {
  bots: GetApiSupermeshChannelResponse[number]['dsBots']
  busy: boolean
  onBind: (botId: string) => void
}): ReactNode {
  const { t } = useTranslation()
  const id = useId()
  const [selectedId, setSelectedId] = useState('')
  if (!bots?.length)
    return <Empty compact title={t('channelDsBotEmpty')} description={t('channelDsBotSetup')} />

  const selected = bots.find(bot => bot.botId === selectedId)
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex min-w-0 flex-1 basis-52 flex-col gap-1.5">
        <label htmlFor={id} className="text-xs font-medium text-(--dsw-alias-label-primary)">{t('channelDsBotSelect')}</label>
        <select
          id={id}
          disabled={busy}
          value={selected?.botId ?? ''}
          className="h-8 w-full min-w-0 truncate rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2 text-xs text-(--dsw-alias-label-primary) focus-visible:ring-2 focus-visible:ring-(--dsw-alias-state-business-primary)"
          onChange={event => setSelectedId(event.currentTarget.value)}
        >
          <option value="" disabled>{t('channelDsBotPlaceholder')}</option>
          {bots.map(bot => <option key={bot.botId} value={bot.botId}>{`${bot.botName} (${bot.botId})`}</option>)}
        </select>
      </div>
      <Button size="sm" variant="primary" disabled={!selected || busy} onClick={() => selected && onBind(selected.botId)}>
        {t(busy ? 'channelSaving' : 'channelDsBotBind')}
      </Button>
    </div>
  )
}
