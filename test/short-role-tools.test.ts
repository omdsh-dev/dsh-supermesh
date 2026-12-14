import { describe, expect, it } from 'vitest'
import { resolveSources, shortJson } from '@/ai/_shared/tools/rows'
import { ShortIds } from '@/utils/short-ids'

const roomId = 'room:session-one:session-two'
const threadId = `ds-bot:group:${roomId}`
const projectId = 'project-33f8b431-3d89-49c6-800a-09606d0a4185'
const triggerId = `${threadId}:message:inbound-123`

describe('角色工具短引用', () => {
  it('群聊邮件压缩后可直接建票，保留渠道原文和历史来源，内部派工正文复用同一短引用', () => {
    const refs = new ShortIds()
    const original = {
      sessionId: 'orchestrator-session',
      projects: [{ id: projectId, name: 'project' }],
      messages: [{
        id: `${triggerId}:inbox:main`,
        origin: 'channel',
        message: `请核实 ${threadId}`,
        threadId,
        triggerId,
        thread: { id: threadId, refId: `group:${roomId}`, channelId: 'ds-bot', url: `thread/${threadId}`, projectId, project: { id: projectId, name: 'project' } },
      }],
    }
    const raw = JSON.stringify(original)
    const short = shortJson(refs, original)
    expect(short.length).toBeLessThan(raw.length)
    expect(JSON.stringify(original)).toBe(raw)
    const mailbox = JSON.parse(short)
    const mail = mailbox.messages[0]
    expect(mail.message).toBe(original.messages[0].message)
    expect(refs.resolve('i', mail.id)).toBe(original.messages[0].id)
    expect(refs.resolve('s', mailbox.sessionId)).toBe(original.sessionId)
    expect(mail.thread).toEqual({ roomId: refs.short('r', roomId), channelId: 'ds-bot', projectId: mailbox.projects[0].id, project: { name: 'project' } })
    const historical = 'github:owner/repo:187'
    expect(resolveSources(refs, { projectId: mail.thread.projectId, threadIds: [mail.threadId, historical], triggerId: mail.triggerId }))
      .toEqual({ projectId, threadIds: [threadId, historical], triggerId })
    const notice = { id: 'manager-delivery', origin: 'orchestrator', message: `核实 ${threadId} ${triggerId}`, ticketId: 'T-187' }
    expect(JSON.parse(shortJson(refs, notice, 'i'))).toMatchObject({ ticketId: 'T-187', message: `核实 ${mail.threadId} ${mail.triggerId}` })
  })

  it('同批冲突的话题均延长，拒绝旧歧义、类型不符和未知短引用，保留仓库 Issue 编号', () => {
    const refs = new ShortIds()
    const ids = ['ds-bot:group:room:session-one:session-10836', 'ds-bot:group:room:session-one:session-27641']
    const legacy = refs.short('th', ids[0])
    const rows = JSON.parse(shortJson(refs, ids.map(id => ({ id })), 'th'))
    expect(rows.map((row: { id: string }) => refs.resolve('th', row.id))).toEqual(ids)
    for (const id of [legacy, 'tr:4328c033', 'th:1234', 'th:00000000', 'xx:deadbeef'])
      expect(() => resolveSources(refs, { projectId, threadIds: ['github:owner/repo:187', id] })).toThrow()
    const issue = { id: 'github:owner/repo:187', channelId: 'github', refId: 'owner/repo:187', url: 'https://github.com/owner/repo/issues/187' }
    expect(JSON.parse(shortJson(refs, issue, 'th'))).toEqual({ ...issue, id: refs.short('th', issue.id) })
  })

  it('协调者、会话、邮件与工单按对象类别分别投影，输出不扩大隐藏会话可见性', () => {
    const refs = new ShortIds()
    const sessionId = 'hidden-worker-session'
    refs.add('s', sessionId, false)
    const supervisors = [{ id: 'supervisor-a', sessionId: 'supervisor-session', tickets: [{ id: 'T-003', projectId }] }]
    const row = JSON.parse(shortJson(refs, { supervisors })).supervisors[0]
    expect(row.id).toMatch(/^sv:[a-f0-9]{8}$/)
    expect(row.sessionId).toMatch(/^s:[a-f0-9]{8}$/)
    expect(row.tickets).toEqual([{ id: 'T-003', projectId: refs.short('p', projectId) }])
    const ask = JSON.parse(shortJson(refs, { id: 'worker-ask', workerId: sessionId, supervisorId: 'supervisor-a' }, 'i'))
    expect(ask.supervisorId).toBe(row.id)
    expect(ask.id).toMatch(/^i:[a-f0-9]{8}$/)
    expect(ask.workerId).toMatch(/^s:[a-f0-9]{8}$/)
    expect(() => refs.resolve('s', ask.workerId)).toThrow()
  })

  it('群聊旁听的回退显示名、默认项目及消息边界使用对应类型，不改实际群名', () => {
    const refs = new ShortIds()
    const live = { chatId: roomId, chatTitle: roomId, fromMessageId: 'first', toMessageId: 'last' }
    const group = { chatId: roomId, name: '测试群', defaultProjectId: projectId, live }
    const row = JSON.parse(shortJson(refs, group))
    expect(row.name).toBe('测试群')
    expect(row.defaultProjectId).toBe(refs.short('p', projectId))
    expect(row.chatId).toBe(refs.short('r', roomId))
    expect(row.live).toEqual({ chatId: row.chatId, chatTitle: row.chatId, fromMessageId: refs.short('m', 'first'), toMessageId: refs.short('m', 'last') })
  })
})
