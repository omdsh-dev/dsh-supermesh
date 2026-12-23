import type { ReactNode } from 'react'
import type { GetApiSupermeshChannelResponse } from '@/client/apis/index.type'
import { IconEyeOffOutlineRegular, IconEyeOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/channel/detail/components/section'

function CredentialPath({ path }: { path: string }): ReactNode {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  const label = t(visible ? 'channelCredentialHidePath' : 'channelCredentialShowPath')
  const Icon = visible ? IconEyeOffOutlineRegular : IconEyeOutlineRegular
  const separator = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return (
    <span className="flex min-w-0 items-center gap-1">
      <span className="min-w-0 font-mono select-text">{visible ? path : separator < 0 ? '••••' : `…${path.slice(separator)}`}</span>
      <button
        type="button"
        aria-label={label}
        title={label}
        className="-my-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary) focus-visible:outline-2 focus-visible:outline-(--dsw-alias-state-business-primary)"
        onClick={() => setVisible(current => !current)}
      >
        <Icon size={16} aria-hidden="true" />
      </button>
    </span>
  )
}

export function Environment({ channel, description }: { channel?: GetApiSupermeshChannelResponse[number], description: string }): ReactNode {
  const { t } = useTranslation()
  const locations = channel?.credentialLocations ?? []
  const account = channel?.accounts.find(item => item.role === 'bot')?.name
  const site = channel?.host || channel?.defaultHost
  const url = site && URL.canParse(site) ? new URL(site) : null
  const host = url && ['https:', 'http:'].includes(url.protocol) ? url.origin : null
  const commonPath = locations.every(item => item.path === locations[0]?.path) ? locations[0]?.path : undefined
  return (
    <aside className="flex min-w-0 flex-col gap-2">
      <Section title={t('channelIdentity')} description={description}>
        <dl className="m-0 flex min-w-0 flex-col gap-4 text-xs leading-4 [overflow-wrap:anywhere] [&_dd]:mt-1">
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
              <dd className="m-0"><CredentialPath key={`${channel?.id}:${commonPath}`} path={commonPath} /></dd>
            </div>
          )}
          <div>
            <dt className="text-(--dsw-alias-label-secondary)">{t('channelCredentialRefs')}</dt>
            {locations.map(item => (
              <dd key={`${channel?.id}:${item.ref}`} className="m-0 select-text">
                <span className="font-mono">{item.ref}</span>
                {item.source === 'unset' && <span className="ml-2 text-(--dsw-alias-label-tertiary)">{t('channelNotConfigured')}</span>}
                {item.source === 'env' && <span className="ml-2 text-(--dsw-alias-label-secondary)">{t('channelCredentialEnv')}</span>}
                {!commonPath && item.path && <CredentialPath key={item.path} path={item.path} />}
                {!item.path && (item.source === 'user-env' || item.source === 'project-env') && <span className="ml-2">{item.source}</span>}
              </dd>
            ))}
            {!locations.length && <dd className="m-0">{t(!channel ? 'commonLoading' : channel.hasCredential ? 'channelConfigured' : 'channelNotConfigured')}</dd>}
          </div>
        </dl>
      </Section>
      <p className="m-0 px-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{t('channelSecurityNotice')}</p>
    </aside>
  )
}
