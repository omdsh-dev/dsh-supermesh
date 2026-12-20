import type { ChatDriver, ChatOutboundRequest } from '@/channel/chat'
import type { ChatChannelConfig } from '@/types/chat'
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  applyAdminBindToConfig,
  createAdminBindToken,
  createChatChannel,
  extractAdminBindCode,
  listAdminBindTokens,
  normalizeChatConfig,
  redeemAdminBindToken,
  revokeAdminBindToken,
} from '@/channel/chat'
import { db } from '@/database'

async function ensureChannelRow(id: string): Promise<void> {
  const existing = await db.channel.findById(id)
  if (!existing)
    await db.channel.saveConfiguration(id, id, null, true, { commitName: '', commitEmail: '' })
}

describe('one-time admin bind secret lifecycle and inbound redemption', () => {
  it('extracts normalized admin bind codes from plain, @mention, prefixed, and quoted messages', () => {
    expect(extractAdminBindCode('SM-7K9P-3M2Q-8V4N')).toBe('SM-7K9P-3M2Q-8V4N')
    expect(extractAdminBindCode('  sm-7k9p-3m2q-8v4n  ')).toBe('SM-7K9P-3M2Q-8V4N')
    expect(extractAdminBindCode('@SupermeshBot SM-7K9P-3M2Q-8V4N')).toBe('SM-7K9P-3M2Q-8V4N')
    expect(extractAdminBindCode('@Bot /bind SM-7K9P-3M2Q-8V4N')).toBe('SM-7K9P-3M2Q-8V4N')
    expect(extractAdminBindCode('绑定 SM-7K9P-3M2Q-8V4N')).toBe('SM-7K9P-3M2Q-8V4N')
    expect(extractAdminBindCode('`SM-7K9P-3M2Q-8V4N`')).toBe('SM-7K9P-3M2Q-8V4N')

    expect(extractAdminBindCode('帮我建个 issue')).toBeNull()
    expect(extractAdminBindCode('SM-7K9P-3M2Q-8V4N 顺便查一下')).toBeNull()
    expect(extractAdminBindCode('SM-0000-1111-OOOO')).toBeNull()
  })

  it('applies direct allowUsers and account-linked bindings cleanly without duplicates', () => {
    const base = normalizeChatConfig({ access: { allowUsers: [], denyUsers: [] } })

    const direct = applyAdminBindToConfig(base, { senderId: '7500456132034EC8A52855D8EAE85AD9' })
    expect(direct.access.allowUsers).toEqual(['7500456132034EC8A52855D8EAE85AD9'])
    expect(direct.access.bindings).toBeUndefined()

    const bound = applyAdminBindToConfig(base, {
      senderId: '7500456132034EC8A52855D8EAE85AD9',
      account: 'Menghuan1918',
    })
    expect(bound.access.allowUsers).toEqual(['Menghuan1918'])
    expect(bound.access.bindings).toEqual([
      { account: 'Menghuan1918', userIds: ['7500456132034EC8A52855D8EAE85AD9'] },
    ])

    const secondGroupId = applyAdminBindToConfig(bound, {
      senderId: 'ou_ce5cfeaa28450fd12339791cf19218db',
      account: 'menghuan1918',
    })
    expect(secondGroupId.access.allowUsers).toEqual(['Menghuan1918'])
    expect(secondGroupId.access.bindings).toEqual([
      {
        account: 'Menghuan1918',
        userIds: ['7500456132034EC8A52855D8EAE85AD9', 'ou_ce5cfeaa28450fd12339791cf19218db'],
      },
    ])
  })

  it('enforces single-use, channel pinning, expiry, and revocation without exposing raw secrets in listings', async () => {
    const t0 = Date.now()
    const created = await createAdminBindToken({ channelId: 'qq', account: 'Menghuan1918', ttlSeconds: 120 }, t0)
    expect(created.code).toMatch(/^SM-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/)

    const listed = await listAdminBindTokens('qq', t0)
    const view = listed.find(item => item.id === created.token.id)
    expect(view).toBeDefined()
    expect(JSON.stringify(view)).not.toContain(created.code)
    expect(view?.status).toBe('pending')

    const wrongChannel = await redeemAdminBindToken({
      code: created.code,
      channelId: 'feishu',
      senderId: 'ou_wrong',
      senderName: 'Wrong',
      scope: 'direct',
      chatId: 'oc_1',
    }, t0 + 1000)
    expect(wrongChannel.status).toBe('wrong_channel')

    const bound = await redeemAdminBindToken({
      code: created.code,
      channelId: 'qq',
      senderId: '7500456132034EC8A52855D8EAE85AD9',
      senderName: 'Menghuan_Go',
      scope: 'group',
      chatId: '3D40C577863AA653DF87D5B11C96A3FB',
    }, t0 + 2000)
    expect(bound.status).toBe('bound')
    if (bound.status === 'bound') {
      expect(bound.token.boundSenderId).toBe('7500456132034EC8A52855D8EAE85AD9')
      expect(bound.token.account).toBe('Menghuan1918')
    }

    const replay = await redeemAdminBindToken({
      code: created.code,
      channelId: 'qq',
      senderId: 'OTHER_USER',
      senderName: 'Other',
      scope: 'group',
      chatId: '3D40C577863AA653DF87D5B11C96A3FB',
    }, t0 + 3000)
    expect(replay.status).toBe('used')

    const expiring = await createAdminBindToken({ ttlSeconds: 60 }, t0)
    const expired = await redeemAdminBindToken({
      code: expiring.code,
      channelId: 'feishu',
      senderId: 'ou_late',
      senderName: 'Late',
      scope: 'direct',
      chatId: 'oc_late',
    }, t0 + 61_000)
    expect(expired.status).toBe('expired')

    const toRevoke = await createAdminBindToken({ ttlSeconds: 300 }, t0)
    expect(await revokeAdminBindToken(toRevoke.token.id, t0 + 1000)).toBe(true)
    const revoked = await redeemAdminBindToken({
      code: toRevoke.code,
      channelId: 'qq',
      senderId: 'USER_1',
      senderName: 'User1',
      scope: 'direct',
      chatId: 'USER_1',
    }, t0 + 2000)
    expect(revoked.status).toBe('revoked')
  })

  it('redeems a one-time secret via inbound @mention even when allowUsers is empty and blocks denied users', async () => {
    await ensureChannelRow('qq')
    const sent: ChatOutboundRequest[] = []
    let currentConfig: ChatChannelConfig = normalizeChatConfig({
      directEnabled: true,
      publicGroupChatEnabled: false,
      groupListenMode: 'allowlist',
      groups: [],
      inboundDebounceSeconds: 0,
      access: {
        allowUsers: [],
        denyUsers: ['BLOCKED_USER_ID'],
      },
    })

    const driver: ChatDriver = {
      id: 'qq',
      name: 'QQ',
      category: 'chat',
      credentialKeys: { appId: 'SUPERMESH_QQ_APP_ID', appSecret: 'SUPERMESH_QQ_APP_SECRET' },
      facets: {
        group: { supported: true, passiveSupported: true },
        mention: {},
      },
      async probe() {
        return { botId: 'bot-qq', botName: 'QQ Bot' }
      },
      async connect() {
        return { async stop() {} }
      },
      async send(request) {
        sent.push(request)
        return { remoteId: `out_${randomUUID()}` }
      },
    }

    const ch = createChatChannel(driver, {
      loadCredentials: async () => ({ appId: '10203040', appSecret: 'secret' }),
      loadConfig: async () => currentConfig,
      isEnabled: async () => true,
      targetRole: 'reception',
      wakeInbox: async () => {},
      redeemAdminBind: async (input) => {
        const outcome = await redeemAdminBindToken(input)
        if (outcome.status === 'bound') {
          currentConfig = applyAdminBindToConfig(currentConfig, {
            senderId: input.senderId,
            account: outcome.token.account,
          })
        }
        return outcome
      },
    })

    const { code } = await createAdminBindToken({ channelId: 'qq', account: 'Menghuan1918' })
    const groupId = `GRP_${randomUUID().replaceAll('-', '').slice(0, 24).toUpperCase()}`

    const blockedAttempt = await ch.handleInbound({
      messageId: `m_blocked_${randomUUID()}`,
      scope: 'group',
      chatId: groupId,
      senderId: 'BLOCKED_USER_ID',
      senderName: 'Blocked',
      mentionedBot: true,
      text: code,
      createdAt: new Date().toISOString(),
    })
    expect(blockedAttempt.action).toBe('dropped')
    expect(blockedAttempt.reason).toBe('user_denied')

    const bindOutcome = await ch.handleInbound({
      messageId: `m_bind_${randomUUID()}`,
      scope: 'group',
      chatId: groupId,
      senderId: '7500456132034EC8A52855D8EAE85AD9',
      senderName: 'Menghuan_Go',
      mentionedBot: true,
      text: code,
      createdAt: new Date().toISOString(),
    })
    expect(bindOutcome.action).toBe('answered')
    expect(bindOutcome.reason).toBe('admin_bound')
    expect(sent.at(-1)?.text).toContain('已成功绑定为管理员')
    expect(currentConfig.access.allowUsers).toContain('Menghuan1918')
    expect(currentConfig.access.bindings).toEqual([
      { account: 'Menghuan1918', userIds: ['7500456132034EC8A52855D8EAE85AD9'] },
    ])

    const replayOutcome = await ch.handleInbound({
      messageId: `m_replay_${randomUUID()}`,
      scope: 'group',
      chatId: groupId,
      senderId: '7500456132034EC8A52855D8EAE85AD9',
      senderName: 'Menghuan_Go',
      mentionedBot: true,
      text: code,
      createdAt: new Date().toISOString(),
    })
    expect(replayOutcome.action).toBe('ignored')
    expect(replayOutcome.reason).toBe('admin_bind_used')
    expect(sent.at(-1)?.text).toContain('已被使用')

    await ch.stop()
  })
})
