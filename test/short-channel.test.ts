import type { ThreadRow } from '@/channel/_shared/types'
import { describe, expect, it } from 'vitest'
import { channelContext, channelMessages, channelThread, channelTrigger } from '@/ai/_shared/tools/channel.output'
import { channelResource } from '@/ai/_shared/tools/channel.utils'
import { shortJson } from '@/ai/_shared/tools/rows'
import { ShortIds } from '@/utils/short-ids'

const chatId = 'room:bot:chat'
const projectId = 'project-2009c78c-6529-4d5f-806f-d235b63aa1eb'
const threadId = `ds-bot:group:${chatId}`
const triggerId = `${threadId}:msg:1`
const at = '2026-12-01T10:00:00Z'
const thread: ThreadRow = {
  id: threadId,
  channelId: 'ds-bot',
  kind: 'chat',
  mainAgentId: null,
  projectId,
  title: '内部群名',
  refId: `group:${chatId}`,
  url: `thread/${threadId}`,
  createdAt: at,
  updatedAt: at,
  triage: 'pending',
  triagedAt: null,
}

describe('渠道短引用', () => {
  it('解析裸短 ID 与带资源前缀的新旧 ID，不接受错误类型或不可见对象', async () => {
    const refs = new ShortIds()
    const th = refs.short('th', threadId)
    const tr = refs.short('tr', triggerId)
    for (const resource of [th, `thread/${th}`, `thread/${threadId}`])
      expect(await channelResource(refs, resource)).toEqual({ threadId })
    for (const resource of [tr, `trigger/${tr}`, `trigger/${triggerId}`])
      expect(await channelResource(refs, resource)).toEqual({ triggerId })
    expect(await channelResource(refs, 'ticket/T-105')).toEqual({ ticketId: 'T-105' })
    const url = 'https://github.com/team/repo/issues/32'
    expect(await channelResource(refs, url)).toEqual({ resource: url })
    for (const resource of [`thread/${tr}`, `trigger/${th}`, `ticket/${tr}`, refs.short('m', '1'), 'th:ab'])
      await expect(channelResource(refs, resource)).rejects.toThrow()
    const restricted = new ShortIds()
    restricted.add('th', threadId, false)
    await expect(channelResource(restricted, th)).rejects.toThrow(/无权访问/)
  })

  it('整页预注册冲突消息后再缩短触发与引用，去掉重复内部地址，不改正文或外部链接', () => {
    const refs = new ShortIds()
    const ids = ['room:bot:chat:33362', 'room:bot:chat:167201']
    const body = `保留正文 ${threadId}`
    const external = `https://example.org/${chatId}`
    const result = channelMessages(refs, {
      items: ids.map((id, index) => ({ id, body, kind: 'message', actor: 'User', url: index ? external : `thread/${threadId}`, createdAt: at, updatedAt: at })),
      next_offset: 2,
      next_resource: null,
    }, thread, {
      id: triggerId,
      threadId,
      channelId: 'ds-bot',
      kind: 'comment',
      actorName: 'User',
      human: 1,
      mentioned: 1,
      text: '已撤回',
      url: thread.url,
      ref: ids[0],
      at,
    })
    expect(result.items.map(item => refs.resolve('m', item.id))).toEqual(ids)
    expect(result.items[0].id).toMatch(/^m:abc7335f[\da-f]+$/)
    expect(result.items[0].body).toBe(body)
    expect(result.items[0].url).toBeUndefined()
    expect(result.items[1].url).toBe(external)
    expect(result.trigger?.ref).toBe(result.items[0].id)
    expect(result.trigger?.threadId).toBe(result.thread.id)
    expect(result.trigger?.text).toBeUndefined()
    expect(result.thread.roomId).toBe(refs.short('r', chatId))
    expect(result.thread.projectId).toBeNull()
    expect(result.thread.title).toBeNull()
    expect(JSON.stringify(result.thread)).not.toContain(chatId)
    expect(result.next_offset).toBe(2)
  })

  it('旁听状态与历史记录共用短引用，保留变更 ID 和规则原文', () => {
    const refs = new ShortIds()
    const run = { chatId, chatTitle: chatId, threadId, triggerId, fromMessageId: 'room:bot:chat:33362', toMessageId: 'room:bot:chat:167201' }
    const output = JSON.parse(shortJson(refs, {
      groups: [{ chatId, name: chatId, defaultProjectId: projectId, live: { lastRun: run } }],
      recentRuns: [run],
      change: { id: 'change-42', chatId, after: { instructions: threadId } },
    }))
    const group = output.groups[0]
    expect(group.chatId).toBe(refs.short('r', chatId))
    expect(group.name).toBe(group.chatId)
    expect(group.defaultProjectId).toBe(refs.short('p', projectId))
    expect(group.live.lastRun).toEqual(output.recentRuns[0])
    expect(group.live.lastRun).toMatchObject({ chatTitle: group.chatId, threadId: refs.short('th', threadId), triggerId: refs.short('tr', triggerId) })
    expect(refs.resolve('m', group.live.lastRun.fromMessageId)).toBe(run.fromMessageId)
    expect(refs.resolve('m', group.live.lastRun.toMessageId)).toBe(run.toMessageId)
    expect(output.change).toEqual({ id: 'change-42', chatId: group.chatId, after: { instructions: threadId } })
  })

  it('只对可见的群和关联项目给出短引用，保留群事实和仓库引用', () => {
    const refs = new ShortIds()
    const context = channelContext(refs, {
      channel: 'ds-bot',
      scope: 'group',
      chatId,
      room: {
        name: '群',
        mode: 'admin',
        members: [],
        rosterComplete: true,
        openTodoCount: 1,
        openTodos: ['发布'],
        projectSource: 'workspace',
        projects: [{ id: projectId, name: '应用' }],
        defaultProjectId: projectId,
      },
    })
    expect(context?.chatId).toBe(refs.short('r', chatId))
    expect(context?.room?.defaultProjectId).toBe(refs.short('p', projectId))
    expect(context?.room?.projects).toEqual([{ id: context?.room?.defaultProjectId, name: '应用' }])
    expect(context?.room?.openTodos).toEqual(['发布'])
    const url = 'https://github.com/team/repo/issues/32'
    const issue: ThreadRow = { ...thread, id: 'github:team/repo:32', channelId: 'github', refId: 'team/repo:32', kind: 'issue', url }
    expect(channelThread(refs, issue)).toMatchObject({ url, refId: 'team/repo:32', projectId: refs.short('p', projectId) })
    const trigger = channelTrigger(refs, {
      id: `${issue.id}:open`,
      threadId: issue.id,
      channelId: 'github',
      kind: 'open',
      actorName: 'dev',
      human: 1,
      mentioned: 0,
      text: projectId,
      url,
      ref: 'feature/sync',
      at,
    }, issue)
    expect(trigger).toMatchObject({ url, ref: 'feature/sync', text: projectId })
  })
})
