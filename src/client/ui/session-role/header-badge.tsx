import type { SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useQuery } from '@tanstack/react-query'
import { getApiSupermeshSessionRole } from '@/client/apis'
import { keys } from '@/client/config/query-keys'
import { useTranslation } from '@/client/hooks/use-translation'
import { resolveSessionRole, sessionRoleCopy } from '@/client/ui/session-role/role'

function presetOf(session: Pick<SessionSummary, 'projectionValues'> | undefined): string | undefined {
  const value = session?.projectionValues?.agentPreset
  return typeof value === 'string' ? value : undefined
}

export function SessionRoleHeaderBadge({ sessionId, useSessions }: Pick<PropsRuntime<'conversation.session.header.actions'>, 'sessionId' | 'useSessions'>) {
  const { t } = useTranslation()
  const sessionPreset = useSessions(snapshot => presetOf(snapshot.byId[sessionId]))
  const { data } = useQuery({ queryKey: keys.sessionRole, queryFn: () => getApiSupermeshSessionRole() })
  const role = resolveSessionRole(sessionId, data?.sessions, sessionPreset)
  // 编排会话（主编排 / 项目编排 / 协调）的身份由标题表达，执行会话才保留角色 chip。
  if (role !== 'worker')
    return null
  const copy = sessionRoleCopy(role)
  return (
    <span className="inline-flex shrink-0 items-center" title={t(copy.hintKey)}>
      <Tag tone={copy.tone}>{t(copy.labelKey)}</Tag>
    </span>
  )
}
