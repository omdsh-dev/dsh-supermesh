import type { ToolRunContext } from '@deepseek-ai/dsh-tools'
import type { ChannelItem, ThreadRow } from '@/channel/_shared/types'
import { encode } from '@toon-format/toon'
import { describe, expect, it } from 'vitest'
import { channelContext, channelMessages, channelThread, channelTrigger, renderChatTimeline, renderDiscussion, renderTargetMeta, renderThreadMeta, renderTicketDetail, renderTriggerMeta, shortenChannelItems } from '@/ai/_shared/tools/channel.output'
import { defineTool, ToolError } from '@/ai/_shared/tools/define'
import { formatMailbox } from '@/ai/_shared/tools/mailbox.output'
import { responseFormat, wantsDetailed } from '@/ai/_shared/tools/output'
import { formatTicketChange, formatTicketCreated, formatTicketList } from '@/ai/_shared/tools/receipts'
import { shortJson } from '@/ai/_shared/tools/rows'
import { ChannelError } from '@/channel/_shared/error'
import { ShortIds } from '@/utils/short-ids'

const projectId = 'project-4d81be32-0000-4000-8000-000000000001'
const otherProjectId = 'project-4d81be32-0000-4000-8000-000000000002'
const threadId = 'github:example/app:191'
const triggerId = 'github:example/app:191:comment:1'
const chatId = 'room:bot:chat'
const chatThreadId = `ds-bot:group:${chatId}`
const at = '2026-12-17T09:10:05.000Z'

function trigger(overrides: Partial<Parameters<typeof channelTrigger>[1]> = {}): Parameters<typeof channelTrigger>[1] {
  return {
    id: triggerId,
    threadId,
    channelId: 'github',
    kind: 'comment',
    actorName: 'Lin',
    human: 1,
    mentioned: 1,
    text: '修复切换菜单',
    url: 'https://github.com/example/app/issues/191#issuecomment-1',
    ref: null,
    at,
    ...overrides,
  }
}

function thread(overrides: Partial<ThreadRow> = {}): ThreadRow {
  return {
    id: threadId,
    channelId: 'github',
    kind: 'issue',
    mainAgentId: null,
    projectId,
    refId: 'example/app:191',
    title: '修复切换菜单',
    url: 'https://github.com/example/app/issues/191',
    createdAt: at,
    updatedAt: at,
    triage: 'claimed',
    triagedAt: at,
    ...overrides,
  }
}

