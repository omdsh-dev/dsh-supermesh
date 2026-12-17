import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getApiSupermeshAdministrator, getApiSupermeshChannel, getApiSupermeshSetting } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { ChannelAdministratorRow } from '@/client/pages/setting/components/channel-administrator-row'

export function ChannelAdministrators(): ReactNode {
  const { t } = useTranslation()
  const channels = useQuery({ queryKey: keys.channel, queryFn: () => getApiSupermeshChannel() })
  const administrators = useQuery({ queryKey: keys.administrator, queryFn: () => getApiSupermeshAdministrator() })
  const setting = useQuery({ queryKey: keys.setting, queryFn: () => getApiSupermeshSetting() })
  const error = channels.error ?? administrators.error ?? setting.error
  const legacy = setting.data?.administrators ?? []
  return (
    <section className="overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)" aria-labelledby="channel-administrators-title">
      <header className="px-5 py-4">
        <h3 id="channel-administrators-title" className="m-0 text-sm font-medium text-(--dsw-alias-label-primary)">{t('settingChannelAdministrators')}</h3>
        <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{t('settingChannelAdministratorsHelp')}</p>
      </header>
      {error && <p role="alert" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs text-(--dsw-alias-state-error-primary)">{t('settingChannelAdministratorsLoadFailed')}</p>}
      {!error && (!channels.data || !administrators.data) && <p role="status" className="m-0 border-t border-(--dsw-alias-border-l3) px-5 py-4 text-xs text-(--dsw-alias-label-secondary)">加载中…</p>}
      {!error && channels.data && administrators.data && (
        <>
          {legacy.length > 0 && (
            <div className="border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-card-fill) px-5 py-3 text-xs leading-5">
              <p className="m-0 font-medium text-(--dsw-alias-label-primary)">{t('settingLegacyAdministratorsNotice', { count: legacy.length })}</p>
              <p className="m-0 mt-0.5 text-(--dsw-alias-label-secondary)">{t('settingLegacyAdministratorsHelp')}</p>
              <p className="m-0 mt-1 font-mono text-[11px] text-(--dsw-alias-label-tertiary) [overflow-wrap:anywhere]">{legacy.join(', ')}</p>
            </div>
          )}
          <div className="flex flex-col divide-y divide-(--dsw-alias-border-l3) border-t border-(--dsw-alias-border-l3)">
            {channels.data.map(channel => (
              <ChannelAdministratorRow
                key={channel.id}
                channel={{ id: channel.id, name: channel.name }}
                identities={administrators.data.filter(row => row.channelId === channel.id && row.enabled).map(row => row.identity)}
                legacy={legacy}
              />
            ))}
          </div>
        </>
      )}
    </section>
  )
}
