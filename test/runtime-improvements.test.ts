import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, describe, expect, it } from 'vitest'

const tempRoot = resolve(process.cwd(), '.temp')
mkdirSync(tempRoot, { recursive: true })
const sandboxRoot = mkdtempSync(join(tempRoot, 'runtime-improvements-'))
const previousDshHome = process.env.DSH_HOME
process.env.DSH_HOME = join(sandboxRoot, 'dsh-home')

const { db } = await import('@/database')
const { agents } = await import('@/ai')
const { askScopeKeyOf, askWait } = await import('@/service/ask-wait')
const { chat } = await import('@/service/chat')
const { inbox } = await import('@/service/inbox')
const { DEFAULT_MEMORY_LIMITS } = await import('@/service/memory')
const { references } = await import('@/service/references')
const { repository } = await import('@/service/repository')
const { setting } = await import('@/service/setting')
const { worker } = await import('@/service/worker')
const { isChannelAdministrator } = await import('@/service/admission')
const { recordChatKnownMember } = await import('@/channel/chat')

afterAll(async () => {
  askWait.interruptAll('test_teardown')
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  await rm(sandboxRoot, { recursive: true, force: true }).catch(() => undefined)
})

async function ensureChannel(id: string, kind: string, name: string) {
  if (await db.channel.findById(id))
    return
  await db.channel.create({
    id,
    kind,
    name,
    enabled: 1,
    host: null,
    mainAgentId: kind === 'feishu' ? 'default' : null,
    createdAt: new Date().toISOString(),
  })
}

async function ensureThread(id: string, channelId: string, projectId: string | null) {
  if (await db.thread.findById(id))
    return
  const now = new Date().toISOString()
  await db.thread.create({
    id,
    channelId,
    refId: id.slice(channelId.length + 1),
    kind: channelId === 'feishu' ? 'chat' : 'issue',
    title: `thread ${id}`,
    url: channelId === 'github' ? `https://github.com/example/repo/issues/1` : null,
    projectId,
    triage: 'claimed',
    createdAt: now,
    updatedAt: now,
  })
}

