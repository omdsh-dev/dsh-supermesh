import type { ThreadRow, TicketRow } from '@/service/courier.types'
import { describe, expect, it } from 'vitest'
import { ChannelError, sanitizePlatformText } from '@/channel/_shared/error'
import { courier } from '@/service/courier'

const at = '2026-01-01T00:00:00.000Z'

function thread(projectId: string | null, triage: 'pending' | 'claimed' | 'ignored'): ThreadRow {
  return { id: 'github:owner/repo:1', channelId: 'github', mainAgentId: null, projectId, refId: 'owner/repo:1', kind: 'issue', title: 'Issue', url: 'https://github.com/owner/repo/issues/1', createdAt: at, updatedAt: at, triage, triagedAt: null }
}

function ticket(id: string, projectId: string, status: TicketRow['status']): TicketRow {
  return { id, projectId, channelId: 'github', mainAgentId: null, title: id, description: null, status, deliveryMode: 'code', resultSummary: null, workspaceDir: null, createdAt: at, updatedAt: at, startedAt: null, endedAt: null, paused: 0, prepareError: null }
}

describe('渠道分页切片', () => {
  it('按 offset 与 limit 切片并给出下一页偏移', () => {
    const items = ['a', 'b', 'c', 'd']
    expect(courier.page(items, 0, 2)).toEqual({ items: ['a', 'b'], next_offset: 2 })
    expect(courier.page(items, 2, 2)).toEqual({ items: ['c', 'd'], next_offset: null })
    expect(courier.page(items, 4, 2)).toEqual({ items: [], next_offset: null })
  })
  it('拒绝越界分页参数', () => {
    for (const [offset, limit] of [[-1, 10], [0, 0], [0, 101], [0.5, 10], [0, 1.5]])
      expect(() => courier.page([], offset as number, limit as number)).toThrow('invalid_pagination')
  })
})

describe('触发邮件的收件人', () => {
  it('没票跟随时仍投给主编排，但带上话题已匹配的项目', () => {
    expect(courier.route(thread('p1', 'pending'), null)).toEqual({ key: 'main', type: 'orchestrator', projectId: 'p1', ticketId: null })
  })
  it('已分诊的话题直接投给项目', () => {
    expect(courier.route(thread('p1', 'claimed'), null)).toEqual({ key: 'p1', type: 'manager', projectId: 'p1', ticketId: null })
  })
  it('没有匹配项目时归属为空，主编排看到的是事实而不是猜测', () => {
    expect(courier.route(thread(null, 'pending'), null)).toEqual({ key: 'main', type: 'orchestrator', projectId: null, ticketId: null })
  })
  it('有票跟随时投给票所在项目', () => {
    expect(courier.route(thread('p1', 'pending'), { id: 'T-1', projectId: 'p2' })).toEqual({ key: 'p2:ticket:T-1', type: 'manager', projectId: 'p2', ticketId: 'T-1' })
  })
})