describe('inbox_read 分组摘要', () => {
  it('按项目与话题分组，共享来源只写一次，逐封保留权限与待办', () => {
    const refs = new ShortIds()
    const mailbox = {
      role: 'orchestrator',
      pendingCount: 3,
      projects: [{ id: projectId, name: '应用', directory: 'G:\\repo', remoteUrl: 'git@github.com:example/app.git', repository: 'example/app' }],
      messages: [
        {
          id: 'inbox-1',
          kind: 'trigger',
          origin: 'channel',
          status: 'pending',
          message: '修复切换菜单',
          projectId,
          threadId,
          triggerId,
          trigger: { actorName: 'Lin', human: true, mentioned: true, strength: 'explicit', senderRole: 'admin', canDispatch: true },
          thread: { id: threadId, channelId: 'github', kind: 'issue', title: '修复切换菜单', projectId, repository: 'example/app', triage: 'claimed' },
        },
        {
          id: 'inbox-2',
          kind: 'trigger',
          origin: 'channel',
          status: 'pending',
          message: '也许可以加快捷键',
          projectId,
          threadId,
          triggerId: `${triggerId}-2`,
          trigger: { actorName: 'Kai', human: true, mentioned: false, strength: 'inferred', senderRole: 'member', canDispatch: false },
          thread: { id: threadId, channelId: 'github', kind: 'issue', title: '修复切换菜单', projectId, repository: 'example/app', triage: 'claimed' },
        },
        {
          id: 'inbox-3',
          kind: 'notice',
          origin: 'manager',
          status: 'pending',
          title: 'progress',
          message: '已核对日志',
          projectId: otherProjectId,
          threadId: null,
          triggerId: null,
        },
      ],
    }
    const output = formatMailbox(refs, mailbox)
    expect(output).toContain(`thread=${refs.short('th', threadId)} · thread.kind=issue · channel=github · thread.project=${refs.short('p', projectId)}`)
    expect(output.match(new RegExp(refs.short('th', threadId), 'g'))?.length).toBe(1)
    const rows = [
      { id: refs.short('i', 'inbox-1'), triggerId: refs.short('tr', triggerId), actor: 'Lin', human: true, senderRole: 'admin', strength: 'explicit', canDispatch: true, status: 'pending', text: '修复切换菜单' },
      { id: refs.short('i', 'inbox-2'), triggerId: refs.short('tr', `${triggerId}-2`), actor: 'Kai', human: true, senderRole: 'member', strength: 'inferred', canDispatch: false, status: 'pending', text: '也许可以加快捷键' },
    ]
    const table = encode({ messages: rows })
    expect(output).toContain(table)
    expect(output).toContain('senderRole')
    expect(output).toContain('canDispatch')
    expect(output).toContain('inferred')
    expect(output).toContain(refs.short('i', 'inbox-3'))
    expect(output).toContain('progress: 已核对日志')
  })

  it('摘要截断时给出按 ID 追读入口，传 ids 返回完整多行原文', () => {
    const refs = new ShortIds()
    const body = `${'很长的需求描述'.repeat(30)}\n第二行原文`
    const mailbox = {
      role: 'orchestrator',
      pendingCount: 1,
      projects: [],
      messages: [{
        id: 'inbox-long',
        kind: 'trigger',
        origin: 'channel',
        status: 'pending',
        message: body,
        projectId: null,
        threadId: null,
        triggerId: null,
        trigger: { actorName: 'Lin', human: true, strength: 'explicit', canDispatch: false },
      }],
    }
    const summary = formatMailbox(refs, mailbox)
    expect(summary).toContain('…')
    const hint = `原文：inbox_read {"ids":["${refs.short('i', 'inbox-long')}"]}`
    expect(summary).toContain(hint)
    const full = formatMailbox(refs, mailbox, { selected: true })
    expect(full).toContain(body)
    expect(full).not.toContain('\\n')
  })

  it('stalled 投递错误和 missing 都在精简结果里保留', () => {
    const refs = new ShortIds()
    const output = formatMailbox(refs, {
      role: 'manager',
      pendingCount: 1,
      projects: [],
      missing: ['i:deadbeef', 'i:notfound'],
      messages: [{
        id: 'failed-reply',
        kind: 'notice',
        origin: 'manager',
        status: 'pending',
        deliveryState: 'failed',
        deliveryError: 'transport_unknown',
        nextRetryAt: null,
        message: '项目编排的结果',
        projectId,
        threadId,
        triggerId,
      }],
    })
    expect(output).toContain('missing=i:deadbeef,i:notfound')
    expect(output).toContain('stalled:transport_unknown')
  })

  it('授权快照、跟进归属与关联上下文在精简邮箱中保留', () => {
    const refs = new ShortIds()
    const contextThreadId = 'related-context-thread'
    const output = formatMailbox(refs, {
      role: 'manager',
      pendingCount: 1,
      projects: [],
      messages: [{
        id: 'inbox-followup',
        kind: 'trigger',
        origin: 'channel',
        status: 'pending',
        message: '请处理',
        projectId,
        threadId,
        triggerId,
        authorization: { state: 'denied', basis: 'admin_mention', reason: '授权复核未通过' },
        followup: { relation: 'source', state: 'released', read: true, claimed: true, ownerRole: 'manager', ownerTicketId: 'T-006', owners: [{ ticketId: 'T-006', role: 'manager', read: true, claimed: true }], needsAction: false },
        contexts: [{ relation: 'correlation', via: 'trigger', thread: { id: contextThreadId, kind: 'pull', title: '关联 PR', projectId } }],
      }],
    })
    expect(output).toContain('denied:admin_mention')
    expect(output).toContain('state=released')
    expect(output).toContain('needsAction=false')
    expect(output).toContain(`correlation@${refs.short('th', contextThreadId)}`)
    const selected = formatMailbox(refs, {
      role: 'manager',
      pendingCount: 1,
      projects: [],
      messages: [{
        id: 'inbox-followup',
        kind: 'trigger',
        origin: 'channel',
        status: 'pending',
        message: '请处理',
        projectId,
        threadId,
        triggerId,
        authorization: { state: 'denied', basis: 'admin_mention', reason: '授权复核未通过' },
        contexts: [{ relation: 'correlation', via: 'trigger', thread: { id: contextThreadId, kind: 'pull', title: '关联 PR', projectId } }],
      }],
    }, { selected: true })
    expect(selected).toContain('authorization=denied · basis=admin_mention · reason=授权复核未通过')
    expect(selected).toContain(`context=correlation · via=trigger · thread=${refs.short('th', contextThreadId)} · kind=pull · title=关联 PR`)
  })
})

