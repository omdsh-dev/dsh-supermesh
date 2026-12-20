import type { ChatDriver, ChatInboundMessage, ChatObserverDecision } from '@/channel/chat'
import type { ChatChannelConfig } from '@/types/chat'
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  createChatChannel,
  DEFAULT_CHAT_CONFIG,
  isWithinQuietHours,
  matchTriggerKeywords,
  normalizeChatConfig,
  resolveGroupPolicy,
} from '@/channel/chat'
import { db } from '@/database'
import { chat } from '@/service/chat'

function makeTestDriver(id: 'feishu' | 'qq' = 'feishu'): ChatDriver {
  const isFeishu = id === 'feishu'
  return {
    id,
    name: isFeishu ? '飞书' : 'QQ',
    category: 'chat',
    credentialKeys: {
      appId: isFeishu ? 'SUPERMESH_FEISHU_APP_ID' : 'SUPERMESH_QQ_APP_ID',
      appSecret: isFeishu ? 'SUPERMESH_FEISHU_APP_SECRET' : 'SUPERMESH_QQ_APP_SECRET',
    },
    facets: {
      group: { supported: true, passiveSupported: true },
      threading: isFeishu
        ? {
            perMessageRoot: true,
            parseRef: refId => refId.startsWith('dm:') ? { scope: 'direct', chatId: refId.slice(3) } : { scope: 'group', chatId: refId.split(':')[0] ?? refId, rootId: refId.includes(':') ? refId.slice(refId.indexOf(':') + 1) : undefined },
            formatDirectRef: chatId => `dm:${chatId}`,
            formatGroupRef: (chatId, rootId) => rootId ? `${chatId}:${rootId}` : chatId,
          }
        : {
            perMessageRoot: false,
            parseRef: refId => refId.startsWith('c2c:') ? { scope: 'direct', chatId: refId.slice(4) } : { scope: 'group', chatId: refId.startsWith('group:') ? refId.slice(6) : refId },
            formatDirectRef: chatId => `c2c:${chatId}`,
            formatGroupRef: chatId => `group:${chatId}`,
          },
      mention: { supportsOutboundMention: isFeishu },
      quote: {},
    },
    async probe() {
      return { botId: 'bot-1', botName: 'TestBot' }
    },
    async connect() {
      return {
        async stop() {},
        async send() {
          return { remoteId: `om_${randomUUID()}` }
        },
      }
    },
    async send() {
      return { remoteId: `om_${randomUUID()}` }
    },
  }
}

async function ensureChannelRow(id: string): Promise<void> {
  const existing = await db.channel.findById(id)
  if (!existing) {
    await db.channel.saveConfiguration(id, id, null, true, { commitName: '', commitEmail: '' })
  }
}