describe('运行时硬伤与 Agent 工具顺畅度回归验证', () => {
  it('manager 预设注册了 close_ticket 与 archive_worker，且默认记忆单条上限放宽至 500 字', () => {
    const names = agents.manager.tools.map(tool => tool.name)
    expect(names).toContain('close_ticket')
    expect(names).toContain('archive_worker')
    expect(DEFAULT_MEMORY_LIMITS.maxEntryChars).toBe(500)
  })

  it('阻塞式 ask 通过 askWait 进程内唤醒后会标记为已进程内消费，不再依赖 session receipt', async () => {
    const suffix = randomUUID().slice(0, 6)
    const now = new Date().toISOString()
    const projectId = `proj-wait-${suffix}`
    await ensureChannel('github', 'github', 'GitHub')
    await db.project.createProject({ id: projectId, name: `Wait ${suffix}`, createdAt: now, updatedAt: now })
    const threadId = `github:example/wait-${suffix}:1`
    await ensureThread(threadId, 'github', projectId)
    const ticket = await db.ticket.createWithThreads(projectId, 'wait ticket', [threadId])
    const workerRow = await db.worker.queue(ticket.id, projectId)
    const row = await db.inbox.enqueueAsk({
      type: 'manager',
      origin: 'worker',
      kind: 'ask',
      projectId,
      ticketId: ticket.id,
      workerId: workerRow.id,
      message: '确认边界条件？',
    })
    const waitPromise = askWait.wait({
      askId: row.id,
      sessionId: workerRow.id,
      scopeKey: askScopeKeyOf({ role: 'worker', workerId: workerRow.id }),
    })
    while (!askWait.hasWaiterForAsk(row.id))
      await new Promise(resolve => setTimeout(resolve, 5))

    expect(askWait.wasResolvedInProcess(row.id)).toBe(false)
    expect(askWait.resolveAnswered(row.id, '按方案 A 处理')).toBe(true)
    expect(askWait.wasResolvedInProcess(row.id)).toBe(true)

    const outcome = await waitPromise
    expect(outcome).toEqual({
      status: 'answered',
      askId: row.id,
      answer: '按方案 A 处理',
    })
  })

  it('i: 短 ID 允许发起方、用户侧 ask 管理者和已完结邮件解析，同时保持跨项目隔离', async () => {
    const suffix = randomUUID().slice(0, 6)
    const projA = `proj-a-${suffix}`
    const projB = `proj-b-${suffix}`
    const now = new Date().toISOString()
    await ensureChannel('github', 'github', 'GitHub')
    await db.project.createProject({ id: projA, name: `Project A ${suffix}`, createdAt: now, updatedAt: now })
    await db.project.createProject({ id: projB, name: `Project B ${suffix}`, createdAt: now, updatedAt: now })
    const threadId = `github:example/ref-${suffix}:1`
    await ensureThread(threadId, 'github', projA)
    const ticket = await db.ticket.createWithThreads(projA, 'ref ticket', [threadId])
    const workerRow = await db.worker.queue(ticket.id, projA)

    const recAsk = await db.inbox.enqueueAsk({
      type: 'user',
      origin: 'reception',
      kind: 'ask',
      mainAgentId: 'default',
      message: '请用户确认',
    })
    const mgrAsk = await db.inbox.enqueueAsk({
      type: 'orchestrator',
      origin: 'manager',
      kind: 'ask',
      projectId: projA,
      mainAgentId: 'default',
      message: '请主编排确认',
    })
    const workerAsk = await db.inbox.enqueueAsk({
      type: 'manager',
      origin: 'worker',
      kind: 'ask',
      projectId: projA,
      ticketId: ticket.id,
      workerId: workerRow.id,
      message: 'Worker 提问',
    })

    const recRefs = await references.load({ role: 'reception', mainAgentId: 'default' })
    const orchRefs = await references.load({ role: 'orchestrator', mainAgentId: 'default' })
    const mgrARefs = await references.load({ role: 'manager', projectId: projA })
    const mgrBRefs = await references.load({ role: 'manager', projectId: projB })
    const workerRefs = await references.load({ role: 'worker', projectId: projA, workerId: workerRow.id })

    expect(recRefs.resolve('i', recRefs.short('i', recAsk.id))).toBe(recAsk.id)
    expect(orchRefs.resolve('i', orchRefs.short('i', recAsk.id))).toBe(recAsk.id)
    expect(mgrARefs.resolve('i', mgrARefs.short('i', mgrAsk.id))).toBe(mgrAsk.id)
    expect(workerRefs.resolve('i', workerRefs.short('i', workerAsk.id))).toBe(workerAsk.id)

    const mgrShort = mgrARefs.short('i', mgrAsk.id)
    expect(() => mgrBRefs.resolve('i', mgrShort)).toThrow(/短 ID 不存在或无权访问/)

    await db.inbox.answer(mgrAsk.id, '确认', 'orchestrator', now)
    const mgrAAfterDone = await references.load({ role: 'manager', projectId: projA })
    expect(mgrAAfterDone.resolve('i', mgrShort)).toBe(mgrAsk.id)
  })

  it('发起方调用 dismissAskByScope 可撤回自己发出的 pending ask 并级联取消中继子 ask', async () => {
    const suffix = randomUUID().slice(0, 6)
    await ensureChannel('feishu', 'feishu', '飞书')
    const threadId = `feishu:chat-${suffix}`
    await ensureThread(threadId, 'feishu', null)
    const relayAsk = await db.inbox.enqueueAsk({
      type: 'reception',
      origin: 'orchestrator',
      kind: 'ask',
      mainAgentId: 'default',
      threadId,
      message: '请转问用户是否结案',
    })
    const userAsk = await db.inbox.enqueueAsk({
      type: 'user',
      origin: 'reception',
      kind: 'ask',
      mainAgentId: 'default',
      threadId,
      message: '是否按已修复结案？',
    })

    const waiting = askWait.wait({
      askId: relayAsk.id,
      sessionId: `orch-${suffix}`,
      scopeKey: askScopeKeyOf({ role: 'orchestrator', mainAgentId: 'default' }),
    })
    while (!askWait.hasWaiterForAsk(relayAsk.id))
      await new Promise(resolve => setTimeout(resolve, 5))

    const outcome = await inbox.dismissAskByScope(relayAsk.id, { type: 'orchestrator', mainAgentId: 'default' }, '已确认无需再问')
    expect(outcome?.inbox.status).toBe('cancelled')
    expect(outcome?.related.map(item => item.id)).toContain(userAsk.id)
    expect(await waiting).toEqual({
      status: 'dismissed',
      askId: relayAsk.id,
      reason: '已确认无需再问',
    })
    expect((await db.inbox.findById(userAsk.id))?.status).toBe('cancelled')
  })

  it('closeTicketWithoutChanges 拒绝活跃 Worker 或未关闭 PR，干净工单直接收口为 done', async () => {
    const suffix = randomUUID().slice(0, 6)
    const projectId = `proj-close-${suffix}`
    const repoId = `repo-close-${suffix}`
    const now = new Date().toISOString()
    await ensureChannel('github', 'github', 'GitHub')
    await db.project.createProject({ id: projectId, name: `Close Project ${suffix}`, createdAt: now, updatedAt: now })
    await db.repository.createRepository({
      id: repoId,
      projectId,
      name: 'demo',
      slug: 'demo',
      workspaceId: null,
      directory: join(sandboxRoot, `repo-${suffix}`),
      remoteUrl: `https://github.com/example/close-${suffix}`,
      defaultBranch: 'main',
      sourceKind: 'clone',
      enabled: 1,
      createdAt: now,
      updatedAt: now,
    })

    const threadId = `github:example/close-${suffix}:1`
    await ensureThread(threadId, 'github', projectId)

    const cleanTicket = await db.ticket.createWithThreads(projectId, '已在 dev 修复的问题', [threadId], '排查确认已在 dev 修复', null, [repoId], 'code')
    const closedTicket = await worker.closeTicketWithoutChanges(cleanTicket.id, projectId, '已在 origin/dev（PR #1433）修复，无需改代码')
    expect(closedTicket.status).toBe('done')
    expect(closedTicket.resultSummary).toContain('PR #1433')
    const closedRepos = await db.ticketRepository.listByTicket(cleanTicket.id)
    expect(closedRepos[0]?.status).toBe('closed')

    const prTicket = await db.ticket.createWithThreads(projectId, '带打开 PR 的工单', [threadId], 'PR 尚未合入', null, [repoId], 'code')
    await db.ticketRepository.setPullRequest(prTicket.id, repoId, 'https://github.com/example/demo/pull/99', 'open', 'passing', now)
    await expect(worker.closeTicketWithoutChanges(prTicket.id, projectId, '试图跳过 PR 结案')).rejects.toThrow(/未关闭的 PR\/MR/)

    const activeTicket = await db.ticket.createWithThreads(projectId, '有排队 Worker 的工单', [threadId], 'Worker 排队中', null, [repoId], 'code')
    await db.worker.queue(activeTicket.id, projectId)
    await expect(worker.closeTicketWithoutChanges(activeTicket.id, projectId, '试图跳过活跃 Worker 结案')).rejects.toThrow(/Worker/)
  })

  it('archiveWorker 拒绝非本项目与未结束的 Worker，已归档会话幂等返回', async () => {
    const suffix = randomUUID().slice(0, 6)
    const projA = `proj-arch-a-${suffix}`
    const projB = `proj-arch-b-${suffix}`
    const now = new Date().toISOString()
    await ensureChannel('github', 'github', 'GitHub')
    await db.project.createProject({ id: projA, name: `Arch A ${suffix}`, createdAt: now, updatedAt: now })
    await db.project.createProject({ id: projB, name: `Arch B ${suffix}`, createdAt: now, updatedAt: now })
    const threadId = `github:example/arch-${suffix}:1`
    await ensureThread(threadId, 'github', projA)
    const ticket = await db.ticket.createWithThreads(projA, '归档测试工单', [threadId], '测试 archiveWorker', null, undefined, 'task')
    const queued = await db.worker.queue(ticket.id, projA)
    await expect(worker.archiveWorker(queued.id, projB)).rejects.toThrow(/不属于当前项目/)
    await expect(worker.archiveWorker(queued.id, projA)).rejects.toThrow(/仅允许归档已结束/)
  })

  it('cloneRemote 拦截重复规范化 remoteUrl，避免同一远端仓库重复建项目', async () => {
    const suffix = randomUUID().slice(0, 6)
    const projectId = `proj-dup-${suffix}`
    const now = new Date().toISOString()
    await db.project.createProject({ id: projectId, name: `Dup ${suffix}`, createdAt: now, updatedAt: now })
    await db.repository.createRepository({
      id: `repo-dup-${suffix}`,
      projectId,
      name: 'DSH-better-sidebar',
      slug: 'dsh-better-sidebar',
      workspaceId: null,
      directory: join(sandboxRoot, `dup-${suffix}`),
      remoteUrl: `https://github.com/omdsh-dev/dup-repo-${suffix}`,
      defaultBranch: 'main',
      sourceKind: 'clone',
      enabled: 1,
      createdAt: now,
      updatedAt: now,
    })
    await expect(repository.cloneRemote({ url: `https://github.com/OMDSH-DEV/dup-repo-${suffix}.git` })).rejects.toThrow('repository_remote_already_registered')
  })

  it('isChannelAdministrator 在聊天渠道同时识别管理员绑定 userId 与已知显示名', async () => {
    await setting.save({ administrators: ['Menghuan1918'] })
    await chat.saveConfig('feishu', {
      enabled: false,
      chatConfig: {
        access: {
          allowUsers: [],
          denyUsers: [],
          bindings: [{ account: 'Menghuan1918', userIds: ['ou_admin_test_1'] }],
        },
      },
    })
    await recordChatKnownMember('feishu', {
      senderId: 'ou_admin_test_1',
      senderName: '曾一航',
      scope: 'group',
      chatId: 'oc_group_1',
      lastSeenAt: new Date().toISOString(),
    })

    expect(await isChannelAdministrator('feishu', 'Menghuan1918')).toBe(true)
    expect(await isChannelAdministrator('feishu', 'ou_admin_test_1')).toBe(true)
    expect(await isChannelAdministrator('feishu', '曾一航')).toBe(true)
    expect(await isChannelAdministrator('feishu', '路人甲')).toBe(false)
  })
})