describe('订阅里谁收到触发', () => {
  it('活票跟着时投给它所在项目', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p2', 'running')], human: true, mentioned: false, fresh: true })
    expect(plan.follow.map(item => item.target)).toEqual([{ key: 'p2:ticket:T-1', type: 'manager', projectId: 'p2', ticketId: 'T-1' }])
    expect(plan.revive).toEqual([])
    expect(plan.fallback).toBeNull()
  })
  it('同一话题的多张活票都收到触发，同项目也各自独立收件', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'queued'), ticket('T-2', 'p1', 'ready')], human: true, mentioned: false, fresh: true })
    expect(plan.follow.map(item => item.target)).toEqual([
      { key: 'p1:ticket:T-1', type: 'manager', projectId: 'p1', ticketId: 'T-1' },
      { key: 'p1:ticket:T-2', type: 'manager', projectId: 'p1', ticketId: 'T-2' },
    ])
    expect(plan.fallback).toBeNull()
  })
  it('人叫停的票收不到东西，也不占话题：人的话回主编排重新分诊', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'cancelled')], human: true, mentioned: false, fresh: true })
    expect(plan.follow).toEqual([])
    expect(plan.revive).toEqual([])
    expect(plan.fallback).toEqual({ key: 'main', type: 'orchestrator', projectId: 'p1', ticketId: null })
  })
  it('只剩已取消的票时机器人不叫醒任何人', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'cancelled')], human: false, mentioned: true, fresh: true })
    expect(plan.follow).toEqual([])
    expect(plan.revive).toEqual([])
    expect(plan.fallback).toBeNull()
  })
  it('重读的同一条消息不再叫醒主编排', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'cancelled')], human: true, mentioned: false, fresh: false })
    expect(plan.fallback).toBeNull()
  })
  it('做完的票收到人的非 @ 后续就唤醒，取消的票不挡它', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'cancelled')], human: true, mentioned: false, fresh: true })
    expect(plan.revive.map(item => item.ticket.id)).toEqual(['T-1'])
    expect(plan.follow).toEqual([])
    expect(plan.fallback).toBeNull()
  })
  it('机器人评论不唤醒做完的票，也不改投主编排', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done')], human: false, mentioned: true, fresh: true })
    expect(plan.revive).toEqual([])
    expect(plan.follow).toEqual([])
    expect(plan.fallback).toBeNull()
  })
  it('重读的旧评论不再唤醒做完的票', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done')], human: true, mentioned: true, fresh: false })
    expect(plan.revive).toEqual([])
    expect(plan.fallback).toBeNull()
  })
  it('判过 ignore 的话题不再打扰主编排，除非有人又 @ 了我们', () => {
    const tickets = [ticket('T-1', 'p1', 'cancelled')]
    const ignored = courier.recipients({ thread: thread('p1', 'ignored'), tickets, human: true, mentioned: false, fresh: true })
    expect(ignored.fallback).toBeNull()
    const mentioned = courier.recipients({ thread: thread('p1', 'ignored'), tickets, human: true, mentioned: true, fresh: true })
    expect(mentioned.fallback).toEqual({ key: 'main', type: 'orchestrator', projectId: 'p1', ticketId: null })
  })
  it('做完的票收到人的非 @ 后续时直接恢复并唤醒', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done')], human: true, mentioned: false, fresh: true, body: '继续处理一下' })
    expect(plan.revive.map(item => item.ticket.id)).toEqual(['T-1'])
    expect(plan.follow).toEqual([])
    expect(plan.fallback).toBeNull()
  })
  it('同一话题先后跟过多张票时，人新的 @ 只归当前那张', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'queued')], human: true, mentioned: true, fresh: true })
    expect(plan.follow.map(item => item.ticket.id)).toEqual(['T-2'])
    expect(plan.revive).toEqual([])
    expect(plan.fallback).toBeNull()
  })
  it('同话题多张做完的票无法判定指向时交主编排分诊，不默认只唤醒最后一张', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'done')], human: true, mentioned: true, fresh: true, body: '继续处理' })
    expect(plan.revive).toEqual([])
    expect(plan.follow).toEqual([])
    expect(plan.fallback).toEqual({ key: 'main', type: 'orchestrator', projectId: 'p1', ticketId: null })
  })
  it('同话题多张做完的票按正文票号分别恢复对应票', () => {
    const tickets = [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'done')]
    const first = courier.recipients({ thread: thread('p1', 'claimed'), tickets, human: true, mentioned: false, fresh: true, body: 'T-1 这边还有遗留' })
    expect(first.revive.map(item => item.ticket.id)).toEqual(['T-1'])
    expect(first.fallback).toBeNull()
    const second = courier.recipients({ thread: thread('p1', 'claimed'), tickets, human: true, mentioned: false, fresh: true, body: 't-2 继续' })
    expect(second.revive.map(item => item.ticket.id)).toEqual(['T-2'])
    expect(second.fallback).toBeNull()
  })
  it('同话题多张做完的票被同时点名时仍有歧义，交主编排分诊', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'done')], human: true, mentioned: false, fresh: true, body: 'T-1 和 T-2 都看一下' })
    expect(plan.revive).toEqual([])
    expect(plan.fallback).toEqual({ key: 'main', type: 'orchestrator', projectId: 'p1', ticketId: null })
  })
  it('票号按完整词匹配，T-10 不会误指向 T-1', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'done')], human: true, mentioned: false, fresh: true, body: '看下 T-10' })
    expect(plan.revive).toEqual([])
    expect(plan.fallback).toEqual({ key: 'main', type: 'orchestrator', projectId: 'p1', ticketId: null })
  })
  it('聊天里引用到某张已结束票的消息时按引用来源恢复该票', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'done')], human: true, mentioned: false, fresh: true, body: '这个再改一下', pointedTicketIds: ['T-2'] })
    expect(plan.revive.map(item => item.ticket.id)).toEqual(['T-2'])
    expect(plan.fallback).toBeNull()
  })
  it('已有活票时，明确指向另一张做完的票可以同时恢复它', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'queued')], human: true, mentioned: false, fresh: true, body: 'T-1 这条也继续' })
    expect(plan.revive.map(item => item.ticket.id)).toEqual(['T-1'])
    expect(plan.follow.map(item => item.ticket.id)).toEqual(['T-2'])
    expect(plan.fallback).toBeNull()
  })
  it('只 @ 但没指向某张票时，已有活票仍只跟进活票', () => {
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets: [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'queued')], human: true, mentioned: true, fresh: true, body: '@bot 继续' })
    expect(plan.revive).toEqual([])
    expect(plan.follow.map(item => item.ticket.id)).toEqual(['T-2'])
    expect(plan.fallback).toBeNull()
  })
  it('明确指向已取消的票时不误唤醒同话题的做完票，改交主编排分诊', () => {
    const tickets = [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'cancelled')]
    const byBody = courier.recipients({ thread: thread('p1', 'claimed'), tickets, human: true, mentioned: false, fresh: true, body: 'T-2 这边还能继续吗' })
    expect(byBody.revive).toEqual([])
    expect(byBody.fallback).toEqual({ key: 'main', type: 'orchestrator', projectId: 'p1', ticketId: null })
    const byQuote = courier.recipients({ thread: thread('p1', 'claimed'), tickets, human: true, mentioned: false, fresh: true, body: '这个呢', pointedTicketIds: ['T-2'] })
    expect(byQuote.revive).toEqual([])
    expect(byQuote.fallback).toEqual({ key: 'main', type: 'orchestrator', projectId: 'p1', ticketId: null })
  })
  it('同时点名做完票与已取消票时按歧义交主编排，不同时拉起做完票', () => {
    const tickets = [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'cancelled')]
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets, human: true, mentioned: false, fresh: true, body: 'T-1 和 T-2 都看看' })
    expect(plan.revive).toEqual([])
    expect(plan.fallback).toEqual({ key: 'main', type: 'orchestrator', projectId: 'p1', ticketId: null })
  })
  it('同话题另有已取消票时，明确指向做完票仍可恢复', () => {
    const tickets = [ticket('T-1', 'p1', 'done'), ticket('T-2', 'p1', 'cancelled')]
    const plan = courier.recipients({ thread: thread('p1', 'claimed'), tickets, human: true, mentioned: false, fresh: true, body: 'T-1 还有遗留' })
    expect(plan.revive.map(item => item.ticket.id)).toEqual(['T-1'])
    expect(plan.fallback).toBeNull()
  })
})

