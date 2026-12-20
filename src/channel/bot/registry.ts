import type { BotDriver } from '@/channel/bot/types'
import type { BotCapability, BotChannelId, BotPlatformId } from '@/types/bot'

const drivers = new Map<string, BotDriver>()
const builtinIds: BotPlatformId[] = ['ds-bot']
const builtinNames = new Set<string>(builtinIds)

export function botPlatformOf(value: string): BotPlatformId | null {
  const trimmed = value.trim()
  if (!trimmed)
    return null
  const sep = trimmed.indexOf(':')
  const prefix = sep > 0 ? trimmed.slice(0, sep) : trimmed
  if (builtinNames.has(prefix) || drivers.has(prefix))
    return prefix as BotPlatformId
  return null
}

export function isBotPlatformId(value: string): value is BotPlatformId {
  return builtinNames.has(value) || drivers.has(value)
}

export function isBotChannelId(value: string): value is BotChannelId {
  return botPlatformOf(value) !== null
}

export function registerBotDriver(driver: BotDriver): void {
  drivers.set(driver.id, driver)
}

export function getBotDriver(id: string): BotDriver | undefined {
  const direct = drivers.get(id)
  if (direct)
    return direct
  const platform = botPlatformOf(id)
  return platform ? drivers.get(platform) : undefined
}

export function listBotDrivers(): BotDriver[] {
  return [...drivers.values()]
}

export function listBotChannelIds(): BotPlatformId[] {
  if (drivers.size > 0)
    return listBotDrivers().map(driver => driver.id as BotPlatformId)
  return [...builtinIds]
}

export function hasBotCapability(
  capabilities: ReadonlySet<BotCapability> | readonly BotCapability[],
  capability: BotCapability,
): boolean {
  if (capabilities instanceof Set)
    return capabilities.has(capability)
  return (capabilities as readonly BotCapability[]).includes(capability)
}

export function listBotCapabilities(driver: BotDriver): BotCapability[] {
  return [...driver.capabilities]
}
