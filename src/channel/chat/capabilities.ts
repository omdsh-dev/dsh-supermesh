import type { ChatDriver, ChatDriverFacets, ChatFacetName } from '@/channel/chat/types'
import type { ChannelAuthMethod } from '@/service/channel.types'
import type { ChatCapability } from '@/types/chat'

export function hasFacet<K extends ChatFacetName>(
  driver: ChatDriver,
  name: K,
): driver is ChatDriver & { facets: Required<Pick<ChatDriverFacets, K>> } {
  return driver.facets[name] !== undefined
}

export function isPrivateOnly(driver: ChatDriver): boolean {
  return !driver.facets.group?.supported
}

export function deriveDriverCapabilities(driver: ChatDriver): ChatCapability[] {
  const { facets } = driver
  const capabilities: ChatCapability[] = ['text']
  if (facets.group?.supported)
    capabilities.push('group')
  else
    capabilities.push('private_only')
  if (facets.mention)
    capabilities.push('mention')
  if (facets.quote)
    capabilities.push('quote')
  if (facets.threading?.perMessageRoot)
    capabilities.push('thread')
  if (facets.history)
    capabilities.push('history')
  if (facets.interactive?.kind === 'card') {
    capabilities.push('interactive_card')
    if (facets.interactive.updatable)
      capabilities.push('card_update')
  }
  else if (facets.interactive?.kind === 'inline_keyboard') {
    capabilities.push('inline_keyboard')
  }
  if (facets.reaction)
    capabilities.push('reaction')
  if (facets.media)
    capabilities.push('image_attachment', 'file_attachment')
  if (facets.auth?.modes.includes('qr'))
    capabilities.push('qr_bind')
  if (facets.streaming?.supported)
    capabilities.push('streaming')
  if (facets.proactive?.supported)
    capabilities.push('proactive')
  return capabilities
}

export function deriveDriverAuthMethods(driver: ChatDriver): ChannelAuthMethod[] {
  const modes = driver.facets.auth?.modes ?? []
  const methods: ChannelAuthMethod[] = []
  for (const mode of modes) {
    if (mode === 'qr')
      methods.push('qr')
    else if (mode === 'credentials')
      methods.push('app_secret')
  }
  return methods
}

export function hasCapability(driver: ChatDriver, capability: ChatCapability): boolean {
  return deriveDriverCapabilities(driver).includes(capability)
}

export function proactiveNote(driver: ChatDriver): string | null {
  return driver.facets.proactive?.note?.trim() || null
}

export function supportsMultiInstance(_driver: ChatDriver): boolean {
  return true
}
