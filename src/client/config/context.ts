import type { PropsStore } from '@deepseek-ai/dsh-client-store'
import type { RenderFactorySlot } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { T } from '@/client/locale'
import type { store } from '@/client/store'
import type { ClientContext } from '@/client/types/context'
import { noop } from '@reause/core'
import { createContext } from 'react'

export type AppStore = PropsStore<typeof store>
export type AppStoreState = Parameters<Parameters<AppStore['useStore']>[0]>[0]

export interface PluginContextValue extends Partial<AppStore> {
  ctx: ClientContext
  t: T
  renderFactorySlot?: RenderFactorySlot
}

export const PluginContext = createContext<PluginContextValue>({
  ctx: {} as ClientContext,
  t: noop as unknown as T,
  useStore: {} as AppStore['useStore'],
  actions: {} as AppStore['actions'],
})
