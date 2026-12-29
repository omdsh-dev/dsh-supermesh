import type { ChannelId } from '@/channel/_shared/types'
import type { ChannelConfiguration, ChannelConnection, ChannelKind, ChannelView } from '@/service/channel.types'
import type { ChannelAuthentication } from '@/service/devops.types'
import type { ChatChannelId } from '@/types/chat'
import type { GitPlatformId } from '@/types/git'
import { isBotChannelId, listBotChannelIds } from '@/channel/bot'
import { isChatChannelId } from '@/channel/chat'
import { isGitChannelId, listGitChannelIds } from '@/channel/git'
import { db } from '@/database'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { git } from '@/service/git'
import { defineService } from '@/utils/service'

let writing: Promise<unknown> = Promise.resolve()

export const channel = defineService({
  async list(only?: ChannelId | string, mainAgentId?: string): Promise<ChannelView[]> {
    const [rows, accounts] = await Promise.all([db.channel.listAll(), db.channelAccount.listAll()])
    const gitIds = listGitChannelIds()
    const chatPresetIds = chat.listPresets().map(preset => preset.id)
    const botIds = listBotChannelIds()
    const presetIds = new Set<string>([...gitIds, ...chatPresetIds, ...botIds])
    const customChatIds = rows
      .filter(row => !presetIds.has(row.id) && isChatChannelId(row.id))
      .map(row => row.id as ChatChannelId)

    const allIds: string[] = [...gitIds, ...chatPresetIds, ...botIds, ...customChatIds]
    const selected = only ? allIds.filter(id => id === only) : allIds

    const views = await Promise.all(selected.map(async (id): Promise<ChannelView> => {
      if (isGitChannelId(id))
        return git.buildChannelView(id, rows, accounts)
      const row = rows.find(item => item.id === id)
      const members = accounts
        .filter(account => account.channelId === id)
        .map(({ id: accountId, channelId, role, name, avatar, status, createdAt }) => ({
          id: accountId,
          channelId,
          role,
          name,
          avatar,
          status,
          createdAt,
        }))
      if (isChatChannelId(id))
        return chat.buildChannelView(id, row, members)
      if (isBotChannelId(id))
        return bot.buildChannelView(id, row, members)
      throw new TypeError('channel_unsupported')
    }))

    if (!mainAgentId)
      return views
    return views.filter(item => item.category === 'git' || item.mainAgentId === mainAgentId)
  },

  startAuth(channelId: string, host?: string): Promise<ChannelAuthentication> {
    if (isGitChannelId(channelId))
      return git.startAuth(channelId, host)
    if (isChatChannelId(channelId))
      return chat.startAuth(channelId)
    throw new TypeError('channel_unsupported')
  },

  lookupAuth(channelId: string, authenticationId: string): ChannelAuthentication | null {
    if (isGitChannelId(channelId))
      return git.lookupAuth(channelId, authenticationId)
    if (isChatChannelId(channelId))
      return chat.lookupAuth(channelId, authenticationId)
    return null
  },

  async cancelAuth(channelId: string): Promise<void> {
    if (isGitChannelId(channelId)) {
      await git.cancelAuth(channelId)
      return
    }
    if (isChatChannelId(channelId)) {
      await chat.cancelAuth(channelId)
      return
    }
    if (isBotChannelId(channelId))
      return
    throw new TypeError('channel_unsupported')
  },

  importHostAccount(channelId: string) {
    if (isGitChannelId(channelId))
      return channel.serialize(() => git.importHostAccount(channelId))
    throw new TypeError('channel_unsupported')
  },

  removePoolAccount(channelId: string, accountId: string): Promise<ChannelView> {
    if (isGitChannelId(channelId))
      return channel.serialize(() => git.removePoolAccount(channelId, accountId))
    throw new TypeError('channel_unsupported')
  },

  diagnoseAuth(channelId: string) {
    if (isGitChannelId(channelId))
      return git.diagnoseAuth(channelId)
    throw new TypeError('channel_unsupported')
  },

  save(channelId: string, patch: ChannelConfiguration): Promise<ChannelView> {
    if (isGitChannelId(channelId))
      return channel.serialize(() => git.save(channelId, patch))
    if (isChatChannelId(channelId))
      return channel.serialize(() => chat.saveConfig(channelId, patch))
    if (isBotChannelId(channelId))
      return channel.serialize(() => bot.saveConfig(channelId, patch))
    throw new TypeError('channel_unsupported')
  },

  removeCredentials(channelId: string): Promise<ChannelView> {
    if (isGitChannelId(channelId))
      return channel.serialize(() => git.removeCredentials(channelId))
    if (isChatChannelId(channelId))
      return channel.serialize(() => chat.removeCredentials(channelId))
    if (isBotChannelId(channelId))
      return channel.serialize(() => bot.removeCredentials(channelId))
    throw new TypeError('channel_unsupported')
  },

  async cleanup(): Promise<void> {
    await Promise.all([git.cleanup(), chat.stop(), bot.stop()])
  },

  meshBot() {
    return bot.meshBot()
  },

  serialize<T>(action: () => Promise<T>): Promise<T> {
    const operation = writing.then(action)
    writing = operation.then(() => undefined, () => undefined)
    return operation
  },

  connection(kind: ChannelKind): Promise<ChannelConnection> {
    if (isGitChannelId(kind))
      return git.connection(kind)
    return channel.serialize(async () => {
      const row = await db.channel.findById(kind)
      return Object.freeze({ host: row?.host ?? null, token: undefined, enabled: Boolean(row?.enabled) })
    })
  },

  resolveCredential(kind: ChannelKind): Promise<string | undefined> {
    if (isGitChannelId(kind))
      return git.resolveCredential(kind)
    return Promise.resolve(undefined)
  },

  storeCredential(kind: GitPlatformId, token: string): Promise<string | undefined> {
    return git.storeCredential(kind, token)
  },

  clearCredential(kind: GitPlatformId): Promise<string | undefined> {
    return git.clearCredential(kind)
  },
})
