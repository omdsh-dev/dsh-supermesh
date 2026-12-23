import type { DshSupermeshKey, T } from '@/client/locale'
import { describe, expect, it } from 'vitest'
import { dicts } from '@/client/locale'
import { formatChatMessageSender, formatChatRoomPreview, formatChatRoomTitle } from '@/client/pages/chat/model'
import { formatTicketTriggerSource } from '@/client/pages/ticket/model'
import { formatTriggerEventRef, formatTriggerThreadLabel } from '@/client/pages/trigger/model'
import { formatWorkerDispatchPrompt, formatWorkerExecutionConfig, formatWorkerSourceLines } from '@/service/worker.prompt'
import { formatActorDisplay, formatDeliveryError, formatDeliveryTarget, formatForgeOutcomeTitle, formatMailboxTitle, formatPullArtifactTitle, formatThreadShortRef, isOpaqueIdentifier, middleEllipsis, parseThreadTarget, sanitizeChatText, sanitizeChatTitle, stripQqMentions } from '@/utils/display'
import { ShortIds } from '@/utils/short-ids'

const tZh: T = (key: DshSupermeshKey, params?: Record<string, unknown>) => {
  let text: string = dicts.zh[key]
  if (params) {
    for (const [k, v] of Object.entries(params))
      text = text.replaceAll(`{${k}}`, String(v))
  }
  return text
}

