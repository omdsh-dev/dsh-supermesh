import type { BotHistoryItem, BotHistoryQuery } from '@/channel/bot/types'
import { describe, expect, it } from 'vitest'
import { dsBotDriver } from '@/channel/bot/ds-bot/driver'
import { selectHistory } from '@/channel/bot/ds-bot/history'
import { dsBotQuoteKey } from '@/channel/bot/ds-bot/inbound'

const chatId = 'room:mesh:dev'
const query: BotHistoryQuery = { mode: 'thread', scope: 'group', chatId, threadId: `ds-bot:group:${chatId}`, refId: `group:${chatId}`, limit: 1 }
const items: BotHistoryItem[] = Array.from({ length: 101 }, (_, index) => ({
  messageId: `${chatId}:${index + 1}`,
  senderId: 'ds-bot:mesh:bot:chief',
  senderName: 'Chief',
  text: `发布进度 ${index + 1}`,
  createdAt: new Date(index * 1000).toISOString(),
}))

describe('dS Bot 群消息查询', () => {
  it('按原消息和根消息标识精确定位，完整对话交给渠道统一分页', () => {
    for (const mode of ['message', 'root'] as const) {
      expect(selectHistory(items, { ...query, mode, messageId: `${chatId}:101` })).toEqual([items[100]])
      expect(selectHistory(items, { ...query, mode, messageId: 'room:mesh:other:101' })).toEqual([])
    }
    expect(selectHistory(items, query)).toHaveLength(101)
    expect(selectHistory(items, { ...query, mode: 'around', messageId: `${chatId}:90`, limit: 3 })).toEqual(items.slice(88, 91))
    expect(selectHistory(items, { ...query, mode: 'around', messageId: `${chatId}:102` })).toEqual([])
  })

  it('引文只认本群唯一正文，重复引文不猜来源', () => {
    const parent: BotHistoryQuery = { ...query, mode: 'parent', messageId: dsBotQuoteKey(chatId, '发布进度 20') }
    expect(selectHistory(items, parent)).toEqual([items[19]])
    expect(selectHistory(items, { ...parent, messageId: dsBotQuoteKey('room:mesh:other', '发布进度 20') })).toEqual([])
    expect(selectHistory([...items, { ...items[19]!, messageId: `${chatId}:102` }], parent)).toEqual([])
  })

  it('未绑定群不能读取，私聊不查原生历史，取消时不继续读取', async () => {
    const credentials = { appId: 'mesh', appSecret: '' }
    await expect(dsBotDriver.fetchHistory!(query, credentials)).rejects.toMatchObject({ code: 'gone' })
    await expect(dsBotDriver.fetchHistory!({ ...query, scope: 'direct', chatId: 'dm:mesh', refId: 'c2c:dm:mesh', threadId: 'ds-bot:c2c:dm:mesh' }, credentials)).resolves.toEqual([])
    await expect(dsBotDriver.fetchHistory!(query, credentials, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' })
  })
})
