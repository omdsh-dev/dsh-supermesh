import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReactNode } from 'react'
import { createContext, useContext, useMemo } from 'react'

const TicketSessions = createContext<ReadonlyMap<string, SessionId>>(new Map())

export function TicketSessionsProvider({ useSessions, useWorkspaces, children }: Pick<PropsRuntime<'main'>, 'useSessions' | 'useWorkspaces'> & { children: ReactNode }) {
  const ids = useSessions(state => state.ids)
  const archived = useWorkspaces(state => state.phase === 'ready' ? state.archivedSessionIds : null)
  const sessions = useMemo(() => {
    const available = new Map<string, SessionId>()
    if (archived) {
      for (const id of ids)
        available.set(id, id)
      for (const id of archived)
        available.delete(id)
    }
    return available
  }, [ids, archived])
  return <TicketSessions.Provider value={sessions}>{children}</TicketSessions.Provider>
}

export function useTicketSessions() {
  return useContext(TicketSessions)
}