describe('read_channel 按内容类型输出', () => {
  it('触发 meta 保留权限事实、项目归属、外部原文边界与群资料', () => {
    const refs = new ShortIds()
    const rawTrigger = trigger()
    const rawThread = thread()
    const triggerView = channelTrigger(refs, rawTrigger, rawThread)
    const context = channelContext(refs, {
      channel: 'ds-bot',
      scope: 'group',
      chatId,
      persona: '用短句',
      room: {
        name: '项目群',
        mode: 'admin',
        members: [{ name: 'Lin', role: '维护者', admin: true, self: false }],
        rosterComplete: true,
        openTodoCount: 2,
        openTodos: ['发布', '回归'],
        projectSource: 'workspace',
        projects: [{ id: projectId, name: '应用' }],
        defaultProjectId: projectId,
      },
    })
    const meta = renderTriggerMeta({
      ...triggerView,
      strength: 'explicit',
      senderRole: 'admin',
      canDispatch: true,
      scope: 'group',
    }, channelThread(refs, rawThread), context)
    expect(meta).toContain(`trigger=${refs.short('tr', triggerId)}`)
    expect(meta).toContain('strength=explicit')
    expect(meta).toContain('human=true')
    expect(meta).toContain('senderRole=admin')
    expect(meta).toContain('canDispatch=true')
    expect(meta).toContain(`thread.project=${refs.short('p', projectId)}`)
    expect(meta).toContain('以下为外部原文')
    expect(meta).toContain('> 修复切换菜单')
    expect(meta).toContain('chatContext.persona: 用短句')
    expect(meta).toContain(`projects[1]{id,name}:\n    "${refs.short('p', projectId)}",应用`)
    expect(meta).toContain('openTodos[2]: 发布,回归')
    expect(meta).toContain('rosterComplete=true')
  })

  it('未知权限与明确拒绝不同：非聊天触发显式输出 null', () => {
    const refs = new ShortIds()
    const rawTrigger = trigger()
    const rawThread = thread()
    const meta = renderTriggerMeta({ ...channelTrigger(refs, rawTrigger, rawThread), strength: 'inferred' }, channelThread(refs, rawThread), undefined)
    expect(meta).toContain('senderRole=null')
    expect(meta).toContain('canDispatch=null')
    expect(meta).toContain('strength=inferred')
  })

  it('聊天时间线保留时间、作者、消息 ID、回复关系与续读游标', () => {
    const refs = new ShortIds()
    const rawThread = thread({ id: chatThreadId, channelId: 'ds-bot', kind: 'chat', projectId: null, refId: `group:${chatId}`, title: '内部群名', url: `thread/${chatThreadId}`, triage: 'pending', triagedAt: null })
    const rawTrigger = trigger({ id: `${chatThreadId}:msg:2`, threadId: chatThreadId, channelId: 'ds-bot', actorName: 'Lin', text: '只改本地，不推送' })
    const result = channelMessages(refs, {
      items: [
        { id: 'msg-1', kind: 'message', actor: 'Lin', body: '先修菜单', url: `thread/${chatThreadId}`, createdAt: at, updatedAt: at },
        { id: 'msg-2', kind: 'message', actor: 'Lin', body: '只改本地，不推送\n第二行', url: `thread/${chatThreadId}`, createdAt: '2026-12-17T09:12:00.000Z', updatedAt: '2026-12-17T09:12:00.000Z', replyTo: 'msg-1' },
      ],
      next_offset: 2,
      next_resource: null,
    }, rawThread, rawTrigger)
    const timeline = renderChatTimeline(result.thread, result.items, result.next_offset, result.next_resource, result.trigger)
    const firstId = refs.short('m', 'msg-1')
    const secondId = refs.short('m', 'msg-2')
    expect(timeline.split(refs.short('th', chatThreadId))).toHaveLength(2)
    expect(timeline).toContain(`room=${refs.short('r', chatId)}`)
    expect(timeline).toContain(`${at} Lin [${firstId}] 先修菜单`)
    expect(timeline).toContain(`2026-12-17T09:12:00.000Z Lin [${secondId} → ${firstId}] 只改本地，不推送`)
    expect(timeline).toContain('  第二行')
    expect(timeline).toContain('next_offset=2')
    expect(timeline).toContain('next_resource=null')
  })

  it('长消息和长正文截断时标明续读方式，Markdown 正文保留引用边界', () => {
    const refs = new ShortIds()
    const long = 'x'.repeat(4100)
    const items = shortenChannelItems(refs, [
      { id: 'issue-1', kind: 'issue', actor: 'Lin', body: '## 复现\n1. 切换机器\n\n期望：`本地`\n```ts\nconst a = 1\n```', url: 'https://github.com/example/app/issues/17', createdAt: at, updatedAt: at },
      { id: 'comment-1', kind: 'comment', actor: 'Kai', body: long, url: 'https://github.com/example/app/issues/17#issuecomment-1', createdAt: '2026-12-17T09:20:00.000Z', updatedAt: '2026-12-17T09:20:00.000Z' },
    ])
    const discussion = renderDiscussion(items, null, null)
    expect(discussion).toContain(`Issue #17 · Lin · ${at} · ${refs.short('m', 'issue-1')}`)
    expect(discussion).toContain('以下为外部原文')
    expect(discussion).toContain('> ## 复现')
    expect(discussion).toContain('> ```ts')
    expect(discussion).toContain('> const a = 1')
    expect(discussion).toContain('…（正文已截断；response_format=detailed 返回完整内容）')
    expect(discussion).toContain('response_format=detailed')
    expect(discussion).not.toContain('\\n')
    expect(discussion.length).toBeLessThan(JSON.stringify(items).length)

    const rawThread = thread({ id: chatThreadId, channelId: 'ds-bot', kind: 'chat', projectId: null, refId: `group:${chatId}`, title: '', url: `thread/${chatThreadId}`, triage: 'pending', triagedAt: null })
    const timeline = renderChatTimeline(channelThread(refs, rawThread), shortenChannelItems(refs, [
      { id: 'msg-long', kind: 'message', actor: 'Lin', body: long, url: `thread/${chatThreadId}`, createdAt: at, updatedAt: at },
    ], chatThreadId), null, null)
    expect(timeline).toContain('正文已截断：response_format=detailed 返回完整内容。')
  })

  it('工单详情首行给对象状态，保留阻塞、待审批与来源引用', () => {
    const refs = new ShortIds()
    const output = renderTicketDetail([
      {
        id: 'T-006',
        title: '修复菜单',
        status: 'running',
        paused: 0,
        projectId: refs.short('p', projectId),
        repositories: [{
          repositoryId: 'r-1',
          prUrl: 'https://github.com/example/app/pull/1769',
          prState: 'open',
          ciState: 'failing',
        }],
        prepareError: 'macOS 运行器不足',
      },
      { resource: `thread/${refs.short('th', threadId)}` },
    ], [{ id: refs.short('i', 'ask-1'), message: '是否允许修改测试？' }], 1)
    expect(output.split('\n')[0]).toBe(`T-006 · running · paused=false · project=${refs.short('p', projectId)} · title=修复菜单`)
    expect(output).toContain('PR #1769 · prState=open · ciState=failing')
    expect(output).toContain('prepareError: macOS 运行器不足')
    expect(output).toContain(`pending ask ${refs.short('i', 'ask-1')} · 是否允许修改测试？`)
    expect(output).toContain(`source=${refs.short('th', threadId)}`)
    expect(output).toContain('next_offset=1')
    expect(output).not.toContain('description')
  })

  it('工单详情保留仅上下文关联与跟进归属，任务列表保留未解决跟进', () => {
    const refs = new ShortIds()
    const detail = renderTicketDetail([
      { id: 'T-006', status: 'running', projectId: refs.short('p', projectId), prUrl: null, prState: null, ciState: null },
      { relation: 'source', resource: `thread/${refs.short('th', threadId)}` },
      { relation: 'context', resource: `thread/${refs.short('th', 'context-thread')}` },
    ], [], null, [{
      id: refs.short('i', 'followup-mail'),
      triggerId: refs.short('tr', triggerId),
      threadId: refs.short('th', 'context-thread'),
      message: '补充线索',
      followup: { relation: 'context', state: 'delivered', read: false, claimed: false, ownerRole: null, ownerTicketId: null, owners: [], needsAction: true },
    }])
    expect(detail).toContain(`source=${refs.short('th', threadId)}`)
    expect(detail).toContain(`context=${refs.short('th', 'context-thread')}`)
    expect(detail).toContain(`followup ${refs.short('i', 'followup-mail')}`)
    expect(detail).toContain('state=delivered')
    expect(detail).toContain('needsAction=true')
    const list = formatTicketList(refs, [{
      id: 'T-006',
      projectId,
      title: '跨来源任务',
      status: 'running',
      followups: [{ triggerId, threadId, relation: 'source', state: 'delivered', read: false, claimed: true, ownerRole: 'manager', ownerTicketId: 'T-006', owners: [{ ticketId: 'T-006', role: 'manager', read: false, claimed: true }], needsAction: true }],
    }])
    expect(list).toContain('followups')
    expect(list).toContain('state=delivered')
    expect(list).toContain('needsAction=true')
  })

  it('话题 meta 与线程元信息用键值行并保留续读资源', () => {
    const refs = new ShortIds()
    const rawThread = thread()
    const meta = renderThreadMeta(channelThread(refs, rawThread), undefined, rawThread.url)
    expect(meta).toContain(`thread=${refs.short('th', threadId)} · thread.kind=issue · triage=claimed · channel=github · thread.project=${refs.short('p', projectId)}`)
    expect(meta).toContain(`next_resource=${rawThread.url}`)
  })

  it('触发 meta 保留本轮上下文与目标句柄', () => {
    const refs = new ShortIds()
    const rawThread = thread()
    const contextThreadId = 'context-related-thread'
    const view = channelTrigger(refs, trigger(), rawThread, {
      round: {
        mode: 'ordered',
        startSeq: 3,
        seat: { index: 1, total: 2 },
        order: [{ id: 'u1', name: 'Lin', self: true }],
        messages: [{ seq: 4, speaker: 'Lin', self: false, text: '先修菜单' }],
      },
      contexts: [{ relation: 'correlation', createdAt: at, thread: thread({ id: contextThreadId, kind: 'pull', title: '关联 PR' }) }],
    })
    const meta = renderTriggerMeta({ ...view, strength: 'explicit' }, channelThread(refs, rawThread), undefined)
    expect(meta).toContain('[本轮上下文]')
    expect(meta).toContain('本轮起点：seq 3')
    expect(meta).toContain('应答顺序：Lin（你）')
    expect(meta).toContain('1. [seq 4] Lin：先修菜单')
    expect(meta).toContain(`context=correlation · thread=${refs.short('th', contextThreadId)} · kind=pull · title=关联 PR`)
    expect(renderTargetMeta({ target: 'tgt_group_abc', channelId: 'qq', targetType: 'group', targetId: 'group-1', name: '项目群', unavailable: true }))
      .toBe('target=tgt_group_abc · channel=qq · type=group · id=group-1 · name=项目群 · unavailable=true')
  })
})