describe('shared middleEllipsis and chat text/title sanitization utilities', () => {
  it('labels PR reports once, preferring the linked thread and leaving other URLs unchanged', () => {
    const url = 'https://github.com/demo/orders/pull/86'
    expect(formatPullArtifactTitle(url, 'PR #86', '修复订单导出', '导出工单')).toBe('PR #86 修复订单导出')
    expect(formatPullArtifactTitle(url, 'PR #86', 'PR #86', '导出工单')).toBe('PR #86 导出工单')
    expect(formatPullArtifactTitle(url, 'PR #86 保留筛选', undefined, '导出工单')).toBe('PR #86 保留筛选')
    expect(formatPullArtifactTitle('https://git.example.com/group/repo/-/merge_requests/8', '保留筛选', undefined, '导出工单')).toBe('MR !8 保留筛选')
    expect(formatPullArtifactTitle('https://github.com/demo/orders/releases/tag/v1', 'Release v1', undefined, '导出工单')).toBe('Release v1')
  })

  it('formats PR/MR closure titles with the concrete change request and ticket fallback', () => {
    expect(formatForgeOutcomeTitle('T-051', 'merged', 'https://github.com/omdsh-dev/dsh-supermesh/pull/1433')).toBe('PR #1433 merged · T-051')
    expect(formatForgeOutcomeTitle('T-052', 'closed', 'https://gitlab.example.com/omdsh/dsh-ui/-/merge_requests/123')).toBe('MR !123 closed · T-052')
    expect(formatForgeOutcomeTitle('T-053', 'merged', null)).toBe('T-053 merged')
    expect(formatForgeOutcomeTitle('T-054', 'closed', 'https://example.invalid/change/7')).toBe('T-054 closed')
    expect(formatMailboxTitle({
      title: 'PR merged',
      message: 'T-051 的变更请求已合并：https://github.com/omdsh-dev/dsh-supermesh/pull/1433',
      ticketId: 'T-051',
    })).toBe('PR #1433 merged · T-051')
    expect(formatMailboxTitle({
      title: 'PR closed',
      message: 'T-052 的变更请求已关闭：https://gitlab.example.com/omdsh/dsh-ui/-/merge_requests/123',
      ticketId: 'T-052',
    })).toBe('MR !123 closed · T-052')
    expect(formatMailboxTitle({
      title: 'PR merged',
      message: 'T-053 的变更请求已合并：T-053',
      ticketId: 'T-053',
    })).toBe('T-053 merged')
    expect(formatMailboxTitle({
      title: 'PR #1433 merged · T-051',
      message: 'T-051 的变更请求已合并：https://github.com/omdsh-dev/dsh-supermesh/pull/1433',
      ticketId: 'T-051',
    })).toBe('PR #1433 merged · T-051')
    expect(formatMailboxTitle({ title: null, message: '普通通知' })).toBe('普通通知')
  })

  it('formats delivery targets and failures without raw QQ identifiers or API wrappers', () => {
    const groupId = '0AA47ACF54FCEF133435869D422E5214'
    expect(formatDeliveryTarget({ channelId: 'qq', kind: 'chat', refId: `group:${groupId}`, title: 'QQ群聊：DSH 最新版更新后页面长时间卡住' })).toBe('QQ 群聊 · DSH 最新版更新后页面长时间卡住')
    expect(formatDeliveryTarget({ channelId: 'qq', kind: 'chat', refId: `group:${groupId}` })).toBe('QQ 群聊 · 0AA47ACF…22E5214')
    expect(formatDeliveryTarget({ channelId: 'qq', kind: 'chat', refId: `c2c:${groupId}` })).toBe('QQ 私聊 · 0AA47ACF…22E5214')
    expect(formatDeliveryTarget({ channelId: 'github', kind: 'issue', refId: 'owner/repo:12' })).toBe('GitHub issue owner/repo:12')

    const raw = `remote_rejected[40034105] API Error [/v2/groups/${groupId}/messages]: 消息发送失败，群聊主动消息需要群主在群机器人资料卡中打开“机器人主动在群聊内发言”开关`
    expect(formatDeliveryError(raw)).toBe('remote_rejected[40034105] 请群主在 QQ 群机器人资料卡中打开「机器人主动在群聊内发言」开关')
    expect(formatDeliveryError(raw)).not.toContain(groupId)
    expect(formatDeliveryError(raw)).not.toContain('/v2/groups')
    expect(formatDeliveryError(raw)).not.toContain('API Error')
    expect(formatDeliveryError('remote_rejected[40034105] 消息发送失败，群聊主动消息需要群主在群机器人资料卡中打开“机器人主动在群聊内发言”开关')).toContain('40034105')
    expect(formatDeliveryError(`remote_rejected[304045] API Error [/v2/groups/${groupId}/messages]: 频率限制：单条消息 5 分钟内最多回复 4 条`)).toBe('remote_rejected[304045] 频率限制：单条消息 5 分钟内最多回复 4 条')
    expect(formatDeliveryError('unknown_repository(话题仓库 owner/renamed 与项目远端地址 https://github.com/owner/old 不一致)')).toBe('unknown_repository(话题仓库 owner/renamed 与项目远端地址 https://github.com/owner/old 不一致)')
    expect(formatDeliveryError('gone')).toBe('gone')
    expect(formatDeliveryError(null)).toBeUndefined()
  })

  it('preserves distinguishing prefix and suffix for long opaque IDs and leaves short text untouched', () => {
    expect(middleEllipsis('main')).toBe('main')
    expect(middleEllipsis('dsh/T-105')).toBe('dsh/T-105')

    const qqMsgId = `ROBOT1.0_aOQ${'x'.repeat(119)}FPmyNe`
    expect(qqMsgId.length).toBe(137)
    expect(middleEllipsis(qqMsgId, { head: 12, tail: 6 })).toBe('ROBOT1.0_aOQ…FPmyNe')

    const qqGroupId = '0AA47ACF54FCEF133435869D422E5214'
    expect(middleEllipsis(qqGroupId, { head: 8, tail: 7 })).toBe('0AA47ACF…22E5214')

    const branchCi = 'omdsh-dev/dsh-supermesh:branch:feat/very-long-branch-name'
    const shortenedCi = middleEllipsis(branchCi, 28)
    expect(shortenedCi.length).toBeLessThanOrEqual(28)
    expect([...shortenedCi].length).toBeLessThanOrEqual(28)
    expect(shortenedCi.startsWith('omdsh-dev/')).toBe(true)
    expect(shortenedCi.endsWith('ranch-name')).toBe(true)
    expect(shortenedCi).toContain('…')

    const sizedCi = middleEllipsis(branchCi, { maxLength: 34, head: 20, tail: 13 })
    expect([...sizedCi].length).toBeLessThanOrEqual(34)
    expect(sizedCi.startsWith('omdsh-dev/dsh-superm')).toBe(true)
    expect(sizedCi.endsWith('branch-name')).toBe(true)

    expect(middleEllipsis('😀😁😂😃😄😅😆😇😈😉😊😋', { head: 2, tail: 2 })).toBe('😀😁…😊😋')
  })

  it('strips 32-char hex openid mentions and numeric bot mentions while cleaning legacy chat titles', () => {
    expect(stripQqMentions('<@5EEA767DFEACD340DF024D7D31ACC6A9> 你好')).toBe('你好')
    expect(stripQqMentions('<@!5eea767dfeacd340df024d7d31acc6a9> 你好')).toBe('你好')
    expect(stripQqMentions('<@!10203040> 帮我查下', ['10203040'])).toBe('帮我查下')
    expect(stripQqMentions('第一行\n<@5EEA767DFEACD340DF024D7D31ACC6A9> 第二行')).toBe('第一行\n第二行')
    expect(stripQqMentions('日志：\n    at handler (index.ts:12)\n      at run (index.ts:40)')).toBe('日志：\n    at handler (index.ts:12)\n      at run (index.ts:40)')
    expect(sanitizeChatText('请帮 <@5EEA767DFEACD340DF024D7D31ACC6A9> 看下问题')).toBe('请帮 看下问题')

    expect(sanitizeChatTitle('QQ 群聊： <@5EEA767DFEACD340DF024D7D31ACC6A9> 你好')).toBe('QQ 群聊：你好')
    expect(sanitizeChatTitle('QQ 群聊: <@5EEA767DFEACD340DF024D7D31ACC6A9> 你好')).toBe('QQ 群聊: 你好')
    expect(sanitizeChatTitle('QQ 群聊： <@5EEA767DFEACD340DF024D7D31ACC6A9>')).toBe('QQ 群聊')
    expect(sanitizeChatTitle('QQ群聊：正常标题')).toBe('QQ群聊：正常标题')
    expect(sanitizeChatTitle('研发群')).toBe('研发群')
  })

  it('identifies opaque IDs and parses GitHub, GitLab, branch CI, and chat thread refs', () => {
    expect(isOpaqueIdentifier('ROBOT1.0_aOQxyz')).toBe(true)
    expect(isOpaqueIdentifier('0AA47ACF54FCEF133435869D422E5214')).toBe(true)
    expect(isOpaqueIdentifier('a1b2c3d4e5f6789012345678901234567890abcd')).toBe(true)
    expect(isOpaqueIdentifier('Hairyf')).toBe(false)
    expect(isOpaqueIdentifier('绯红之刃')).toBe(false)

    expect(formatActorDisplay('Hairyf', '728619B3AABBCCDD1122334455667788')).toBe('Hairyf')
    expect(formatActorDisplay('728619B3AABBCCDD1122334455667788', '728619B3AABBCCDD1122334455667788')).toBe('728619B3…667788')

    expect(parseThreadTarget({
      channelId: 'github',
      kind: 'pull',
      refId: 'omdsh-dev/dsh-better-sidebar:1327',
      threadId: 'github:omdsh-dev/dsh-better-sidebar:1327',
      url: 'https://github.com/omdsh-dev/dsh-better-sidebar/pull/1327',
    })).toEqual({
      type: 'forge',
      repo: 'omdsh-dev/dsh-better-sidebar',
      number: '1327',
      kind: 'pull',
      symbol: '#',
    })

    expect(formatThreadShortRef({
      channelId: 'gitlab',
      kind: 'pull',
      refId: 'https://gitlab.example.com/group/app:pull:45',
    })).toBe('group/app!45')

    expect(formatThreadShortRef({
      channelId: 'qq',
      kind: 'chat',
      refId: 'group:0AA47ACF54FCEF133435869D422E5214',
    })).toBe('0AA47ACF…22E5214')
  })
})

