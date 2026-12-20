import { randomUUID } from 'node:crypto'
import { H3 } from 'h3'
import { afterAll, afterEach, beforeEach, expect, it } from 'vitest'
import { db } from '@/database'
import detail from '@/server/routes/ticket.[id].get'
import { ticketIssues } from '@/service/ticket-issues'

const projectId = randomUUID()
const repository = `org/${projectId}`
const remoteUrl = `https://github.com/${repository}`
const chat = `ds-bot:group:${projectId}`
const source = { projectId, title: '修复四项问题', threadIds: [chat] }
const at = '2026-01-01T00:00:00.000Z'
const refs = [1760, 1762, 1764, 1765]
const channels = ['ds-bot', 'github', 'gitlab']
const previous = await db.selectFrom('channel').selectAll().where('id', 'in', channels).execute()
const app = new H3().get('/ticket/:id', detail)

function id(n: number) {
  return `github:${repository}:${n}`
}

beforeEach(async () => {
  for (const channel of channels) {
    const config = { enabled: 1, host: channel === 'gitlab' ? 'https://gitlab.com' : null }
    await db.insertInto('channel').values({ id: channel, name: channel, createdAt: at, ...config }).onConflict(oc => oc.column('id').doUpdateSet(config)).execute()
  }
  const base = { projectId, createdAt: at, updatedAt: at }
  await db.insertInto('project').values({ id: projectId, name: projectId, enabled: 1, createdAt: at, updatedAt: at }).execute()
  await db.insertInto('repository').values({ id: `repo-${projectId}`, projectId, name: projectId, slug: projectId, workspaceId: projectId, directory: `/${projectId}`, remoteUrl, defaultBranch: 'main', sourceKind: 'local', enabled: 1, createdAt: at, updatedAt: at }).execute()
  await db.thread.record({ ...base, id: chat, refId: `group:${projectId}`, channelId: 'ds-bot', kind: 'chat', title: '需求群' })
  for (const n of [...refs, 1767, 8, 9]) {
    const kind = n === 8 ? 'pull' : 'issue'
    const url = `${n === 9 ? 'https://github.com/org/other' : remoteUrl}/${n === 8 ? 'pull' : 'issues'}/${n}`
    await db.thread.record({ ...base, id: id(n), refId: `${repository}:${n}`, channelId: 'github', kind, title: `问题 ${n}`, url })
  }
})

afterEach(async () => {
  const tickets = db.selectFrom('ticket').select('id').where('projectId', '=', projectId)
  await db.deleteFrom('inbox').where('ticketId', 'in', tickets).execute()
  await db.deleteFrom('ticket_thread').where('ticketId', 'in', tickets).execute()
  await db.deleteFrom('ticket').where('projectId', '=', projectId).execute()
  const threadIds = db.selectFrom('thread').select('id').where('projectId', '=', projectId)
  await db.deleteFrom('trigger').where('id', 'in', db.selectFrom('trigger_thread').select('triggerId').where('threadId', 'in', threadIds)).execute()
  await db.deleteFrom('thread').where('projectId', '=', projectId).execute()
  await db.deleteFrom('repository').where('projectId', '=', projectId).execute()
  await db.deleteFrom('project').where('id', '=', projectId).execute()
  for (const channel of channels) {
    const row = previous.find(item => item.id === channel)
    if (row)
      await db.updateTable('channel').set({ enabled: row.enabled, host: row.host }).where('id', '=', channel).execute()
    else
      await db.deleteFrom('channel').where('id', '=', channel).execute()
  }
})

afterAll(async () => db.destroy())

