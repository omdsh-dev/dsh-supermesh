import type { ChatDriver } from '@/channel/chat/types'
import type { ChatCapability, ChatChannelId } from '@/types/chat'

const drivers = new Map<string, ChatDriver>()
const builtinIds: ChatChannelId[] = ['feishu', 'qq', 'wechat', 'ds-bot']
const builtinNames = new Set<string>(builtinIds)

export function registerChatDriver(driver: ChatDriver): void {
  drivers.set(driver.id, driver)
}

export function getChatDriver(id: string): ChatDriver | undefined {
  return drivers.get(id)
}

export function listChatDrivers(): ChatDriver[] {
  return [...drivers.values()]
}

export function listChatChannelIds(): ChatChannelId[] {
  if (drivers.size > 0)
    return listChatDrivers().map(driver => driver.id)
  return [...builtinIds]
}

export function isChatChannelId(value: string): value is ChatChannelId {
  return drivers.has(value) || builtinNames.has(value)
}

export function isPrivateChatChannel(id: ChatChannelId): boolean {
  const driver = drivers.get(id)
  if (driver)
    return hasDriverCapability(driver.capabilities, 'private_only')
  return id === 'wechat'
}

export function listCollaborativeChatChannelIds(): ChatChannelId[] {
  return listChatChannelIds().filter(id => !isPrivateChatChannel(id))
}

export function hasDriverCapability(
  capabilities: ReadonlySet<ChatCapability> | readonly ChatCapability[],
  capability: ChatCapability,
): boolean {
  if (capabilities instanceof Set)
    return capabilities.has(capability)
  return (capabilities as readonly ChatCapability[]).includes(capability)
}

export function listDriverCapabilities(driver: ChatDriver): ChatCapability[] {
  return [...driver.capabilities]
}
