import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { H3 } from 'h3'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { parseAuthorizationScope, summarizeAuthorization } from '@/utils/authorization'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const at = '2026-12-17T00:00:00.000Z'
const channels = ['github', 'gitlab', 'feishu'] as const

let previousDshHome: string | undefined
let isolatedDir = ''
let previousFeishuConfig: unknown
let previousChannels: { id: string, name: string, enabled: number, host: string | null, createdAt: string }[] = []
const projects = new Set<string>()
const metaKeys = new Set<string>()

let db: typeof import('@/database').db
let administrator: typeof import('@/service/administrator').administrator
let authorization: typeof import('@/service/authorization').authorization
let ticketIssues: typeof import('@/service/ticket-issues').ticketIssues
let setting: typeof import('@/service/setting').setting
let storage: typeof import('@/storage').storage
let app: H3

function jsonRequest(path: string, method: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function setupForge(name: string, actorName = 'alice', mentioned = 1) {
  const suffix = `${name}-${randomUUID().slice(0, 8)}`
  const projectId = `p-${suffix}`
  projects.add(projectId)
  await db.insertInto('project').values({
    id: projectId,
    name: projectId,
    enabled: 1,
    orchestratorSessionId: null,
    createdAt: at,
    updatedAt: at,
  }).execute()
  await db.repository.createRepository({
    id: `repo-${suffix}`,
    projectId,
    name: projectId,
    slug: suffix,
    workspaceId: `w-${suffix}`,
    directory: `/${suffix}`,
    remoteUrl: `https://github.com/org/${suffix}`,
    defaultBranch: null,
    sourceKind: 'clone',
    enabled: 1,
    createdAt: at,
    updatedAt: at,
  })
  const threadId = `github:org/${suffix}:1`
  await db.insertInto('thread').values({
    id: threadId,
    channelId: 'github',
    projectId,
    refId: `org/${suffix}:1`,
    kind: 'issue',
    title: `Issue ${suffix}`,
    url: `https://github.com/org/${suffix}/issues/1`,
    createdAt: at,
    updatedAt: at,
    triage: 'claimed',
    triagedAt: at,
  }).execute()
  const triggerId = `tr-${suffix}`
  await db.trigger.ingest({
    id: triggerId,
    channelId: 'github',
    threadId,
    kind: 'comment',
    actorName,
    human: 1,
    mentioned,
    text: 'please handle',
    url: null,
    at,
    ref: null,
  })
  return { projectId, threadId, triggerId }
}

async function createTicket(input: {
  projectId: string
  threadId: string
  channelId: string
  triggerId: string | null
  basis: 'admin_mention' | 'subscribed_follow' | 'inferred' | 'approval' | 'self' | 'manual'
  actorName?: string | null
  actorId?: string | null
}) {
  const prepared = await authorization.prepareGrant({
    channelId: input.channelId,
    basis: input.basis,
    projectId: input.projectId,
    threadIds: [input.threadId],
    triggerId: input.triggerId,
    threadId: input.threadId,
    actorName: input.actorName ?? null,
    ...(input.actorId !== undefined ? { actorId: input.actorId } : {}),
  })
  const result = await ticketIssues.create({ projectId: input.projectId, title: '任务', threadIds: [input.threadId], authorization: prepared })
  if (!('id' in result))
    throw new Error(JSON.stringify(result))
  return result
}

async function setupFeishuChat(input: {
  name: string
  scope: 'direct' | 'group'
  senderId: string
  actorName: string
  mentioned?: number
}) {
  const suffix = `${input.name}-${randomUUID().slice(0, 8)}`
  const projectId = `p-${suffix}`
  projects.add(projectId)
  await db.insertInto('project').values({
    id: projectId,
    name: projectId,
    enabled: 1,
    orchestratorSessionId: null,
    createdAt: at,
    updatedAt: at,
  }).execute()
  await db.repository.createRepository({
    id: `repo-${suffix}`,
    projectId,
    name: projectId,
    slug: suffix,
    workspaceId: `w-${suffix}`,
    directory: `/${suffix}`,
    remoteUrl: null,
    defaultBranch: null,
    sourceKind: 'local',
    enabled: 1,
    createdAt: at,
    updatedAt: at,
  })
  const chatId = input.scope === 'direct' ? `chat-${suffix}` : `group-${suffix}`
  const refId = input.scope === 'direct' ? `dm:${chatId}` : `${chatId}:anchor`
  const threadId = `feishu:${refId}`
  await db.insertInto('thread').values({
    id: threadId,
    channelId: 'feishu',
    projectId,
    refId,
    kind: 'chat',
    title: `Chat ${suffix}`,
    url: null,
    createdAt: at,
    updatedAt: at,
    triage: 'claimed',
    triagedAt: at,
  }).execute()
  const triggerId = `tr-${suffix}`
  await db.trigger.ingest({
    id: triggerId,
    channelId: 'feishu',
    threadId,
    kind: 'comment',
    actorName: input.actorName,
    human: 1,
    mentioned: input.mentioned ?? 1,
    text: 'please handle',
    url: null,
    at,
    ref: null,
  })
  const metaKey = `trigger_meta:${triggerId}`
  metaKeys.add(metaKey)
  await db.sourceState.set('feishu', metaKey, JSON.stringify({ senderId: input.senderId, chatId, scope: input.scope }), at)
  return { projectId, threadId, triggerId, chatId }
}

async function writeFeishuConfig(config: Record<string, unknown>): Promise<void> {
  await storage.setItem('chat-config:feishu.json', config)
}

beforeAll(async () => {
  previousDshHome = process.env.DSH_HOME
  const tempRoot = resolve(repoRoot, '.temp')
  await mkdir(tempRoot, { recursive: true })
  isolatedDir = await mkdtemp(join(tempRoot, 'authorization-test-'))
  if (!resolve(isolatedDir).startsWith(`${tempRoot}\\`) && !resolve(isolatedDir).startsWith(`${tempRoot}/`))
    throw new Error(`Refusing test directory outside owned .temp: ${isolatedDir}`)
  process.env.DSH_HOME = join(isolatedDir, 'home')
  db = (await import('@/database')).db
  administrator = (await import('@/service/administrator')).administrator
  authorization = (await import('@/service/authorization')).authorization
  ticketIssues = (await import('@/service/ticket-issues')).ticketIssues
  setting = (await import('@/service/setting')).setting
  storage = (await import('@/storage')).storage
  previousFeishuConfig = await storage.getItem('chat-config:feishu.json')
  previousChannels = await db.selectFrom('channel').selectAll().where('id', 'in', [...channels]).execute()
  for (const channel of channels) {
    const values = { id: channel, name: channel, enabled: 1, host: null, createdAt: at }
    await db.insertInto('channel').values(values).onConflict(oc => oc.column('id').doUpdateSet({ enabled: 1, host: null })).execute()
  }
  const detail = (await import('@/server/routes/ticket.[id].get')).default
  const confirmAuthorization = (await import('@/server/routes/ticket.[id].authorization.post')).default
  const patchTicket = (await import('@/server/routes/ticket.[id].patch')).default
  const administratorList = (await import('@/server/routes/administrator.get')).default
  const channelAdministrators = (await import('@/server/routes/channel.[id].administrators.put')).default
  app = new H3()
    .get('/ticket/:id', detail)
    .post('/ticket/:id/authorization', confirmAuthorization)
    .patch('/ticket/:id', patchTicket)
    .get('/administrator', administratorList)
    .put('/channel/:id/administrators', channelAdministrators)
})

afterEach(async () => {
  for (const projectId of projects) {
    const ticketIds = (await db.selectFrom('ticket').select('id').where('projectId', '=', projectId).execute()).map(row => row.id)
    if (ticketIds.length)
      await db.deleteFrom('ticket').where('id', 'in', ticketIds).execute()
    await db.deleteFrom('trigger').where('id', 'in', db.selectFrom('trigger_thread').select('triggerId').where('threadId', 'in', db.selectFrom('thread').select('id').where('projectId', '=', projectId))).execute()
    await db.deleteFrom('thread').where('projectId', '=', projectId).execute()
    await db.deleteFrom('project').where('id', '=', projectId).execute()
  }
  projects.clear()
  for (const key of metaKeys)
    await db.sourceState.remove('feishu', key)
  metaKeys.clear()
  for (const channel of channels)
    await administrator.setForChannel(channel, [])
  await setting.save({ administrators: [], inferred: 'observe' })
  if (previousFeishuConfig === null || previousFeishuConfig === undefined)
    await storage.removeItem('chat-config:feishu.json')
  else
    await storage.setItem('chat-config:feishu.json', previousFeishuConfig)
})

afterAll(async () => {
  for (const channel of channels) {
    await db.deleteFrom('source_admin').where('channelId', '=', channel).execute()
    const row = previousChannels.find(item => item.id === channel)
    if (row)
      await db.updateTable('channel').set({ name: row.name, enabled: row.enabled, host: row.host }).where('id', '=', channel).execute()
    else
      await db.deleteFrom('channel').where('id', '=', channel).execute()
  }
  await db.destroy().catch(() => undefined)
  await storage?.dispose()
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  if (isolatedDir)
    await rm(isolatedDir, { recursive: true, force: true })
})

describe('授权快照与复核', () => {
  it('建票记录最小授权快照；管理员移除后复核拒绝且历史不覆盖，重新确认后可恢复', async () => {
    await setting.save({ administrators: ['alice'], inferred: 'observe' })
    const source = await setupForge('admin-removal')
    const ticket = await createTicket({ ...source, channelId: 'github', basis: 'admin_mention', actorName: 'alice' })

    let rows = await authorization.list(ticket.id)
    expect(rows).toHaveLength(1)
    const original = rows[0]!
    expect(original).toMatchObject({
      ticketId: ticket.id,
      channelId: 'github',
      triggerId: source.triggerId,
      threadId: source.threadId,
      actorName: 'alice',
      actorId: 'alice',
      basis: 'admin_mention',
      recheckResult: null,
      recheckedAt: null,
      revokedAt: null,
    })
    expect(original.policyDigest).toMatch(/^[a-f0-9]{64}$/)
    expect(parseAuthorizationScope(original.scope)).toEqual({ projectId: source.projectId, threadIds: [source.threadId] })

    expect(await authorization.recheck(ticket.id)).toMatchObject({ allowed: true, reason: null, recorded: true })
    rows = await authorization.list(ticket.id)
    expect(rows).toHaveLength(2)
    expect(rows[1]).toMatchObject({ recheckResult: 'allowed', recheckReason: null, revokedAt: null })
    expect(rows[1]!.policyDigest).toBe(original.policyDigest)

    const paused = await app.fetch(jsonRequest(`/ticket/${ticket.id}`, 'PATCH', { paused: true }))
    expect(paused.status).toBe(200)
    expect((await db.ticket.findById(ticket.id))?.paused).toBe(1)

    await setting.save({ administrators: [], inferred: 'observe' })
    const denied = await authorization.recheck(ticket.id)
    expect(denied).toMatchObject({ allowed: false, reason: 'administrator_removed' })
    rows = await authorization.list(ticket.id)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toEqual(original)
    expect(rows[2]).toMatchObject({ recheckResult: 'denied', recheckReason: 'administrator_removed' })
    expect(rows[2]!.policyDigest).not.toBe(original.policyDigest)
    expect(rows[2]!.revokedAt).not.toBeNull()
    expect(summarizeAuthorization(rows)).toMatchObject({ state: 'denied', reason: 'administrator_removed' })

    const resumeDenied = await app.fetch(jsonRequest(`/ticket/${ticket.id}`, 'PATCH', { paused: false }))
    expect(resumeDenied.status).toBe(409)
    const resumeError = await resumeDenied.json() as { message?: string }
    expect(resumeError.message).toContain('authorization_denied')
    expect((await db.ticket.findById(ticket.id))?.paused).toBe(1)

    const detail = await app.fetch(new Request(`http://localhost/ticket/${ticket.id}`))
    expect(detail.status).toBe(200)
    const detailBody = await detail.json() as { authorizations: unknown[] }
    expect(detailBody.authorizations).toHaveLength(4)

    const invalidConfirm = await app.fetch(jsonRequest(`/ticket/${ticket.id}/authorization`, 'POST', { confirm: false }))
    expect(invalidConfirm.status).toBe(400)
    const confirmed = await app.fetch(jsonRequest(`/ticket/${ticket.id}/authorization`, 'POST', { confirm: true }))
    expect(confirmed.status).toBe(200)
    const confirmedBody = await confirmed.json() as { authorizations: { basis: string, recheckResult: string | null, actorName: string | null }[] }
    const latest = confirmedBody.authorizations.at(-1)!
    expect(latest).toMatchObject({ recheckResult: 'allowed' })
    expect(confirmedBody.authorizations.some(row => row.basis === 'manual' && row.actorName === 'owner')).toBe(true)
    expect(confirmedBody.authorizations[0]).toMatchObject({ basis: 'admin_mention' })

    expect(await authorization.recheck(ticket.id)).toMatchObject({ allowed: true, reason: null })
    const resumed = await app.fetch(jsonRequest(`/ticket/${ticket.id}`, 'PATCH', { paused: false }))
    expect(resumed.status).toBe(200)
    expect((await db.ticket.findById(ticket.id))?.paused).toBe(0)
  })

  it('自动推断关闭后旧票复核被拦住；重新确认后可继续', async () => {
    await setting.save({ inferred: 'auto' })
    const source = await setupForge('inferred', 'bob', 0)
    const ticket = await createTicket({ ...source, channelId: 'github', basis: 'inferred', actorName: 'bob' })
    expect(await authorization.recheck(ticket.id)).toMatchObject({ allowed: true })

    await setting.save({ inferred: 'observe' })
    expect(await authorization.recheck(ticket.id)).toMatchObject({ allowed: false, reason: 'inference_disabled' })
    await setting.save({ inferred: 'off' })
    expect(await authorization.recheck(ticket.id)).toMatchObject({ allowed: false, reason: 'inference_disabled' })

    await authorization.confirm(ticket.id)
    expect(await authorization.recheck(ticket.id)).toMatchObject({ allowed: true })
    expect(summarizeAuthorization(await authorization.list(ticket.id))).toMatchObject({ state: 'allowed', reason: null })
  })

  it('审批确认校验审批人仍是该渠道管理员，本地 Web 确认持续有效', async () => {
    await administrator.setForChannel('github', ['carol'])
    const source = await setupForge('approval', 'dan')
    const ticket = await createTicket({ ...source, channelId: 'github', basis: 'approval', actorName: 'carol', actorId: 'carol' })
    expect(await authorization.recheck(ticket.id)).toMatchObject({ allowed: true })

    await administrator.setForChannel('github', [])
    expect(await authorization.recheck(ticket.id)).toMatchObject({ allowed: false, reason: 'administrator_removed' })

    const web = await createTicket({ ...source, channelId: 'github', basis: 'approval', actorName: 'web', actorId: 'web' })
    expect(await authorization.recheck(web.id)).toMatchObject({ allowed: true })
  })

  it('全局管理员跨渠道同名生效，渠道专属同名不影响其它渠道；聊天管理员只按该渠道身份生效', async () => {
    await setting.save({ administrators: ['shared-global'] })
    expect(await administrator.isAdministrator('github', 'shared-global')).toBe(true)
    expect(await administrator.isAdministrator('feishu', 'shared-global')).toBe(true)
    expect(await administrator.isAdministrator('qq', 'shared-global')).toBe(true)
    await setting.save({ administrators: [] })
    await administrator.setForChannel('github', ['same-name'])
    expect(await administrator.isAdministrator('github', 'same-name')).toBe(true)
    expect(await administrator.isAdministrator('feishu', 'same-name')).toBe(false)
    expect(await administrator.isAdministrator('qq', 'same-name')).toBe(false)
    await writeFeishuConfig({
      directEnabled: true,
      publicGroupChatEnabled: true,
      passiveGroupEnabled: false,
      passiveTicketPolicy: 'require_approval',
      groupListenMode: 'all',
      groups: [],
      access: { allowUsers: [], denyUsers: [] },
    })
    const chat = await setupFeishuChat({ name: 'cross', scope: 'direct', senderId: 'ou_same', actorName: 'same-name' })
    const prepared = await authorization.prepareGrant({
      channelId: 'feishu',
      basis: 'admin_mention',
      projectId: chat.projectId,
      threadIds: [chat.threadId],
      triggerId: chat.triggerId,
      threadId: chat.threadId,
      actorName: 'same-name',
    })
    expect(prepared.actorId).toBe('ou_same')
    const result = await ticketIssues.create({ projectId: chat.projectId, title: '任务', threadIds: [chat.threadId], authorization: prepared })
    if (!('id' in result))
      throw new Error(JSON.stringify(result))
    expect(await authorization.recheck(result.id)).toMatchObject({ allowed: false, reason: 'administrator_removed' })

    await administrator.setForChannel('feishu', ['ou_same'])
    expect(await administrator.isAdministrator('github', 'ou_same')).toBe(false)
    expect(await authorization.recheck(result.id)).toMatchObject({ allowed: true })
  })

  it('规则摘要反映全局与当前渠道专属合并后的有效管理员名单', async () => {
    await setting.save({ administrators: ['global-admin'], inferred: 'observe' })
    const source = await setupForge('digest', 'global-admin')
    const prepared = await authorization.prepareGrant({
      channelId: 'github',
      basis: 'admin_mention',
      projectId: source.projectId,
      threadIds: [source.threadId],
      triggerId: source.triggerId,
      threadId: source.threadId,
      actorName: 'global-admin',
    })

    await administrator.setForChannel('github', ['github-only'])
    const withChannelAdmin = await authorization.prepareGrant({
      channelId: 'github',
      basis: 'admin_mention',
      projectId: source.projectId,
      threadIds: [source.threadId],
      triggerId: source.triggerId,
      threadId: source.threadId,
      actorName: 'global-admin',
    })
    expect(withChannelAdmin.policyDigest).not.toBe(prepared.policyDigest)

    await administrator.setForChannel('gitlab', ['gitlab-only'])
    const withOtherChannelAdmin = await authorization.prepareGrant({
      channelId: 'github',
      basis: 'admin_mention',
      projectId: source.projectId,
      threadIds: [source.threadId],
      triggerId: source.triggerId,
      threadId: source.threadId,
      actorName: 'global-admin',
    })
    expect(withOtherChannelAdmin.policyDigest).toBe(withChannelAdmin.policyDigest)

    await administrator.setForChannel('github', [])
    const backToGlobal = await authorization.prepareGrant({
      channelId: 'github',
      basis: 'admin_mention',
      projectId: source.projectId,
      threadIds: [source.threadId],
      triggerId: source.triggerId,
      threadId: source.threadId,
      actorName: 'global-admin',
    })
    expect(backToGlobal.policyDigest).toBe(prepared.policyDigest)
  })

  it('渠道专属管理员接口按渠道追加保存，不提供旧名单迁移入口', async () => {
    await setting.save({ administrators: ['global-owner'] })
    const migrate = await app.fetch(jsonRequest('/administrator/migrate', 'POST', { channelId: 'github', confirm: true }))
    expect(migrate.status).toBe(404)
    expect(await administrator.isAdministrator('github', 'global-owner')).toBe(true)
    expect(await administrator.isAdministrator('feishu', 'global-owner')).toBe(true)
    expect(await administrator.list()).toEqual([])

    const saved = await app.fetch(jsonRequest('/channel/feishu/administrators', 'PUT', { administrators: [' ou_user ', 'OU_USER'] }))
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ channelId: 'feishu', administrators: [expect.objectContaining({ channelId: 'feishu', identity: 'ou_user', enabled: true })] })
    expect(await administrator.isAdministrator('github', 'ou_user')).toBe(false)
    expect(await administrator.isAdministrator('feishu', 'ou_user')).toBe(true)
    expect(await administrator.isAdministrator('github', 'global-owner')).toBe(true)

    const listed = await (await app.fetch(new Request('http://localhost/administrator'))).json() as { channelId: string, identity: string }[]
    expect(listed).toEqual([expect.objectContaining({ channelId: 'feishu', identity: 'ou_user' })])

    const invalid = await app.fetch(jsonRequest('/channel/unknown/administrators', 'PUT', { administrators: ['x'] }))
    expect(invalid.status).toBe(400)
  })

  it('群权限降级后旧票复核被拦住并显示原因', async () => {
    const chat = await setupFeishuChat({ name: 'group', scope: 'group', senderId: 'ou_member', actorName: 'member', mentioned: 0 })
    const config = {
      directEnabled: true,
      publicGroupChatEnabled: true,
      passiveGroupEnabled: true,
      passiveTicketPolicy: 'require_approval',
      groupListenMode: 'all',
      groups: [{ chatId: chat.chatId, enabled: true, publicGroupChatEnabled: true, passiveTicketPolicy: 'auto_create' }],
      access: { allowUsers: [], denyUsers: [] },
    }
    await writeFeishuConfig(config)
    const inferred = await createTicket({ ...chat, channelId: 'feishu', basis: 'inferred', actorName: 'member' })
    expect(await authorization.recheck(inferred.id)).toMatchObject({ allowed: true })

    await writeFeishuConfig({ ...config, groups: [{ chatId: chat.chatId, enabled: true, publicGroupChatEnabled: false, passiveTicketPolicy: 'auto_create' }] })
    expect(await authorization.recheck(inferred.id)).toMatchObject({ allowed: false, reason: 'group_disabled' })

    await administrator.setForChannel('feishu', ['ou_member'])
    const explicit = await createTicket({ ...chat, channelId: 'feishu', basis: 'admin_mention', actorName: 'member' })
    expect(await authorization.recheck(explicit.id)).toMatchObject({ allowed: true })
    await writeFeishuConfig({ ...config, groups: [{ chatId: chat.chatId, enabled: false, publicGroupChatEnabled: true, passiveTicketPolicy: 'auto_create' }] })
    expect(await authorization.recheck(explicit.id)).toMatchObject({ allowed: false, reason: 'group_disabled' })
  })
})