describe('uI display formatters for ticket list, chat page, and trigger detail', () => {
  it('formats ticket trigger sources without exposing raw QQ message IDs', () => {
    const qqTicket = formatTicketTriggerSource({
      channelId: 'qq',
      repositories: [],
      latestTriggerRef: `ROBOT1.0_aOQ${'x'.repeat(119)}FPmyNe`,
      latestTriggerKind: 'comment',
      latestTriggerActor: 'Hairyf',
      latestTriggerUrl: null,
      latestThreadRef: 'group:0AA47ACF54FCEF133435869D422E5214',
      latestThreadKind: 'chat',
    }, tZh)
    expect(qqTicket).toEqual({ text: 'Hairyf · 评论' })
    expect(qqTicket?.text).not.toContain('ROBOT1.0_')

    const qqPassive = formatTicketTriggerSource({
      channelId: 'qq',
      repositories: [],
      latestTriggerRef: 'passive_batch',
      latestTriggerKind: 'comment',
      latestTriggerActor: '绯红之刃',
      latestTriggerUrl: null,
      latestThreadRef: 'group:0AA47ACF54FCEF133435869D422E5214',
      latestThreadKind: 'chat',
    }, tZh)
    expect(qqPassive).toEqual({ text: '绯红之刃 · 群聊旁听' })

    const githubIssue = formatTicketTriggerSource({
      channelId: 'github',
      repositories: [],
      latestTriggerRef: null,
      latestTriggerKind: 'open',
      latestTriggerActor: 'hairyf',
      latestTriggerUrl: 'https://github.com/omdsh-dev/dsh-supermesh/issues/146',
      latestThreadRef: 'omdsh-dev/dsh-supermesh:146',
      latestThreadKind: 'issue',
    }, tZh)
    expect(githubIssue).toEqual({
      text: 'omdsh-dev/dsh-supermesh#146 · 新建',
      title: 'https://github.com/omdsh-dev/dsh-supermesh/issues/146',
      href: 'https://github.com/omdsh-dev/dsh-supermesh/issues/146',
    })

    const prTicket = formatTicketTriggerSource({
      channelId: 'github',
      repositories: [{
        ticketId: 'T-158',
        repositoryId: 'r-1',
        repositoryName: 'dsh-supermesh',
        repositorySlug: 'dsh-supermesh',
        directory: '/tmp/repo',
        remoteUrl: 'https://github.com/omdsh-dev/dsh-supermesh',
        defaultBranch: 'main',
        sourceKind: 'clone',
        worktreePath: null,
        branch: null,
        baseBranch: null,
        status: 'ready',
        prUrl: 'https://github.com/omdsh-dev/dsh-supermesh/pull/158',
        prState: 'open',
        ciState: null,
        mergeMethod: null,
        mergedAt: null,
        mergeError: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }],
      latestTriggerRef: 'main',
      latestTriggerKind: 'push',
      latestTriggerActor: 'bot',
      latestTriggerUrl: null,
      latestThreadRef: null,
      latestThreadKind: null,
    }, tZh)
    expect(prTicket).toEqual({
      text: 'PR #158 · 进行中',
      title: 'https://github.com/omdsh-dev/dsh-supermesh/pull/158',
      href: 'https://github.com/omdsh-dev/dsh-supermesh/pull/158',
    })
  })

  it('cleans legacy QQ titles, hides redundant member openid, and preserves message body in previews', () => {
    expect(formatChatRoomTitle({
      channelId: 'qq',
      chatId: '0AA47ACF54FCEF133435869D422E5214',
      scope: 'group',
      title: 'QQ 群聊： <@5EEA767DFEACD340DF024D7D31ACC6A9> 你好',
    }, tZh)).toEqual({
      text: 'QQ 群聊：你好',
      title: 'QQ 群聊：你好',
    })

    expect(formatChatRoomTitle({
      channelId: 'qq',
      chatId: '0AA47ACF54FCEF133435869D422E5214',
      scope: 'group',
      title: '0AA47ACF54FCEF133435869D422E5214',
    }, tZh)).toEqual({
      text: 'QQ 群聊 · 0AA47ACF…22E5214',
      title: '0AA47ACF54FCEF133435869D422E5214',
    })

    expect(formatChatMessageSender({
      senderName: 'Hairyf',
      senderId: '728619B3AABBCCDD1122334455667788',
    })).toEqual({
      text: 'Hairyf',
      title: '728619B3AABBCCDD1122334455667788',
    })

    expect(formatChatMessageSender({
      senderName: '728619B3AABBCCDD1122334455667788',
      senderId: '728619B3AABBCCDD1122334455667788',
    })).toEqual({
      text: '728619B3…667788',
      title: '728619B3AABBCCDD1122334455667788',
    })

    expect(formatChatRoomPreview({
      lastSenderName: 'Hairyf',
      lastMessagePreview: '<@5EEA767DFEACD340DF024D7D31ACC6A9> 帮我看下 CI 为什么挂了',
    })).toBe('Hairyf: 帮我看下 CI 为什么挂了')
  })

  it('formats trigger detail thread labels and event refs cleanly without raw dumps', () => {
    expect(formatTriggerThreadLabel({
      id: 'github:omdsh-dev/dsh-better-sidebar:1327',
      kind: 'pull',
      ref: 'omdsh-dev/dsh-better-sidebar:1327',
      url: 'https://github.com/omdsh-dev/dsh-better-sidebar/pull/1327',
    }, 'github', tZh)).toEqual({
      text: 'omdsh-dev/dsh-better-sidebar#1327',
      title: 'https://github.com/omdsh-dev/dsh-better-sidebar/pull/1327',
    })

    expect(formatTriggerThreadLabel({
      id: 'qq:group:0AA47ACF54FCEF133435869D422E5214',
      kind: 'chat',
      ref: 'group:0AA47ACF54FCEF133435869D422E5214',
    }, 'qq', tZh)).toEqual({
      text: 'QQ 群聊 · 0AA47ACF…22E5214',
      title: 'qq:group:0AA47ACF54FCEF133435869D422E5214',
    })

    const longQqRef = `ROBOT1.0_aOQ${'z'.repeat(119)}FPmyNe`
    expect(formatTriggerEventRef(longQqRef, tZh)).toEqual({
      text: 'ROBOT1.0_aOQ…FPmyNe',
      title: longQqRef,
      isEllipsized: true,
    })

    expect(formatTriggerEventRef('passive_batch', tZh)).toEqual({
      text: '群聊旁听',
      title: 'passive_batch',
      isEllipsized: false,
    })
  })
})

