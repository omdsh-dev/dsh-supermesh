import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import { useTranslation } from '@/client/hooks/use-translation'

export function Environment({ channel, description }: { channel?: GetApiSupermeshChannelResponse[number], description: string }): ReactNode {
  const { t } = useTranslation()
  const locations = channel?.credentialLocations ?? []
  const account = channel?.accounts.find(item => item.role === 'bot')?.name
  const site = channel?.host || channel?.defaultHost
  const url = site && URL.canParse(site) ? new URL(site) : null
  const host = url && ['https:', 'http:'].includes(url.protocol) ? url.origin : null
  const commonPath = locations.every(item => item.path === locations[0]?.path) ? locations[0]?.path : undefined
  return (
    <aside className="flex min-w-0 flex-col gap-3 px-1 pt-3">
      <h3 className="m-0 text-[13px] font-medium">{t('channelIdentity')}</h3>
      <dl className="m-0 flex min-w-0 flex-col gap-3 text-xs leading-5 [overflow-wrap:anywhere]">
        {host && (
          <div>
            <dt className="text-(--dsw-alias-label-secondary)">{t('channelSite')}</dt>
            <dd className="m-0 select-text">{host}</dd>
          </div>
        )}
        {account && (
          <div>
            <dt className="text-(--dsw-alias-label-secondary)">{t('channelAccount')}</dt>
            <dd className="m-0 select-text">{account}</dd>
          </div>
        )}
        {commonPath && (
          <div>
            <dt className="text-(--dsw-alias-label-secondary)">{t(locations.every(item => item.source === 'unset') ? 'channelCredentialTarget' : 'channelCredentialLocation')}</dt>
            <dd className="m-0 font-mono select-text">{commonPath}</dd>
          </div>
        )}
        <div>
          <dt className="text-(--dsw-alias-label-secondary)">{t('channelCredentialRefs')}</dt>
          {locations.map(item => (
            <dd key={item.ref} className="m-0 select-text">
              <span className="font-mono">{item.ref}</span>
              {item.source === 'unset' && <span className="ml-2 text-(--dsw-alias-label-tertiary)">{t('channelNotConfigured')}</span>}
              {item.source === 'env' && <span className="ml-2 text-(--dsw-alias-label-secondary)">{t('channelCredentialEnv')}</span>}
              {!commonPath && item.path && <span className="block font-mono text-(--dsw-alias-label-secondary)">{item.path}</span>}
              {!item.path && (item.source === 'user-env' || item.source === 'project-env') && <span className="ml-2">{item.source}</span>}
            </dd>
          ))}
          {!locations.length && <dd className="m-0">{t(!channel ? 'commonLoading' : channel.hasCredential ? 'channelConfigured' : 'channelNotConfigured')}</dd>}
        </div>
      </dl>
      <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{description}</p>
      <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('channelSecurityNotice')}</p>
    </aside>
  )
}