describe('phase 2: triggerKeywords, quiet hours, group persona & inbound debounce', () => {
  it('matches plain case-insensitive substrings and /regex/ trigger keywords safely', () => {
    const keywords = ['P0', '线上报错', '/50[234]/i', '/[invalid/']
    expect(matchTriggerKeywords('刚才出现 p0 告警了', keywords)).toEqual(['P0'])
    expect(matchTriggerKeywords('支付接口返回 502 Bad Gateway', keywords)).toEqual(['/50[234]/i'])
    expect(matchTriggerKeywords('中午吃什么', keywords)).toEqual([])
  })

  it('evaluates normal and overnight quiet hours accurately', () => {
    const overnight = { enabled: true, start: '22:00', end: '09:00' }
    expect(isWithinQuietHours(overnight, new Date('2026-12-14T23:30:00'))).toBe(true)
    expect(isWithinQuietHours(overnight, new Date('2026-12-14T08:15:00'))).toBe(true)
    expect(isWithinQuietHours(overnight, new Date('2026-12-14T14:00:00'))).toBe(false)

    const daytime = { enabled: true, start: '12:00', end: '14:00' }
    expect(isWithinQuietHours(daytime, new Date('2026-12-14T13:00:00'))).toBe(true)
    expect(isWithinQuietHours(daytime, new Date('2026-12-14T15:00:00'))).toBe(false)
    expect(isWithinQuietHours({ ...daytime, enabled: false }, new Date('2026-12-14T13:00:00'))).toBe(false)
  })

  it('resolves per-group chatPersona, quietHours, and merged triggerKeywords', () => {
    const config = normalizeChatConfig({
      chatPersona: '渠道默认人设',
      quietHours: { enabled: true, start: '23:00', end: '08:00' },
      observer: {
        ...DEFAULT_CHAT_CONFIG.observer,
        keywordCoalesceSeconds: 2,
        keywordBypassCooldown: true,
        criteria: {
          instructions: '全局规则',
          focusTopics: ['部署'],
          ignoreTopics: ['午餐'],
          triggerKeywords: ['P0', '线上报错'],
        },
      },
      groups: [
        {
          chatId: 'oc_ext',
          chatPersona: '外部客户群：专业克制，隐藏仓库名',
          quietHours: { enabled: true, start: '20:00', end: '10:00' },
          observerCriteria: {
            triggerKeywords: ['SLA', 'P0'],
          },
        },
      ],
    })
    const ext = resolveGroupPolicy(config, 'oc_ext')
    expect(ext.chatPersona).toBe('外部客户群：专业克制，隐藏仓库名')
    expect(ext.quietHours).toEqual({ enabled: true, start: '20:00', end: '10:00' })
    expect(ext.observer.criteria.triggerKeywords).toEqual(['P0', '线上报错', 'SLA'])
    expect(ext.observer.keywordCoalesceSeconds).toBe(2)

    const other = resolveGroupPolicy(config, 'oc_internal')
    expect(other.chatPersona).toBe('渠道默认人设')
    expect(other.quietHours).toEqual({ enabled: true, start: '23:00', end: '08:00' })
    expect(other.observer.criteria.triggerKeywords).toEqual(['P0', '线上报错'])
  })

  it('triggers observer immediately on keyword hit (bypassing thresholds & cooldown) and passes matchedKeywords', async () => {
    await ensureChannelRow('feishu')
    const chatId = `oc_kw_${randomUUID().slice(0, 8)}`
    let observedKeywords: string[] | undefined
    const config: ChatChannelConfig = normalizeChatConfig({
      passiveGroupEnabled: true,
      passiveMessageCount: 50,
      passiveIntervalSeconds: 3600,
      access: { allowUsers: ['ou_admin'], denyUsers: [] },
      observer: {
        ...DEFAULT_CHAT_CONFIG.observer,
        enabled: true,
        quietSeconds: 60,
        cooldownSeconds: 600,
        keywordCoalesceSeconds: 0,
        keywordBypassCooldown: true,
        criteria: {
          instructions: '',
          focusTopics: [],
          ignoreTopics: [],
          triggerKeywords: ['线上502'],
        },
      },
    })

    const ch = createChatChannel(makeTestDriver('feishu'), {
      loadCredentials: async () => ({ appId: 'cli_0123456789abcdef', appSecret: 'sec' }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      targetRole: 'reception',
      wakeInbox: async () => {},
      evaluateObserver: async (input): Promise<ChatObserverDecision> => {
        observedKeywords = input.matchedKeywords
        return {
          verdict: 'notify',
          urgency: 'normal',
          title: '线上 502 告警',
          summary: '群内报告支付接口 502',
          reason: 'keyword_match',
        }
      },
    })

    const outcome = await ch.handleInbound({
      messageId: `om_${randomUUID()}`,
      scope: 'group',
      chatId,
      senderId: 'ou_admin',
      senderName: '张三',
      mentionedBot: false,
      text: '刚发布完就出现线上502了',
      createdAt: new Date().toISOString(),
    })

    expect(outcome.action).toBe('triggered')
    expect(observedKeywords).toEqual(['线上502'])
    const pending = await db.inbox.listPending('reception')
    expect(pending.some(row => row.triggerId === outcome.triggerId)).toBe(true)
    await ch.stop()
  })

  it('coalesces rapid-fire direct messages from the same sender within inboundDebounceSeconds into one trigger', async () => {
    await ensureChannelRow('feishu')
    const chatId = `oc_deb_${randomUUID().slice(0, 8)}`
    const config: ChatChannelConfig = normalizeChatConfig({
      directEnabled: true,
      inboundDebounceSeconds: 1,
      access: { allowUsers: ['ou_admin'], denyUsers: [] },
    })

    const ch = createChatChannel(makeTestDriver('feishu'), {
      loadCredentials: async () => ({ appId: 'cli_0123456789abcdef', appSecret: 'sec' }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      targetRole: 'reception',
      wakeInbox: async () => {},
    })

    const mkMsg = (text: string): ChatInboundMessage => ({
      messageId: `om_${randomUUID()}`,
      scope: 'direct',
      chatId,
      senderId: 'ou_admin',
      senderName: '李四',
      mentionedBot: true,
      text,
      createdAt: new Date().toISOString(),
    })

    const firstPromise = ch.handleInbound(mkMsg('帮我看看登录接口'))
    await new Promise(resolve => setTimeout(resolve, 50))
    const secondOutcome = await ch.handleInbound(mkMsg('一直返回 500'))
    const thirdOutcome = await ch.handleInbound(mkMsg('在测试环境必现'))
    const firstOutcome = await firstPromise

    expect(secondOutcome.action).toBe('buffered')
    expect(secondOutcome.reason).toBe('inbound_debounce')
    expect(thirdOutcome.action).toBe('buffered')
    expect(firstOutcome.action).toBe('triggered')

    const trigger = await db.trigger.findById(firstOutcome.triggerId!)
    expect(trigger?.text).toContain('帮我看看登录接口')
    expect(trigger?.text).toContain('一直返回 500')
    expect(trigger?.text).toContain('在测试环境必现')
    await ch.stop()
  })

  it('supports incremental add/remove of triggerKeywords via chat.updateObserverCriteria', async () => {
    await ensureChannelRow('feishu')
    const chatId = `oc_tool_${randomUUID().slice(0, 8)}`
    const added = await chat.updateObserverCriteria({
      channelId: 'feishu',
      chatId,
      addTriggerKeywords: ['P0', '/timeout/i'],
      actor: 'reception',
      reason: '用户要求立即关注 P0 和 timeout',
    })
    expect(added.targetGroup?.effectiveCriteria.triggerKeywords).toContain('P0')
    expect(added.targetGroup?.effectiveCriteria.triggerKeywords).toContain('/timeout/i')
    expect(added.change.actor).toBe('reception')

    const removed = await chat.updateObserverCriteria({
      channelId: 'feishu',
      chatId,
      removeTriggerKeywords: ['P0'],
      actor: 'orchestrator',
      reason: '移除临时关键词 P0',
    })
    expect(removed.targetGroup?.observerCriteria?.triggerKeywords).not.toContain('P0')
    expect(removed.targetGroup?.observerCriteria?.triggerKeywords).toContain('/timeout/i')
  })
})