describe('worker dispatch prompt formatting', () => {
  it('renders readable execution config and omits Auto Merge Max Lines when autoMerge is disabled', () => {
    const off = formatWorkerExecutionConfig({ autoMerge: false, autoMergeMaxLines: 200 })
    expect(off).toBe('执行配置：\nAuto Merge：关闭')
    expect(off).not.toContain('Auto Merge Max Lines')
    expect(off).not.toContain('{')

    const on = formatWorkerExecutionConfig({ autoMerge: true, autoMergeMaxLines: 200 })
    expect(on).toBe('执行配置：\nAuto Merge：开启\nAuto Merge Max Lines：200')
  })

  it('formats readable source thread labels and puts typed short IDs on a separate line without thread/ prefix', () => {
    const refs = new ShortIds()
    const prLines = formatWorkerSourceLines([{
      threadId: 'github:omdsh-dev/dsh-better-sidebar:1327',
      thread: {
        id: 'github:omdsh-dev/dsh-better-sidebar:1327',
        channelId: 'github',
        kind: 'pull',
        refId: 'omdsh-dev/dsh-better-sidebar:1327',
        title: 'Improve sidebar',
        url: 'https://github.com/omdsh-dev/dsh-better-sidebar/pull/1327',
      },
      latest: {
        id: 'github:pull:omdsh-dev/dsh-better-sidebar:1327:revision:2',
        kind: 'ci',
        ref: 'a1b2c3d4e5f6789012345678901234567890abcd',
        actorName: null,
      },
    }], refs)
    expect(prLines).toEqual([
      'omdsh-dev/dsh-better-sidebar#1327（PR · 第 2 次修订）',
      'th:d3732b2d tr:4f633303',
    ])

    const qqLines = formatWorkerSourceLines([{
      threadId: 'qq:group:0AA47ACF54FCEF133435869D422E5214',
      thread: {
        id: 'qq:group:0AA47ACF54FCEF133435869D422E5214',
        channelId: 'qq',
        kind: 'chat',
        refId: 'group:0AA47ACF54FCEF133435869D422E5214',
        title: 'QQ 群聊： <@5EEA767DFEACD340DF024D7D31ACC6A9> 查下线上告警',
        url: null,
      },
      latest: {
        id: 'qq:group:0AA47ACF54FCEF133435869D422E5214:msg:ROBOT1.0_xyz',
        kind: 'comment',
        ref: 'ROBOT1.0_xyz',
        actorName: 'Hairyf',
      },
    }], refs)
    expect(qqLines[0]).toBe('QQ 群聊：查下线上告警（评论）')
    expect(qqLines[0]).not.toContain('<@')
    expect(qqLines[1]).toBe('th:22405791 tr:cbbed783')
  })

  it('builds initial dispatch and redispatch prompts without JSON, thread/ wrappers, or redundant closing line', () => {
    const sources = [{
      threadId: 'github:omdsh-dev/dsh-better-sidebar:1327',
      thread: {
        id: 'github:omdsh-dev/dsh-better-sidebar:1327',
        channelId: 'github',
        kind: 'pull' as const,
        refId: 'omdsh-dev/dsh-better-sidebar:1327',
        title: 'Improve sidebar',
        url: 'https://github.com/omdsh-dev/dsh-better-sidebar/pull/1327',
      },
      latest: {
        id: 'github:pull:omdsh-dev/dsh-better-sidebar:1327:revision:2',
        kind: 'ci' as const,
        ref: 'a1b2c3d4e5f6789012345678901234567890abcd',
        actorName: null,
      },
    }]

    const refs = new ShortIds()
    const initial = formatWorkerDispatchPrompt({
      ticket: { id: 'T-146', title: '清理原始标识', description: '约束：不改数据库 schema', workspaceDir: null },
      settings: { autoMerge: false, autoMergeMaxLines: 200 },
      sources,
      dispatched: false,
      recoveryNote: null,
      resumeNote: '恢复继续',
    }, refs)
    expect(initial).toBe([
      'T-146: 清理原始标识',
      '约束：不改数据库 schema',
      '执行配置：',
      'Auto Merge：关闭',
      '来源话题：',
      'omdsh-dev/dsh-better-sidebar#1327（PR · 第 2 次修订）',
      'th:d3732b2d tr:4f633303',
    ].join('\n'))
    expect(initial).not.toContain('你的最后一条消息会原样转给项目编排。')
    expect(initial).not.toContain('thread/')
    expect(initial).not.toContain('{"autoMerge"')

    const redispatch = formatWorkerDispatchPrompt({
      ticket: { id: 'T-146', title: '清理原始标识', description: '约束：不改数据库 schema', workspaceDir: null },
      settings: { autoMerge: true, autoMergeMaxLines: 200 },
      sources,
      dispatched: true,
      recoveryNote: null,
      resumeNote: '恢复继续',
    }, refs)
    expect(redispatch).toBe([
      'T-146: 清理原始标识',
      '恢复继续',
      '来源话题：',
      'omdsh-dev/dsh-better-sidebar#1327（PR · 第 2 次修订）',
      'th:d3732b2d tr:4f633303',
    ].join('\n'))
    expect(redispatch).not.toContain('thread/')
    expect(redispatch).not.toContain('你的最后一条消息会原样转给项目编排。')
  })
})