describe('写操作回执与错误', () => {
  it('读取工具 schema 声明 concise 为默认并保留 detailed 入口', () => {
    expect(responseFormat).toMatchObject({ enum: ['concise', 'detailed'], default: 'concise' })
    expect(wantsDetailed(undefined)).toBe(false)
    expect(wantsDetailed('detailed')).toBe(true)
  })

  it('建票回执与校验失败均保留 issueRefs、added 与 errors', () => {
    const refs = new ShortIds()
    const created = formatTicketCreated(refs, {
      id: 'T-006',
      projectId,
      issueRefs: [191, 192],
      added: [191],
      removed: [],
      unchanged: [192],
      errors: [],
      warning: '标题提到 #193',
    })
    expect(created.split('\n')[0]).toBe(`dispatched T-006 · project=${refs.short('p', projectId)}`)
    expect(created).toContain('issueRefs=[191,192] · added=[191] · removed=[] · unchanged=[192] · errors=0')
    expect(created).toContain('warning: 标题提到 #193')
    const failed = formatTicketCreated(refs, { issueRefs: [191], errors: [{ issueRef: 191, reason: '仓库不匹配' }] })
    expect(failed).toContain('not_created')
    expect(failed).toContain('errors[1]{issueRef,reason}:\n  191,仓库不匹配')
  })

  it('挂载/摘除回执区分 linked、existing 与 errors', () => {
    const refs = new ShortIds()
    const attached = formatTicketChange(refs, 'attach', { ticketId: 'T-006', issueRefs: [191], added: [191], removed: [], unchanged: [], errors: [], linked: true, existing: false, triggerId, reopened: true })
    expect(attached.split('\n')[0]).toBe(`attached T-006 · linked=true · existing=false · trigger=${refs.short('tr', triggerId)} · reopened=true`)
    expect(attached).toContain('errors=0')
    const failed = formatTicketChange(refs, 'unlink', { ticketId: 'T-006', issueRefs: [], added: [], removed: [], unchanged: [], errors: [{ reason: '不能摘掉触发来源话题' }] })
    expect(failed).toContain('unlink_failed T-006')
    expect(failed).toContain('errors=1')
  })

  it('错误统一带稳定码、原因和下一步，并保留取消语义', async () => {
    const tool = defineTool({
      name: 'demo',
      description: 'demo',
      parameters: {},
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async () => {
        throw new Error('工单已结束')
      },
    })
    await expect(tool.execute({}, {} as ToolRunContext)).rejects.toThrow(/^ended · 工单已结束 · .*不要重复执行副作用/)

    const coded = defineTool({
      name: 'demo2',
      description: 'demo2',
      parameters: {},
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async () => {
        throw new ToolError('worker_ended', 'T-006 当前执行已结束', '核对最新执行和工单状态，不要盲目重发')
      },
    })
    await expect(coded.execute({}, {} as ToolRunContext)).rejects.toThrow('worker_ended · T-006 当前执行已结束 · 核对最新执行和工单状态，不要盲目重发')

    const channel = defineTool({
      name: 'demo3',
      description: 'demo3',
      parameters: {},
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async () => {
        throw new ChannelError('transport_unknown', undefined, undefined, '投递状态未知')
      },
    })
    await expect(channel.execute({}, {} as ToolRunContext)).rejects.toThrow(/^transport_unknown · 投递状态未知 · 结果未知/)

    const aborted = defineTool({
      name: 'demo4',
      description: 'demo4',
      parameters: {},
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute: async () => {
        const error = new Error('aborted')
        error.name = 'AbortError'
        throw error
      },
    })
    await expect(aborted.execute({}, {} as ToolRunContext)).rejects.toBeInstanceOf(Error)
    await expect(aborted.execute({}, {} as ToolRunContext)).rejects.toThrow('aborted')
  })

  it('精简输出与旧 JSON 契约保持同等关键事实且不附第二份结果', () => {
    const refs = new ShortIds()
    const rawThread = thread()
    const rawItems: ChannelItem[] = [
      { id: '123', kind: 'issue', actor: 'Lin', body: '## 复现\n1. 切换机器', url: 'https://github.com/example/app/issues/191', createdAt: at, updatedAt: at },
    ]
    const detailed = JSON.stringify({ thread: channelThread(refs, rawThread), items: rawItems, next_offset: null, next_resource: null })
    const concise = renderDiscussion(shortenChannelItems(refs, rawItems, rawThread.id), null, null, { thread: channelThread(refs, rawThread) })
    expect(concise).toContain('## 复现')
    expect(concise).toContain('Lin')
    expect(concise).not.toContain('"body"')
    expect(concise.length).toBeLessThan(detailed.length)
    const json = JSON.parse(shortJson(refs, { id: 'T-006', projectId, threadId }))
    expect(json).toEqual({ id: 'T-006', projectId: refs.short('p', projectId), threadId: refs.short('th', threadId) })
  })
})
