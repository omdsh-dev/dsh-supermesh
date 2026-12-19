import type { ChatDriver } from '@/channel/chat/types'
import type { ChatCapability, ChatChannelId, ChatPlatformId } from '@/types/chat'
import {
  deriveDriverAuthMethods,
  deriveDriverCapabilities,
  hasCapability,
  isPrivateOnly,
} from '@/channel/chat/capabilities'

const drivers = new Map<string, ChatDriver>()
const builtinIds: ChatPlatformId[] = ['feishu', 'qq', 'wechat']
const builtinNames = new Set<string>(builtinIds)

export { deriveDriverAuthMethods, deriveDriverCapabilities }

export function chatPlatformOf(value: string): ChatPlatformId | null {
  const trimmed = value.trim()
  if (!trimmed)
    return null
  const sep = trimmed.indexOf(':')
  const prefix = sep > 0 ? trimmed.slice(0, sep) : trimmed
  if (builtinNames.has(prefix) || drivers.has(prefix))
    return prefix as ChatPlatformId
  return null
}

export function isChatPlatformId(value: string): value is ChatPlatformId {
  return builtinNames.has(value) || drivers.has(value)
}

export function registerChatDriver(driver: ChatDriver): void {
  drivers.set(driver.id, driver)
}

export function getChatDriver(id: string): ChatDriver | undefined {
  const direct = drivers.get(id)
  if (direct)
    return direct
  const platform = chatPlatformOf(id)
  return platform ? drivers.get(platform) : undefined
}

export function listChatDrivers(): ChatDriver[] {
  return [...drivers.values()]
}

export function listChatChannelIds(): ChatPlatformId[] {
  if (drivers.size > 0)
    return listChatDrivers().map(driver => driver.id as ChatPlatformId)
  return [...builtinIds]
}

export function isChatChannelId(value: string): value is ChatChannelId {
  return chatPlatformOf(value) !== null
}

export function isPrivateChatChannel(id: ChatChannelId): boolean {
  const driver = getChatDriver(id)
  return driver ? isPrivateOnly(driver) : false
}

export function listCollaborativeChatChannelIds(): ChatPlatformId[] {
  return listChatChannelIds().filter(id => !isPrivateChatChannel(id))
}

export function hasDriverCapability(
  source: ChatDriver | ReadonlySet<ChatCapability> | readonly ChatCapability[],
  capability: ChatCapability,
): boolean {
  if (source instanceof Set)
    return source.has(capability)
  if (Array.isArray(source))
    return source.includes(capability)
  return hasCapability(source as ChatDriver, capability)
}