describe('渠道错误归一', () => {
  it('渠道错误取错误码，未知错误归为传输失败，中断单独标记', () => {
    expect(courier.failure(new ChannelError('rate_limited'), false)).toBe('rate_limited')
    expect(courier.failure(new Error('boom'), false)).toBe('transport_unknown')
    expect(courier.failure(new Error('boom'), true)).toBe('transport_unknown(boom)')
    const abort = new Error('aborted')
    abort.name = 'AbortError'
    expect(courier.failure(abort, false)).toBe('interrupted')
  })
  it('退避取 retryAfter 与指数退避的较大值并受上限约束', () => {
    expect(courier.retryDelay(new ChannelError('rate_limited', 30), 1, 60)).toBe(30)
    expect(courier.retryDelay(new Error('boom'), 3, 60)).toBe(8)
    expect(courier.retryDelay(new Error('boom'), 10, 60)).toBe(60)
  })
})

describe('采集失败定位', () => {
  it('把失败步骤拼到原因码后面，接口位置优先于步骤名', () => {
    expect(courier.reason(new ChannelError('invalid_response'), false, 'topics')).toBe('invalid_response:topics')
    expect(courier.reason(new ChannelError('invalid_response', undefined, 'GET repos/a/b/pulls/7'), false, 'pull:7')).toBe('invalid_response:GET repos/a/b/pulls/7')
    expect(courier.reason(new ChannelError('invalid_response'), false)).toBe('invalid_response')
    expect(courier.reason(new Error('boom'), true, 'comments')).toBe('transport_unknown(boom):comments')
  })
  it('定位信息不改变投递失败码', () => {
    expect(courier.failure(new ChannelError('not_found', undefined, 'GET repos/a/b'), false)).toBe('not_found')
  })
  it('可读原因随失败码一起给出，分类码仍在前缀', () => {
    const error = new ChannelError('unknown_repository', undefined, undefined, '话题仓库 owner/renamed 与项目远端地址 https://github.com/owner/old 不一致')
    expect(courier.failure(error, false)).toBe('unknown_repository(话题仓库 owner/renamed 与项目远端地址 https://github.com/owner/old 不一致)')
  })
})

