import { listBotChannelIds } from '@/channel/bot'
import { listChatChannelIds } from '@/channel/chat'
import { listGitChannelIds } from '@/channel/git'
import { db } from '@/database'
import { normalizeIdentity } from '@/database/models/source-admin'
import { setting } from '@/service/setting'
import { defineService } from '@/utils/service'

const MAX_ADMINISTRATORS = 100
const MAX_IDENTITY_LENGTH = 256

function validChannelId(channelId: string): boolean {
  return new Set<string>([
    ...listGitChannelIds(),
    ...listChatChannelIds(),
    ...listBotChannelIds(),
  ]).has(channelId)
}

function normalizeEntries(identities: readonly string[]): { identity: string, name: string }[] {
  if (!Array.isArray(identities) || identities.length > MAX_ADMINISTRATORS)
    throw new TypeError('invalid_administrators')
  const unique = new Map<string, string>()
  for (const raw of identities) {
    if (typeof raw !== 'string')
      throw new TypeError('invalid_administrators')
    const name = raw.trim()
    if (!name || name.length > MAX_IDENTITY_LENGTH || /[\s,]/.test(name))
      throw new TypeError('invalid_administrators')
    const identity = normalizeIdentity(name)
    if (!identity || identity.length > MAX_IDENTITY_LENGTH || /[\s,]/.test(identity))
      throw new TypeError('invalid_administrators')
    if (!unique.has(identity))
      unique.set(identity, name)
  }
  return [...unique.entries()].map(([identity, name]) => ({ identity, name }))
}

function normalizeMemberEntries(members: readonly { identity: string, name: string }[]): { identity: string, name: string }[] {
  if (!Array.isArray(members) || members.length > MAX_ADMINISTRATORS)
    throw new TypeError('invalid_administrators')
  const unique = new Map<string, { identity: string, name: string }>()
  for (const raw of members) {
    if (!raw || typeof raw !== 'object' || typeof raw.identity !== 'string' || typeof raw.name !== 'string')
      throw new TypeError('invalid_administrators')
    const identity = normalizeIdentity(raw.identity)
    if (!identity || identity.length > MAX_IDENTITY_LENGTH || /[\s,]/.test(identity))
      throw new TypeError('invalid_administrators')
    const name = raw.name.trim().slice(0, MAX_IDENTITY_LENGTH) || identity
    if (!unique.has(identity))
      unique.set(identity, { identity, name })
  }
  return [...unique.values()]
}

async function effectiveIdentities(channelId: string): Promise<string[]> {
  const [settings, channelIdentities] = await Promise.all([
    setting.load(),
    db.sourceAdmin.listEnabledIdentities(channelId),
  ])
  const merged = new Map<string, string>()
  for (const raw of [...settings.administrators, ...channelIdentities]) {
    const name = raw.trim()
    const identity = normalizeIdentity(name)
    if (name && identity && !merged.has(identity))
      merged.set(identity, name)
  }
  return [...merged.values()]
}

export const administrator = defineService({
  async list(channelId?: string) {
    const rows = channelId ? await db.sourceAdmin.listByChannel(channelId) : await db.sourceAdmin.listAll()
    return rows.map(row => ({ ...row, enabled: Boolean(row.enabled) }))
  },
  async setForChannel(channelId: string, identities: readonly string[]) {
    if (!validChannelId(channelId))
      throw new TypeError('invalid_channel')
    const entries = normalizeEntries(identities)
    await db.sourceAdmin.replaceChannel(channelId, entries, new Date().toISOString())
    return (await db.sourceAdmin.listByChannel(channelId)).map(row => ({ ...row, enabled: Boolean(row.enabled) }))
  },
  async replaceMembers(channelId: string, members: readonly { identity: string, name: string }[]) {
    if (!validChannelId(channelId))
      throw new TypeError('invalid_channel')
    const entries = normalizeMemberEntries(members)
    await db.sourceAdmin.replaceChannel(channelId, entries, new Date().toISOString())
    return (await db.sourceAdmin.listByChannel(channelId)).map(row => ({ ...row, enabled: Boolean(row.enabled) }))
  },
  async identities(channelId: string): Promise<string[]> {
    return effectiveIdentities(channelId)
  },
  async isAdministrator(channelId: string, actor: string | null | undefined): Promise<boolean> {
    const normalized = normalizeIdentity(actor ?? '')
    if (!normalized)
      return false
    return (await effectiveIdentities(channelId)).some(identity => normalizeIdentity(identity) === normalized)
  },
})
