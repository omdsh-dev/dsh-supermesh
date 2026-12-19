import type { AnswerPort, ThreadRow } from '@/service/courier.types'
import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { repositoryAnswers, repositoryQuestion, repositoryReplies } from '@/channel/_shared/repository-answers'
import { db } from '@/database'
import { courier } from '@/service/courier'

describe('仓库评论回答', () => {
  const deployment = { id: randomUUID(), message: '部署环境选哪个？' }
  const version = { id: randomUUID(), message: '部署版本选哪个？' }
  function resolve(body: string, asks = [deployment]) {
    return Object.fromEntries(repositoryAnswers(repositoryReplies(body, 'mesh.bot'), asks))
  }

  it('提示只使用真实登录名和问题关键词，不要求复制命令或编号', () => {
    const prompt = repositoryQuestion(deployment.message, 'mesh.bot')
    expect(prompt).toContain('@mesh.bot')
    expect(prompt).toContain('关于“问题关键词”')
    expect(prompt).not.toMatch(/answer|问题编号/i)
  })

  it('只认开头准确点名的回答，不把提及、引用、代码和近似用户名当回答', () => {
    expect(resolve('@Mesh.Bot，测试环境\n保留数据')).toEqual({ [deployment.id]: '测试环境\n保留数据' })
    for (const text of ['测试环境', '评论 @mesh.bot 测试环境', '@mesh.bot', '@mesh.bot-dev 测试环境', '@meshXbot 测试环境', '> @mesh.bot 测试环境', '`@mesh.bot 测试环境`', '```\n@mesh.bot 测试环境\nanswer: 测试环境\n```'])
      expect(resolve(text)).toEqual({})
  })

  it('只接受唯一匹配，关键词不匹配或输入不完整时不能回落到唯一问题', () => {
    const both = [deployment, version]
    expect(resolve('@mesh.bot 关于“部署环境”：测试', both)).toEqual({ [deployment.id]: '测试' })
    expect(resolve('@mesh.bot 关于"版本": v1', both)).toEqual({ [version.id]: 'v1' })
    expect(resolve('@mesh.bot 关于“部署”：测试', both)).toEqual({})
    expect(resolve('@mesh.bot 测试', both)).toEqual({})
    expect(resolve('@mesh.bot 关于“版本”：测试')).toEqual({})
    expect(resolve('@mesh.bot 关于“部署环境”：')).toEqual({})
  })

  it('兼容旧回答，未知编号和有冲突的回答不误投', () => {
    expect(resolve('answer: v1')).toEqual({ [deployment.id]: 'v1' })
    expect(resolve(`answer ${deployment.id}: v1\nanswer [${version.id}]: v2`, [deployment, version])).toEqual({ [deployment.id]: 'v1', [version.id]: 'v2' })
    expect(resolve(`answer ${version.id}: v1`)).toEqual({})
    expect(resolve(`answer ${deployment.id}: v1\nanswer: v2`)).toEqual({})
  })

  it.each(['github', 'gitlab'] as const)('%s 仅限同一话题、已有投递回执和管理员作答', async (channel) => {
    const at = new Date().toISOString()
    const scope = randomUUID()
    const port: AnswerPort = { channel, admin: async row => row.admin === true, scope: async () => scope }
    const environment = { login: 'mesh.bot', providerId: '1', repositoryId: '2' }
    await db.insertInto('channel').values({ id: channel, name: channel, enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
    const thread: ThreadRow = { id: randomUUID(), channelId: channel, mainAgentId: null, projectId: null, refId: scope, kind: 'issue', title: 'Issue', url: null, createdAt: at, updatedAt: at, triage: 'pending', triagedAt: null }
    await db.thread.record(thread)
    const triggerId = randomUUID()
    await db.trigger.ingest({ id: triggerId, channelId: channel, threadId: thread.id, kind: 'open', actorName: 'admin', human: 1, mentioned: 0, text: 'issue', url: 'https://example.org', at, ref: null })
    const ask = await db.inbox.enqueueAsk({ type: 'user', origin: 'orchestrator', triggerId, threadId: thread.id, message: deployment.message })
    const row = { id: 5, admin: true, body: '@mesh.bot 测试', created_at: new Date().toISOString() }
    await courier.answers(port, thread, row, environment, 'comment')
    expect((await db.inbox.findById(ask.id))?.status).toBe('pending')
    await courier.record(channel, scope, `comment:${ask.id}`, { providerId: '1' })
    await courier.answers(port, thread, { ...row, admin: false }, environment, 'comment')
    await courier.answers(port, { ...thread, id: randomUUID() }, { ...row, body: `answer ${ask.id}: v1` }, environment, 'comment')
    await courier.answers(port, thread, { ...row, created_at: '2000-01-01' }, environment, 'comment')
    expect((await db.inbox.findById(ask.id))?.status).toBe('pending')
    await courier.answers(port, thread, row, environment, 'comment')
    expect(await db.inbox.findById(ask.id)).toMatchObject({ status: 'done', answer: '测试', answeredBy: 'user' })
  })
})
