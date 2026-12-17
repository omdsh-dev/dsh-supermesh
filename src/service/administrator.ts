import { db } from '@/database'
import { normalizeIdentity } from '@/database/models/source-admin'
import { setting } from '@/service/setting'
import { defineService } from '@/utils/service'

const CHANNEL_IDS = new Set(['github', 'gitlab', 'feishu', 'qq', 'wechat', 'ds-bot'])
const MAX_ADMINISTRATORS = 100
const MAX_IDENTITY_LENGTH = 256

function validChannelId(channelId: string): boolean {
  return CHANNEL_IDS.has(channelId)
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
  async migrateLegacy(channelId: string, confirm: boolean) {
    if (!validChannelId(channelId))
      throw new TypeError('invalid_channel')
    if (confirm !== true)
      throw new Error('confirmation_required')
    const legacy = (await setting.load()).administrators
    const result = await db.sourceAdmin.importLegacy(channelId, legacy, new Date().toISOString())
    return { channelId, legacyCount: legacy.length, ...result }
  },
  async identities(channelId: string): Promise<string[]> {
    return db.sourceAdmin.listEnabledIdentities(channelId)
  },
  async isAdministrator(channelId: string, actor: string | null | undefined): Promise<boolean> {
    const normalized = normalizeIdentity(actor ?? '')
    if (!normalized)
      return false
    return (await db.sourceAdmin.listEnabledIdentities(channelId)).includes(normalized)
  },
})
