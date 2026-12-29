import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  decideTicketApproval,
  evaluateChatAccess,
  isGroupListened,
  normalizeChatConfig,
  registerTicketApproval,
  resolveGroupPolicy,
} from '@/channel/chat'
import { db } from '@/database'
import { authorization } from '@/service/authorization'
import { chat } from '@/service/chat'
import { storage } from '@/storage'

async function ensureChannelRow(id: string): Promise<void> {
  const existing = await db.channel.findById(id)
  if (!existing)
    await db.channel.saveConfiguration(id, id, null, true, { commitName: '', commitEmail: '' })
}

describe('飞书权限分级、内部群等同管理员与单群规则', () => {
  it('支持单群与渠道级 admin 档位，同时保持黑名单最高优先且不越界影响其他群或私聊', () => {
    const config = normalizeChatConfig({
      memberPermission: 'readonly',
      access: {
        allowUsers: ['ou_global_admin'],
        denyUsers: ['ou_denied_user'],
      },
      groups: [
        { chatId: 'oc_internal', memberPermission: 'admin' },
        { chatId: 'oc_external', memberPermission: 'chat_only' },
      ],
    })

    expect(evaluateChatAccess(config, { channelId: 'feishu', userId: 'ou_staff', scope: 'group', chatId: 'oc_internal' })).toMatchObject({
      allowed: true,
      role: 'admin',
      permission: 'admin',
      canReadRepo: true,
      canPropose: true,
      canDispatch: true,
    })

    expect(evaluateChatAccess(config, { channelId: 'feishu', userId: 'ou_denied_user', scope: 'group', chatId: 'oc_internal' })).toMatchObject({
      allowed: false,
      denied: true,
      role: 'member',
      canDispatch: false,
      reason: 'user_denied',
    })

    expect(evaluateChatAccess(config, { channelId: 'feishu', userId: 'ou_staff', scope: 'direct', chatId: 'ou_staff' })).toMatchObject({
      allowed: true,
      role: 'member',
      permission: 'readonly',
      canDispatch: false,
    })

    expect(evaluateChatAccess(config, { channelId: 'feishu', userId: 'ou_staff', scope: 'group', chatId: 'oc_external' })).toMatchObject({
      allowed: true,
      role: 'member',
      permission: 'chat_only',
      canReadRepo: false,
      canDispatch: false,
    })
  })

  it('内部群设为 admin 后允许群内普通成员直接审批提案卡，黑名单成员仍被拒绝', async () => {
    await ensureChannelRow('feishu')
    const suffix = randomUUID().slice(0, 8)
    const chatId = `oc_internal_${suffix}`
    const threadId = `feishu:${chatId}`
    const triggerId = `tr_internal_${suffix}`
    const now = new Date().toISOString()

    await db.thread.record({
      id: threadId,
      channelId: 'feishu',
      refId: chatId,
      kind: 'chat',
      title: '内部研发群',
      url: null,
      createdAt: now,
      updatedAt: now,
      projectId: null,
      mainAgentId: null,
      triage: 'pending',
      triagedAt: null,
    })
    await db.insertInto('trigger').values({
      id: triggerId,
      channelId: 'feishu',
      kind: 'comment',
      actorName: '普通研发',
      human: 1,
      mentioned: 1,
      text: '修一下登录超时',
      url: null,
      at: now,
      ref: null,
    }).execute()
    await db.insertInto('trigger_thread').values({
      triggerId,
      threadId,
      relation: 'primary',
      createdAt: now,
    }).execute()
    const ask = await db.inbox.enqueueAsk({
      id: `ask-internal-${suffix}`,
      type: 'user',
      origin: 'reception',
      threadId,
      triggerId,
      message: '确认创建工单？',
    })
    await registerTicketApproval({
      askId: ask.id,
      channelId: 'feishu',
      threadId,
      triggerId,
      scope: 'group',
      chatId,
      requesterId: 'ou_requester',
      question: '确认创建工单？',
      payload: { title: '修复登录超时' },
    })

    const config = normalizeChatConfig({
      memberPermission: 'propose',
      access: { allowUsers: [], denyUsers: ['ou_blocked'] },
      groups: [{ chatId, memberPermission: 'admin' }],
    })

    const denied = await decideTicketApproval({
      askId: ask.id,
      decision: 'approve',
      origin: 'channel',
      channelId: 'feishu',
      actorId: 'ou_blocked',
      actorName: '黑名单成员',
      config,
      wakeAnswers: async () => {},
    })
    expect(denied).toMatchObject({ ok: false, status: 'denied', reason: 'user_denied' })

    const approved = await decideTicketApproval({
      askId: ask.id,
      decision: 'approve',
      origin: 'channel',
      channelId: 'feishu',
      actorId: 'ou_peer_dev',
      actorName: '群内成员',
      config,
      wakeAnswers: async () => {},
    })
    expect(approved).toMatchObject({ ok: true, status: 'approved' })
  })

  it('单群可显式关闭全局免打扰 quietHours 且防抖上限支持到 10 秒', () => {
    const config = normalizeChatConfig({
      inboundDebounceSeconds: 8,
      quietHours: { enabled: true, start: '22:00', end: '09:00' },
      groups: [
        { chatId: 'oc_oncall', quietHours: { enabled: false, start: '22:00', end: '09:00' } },
      ],
    })
    expect(config.inboundDebounceSeconds).toBe(8)
    expect(resolveGroupPolicy(config, 'oc_normal').quietHours?.enabled).toBe(true)
    expect(resolveGroupPolicy(config, 'oc_oncall').quietHours?.enabled).toBe(false)
  })

  it('allowlist 模式下禁止代理对未监听群静默追加并启用单群覆盖规则', async () => {
    const channelId = `feishu:allowlist_${randomUUID().slice(0, 6)}` as const
    await ensureChannelRow(channelId)
    await storage.setItem(`chat-config:${channelId}.json`, normalizeChatConfig({
      groupListenMode: 'allowlist',
      groups: [],
    }))

    await expect(chat.updateObserverCriteria({
      channelId,
      chatId: 'oc_unlisted',
      actor: 'reception',
      reason: 'agent attempt',
      addFocusTopics: ['告警'],
    })).rejects.toThrow('group_not_listened')

    await expect(chat.updateGroupPreset(channelId, 'oc_unlisted', 'active', {
      actor: 'orchestrator',
      reason: 'agent attempt',
    })).rejects.toThrow('group_not_listened')

    const after = await chat.loadConfig(channelId)
    expect(after.groups).toEqual([])
    expect(isGroupListened(after, 'oc_unlisted')).toBe(false)
  })

  it('authorization.recheck 在 memberPermission 变更后能失效 dedupe 缓存并重新评估', async () => {
    const channelId = `feishu:recheck_${randomUUID().slice(0, 6)}` as const
    const suffix = randomUUID().slice(0, 8)
    const chatId = `oc_perm_${suffix}`
    const threadId = `${channelId}:${chatId}`
    const triggerId = `tr_perm_${suffix}`
    const projectId = `proj_perm_${suffix}`
    const ticketId = `T-PERM-${suffix}`
    const now = new Date().toISOString()

    await ensureChannelRow(channelId)
    await storage.setItem(`chat-config:${channelId}.json`, normalizeChatConfig({
      memberPermission: 'readonly',
      groups: [{ chatId, memberPermission: 'admin' }],
    }))
    await db.project.createProject({ id: projectId, name: 'Perm Project' })
    await db.thread.record({
      id: threadId,
      channelId,
      refId: chatId,
      kind: 'chat',
      title: '内部群',
      url: null,
      createdAt: now,
      updatedAt: now,
      projectId,
      mainAgentId: null,
      triage: 'claimed',
      triagedAt: now,
    })
    await db.insertInto('trigger').values({
      id: triggerId,
      channelId,
      kind: 'comment',
      actorName: 'ou_dev',
      human: 1,
      mentioned: 1,
      text: '直接开工',
      url: null,
      at: now,
      ref: null,
    }).execute()
    await db.insertInto('trigger_thread').values({
      triggerId,
      threadId,
      relation: 'primary',
      createdAt: now,
    }).execute()
    const prepared = await authorization.prepareGrant({
      channelId,
      basis: 'admin_mention',
      projectId,
      threadIds: [threadId],
      threadId,
      triggerId,
      actorName: 'ou_dev',
      actorId: 'ou_dev',
    })
    await db.ticket.create({
      id: ticketId,
      projectId,
      channelId,
      title: '内部群工单',
      description: null,
      status: 'running',
      createdAt: now,
      updatedAt: now,
    })
    await db.insertInto('ticket_thread').values({
      ticketId,
      threadId,
      relation: 'source',
      createdAt: now,
    }).execute()
    await db.ticketAuthorization.append({
      id: randomUUID(),
      ticketId,
      ...prepared,
      createdAt: now,
      recheckedAt: null,
      recheckResult: null,
      recheckReason: null,
      revokedAt: null,
    })

    const first = await authorization.recheck(ticketId, { dedupe: true })
    expect(first.allowed).toBe(true)

    await storage.setItem(`chat-config:${channelId}.json`, normalizeChatConfig({
      memberPermission: 'readonly',
      groups: [{ chatId, memberPermission: 'readonly' }],
    }))
    const second = await authorization.recheck(ticketId, { dedupe: true })
    expect(second.recorded).toBe(true)
    expect(second.allowed).toBe(false)
    expect(second.reason).toBe('administrator_removed')
  })
})