describe('平台投递失败保真', () => {
  it('qQ 群聊主动发言 bizCode 映射为可行动提示并保留分类与平台码', () => {
    const error = new ChannelError('remote_rejected', undefined, undefined, undefined, {
      code: '40034105',
      text: 'API Error [/v2/groups/0AA47ACF54FCEF133435869D422E5214/messages]: 消息发送失败，群聊主动消息需要群主在群机器人资料卡中打开“机器人主动在群聊内发言”开关',
    })
    expect(courier.failureCode(error)).toBe('remote_rejected')
    expect(courier.failure(error, true)).toBe('remote_rejected[40034105] 请群主在 QQ 群机器人资料卡中打开「机器人主动在群聊内发言」开关')
  })
  it('历史原始错误在展示前脱敏，仍保留其它失败原因', () => {
    const reason = courier.failure(new Error('API Error [/v2/groups/0AA47ACF54FCEF133435869D422E5214/messages]: 网络超时'), true)
    expect(reason).toBe('transport_unknown(网络超时)')
  })
  it('保留平台码和脱敏原话，分类码单独用于重试判断', () => {
    const error = new ChannelError('rate_limited', 5, undefined, undefined, { code: '304045', text: '频率限制：单条消息 5 分钟内最多回复 4 条' })
    expect(courier.failureCode(error)).toBe('rate_limited')
    expect(courier.failure(error, false)).toBe('rate_limited[304045] 频率限制：单条消息 5 分钟内最多回复 4 条')
  })
  it('平台原文落库前脱敏、压平并截断', () => {
    const sanitized = sanitizePlatformText(`send failed: access_token=abc123\n${'x'.repeat(400)}`)
    expect(sanitized).toContain('access_token=***')
    expect(sanitized).not.toContain('\n')
    expect(sanitized.length).toBeLessThanOrEqual(300)
  })
  it('没有平台码时仍保留原始错误文本，不退化成空统称', () => {
    expect(courier.failureCode(new Error('socket hang up'))).toBe('transport_unknown')
    expect(courier.failure(new Error('socket hang up'), true)).toBe('transport_unknown(socket hang up)')
  })
})