it('群聊建票保留来源与触发，详情读回四个 Issue，重复追加不重复通知，解除只移除关系', async () => {
  const trigger = { id: `tr:${projectId}`, threadId: chat, channelId: 'ds-bot', kind: 'open', human: 1, mentioned: 1, text: '处理四项问题', at } as const
  await db.trigger.ingest(trigger)
  for (const n of refs)
    await db.trigger.ingest({ ...trigger, id: `tr:${id(n)}`, channelId: 'github', threadId: id(n), kind: n === 1760 ? 'close' : 'open' })
  const result = await ticketIssues.create({ ...source, issueRefs: refs })
  expect(result).toMatchObject({ channelId: 'ds-bot', issueRefs: refs, added: refs, removed: [], unchanged: [], errors: [] })
  if (!('ticketId' in result))
    throw new Error(JSON.stringify(result.errors))
  const { ticketId } = result
  const read = async () => {
    const response = await app.fetch(new Request(`http://localhost/ticket/${ticketId}`))
    expect(response.status).toBe(200)
    return response.json()
  }
  const expected = [expect.objectContaining({ id: chat, issueState: null }), ...refs.map(n => expect.objectContaining({ id: id(n), title: `问题 ${n}`, url: `${remoteUrl}/issues/${n}`, issueState: n === 1760 ? 'closed' : 'open' }))]
  expect(await read()).toMatchObject({ topics: expected, triggers: expect.arrayContaining([expect.objectContaining(trigger)]) })
  const issueRefs = [...refs, 1767]
  expect(await ticketIssues.change(ticketId, 'attach', [1765, 1767, 1767])).toMatchObject({ ticketId, issueRefs, added: [1767], removed: [], unchanged: [1765], errors: [] })
  const notices = await db.inbox.listByTicket(ticketId)
  expect(await ticketIssues.change(ticketId, 'attach', [1767])).toMatchObject({ issueRefs, added: [], unchanged: [1767], errors: [] })
  expect(await db.inbox.listByTicket(ticketId)).toEqual(notices)
  expect(await ticketIssues.change(ticketId, 'unlink', [1767])).toMatchObject({ issueRefs: refs, removed: [1767], errors: [] })
  expect(await db.thread.findById(id(1767))).toMatchObject({ title: '问题 1767' })
  expect(await read()).toMatchObject({ topics: expected })
})

it('非法编号、PR、仓库不符与渠道禁用均返回具体原因，不留下工单或订阅', async () => {
  for (const [issueRef, reason] of [[0, 'invalid_issue_ref'], [1.5, 'invalid_issue_ref'], [8, 'not_issue'], [9, 'source_repository_mismatch'], [1767, 'channel_disabled']] as const) {
    if (reason === 'channel_disabled')
      await db.channel.setEnabled('github', false)
    const result = await ticketIssues.create({ ...source, issueRefs: [1760, issueRef] })
    expect(result.errors).toContainEqual({ issueRef, reason })
    expect(result).not.toHaveProperty('ticketId')
    expect(await db.ticket.listByProject(projectId)).toEqual([])
    expect(await db.ticketThread.listByThread(id(1760))).toEqual([])
  }
})

it('旧参数保留来源 Issue，标题不自动关联，同一 Issue 可被同项目多票关联', async () => {
  const result = await ticketIssues.create({ ...source, title: '处理 #1760 #1762', threadIds: [id(1760)] })
  expect(result.issueRefs).toEqual([1760])
  if (!('ticketId' in result))
    throw new Error(JSON.stringify(result.errors))
  const { ticketId } = result
  const parallel = await ticketIssues.create({ ...source, issueRefs: [1762, 1760] })
  expect(parallel.errors).toEqual([])
  if (!('ticketId' in parallel))
    throw new Error(JSON.stringify(parallel.errors))
  expect(parallel.issueRefs).toEqual([1760, 1762])
  expect(parallel.ticketId).not.toBe(ticketId)
  expect((await db.ticketThread.listByThread(id(1762))).map(row => row.ticketId)).toEqual([parallel.ticketId])
  expect((await db.ticketThread.listByThread(id(1760))).map(row => row.ticketId)).toEqual(expect.arrayContaining([ticketId, parallel.ticketId]))
  expect((await db.ticketThread.listByThread(chat)).map(row => row.ticketId)).toEqual([parallel.ticketId])
  expect(await ticketIssues.change(ticketId, 'attach', undefined, id(1762))).toMatchObject({ linked: true, issueRefs: [1760, 1762] })
  expect(await ticketIssues.change(ticketId, 'unlink', undefined, id(1762))).toMatchObject({ unlinked: true, issueRefs: [1760] })
  await expect(ticketIssues.change(ticketId, 'unlink', undefined, id(1760))).rejects.toThrow('来源')
})

it('同号 GitHub Issue 存在时仍按项目仓库关联 GitLab IID', async () => {
  const url = `https://gitlab.com/${repository}`
  await db.updateTable('repository').set({ remoteUrl: url }).where('projectId', '=', projectId).execute()
  const refId = `${url}:issue:1760`
  const threadId = `gitlab:${refId}`
  await db.thread.record({ id: threadId, projectId, refId, channelId: 'gitlab', kind: 'issue', title: 'GitLab 问题', url: `${url}/-/issues/1760`, createdAt: at, updatedAt: at })
  const result = await ticketIssues.create({ ...source, issueRefs: [1760] })
  expect(result).toMatchObject({ issueRefs: [1760], errors: [] })
  expect(await db.ticketThread.listByThread(threadId)).toHaveLength(1)
  expect(await db.ticketThread.listByThread(id(1760))).toEqual([])
})
