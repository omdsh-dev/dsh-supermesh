import type { ChatDriver, ChatOutboundRequest } from '@/channel/chat'
import type { ChatApprovalSummary, ChatChannelConfig } from '@/types/chat'
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  collectReachableAdminIds,
  createChatChannel,
  decideTicketApproval,
  evaluateChatAccess,
  hasTicketApprovalGrant,
  lookupTicketApproval,
  MAX_PENDING_APPROVALS_PER_REQUESTER,
  normalizeChatConfig,
  registerChatDriver,
  registerTicketApproval,
  resolveEffectiveMemberPermission,
} from '@/channel/chat'
import { feishuDriver } from '@/channel/chat/providers/feishu'
import { db } from '@/database'
import { resolveChatTriggerAuthority, triggerStrength } from '@/service/admission'

async function ensureChannelRow(id: string): Promise<void> {
  const existing = await db.channel.findById(id)
  if (!existing)
    await db.channel.saveConfiguration(id, id, null, true, { commitName: '', commitEmail: '' })
}

describe('member 4-tier permissions, requester Q&A, DM approval broadcast, and rate limits', () => {
  it('resolves 4-tier memberPermission with per-group overrides and backward-compatible publicGroupChatEnabled', () => {
    const legacyOff = normalizeChatConfig({ publicGroupChatEnabled: false })
    expect(legacyOff.memberPermission).toBe('disabled')
    expect(legacyOff.publicGroupChatEnabled).toBe(false)
    expect(evaluateChatAccess(legacyOff, { channelId: 'feishu', userId: 'ou_m1', scope: 'group', chatId: 'oc_1' })).toMatchObject({
      allowed: false,
      permission: 'disabled',
      canReadRepo: false,
      canPropose: false,
      canDispatch: false,
    })
    expect(evaluateChatAccess(legacyOff, { channelId: 'feishu', userId: 'ou_m1', scope: 'direct', chatId: 'ou_m1' })).toMatchObject({
      allowed: false,
      permission: 'disabled',
    })

    const tiered = normalizeChatConfig({
      memberPermission: 'readonly',
      access: { allowUsers: ['ou_admin1'], denyUsers: ['ou_banned'] },
      groups: [
        { chatId: 'oc_chat', memberPermission: 'chat_only' },
        { chatId: 'oc_propose', memberPermission: 'propose' },
        { chatId: 'oc_admin', memberPermission: 'disabled' },
        { chatId: 'oc_inherit', memberPermission: 'inherit' },
      ],
    })

    expect(resolveEffectiveMemberPermission(tiered, 'direct')).toBe('readonly')
    expect(resolveEffectiveMemberPermission(tiered, 'group', 'oc_inherit')).toBe('readonly')
    expect(resolveEffectiveMemberPermission(tiered, 'group', 'oc_chat')).toBe('chat_only')
    expect(resolveEffectiveMemberPermission(tiered, 'group', 'oc_propose')).toBe('propose')
    expect(resolveEffectiveMemberPermission(tiered, 'group', 'oc_admin')).toBe('disabled')

    expect(evaluateChatAccess(tiered, { channelId: 'feishu', userId: 'ou_m1', scope: 'direct', chatId: 'ou_m1' })).toMatchObject({
      allowed: true,
      role: 'member',
      permission: 'readonly',
      canReadRepo: true,
      canPropose: false,
      canDispatch: false,
    })
    expect(evaluateChatAccess(tiered, { channelId: 'feishu', userId: 'ou_m1', scope: 'group', chatId: 'oc_chat' })).toMatchObject({
      allowed: true,
      permission: 'chat_only',
      canReadRepo: false,
      canPropose: false,
    })
    expect(evaluateChatAccess(tiered, { channelId: 'feishu', userId: 'ou_m1', scope: 'group', chatId: 'oc_propose' })).toMatchObject({
      allowed: true,
      permission: 'propose',
      canReadRepo: true,
      canPropose: true,
      canDispatch: false,
    })
    expect(evaluateChatAccess(tiered, { channelId: 'feishu', userId: 'ou_m1', scope: 'group', chatId: 'oc_admin' })).toMatchObject({
      allowed: false,
      permission: 'disabled',
    })
    expect(evaluateChatAccess(tiered, { channelId: 'feishu', userId: 'ou_admin1', scope: 'group', chatId: 'oc_admin' })).toMatchObject({
      allowed: true,
      role: 'admin',
      permission: 'admin',
      canReadRepo: true,
      canPropose: true,
      canDispatch: true,
    })
  })

  it('collects reachable platform admin IDs from allowUsers and bindings while skipping non-platform usernames and denied users', () => {
    registerChatDriver(feishuDriver)
    const feishuConfig = normalizeChatConfig({
      access: {
        allowUsers: ['ou_admin_a', 'Menghuan1918', 'ou_denied'],
        denyUsers: ['ou_denied'],
        bindings: [
          { account: 'Menghuan1918', userIds: ['ou_admin_b', 'ou_admin_a'] },
          { account: 'OtherUser', userIds: ['ou_not_admin'] },
        ],
      },
    })
    expect(collectReachableAdminIds('feishu', feishuConfig, ['OtherUser'])).toEqual([
      'ou_admin_a',
      'ou_admin_b',
      'ou_not_admin',
    ])
    expect(collectReachableAdminIds('feishu', feishuConfig, [])).toEqual([
      'ou_admin_a',
      'ou_admin_b',
    ])
  })

  it('allows original member requester to answer non-approval clarifying ask while keeping approval strictly admin-only', async () => {
    await ensureChannelRow('feishu')
    const suffix = randomUUID().slice(0, 8)
    const sent: ChatOutboundRequest[] = []
    const config: ChatChannelConfig = normalizeChatConfig({
      memberPermission: 'propose',
      access: { allowUsers: ['ou_admin_qa'], denyUsers: [] },
    })

    const driver: ChatDriver = {
      id: 'feishu',
      name: '飞书',
      category: 'chat',
      credentialKeys: { appId: 'SUPERMESH_FEISHU_APP_ID', appSecret: 'SUPERMESH_FEISHU_APP_SECRET' },
      facets: {
        auth: feishuDriver.facets.auth,
        group: { supported: true, passiveSupported: true },
        threading: feishuDriver.facets.threading,
        mention: { supportsOutboundMention: true },
        quote: {},
        interactive: { kind: 'card', updatable: true },
      },
      async probe() {
        return { botId: 'cli_qa', botName: 'QA Bot' }
      },
      async connect() {
        return { async stop() {} }
      },
      async send(req) {
        sent.push(req)
        return { remoteId: `om_sent_${sent.length}_${suffix}` }
      },
    }

    const channel = createChatChannel(driver, {
      loadCredentials: async () => ({ appId: 'cli_qa', appSecret: 'sec' }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      wakeInbox: async () => {},
    })

    const grpId = `oc_qa_${suffix}`
    const inbound = await channel.handleInbound({
      messageId: `om_req_${suffix}`,
      scope: 'group',
      chatId: grpId,
      senderId: 'ou_requester',
      senderName: '张三',
      mentionedBot: true,
      text: '帮我提个需求',
      createdAt: '2026-12-18T12:00:00.000Z',
    })
    expect(inbound.action).toBe('triggered')

    const ask = await db.inbox.enqueueAsk({
      id: `ask-clarify-${suffix}`,
      type: 'user',
      origin: 'reception',
      threadId: inbound.threadId!,
      triggerId: inbound.triggerId!,
      message: '请确认具体范围：\n1. 仅前端\n2. 前后端都改',
    })

    const bystander = await channel.handleInteraction({
      actionId: `act_bystander_${suffix}`,
      askId: ask.id,
      decision: 'answer',
      answerText: '仅前端',
      senderId: 'ou_bystander',
      senderName: '路人',
      chatId: grpId,
    })
    expect(bystander).toMatchObject({ ok: false, status: 'denied' })

    const requesterReply = await channel.handleInteraction({
      actionId: `act_requester_${suffix}`,
      askId: ask.id,
      decision: 'answer',
      answerText: '前后端都改',
      senderId: 'ou_requester',
      senderName: '张三',
      chatId: grpId,
    })
    expect(requesterReply).toMatchObject({ ok: true, status: 'answered', answerText: '前后端都改' })
  })

  it('broadcasts member DM approvals to all reachable admins, syncs sibling cards on decision, notifies requester, and enforces pending limit', async () => {
    await ensureChannelRow('feishu')
    const suffix = randomUUID().slice(0, 8)
    const sent: ChatOutboundRequest[] = []
    const updatedCards: { messageId: string, card: unknown }[] = []

    const config: ChatChannelConfig = normalizeChatConfig({
      memberPermission: 'propose',
      access: {
        allowUsers: ['ou_admin_one', 'ou_admin_two'],
        denyUsers: [],
      },
    })

    const driver: ChatDriver = {
      id: 'feishu',
      name: '飞书',
      category: 'chat',
      credentialKeys: { appId: 'SUPERMESH_FEISHU_APP_ID', appSecret: 'SUPERMESH_FEISHU_APP_SECRET' },
      facets: {
        auth: feishuDriver.facets.auth,
        group: { supported: true, passiveSupported: true },
        threading: feishuDriver.facets.threading,
        mention: { supportsOutboundMention: true },
        quote: {},
        interactive: {
          kind: 'card',
          updatable: true,
          async updateMessage(messageId, card) {
            updatedCards.push({ messageId, card })
          },
          buildApprovalDecisionCard(summary: ChatApprovalSummary, statusText: string) {
            return { status: summary.status, statusText }
          },
        },
      },
      async probe() {
        return { botId: 'cli_dm', botName: 'DM Bot' }
      },
      async connect() {
        return { async stop() {} }
      },
      async send(req) {
        sent.push(req)
        return { remoteId: `om_dm_${sent.length}_${suffix}` }
      },
    }

    const channel = createChatChannel(driver, {
      loadCredentials: async () => ({ appId: 'cli_dm', appSecret: 'sec' }),
      loadConfig: async () => config,
      isEnabled: async () => true,
      wakeInbox: async () => {},
    })

    const memberId = `ou_member_dm_${suffix}`
    const inbound = await channel.handleInbound({
      messageId: `om_member_dm_${suffix}`,
      scope: 'direct',
      chatId: memberId,
      senderId: memberId,
      senderName: '普通成员小李',
      mentionedBot: true,
      text: '帮我修复登录超时的问题',
      createdAt: '2026-12-18T12:10:00.000Z',
    })
    expect(inbound.action).toBe('triggered')

    const dmTrigger = await db.trigger.findById(inbound.triggerId!)
    expect(await triggerStrength(dmTrigger!)).toBe('inferred')
    expect(await resolveChatTriggerAuthority(dmTrigger!)).toMatchObject({
      role: 'member',
      permission: 'propose',
      canReadRepo: true,
      canPropose: true,
      canDispatch: false,
      scope: 'direct',
    })

    const ask = await db.inbox.enqueueAsk({
      id: `ask-dm-prop-${suffix}`,
      type: 'user',
      origin: 'reception',
      threadId: inbound.threadId!,
      triggerId: inbound.triggerId!,
      message: '修复登录超时问题',
    })
    await registerTicketApproval({
      askId: ask.id,
      channelId: 'feishu',
      threadId: inbound.threadId!,
      triggerId: inbound.triggerId!,
      scope: 'direct',
      chatId: memberId,
      requesterId: memberId,
      requesterName: '普通成员小李',
      question: '修复登录超时问题',
      payload: { title: '修复登录超时', summary: '普通成员私聊提报' },
    })

    const pub = await channel.publish(ask.id)
    expect(pub.ok).toBe(true)

    // 1 plain receipt to member DM + 2 approval cards to ou_admin_one & ou_admin_two
    expect(sent).toHaveLength(3)
    expect(sent[0]).toMatchObject({ kind: 'notice', chatId: memberId })
    expect(sent[0]!.text).toContain('已整理并发送给管理员审批')
    expect(sent[1]).toMatchObject({ kind: 'approval', chatId: 'ou_admin_one' })
    expect(sent[2]).toMatchObject({ kind: 'approval', chatId: 'ou_admin_two' })

    const stored = await lookupTicketApproval(ask.id, 'feishu')
    expect(stored?.adminNotices).toHaveLength(2)

    // Normal member cannot approve via card action
    const memberClick = await channel.handleInteraction({
      actionId: `act_member_deny_${suffix}`,
      askId: ask.id,
      decision: 'approve',
      senderId: memberId,
      senderName: '普通成员小李',
      chatId: memberId,
    })
    expect(memberClick).toMatchObject({ ok: false, status: 'denied' })

    // Admin 1 approves via quote-reply in their own DM
    const admin1CardId = stored!.adminNotices![0]!.remoteMessageId
    const admin1Reply = await channel.handleInbound({
      messageId: `om_admin1_reply_${suffix}`,
      scope: 'direct',
      chatId: 'ou_admin_one',
      senderId: 'ou_admin_one',
      senderName: '管理员甲',
      mentionedBot: true,
      replyToMessageId: admin1CardId,
      text: '同意',
      createdAt: '2026-12-18T12:12:00.000Z',
    })
    expect(admin1Reply).toMatchObject({ action: 'approved', askId: ask.id })
    expect(await hasTicketApprovalGrant('feishu', { triggerId: inbound.triggerId!, threadId: inbound.threadId! })).toBe(true)

    // Sync updates both admin cards & notifies requester DM
    const decidedSummary = await lookupTicketApproval(ask.id, 'feishu')
    await channel.syncApprovalDecision!(decidedSummary!)
    expect(updatedCards.map(item => item.messageId).sort()).toEqual(
      stored!.adminNotices!.map(item => item.remoteMessageId).sort(),
    )
    expect(sent.at(-1)).toMatchObject({ kind: 'notice', chatId: memberId })
    expect(sent.at(-1)!.text).toContain('已批准你的提案')

    // Anti-spam: same requester cannot exceed MAX_PENDING_APPROVALS_PER_REQUESTER pending approvals
    const spammerId = `ou_spammer_${suffix}`
    const spamGroupId = `oc_spam_${suffix}`
    const spamInbound = await channel.handleInbound({
      messageId: `om_spam_${suffix}`,
      scope: 'group',
      chatId: spamGroupId,
      senderId: spammerId,
      senderName: '刷屏测试',
      mentionedBot: true,
      text: '连续提几个提案',
      createdAt: '2026-12-18T12:15:00.000Z',
    })
    expect(spamInbound.action).toBe('triggered')
    const spamThread = spamInbound.threadId!
    const spamTriggerId = spamInbound.triggerId!
    for (let i = 0; i < MAX_PENDING_APPROVALS_PER_REQUESTER; i++) {
      const spamAsk = await db.inbox.enqueueAsk({
        id: `ask-spam-${i}-${suffix}`,
        type: 'user',
        origin: 'reception',
        threadId: spamThread,
        triggerId: spamTriggerId,
        message: `提案 ${i}`,
      })
      await registerTicketApproval({
        askId: spamAsk.id,
        channelId: 'feishu',
        threadId: spamThread,
        triggerId: spamTriggerId,
        scope: 'group',
        chatId: spamGroupId,
        requesterId: spammerId,
        requesterName: '刷屏测试',
        question: `提案 ${i}`,
        payload: { title: `提案 ${i}` },
      })
    }
    const overflowAsk = await db.inbox.enqueueAsk({
      id: `ask-spam-overflow-${suffix}`,
      type: 'user',
      origin: 'reception',
      threadId: spamThread,
      triggerId: spamTriggerId,
      message: '超限提案',
    })
    await expect(registerTicketApproval({
      askId: overflowAsk.id,
      channelId: 'feishu',
      threadId: spamThread,
      triggerId: spamTriggerId,
      scope: 'group',
      chatId: spamGroupId,
      requesterId: spammerId,
      requesterName: '刷屏测试',
      question: '超限提案',
      payload: { title: '超限提案' },
    })).rejects.toThrow(`上限 ${MAX_PENDING_APPROVALS_PER_REQUESTER} 条`)

    // Clean up spam asks
    for (let i = 0; i < MAX_PENDING_APPROVALS_PER_REQUESTER; i++) {
      await decideTicketApproval({
        askId: `ask-spam-${i}-${suffix}`,
        decision: 'reject',
        origin: 'web',
        channelId: 'feishu',
        wakeAnswers: async () => {},
      })
    }
    await db.inbox.markDone(overflowAsk.id, new Date().toISOString())
  })
})
