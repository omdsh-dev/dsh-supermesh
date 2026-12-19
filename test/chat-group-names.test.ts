import { randomUUID } from 'node:crypto'
import { ApiError } from '@tencent-connect/qqbot-nodejs'
import { describe, expect, it } from 'vitest'
import { readChatRoomMeta, recordChatRoomMeta } from '@/channel/chat/archive'
import { FeishuApiError, FeishuGroupCache, FeishuNameCache } from '@/channel/chat/providers/feishu'
import { QqGroupNameCache } from '@/channel/chat/providers/qq'
import { db } from '@/database'
import { isSyntheticChatTitle } from '@/utils/display'

async function ensureChannelRow(id: string): Promise<void> {
  const existing = await db.channel.findById(id)
  if (!existing)
    await db.channel.saveConfiguration(id, id, null, true, { commitName: '', commitEmail: '' })
}

describe('group chat name resolution and display utilities', () => {
  it('distinguishes synthetic fallback titles from real group names', () => {
    expect(isSyntheticChatTitle('')).toBe(true)
    expect(isSyntheticChatTitle('QQ群聊：你是谁？')).toBe(true)
    expect(isSyntheticChatTitle('QQ 群聊: hello')).toBe(true)
    expect(isSyntheticChatTitle('飞书群聊 (oc_1234567890abcdef)')).toBe(true)
    expect(isSyntheticChatTitle('QQ群聊')).toBe(true)

    expect(isSyntheticChatTitle('Agent测试')).toBe(false)
    expect(isSyntheticChatTitle('MinT Dev')).toBe(false)
    expect(isSyntheticChatTitle('QQ开发交流群')).toBe(false)
    expect(isSyntheticChatTitle('飞书运维总群')).toBe(false)
  })

  it('caches Feishu group names, warms cache via listChats, deduplicates in-flight calls, and degrades gracefully on 403', async () => {
    const cache = new FeishuGroupCache()
    const creds = { appId: 'cli_0123456789abcdef', appSecret: 'sec' }

    cache.set('oc_cached', 'MinT Dev', 1000)
    expect(cache.get('oc_cached', 2000)).toBe('MinT Dev')
    expect(cache.get('oc_cached', 1000 + 61 * 60_000)).toBeUndefined()

    let listCalls = 0
    const listed = await cache.listChats(creds, undefined, async () => {
      listCalls += 1
      return [
        { chatId: 'oc_list_1', name: '运维巡检' },
        { chatId: 'oc_list_2', name: 'MinT 自动化运维' },
      ]
    })
    expect(listed).toHaveLength(2)
    expect(cache.get('oc_list_1')).toBe('运维巡检')
    expect(cache.get('oc_list_2')).toBe('MinT 自动化运维')

    await cache.listChats(creds, undefined, async () => {
      listCalls += 1
      return []
    })
    expect(listCalls).toBe(1)

    let singleCalls = 0
    const [a, b] = await Promise.all([
      cache.resolveChatName(creds, 'oc_single', undefined, async () => {
        singleCalls += 1
        await new Promise(resolve => setTimeout(resolve, 10))
        return { chatId: 'oc_single', name: '支付值班群' }
      }),
      cache.resolveChatName(creds, 'oc_single', undefined, async () => {
        singleCalls += 1
        return { chatId: 'oc_single', name: '支付值班群' }
      }),
    ])
    expect(a).toBe('支付值班群')
    expect(b).toBe('支付值班群')
    expect(singleCalls).toBe(1)

    let forbiddenCalls = 0
    const denied1 = await cache.resolveChatName(creds, 'oc_denied', undefined, async () => {
      forbiddenCalls += 1
      throw new FeishuApiError('/open-apis/im/v1/chats/oc_denied', 99991672, 403, 'forbidden', 'forbidden')
    })
    const denied2 = await cache.resolveChatName(creds, 'oc_denied', undefined, async () => {
      forbiddenCalls += 1
      return { chatId: 'oc_denied', name: 'should not be called while negatively cached' }
    })
    expect(denied1).toBeUndefined()
    expect(denied2).toBeUndefined()
    expect(forbiddenCalls).toBe(1)
  })

  it('caches QQ group names, deduplicates concurrent lookups, and negatively caches permission failures', async () => {
    const cache = new QqGroupNameCache()

    cache.set('D227EDC84072E4AB3B47D4712C030EA3', 'Agent测试', 1000)
    expect(cache.get('D227EDC84072E4AB3B47D4712C030EA3', 2000)).toBe('Agent测试')
    expect(cache.get('D227EDC84072E4AB3B47D4712C030EA3', 1000 + 61 * 60_000)).toBeUndefined()

    let calls = 0
    const [first, second] = await Promise.all([
      cache.resolveGroupName('AAAABBBBCCCCDDDDEEEEFFFF11112222', async () => {
        calls += 1
        await new Promise(resolve => setTimeout(resolve, 10))
        return { group_openid: 'AAAABBBBCCCCDDDDEEEEFFFF11112222', group_name: 'Agent测试' }
      }),
      cache.resolveGroupName('AAAABBBBCCCCDDDDEEEEFFFF11112222', async () => {
        calls += 1
        return { group_openid: 'AAAABBBBCCCCDDDDEEEEFFFF11112222', group_name: 'Agent测试' }
      }),
    ])
    expect(first).toBe('Agent测试')
    expect(second).toBe('Agent测试')
    expect(calls).toBe(1)

    let deniedCalls = 0
    const denied1 = await cache.resolveGroupName('00001111222233334444555566667777', async () => {
      deniedCalls += 1
      throw new ApiError('permission denied', 403, '/v2/groups/00001111222233334444555566667777/info', 11253)
    })
    const denied2 = await cache.resolveGroupName('00001111222233334444555566667777', async () => {
      deniedCalls += 1
      return { group_name: 'never' }
    })
    expect(denied1).toBeUndefined()
    expect(denied2).toBeUndefined()
    expect(deniedCalls).toBe(1)
  })

  it('replaces stale synthetic room title with real group name and prevents synthetic titles from overwriting real ones', async () => {
    await ensureChannelRow('qq')
    const chatId = `GROUP_${randomUUID().replaceAll('-', '').slice(0, 26).toUpperCase()}`

    await recordChatRoomMeta('qq', {
      chatId,
      scope: 'group',
      title: 'QQ群聊：你是谁？',
      lastMessageAt: '2026-12-18T08:00:00.000Z',
    })
    expect((await readChatRoomMeta('qq', chatId))?.title).toBe('QQ群聊：你是谁？')

    await recordChatRoomMeta('qq', {
      chatId,
      scope: 'group',
      title: 'Agent测试',
      lastMessageAt: '2026-12-18T08:01:00.000Z',
    })
    expect((await readChatRoomMeta('qq', chatId))?.title).toBe('Agent测试')

    await recordChatRoomMeta('qq', {
      chatId,
      scope: 'group',
      title: 'QQ群聊：又来一条消息',
      lastMessageAt: '2026-12-18T08:02:00.000Z',
    })
    expect((await readChatRoomMeta('qq', chatId))?.title).toBe('Agent测试')
  })

  it('falls back to Feishu contact user lookup when chat members API lacks scope and caches result', async () => {
    const cache = new FeishuNameCache()
    const creds = { appId: 'cli_0123456789abcdef', appSecret: 'sec' }
    let membersCalls = 0
    let contactCalls = 0

    const name1 = await cache.resolveMemberName(creds, 'oc_58ab3bb17eabdbd830600281858466ca', 'ou_ce5cfeaa28450fd12339791cf19218db', undefined, {
      fetchMembers: async () => {
        membersCalls += 1
        throw new FeishuApiError('/open-apis/im/v1/chats/oc_58ab/members', 99991672, 400, 'Access denied', 'forbidden')
      },
      fetchUser: async () => {
        contactCalls += 1
        return '曾一航'
      },
    })
    expect(name1).toBe('曾一航')
    expect(membersCalls).toBe(1)
    expect(contactCalls).toBe(1)

    const name2 = await cache.resolveMemberName(creds, 'oc_58ab3bb17eabdbd830600281858466ca', 'ou_ce5cfeaa28450fd12339791cf19218db', undefined, {
      fetchMembers: async () => {
        membersCalls += 1
        return []
      },
      fetchUser: async () => {
        contactCalls += 1
        return 'should not refetch'
      },
    })
    expect(name2).toBe('曾一航')
    expect(membersCalls).toBe(1)
    expect(contactCalls).toBe(1)
  })
})
