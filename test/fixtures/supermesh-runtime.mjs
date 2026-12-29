import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createRequire, registerHooks } from 'node:module'
import { join } from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const installationManifest = pathToFileURL(join(process.env.DSH_INSTALL_DIR, 'package.json'))
const require = createRequire(installationManifest)
const installationModules = new URL('../../', installationManifest).href
let resolving = false
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@deepseek-ai/') && !context.parentURL?.startsWith(installationModules) && !resolving) {
      resolving = true
      try {
        return nextResolve(pathToFileURL(require.resolve(specifier)).href, context)
      }
      finally {
        resolving = false
      }
    }
    return nextResolve(specifier, context)
  },
})

const { register } = await import('tsx/esm/api')
register()
const { Context } = await import('@deepseek-ai/cordis')
const { Loader } = await import('@deepseek-ai/cordis-plugin-loader')
const { WebServer } = await import('@deepseek-ai/dsh-host-webserver')
const { SessionId, SessionSeq } = await import('@deepseek-ai/dsh-session')
const { LlmError } = await import('@deepseek-ai/dsh-llm')
const { server } = await import('@/server/index.ts')
const { session } = await import('@/service/session.ts')
const { inbox } = await import('@/service/inbox.ts')
const { references } = await import('@/service/references.ts')
const { db } = await import('@/database/index.ts')
const { storage } = await import('@/storage/index.ts')
const { handleAgentCreated } = await import('@/events/agent-created.ts')
const { handleSessionEvent } = await import('@/events/session-event.ts')
const { project: projects, registerMeshWorkspaces } = await import('@/service/project.ts')
const { worker: workers } = await import('@/service/worker.ts')
const { worktree } = await import('@/service/worktree.ts')
const git = promisify(execFile)
const roles = ['orchestrator', 'manager']
const channels = ['github', 'gitlab', 'feishu', 'qq', 'wechat', 'ds-bot'].map(name => `supermesh-channel-${name}`)
const pluginHome = join(process.env.DSH_HOME, '.supermesh')
const agentDirectory = join(pluginHome, 'workspace')
const now = new Date().toISOString()
const caseName = process.argv[2]
const dialect = process.platform === 'win32' ? 'pwsh' : 'bash'
const titleCases = new Set(['workerSessionTitle', 'workerTitleWorktree'])
// 只有需要真实工作树的用例才挂官方 worktree 服务：其余用例保持最小装配，
// 免得沙箱策略等新服务改变它们正在验证的行为。
const worktreeCases = new Set([
  'pluginStartup',
  'workerSkillAccess',
  'workerRoleReload',
  'mainReadOnlyTools',
  'workerDispatchWorktree',
  'workerCheckoutMode',
  'plainDirectoryProject',
  'plainDirectoryPromotion',
  'workerDispatchFailure',
  'workerRedispatch',
  'workerTransientRetry',
  'workerTransientFailureRetry',
  'workerNonRetryableFailure',
  'workerRestart',
  'workerCrashAfterSend',
  'workerCrashOnRecovery',
  'workerRepeatedCrash',
  'workerLegacyRecovery',
  'workerLegacyGuards',
  'workerRestartBeforeDispatch',
  'worktreeTransientLockRetry',
  'worktreeSerializeAndFailureDetails',
  'workerHumanContaminatedSession',
  'workerDirectInput',
  'workerDirectGuards',
  'workerReviewInput',
  'workerRotationReusesWorktree',
  'workerRotationRestoresWorktree',
  'workerWorkspaceMissing',
  'workerWorkspaceGrouping',
  'workerCompletionReclaims',
  'workerOfficialWorktreeLifecycle',
  'workerTitleWorktree',
  'workerHumanPrioritySlots',
  'workerHumanPriorityLiveYield',
  'ticketStop',
])
const skillCases = new Set(['roleSkills', 'pluginStartup'])
let runtime

async function start({ pluginStartup = ['pluginStartup', 'workerSkillAccess', 'workerRoleReload'].includes(caseName), hold = false, legacyInjection = false, resumeBeforePlugin } = {}) {
  const ctx = new Context()
  const loader = new Loader(ctx, { baseUrl: pathToFileURL(`${process.env.DSH_INSTALL_DIR}/`).href })
  const webServer = new WebServer(ctx, { host: '127.0.0.1', port: 0 })
  const proposals = []
  let preStepGate = null
  const injectedFailures = new Map()
  function failModelRequests(id, count, error) {
    injectedFailures.set(id, { count, error })
  }
  function holdPreStep() {
    const entered = Promise.withResolvers()
    const released = Promise.withResolvers()
    preStepGate = { entered, released }
    return {
      entered: entered.promise,
      release() {
        preStepGate = null
        released.resolve()
      },
    }
  }
  ctx.on('agent/pre-step', async ({ agent, messages, signal }, next) => {
    if (caseName === 'workerTransientFailureRetry') {
      const injected = injectedFailures.get(agent.id)
      if (injected && injected.count > 0)
        return next()
      return { kind: 'reject' }
    }
    if (caseName === 'workerNonRetryableFailure')
      return next()
    if (titleCases.has(caseName))
      return next()
    if (['pluginStartup', 'workerSkillAccess', 'workerRoleReload', 'workerCrashOnRecovery', 'workerRepeatedCrash', 'workerDirectInput', 'workerDirectGuards', 'workerReviewInput', 'plainDirectoryProject', 'plainDirectoryPromotion'].includes(caseName)) {
      const step = await next()
      if (step.kind === 'reject')
        return step
      assert.equal(step.kind, 'enter')
      messages = step.messages
    }
    proposals.push({ id: agent.id, messages: structuredClone(messages) })
    const gate = preStepGate
    if (gate) {
      gate.entered.resolve()
      signal.addEventListener('abort', gate.released.resolve, { once: true })
      try {
        await gate.released.promise
      }
      finally {
        signal.removeEventListener('abort', gate.released.resolve)
      }
    }
    return { kind: 'reject' }
  })
  ctx.on('llm/stream', (options, next) => {
    const injected = options.sessionId ? injectedFailures.get(String(options.sessionId)) : undefined
    if (injected && injected.count > 0) {
      injected.count--
      throw injected.error
    }
    return next()
  })
  const rows = [
    ['dsh-llm', {}],
    ['dsh-subprocess-local', {}],
    ['dsh-session-store', {}],
    ['dsh-session-data-persisted', {}],
    ['dsh-session-projection', {}],
    ['dsh-agent', {}],
    ...caseName === 'roleImageOffload' ? [['dsh-compaction-image-offload', {}]] : [],
    ['dsh-tools', {}],
    ...caseName === 'runCodeWorkerShell' ? [['dsh-tool-registry-ptc', {}]] : [['dsh-tool-registry-native', {}]],
    ['dsh-system-prompt', {}],
    ['dsh-agent-loop', {}],
    ['dsh-typert-registry', {}],
    ['dsh-api-remote-access', {}],
    ['dsh-api-gateway', {}],
    ['dsh-session-persistence-jsonl', { root: join(process.env.DSH_HOME, 'sessions') }],
    ['dsh-session-query-sqlite', { path: ':memory:', openAt: 'never' }],
    ['dsh-shell-env', {}],
    ['dsh-storage', {}],
    ['dsh-storage-json', { root: join(process.env.DSH_HOME, 'storages') }],
    ['dsh-storage-domain', { backend: 'json' }],
    ['dsh-workspace', {}],
    ['dsh-session-title', { fallbackMaxWords: 5, fallbackMaxBytes: 40, maxTitleBytes: 80 }],
    ['dsh-auxiliary-model', {}],
    ...titleCases.has(caseName)
      ? [['dsh-session-title-all-prompts-llm', { targetWords: 5, targetCjkCharacters: 10, maxInputBytes: 4096, maxOutputTokens: 64, timeoutMs: 60000 }]]
      : [],
    ['dsh-agent-default-model', titleCases.has(caseName) ? { provider: 'offline', model: 'title' } : { provider: 'deepseek-official', model: 'deepseek-chat' }],
    ['dsh-fs-local', {}],
    ['dsh-attachment-local', { dshHome: process.env.DSH_HOME }],
    ['dsh-credentials-local', { dshHome: process.env.DSH_HOME, watch: false }],
    ['dsh-client-connection', caseName === 'trustedHostOrigin' ? { trustedHosts: ['assistant.example.com'] } : {}],
    ['dsh-commands', {}],
    ['dsh-client-file-upload', {}],
    ['dsh-agent-preset-registry', { default: 'standard' }],
    ['dsh-api-session-controller', {}],
    ...['shell', 'resultHumanMerge'].includes(caseName) ? [['dsh-working-directory', {}], [`dsh-${dialect}-local`, {}], [`dsh-tool-${dialect}`, {}]] : [],
    ...caseName === 'workerRoleReload' ? [[`dsh-${dialect}-local`, {}], [`dsh-tool-${dialect}`, {}]] : [],
    ...caseName === 'niubWorkerShell' || caseName === 'runCodeWorkerShell'
      ? [
          ['dsh-working-directory', {}],
          ['dsh-sandbox-local', {}],
          ['dsh-sandbox-policy', { mode: 'danger-full-access', workspaceRoot: process.cwd() }],
        ]
      : [],
    ...caseName === 'runCodeWorkerShell' ? [['dsh-ptc-runtime-node', {}], [`dsh-${dialect}-local`, {}], [`dsh-tool-${dialect}`, {}]] : [],
    ...worktreeCases.has(caseName)
      ? [
          ['dsh-working-directory', {}],
          ['dsh-sandbox-local', {}],
          ['dsh-sandbox-policy', { mode: 'danger-full-access', workspaceRoot: process.cwd() }],
          ['dsh-experimental-worktree', { nodeCommand: process.env.SUPERMESH_TEST_NODE }],
        ]
      : [],
    ['dsh-skill', {}],
    ...['workerCrashAfterSend', 'workerCrashOnRecovery', 'workerRepeatedCrash'].includes(caseName) ? [['dsh-goal', {}], ['dsh-goal-round-driver', {}]] : [],
    ...pluginStartup
      ? [
          ['dsh-skill-filesystem', { includeDefaultRoots: false }],
          ['dsh-experimental-forge', {}],
          ['dsh-experimental-forge-session', {}],
          ['dsh-timeline', {}],
        ]
      : [],
  ]
  try {
    const fibers = []
    for (const [name, config] of rows) {
      const module = await import(`@deepseek-ai/${name}`)
      fibers.push([name, ctx.plugin(module.default ?? module, config)])
    }
    for (const [name, fiber] of fibers) {
      await fiber.await()
      assert.equal(fiber.state, 2, `${name} must activate using real official services`)
    }
    if (titleCases.has(caseName)) {
      const { ChiefModel } = await import('./mesh-chief.mjs')
      ctx.llm.registerAdapter(['offline'], new ChiefModel())
    }
    if (caseName === 'niubWorkerShell') {
      const niub = await import(new URL('../../node_modules/dsh-niub/dist/index.js', import.meta.url).href)
      const fiber = ctx.plugin(niub.default ?? niub, {})
      fibers.push(['dsh-niub', fiber])
      await fiber.await()
      assert.equal(fiber.state, 2, 'dsh-niub must activate using real official services')
    }
    const { default: AgentPreset } = await import('@deepseek-ai/dsh-agent-preset')
    if (pluginStartup) {
      const plugins = ['pluginStartup', 'workerSkillAccess'].includes(caseName) ? [{ id: 'tool-skill', name: '@deepseek-ai/dsh-tool-skill' }] : []
      await ctx.plugin(AgentPreset, { id: 'standard', plugins }).await()
      await loader.await()
      if (resumeBeforePlugin) {
        const resumed = await ctx.sessionController.resolveAgent(SessionId(resumeBeforePlugin))
        assert.ok('agent' in resumed)
      }
      const wake = hold ? holdPreStep() : null
      const entry = await import('@/index.ts')
      let plugin = ctx.plugin(legacyInjection ? { apply: entry.apply, inject: entry.inject.filter(name => name !== 'workingDirectory') } : entry)
      await plugin.await()
      assert.equal(plugin.state, 2, 'Supermesh must activate alongside the host filesystem provider')
      return {
        ctx,
        proposals,
        wake,
        async reload() {
          await plugin.dispose()
          plugin = ctx.plugin(entry)
          await plugin.await()
          assert.equal(plugin.state, 2, 'Supermesh must reactivate in the same Host process')
        },
        async close() {
          wake?.release()
          await plugin.dispose()
          await ctx.sessionPersistence.flush()
          assert.equal(webServer.port, undefined)
          await ctx.fiber.dispose()
        },
      }
    }
    const { skill } = await import('@/service/skill.ts')
    const activeRoles = caseName === 'chiefOrchestratorRouting' || caseName === 'multiMainAgentSessions' ? [...roles, 'reception'] : roles
    for (const id of ['standard', 'ptc', ...activeRoles]) {
      const plugins = skillCases.has(caseName) && id === 'manager'
        ? [{ id: 'skill-filesystem', name: '@deepseek-ai/dsh-skill-filesystem', config: { customSkillDirs: skill.roots('manager') } }]
        : []
      await ctx.plugin(AgentPreset, { id, plugins })
    }
    const disposeSkills = skillCases.has(caseName) ? await skill.install(ctx) : () => undefined
    await loader.await()
    const unregister = activeRoles.map(id => session.register(id))
    const release = server(ctx, { admit: event => ctx.connection.admit({ headers: event.req.headers }) })
    const stopSession = session.start()
    const stopInbox = inbox.start()
    const stopWorktree = worktree.start()
    const stopProjects = projects.start()
    const stopWorker = workers.start()
    ctx.on('agent/created', ({ agent }) => handleAgentCreated(ctx, agent))
    const pendingEvents = new Set()
    ctx.on('session/event', (source, event) => {
      const pending = handleSessionEvent(source, event).finally(() => pendingEvents.delete(pending))
      pendingEvents.add(pending)
      return pending
    })
    return {
      ctx,
      proposals,
      async disposeLoop() {
        await fibers.find(([name]) => name === 'dsh-agent-loop')[1].dispose()
        await Promise.all(pendingEvents)
        await ctx.sessionPersistence.flush()
      },
      holdPreStep,
      failModelRequests,
      async close() {
        await stopInbox()
        await stopSession()
        await stopProjects()
        await stopWorktree()
        await stopWorker()
        await ctx.sessionPersistence.flush()
        await release()
        disposeSkills()
        for (const dispose of unregister) dispose()
        assert.equal(webServer.port, undefined, 'the real WebServer must never listen')
        await ctx.fiber.dispose()
      },
    }
  }
  catch (error) {
    await ctx.fiber.dispose()
    throw error
  }
}

async function project(id, enabled = true, remoteUrl = `https://example.invalid/${id}.git`) {
  const directory = join(process.cwd(), id)
  await mkdir(directory, { recursive: true })
  const workspace = await runtime.ctx.workspaceRegistry.create(directory, `Repository ${id}`)
  const proj = await db.project.findById(id) ?? await db.project.createProject({ id, name: `Project ${id}`, enabled: enabled ? 1 : 0, createdAt: now, updatedAt: now })
  const defaultMain = await db.mainAgent.ensureDefault()
  await db.mainAgent.grantProject(defaultMain.id, proj.id, now)
  const repo = await db.repository.upsertWorkspace({ id: `repo-${id}`, projectId: proj.id, workspaceId: workspace.id, name: `Project ${id}`, slug: id, directory, remoteUrl }, now)
  if (!enabled) {
    await db.project.setEnabled(id, false, now)
    await db.repository.setEnabled(repo.id, false, now)
  }
  return { ...proj, enabled: enabled ? 1 : 0, repositoryId: repo.id, workspaceId: repo.workspaceId, directory: repo.directory, remoteUrl: repo.remoteUrl }
}

async function initRepository(directory) {
  await git('git', ['init'], { cwd: directory })
  await git('git', ['-c', 'user.name=Initial author', '-c', 'user.email=initial@example.invalid', '-c', 'core.hooksPath=', '-c', 'commit.gpgSign=false', 'commit', '--allow-empty', '-m', 'Initialize isolated test repository'], { cwd: directory })
}

async function prepareWorkerRoleShell(label) {
  const { credentialRef } = await import('@deepseek-ai/dsh-credentials')
  const botToken = `supermesh-synthetic-${label}-bot-token`
  const personalToken = `supermesh-synthetic-${label}-personal-token`
  const metadata = { commitName: `Supermesh ${label} bot`, commitEmail: `supermesh-${label}-bot@example.invalid` }
  await runtime.ctx.credentials.set(credentialRef('SUPERMESH_GITHUB_TOKEN'), botToken)
  await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', true, metadata, { name: 'supermesh-isolated-bot', avatar: null })
  await mkdir(process.env.GH_CONFIG_DIR, { recursive: true })
  await writeFile(join(process.env.GH_CONFIG_DIR, 'hosts.yml'), JSON.stringify({ 'github.com': { oauth_token: personalToken, user: 'ambient-account', git_protocol: 'https' } }), { mode: 0o600 })
  const directory = join(process.cwd(), `${label}-repository`)
  const linked = join(process.cwd(), `${label}-linked-worktree`)
  await mkdir(directory)
  await git('git', ['init'], { cwd: directory })
  await git('git', ['remote', 'add', 'origin', 'https://github.com/example/supermesh-shell.git'], { cwd: directory })
  await git('git', ['-c', 'user.name=Initial author', '-c', 'user.email=initial@example.invalid', '-c', 'core.hooksPath=', '-c', 'commit.gpgSign=false', 'commit', '--allow-empty', '-m', 'Initialize isolated test repository'], { cwd: directory })
  await git('git', ['worktree', 'add', '-b', 'dsh/shell-test', linked], { cwd: directory })
  await writeFile(process.env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ambient User\n\temail = human@example.invalid\n')
  const workspace = await runtime.ctx.workspaceRegistry.create(directory, 'Shell repository')
  await projects.sync()
  assert.equal((await db.repository.findByWorkspace(workspace.id)).enabled, 1)
  const projectRow = await db.project.findByRepositoryWorkspace(workspace.id)
  assert.ok(projectRow)
  return { botToken, personalToken, metadata, directory, linked, workspace, projectId: projectRow.id }
}

async function createRoleWorkerSession(projectId, ticketId, directory) {
  await db.ticket.create({ id: ticketId, projectId, channelId: 'github', title: ticketId, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
  const worker = await db.worker.queue(ticketId, projectId)
  await session.create('worker', { sessionId: worker.id, ticketId, projectId, directory })
  const agent = await session.activate(worker.id)
  assert.equal(session.roleOf(agent), 'worker')
  return { worker, agent }
}

function workspacePath(workspace) {
  return runtime.ctx.workspaceRegistry.environments.mainDirectory(workspace.defaultEnvironmentId)
}

function workspaceIds() {
  return new Set(runtime.ctx.workspaceRegistry.list().map(workspace => workspace.id))
}

function watchWorkspaceIds(expected = workspaceIds()) {
  const unexpected = new Set()
  runtime.ctx.on('domain/changed', (change) => {
    if (change.domain === 'workspace' && change.table === 'workspaces' && !expected.has(change.key))
      unexpected.add(change.key)
  })
  return () => {
    assert.deepEqual(unexpected, new Set())
    assert.deepEqual(workspaceIds(), expected)
  }
}

async function primaryRepoOf(ticketId) {
  return (await db.ticketRepository.listByTicket(ticketId))[0] ?? null
}

async function checkWorkerLocation(p, worker, expectedIds) {
  const agent = await session.activate(worker.id)
  const repoRow = await primaryRepoOf(worker.ticketId)
  const expectedWorkspaceDir = worker.workspaceDir ?? repoRow?.worktreePath
  assert.ok(expectedWorkspaceDir, 'the worker must have a recorded workspace directory')
  const workspace = runtime.ctx.workspaceRegistry.get(p.workspaceId)
  assert.ok(workspace, 'the worker repository workspace must remain registered')
  assert.equal(agent.session.id, worker.id)
  assert.equal(agent.session.header.cwd, workspacePath(workspace), 'the worker session header cwd must match its repository workspace')
  assert.equal(workspace.sessionIds.includes(worker.id), true, 'the worker session must be grouped under its repository workspace')
  assert.deepEqual(workspaceIds(), expectedIds)
  assert.deepEqual(runtime.ctx.workspaceRegistry.list().filter(item => item.sessionIds.includes(worker.id)).map(item => item.id), [p.workspaceId])
  assert.equal(session.isArchived(worker.id), false)
  assert.ok(repoRow?.worktreePath)
  assert.notEqual(repoRow.worktreePath, p.directory)
  assert.equal(runtime.ctx.workingDirectory.get(agent.session), expectedWorkspaceDir)
  const current = await git('git', ['branch', '--show-current'], { cwd: repoRow.worktreePath })
  assert.equal(current.stdout.trim(), repoRow.branch)
  return agent
}

/** 会话里所有以「票号:」开头的派工正文，用来判断这一轮到底有没有把 prompt 投出去。 */
async function dispatchPrompts(id, ticketId) {
  const { events } = await session.history(id)
  return events.flatMap(event => event.type === 'user/message'
    ? [event.data]
    : event.type === 'agent/inbox/spliced' ? event.data.inserted : [])
    .flatMap(message => message.content.flatMap(part => part.type === 'text' ? [part.text] : []))
    .filter(text => text.startsWith(`${ticketId}:`))
}

async function enqueue(id, type, refs = {}, extra = {}) {
  return db.inbox.enqueue({ id, type, origin: 'system', kind: 'notice', message: `Private payload ${id}`, ...refs, ...extra })
}

async function settle() {
  await Promise.all(runtime.ctx.agents.list().map(agent => agent.whenIdle()))
  await runtime.ctx.sessionPersistence.flush()
}

async function waitFor(check, timeout = 15000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = await check()
    if (value)
      return value
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  throw new Error('timed out waiting for the expected runtime state')
}

async function seedSourceAdmins(channelId, names) {
  const { administrator } = await import('@/service/administrator.ts')
  await administrator.setForChannel(channelId, names)
}

async function expectWake(id, count) {
  await settle()
  const notices = runtime.proposals.filter(item => item.id === id).flatMap(item => item.messages).filter(message => message.source.kind === 'supermesh-mailbox')
  assert.equal(notices.length, 1, `${id} must receive exactly one waking internal-mail notice`)
  assert.equal(notices[0].content[0].text, `你有${count}个未处理邮件。用 inbox_read 读取邮件和项目上下文，处理完成后显式完成邮件。`)
  assert.equal(notices[0].content.some(part => part.type === 'text' && part.text.includes('Private payload')), false)
  const history = await session.history(id)
  assert.equal(history.events.some(event => event.type === 'turn/end' && event.data.reason.kind === 'blocked'), true, 'the real loop must enter and close a rejected turn')
  assert.equal(history.events.some(event => event.type === 'assistant/message' || event.type === 'assistant/attempt'), false, 'pre-step rejection must prevent every model request')
}

const cases = {
  async shortReferences() {
    const { setting } = await import('@/service/setting.ts')
    await setting.save({ inferred: 'observe', inboxPush: false })
    await seedSourceAdmins('qq', ['alice'])
    const p = await project('group-project-3c0c72c9')
    const other = await project('different-project')
    const orchestrator = await session.activate(await session.create('orchestrator', {}))
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    const outsider = await session.activate(await session.create('manager', { projectId: other.id }))
    let sequence = 0
    async function call(agent, name, args, denied) {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `ref-${++sequence}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(15000),
        agent,
      })
      const result = outcome.results[0].result
      if (denied) {
        assert.equal(result.isError, true, name)
        assert.match(result.error.message, denied)
        return
      }
      assert.equal(result.isError, false, JSON.stringify(result.error))
      const text = result.content ? result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n') : result.value
      try {
        return JSON.parse(text)
      }
      catch {
        return text
      }
    }
    await db.channel.create({ id: 'qq', name: 'QQ', enabled: 0, host: null, createdAt: now })
    async function source(refId, mentioned = 1) {
      const threadId = `qq:${refId}`
      const triggerId = `${threadId}:message:100001`
      await db.thread.record({ id: threadId, channelId: 'qq', refId, kind: 'chat', title: '群', url: `thread/${threadId}`, createdAt: now, updatedAt: now })
      await db.trigger.ingest({ id: triggerId, threadId, channelId: 'qq', kind: 'comment', actorName: 'alice', human: 1, mentioned, text: '处理这个问题', at: now })
      return db.inbox.enqueue({ type: 'orchestrator', origin: 'channel', kind: 'trigger', message: '处理这个问题', threadId, triggerId })
    }
    const row = await source('group:short-test-46165')
    const first = await call(orchestrator, 'inbox_read', { response_format: 'detailed' })
    const [old] = first.messages
    assert.equal(old.threadId, 'th:f8e4cb49')
    assert.equal(JSON.stringify(first).includes(row.threadId), false)
    assert.ok(JSON.stringify(first).length < JSON.stringify(await inbox.peek(orchestrator.id)).length)
    const second = await source('group:short-test-125538', 0)
    const projectId = first.projects.find(project => project.name === p.name).id
    for (const threadId of [old.threadId, old.triggerId, 'th:f8e4', 'th:00000000'])
      await call(orchestrator, 'triage_thread', { threadId, action: 'claim', projectId }, /短 ID/)
    assert.equal((await db.thread.findById(row.threadId)).triage, 'pending')
    const [mail] = (await call(orchestrator, 'inbox_read', { ids: [old.id], response_format: 'detailed' })).messages
    assert.equal(mail.threadId, 'th:f8e4cb49b')
    const otherMail = (await call(orchestrator, 'inbox_read', { ids: [second.id], response_format: 'detailed' })).messages[0]
    const issue = { title: '修复问题', projectId, threadIds: [otherMail.threadId], triggerId: mail.triggerId }
    await call(orchestrator, 'dispatch_ticket', issue, /来源话题/)
    await call(orchestrator, 'dispatch_ticket', { ...issue, triggerId: otherMail.triggerId }, /require_approval/)
    assert.equal((await db.ticket.listRecent()).length, 0)
    const claimedText = await call(orchestrator, 'triage_thread', { threadId: mail.threadId, action: 'claim', projectId })
    const claimedId = /^claimed (\S+)/.exec(claimedText)?.[1]
    assert.ok(claimedId, claimedText)
    const ticketText = await call(orchestrator, 'dispatch_ticket', { ...issue, threadIds: [claimedId] })
    const ticket = { id: /^dispatched (\S+)/.exec(ticketText)?.[1] }
    assert.ok(ticket.id, ticketText)
    assert.equal((await db.ticketThread.listByTicket(ticket.id))[0].threadId, row.threadId)
    const dispatchText = await call(orchestrator, 'dispatch_ticket', { ticketId: ticket.id })
    const dispatchId = /· (i:[a-f0-9]+)$/.exec(dispatchText)?.[1]
    assert.ok(dispatchId, dispatchText)
    await call(outsider, 'inbox_kill', { ids: [dispatchId] }, /无权/)
    const assigned = await call(manager, 'inbox_read', { ids: [dispatchId], response_format: 'detailed' })
    assert.equal(assigned.messages[0].projectId, projectId)
    const sourceLink = (await call(manager, 'read_channel', { resource: `ticket/${ticket.id}`, response_format: 'detailed' })).items[1]
    assert.equal(sourceLink.resource, `thread/${claimedId}`)
    const ticketsBeforeNotice = (await db.ticket.listRecent()).length
    const authBeforeNotice = (await db.ticketAuthorization.listByTicket(ticket.id)).length
    const followupText = await call(orchestrator, 'note_ticket', { ticketId: ticket.id, text: '补充：覆盖跨群校验' })
    const followupId = /· (i:[a-f0-9]+)$/.exec(followupText)?.[1]
    assert.ok(followupId, followupText)
    const followup = (await call(manager, 'inbox_read', { ids: [followupId], response_format: 'detailed' })).messages[0]
    assert.equal(followup.message, '补充：覆盖跨群校验')
    assert.equal(followup.kind, 'notice')
    assert.equal(followup.ticketId, ticket.id)
    assert.equal(followup.projectId, projectId)
    assert.equal((await db.ticket.listRecent()).length, ticketsBeforeNotice, '事实通知不得建票或派工')
    assert.equal((await db.ticketAuthorization.listByTicket(ticket.id)).length, authBeforeNotice, '事实通知不得产生授权记录')
    assert.equal((await db.worker.listByTicket(ticket.id)).length, 0, '事实通知不得派 Worker')
    const meta = await call(manager, 'read_channel', { resource: mail.triggerId, response_format: 'detailed' })
    assert.equal(meta.items[0].threadId, claimedId)
    const reply = await call(manager, 'send_channel', { purpose: 'ack', triggerId: meta.items[0].id, text: '已追加' })
    const replyId = /^queued (i:[a-f0-9]+)/.exec(reply)?.[1]
    assert.ok(replyId, reply)
    const sent = await db.inbox.findById((await references.load()).resolve('i', replyId))
    assert.equal(sent.triggerId, row.triggerId)
    assert.equal(sent.threadId, row.threadId)
    assert.equal(sent.projectId, p.id)
    assert.equal(await call(manager, 'inbox_kill', { ids: [dispatchId, followupId] }), 'done=2')
    const privateRow = await source('dm:unrelated-private')
    const privateMail = (await call(orchestrator, 'inbox_read', { ids: [privateRow.id], response_format: 'detailed' })).messages[0]
    const worker = await db.worker.queue(ticket.id, p.id)
    const agent = await session.activate(await session.create('worker', { sessionId: worker.id, ticketId: ticket.id, projectId: p.id, directory: p.directory }))
    await call(agent, 'read_channel', { resource: privateMail.triggerId }, /无权/)
    await call(agent, 'read_channel', { resource: `thread/${privateRow.threadId}`, view: 'meta' }, /私聊/)
    assert.equal((await call(agent, 'read_channel', { resource: sourceLink.resource, view: 'meta', response_format: 'detailed' })).items[0].id, claimedId)
    const workerId = (await references.load()).short('s', worker.id)
    await call(outsider, 'view', { workerId }, /无权/)
    await call(outsider, 'view', { workerId: worker.id }, /不属于/)
    await writeFile('refs.json', JSON.stringify({ mail, row, reply: { id: replyId }, sent }))
  },
  async restoredReferences() {
    const { mail, row, reply, sent } = JSON.parse(await readFile('refs.json', 'utf8'))
    const refs = await references.load()
    assert.equal(refs.resolve('th', mail.threadId), row.threadId)
    assert.equal(refs.resolve('tr', mail.triggerId), row.triggerId)
    assert.equal(refs.resolve('i', reply.id), sent.id)
    assert.throws(() => refs.resolve('th', 'th:f8e4cb49'), /歧义/)
  },
  async threadContext() {
    const { setting } = await import('@/service/setting.ts')
    await setting.save({ administrators: ['alice'], inferred: 'observe', inboxPush: false })
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.insertInto('channel').values({ id: 'ds-bot', name: 'DS Bot', enabled: 1, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const p = await project('context-project')
    const orchestrator = await session.activate(await session.create('orchestrator', {}))
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    let sequence = 0
    async function call(agent, name, args, denied) {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `context-${++sequence}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(15000),
        agent,
      })
      const result = outcome.results[0].result
      if (denied) {
        assert.equal(result.isError, true, name)
        assert.match(result.error.message, denied)
        return
      }
      const text = result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
      assert.equal(result.isError, false, text)
      const raw = result.value ?? text
      try {
        return JSON.parse(raw)
      }
      catch {
        return raw
      }
    }
    const repo = 'org/context'
    const threadIds = {
      source: `github:${repo}:1`,
      pr: `github:${repo}:2`,
      issue: `github:${repo}:3`,
      chat: 'ds-bot:group:ctx-runtime',
      private: 'ds-bot:dm:ctx-runtime',
    }
    const threads = [
      { id: threadIds.source, channelId: 'github', projectId: p.id, refId: `${repo}:1`, kind: 'issue', title: '来源 Issue', url: `https://github.com/${repo}/issues/1` },
      { id: threadIds.pr, channelId: 'github', projectId: p.id, refId: `${repo}:2`, kind: 'pull', title: '关联 PR', url: `https://github.com/${repo}/pull/2` },
      { id: threadIds.issue, channelId: 'github', projectId: p.id, refId: `${repo}:3`, kind: 'issue', title: '关联 Issue', url: `https://github.com/${repo}/issues/3` },
      { id: threadIds.chat, channelId: 'ds-bot', projectId: p.id, refId: 'group:ctx-runtime', kind: 'chat', title: '关联群聊', url: `thread/${threadIds.chat}` },
      { id: threadIds.private, channelId: 'ds-bot', projectId: p.id, refId: 'dm:ctx-runtime', kind: 'chat', title: '关联私聊', url: `thread/${threadIds.private}` },
    ]
    for (const thread of threads)
      await db.thread.record({ ...thread, createdAt: now, updatedAt: now, triage: 'claimed', triagedAt: now })
    const ticket = await db.ticket.createWithThreads(p.id, '跨来源任务', [threadIds.source])
    const triggerId = `${threadIds.source}:comment:1`
    await db.trigger.ingest({ id: triggerId, channelId: 'github', threadId: threadIds.source, kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: '请结合其他来源的线索处理', url: `https://github.com/${repo}/issues/1`, at: now, ref: null })
    await db.inbox.enqueue({ id: 'context-mail', type: 'manager', projectId: p.id, ticketId: ticket.id, origin: 'channel', kind: 'trigger', title: '来源 Issue', message: '请结合其他来源的线索处理', triggerId, threadId: threadIds.source })

    const beforeMailbox = (await call(manager, 'inbox_read', { response_format: 'detailed' })).messages[0]
    assert.equal(beforeMailbox.triggerId.startsWith('tr:'), true)
    assert.equal(beforeMailbox.contexts, undefined)

    const linkedTrigger = await call(manager, 'link_context_thread', { triggerId, threadId: threadIds.pr })
    assert.equal(linkedTrigger.linked, true)
    assert.equal(linkedTrigger.relation, 'correlation')
    const duplicateTrigger = await call(manager, 'link_context_thread', { triggerId, threadId: threadIds.pr })
    assert.equal(duplicateTrigger.linked, false)
    assert.equal(duplicateTrigger.existing, true)
    const attachedIssue = await call(orchestrator, 'attach_thread_to_ticket', { ticketId: ticket.id, threadId: threadIds.issue, relation: 'context' })
    assert.match(attachedIssue, /^attached .*linked=true/)
    const linkedTicketPr = await call(manager, 'link_context_thread', { ticketId: ticket.id, threadId: threadIds.pr })
    assert.equal(linkedTicketPr.linked, true)
    assert.equal(linkedTicketPr.relation, 'context')
    await call(manager, 'link_context_thread', { ticketId: ticket.id, threadId: threadIds.chat })
    await call(manager, 'link_context_thread', { ticketId: ticket.id, threadId: threadIds.private })
    const duplicateTicket = await call(manager, 'link_context_thread', { ticketId: ticket.id, threadId: threadIds.pr })
    assert.equal(duplicateTicket.linked, false)
    assert.equal(duplicateTicket.existing, true)

    const mailbox = (await call(manager, 'inbox_read', { ids: [beforeMailbox.id], response_format: 'detailed' })).messages[0]
    const mailboxContexts = mailbox.contexts ?? []
    assert.equal(mailboxContexts.length, 4)
    assert.deepEqual(new Set(mailboxContexts.map(context => context.thread.kind)), new Set(['issue', 'pull', 'chat']))
    assert.equal(mailboxContexts.some(context => context.thread.id === beforeMailbox.threadId), false)
    assert.equal(mailboxContexts.every(context => context.thread.id.startsWith('th:')), true)
    assert.equal((await db.ticketThread.listSubscriptionsByTicket(ticket.id)).map(link => link.threadId).join(','), threadIds.source)

    const ticketRead = await call(manager, 'read_channel', { resource: `ticket/${ticket.id}`, response_format: 'detailed' })
    const sourceLink = ticketRead.items.find(item => item.resource?.startsWith('thread/'))
    assert.equal(sourceLink.relation, 'source')
    assert.equal(ticketRead.items.filter(item => item.relation === 'context').length, 4)
    const meta = await call(manager, 'read_channel', { resource: mailbox.triggerId, response_format: 'detailed' })
    assert.equal(meta.items[0].threadId, beforeMailbox.threadId)
    const triggerContexts = meta.items[0].contexts
    assert.deepEqual(triggerContexts.map(item => [item.relation, item.thread.kind]), [['correlation', 'pull']])

    const worker = await db.worker.queue(ticket.id, p.id)
    const agent = await session.activate(await session.create('worker', { sessionId: worker.id, ticketId: ticket.id, projectId: p.id, directory: p.directory }))
    const workerTicket = await call(agent, 'read_channel', { resource: `ticket/${ticket.id}`, response_format: 'detailed' })
    const contextResources = workerTicket.items.filter(item => item.relation === 'context').map(item => item.resource)
    assert.equal(contextResources.length, 3)
    const privateShort = mailboxContexts.find(context => context.thread.title === '关联私聊')?.thread.id
    assert.equal(contextResources.includes(`thread/${privateShort}`), false)
    await call(agent, 'read_channel', { resource: `thread/${threadIds.private}`, view: 'meta' }, /私聊/)
    await call(agent, 'read_channel', { resource: `thread/${threadIds.pr}`, view: 'meta', response_format: 'detailed' })
    await call(agent, 'link_context_thread', { ticketId: ticket.id, threadId: threadIds.pr }, /unknown tool|仅主编排或项目编排/)

    const managerTicketRead = await call(manager, 'read_channel', { resource: `ticket/${ticket.id}`, response_format: 'detailed' })
    assert.equal(managerTicketRead.items.filter(item => item.relation === 'context').every(item => item.resource.startsWith('thread/th:')), true)
    await call(manager, 'unlink_context_thread', { ticketId: ticket.id, threadId: threadIds.pr })
    await call(manager, 'unlink_context_thread', { triggerId, threadId: threadIds.pr })
    const unlinked = await call(manager, 'read_channel', { resource: `ticket/${ticket.id}`, response_format: 'detailed' })
    assert.equal(unlinked.items.filter(item => item.relation === 'context').length, 3)
    const afterMeta = await call(manager, 'read_channel', { resource: mailbox.triggerId, response_format: 'detailed' })
    assert.equal(afterMeta.items[0].contexts, undefined)
    const duplicateUnlink = await call(manager, 'unlink_context_thread', { ticketId: ticket.id, threadId: threadIds.issue })
    assert.equal(duplicateUnlink.unlinked, true)
    const repeatedUnlink = await call(manager, 'unlink_context_thread', { ticketId: ticket.id, threadId: threadIds.issue })
    assert.equal(repeatedUnlink.unlinked, false)
    await call(manager, 'unlink_context_thread', { triggerId, threadId: threadIds.source }, /不能解除触发来源话题/)
    assert.equal((await db.ticketThread.listSubscriptionsByTicket(ticket.id)).length, 1)
  },
  async channelContext() {
    const orchestrator = await session.activate(await session.create('orchestrator', {}))
    const p = await project('mail-scope')
    let number = 0
    const call = async (name, args) => {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `call-context-${++number}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(15000),
        agent: orchestrator,
      })
      const result = outcome.results[0].result
      const text = result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
      assert.equal(result.isError, false, text)
      return JSON.parse(text)
    }
    const rows = []
    for (const channelId of ['qq', 'feishu', 'wechat', 'ds-bot']) {
      await db.insertInto('channel').values({ id: channelId, name: channelId, enabled: 0, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
      const refId = channelId === 'ds-bot' ? 'group:room:mesh:research' : 'dm:reader'
      const threadId = `${channelId}:${refId}`
      const triggerId = `${threadId}:msg:1`
      await db.thread.record({ id: threadId, channelId, refId, kind: 'chat', title: 'test', createdAt: now, updatedAt: now, projectId: p.id })
      await db.trigger.ingest({ id: triggerId, threadId, channelId, kind: 'open', actorName: 'reader', human: 1, mentioned: 1, text: '有谁在群里？', at: now })
      rows.push(await db.inbox.enqueue({ type: 'orchestrator', origin: 'channel', kind: 'trigger', message: '有谁在群里？', projectId: p.id, triggerId, threadId }))
    }
    await storage.setItem('chat-config:qq.json', { chatPersona: '用短句回答' })
    const selected = await call('inbox_read', { ids: [rows[0].id, 'missing'], response_format: 'detailed' })
    assert.equal(selected.pendingCount, 4)
    assert.deepEqual(selected.missing, ['missing'])
    const refs = await references.load()
    assert.ok(selected.projects.some(item => item.id === refs.short('p', p.id)))
    assert.equal((await db.inbox.findById(rows[1].id)).readAt, null)
    const conciseMail = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-context-concise-mail', name: 'inbox_read', arguments: '{}' }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    const conciseMailText = conciseMail.results[0].result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
    assert.equal(conciseMail.results[0].result.isError, false, conciseMailText)
    assert.match(conciseMailText, /messages\[\d+\]\{.*canDispatch/)
    const conciseMeta = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-context-concise-meta', name: 'read_channel', arguments: JSON.stringify({ resource: `trigger/${rows[3].triggerId}`, view: 'meta' }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    const conciseMetaText = conciseMeta.results[0].result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
    assert.equal(conciseMeta.results[0].result.isError, false, conciseMetaText)
    assert.match(conciseMetaText, /^trigger=tr:/)
    assert.match(conciseMetaText, /canDispatch=/)
    const mailbox = await call('inbox_read', { response_format: 'detailed' })
    assert.equal(mailbox.messages.length, 4)
    assert.deepEqual(mailbox.projects, [])
    const hidden = await call('read_channel', { resource: `trigger/${rows[3].triggerId}`, view: 'meta', response_format: 'detailed' })
    assert.equal(hidden.chatContext.room, null)
    assert.equal('text' in hidden.items[0], false)
    const group = await call('read_channel', { resource: `thread/${rows[3].threadId}`, view: 'meta', response_format: 'detailed' })
    assert.equal(group.items[0].projectId, null)
    for (const mail of mailbox.messages) {
      assert.equal('chatContext' in mail, false)
      assert.equal(typeof mail.trigger.canDispatch, 'boolean')
      assert.equal(mail.message, '有谁在群里？')
      if (mail.thread.channelId === 'ds-bot') {
        assert.equal(mail.projectId, null)
        assert.equal(mail.thread.projectId, null)
      }
    }
    for (const resource of [`thread/${rows[0].threadId}`, `trigger/${rows[0].triggerId}`]) {
      const meta = await call('read_channel', { resource, view: 'meta', response_format: 'detailed' })
      assert.deepEqual(meta.chatContext, { channel: 'qq', scope: 'direct', chatId: refs.short('r', 'reader'), persona: '用短句回答' })
      assert.equal(meta.items.length, 1)
    }
  },
  async shell() {
    const { credentialRef } = await import('@deepseek-ai/dsh-credentials')
    const { shell } = await import('@/service/shell.ts')
    const botToken = 'supermesh-synthetic-bot-for-local-cli-only'
    const personalToken = 'supermesh-synthetic-personal-must-not-be-used'
    const metadata = { commitName: 'Supermesh isolated bot', commitEmail: 'supermesh-bot@example.invalid' }
    await runtime.ctx.credentials.set(credentialRef('SUPERMESH_GITHUB_TOKEN'), botToken)
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', true, metadata, { name: 'supermesh-isolated-bot', avatar: null })
    await mkdir(process.env.GH_CONFIG_DIR, { recursive: true })
    await writeFile(join(process.env.GH_CONFIG_DIR, 'hosts.yml'), JSON.stringify({ 'github.com': { oauth_token: personalToken, user: 'ambient-account', git_protocol: 'https' } }), { mode: 0o600 })
    const directory = join(process.cwd(), 'shell-repository')
    const linked = join(process.cwd(), 'shell-linked-worktree')
    await mkdir(directory)
    await git('git', ['init'], { cwd: directory })
    await git('git', ['remote', 'add', 'origin', 'https://github.com/example/supermesh-shell.git'], { cwd: directory })
    await git('git', ['-c', 'user.name=Initial author', '-c', 'user.email=initial@example.invalid', '-c', 'core.hooksPath=', '-c', 'commit.gpgSign=false', 'commit', '--allow-empty', '-m', 'Initialize isolated test repository'], { cwd: directory })
    await git('git', ['worktree', 'add', '-b', 'dsh/shell-test', linked], { cwd: directory })
    const localConfig = join(directory, '.git', 'config')
    const initial = await readFile(localConfig)
    await writeFile(process.env.GIT_CONFIG_GLOBAL, '[user]\n\tname = Ambient User\n\temail = human@example.invalid\n')
    const ambientConfig = await readFile(process.env.GIT_CONFIG_GLOBAL)
    const workspace = await runtime.ctx.workspaceRegistry.create(directory, 'Shell repository')
    await projects.sync()
    assert.equal((await db.repository.findByWorkspace(workspace.id)).enabled, 1)
    const gitlabHost = 'gitlab.example.invalid'
    const gitlabToken = 'supermesh-synthetic-gitlab-bot-local-only'
    const gitlabMetadata = { commitName: 'Supermesh GitLab bot', commitEmail: 'supermesh-gitlab@example.invalid' }
    const gitlabDirectory = join(process.cwd(), 'shell-gitlab-subgroup')
    if (process.env.SUPERMESH_TEST_GLAB_DIR) {
      await runtime.ctx.credentials.set(credentialRef('SUPERMESH_GITLAB_TOKEN'), gitlabToken)
      await db.channel.saveConfiguration('gitlab', 'GitLab', `https://${gitlabHost}`, true, gitlabMetadata, { name: 'supermesh-gitlab-bot', avatar: null })
      await mkdir(process.env.GLAB_CONFIG_DIR, { recursive: true })
      await writeFile(join(process.env.GLAB_CONFIG_DIR, 'config.yml'), JSON.stringify({ hosts: { [gitlabHost]: { token: personalToken, user: 'ambient-gitlab-account', api_protocol: 'https' } } }), { mode: 0o600 })
      await mkdir(gitlabDirectory)
      await git('git', ['init'], { cwd: gitlabDirectory })
      await git('git', ['remote', 'add', 'origin', `https://${gitlabHost}/group/subgroup/supermesh-shell.git`], { cwd: gitlabDirectory })
      await runtime.ctx.workspaceRegistry.create(gitlabDirectory, 'GitLab subgroup repository')
      await projects.sync()
    }
    const original = { ...process.env }
    process.env.GH_TOKEN = personalToken
    const before = { ...process.env }
    let stop
    const describeRun = result => `exit=${result.code} stdout=${JSON.stringify(result.output)} stderr=${JSON.stringify(result.error)}`
    const shellPath = process.env.PATH
    const ambientGitConfig = process.env.GIT_CONFIG_GLOBAL
    try {
      assert.equal((await runtime.ctx.credentials.resolve(credentialRef('SUPERMESH_GITHUB_TOKEN'))).value === botToken, true, 'GitHub credential must survive GitLab credential registration')
      stop = await shell.start()
      // 宿主进程环境不再被改写：其它会话的 token、git 配置必须原样保留。
      assert.equal(process.env.GH_TOKEN, personalToken, 'start must not touch ambient tokens')
      assert.equal(process.env.GIT_CONFIG_GLOBAL, ambientGitConfig, 'start must not hijack the global git config')
      assert.equal(process.env.GIT_AUTHOR_NAME, original.GIT_AUTHOR_NAME, 'start must not delete ambient git identity variables')
      assert.equal(process.env.PATH, shellPath, 'the host must never resolve a role shim')
      assert.deepEqual(await readFile(localConfig), initial)
      const role = await session.activate(await session.create('manager', { projectId: (await db.project.findByRepositoryWorkspace(workspace.id)).id }))
      const plain = await runtime.ctx.sessionController.create({ cwd: directory, agentPreset: 'standard' })
      const plainAgent = runtime.ctx.agents.get(SessionId(plain.sessionId))
      assert.ok(plainAgent)
      const call = async (agent, command, workdir = linked) => {
        const batch = await runtime.ctx.tools.execute({
          calls: [{ type: 'tool-call', id: 'shell-check', name: dialect, arguments: JSON.stringify({ command, description: 'Verify the isolated Git identity', workdir }) }],
          signal: AbortSignal.timeout(30000),
          agent,
        })
        return batch.results[0].result
      }
      const [owned, ordinary] = await Promise.all([call(role, 'git config user.name'), call(plainAgent, 'git config user.name')])
      assert.equal(owned.isError, false, JSON.stringify(owned))
      assert.equal(owned.value.stdout.text.trim(), metadata.commitName, JSON.stringify(owned))
      assert.equal(ordinary.isError, false, JSON.stringify(ordinary))
      assert.equal(ordinary.value.stdout.text.trim(), 'Ambient User')
      for (const command of ['git config --local credential.https://github.com.helper \'\'', 'git config --add credential.https://github.com.helper \'!gh auth git-credential\'', 'gh auth setup-git']) {
        const denied = await call(role, command)
        assert.equal(denied.isError, true, 'role shell must reject credential writes')
        assert.match(denied.error.message, /持久化 Git/)
      }
      const native = async (command, cwd, agent = plainAgent) => {
        const result = await call(agent, command, cwd)
        assert.equal(result.isError, false, result.error?.message)
        return { code: result.value.exitCode, output: result.value.stdout.text, error: result.value.stderr.text }
      }
      const fill = (cwd, host) => native(dialect === 'pwsh'
        ? `"protocol=https\`nhost=${host}\`n" | git credential fill`
        : `printf 'protocol=https\\nhost=${host}\\n\\n' | git credential fill`, cwd, role)
      const auth = await native('gh auth token', directory, role)
      assert.equal(auth.code, 0, `real native shell must resolve the gh shim (${describeRun(auth)})`)
      assert.equal(auth.output.trim() === botToken, true, `role sessions must use the private bot config (personal=${auth.output.trim() === personalToken}, botIncluded=${auth.output.includes(botToken)}, gitlab=${auth.output.trim() === gitlabToken}, chars=${auth.output.trim().length})`)
      const ambient = await native('gh auth token', directory)
      assert.equal(ambient.output.trim(), personalToken, 'sessions outside the four roles must keep their own credential')
      assert.equal(ambient.output.includes(botToken), false)
      const credential = await fill(directory, 'github.com')
      assert.equal(credential.code, 0, 'git must use the configured native gh credential helper')
      assert.equal(credential.output.includes(`password=${botToken}`), true, 'git helper must return only the isolated bot credential')
      assert.equal(credential.output.includes(personalToken), false)
      const other = await fill(directory, 'other.example.invalid')
      assert.notEqual(other.code, 0, 'unconfigured credential hosts must fail without prompting')
      assert.equal(`${other.output}${other.error}`.includes(botToken), false)
      assert.equal(`${other.output}${other.error}`.includes(personalToken), false)
      for (const cwd of [directory, linked]) {
        const name = await native('git config user.name', cwd, role)
        const email = await native('git config user.email', cwd, role)
        assert.equal(name.output.trim(), metadata.commitName, describeRun(name))
        assert.equal(email.output.trim(), metadata.commitEmail, describeRun(email))
        const outside = await native('git config user.name', cwd)
        assert.equal(outside.output.trim(), 'Ambient User')
      }
      const authored = await native('git -c core.hooksPath= -c commit.gpgSign=false commit --allow-empty -m \'worktree identity check\'; git log -1 --format=\'%an <%ae>\'', linked, role)
      assert.equal(authored.code, 0, `worktree commits must resolve an author (${describeRun(authored)})`)
      assert.equal(authored.output.trim().endsWith(`${metadata.commitName} <${metadata.commitEmail}>`), true, 'worktree commits must be authored by the bot identity')
      const worktreeCredential = await fill(linked, 'github.com')
      assert.equal(worktreeCredential.code, 0, `worktree git must use the bot credential helper (${describeRun(worktreeCredential)})`)
      assert.equal(worktreeCredential.output.includes(`password=${botToken}`), true, 'worktree credential helper must return the bot token')
      assert.equal(worktreeCredential.output.includes(personalToken), false)
      assert.equal(worktreeCredential.output.includes(gitlabToken), false)
      // gh-default 只保留自动合并：发布子命令在 shim 层被拒绝，不会把人类账号带进发布链。
      const publish = await native('gh-default pr create --repo example/supermesh-shell --base main --head dsh/shell-test', directory, role)
      assert.notEqual(publish.code, 0, `gh-default must refuse publishing (${describeRun(publish)})`)
      assert.equal(`${publish.output}${publish.error}`.includes('only allows auto-merge'), true, 'the refusal must explain the auto-merge-only rule')
      assert.equal(`${publish.output}${publish.error}`.includes(botToken), false)
      const directMerge = await native('gh-default pr merge 1 --merge --repo example/supermesh-shell', directory, role)
      assert.notEqual(directMerge.code, 0, `gh-default must refuse a direct merge (${describeRun(directMerge)})`)
      assert.equal(`${directMerge.output}${directMerge.error}`.includes('only allows auto-merge'), true)
      const merging = await native('gh-default pr merge 1 --auto --merge --match-head-commit deadbeef --repo x', directory, role)
      assert.notEqual(merging.code, 0, 'the invalid repository must fail inside gh, not in the shim')
      assert.equal(`${merging.output}${merging.error}`.includes('only allows auto-merge'), false, 'the guard must let the auto-merge command reach the CLI')
      assert.equal(`${merging.output}${merging.error}`.includes(botToken), false, 'merged commands must never use the bot credential')
      if (process.env.SUPERMESH_TEST_GLAB_DIR) {
        const auth = await native(`glab config get token --host ${gitlabHost}`, gitlabDirectory, role)
        assert.equal(auth.code, 0, `real portable glab must run through the native shell shim (${describeRun(auth)})`)
        assert.equal(auth.output.trim() === gitlabToken, true, 'glab shim must select the private bot config rather than ambient tokens/config')
        const credential = await fill(gitlabDirectory, gitlabHost)
        assert.equal(credential.code, 0, 'GitLab credential helper must execute the real glab')
        assert.equal(credential.output.includes(`password=${gitlabToken}`), true)
        assert.equal(credential.output.includes(personalToken), false)
        const name = await native('git config user.name', gitlabDirectory, role)
        const email = await native('git config user.email', gitlabDirectory, role)
        assert.equal(name.output.trim(), gitlabMetadata.commitName)
        assert.equal(email.output.trim(), gitlabMetadata.commitEmail)
        await db.channel.setEnabled('gitlab', false)
        await shell.refresh()
        const disabled = await native(`glab config get token --host ${gitlabHost}`, gitlabDirectory, role)
        assert.equal(disabled.output.trim().length === 0, true, 'disabled GitLab config must not expose any ambient or keyring credential')
        assert.equal(`${disabled.output}${disabled.error}`.includes(gitlabToken), false)
        assert.equal(`${disabled.output}${disabled.error}`.includes(personalToken), false)
        const disabledCredential = await fill(gitlabDirectory, gitlabHost)
        assert.notEqual(disabledCredential.code, 0, 'disabled GitLab must not answer git credential requests')
        assert.equal(`${disabledCredential.output}${disabledCredential.error}`.includes(gitlabToken), false)
        assert.equal(`${disabledCredential.output}${disabledCredential.error}`.includes(personalToken), false)
        process.stdout.write('SUPERMESH_GLAB_REAL_PASS\n')
      }
      await db.channel.setEnabled('github', false)
      await shell.refresh()
      const disabled = await native('gh auth token', directory, role)
      assert.notEqual(disabled.code, 0, 'disabled channel must not fall back to ambient CLI login or token')
      assert.equal(`${disabled.output}${disabled.error}`.includes(botToken), false)
      assert.equal(`${disabled.output}${disabled.error}`.includes(personalToken), false)
      assert.deepEqual(await readFile(localConfig), initial)
      await git('git', ['config', '--local', 'credential.https://github.com.helper', 'preserve-me'], { cwd: linked })
      const conflictConfig = await readFile(localConfig)
      const unaffected = await call(role, 'git config user.name')
      assert.equal(unaffected.isError, false, JSON.stringify(unaffected))
      assert.equal(unaffected.value.exitCode, 0)
      assert.equal(unaffected.value.stdout.text.trim(), metadata.commitName)
      const isolatedAfterLocal = await fill(linked, 'github.com')
      assert.equal(`${isolatedAfterLocal.output}${isolatedAfterLocal.error}`.includes(personalToken), false)
      assert.equal(`${isolatedAfterLocal.output}${isolatedAfterLocal.error}`.includes('preserve-me'), false)
      await stop()
      stop = undefined
      assert.deepEqual(await readFile(localConfig), conflictConfig)
      assert.deepEqual(await readFile(ambientGitConfig), ambientConfig)
      assert.equal(runtime.ctx.shellEnv.collect({ agent: role }).DSH_SUPERMESH_ROLE, undefined)
      assert.equal((await call(role, 'git config user.name')).value.stdout.text.trim(), 'Ambient User')
      const keys = new Set([...Object.keys(before), ...Object.keys(process.env)])
      assert.equal([...keys].every(key => process.env[key] === before[key]), true, 'stop must restore every changed process environment entry')
      assert.equal(process.env.PATH, shellPath, 'stop must restore the original PATH')
    }
    finally {
      if (stop)
        await stop()
      if (original.GH_TOKEN === undefined)
        delete process.env.GH_TOKEN
      else
        process.env.GH_TOKEN = original.GH_TOKEN
    }
  },
  async niubWorkerShell() {
    assert.equal(process.platform, 'win32', 'dsh-niub is a Windows-only plugin')
    const { shell } = await import('@/service/shell.ts')
    const fixture = await prepareWorkerRoleShell('niub-worker')
    const { agent: workerAgent } = await createRoleWorkerSession(fixture.projectId, 'niub-worker-ticket', fixture.linked)
    let stop
    try {
      stop = await shell.start()
      const callBash = async (command, workdir = fixture.linked, agent = workerAgent) => {
        const batch = await runtime.ctx.tools.execute({
          calls: [{ type: 'tool-call', id: 'niub-role-check', name: 'bash', arguments: JSON.stringify({ command, description: 'Check Windows Worker bash role environment', workdir }) }],
          signal: AbortSignal.timeout(30000),
          agent,
        })
        return batch.results[0].result
      }
      const run = async (command) => {
        const result = await callBash(command)
        assert.equal(result.isError, false, JSON.stringify(result.error ?? result))
        return { code: result.value.exitCode, output: result.value.stdout.text, error: result.value.stderr.text }
      }
      const describe = result => `exit=${result.code} stdout=${JSON.stringify(result.output)} stderr=${JSON.stringify(result.error)}`
      const whichGh = await run('which gh')
      assert.match(whichGh.output.replaceAll('\\', '/'), /role-cli\/bin\/gh(?:\.cmd)?\s*$/i, describe(whichGh))
      assert.equal(whichGh.output.includes('GitHub CLI'), false, describe(whichGh))
      const whichDefault = await run('which gh-default')
      assert.match(whichDefault.output.replaceAll('\\', '/'), /role-cli\/bin\/gh-default(?:\.cmd)?\s*$/i, describe(whichDefault))
      const token = await run('gh auth token')
      assert.equal(token.output.trim(), fixture.botToken, describe(token))
      const status = await run('gh auth status')
      const statusText = `${status.output}${status.error}`
      assert.equal(statusText.includes('supermesh-isolated-bot'), true, describe(status))
      assert.equal(statusText.includes('ambient-account'), false, describe(status))
      const name = await run('git config user.name')
      const email = await run('git config user.email')
      assert.equal(name.output.trim(), fixture.metadata.commitName, describe(name))
      assert.equal(email.output.trim(), fixture.metadata.commitEmail, describe(email))
      const credential = await run(`printf 'protocol=https\\nhost=github.com\\n\\n' | git credential fill`)
      assert.equal(credential.code, 0, describe(credential))
      assert.equal(credential.output.includes(`password=${fixture.botToken}`), true, describe(credential))
      assert.equal(credential.output.includes(fixture.personalToken), false, describe(credential))
      const authored = await run(`git -c commit.gpgSign=false commit --allow-empty -m 'worker role commit' -m 'Co-authored-by: Human Contributor <human@example.invalid>'; git log -1 --format='%an|%ae|%cn|%ce|%B'`)
      assert.equal(authored.code, 0, describe(authored))
      assert.equal(authored.output.includes(`${fixture.metadata.commitName}|${fixture.metadata.commitEmail}|${fixture.metadata.commitName}|${fixture.metadata.commitEmail}`), true, describe(authored))
      assert.match(authored.output, /Co-authored-by: Human Contributor <human@example\.invalid>/)
      for (const command of [
        `gh auth login --hostname github.com`,
        `git config credential.helper store`,
      ]) {
        const denied = await callBash(command)
        assert.equal(denied.isError, true, `auth credential mutation must be rejected: ${command}`)
        assert.match(denied.error.message, /禁止持久化 Git 凭据/)
      }
      const defaultPublish = await run('gh-default pr create --repo example/supermesh-shell --base main --head dsh/shell-test')
      assert.notEqual(defaultPublish.code, 0, describe(defaultPublish))
      assert.equal(`${defaultPublish.output}${defaultPublish.error}`.includes('only allows auto-merge'), true, describe(defaultPublish))
      const roleBin = join(pluginHome, 'role-cli', 'bin')
      const missingEnvironment = { ...process.env, GH_CONFIG_DIR: process.env.GH_CONFIG_DIR }
      delete missingEnvironment.DSH_SUPERMESH_ROLE
      const missingEnv = await git(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `${join(roleBin, 'gh.cmd')} auth token`], {
        cwd: fixture.directory,
        env: missingEnvironment,
      }).then(result => ({ code: 0, output: result.stdout, error: result.stderr }), error => ({ code: error.code ?? 1, output: String(error.stdout ?? ''), error: String(error.stderr ?? '') }))
      assert.notEqual(missingEnv.code, 0, 'role wrapper must fail without a role marker')
      assert.match(`${missingEnv.output}${missingEnv.error}`, /role environment unavailable; refusing to fall back/i)
      assert.equal(`${missingEnv.output}${missingEnv.error}`.includes(fixture.personalToken), false)
      assert.equal(`${missingEnv.output}${missingEnv.error}`.includes(fixture.botToken), false)
      const plain = await runtime.ctx.sessionController.create({ cwd: fixture.directory, agentPreset: 'standard' })
      const plainAgent = runtime.ctx.agents.get(SessionId(plain.sessionId))
      assert.ok(plainAgent)
      const plainResult = await callBash('printf "[%s]" "$DSH_SUPERMESH_ROLE"', fixture.directory, plainAgent)
      assert.equal(plainResult.isError, false, JSON.stringify(plainResult.error ?? plainResult))
      assert.equal(plainResult.value.stdout.text.trim(), '[]', 'non-role sessions must not receive the role marker')
      await db.channel.setEnabled('github', false)
      await shell.refresh()
      const disabledPublish = await callBash('gh pr create --repo example/supermesh-shell --base main --head dsh/shell-test')
      assert.equal(disabledPublish.isError, true)
      assert.match(disabledPublish.error.message, /GitHub 机器人凭据不可用/)
      const disabledApi = await run('gh api user')
      assert.notEqual(disabledApi.code, 0)
      assert.equal(`${disabledApi.output}${disabledApi.error}`.includes('gh bot is disabled'), true, describe(disabledApi))
      assert.equal(`${disabledApi.output}${disabledApi.error}`.includes(fixture.personalToken), false)
      const disabledPush = await callBash('git push origin dsh/shell-test')
      assert.equal(disabledPush.isError, true)
      assert.match(disabledPush.error.message, /机器人凭据不可用/)
      const disabledStatus = await run('gh auth status')
      assert.notEqual(disabledStatus.code, 0)
      assert.equal(`${disabledStatus.output}${disabledStatus.error}`.includes('gh bot is disabled'), true, describe(disabledStatus))
      assert.equal(`${disabledStatus.output}${disabledStatus.error}`.includes(fixture.personalToken), false)
    }
    finally {
      if (stop)
        await stop()
    }
  },
  async runCodeWorkerShell() {
    const { shell } = await import('@/service/shell.ts')
    const fixture = await prepareWorkerRoleShell('run-code-worker')
    const { agent: workerAgent } = await createRoleWorkerSession(fixture.projectId, 'run-code-worker-ticket', fixture.linked)
    let stop
    try {
      stop = await shell.start()
      const callRunCode = async (code) => {
        const batch = await runtime.ctx.tools.execute({
          calls: [{ type: 'tool-call', id: 'run-code-role-check', name: 'run_code', arguments: JSON.stringify({ code, description: 'Check Worker run_code role environment' }) }],
          signal: AbortSignal.timeout(60000),
          agent: workerAgent,
        })
        return batch.results[0].result
      }
      const logsOf = result => (result.value?.logs ?? []).join('\n')
      const lookGh = dialect === 'pwsh' ? 'where.exe gh' : 'command -v gh'
      const lookDefault = dialect === 'pwsh' ? 'where.exe gh-default' : 'command -v gh-default'
      for (const blocked of [
        `const { execSync } = await import('node:child_process')\nexecSync('git credential fill', { cwd: ${JSON.stringify(fixture.linked)} })`,
        `const { execSync } = await import('node:child_process')\nexecSync('gh auth status', { cwd: ${JSON.stringify(fixture.linked)} })`,
        `const { execFileSync } = await import('node:child_process')\nexecFileSync('gh-default', ['pr', 'merge'])`,
      ]) {
        const guarded = await callRunCode(blocked)
        assert.equal(guarded.isError, true, JSON.stringify(guarded))
        assert.match(String(guarded.error?.message ?? ''), /禁止直接通过子进程调用 git \/ gh \/ glab/)
      }
      const envProbe = await callRunCode(`inspect('ENV_KEYS:' + JSON.stringify(Object.keys(process.env)))`)
      assert.equal(envProbe.isError, false, JSON.stringify(envProbe.error ?? envProbe))
      assert.equal(logsOf(envProbe).includes('ENV_KEYS:[]'), true, logsOf(envProbe))
      const credentialCommand = dialect === 'pwsh'
        ? `"protocol=https\`nhost=github.com\`n" | git credential fill`
        : `printf 'protocol=https\\nhost=github.com\\n\\n' | git credential fill`
      const nestedProbe = await callRunCode([
        `const workdir = ${JSON.stringify(fixture.linked)}`,
        `const run = async (command) => {`,
        `  const res = await tools.${dialect}({ description: 'Check nested role shell', command, workdir })`,
        `  return String(res.stdout?.text ?? res.stdout ?? '').trim()`,
        `}`,
        `let authStatus = ''`,
        `try { authStatus = await run('gh auth status 2>&1') } catch (error) { authStatus = String(error) }`,
        `const probe = { ghPath: await run(${JSON.stringify(lookGh)}), defaultPath: await run(${JSON.stringify(lookDefault)}), name: await run('git config user.name'), email: await run('git config user.email'), token: await run('gh auth token'), authStatus, credential: await run(${JSON.stringify(credentialCommand)}) }`,
        `inspect('ROLE_PROBE:' + JSON.stringify(probe))`,
      ].join('\n'))
      assert.equal(nestedProbe.isError, false, JSON.stringify(nestedProbe.error ?? nestedProbe))
      const probeMatch = /ROLE_PROBE:(\{.*\})/.exec(logsOf(nestedProbe))
      assert.ok(probeMatch, logsOf(nestedProbe))
      const probe = JSON.parse(probeMatch[1])
      assert.equal(probe.name, fixture.metadata.commitName, JSON.stringify(probe))
      const roleBin = join(pluginHome, 'role-cli', 'bin').replaceAll('\\', '/').toLowerCase()
      assert.equal(String(probe.ghPath).replaceAll('\\', '/').toLowerCase().includes(roleBin), true, JSON.stringify(probe))
      assert.equal(String(probe.ghPath).replaceAll('\\', '/').toLowerCase().split(/\r?\n/)[0].includes(roleBin), true, JSON.stringify(probe))
      assert.equal(String(probe.defaultPath).replaceAll('\\', '/').toLowerCase().includes(`${roleBin}/gh-default`), true, JSON.stringify(probe))
      assert.equal(probe.email, fixture.metadata.commitEmail)
      assert.equal(probe.token, fixture.botToken)
      assert.equal(String(probe.credential).includes(`password=${fixture.botToken}`), true, JSON.stringify(probe))
      assert.equal(String(probe.credential).includes(fixture.personalToken), false, JSON.stringify(probe))
      assert.equal(String(probe.authStatus).includes('supermesh-isolated-bot'), true, JSON.stringify(probe))
      assert.equal(String(probe.authStatus).includes('ambient-account'), false, JSON.stringify(probe))
      const commitResult = await callRunCode([
        `const workdir = ${JSON.stringify(fixture.linked)}`,
        `await tools.${dialect}({ description: 'Create role commit', workdir, command: ${JSON.stringify('git -c commit.gpgSign=false commit --allow-empty -m "run_code role commit" -m "Co-authored-by: Human Contributor <human@example.invalid>"')} })`,
        `const log = await tools.${dialect}({ description: 'Inspect role commit', workdir, command: ${JSON.stringify('git log -1 --format="%an|%ae|%cn|%ce|%B"')} })`,
        `inspect('COMMIT_LOG:' + String(log.stdout?.text ?? log.stdout ?? ''))`,
      ].join('\n'))
      assert.equal(commitResult.isError, false, JSON.stringify(commitResult.error ?? commitResult))
      const commitLogs = logsOf(commitResult)
      assert.equal(commitLogs.includes(`${fixture.metadata.commitName}|${fixture.metadata.commitEmail}|${fixture.metadata.commitName}|${fixture.metadata.commitEmail}`), true, commitLogs)
      assert.match(commitLogs, /Co-authored-by: Human Contributor <human@example\.invalid>/)
      const benignMention = await callRunCode(`inspect("机器人提交身份已刷新（user.name=supermesh-bot）")`)
      assert.equal(benignMention.isError, false, JSON.stringify(benignMention.error ?? benignMention))
      await db.channel.setEnabled('github', false)
      await shell.refresh()
      const disabledRunCode = await callRunCode([
        `let errorMessage = ''`,
        `try { await tools.${dialect}({ description: 'Attempt publish while disabled', workdir: ${JSON.stringify(fixture.linked)}, command: 'gh pr create --repo example/supermesh-shell --base main --head dsh/shell-test' }) } catch (error) { errorMessage = String(error?.message ?? error) }`,
        `inspect('DISABLED_GH:' + errorMessage)`,
      ].join('\n'))
      assert.equal(disabledRunCode.isError, false, JSON.stringify(disabledRunCode.error ?? disabledRunCode))
      assert.match(logsOf(disabledRunCode), /DISABLED_GH:.*GitHub 机器人凭据不可用/)
    }
    finally {
      if (stop)
        await stop()
    }
  },
  /**
   * 建树失败的真凶：shim 目录里的 git 包装器被官方解析器按 PATHEXT 命中，cmd.exe 又把 `^`
   * 当转义吃掉，`HEAD^{commit}` 变成 `HEAD{commit}`，官方 worktree 服务直接 128。
   * 这里用真实官方运行时验证解析结果，并在真实原生 shell 里验证 rev 语法没被改写。
   */
  async shellGitRevision() {
    const { shell } = await import('@/service/shell.ts')
    const stop = await shell.start()
    try {
      const shim = join(process.env.DSH_HOME, '.supermesh', 'role-cli', 'bin')
      for (const name of ['git.com', 'git.exe', 'git.bat', 'git.cmd'])
        assert.equal(existsSync(join(shim, name)), false, `shim 目录不得留下会被官方解析器命中的 ${name}`)
      assert.equal(existsSync(join(shim, 'git')), false, 'all platforms must resolve native git')
      const resolved = await runtime.ctx.subprocess.resolveExecutable('git')
      assert.equal(/\.(?:cmd|bat)$/i.test(resolved), false, `官方解析器必须落到真 git，实际解析到 ${resolved}`)
      const directory = join(process.cwd(), 'revision-repository')
      await mkdir(directory)
      await initRepository(directory)
      await git('git', ['-c', 'user.name=Second author', '-c', 'user.email=second@example.invalid', '-c', 'core.hooksPath=', '-c', 'commit.gpgSign=false', 'commit', '--allow-empty', '-m', 'Second commit'], { cwd: directory })
      const head = (await git('git', ['rev-parse', 'HEAD'], { cwd: directory })).stdout.trim()
      const parent = (await git('git', ['rev-parse', 'HEAD^'], { cwd: directory })).stdout.trim()
      const run = async (argv) => {
        const handle = runtime.ctx.subprocess.spawn({ argv, cwd: directory, env: { DSH_SUPERMESH_ROLE: 'worker' }, signal: AbortSignal.timeout(30000), graceMs: 2000, stdio: { stdin: 'ignore', stdout: { maxBytes: 65536 }, stderr: { maxBytes: 65536 } } })
        const outcome = await handle.done
        return { code: outcome.exitCode, output: handle.collected.stdout.readFrom(0).text.trim(), error: handle.collected.stderr.readFrom(0).text.trim() }
      }
      // 官方 worktree 服务先解析出绝对路径再 spawn，argv 里带着 HEAD^{commit}。
      const commit = await run([resolved, 'rev-parse', '--verify', '--end-of-options', 'HEAD^{commit}'])
      assert.equal(commit.code, 0, `官方解析器解析出的 git 必须接受 HEAD^{commit}（stdout=${commit.output} stderr=${commit.error}）`)
      assert.equal(commit.output, head, 'HEAD^{commit} 必须解析成真实 HEAD')
      // pwsh 会把裸 `HEAD^{commit}` 拆成两个参数，裸 `HEAD^` 才能证明 ^ 原样到达 git。
      const command = 'git rev-parse --verify HEAD^'
      const revision = await run(process.platform === 'win32' ? ['pwsh', '-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `${command}; exit $LASTEXITCODE`] : ['bash', '-c', command])
      assert.equal(revision.code, 0, `原生 shell 里的 HEAD^ 必须被 git 接受（stdout=${revision.output} stderr=${revision.error}）`)
      assert.equal(revision.output, parent, 'HEAD^ 必须解析成上一提交，而不是被当成 HEAD')
    }
    finally {
      await stop()
    }
  },
  async projectSync() {
    const directory = join(process.cwd(), 'real-repository')
    await mkdir(directory)
    await git('git', ['init'], { cwd: directory })
    await git('git', ['symbolic-ref', 'HEAD', 'refs/heads/main'], { cwd: directory })
    await git('git', ['remote', 'add', 'origin', 'https://github.com/example/supermesh-project.git'], { cwd: directory })
    const workspace = await runtime.ctx.workspaceRegistry.create(directory, 'Real repository')
    await projects.sync()
    const initial = await db.repository.findByWorkspace(workspace.id)
    assert.equal(initial.enabled, 1)
    assert.equal(initial.name, 'Real repository')
    assert.equal(initial.defaultBranch, 'main')
    assert.equal(initial.remoteUrl, 'https://github.com/example/supermesh-project')
    assert.equal((await projects.list()).find(row => row.id === initial.projectId).available, true)
    const { repository: repositories } = await import('@/service/repository.ts')
    await repositories.update(initial.id, { name: 'Admin display name', defaultBranch: 'develop' })
    await workspace.setTitle('Workspace title changed later')
    await projects.sync()
    assert.equal((await db.repository.findById(initial.id)).name, 'Admin display name')
    assert.equal((await db.repository.findById(initial.id)).defaultBranch, 'develop')
    await repositories.update(initial.id, { defaultBranch: null })
    assert.equal((await db.repository.findById(initial.id)).defaultBranch, null)
    await projects.sync()
    assert.equal((await db.repository.findById(initial.id)).defaultBranch, 'main')
    await repositories.update(initial.id, { defaultBranch: 'develop' })
    // 探测到的改名写回后，每 5 秒的工作区同步不得用本地还没改的 origin 把它盖回去。
    const renamed = 'https://github.com/example/supermesh-renamed'
    await db.repository.setRemoteUrl(initial.id, renamed, now)
    await projects.sync()
    assert.equal((await db.repository.findById(initial.id)).remoteUrl, renamed)
    assert.equal((await db.repository.findById(initial.id)).name, 'Admin display name')
    assert.equal((await db.repository.findById(initial.id)).defaultBranch, 'develop')
    assert.equal((await projects.list()).find(row => row.id === initial.projectId).available, true)
    await db.repository.setEnabled(initial.id, false, now)
    await projects.sync()
    assert.equal((await db.repository.findById(initial.id)).enabled, 0)
    await db.repository.setEnabled(initial.id, true, now)
    await git('git', ['remote', 'remove', 'origin'], { cwd: directory })
    await projects.sync()
    assert.equal((await db.repository.findById(initial.id)).remoteUrl, null)
    assert.equal((await projects.list()).find(row => row.id === initial.projectId).available, true)
    await git('git', ['remote', 'add', 'origin', 'git@github.com:example/supermesh-project.git'], { cwd: directory })
    await projects.sync()
    assert.equal((await db.repository.findById(initial.id)).remoteUrl, 'https://github.com/example/supermesh-project')
    assert.equal(await runtime.ctx.workspaceRegistry.delete(workspace.id), true)
    await projects.sync()
    assert.equal((await db.repository.findById(initial.id)).enabled, 0)
    assert.equal((await stat(directory)).isDirectory(), true)
    const replacement = await runtime.ctx.workspaceRegistry.create(directory, 'Re-added repository')
    await projects.sync()
    assert.notEqual(replacement.id, workspace.id)
    const replaced = await db.repository.findByWorkspace(replacement.id)
    assert.equal(replaced.id, initial.id)
    await db.repository.setEnabled(replaced.id, true, now)
    // 派工 worktree 也是宿主工作区，同步会给同一 remoteUrl upsert 出第二行：只允许一行保持启用。
    const duplicateDirectory = join(process.cwd(), 'duplicate-repository')
    await mkdir(duplicateDirectory)
    await git('git', ['init'], { cwd: duplicateDirectory })
    await git('git', ['remote', 'add', 'origin', 'git@github.com:example/supermesh-project.git'], { cwd: duplicateDirectory })
    const duplicate = await runtime.ctx.workspaceRegistry.create(duplicateDirectory, 'fix-project-session-reuse')
    await projects.sync()
    assert.equal((await db.repository.findByWorkspace(duplicate.id)).enabled, 0, '同一 remoteUrl 同步后只能保留一行启用仓库')
    assert.equal((await db.repository.findByWorkspace(replacement.id)).enabled, 1, '同步前已启用的正式仓库必须保留')
    await projects.sync()
    assert.equal((await db.repository.findByWorkspace(duplicate.id)).enabled, 0, '重复同步不得把派生行重新启用')
  },
  async meshWorkspaceRegistration() {
    const directory = join(process.cwd(), 'mesh-room-repository')
    await mkdir(directory)
    await git('git', ['init'], { cwd: directory })
    await git('git', ['remote', 'add', 'origin', 'https://github.com/example/mesh-room.git'], { cwd: directory })
    assert.equal(runtime.ctx.workspaceRegistry.list().some(item => workspacePath(item) === directory), false)
    await registerMeshWorkspaces([directory], runtime.ctx.workspaceRegistry)
    const workspace = runtime.ctx.workspaceRegistry.list().find(item => workspacePath(item) === directory)
    assert.ok(workspace)
    assert.equal(workspace?.title, 'mesh-room-repository')
    await projects.sync()
    const repo = await db.repository.findByWorkspace(workspace.id)
    const project = repo ? await db.project.findById(repo.projectId) : undefined
    assert.equal(project.enabled, 1)
    assert.equal(repo.enabled, 1)
    assert.equal(repo.remoteUrl, 'https://github.com/example/mesh-room')
    await db.project.setEnabled(project.id, false, now)
    await projects.sync()
    assert.equal((await db.project.findById(project.id)).enabled, 0, '手动停用的项目不得在群目录同步时被重新启用')
    const plain = join(process.cwd(), 'mesh-room-plain')
    await mkdir(plain)
    await writeFile(join(plain, 'notes.md'), '# plain room\n')
    await registerMeshWorkspaces([plain], runtime.ctx.workspaceRegistry)
    const plainWorkspace = runtime.ctx.workspaceRegistry.list().find(item => workspacePath(item) === plain)
    assert.ok(plainWorkspace, '普通非 Git 群目录应登记为独立工作区')
    await projects.sync()
    const plainRepo = await db.repository.findByWorkspace(plainWorkspace.id)
    assert.ok(plainRepo, '普通目录工作区应同步为本地目录项目')
    assert.notEqual(plainRepo.projectId, project.id, '普通目录不得与 Git 仓库合并为同一个项目')
    assert.equal(plainRepo.remoteUrl, null)
    assert.equal(plainRepo.defaultBranch, null)
    assert.equal(existsSync(join(plain, '.git')), false, '同步普通目录不得自动 git init')
  },
  async roleImageOffload() {
    const { createUserMessage } = await import('@deepseek-ai/dsh-llm')
    const { default: role } = await import('@/server/routes/session.role.get.ts')
    const p = await project('image-project')
    const main = await session.create('orchestrator', {})
    const manager = await session.create('manager', { projectId: p.id })
    const agent = await session.activate(manager)
    const attachment = await runtime.ctx.attachments.saveImage({
      data: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
      mediaType: 'image/png',
    })
    const { seq } = agent.session.append('user/message', createUserMessage({
      content: [{ type: 'image', attachment }],
      source: { kind: 'user' },
    }), { surfaceOp: 'append' })
    agent.session.append('image/offload', { targets: [{ seq, imageIndexes: [0] }] })
    await runtime.close()
    runtime = await start()
    assert.deepEqual((await role()).sessions, [
      { sessionId: main, role: 'orchestrator' },
      { sessionId: manager, role: 'manager' },
    ])
    assert.equal((await session.instance(manager))?.id, manager)
    assert.equal(runtime.ctx.agents.list().length, 0)
  },
  async workspace() {
    const p = await project('workspace-project')
    // 旧版本把「代理工作区」注册在 `.supermesh` 根，与插件状态共树：升级后这条注册必须被移除，
    // 否则侧栏会同时出现根目录与 workspace 两条同类条目。
    await mkdir(pluginHome, { recursive: true })
    const legacyWorkspace = await runtime.ctx.workspaceRegistry.create(pluginHome, '代理工作区')
    const workspace = await session.workspace()
    assert.equal(runtime.ctx.workspaceRegistry.list().some(item => workspacePath(item) === pluginHome), false, 'the workspace registered on the plugin root must be retired')
    assert.notEqual(workspace.id, legacyWorkspace.id)
    assert.equal(workspace.title, '代理工作区')
    assert.equal(workspacePath(workspace), agentDirectory)
    assert.notEqual(workspacePath(workspace), pluginHome, 'the agent workspace must not be the plugin home itself')
    const { setting } = await import('@/service/setting.ts')
    await setting.save({ maxWorkers: 4 })
    assert.equal(existsSync(join(pluginHome, 'setting.json')), true, 'plugin settings must stay in the plugin home')
    assert.equal(existsSync(join(agentDirectory, 'setting.json')), false, 'plugin settings must never land inside the agent workspace')
    assert.equal(existsSync(join(agentDirectory, 'jobs.json')), false, 'the scheduler journal must never land inside the agent workspace')
    const manual = await runtime.ctx.sessionController.create({ cwd: agentDirectory, agentPreset: 'orchestrator' })
    assert.equal(await session.findOrchestrator(), manual.sessionId, 'manual orchestrator attach must retain its identity as the canonical orchestrator')
    assert.deepEqual(workspace.sessionIds, [manual.sessionId], 'manual orchestrator attach must bind its existing official workspace')
    await runtime.ctx.sessionController.rename({ sessionId: manual.sessionId, title: '[路由] 主编排' })
    const ids = await Promise.all([
      session.create('orchestrator', { directory: p.directory, title: 'Ignored orchestrator title' }),
      session.create('manager', { projectId: p.id, directory: p.directory, title: 'Ignored manager title' }),
    ])
    assert.equal(ids[0], manual.sessionId, 'create must reuse the manually attached orchestrator instead of duplicating it')
    assert.deepEqual(new Set(workspace.sessionIds), new Set(ids))
    assert.deepEqual(runtime.ctx.workspaceRegistry.get(p.workspaceId).sessionIds, [])
    for (const [index, id] of ids.entries()) {
      assert.equal((await session.history(id)).session.cwd, agentDirectory)
      assert.equal((await runtime.ctx.sessionQuery.readTitle(SessionId(id))).title, ['[路由] 主编排', '[路由] Project workspace-project'][index])
    }
    await settle()
    for (const id of ids)
      await workspace.detachSession(SessionId(id))
    assert.deepEqual(workspace.sessionIds, [], 'official detach leaves existing role sessions ungrouped')
    await runtime.close()
    runtime = await start()
    const restored = await session.workspace()
    assert.equal(restored.id, workspace.id)
    assert.deepEqual(restored.sessionIds, [], 'unassignment must persist before the role binding is reused')
    const histories = await Promise.all(ids.map(id => session.history(id)))
    assert.equal(await session.create('orchestrator', {}), ids[0])
    assert.equal(await session.create('manager', { projectId: p.id }), ids[1])
    assert.deepEqual(new Set(restored.sessionIds), new Set(ids), 'reusing every non-worker binding restores official workspace membership')
    for (const [index, id] of ids.entries())
      assert.deepEqual(await session.history(id), histories[index], 'workspace recovery must preserve the complete header and event history')
    assert.deepEqual(new Set((await runtime.ctx.sessionPersistence.list()).map(snapshot => snapshot.header.id)), new Set(ids), 'recovery must not create duplicate sessions')
    assert.equal(runtime.ctx.agents.list().length, 0, 'binding reuse and workspace lookup must not activate cold Agents')
    assert.equal((await session.activate(ids[1])).id, ids[1])
    assert.equal(runtime.ctx.agents.list().length, 1)
    await restored.detachSession(SessionId(ids[0]))
    const orchestrator = await runtime.ctx.sessionController.resolveAgent(SessionId(ids[0]))
    assert.equal('agent' in orchestrator, true)
    assert.equal(orchestrator.agent.id, ids[0])
    assert.equal(restored.sessionIds.includes(SessionId(ids[0])), true, 'resuming an ungrouped orchestrator must restore membership through attach')
    assert.equal(await session.attach(orchestrator.agent), 'orchestrator')
    assert.equal(restored.sessionIds.filter(id => id === ids[0]).length, 1, 'repeated attach must remain idempotent')
    await runtime.close()
    runtime = await start()
    assert.deepEqual(new Set((await session.workspace()).sessionIds), new Set(ids), 'repaired membership must survive another restart')
    await storage.removeItem('orchestrator.id')
    const legacy = await runtime.ctx.sessionController.create({ cwd: p.directory, agentPreset: 'orchestrator' })
    assert.equal(await session.findOrchestrator(), legacy.sessionId, 'an existing orchestrator in a different immutable cwd must retain its identity')
    const legacyHistory = await session.history(legacy.sessionId)
    assert.equal(await session.create('orchestrator', {}), legacy.sessionId, 'unsupported cross-directory migration must not create a duplicate orchestrator')
    assert.deepEqual(await session.history(legacy.sessionId), legacyHistory, 'legacy headers and history must remain untouched')
    assert.equal((await session.workspace()).sessionIds.includes(legacy.sessionId), false, 'official attach cannot move a Session with a different immutable cwd')
  },
  async createMail() {
    const p = await project('mail-project')
    await enqueue('orchestrator-mail-1', 'orchestrator')
    await enqueue('orchestrator-mail-2', 'orchestrator')
    await enqueue('manager-mail', 'manager', { projectId: p.id })
    await inbox.deliver()
    const orchestrator = await session.findOrchestrator()
    const manager = (await db.project.findById(p.id)).orchestratorSessionId
    assert.equal(typeof orchestrator, 'string')
    assert.equal(typeof manager, 'string')
    await expectWake(orchestrator, 2)
    await expectWake(manager, 1)
    assert.equal((await inbox.peek(orchestrator)).pendingCount, 2)
    assert.equal((await db.inbox.findById('orchestrator-mail-1')).readAt, null)
    assert.equal((await db.inbox.findById('orchestrator-mail-1')).status, 'pending')
  },
  async resumeMail() {
    const p = await project('resume-project')
    const ids = [
      await session.create('orchestrator', {}),
      await session.create('manager', { projectId: p.id }),
    ]
    await runtime.close()
    runtime = await start()
    assert.equal(runtime.ctx.agents.list().length, 0)
    assert.equal(await session.lookup(ids[0]), null)
    await enqueue('resume-orchestrator', 'orchestrator')
    await enqueue('resume-manager', 'manager', { projectId: p.id })
    await inbox.deliver()
    assert.deepEqual(new Set(runtime.ctx.agents.list().map(agent => agent.id)), new Set(ids))
    for (const id of ids) await expectWake(id, 1)
    assert.equal((await db.project.findById(p.id)).orchestratorSessionId, ids[1])
  },
  async invalidMail() {
    const disabled = await project('disabled-project', false)
    const valid = await project('valid-project')
    await enqueue('invalid-recipient', 'manager')
    await enqueue('disabled-recipient', 'manager', { projectId: disabled.id })
    await enqueue('valid-recipient', 'manager', { projectId: valid.id })
    await inbox.deliver()
    const bad = await db.inbox.findById('invalid-recipient')
    assert.equal(bad.deliveryAttempts, 1)
    assert.equal(bad.deliveryError, 'invalid_inbox_recipient')
    assert.equal((await db.project.findById(disabled.id)).orchestratorSessionId, null)
    assert.equal((await db.inbox.findById('disabled-recipient')).deliveryAttempts, 0)
    const id = (await db.project.findById(valid.id)).orchestratorSessionId
    assert.equal(typeof id, 'string')
    await expectWake(id, 1)
  },
  async channelIsolation() {
    const p = await project('channel-project')
    await enqueue('stalled-channel', 'manager', { projectId: p.id }, { origin: 'channel' })
    await db.inbox.markStalled('stalled-channel', 'transport_unknown')
    await enqueue('internal-after-channel', 'manager', { projectId: p.id })
    await inbox.deliver()
    const id = (await db.project.findById(p.id)).orchestratorSessionId
    assert.equal(typeof id, 'string')
    // 渠道邮件和内部邮件走同一条通知：一条紧凑提示覆盖两条待处理邮件。
    await expectWake(id, 2)
    assert.equal((await db.inbox.findById('stalled-channel')).status, 'pending')
    assert.equal((await db.inbox.findById('stalled-channel')).deliveryState, 'failed')
    assert.equal((await db.inbox.findById('internal-after-channel')).deliveryAttempts, 0)
  },
  async roleMarker() {
    const { shell } = await import('@/service/shell.ts')
    const { setting } = await import('@/service/setting.ts')
    const { default: AgentPreset } = await import('@deepseek-ai/dsh-agent-preset')
    await runtime.ctx.plugin(AgentPreset, { id: 'plain', plugins: [] })
    const stopShell = await shell.start()
    try {
      const p = await project('marker-project')
      const roleId = await session.create('manager', { projectId: p.id })
      const role = await session.activate(roleId)
      const plain = await runtime.ctx.sessionController.create({ cwd: agentDirectory, agentPreset: 'plain' })
      const plainAgent = runtime.ctx.agents.get(SessionId(plain.sessionId)) ?? null
      assert.equal(plainAgent !== null, true, 'plain session must be live before collecting its environment')
      await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
      await setting.save({ workerPreset: 'ptc' })
      const ticketId = 'marker-worker-ticket'
      await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: 'Worker preset check', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
      const queuedWorker = await db.worker.queue(ticketId, p.id)
      await session.create('worker', { sessionId: queuedWorker.id, ticketId, projectId: p.id, directory: p.directory })
      const workerAgent = await session.activate(queuedWorker.id)
      assert.equal(runtime.ctx.agentPresets.composedPreset(workerAgent.ctx), 'ptc', 'worker session must inherit the configured preset')
      const { assembleContextFor } = await import('@deepseek-ai/dsh-agent')
      const workerPrompt = await workerAgent.ctx.systemPrompt.assemble(assembleContextFor(workerAgent))
      assert.equal(workerPrompt.sections.some(section => section.name === 'supermesh:worker' && section.text.length > 0), true, 'worker session must receive injected supermesh:worker prompt section')
      assert.equal(workerPrompt.tools.some(tool => tool.name === 'report'), true, 'worker session must receive injected worker tools')
      assert.equal(runtime.ctx.shellEnv.list().some(item => item.key === 'DSH_SUPERMESH_ROLE' && item.contributor === 'supermesh-role'), true, 'the role marker must be declared by the plugin')
      assert.equal(runtime.ctx.shellEnv.collect({ agent: role }).DSH_SUPERMESH_ROLE, 'manager', 'role sessions must receive the bot marker')
      assert.equal(runtime.ctx.shellEnv.collect({ agent: workerAgent }).DSH_SUPERMESH_ROLE, 'worker', 'worker sessions on inherited presets must receive the worker role marker')
      assert.equal(runtime.ctx.shellEnv.collect({ agent: plainAgent }).DSH_SUPERMESH_ROLE, undefined, 'sessions outside the four roles must not receive the bot marker')
      assert.equal(runtime.ctx.shellEnv.collect({}).DSH_SUPERMESH_ROLE, undefined, 'executions without an agent must not receive the bot marker')
    }
    finally {
      await stopShell()
    }
  },
  async mainReadOnlyTools() {
    const { assembleContextFor } = await import('@deepseek-ai/dsh-agent')
    const probeDirectory = agentDirectory
    await mkdir(probeDirectory, { recursive: true })
    await writeFile(join(probeDirectory, 'probe.txt'), 'supermesh read-only probe\n')

    const { orchestrator } = await import('@/ai/orchestrator/index.ts')
    const readOnly = orchestrator.preset.plugins.filter(plugin => plugin.id === 'tool-fs' || plugin.id === 'tool-fs-search')
    assert.deepEqual(readOnly.map(plugin => plugin.id), ['tool-fs', 'tool-fs-search'], 'the main orchestrator preset must wire the read-only filesystem tools')
    await runtime.ctx.agentPresets.register({ ...orchestrator.preset, id: 'orchestrator-readonly', plugins: readOnly })

    const created = await runtime.ctx.sessionController.create({ cwd: probeDirectory, agentPreset: 'orchestrator-readonly' })
    const agent = runtime.ctx.agents.get(SessionId(created.sessionId)) ?? null
    assert.equal(agent !== null, true, 'main session must be live before collecting its tools')

    const prompt = await agent.ctx.systemPrompt.assemble(assembleContextFor(agent))
    const names = new Set(prompt.tools.map(tool => tool.name))
    for (const name of ['read', 'read_image', 'glob', 'grep'])
      assert.equal(names.has(name), true, `main session must expose the read-only ${name} tool`)
    for (const name of ['write', 'edit', 'apply_patch', 'bash', 'pwsh', 'run_code'])
      assert.equal(names.has(name), false, `main session must not expose the ${name} tool`)

    const textOf = outcome => outcome.results[0].result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
    const callTool = (name, args) => runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: `call-${name}`, name, arguments: JSON.stringify(args) }],
      signal: AbortSignal.timeout(15000),
      agent,
    })

    const read = await callTool('read', { file_path: join(probeDirectory, 'probe.txt') })
    assert.equal(read.results[0].result.isError, false, `main session read must succeed: ${JSON.stringify(read.results[0].result)}`)
    assert.equal(textOf(read).includes('supermesh read-only probe'), true, 'main session read must return the probe content')

    const globbed = await callTool('glob', { pattern: 'probe.txt' })
    assert.equal(globbed.results[0].result.isError, false, `main session glob must succeed: ${JSON.stringify(globbed.results[0].result)}`)
    assert.equal(textOf(globbed).includes('probe.txt'), true, 'main session glob must find the probe file')

    const grepped = await callTool('grep', { pattern: 'read-only probe' })
    assert.equal(grepped.results[0].result.isError, false, `main session grep must succeed: ${JSON.stringify(grepped.results[0].result)}`)
    assert.equal(textOf(grepped).includes('read-only probe'), true, 'main session grep must match the probe content')
  },
  async sendDelivery() {
    const p = await project('send-delivery-project')
    const id = await session.create('manager', { projectId: p.id })
    const agent = await session.activate(id)
    const textOf = message => message.content.flatMap(part => part.type === 'text' ? [part.text] : [])
    assert.equal(agent.status, 'idle')

    const idle = runtime.holdPreStep()
    await session.send(id, 'idle wake', 'wake')
    await idle.entered
    assert.equal(runtime.proposals.some(item => item.id === id && item.messages.some(message => textOf(message).includes('idle wake'))), true, 'an idle wake must open a new turn with the message')
    assert.equal(agent.inbox.nextStep.length, 0, 'an idle wake must not park steering for a turn that already started')
    idle.release()
    await settle()

    const running = runtime.holdPreStep()
    await session.send(id, 'running wake', 'wake')
    await running.entered
    assert.equal(agent.status, 'running', 'the held pre-step must keep the agent running')
    await session.send(id, 'steer now', 'wake')
    assert.equal(agent.inbox.nextStep.some(message => textOf(message).includes('steer now')), true, 'a running wake must steer to the next step')
    assert.equal(agent.inbox.nextTurn.some(message => textOf(message).includes('steer now')), false, 'a running wake must not wait for the next turn')
    await session.send(id, 'reply now', 'reply')
    assert.equal(agent.inbox.nextStep.some(message => textOf(message).includes('reply now')), true, 'a running reply must steer to the next step')
    await session.send(id, 'queued now', 'queue')
    assert.equal(agent.inbox.nextTurn.some(message => textOf(message).includes('queued now')), true, 'an explicit queue must wait for the next turn')
    assert.equal(agent.inbox.nextStep.some(message => textOf(message).includes('queued now')), false, 'an explicit queue must not steer')
    running.release()
    await settle()
  },
  async writerHeldDeliveryRetry() {
    const { setting } = await import('@/service/setting.ts')
    await setting.save({ deliveryMaxAttempts: 1, deliveryRetryCeilingSeconds: 2 })
    const p = await project('writer-held-delivery-project')
    const managerId = 'foreign-manager-session'
    const orphan = await runtime.ctx.sessionData.create(SessionId(managerId), { cwd: p.directory, agentPreset: 'manager' }, {
      seed: [{ type: 'session/end-seed', seq: SessionSeq(0), time: Date.now(), data: {} }],
    })
    await orphan.flush()
    await db.project.setManager(p.id, managerId, now)
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.ticket.create({
      id: 'T-185',
      projectId: p.id,
      channelId: 'github',
      title: 'Writer held delivery',
      description: null,
      status: 'running',
      createdAt: now,
      updatedAt: now,
      startedAt: now,
      endedAt: null,
      paused: 0,
      prepareError: null,
    })
    try {
      const ids = ['supermesh:dispatch:T-185', 'supermesh:settlement:foreign-worker:2026-12-28T00:00:00.000Z']
      await db.inbox.enqueue({
        id: ids[0],
        type: 'manager',
        projectId: p.id,
        origin: 'system',
        kind: 'ticket',
        ticketId: 'T-185',
        title: 'Writer held dispatch',
        message: 'Private payload writer-held-1',
      })
      await db.inbox.enqueue({
        id: ids[1],
        type: 'manager',
        projectId: p.id,
        origin: 'worker',
        kind: 'notice',
        ticketId: 'T-185',
        title: 'Writer held settlement',
        message: 'Private payload writer-held-2',
      })

      await inbox.deliver()
      for (const id of ids) {
        const row = await db.inbox.findById(id)
        assert.equal(row.deliveryState, 'failed')
        assert.match(row.deliveryError, /active write handle/)
        assert.equal(row.deliveryAttempts, 1)
        assert.ok(row.nextRetryAt, 'writer-held delivery must keep a retry time instead of stalling')
      }
      assert.equal(runtime.ctx.agents.get(SessionId(managerId)), undefined, 'an active writer must not be taken over')
      assert.equal((await inbox.peek(managerId)).pendingCount, 2, 'mail must stay pending while the writer is held')
      assert.equal(runtime.proposals.filter(item => item.id === managerId).length, 0, 'no mailbox notice may be pushed while the writer is held')

      // Even with deliveryMaxAttempts=1, contention must not become a permanent failure.
      await db.updateTable('inbox').set({ nextRetryAt: new Date(0).toISOString() }).where('id', 'in', ids).execute()
      await inbox.deliver()
      for (const id of ids) {
        const row = await db.inbox.findById(id)
        assert.equal(row.deliveryAttempts, 2)
        assert.equal(row.nextRetryAt !== null, true, 'contention must never clear nextRetryAt')
      }

      // Legacy rows already stuck with nextRetryAt=NULL must revive automatically once the writer is released.
      for (const id of ids)
        await db.inbox.markStalled(id, (await db.inbox.findById(id)).deliveryError)
      assert.equal((await db.inbox.listDelivery()).filter(row => ids.includes(row.id)).length, 2)
      await orphan.close()

      await inbox.deliver()
      await settle()
      for (const id of ids) {
        const row = await db.inbox.findById(id)
        assert.equal(row.deliveryState, 'sent', `${id} must be delivered after the writer is released`)
        assert.equal(row.deliveryAttempts, 0)
        assert.ok(row.deliveredAt)
      }
      const notices = runtime.proposals.filter(item => item.id === managerId).flatMap(item => item.messages).filter(message => message.source.kind === 'supermesh-mailbox')
      assert.equal(notices.length, 1, 'the recovered manager must receive one mailbox notice')
      assert.equal(notices[0].content[0].text, '你有2个未处理邮件。用 inbox_read 读取邮件和项目上下文，处理完成后显式完成邮件。')
    }
    finally {
      await orphan.close().catch(() => undefined)
    }
  },
  async workerDispatchWriterHeldRetry() {
    const p = await project('worker-writer-held-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.ticket.create({
      id: 'T-186',
      projectId: p.id,
      channelId: 'github',
      title: 'Worker dispatch writer held',
      description: null,
      status: 'queued',
      createdAt: now,
      updatedAt: now,
      startedAt: null,
      endedAt: null,
      paused: 0,
      prepareError: null,
    })
    const worker = await db.worker.queue('T-186', p.id, true)
    const orphan = await runtime.ctx.sessionData.create(SessionId(worker.id), { cwd: p.directory }, {
      seed: [{ type: 'session/end-seed', seq: SessionSeq(0), time: Date.now(), data: {} }],
    })
    await orphan.flush()
    try {
      await workers.reconcile()
      const waiting = await db.worker.findById(worker.id)
      const queuedTicket = await db.ticket.findById('T-186')
      assert.equal(waiting.status, 'queued', 'a writer-held dispatch must leave the worker queued for retry')
      assert.equal(queuedTicket.status, 'queued')
      assert.equal(queuedTicket.prepareError, null, 'writer contention must not write a prepareError')
      assert.equal(runtime.ctx.agents.get(SessionId(worker.id)), undefined, 'an active writer must not be taken over')
      assert.equal((await db.inbox.listByTicket('T-186')).length, 0, 'writer contention must not enqueue a dispatch failure notice')

      await orphan.close()
      await workers.reconcile()
      const started = await db.worker.findById(worker.id)
      const startedTicket = await db.ticket.findById('T-186')
      assert.equal(started.status, 'running')
      assert.equal(startedTicket.status, 'running')
      assert.equal(startedTicket.prepareError, null)
      assert.ok(runtime.ctx.agents.get(SessionId(worker.id)), 'the worker session must resume once the writer is released')
      const prompts = runtime.proposals.filter(item => item.id === worker.id).flatMap(item => item.messages).flatMap(message => message.content.flatMap(part => part.type === 'text' ? [part.text] : []))
      assert.equal(prompts.some(text => text.startsWith('T-186:')), true, 'the queued worker must receive its dispatch prompt after retry')
      await settle()
    }
    finally {
      await orphan.close().catch(() => undefined)
    }
  },
  async workerRunningWriterHeldRecovery() {
    const { createUserMessage } = await import('@deepseek-ai/dsh-llm')
    const p = await project('worker-recovery-writer-held-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.ticket.create({
      id: 'T-187',
      projectId: p.id,
      channelId: 'github',
      title: 'Worker recovery writer held',
      description: null,
      status: 'running',
      createdAt: now,
      updatedAt: now,
      startedAt: now,
      endedAt: null,
      paused: 0,
      prepareError: null,
    })
    const worker = await db.worker.queue('T-187', p.id, true)
    await db.worker.start(worker.id, now)
    const orphan = await runtime.ctx.sessionData.create(SessionId(worker.id), { cwd: p.directory, agentPreset: 'standard' }, {
      seed: [{
        type: 'user/message',
        seq: SessionSeq(0),
        time: Date.now(),
        data: createUserMessage({
          content: [{ type: 'text', text: 'T-187: dispatched before the host paused' }],
          source: { kind: 'user', rpcId: `supermesh:worker:${worker.id}:seed` },
        }),
        surfaceOp: 'append',
      }],
    })
    await orphan.flush()
    try {
      await workers.recover()
      const ticket = await db.ticket.findById('T-187')
      assert.equal(ticket.prepareError, null, 'writer contention during recovery must not write prepareError')
      assert.equal((await db.worker.findById(worker.id)).status, 'running')
      assert.equal(runtime.ctx.agents.get(SessionId(worker.id)), undefined, 'recovery must not take over an active writer')
      assert.equal((await db.inbox.listByTicket('T-187')).length, 0)

      await orphan.close()
      await new Promise(resolve => setTimeout(resolve, 5100))
      await workers.recoverDeferred()
      assert.ok(runtime.ctx.agents.get(SessionId(worker.id)), 'deferred recovery must resume the worker after the writer is released')
      assert.equal((await db.ticket.findById('T-187')).prepareError, null)
      await waitFor(() => runtime.proposals.some(item => item.id === worker.id && item.messages
        .some(message => message.content.some(part => part.type === 'text' && part.text.includes('运行已恢复')))))
      await settle()
    }
    finally {
      await orphan.close().catch(() => undefined)
    }
  },
  async workerSessionTitle() {
    const p = await project('title-project')
    await session.workspace()
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const history = async id => (await session.history(id)).events
    const snapshotOf = async (id) => {
      const agent = await session.activate(id)
      const snapshot = runtime.ctx.sessionTitle.get(agent.session)
      assert.ok(snapshot, 'session title snapshot must exist')
      return snapshot
    }
    const titleEvents = async id => (await history(id)).filter(event => event.type === 'session/title')
    const titleRequests = async id => (await history(id)).filter(event => event.type === 'session/title-llm-request')
    const waitTurns = async (id, count) => {
      await waitFor(async () => (await history(id)).filter(event => event.type === 'turn/end').length >= count)
      await settle()
      await waitFor(async () => runtime.ctx.agents.get(SessionId(id))?.status !== 'running')
    }

    const ordinary = await runtime.ctx.sessionController.create({ cwd: p.directory, agentPreset: 'standard' })
    await runtime.ctx.sessionController.prompt({
      sessionId: ordinary.sessionId,
      requestId: 'title-test-ordinary',
      mode: 'queue',
      content: [{ type: 'text', text: '整理版本发布流程' }],
    }, AbortSignal.timeout(15000))
    const officialTitle = await waitFor(async () => {
      const agent = runtime.ctx.agents.get(ordinary.sessionId)
      const snapshot = agent ? runtime.ctx.sessionTitle.get(agent.session) : undefined
      return snapshot?.source.kind === 'provider' ? snapshot : undefined
    })
    assert.equal(officialTitle.title, '收到。')
    assert.equal(officialTitle.source.provider, 'session-title-all-prompts-llm')
    assert.equal(officialTitle.messageSeqs.length, 1)
    assert.equal((await titleRequests(ordinary.sessionId)).length, 1, 'ordinary sessions must still issue official title generation requests')
    assert.equal((await titleEvents(ordinary.sessionId)).some(event => event.data.source.kind === 'fallback'), true, 'ordinary sessions must keep the official fallback before the provider title')
    await waitTurns(ordinary.sessionId, 1)

    const ticketId = 'title-new-worker'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '修复 Worker 标题回归', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: queued.id, ticketId, projectId: p.id, directory: p.directory })
    const initial = runtime.ctx.sessionTitle.get(runtime.ctx.agents.get(SessionId(queued.id)).session)
    assert.equal(initial.title, '修复 Worker 标题回归')
    assert.deepEqual(initial.source, { kind: 'user' })
    assert.deepEqual(initial.messageSeqs, [])
    assert.equal((await titleEvents(queued.id)).length, 1)

    await session.send(queued.id, `${ticketId}: 执行这张票`, 'queue', `supermesh:worker:${queued.id}:title-1`)
    await waitTurns(queued.id, 1)
    await session.send(queued.id, `${ticketId}: 继续核实标题`, 'queue', `supermesh:worker:${queued.id}:title-2`)
    await waitTurns(queued.id, 2)
    const pinned = await snapshotOf(queued.id)
    assert.equal(pinned.title, '修复 Worker 标题回归')
    assert.deepEqual(pinned.source, { kind: 'user' })
    assert.equal((await titleEvents(queued.id)).length, 1, 'the pinned Worker title must not be overwritten or re-appended')
    assert.equal((await titleRequests(queued.id)).length, 0, 'a new Worker must never issue an official title generation request')

    await runtime.ctx.sessionController.rename({ sessionId: SessionId(queued.id), title: '人工标题' })
    await session.send(queued.id, `${ticketId}: 用户重命名后的消息`, 'queue', `supermesh:worker:${queued.id}:title-3`)
    await waitTurns(queued.id, 3)
    assert.equal((await snapshotOf(queued.id)).title, '人工标题')
    assert.equal((await titleRequests(queued.id)).length, 0)

    const legacyTicket = 'title-legacy-worker'
    await db.ticket.create({ id: legacyTicket, projectId: p.id, channelId: 'github', title: '旧 Worker 标题兼容', description: null, status: 'running', createdAt: now, updatedAt: now, startedAt: now, endedAt: null, paused: 0, prepareError: null })
    const legacyId = 'legacy-worker-title-session'
    const workspace = await session.workspace()
    const legacy = await runtime.ctx.sessionController.create({ sessionId: SessionId(legacyId), workspaceId: workspace.id, agentPreset: 'standard' })
    await runtime.ctx.sessionController.prompt({
      sessionId: legacy.sessionId,
      requestId: 'legacy-title-1',
      mode: 'queue',
      content: [{ type: 'text', text: '旧会话的首条消息' }],
    }, AbortSignal.timeout(15000))
    const legacyTitle = await waitFor(async () => {
      const agent = runtime.ctx.agents.get(SessionId(legacyId))
      const snapshot = agent ? runtime.ctx.sessionTitle.get(agent.session) : undefined
      return snapshot?.source.kind === 'provider' ? snapshot : undefined
    })
    assert.equal(legacyTitle.title, '收到。')
    assert.equal((await titleRequests(legacyId)).length, 1)
    await waitTurns(legacyId, 1)
    await db.insertInto('worker').values({
      id: legacyId,
      ticketId: legacyTicket,
      status: 'ended',
      priority: 'background',
      createdAt: now,
      startedAt: now,
      endedAt: now,
      title: '旧 Worker 标题兼容',
      endedReason: 'completed',
      workspaceDir: p.directory,
      directCheckout: 0,
      reportState: null,
      report: null,
      reportAt: null,
      backgroundUntil: null,
      recoveryNote: null,
      retryAttempts: 0,
      retryAt: null,
    }).execute()
    assert.equal((await session.resolve(legacyId)).role, 'worker')
    await session.send(legacyId, `${legacyTicket}: 重派继续`, 'queue', `supermesh:worker:${legacyId}:redispatch`)
    await waitTurns(legacyId, 2)
    const legacyPinned = await snapshotOf(legacyId)
    assert.equal(legacyPinned.title, '收到。', 'a legacy Worker must keep its existing visible title')
    assert.deepEqual(legacyPinned.source, { kind: 'user' })
    assert.equal((await titleRequests(legacyId)).length, 1, 're-dispatching a legacy Worker must not start another title request')

    const untitledTicket = 'title-legacy-untitled'
    await db.ticket.create({ id: untitledTicket, projectId: p.id, channelId: 'github', title: '旧 Worker 无标题', description: null, status: 'running', createdAt: now, updatedAt: now, startedAt: now, endedAt: null, paused: 0, prepareError: null })
    const untitledId = 'legacy-worker-untitled-session'
    const untitled = await runtime.ctx.sessionController.create({ sessionId: SessionId(untitledId), workspaceId: workspace.id, agentPreset: 'standard' })
    assert.equal(runtime.ctx.sessionTitle.get(runtime.ctx.agents.get(untitled.sessionId).session), undefined)
    const untitledRow = await db.worker.queue(untitledTicket, p.id)
    await db.updateTable('worker').set({ id: untitledId }).where('id', '=', untitledRow.id).execute()
    await session.send(untitledId, `${untitledTicket}: 继续`, 'queue', `supermesh:worker:${untitledId}:redispatch`)
    await waitTurns(untitledId, 1)
    const untitledPinned = await snapshotOf(untitledId)
    assert.equal(untitledPinned.title, '旧 Worker 无标题')
    assert.deepEqual(untitledPinned.source, { kind: 'user' })
    assert.equal((await titleRequests(untitledId)).length, 0)

    await runtime.ctx.sessionPersistence.flush()
    await runtime.close()
    runtime = await start()
    assert.equal(runtime.ctx.agents.list().length, 0)
    const restarted = await snapshotOf(queued.id)
    assert.equal(restarted.title, '人工标题')
    assert.deepEqual(restarted.source, { kind: 'user' })
    assert.equal((await titleRequests(queued.id)).length, 0)
    const restartedLegacy = await snapshotOf(legacyId)
    assert.equal(restartedLegacy.title, '收到。')
    assert.deepEqual(restartedLegacy.source, { kind: 'user' })

    await runtime.ctx.workspaceRegistry.archiveSession(SessionId(queued.id), { stopActivity: true })
    assert.equal(session.isArchived(queued.id), true)
    assert.equal(await session.resolve(queued.id), null)
    await runtime.ctx.workspaceRegistry.unarchiveSession(SessionId(queued.id))
    assert.equal(session.isArchived(queued.id), false)
    const restored = await snapshotOf(queued.id)
    assert.equal(restored.title, '人工标题')
    assert.deepEqual(restored.source, { kind: 'user' })
    assert.equal((await titleRequests(queued.id)).length, 0)
  },
  async workerTitleWorktree() {
    const p = await project('title-worktree-project')
    await initRepository(p.directory)
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    const history = async id => (await session.history(id)).events
    const titleEvents = async id => (await history(id)).filter(event => event.type === 'session/title')
    const titleRequests = async id => (await history(id)).filter(event => event.type === 'session/title-llm-request')
    const ticketId = 'title-worktree-ticket'
    const ticketTitle = 'Worker title in official worktree'
    const userPrompts = async id => (await history(id))
      .filter(event => event.type === 'user/message')
      .flatMap(event => event.data.content.flatMap(part => part.type === 'text' ? [part.text] : []))
      .filter(text => text.startsWith(`${ticketId}:`))
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketTitle, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id, false)
    await workers.reconcile()
    await settle()
    const worker = await db.worker.findById(queued.id)
    assert.ok(worker)
    const repo = await primaryRepoOf(ticketId)
    assert.ok(repo?.worktreePath)
    assert.equal(worker.workspaceDir, repo.worktreePath, 'the worker must run inside its official worktree')
    assert.equal(repo.worktreePath.replaceAll('\\', '/').startsWith(`${p.directory.replaceAll('\\', '/')}/.agents/worktrees/`), true, 'the title fix must not fall back to the legacy plugin workspace layout')
    const agent = await session.activate(worker.id)
    const workspace = runtime.ctx.workspaceRegistry.get(p.workspaceId)
    assert.ok(workspace)
    assert.equal(agent.session.header.cwd, workspacePath(workspace), 'the pinned Worker keeps its repository workspace membership')
    assert.equal(runtime.ctx.workingDirectory.get(agent.session), repo.worktreePath)
    assert.deepEqual(runtime.ctx.workspaceRegistry.list().filter(item => item.sessionIds.includes(SessionId(worker.id))).map(item => item.id), [p.workspaceId])
    const worktreeCreated = (await history(worker.id)).filter(event => event.type === 'plugin:worktree/created')
    assert.equal(worktreeCreated.length, 1, 'the official worktree creation must remain recorded')
    assert.equal(worktreeCreated[0].data.path, repo.worktreePath)
    const firstPrompts = await userPrompts(worker.id)
    assert.equal(firstPrompts.length, 1, 'dispatch must deliver one runnable Worker prompt')
    assert.match(firstPrompts[0], /执行配置：/, 'the first dispatch must deliver the full instructions')
    const initial = runtime.ctx.sessionTitle.get(agent.session)
    assert.ok(initial)
    assert.equal(initial.title, ticketTitle)
    assert.deepEqual(initial.source, { kind: 'user' })
    assert.equal((await titleEvents(worker.id)).length, 1)
    assert.equal((await titleRequests(worker.id)).length, 0, 'a Worker created through official dispatch must not issue title generation requests')

    await runtime.ctx.sessionController.rename({ sessionId: SessionId(worker.id), title: '人工标题' })
    await db.worker.end(worker.id, 'completed', now)
    const requeued = await db.worker.queue(ticketId, p.id, false)
    assert.equal(requeued.id, worker.id, 'redispatch must reuse the ended Worker and its workspace')
    await workers.reconcile()
    await settle()
    const redispatched = await db.worker.findById(worker.id)
    assert.equal(redispatched?.workspaceDir, repo.worktreePath, 'redispatch must keep the same official worktree')
    assert.equal((await userPrompts(worker.id)).length, 2, 'redispatch must run the Worker exactly once more in the same worktree')
    const after = await session.activate(worker.id)
    const finalTitle = runtime.ctx.sessionTitle.get(after.session)
    assert.ok(finalTitle)
    assert.equal(finalTitle.title, '人工标题', 'redispatch must preserve the Worker title')
    assert.deepEqual(finalTitle.source, { kind: 'user' })
    assert.equal((await titleEvents(worker.id)).filter(event => event.data.title === ticketTitle).length, 1)
    assert.equal((await titleRequests(worker.id)).length, 0, 'redispatched Worker must not issue title generation requests')
  },
  async workerEnd() {
    const p = await project('worker-end-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const { worker: workers } = await import('@/service/worker.ts')
    const ticketId = 'worker-end-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '票已结束的 Worker', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id)
    await db.worker.start(queued.id, now)
    await db.ticket.update(ticketId, { status: 'done', endedAt: now, updatedAt: now })
    await workers.reconcile()
    assert.equal((await db.worker.findById(queued.id)).status, 'ended', '票进终态后它还在 running 的 Worker 必须被结束')
    assert.equal((await db.worker.findById(queued.id)).endedReason, 'stopped')
    assert.equal((await db.worker.listRunning()).length, 0)
  },
  async ticketArchive() {
    const p = await project('archive-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const { setting } = await import('@/service/setting.ts')
    const { closeThread } = await import('@/channel/_shared/thread.ts')
    const archived = () => runtime.ctx.workspaceRegistry.archivedSessionIds
    const ticketWithWorker = async (id) => {
      await db.ticket.create({ id, projectId: p.id, channelId: 'github', title: id, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
      const worker = await db.worker.queue(id, p.id)
      await session.create('worker', { sessionId: worker.id, ticketId: id, projectId: p.id, directory: p.directory })
      await db.worker.start(worker.id, now)
      return worker
    }

    const offWorker = await ticketWithWorker('archive-off-ticket')
    await db.worker.end(offWorker.id, 'completed', now)
    await workers.archiveSessions('archive-off-ticket')
    assert.equal(archived().includes(offWorker.id), false, 'autoArchiveWorkers 关闭时票结单不得归档 Worker 会话')

    await setting.save({ autoArchiveWorkers: true })

    // Worker 先结束、票后结单：结单那一刻归档票名下已结束的 Worker 会话。
    const mergedWorker = await ticketWithWorker('archive-merged-ticket')
    await db.ticketRepository.attachMany('archive-merged-ticket', [p.repositoryId], now)
    await db.ticketRepository.setPullRequest('archive-merged-ticket', p.repositoryId, 'https://github.com/example/archive-project/pull/6', 'merged', null, now)
    await workers.reconcile()
    assert.equal((await db.ticket.findById('archive-merged-ticket')).status, 'done')
    assert.equal(archived().includes(mergedWorker.id), true, '票进终态后它名下已结束的 Worker 会话必须被归档')
    assert.equal(await session.resolve(mergedWorker.id), null, '归档后的 Worker 会话不再可解析')
    await workers.archiveSessions('archive-merged-ticket')
    assert.equal(archived().filter(id => id === mergedWorker.id).length, 1, '重复结单不得重复归档')

    // 票先结单、Worker 后结束：收尾时同样要归档。
    const lateWorker = await ticketWithWorker('archive-late-ticket')
    await db.ticket.update('archive-late-ticket', { status: 'done', endedAt: now, updatedAt: now })
    await workers.reconcile()
    assert.equal((await db.worker.findById(lateWorker.id)).status, 'ended')
    assert.equal(archived().includes(lateWorker.id), true, '票已终态时结束的 Worker 会话同样要归档')

    // PR 合并结单走 closeThread：同样要归档。
    const pullWorker = await ticketWithWorker('archive-pull-ticket')
    await db.worker.end(pullWorker.id, 'completed', now)
    const url = 'https://github.com/example/archive-project/pull/7'
    const threadId = 'github:archive-project:7'
    await db.thread.record({ id: threadId, channelId: 'github', refId: 'archive-project:7', kind: 'pull', title: 'Archive pull request', url, createdAt: now, updatedAt: now, projectId: p.id, triage: 'claimed', triagedAt: now })
    await db.ticketThread.link('archive-pull-ticket', threadId, now)
    await db.ticketRepository.attachMany('archive-pull-ticket', [p.repositoryId], now)
    await db.ticketRepository.setPullRequest('archive-pull-ticket', p.repositoryId, url, 'merged', null, now)
    await closeThread({ channel: 'github', projectId: p.id, thread: (await db.thread.findById(threadId)), outcome: 'merged', at: now, closeIssue: async () => {} })
    assert.equal((await db.ticket.findById('archive-pull-ticket')).status, 'done')
    assert.equal(archived().includes(pullWorker.id), true, 'PR 合并结单同样要归档票名下的 Worker 会话')
  },
  async workerArchiveSweep() {
    const { randomUUID } = await import('node:crypto')
    const { createUserMessage } = await import('@deepseek-ai/dsh-llm')
    const { setting } = await import('@/service/setting.ts')
    const p = await project('worker-archive-sweep-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await setting.save({ autoArchiveWorkers: true })
    const runReady = async (ticketId, extras = []) => {
      await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
      const worker = await db.worker.queue(ticketId, p.id)
      await session.create('worker', { sessionId: worker.id, ticketId, projectId: p.id, directory: p.directory })
      await db.worker.start(worker.id, now)
      await db.ticket.start(ticketId, now, now)
      const agent = await session.activate(worker.id)
      for (const message of extras)
        agent.session.append('user/message', message, { surfaceOp: 'append' })
      const held = runtime.holdPreStep()
      await session.send(worker.id, `${ticketId}: 执行这张票`, 'queue', `supermesh:worker:${worker.id}:archive`)
      await held.entered
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `archive-report-${ticketId}`, name: 'report', arguments: JSON.stringify({ state: 'ready', summary: '完成' }) }],
        signal: AbortSignal.timeout(15000),
        agent: runtime.ctx.agents.get(SessionId(worker.id)),
      })
      assert.equal(outcome.results[0].result.isError, false, 'worker report must be recorded')
      held.release()
      await settle()
      await waitFor(async () => (await db.inbox.listByTicket(ticketId)).some(row => row.id.startsWith(`supermesh:settlement:${worker.id}:`)))
      return worker
    }

    const autoWorker = await runReady('archive-auto-ready', [
      createUserMessage({ content: [{ type: 'text', text: '继续' }], source: { kind: 'plugin:dsh-client-auto-continue' } }),
    ])
    assert.equal((await db.ticket.findById('archive-auto-ready')).status, 'ready')
    assert.equal((await db.worker.findById(autoWorker.id)).status, 'ended')
    assert.equal(session.isArchived(autoWorker.id), true, 'a dedicated ready worker must archive automatically, ignoring auto-continue plugin prompts')

    const humanWorker = await runReady('archive-human-ready', [
      createUserMessage({ content: [{ type: 'text', text: '解决冲突' }], source: { kind: 'user', rpcId: randomUUID(), clientTimeZone: 'Asia/Shanghai' } }),
    ])
    assert.equal((await db.ticket.findById('archive-human-ready')).status, 'ready')
    assert.equal(session.isArchived(humanWorker.id), false, 'a human-used worker stays available while the ticket is open')
    await db.ticket.finish('archive-human-ready', 'done', now, now)
    await workers.reconcile()
    assert.equal(session.isArchived(humanWorker.id), true, 'closing the ticket archives its ended worker through compensation')
    assert.equal(await session.resolve(humanWorker.id), null)

    const missingTicket = 'archive-missing-session'
    await db.ticket.create({ id: missingTicket, projectId: p.id, channelId: 'github', title: missingTicket, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const missingWorker = await db.worker.queue(missingTicket, p.id)
    await db.worker.start(missingWorker.id, now)
    await db.worker.end(missingWorker.id, 'completed', now)
    await db.ticket.finish(missingTicket, 'done', now, now)
    await workers.reconcile()
    assert.equal(session.isArchived(missingWorker.id), false)
    assert.equal((await db.worker.findById(missingWorker.id)).status, 'ended')

    const stoppedTicket = 'archive-stopped-open'
    await db.ticket.create({ id: stoppedTicket, projectId: p.id, channelId: 'github', title: stoppedTicket, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const stoppedWorker = await db.worker.queue(stoppedTicket, p.id)
    await session.create('worker', { sessionId: stoppedWorker.id, ticketId: stoppedTicket, projectId: p.id, directory: p.directory })
    await db.worker.start(stoppedWorker.id, now)
    await db.ticket.start(stoppedTicket, now, now)
    await db.worker.end(stoppedWorker.id, 'stopped', now)
    await workers.archiveSessions(stoppedTicket)
    assert.equal(session.isArchived(stoppedWorker.id), false, 'a stopped worker on an open ticket stays visible for inspection')
  },
  async threadIssueClose() {
    const p = await project('thread-issue-close-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const { closeThread } = await import('@/channel/_shared/thread.ts')
    const repo = `example/thread-issue-close-${p.id}`
    const thread = (number, kind) => ({
      id: `github:${repo}:${number}`,
      channelId: 'github',
      projectId: p.id,
      refId: `${repo}:${number}`,
      kind,
      title: `${kind} ${number}`,
      url: `https://github.com/${repo}/${kind === 'pull' ? 'pull' : 'issues'}/${number}`,
      createdAt: now,
      updatedAt: now,
      triage: 'claimed',
      triagedAt: now,
    })
    const digest = thread(1352, 'issue')
    const delivery = thread(120, 'issue')
    const context = thread(121, 'issue')
    const blocked = thread(122, 'issue')
    const pull = thread(7, 'pull')
    for (const row of [digest, delivery, context, blocked, pull])
      await db.thread.record(row)
    for (const [id, prUrl] of [['T-close-1', pull.url], ['T-close-2', null]]) {
      await db.ticket.create({ id, projectId: p.id, channelId: 'github', title: id, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
      if (prUrl) {
        await db.ticketRepository.attachMany(id, [p.repositoryId], now)
        await db.ticketRepository.setPullRequest(id, p.repositoryId, prUrl, 'open', null, now)
      }
    }
    const later = new Date(Date.now() + 5000).toISOString()
    await db.ticketThread.link('T-close-1', digest.id, now, 'source')
    await db.ticketThread.link('T-close-1', delivery.id, later, 'followed')
    await db.ticketThread.link('T-close-1', context.id, later, 'context')
    await db.ticketThread.link('T-close-1', blocked.id, later, 'followed')
    await db.ticketThread.link('T-close-1', pull.id, later, 'followed')
    await db.ticketThread.link('T-close-2', digest.id, now, 'source')
    await db.ticketThread.link('T-close-2', blocked.id, later, 'followed')
    const closed = []
    await closeThread({ channel: 'github', projectId: p.id, thread: pull, outcome: 'merged', at: later, closeIssue: async (url) => {
      closed.push(url)
    } })
    assert.deepEqual(closed, [delivery.url])
    assert.equal((await db.ticket.findById('T-close-1')).status, 'done')
    assert.equal((await db.ticket.findById('T-close-2')).status, 'queued')
  },
  async workerRedispatch() {
    const p = await project('redispatch-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    const ticketId = 'redispatch-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '重派工必须真的送达', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id)
    // 预先建好会话且不填 worktree：派工复用这个会话，并补建它缺的工作树。
    await session.create('worker', { sessionId: queued.id, ticketId, projectId: p.id, directory: p.directory })
    const dispatches = () => dispatchPrompts(queued.id, ticketId)
    await workers.reconcile()
    await settle()
    const initial = await dispatches()
    assert.equal(initial.length, 1, 'the first dispatch must reach the worker session')
    assert.match(initial[0], /执行配置：/, 'the first dispatch carries the full instructions')
    // worker 结束、票保持 running 之后不能自动重开：拿同一份 prompt 反复重派就是线上那个死循环。
    assert.equal((await db.worker.findById(queued.id)).status, 'ended')
    assert.equal((await db.ticket.findById(ticketId)).status, 'running')
    await workers.rescue()
    await workers.reconcile()
    await settle()
    assert.equal((await dispatches()).length, 1, 'an idle ticket whose worker already ran must not be re-dispatched automatically')
    // 编排显式重派（retry_ticket / dispatch_worker 走同一条 queue）必须真的送达，不能被 requestId 去重吞掉。
    await db.worker.queue(ticketId, p.id)
    await workers.reconcile()
    await waitFor(async () => (await dispatches()).length === 2)
    const redispatched = await dispatches()
    assert.equal(redispatched.length, 2, 'an explicit re-queue must land a second prompt instead of being deduplicated by its request id')
    assert.match(redispatched[1], /恢复继续/, 'a re-dispatch must send a continuation note')
    assert.doesNotMatch(redispatched[1], /执行配置：/, 'a re-dispatch must not paste the full dispatch prompt into the same session again')
  },
  async workerTransientRetry() {
    const p = await project('transient-retry-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    const ticketId = 'retry-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '瞬时故障自动重试', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: queued.id, ticketId, projectId: p.id, directory: p.directory })
    const initial = runtime.holdPreStep()
    await workers.reconcile()
    await initial.entered
    const running = await db.worker.findById(queued.id)
    const runningRepo = await primaryRepoOf(ticketId)
    assert.equal(running.status, 'running')
    assert.equal(typeof runningRepo?.branch, 'string')
    assert.equal(typeof runningRepo?.worktreePath, 'string')
    initial.release()
    await settle()
    await waitFor(async () => (await db.worker.findById(queued.id))?.status === 'ended')

    const requeued = await db.worker.queue(ticketId, p.id)
    assert.equal(requeued.id, queued.id)
    await db.worker.start(requeued.id, now)
    await db.ticket.start(ticketId, now, now)
    const due = new Date(Date.now() - 1000).toISOString()
    const future = new Date(Date.now() + 60_000).toISOString()
    await db.worker.scheduleRetry(requeued.id, 1, future)
    await workers.reconcileRetries()
    assert.equal(runtime.proposals.filter(item => item.id === requeued.id).length, 1, '未到期的重试不得提前投递')
    assert.equal((await db.worker.findById(requeued.id)).retryAt, future)

    await db.worker.scheduleRetry(requeued.id, 1, due)
    const held = runtime.holdPreStep()
    await workers.reconcileRetries()
    await held.entered
    const { events } = await session.history(requeued.id)
    const retryMessages = events.flatMap(event => event.type === 'user/message'
      ? [event.data]
      : event.type === 'agent/inbox/spliced' ? event.data.inserted : [])
      .filter(message => message.source.kind === 'user' && 'rpcId' in message.source && message.source.rpcId.startsWith('supermesh:retry:'))
    assert.equal(retryMessages.length, 1, '到期重试必须把续跑提示投进原会话一次')
    assert.match(retryMessages[0].content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n'), /恢复继续/)
    const retried = await db.worker.findById(requeued.id)
    const retriedRepo = await primaryRepoOf(ticketId)
    assert.equal(retried.status, 'running')
    assert.equal(retried.retryAttempts, 1)
    assert.equal(retried.retryAt, null)
    assert.equal(retriedRepo?.branch, runningRepo.branch)
    assert.equal(retriedRepo?.worktreePath, runningRepo.worktreePath)
    const retriedAgent = await session.activate(requeued.id)
    assert.equal(runtime.ctx.workingDirectory.get(retriedAgent.session), running.workspaceDir, '重试必须复用原工单工作区')
    assert.equal((await db.ticket.findById(ticketId)).status, 'running')
    assert.equal((await db.inbox.listByTicket(ticketId)).some(row => row.id.startsWith(`supermesh:settlement:${requeued.id}:`) && row.title.includes('failed')), false, '自动重试期间不得产生失败结算')
    held.release()
    await settle()
    await waitFor(async () => (await db.worker.findById(requeued.id))?.status === 'ended')
    const settled = await db.worker.findById(requeued.id)
    assert.equal(settled.status, 'ended')
    assert.equal(settled.endedReason, 'idle')
    assert.equal(settled.reportState, null)
    assert.equal(settled.retryAttempts, 0, '成功结束后重试次数归零')
    const successMail = await waitFor(async () => (await db.inbox.listByTicket(ticketId)).filter(row => row.id.startsWith(`supermesh:settlement:${requeued.id}:`)).at(-1))
    assert.match(successMail?.title ?? '', new RegExp(`^Worker ${ticketId} ended its turn without reporting\\.`))
    assert.equal(successMail?.message.includes('failed before it finished'), false)

    const again = await db.worker.queue(ticketId, p.id)
    await db.worker.start(again.id, now)
    await db.ticket.start(ticketId, now, now)
    await db.worker.scheduleRetry(again.id, 3, due)
    const third = runtime.holdPreStep()
    await workers.reconcileRetries()
    await third.entered
    const thirdRetry = await db.worker.findById(again.id)
    assert.equal(thirdRetry.status, 'running')
    assert.equal(thirdRetry.retryAttempts, 3, '第三次重试到期仍须投递')
    assert.equal(thirdRetry.retryAt, null)
    const thirdMessages = (await session.history(again.id)).events.flatMap(event => event.type === 'user/message'
      ? [event.data]
      : event.type === 'agent/inbox/spliced' ? event.data.inserted : []).filter(message => message.source.kind === 'user' && 'rpcId' in message.source && message.source.rpcId.startsWith(`supermesh:retry:${again.id}:3:`))
    assert.equal(thirdMessages.length, 1, '第三次退避到期必须投递续跑提示一次')
    third.release()
    await settle()
    await waitFor(async () => (await db.worker.findById(again.id))?.status === 'ended')
    const thirdSettled = await db.worker.findById(again.id)
    assert.equal(thirdSettled.endedReason, 'idle')
    assert.equal(thirdSettled.retryAttempts, 0, '第三次重试成功同样归零')

    const pausedTicket = 'retry-paused-ticket'
    await db.ticket.create({ id: pausedTicket, projectId: p.id, channelId: 'github', title: '暂停取消自动重试', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const pausedWorker = await db.worker.queue(pausedTicket, p.id)
    await db.worker.start(pausedWorker.id, now)
    await db.ticket.start(pausedTicket, now, now)
    await db.worker.scheduleRetry(pausedWorker.id, 1, due)
    await db.ticket.setPaused(pausedTicket, true, now)
    await workers.cancelPendingRetry(pausedTicket)
    const stopped = await db.worker.findById(pausedWorker.id)
    assert.equal(stopped.status, 'ended')
    assert.equal(stopped.endedReason, 'stopped')
    assert.equal(stopped.retryAt, null)
    assert.equal((await db.ticket.findById(pausedTicket)).status, 'running')
    assert.equal(runtime.proposals.filter(item => item.id === pausedWorker.id).length, 0, '暂停后不得再投递自动重试')
    await workers.reconcileRetries()
    await settle()
    assert.equal((await db.worker.findById(pausedWorker.id)).status, 'ended')
    assert.equal(runtime.proposals.filter(item => item.id === pausedWorker.id).length, 0, '暂停解除后也不得复活旧重试')
  },
  async workerTransientFailureRetry() {
    const p = await project('transient-failure-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    const createTicket = async (ticketId, title) => {
      await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
      const queued = await db.worker.queue(ticketId, p.id)
      await session.create('worker', { sessionId: queued.id, ticketId, projectId: p.id, directory: p.directory })
      return queued
    }
    const retryMessages = async (id) => {
      const { events } = await session.history(id)
      const messages = new Map()
      for (const event of events) {
        const list = event.type === 'user/message'
          ? [event.data]
          : event.type === 'agent/inbox/spliced' ? event.data.inserted : []
        for (const message of list) {
          if (message.source.kind === 'user' && 'rpcId' in message.source && message.source.rpcId.startsWith(`supermesh:retry:${id}:`))
            messages.set(message.id, message)
        }
      }
      return [...messages.values()]
    }
    const errorEvents = async id => (await session.history(id)).events.filter(event => event.type === 'turn/end' && event.data.reason.kind === 'error')

    const recoveredTicket = 'transient-recovered-ticket'
    const recovered = await createTicket(recoveredTicket, '瞬时错误后自动恢复')
    runtime.failModelRequests(recovered.id, 1, new LlmError('provider temporarily unavailable', 'SERVER', { status: 503 }))
    await workers.reconcile()
    const scheduled = await waitFor(async () => {
      const current = await db.worker.findById(recovered.id)
      return current?.retryAt ? current : undefined
    })
    assert.equal(scheduled.status, 'running')
    assert.equal(scheduled.retryAttempts, 1)
    const scheduledRepo = await primaryRepoOf(recoveredTicket)
    assert.equal((await db.ticket.findById(recoveredTicket)).status, 'running')
    assert.equal((await db.inbox.listByTicket(recoveredTicket)).some(row => row.id.startsWith(`supermesh:settlement:${recovered.id}:`)), false, '自动退避期间不得产生失败结算')
    const firstError = await errorEvents(recovered.id)
    assert.equal(firstError.length, 1)
    assert.equal(firstError[0].data.reason.error.code, 'SERVER')
    assert.equal(firstError[0].data.reason.error.status, 503)
    const firstDelay = Date.parse(scheduled.retryAt) - firstError[0].time
    assert.ok(firstDelay >= 1000 && firstDelay < 4000, `首次退避时间异常: ${firstDelay}`)
    await waitFor(() => Date.now() >= Date.parse(scheduled.retryAt))
    await workers.reconcileRetries()
    const completed = await waitFor(async () => {
      const current = await db.worker.findById(recovered.id)
      return current?.status === 'ended' ? current : undefined
    })
    assert.equal(completed.endedReason, 'idle')
    assert.equal(completed.retryAttempts, 0, '重试成功恢复后归零')
    assert.equal(completed.retryAt, null)
    const completedRepo = await primaryRepoOf(recoveredTicket)
    assert.equal(completedRepo?.branch, scheduledRepo?.branch)
    assert.equal(completedRepo?.worktreePath, scheduledRepo?.worktreePath)
    const recoveredMessages = await retryMessages(recovered.id)
    assert.equal(recoveredMessages.length, 1, '一次瞬时错误只触发一次自动重试')
    assert.match(recoveredMessages[0].content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n'), /恢复继续/)
    assert.equal((await db.inbox.listByTicket(recoveredTicket)).some(row => row.id.startsWith(`supermesh:settlement:${recovered.id}:`) && row.title.includes('failed')), false, '恢复成功不得出现失败结算')
    const successMail = await waitFor(async () => (await db.inbox.listByTicket(recoveredTicket)).filter(row => row.id.startsWith(`supermesh:settlement:${recovered.id}:`)).at(-1))
    assert.match(successMail?.title ?? '', new RegExp(`^Worker ${recoveredTicket} ended its turn without reporting\\.`))
    assert.equal(successMail?.message.includes('failed before it finished'), false)

    const exhaustedTicket = 'transient-exhausted-ticket'
    const exhausted = await createTicket(exhaustedTicket, '连续瞬时错误耗尽自动重试')
    runtime.failModelRequests(exhausted.id, 4, new LlmError('gateway timed out', 'TIMEOUT', { status: 504 }))
    await workers.reconcile()
    const expectedDelays = [1000, 2000, 4000]
    for (const [index, delay] of expectedDelays.entries()) {
      const attempt = index + 1
      const pending = await waitFor(async () => {
        const current = await db.worker.findById(exhausted.id)
        return current?.retryAt && current.retryAttempts === attempt ? current : undefined
      })
      assert.equal(pending.status, 'running')
      assert.equal((await db.ticket.findById(exhaustedTicket)).status, 'running')
      assert.equal((await db.inbox.listByTicket(exhaustedTicket)).some(row => row.id.startsWith(`supermesh:settlement:${exhausted.id}:`)), false, `第 ${attempt} 次退避前不得失败结算`)
      const errors = await errorEvents(exhausted.id)
      assert.equal(errors.length, attempt, `第 ${attempt} 次退避前应恰好经历 ${attempt} 次瞬时失败`)
      const backoff = Date.parse(pending.retryAt) - errors.at(-1).time
      assert.ok(backoff >= delay && backoff < delay + 4000, `第 ${attempt} 次退避时间异常: ${backoff}`)
      await waitFor(() => Date.now() >= Date.parse(pending.retryAt))
      await workers.reconcileRetries()
      await waitFor(async () => {
        const current = await db.worker.findById(exhausted.id)
        if (attempt < 3)
          return current?.retryAttempts === attempt + 1 && current.retryAt ? current : undefined
        return current?.status === 'ended' ? current : undefined
      })
    }
    const failed = await db.worker.findById(exhausted.id)
    assert.equal(failed.status, 'ended')
    assert.equal(failed.endedReason, 'failed')
    assert.equal(failed.retryAttempts, 3)
    assert.equal(failed.retryAt, null)
    assert.equal((await db.ticket.findById(exhaustedTicket)).status, 'running')
    assert.equal((await retryMessages(exhausted.id)).length, 3, '首次失败后必须恰好自动重试三次')
    const failureMail = await waitFor(async () => (await db.inbox.listByTicket(exhaustedTicket)).find(row => row.id.startsWith(`supermesh:settlement:${exhausted.id}:`) && row.title.includes('failed')))
    assert.match(failureMail?.message ?? '', /failed before it finished/)
    await workers.reconcileRetries()
    await settle()
    assert.equal((await db.worker.findById(exhausted.id)).status, 'ended')
    assert.equal((await db.worker.findById(exhausted.id)).retryAt, null)
    assert.equal((await retryMessages(exhausted.id)).length, 3, '耗尽后不得继续自动尝试')

    const retriedOutcome = await runtime.ctx.tools.execute({ agent: manager, signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: 'retry-after-exhaustion', name: 'retry_ticket', arguments: JSON.stringify({ ticketId: exhaustedTicket }) }] })
    assert.equal(retriedOutcome.results[0].result.isError, false, JSON.stringify(retriedOutcome.results[0].result))
    await settle()
    const manuallyRetried = await waitFor(async () => {
      const current = await db.worker.findById(exhausted.id)
      return current?.status === 'ended' && current.endedReason === 'idle' ? current : undefined
    })
    assert.equal(manuallyRetried.retryAttempts, 0, '手动重试重新计数')
    assert.equal(manuallyRetried.retryAt, null)

    const rejectedTicket = 'transient-rejected-ticket'
    const rejected = await createTicket(rejectedTicket, '四百错误不自动重试')
    runtime.failModelRequests(rejected.id, 1, new LlmError('bad request', 'INVALID_REQUEST', { status: 400 }))
    await workers.reconcile()
    const rejectedWorker = await waitFor(async () => {
      const current = await db.worker.findById(rejected.id)
      return current?.status === 'ended' ? current : undefined
    })
    assert.equal(rejectedWorker.endedReason, 'failed')
    assert.equal(rejectedWorker.retryAttempts, 0)
    assert.equal(rejectedWorker.retryAt, null)
    assert.equal((await retryMessages(rejected.id)).length, 0, '四百错误不得自动重试')
    assert.equal((await errorEvents(rejected.id))[0].data.reason.error.code, 'INVALID_REQUEST')
    assert.equal((await errorEvents(rejected.id))[0].data.reason.error.status, 400)
    const rejectedMail = await waitFor(async () => (await db.inbox.listByTicket(rejectedTicket)).find(row => row.id.startsWith(`supermesh:settlement:${rejected.id}:`) && row.title.includes('failed')))
    assert.match(rejectedMail?.message ?? '', /failed before it finished/)

    const restartTicket = 'transient-restart-ticket'
    const restarting = await createTicket(restartTicket, '重启保留退避状态')
    runtime.failModelRequests(restarting.id, 1, new LlmError('provider temporarily unavailable', 'SERVER', { status: 503, providerRetryAfterMs: 6000 }))
    await workers.reconcile()
    const beforeRestart = await waitFor(async () => {
      const current = await db.worker.findById(restarting.id)
      return current?.retryAt ? current : undefined
    })
    assert.equal(beforeRestart.retryAttempts, 1)
    const beforeRestartRepo = await primaryRepoOf(restartTicket)
    assert.ok(Date.parse(beforeRestart.retryAt) - Date.now() > 0, '重启前退避时间应尚未到期')
    await runtime.close()
    runtime = await start()
    await workers.recover()
    const afterRestart = await db.worker.findById(restarting.id)
    assert.equal(afterRestart.status, 'running')
    assert.equal(afterRestart.retryAttempts, 1, '重启后保留已消耗的重试次数')
    assert.equal(afterRestart.retryAt, beforeRestart.retryAt, '重启后保留原退避时间')
    if (Date.parse(afterRestart.retryAt) > Date.now()) {
      await workers.reconcileRetries()
      assert.equal((await retryMessages(restarting.id)).length, 0, '重启后未到期不得提前投递')
    }
    await waitFor(() => Date.now() >= Date.parse(beforeRestart.retryAt))
    await workers.reconcileRetries()
    const restartedCompleted = await waitFor(async () => {
      const current = await db.worker.findById(restarting.id)
      return current?.status === 'ended' ? current : undefined
    })
    assert.equal(restartedCompleted.endedReason, 'idle')
    assert.equal(restartedCompleted.retryAttempts, 0)
    assert.equal(restartedCompleted.retryAt, null)
    const restartedRepo = await primaryRepoOf(restartTicket)
    assert.equal(restartedRepo?.branch, beforeRestartRepo?.branch)
    assert.equal(restartedRepo?.worktreePath, beforeRestartRepo?.worktreePath)
    const restartMessages = await retryMessages(restarting.id)
    assert.equal(restartMessages.length, 1, '重启后保留的退避到期必须投递续跑提示一次')
    assert.match(restartMessages[0].content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n'), /恢复继续/)
  },
  async workerNonRetryableFailure() {
    const p = await project('non-retryable-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    await session.create('manager', { projectId: p.id })
    const ticketId = 'non-retryable-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '不可恢复错误直接失败', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: queued.id, ticketId, projectId: p.id, directory: p.directory })
    await workers.reconcile()
    await waitFor(async () => (await db.worker.findById(queued.id))?.status === 'ended')
    const failed = await db.worker.findById(queued.id)
    assert.equal(failed.endedReason, 'failed')
    assert.equal(failed.retryAttempts, 0)
    assert.equal(failed.retryAt, null)
    assert.equal((await db.ticket.findById(ticketId)).status, 'running')
    const { events } = await session.history(queued.id)
    const end = events.findLast(event => event.type === 'turn/end')
    assert.equal(end?.data.reason.kind, 'error')
    assert.equal(end.data.reason.error.code, 'NO_ADAPTER')
    const failureMail = await waitFor(async () => (await db.inbox.listByTicket(ticketId)).find(row => row.id.startsWith(`supermesh:settlement:${queued.id}:`)))
    assert.match(failureMail.message, /failed before it finished/)
  },
  async workerRestart(withWorktree = true, legacy = false) {
    const p = await project('restart-project')
    await session.workspace()
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const ticketId = 'restart-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '重启复用执行会话', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id)
    let sessionDirectory = p.directory
    if (withWorktree) {
      // recover 会核对真实 worktree 注册，这里按派工之后的真实形态准备仓库与分支。
      const branch = 'dsh/restart-ticket'
      await initRepository(p.directory)
      await git('git', ['remote', 'add', 'origin', 'https://github.com/example/restart-project.git'], { cwd: p.directory })
      await db.ticketRepository.attachMany(ticketId, [p.repositoryId])
      const prepared = await worktree.prepareTicketWorkspace(
        ticketId,
        [{ repositoryId: p.repositoryId, directory: p.directory, slug: p.id }],
        { branch },
      )
      sessionDirectory = prepared.workspaceDir
      await db.ticket.setWorkspaceDir(ticketId, prepared.workspaceDir, now)
      await db.ticketRepository.setWorktree(ticketId, p.repositoryId, {
        worktreePath: prepared.entries[0].worktreePath,
        branch: prepared.entries[0].branch,
        baseBranch: prepared.entries[0].baseBranch,
      }, now)
      await db.worker.update(queued.id, {
        workspaceDir: prepared.workspaceDir,
      })
    }
    await session.create('worker', { sessionId: queued.id, ticketId, projectId: p.id, directory: sessionDirectory })
    await db.worker.start(queued.id, now)
    await db.ticket.start(ticketId, now, now)
    const expectedIds = workspaceIds()
    const before = await db.worker.findById(queued.id)
    const beforeRepo = await primaryRepoOf(ticketId)
    const active = runtime.holdPreStep()
    try {
      await session.send(queued.id, `${ticketId}: 执行这张票`, 'queue', `supermesh:worker:${queued.id}:restart:prompt`)
      await active.entered
      await db.worker.reportProgress(queued.id, 'ready', '正在核对现场')
      await runtime.disposeLoop()
    }
    finally {
      active.release()
    }
    const dispatched = await session.history(queued.id)
    assert.equal(dispatched.events.some(event => event.type === 'turn/start'), true, 'the worker session must have run a turn before the restart')
    assert.deepEqual(dispatched.events.findLast(event => event.type === 'turn/end').data.reason, { kind: 'aborted', reason: { kind: 'disposed' } })
    assert.equal((await db.worker.findById(queued.id)).status, 'running', '宿主卸载不能结算进行中的 Worker')
    assert.equal((await db.ticket.findById(ticketId)).status, 'running')

    // 应用退出：会话日志与 worker 记录留在盘上，Agent 随进程消失。
    await runtime.close()
    if (legacy) {
      runtime = await start({ pluginStartup: true, legacyInjection: true })
      const failed = await db.ticket.findById(ticketId)
      assert.equal(failed.prepareError, 'cannot get property "workingDirectory" without inject')
      assert.equal(runtime.proposals.length, 0)
      assert.equal((await db.worker.findById(queued.id)).status, 'running', '新异常处理不得误结束执行')
      // 旧版 catch 在同一时间戳下额外落盘这两笔，随后再冷启正常插件。
      await db.ticket.setOpenStatus(ticketId, 'running', failed.updatedAt)
      await db.ticket.save(ticketId, { prepareError: failed.prepareError })
      await db.worker.end(queued.id, 'failed', failed.updatedAt)
      await runtime.close()
    }
    runtime = await start({ pluginStartup: withWorktree, hold: withWorktree })
    const wake = runtime.wake ?? runtime.holdPreStep()
    try {
      if (!withWorktree)
        await workers.recover()
      assert.equal((await db.ticket.findById(ticketId)).prepareError, null)
      await waitFor(() => runtime.proposals.some(item => item.id === queued.id))
      const recovered = await db.worker.findById(queued.id)
      assert.equal(recovered.status, 'running', '恢复时仍在运行的 Worker 不能被 requeue')
      assert.equal(recovered.endedAt, null)
      assert.equal(recovered.endedReason, null)
      assert.equal(recovered.report, '正在核对现场')
      assert.equal((await db.ticket.findById(ticketId)).status, 'running')
      assert.equal(recovered.startedAt, now, '恢复不得清空派工时间')
      const recoveredRepo = await primaryRepoOf(ticketId)
      assert.equal(recoveredRepo?.worktreePath ?? null, beforeRepo?.worktreePath ?? null)
      assert.equal(recoveredRepo?.branch ?? null, beforeRepo?.branch ?? null)
      assert.equal((await db.worker.listByTicket(ticketId)).length, 1)
      await workers.recover()
      await workers.reconcile()
      assert.equal(runtime.proposals.filter(item => item.id === queued.id).length, 1)
      const agent = runtime.ctx.agents.get(SessionId(queued.id))
      assert.equal(agent.status, 'running')
      assert.equal(session.roleOf(agent), 'worker')
      assert.deepEqual(workspaceIds(), expectedIds)
      if (withWorktree)
        await checkWorkerLocation(p, before, expectedIds)
      for (const [name, args] of [['report', { state: 'ready', summary: '重启后续跑' }], ['ask', { question: '确认下一步？' }]]) {
        const result = await runtime.ctx.tools.execute({ agent, signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: `restart-${name}`, name, arguments: JSON.stringify(args) }] })
        assert.equal(result.results[0].result.isError, false, JSON.stringify(result.results[0].result))
      }
      assert.equal((await db.worker.findById(queued.id)).report, '重启后续跑')
      assert.ok((await db.inbox.listByTicket(ticketId)).some(row => row.kind === 'ask' && row.workerId === queued.id))
    }
    finally {
      wake.release()
    }
    await settle()
    assert.equal(runtime.proposals.filter(item => item.id === queued.id).length, 1)
    const resumed = await session.history(queued.id)
    const delivered = resumed.events.flatMap(event => event.type === 'user/message'
      ? [event.data]
      : event.type === 'agent/inbox/spliced' ? event.data.inserted : [])
      .flatMap(message => message.content.flatMap(part => part.type === 'text' ? [part.text] : []))
    assert.equal(delivered.filter(text => text.startsWith(`${ticketId}:`)).length, 1, '重启不得重复投递原派工指令')
    assert.equal(delivered.filter(text => text.startsWith('运行已恢复。')).length, 1, '恢复提示必须只投递一次并进入原会话')
    assert.equal((await db.worker.listByTicket(ticketId)).length, 1, '整轮恢复之后仍然只有一个 worker 记录')
    assert.equal(resumed.session.id, dispatched.session.id, '恢复必须续在同一个会话 id 上')
  },
  workerRestartWithoutWorktree: () => cases.workerRestart(false),
  workerLegacyRecovery: () => cases.workerRestart(true, true),
  async workerLegacyGuards() {
    const p = await project('legacy-guards')
    await initRepository(p.directory)
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    const branch = 'dsh/legacy'
    const target = join(p.directory, '.agents', 'worktrees', branch)
    await git('git', ['worktree', 'add', '-b', branch, target], { cwd: p.directory })
    const rows = new Map()
    for (const ticketId of ['failed', 'replaced', 'done', 'cancelled', 'paused', 'archived', 'stopped', 'unrelated', 'mismatch', 'manual']) {
      await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, status: 'queued', createdAt: now, updatedAt: now })
      const { id } = await db.worker.queue(ticketId, p.id, false)
      rows.set(ticketId, id)
      if (!['done', 'cancelled'].includes(ticketId)) {
        await db.ticketRepository.attachMany(ticketId, [p.repositoryId], now)
        await db.ticketRepository.setWorktree(ticketId, p.repositoryId, { worktreePath: target, branch }, now)
        await db.worker.update(id, { workspaceDir: target })
      }
      await session.create('worker', { sessionId: id, ticketId, projectId: p.id })
      await db.worker.start(id, now)
      await db.ticket.start(ticketId, now, now)
      const held = runtime.holdPreStep()
      await session.send(id, ticketId, 'queue', `supermesh:worker:${id}:initial`)
      await held.entered
      if (ticketId === 'failed')
        await db.worker.reportProgress(id, 'failed', '真实执行失败')
      if (ticketId === 'stopped') {
        await session.cancel(id)
        await runtime.ctx.agents.get(SessionId(id)).whenIdle()
        held.release()
      }
    }
    await runtime.disposeLoop()
    const failedAt = new Date().toISOString()
    for (const [ticketId, id] of rows) {
      await db.worker.end(id, 'failed', failedAt)
      if (ticketId === 'replaced') {
        const newer = await db.worker.queue(ticketId, p.id, false, true)
        await db.worker.end(newer.id, 'completed', failedAt)
      }
      await db.ticket.setOpenStatus(ticketId, 'running', ticketId === 'mismatch' ? now : failedAt)
      await db.ticket.save(ticketId, { prepareError: ticketId === 'unrelated' ? 'worktree_missing' : 'cannot get property "workingDirectory" without inject' })
    }
    await db.ticket.setPaused('paused', true, failedAt)
    for (const status of ['done', 'cancelled'])
      await db.ticket.finish(status, status, failedAt, failedAt)
    await runtime.ctx.workspaceRegistry.archiveSession(SessionId(rows.get('archived')), { stopActivity: true })
    await runtime.close()
    runtime = await start()
    const id = rows.get('manual')
    const held = runtime.holdPreStep()
    try {
      await session.send(id, '继续', 'queue', 'client:manual')
      await held.entered
      const agent = runtime.ctx.agents.get(SessionId(id))
      const result = await runtime.ctx.tools.execute({ agent, signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: 'report-ended', name: 'report', arguments: JSON.stringify({ state: 'ready', summary: '未授权的继续' }) }] })
      assert.equal(result.results[0].result.isError, true)
      assert.match(JSON.stringify(result.results[0].result), /Worker 已结束/)
      agent.cancel({ kind: 'user' })
      await agent.whenIdle()
    }
    finally {
      held.release()
    }
    await runtime.close()
    runtime = await start()
    await workers.recover()
    assert.deepEqual(runtime.proposals, [])
    for (const [ticketId, workerId] of rows)
      assert.equal((await db.worker.findById(workerId)).status, 'ended', ticketId)
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    const resumed = runtime.holdPreStep()
    try {
      const result = await runtime.ctx.tools.execute({ agent: manager, signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: 'send-original', name: 'send', arguments: JSON.stringify({ workerId: id, text: '继续', mode: 'queue' }) }] })
      assert.equal(result.results[0].result.isError, false, JSON.stringify(result.results[0].result))
      await waitFor(() => runtime.proposals.some(item => item.id === id))
      await workers.recover()
      assert.equal((await db.ticket.findById('manual')).prepareError, null)
      assert.equal((await db.worker.findById(id)).status, 'running')
      assert.equal(runtime.proposals.filter(item => item.id === id).length, 1)
      assert.deepEqual((await db.worker.listByTicket('manual')).map(row => row.id), [id])
    }
    finally {
      resumed.release()
    }
    await settle()
  },
  async workerCrashAfterSend() {
    const p = await project('repeat-project')
    await initRepository(p.directory)
    await git('git', ['remote', 'add', 'origin', 'https://github.com/example/repeat-project.git'], { cwd: p.directory })
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const ticketId = 'repeat-ticket'
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, status: 'queued', createdAt: now, updatedAt: now })
    const { id } = await db.worker.queue(ticketId, p.id, false)
    await workers.reconcile()
    await waitFor(async () => (await db.worker.findById(id)).status === 'ended')
    await settle()
    const held = runtime.holdPreStep()
    const sent = await runtime.ctx.tools.execute({ agent: manager, signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: 'resume-repeated', name: 'send', arguments: JSON.stringify({ workerId: id, text: '继续原工单', mode: 'queue' }) }] })
    assert.equal(sent.results[0].result.isError, false, JSON.stringify(sent.results[0].result))
    await waitFor(() => runtime.proposals.some(item => item.id === id && item.messages.some(message => message.content.some(part => part.text === '继续原工单'))))
    const agent = runtime.ctx.agents.get(SessionId(id))
    runtime.ctx.goals.create(agent, { objective: '继续原工单并核对执行身份' })
    await db.worker.reportProgress(id, 'ready', '核对中')
    const original = await db.worker.findById(id)
    assert.equal(original.status, 'running')
    assert.equal(original.endedReason, null)
    await writeFile('repeat-original.json', JSON.stringify({ original, p, ids: [...workspaceIds()] }))
    held.release()
    runtime.holdPreStep()
    await waitFor(() => runtime.proposals.some(item => item.id === id && item.messages.some(message => message.source.kind === 'goal')))
    await runtime.ctx.sessionPersistence.flush()
    assert.equal((await db.worker.findById(id)).status, 'running', '目标驱动器已进入下一轮，不能提前结算 Worker')
    process.exit(0)
  },
  workerCrashOnRecovery: () => cases.workerRepeatedCrash(true),
  async workerRepeatedCrash(crash = false) {
    const { original, p, ids } = JSON.parse(await readFile('repeat-original.json', 'utf8'))
    const { id, ticketId } = original
    const before = await db.worker.findById(id)
    assert.equal(before.status, 'running', JSON.stringify(before))
    await waitFor(() => runtime.proposals.some(item => item.id === id))
    await workers.recover()
    await workers.reconcileBackground()
    await workers.reconcile()
    assert.deepEqual((await db.worker.listByTicket(ticketId)).map(item => item.id), [id])
    const proposals = runtime.proposals.filter(item => item.id === id)
    assert.equal(proposals.length, 1)
    const messages = proposals[0].messages
    assert.equal(messages.filter(message => message.content.some(part => part.text?.startsWith('运行已恢复。'))).length, 1, JSON.stringify(messages))
    assert.ok(!messages.some(message => message.source.kind === 'goal' && message.source.round > 0))
    const agent = runtime.ctx.agents.get(SessionId(id))
    assert.equal(agent.status, 'running')
    assert.equal(runtime.ctx.goals.get(agent).activation, 'disarmed')
    const history = await session.history(id)
    assert.equal(history.events.filter(event => event.type === 'turn/end' && event.data.reason.kind === 'interrupted').length, crash ? 1 : 2)
    await checkWorkerLocation(p, original, new Set(ids))
    const calls = [['report', { state: 'ready', summary: '已恢复' }]]
    if (!crash)
      calls.push(['ask', { question: '核对结果？' }])
    for (const [name, args] of calls) {
      const result = await runtime.ctx.tools.execute({ agent, signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: `repeat-${name}`, name, arguments: JSON.stringify(args) }] })
      assert.equal(result.results[0].result.isError, false, JSON.stringify(result.results[0].result))
    }
    await runtime.ctx.sessionPersistence.flush()
    if (crash)
      process.exit(0)
    runtime.wake.release()
    await settle()
    assert.equal(runtime.proposals.filter(item => item.id === id).length, 1)
  },
  async workerCrashDuringDispatch() {
    const p = await project('crash-project')
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    const ticketId = 'crash-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, status: 'queued', createdAt: now, updatedAt: now })
    const { id } = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: id, ticketId, projectId: p.id })
    await db.worker.start(id, now)
    await db.ticket.start(ticketId, now, now)
    const held = runtime.holdPreStep()
    await session.send(id, '中断前的原始派工', 'queue', `supermesh:worker:${id}:initial`)
    await held.entered
    await runtime.ctx.sessionPersistence.flush()
    // 独立子进程在第一步认领输入后退出，不走 dispose，保留真实的未闭合日志。
    process.exit(0)
  },
  async workerCrashRecovery() {
    const [original] = await db.worker.listByTicket('crash-ticket')
    assert.equal(original.status, 'running')
    const held = runtime.holdPreStep()
    try {
      await workers.recover()
      await waitFor(() => runtime.proposals.some(item => item.id === original.id))
      await workers.recover()
      assert.equal((await db.worker.findById(original.id)).status, 'running')
      const history = await session.history(original.id)
      assert.ok(history.events.some(event => event.type === 'turn/end' && event.data.reason.kind === 'interrupted'))
      const texts = runtime.proposals[0].messages.flatMap(message => message.content.map(part => part.text))
      assert.equal(texts.filter(text => text === '中断前的原始派工').length, 1)
      assert.equal(texts.filter(text => text.startsWith('运行已恢复。')).length, 1)
    }
    finally {
      held.release()
    }
    await settle()
    assert.deepEqual(runtime.proposals.map(item => item.id), [original.id])
  },
  async workerRestartGuards() {
    const p = await project('restart-guards')
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    const ids = new Map()
    for (const ticketId of ['cancelled', 'ended', 'paused', 'archived', 'user-stop', 'manager-stop', 'asking']) {
      await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, status: 'queued', createdAt: now, updatedAt: now })
      const { id } = await db.worker.queue(ticketId, p.id)
      ids.set(ticketId, id)
      await session.create('worker', { sessionId: id, ticketId, projectId: p.id })
      await db.worker.start(id, now)
      await db.ticket.start(ticketId, now, now)
      const held = runtime.holdPreStep()
      await session.send(id, ticketId, 'queue', `supermesh:worker:${id}:initial`)
      await held.entered
      if (ticketId === 'ended') {
        held.release()
        await waitFor(async () => (await db.worker.findById(id)).status === 'ended')
      }
      if (ticketId === 'user-stop' || ticketId === 'manager-stop') {
        const agent = runtime.ctx.agents.get(SessionId(id))
        if (ticketId === 'user-stop')
          agent.cancel({ kind: 'user' })
        else
          await session.cancel(id)
        await agent.whenIdle()
        held.release()
      }
    }
    await db.ticket.finish('cancelled', 'cancelled', now, now)
    await db.ticket.setPaused('paused', true, now)
    await db.worker.setBackgroundUntil(ids.get('paused'), now)
    await db.inbox.enqueueAsk({ type: 'manager', projectId: p.id, origin: 'worker', kind: 'ask', ticketId: 'asking', workerId: ids.get('asking'), message: '等答复' })
    await runtime.disposeLoop()
    await runtime.ctx.workspaceRegistry.archiveSession(SessionId(ids.get('archived')), { stopActivity: true })
    await runtime.close()
    runtime = await start()
    for (let i = 0; i < 2; i++) {
      await workers.recover()
      await workers.reconcileBackground()
      await workers.reconcile()
    }
    assert.deepEqual(runtime.proposals, [])
    for (const [ticketId, id] of ids) {
      assert.equal(Boolean(runtime.ctx.agents.get(SessionId(id))), false, ticketId)
      assert.deepEqual((await db.worker.listByTicket(ticketId)).map(row => row.id), [id])
      assert.equal((await db.worker.findById(id)).status, ['paused', 'asking'].includes(ticketId) ? 'running' : 'ended', ticketId)
    }
    assert.equal(session.isArchived(ids.get('archived')), true)
  },
  /**
   * 重启前还没投递过派工指令：会话是空的，恢复只能补发一次完整指令，
   * 不能只发恢复提示让 Worker 连票号都不知道。
   */
  async workerRestartBeforeDispatch() {
    const p = await project('restart-empty-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    const ticketId = 'restart-empty-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '重启补发完整指令', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: queued.id, ticketId, projectId: p.id, directory: p.directory })
    await db.worker.start(queued.id, now)
    await db.ticket.start(ticketId, now, now)
    // 会话存在、但还没有派工指令：上次在 session.create 之后、投递之前中断。
    await settle()
    await runtime.close()
    runtime = await start()
    await db.worker.start(queued.id, now)
    await db.ticket.start(ticketId, now, now)
    await workers.recover()
    assert.equal((await db.worker.findById(queued.id)).status, 'queued', 'a session without a dispatch prompt must be requeued for the full instructions')
    await workers.reconcile()
    await settle()
    const prompts = await dispatchPrompts(queued.id, ticketId)
    assert.equal(prompts.length, 1, 'the first dispatch after recovery must deliver the full instructions')
    assert.match(prompts[0], /执行配置：/, 'recovery without a prior dispatch must send the full prompt')
    assert.equal((await db.worker.listByTicket(ticketId)).length, 1, 'recovery must not create a second worker record')
  },
  /**
   * 首轮派工在 session.create 之后、worktree 建好之前失败：会话已经落盘，worker 还没有分支和工作树。
   * 下一轮派工必须补建工作树，不能降级到项目主 clone。
   */
  async workerDispatchWorktree() {
    const p = await project('dispatch-worktree-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    const ticketId = 'dispatch-worktree-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '缺工作树必须补建', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: queued.id, ticketId, projectId: p.id, directory: p.directory })
    await workers.reconcile()
    await settle()
    const dispatched = await db.worker.findById(queued.id)
    const dispatchedRepo = await primaryRepoOf(ticketId)
    assert.match(dispatchedRepo?.branch, /^dsh\/task-[0-9a-f]{6}$/, '无可用 ASCII 标题时分支必须回退为 dsh/task-hash')
    assert.equal(typeof dispatchedRepo?.worktreePath, 'string', '派工必须给 Worker 建出工作树')
    assert.notEqual(dispatchedRepo.worktreePath.replace(/\\/g, '/'), p.directory.replace(/\\/g, '/'), 'Worker 绝不能跑在项目主 clone 上')
    const agent = runtime.ctx.agents.get(SessionId(queued.id))
    assert.equal(runtime.ctx.workingDirectory.get(agent.session), dispatched.workspaceDir, 'Worker 会话必须落在共享工单工作区里')
    assert.notEqual(runtime.ctx.workingDirectory.get(agent.session).replace(/\\/g, '/'), p.directory.replace(/\\/g, '/'), 'Worker 会话绝不能留在项目主 clone 上')
    assert.equal(dispatched.workspaceDir.replace(/\\/g, '/'), dispatchedRepo.worktreePath.replace(/\\/g, '/'), 'Worker 工作目录必须指向参与仓库的官方 worktree')
    assert.equal(dispatchedRepo.worktreePath.replace(/\\/g, '/').startsWith(`${join(p.directory, '.agents', 'worktrees').replace(/\\/g, '/')}/`), true, '仓库工作树必须落在仓库根目录的 .agents/worktrees 下')
    assert.equal(existsSync(join(pluginHome, 'workspaces', ticketId)), false, '不得再在用户目录新建工单工作区')
    const listed = await git('git', ['worktree', 'list', '--porcelain'], { cwd: p.directory })
    assert.equal(listed.stdout.replace(/\\/g, '/').includes(dispatchedRepo.worktreePath.replace(/\\/g, '/')), true, '工作树必须是这个仓库注册过的 git worktree')
    const branch = await git('git', ['branch', '--show-current'], { cwd: dispatchedRepo.worktreePath })
    assert.equal(branch.stdout.trim(), dispatchedRepo.branch, '工作树必须切在记录的分支上')
    assert.equal((await dispatchPrompts(queued.id, ticketId)).length, 1, '补建工作树之后派工 prompt 必须送达')
    assert.notEqual((await db.worker.findById(queued.id)).startedAt, null, '补建工作树之后 Worker 必须真的起过')
    assert.equal((await db.ticket.findById(ticketId)).prepareError, null, '真正派工成功之后票面上不该留准备阶段的错误')
  },
  async plainDirectoryProject() {
    const { repository } = await import('@/service/repository.ts')
    const { result } = await import('@/service/result.ts')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const firstDir = join(process.cwd(), 'plain-first')
    const secondDir = join(process.cwd(), 'plain-second')
    await mkdir(firstDir)
    await mkdir(secondDir)
    await writeFile(join(firstDir, 'deliverable.md'), '# first plain project\n')
    await writeFile(join(secondDir, 'deliverable.md'), '# second plain project\n')

    const first = await repository.addLocal({ directory: firstDir })
    const second = await repository.addLocal({ directory: secondDir })
    assert.notEqual(first.project.id, second.project.id, '两个普通目录必须分别建立独立项目')
    assert.notEqual(first.repository.id, second.repository.id)
    assert.equal(first.repository.remoteUrl, null)
    assert.equal(first.repository.defaultBranch, null)
    assert.equal(second.repository.remoteUrl, null)
    assert.equal(second.repository.defaultBranch, null)
    const firstWorkspace = runtime.ctx.workspaceRegistry.list().find(item => workspacePath(item) === first.repository.directory)
    const secondWorkspace = runtime.ctx.workspaceRegistry.list().find(item => workspacePath(item) === second.repository.directory)
    assert.ok(firstWorkspace, '普通目录应登记为官方独立工作区')
    assert.ok(secondWorkspace, '另一个普通目录也应登记为官方独立工作区')
    assert.notEqual(firstWorkspace.id, secondWorkspace.id, '未版本控制目录不能共用默认身份桶')
    assert.equal((await db.repository.findByWorkspace(firstWorkspace.id))?.id, first.repository.id)
    assert.equal((await db.repository.findByWorkspace(secondWorkspace.id))?.id, second.repository.id)
    await projects.sync()
    assert.equal((await db.repository.findByWorkspace(firstWorkspace.id))?.projectId, first.project.id)
    assert.equal((await db.repository.findByWorkspace(secondWorkspace.id))?.projectId, second.project.id)
    assert.equal(existsSync(join(firstDir, '.git')), false, '普通目录项目不得自动 git init')
    assert.equal(existsSync(join(secondDir, '.git')), false, '第二个普通目录项目也不得自动 git init')

    const reopened = await repository.addLocal({ directory: firstDir })
    assert.equal(reopened.project.id, first.project.id)
    assert.equal(reopened.repository.id, first.repository.id)
    const listed = (await projects.list()).find(row => row.id === first.project.id)
    assert.ok(listed)
    assert.equal(listed.available, true)
    assert.equal(listed.repositories[0]?.gitAvailable, false)
    assert.equal(listed.repositories[0]?.remoteUrl, null)

    const ticketId = 'plain-directory-ticket'
    await db.ticket.create({ id: ticketId, projectId: first.project.id, channelId: 'github', title: '普通目录交付', description: '直接修改目录中的文件并交付，不需要 Git。', status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const manager = await session.activate(await session.create('manager', { projectId: first.project.id }))
    const callOn = async (agent, name, args) => {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `plain-${name}-${Math.random()}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(30000),
        agent,
      })
      return outcome.results[0].result
    }
    const textOfTool = result => result.isError
      ? String(result.error?.message ?? JSON.stringify(result))
      : (result.content ? result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n') : String(result.value))

    const isolated = await callOn(manager, 'dispatch_worker', { ticketId, branch: 'plain-attempt' })
    assert.equal(isolated.isError, true, '默认独立 worktree 应明确说明普通目录需要 Git')
    const isolatedError = textOfTool(isolated)
    assert.match(isolatedError, /普通目录|Git worktree|worktree/, isolatedError)
    assert.match(isolatedError, /worktree:\s*false/, isolatedError)
    assert.equal((await db.worker.listByTicket(ticketId)).length, 0, '被拒绝的 worktree 派工不得创建 Worker')
    assert.equal(existsSync(join(firstDir, '.git')), false)

    const held = runtime.holdPreStep()
    const dispatchPromise = callOn(manager, 'dispatch_worker', { ticketId, worktree: false })
    await held.entered
    const workersOfTicket = await db.worker.listByTicket(ticketId)
    assert.equal(workersOfTicket.length, 1)
    const workerRow = workersOfTicket[0]
    assert.equal(workerRow.directCheckout, 1)
    const workerAgent = runtime.ctx.agents.get(SessionId(workerRow.id)) ?? await session.activate(workerRow.id)
    assert.ok(workerAgent)
    assert.equal(runtime.ctx.workingDirectory.get(workerAgent.session), first.repository.directory)
    assert.equal(workerRow.workspaceDir, first.repository.directory)
    assert.match((await dispatchPrompts(workerRow.id, ticketId))[0], /原目录直推模式（worktree: false）/)
    assert.match((await dispatchPrompts(workerRow.id, ticketId))[0], /不要执行 git init/)
    assert.match((await dispatchPrompts(workerRow.id, ticketId))[0], /需要 Git 的独立 worktree、分支与 PR\/MR 对普通目录不可用/)
    assert.equal(existsSync(join(firstDir, '.git')), false)

    const prReport = await callOn(workerAgent, 'report', { state: 'ready', summary: '尝试绑定 PR', changeRequest: 'https://github.com/example/plain-directory/pull/1' })
    assert.equal(prReport.isError, true, '普通目录不能绑定远端 PR/MR')
    assert.match(textOfTool(prReport), /普通目录项目不是 Git 仓库，不支持绑定 PR\/MR/)
    assert.equal((await db.ticket.findById(ticketId)).status, 'running', '失败的 PR 汇报不得改变工单状态')
    assert.equal(existsSync(join(firstDir, '.git')), false)

    await writeFile(join(firstDir, 'deliverable.md'), '# updated directly without git\n')
    const readyReport = await callOn(workerAgent, 'report', { state: 'ready', summary: '已直接更新 deliverable.md 并验证内容。' })
    assert.equal(readyReport.isError, false, JSON.stringify(readyReport))
    held.release()
    const dispatched = await dispatchPromise
    assert.equal(dispatched.isError, false, JSON.stringify(dispatched))
    await waitFor(async () => (await db.ticket.findById(ticketId)).status === 'ready')
    await settle()
    const readyTicket = await db.ticket.findById(ticketId)
    assert.equal(readyTicket.resultSummary, '已直接更新 deliverable.md 并验证内容。')
    assert.equal(readyTicket.workspaceDir, first.repository.directory)
    const repoOfTicket = await primaryRepoOf(ticketId)
    assert.equal(repoOfTicket.worktreePath, null)
    assert.equal(repoOfTicket.branch, null)
    assert.equal(repoOfTicket.status, 'ready')
    assert.equal((await db.worker.findById(workerRow.id)).status, 'ended')

    const readyResult = await result.getTicketResult(ticketId)
    assert.equal(readyResult.repositories[0].gitAvailable, false)
    assert.deepEqual(readyResult.repositories[0].availableMergeMethods, [])
    assert.equal(readyResult.repositories[0].diff.filesChanged, 0)
    assert.equal(readyResult.repositories[0].diff.error, null)
    const merge = await result.mergeRepository(ticketId, first.repository.id, { method: 'merge' })
    assert.equal(merge.ok, false)
    assert.match(merge.error, /^git_required:/)
    assert.equal((await db.ticket.findById(ticketId)).status, 'ready')
    await result.accept(ticketId)
    assert.equal((await db.ticket.findById(ticketId)).status, 'done')
    assert.equal(existsSync(join(firstDir, '.git')), false)
    assert.equal(await readFile(join(firstDir, 'deliverable.md'), 'utf8'), '# updated directly without git\n')

    const afterDone = await repository.addLocal({ directory: firstDir })
    assert.equal(afterDone.project.id, first.project.id)
    assert.equal((await db.ticket.listByProject(first.project.id)).some(row => row.id === ticketId && row.status === 'done'), true, '重开普通目录项目必须保留已完成任务')
    assert.equal((await db.ticket.listByProject(second.project.id)).length, 0, '另一个普通目录项目不得混入本目录任务')
  },
  async plainDirectoryPromotion() {
    const { repository } = await import('@/service/repository.ts')
    const { result } = await import('@/service/result.ts')
    const { repositoryBadgePlan } = await import('@/client/pages/project/model.ts')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: now }).onConflict(oc => oc.column('id').doUpdateSet({ enabled: 1 })).execute()
    const directory = join(process.cwd(), 'plain-promotion')
    await mkdir(directory)
    await writeFile(join(directory, 'notes.md'), 'plain before external Git initialization\n')
    const created = await repository.addLocal({ directory })
    const ticketId = 'plain-promotion-ready'
    await db.ticket.create({ id: ticketId, projectId: created.project.id, channelId: 'github', title: '普通目录既有任务', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    await db.ticketRepository.attachMany(ticketId, [created.repository.id], now)
    await db.ticketRepository.markAllReady(ticketId, now)
    await db.ticket.markReady(ticketId, '普通目录阶段已直接交付。', now)
    const beforeList = (await projects.list()).find(row => row.id === created.project.id)
    assert.equal(beforeList.repositories[0].gitAvailable, false)
    assert.equal(beforeList.repositories[0].available, true)
    const beforeResult = await result.getTicketResult(ticketId)
    assert.equal(beforeResult.repositories[0].gitAvailable, false)
    assert.deepEqual(beforeResult.repositories[0].availableMergeMethods, [])
    assert.equal(beforeResult.repositories[0].diff.error, null)
    assert.equal(existsSync(join(directory, '.git')), false)

    await git('git', ['init', '-b', 'main'], { cwd: directory })
    await git('git', ['config', 'user.name', 'External User'], { cwd: directory })
    await git('git', ['config', 'user.email', 'external@example.invalid'], { cwd: directory })
    await writeFile(join(directory, 'notes.md'), 'committed by the external user\n')
    await git('git', ['add', '.'], { cwd: directory })
    await git('git', ['commit', '-m', 'External user initialized Git'], { cwd: directory })
    await git('git', ['remote', 'add', 'origin', 'https://github.com/example/plain-promotion.git'], { cwd: directory })
    const externalHead = (await git('git', ['rev-parse', 'HEAD'], { cwd: directory })).stdout.trim()

    await projects.sync()
    const promotedRepo = await db.repository.findById(created.repository.id)
    assert.equal(promotedRepo.projectId, created.project.id, '外部初始化为 Git 后必须保留同一项目身份')
    assert.equal(promotedRepo.directory, created.repository.directory)
    assert.equal(promotedRepo.remoteUrl, 'https://github.com/example/plain-promotion')
    assert.equal(promotedRepo.defaultBranch, 'main')
    assert.equal(promotedRepo.sourceKind, 'local')
    const matchingProjects = (await projects.list()).filter(row => row.repositories.some(repo => repo.id === created.repository.id))
    assert.equal(matchingProjects.length, 1, '重新识别后不得重复建项目')
    assert.equal(matchingProjects[0].id, created.project.id)
    assert.equal(matchingProjects[0].repositories.length, 1)
    assert.equal(matchingProjects[0].repositories[0].gitAvailable, true)
    assert.equal(matchingProjects[0].repositories[0].available, true)
    assert.equal(repositoryBadgePlan(matchingProjects[0].repositories[0]).kind, 'git')
    assert.equal(repositoryBadgePlan(matchingProjects[0].repositories[0]).showPlain, false)
    assert.equal((await db.repository.listByProject(created.project.id)).length, 1)
    const oldTicket = await db.ticket.findById(ticketId)
    assert.equal(oldTicket.projectId, created.project.id)
    assert.equal(oldTicket.status, 'ready')
    assert.equal(oldTicket.resultSummary, '普通目录阶段已直接交付。')
    const afterResult = await result.getTicketResult(ticketId)
    assert.equal(afterResult.repositories[0].gitAvailable, true)
    assert.deepEqual(afterResult.repositories[0].availableMergeMethods, [])
    assert.equal(afterResult.repositories[0].diff.error, 'branch_not_found', '既有普通目录票没有旧分支，不能伪装成可合并的新限制')
    assert.equal(existsSync(join(directory, '.agents', 'worktrees')), false)
    assert.equal((await git('git', ['rev-parse', 'HEAD'], { cwd: directory })).stdout.trim(), externalHead, 'Supermesh 不得在外部仓库上新建提交')
    assert.equal((await git('git', ['status', '--porcelain'], { cwd: directory })).stdout.trim(), '', '同步不得改写外部 Git 工作区')

    const gitTicket = 'plain-promotion-git-work'
    await db.ticket.create({ id: gitTicket, projectId: created.project.id, channelId: 'github', title: '升级后走官方 worktree 与 PR', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const manager = await session.activate(await session.create('manager', { projectId: created.project.id }))
    const callOn = async (agent, name, args) => {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `promotion-${name}-${Math.random()}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(30000),
        agent,
      })
      return outcome.results[0].result
    }
    const textOf = item => item.content ? item.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n') : String(item.value)
    const held = runtime.holdPreStep()
    const dispatchPromise = callOn(manager, 'dispatch_worker', { ticketId: gitTicket, branch: 'promoted-git-workflow' })
    await held.entered
    const gitWorkerRow = (await db.worker.listByTicket(gitTicket))[0]
    assert.ok(gitWorkerRow)
    const gitWorkerAgent = runtime.ctx.agents.get(SessionId(gitWorkerRow.id)) ?? await session.activate(gitWorkerRow.id)
    assert.ok(gitWorkerAgent)
    const expectedWorktree = join(created.repository.directory, '.agents', 'worktrees', 'dsh', 'promoted-git-workflow')
    const gitTicketRepo = await primaryRepoOf(gitTicket)
    assert.equal(gitWorkerRow.directCheckout, 0, '升级为 Git 仓库后默认派工必须走独立 worktree')
    assert.equal(gitTicketRepo.worktreePath, expectedWorktree)
    assert.equal(gitTicketRepo.branch, 'dsh/promoted-git-workflow')
    assert.equal(gitTicketRepo.baseBranch, 'main')
    assert.notEqual(gitTicketRepo.worktreePath, directory)
    assert.equal(existsSync(gitTicketRepo.worktreePath), true)
    assert.equal(runtime.ctx.workingDirectory.get(gitWorkerAgent.session), expectedWorktree)
    const prompt = (await dispatchPrompts(gitWorkerRow.id, gitTicket))[0]
    assert.ok(prompt)
    assert.match(prompt, /独立工作树|独立 Git worktree|\.agents[\\/]worktrees/)
    assert.match(prompt, /dsh\/promoted-git-workflow/)
    assert.doesNotMatch(prompt, /原目录直推模式|不要执行 git init/, '升级后派工提示不得残留普通目录限制')

    const prUrl = 'https://github.com/example/plain-promotion/pull/42'
    const reported = await callOn(gitWorkerAgent, 'report', { state: 'ready', summary: '外部升级后已在官方 worktree 完成并绑定仓库级 PR。', changeRequest: prUrl })
    assert.equal(reported.isError, false, JSON.stringify(reported))
    assert.match(textOf(reported), /recorded plain-promotion-git-work · ready/)
    const boundRepo = await primaryRepoOf(gitTicket)
    assert.equal(boundRepo.prUrl, prUrl)
    assert.equal(boundRepo.prState, 'open')
    held.release()
    const dispatched = await dispatchPromise
    assert.equal(dispatched.isError, false, JSON.stringify(dispatched))
    await waitFor(async () => (await db.ticket.findById(gitTicket)).status === 'ready')
    await settle()
    const promotedResult = await result.getTicketResult(gitTicket)
    assert.equal(promotedResult.repositories[0].gitAvailable, true)
    assert.equal(promotedResult.repositories[0].prUrl, prUrl)
    assert.equal(promotedResult.repositories[0].status, 'ready')
    assert.deepEqual(promotedResult.repositories[0].availableMergeMethods, ['pr', 'merge', 'squash'])
    assert.equal((await db.ticket.findById(ticketId)).resultSummary, '普通目录阶段已直接交付。')
    assert.equal((await git('git', ['rev-parse', 'HEAD'], { cwd: directory })).stdout.trim(), externalHead)
    assert.equal((await git('git', ['status', '--porcelain'], { cwd: directory })).stdout.trim(), '')
  },
  async workerCheckoutMode() {
    const p = await project('checkout-mode-project')
    await initRepository(p.directory)
    const repo = async (...args) => (await git('git', args, { cwd: p.directory })).stdout
    const original = await repo('worktree', 'list', '--porcelain')
    const untracked = join(p.directory, 'local-only.txt')
    await writeFile(untracked, 'untouched')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const ticketId = 'checkout-mode-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: 'Release version', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    const create = async (options) => {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: 'checkout-mode', name: 'dispatch_worker', arguments: JSON.stringify({ ticketId, ...options }) }],
        signal: AbortSignal.timeout(30000),
        agent: manager,
      })
      const result = outcome.results[0].result
      if (result.isError)
        throw new Error(result.error.message)
      await settle()
      const text = result.content ? result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n') : result.value
      const match = /^created worker=(\S+) · (\S+) · status=(\S+) · branch=(\S+)(?: · repos=\[([^\]]*)\])?$/.exec(text)
      assert.ok(match, text)
      assert.match(match[1], /^s:[a-f0-9]{8,}$/)
      const id = (await references.load()).resolve('s', match[1])
      const row = await db.worker.findById(id)
      const repoRow = await primaryRepoOf(ticketId)
      return {
        id,
        ref: match[1],
        status: match[3],
        directCheckout: row.directCheckout,
        branch: row.directCheckout ? null : (repoRow?.branch ?? (match[4] === 'null' ? null : match[4])),
        worktree: row.directCheckout ? null : (repoRow?.worktreePath ?? null),
        workspaceDir: row.workspaceDir,
      }
    }
    await assert.rejects(create({ worktree: false, branch: 'main' }), /branch/)
    assert.equal((await db.worker.listByTicket(ticketId)).length, 0)
    await assert.rejects(create({}), /branch/)
    assert.equal((await db.worker.listByTicket(ticketId)).length, 0)
    const direct = await create({ worktree: false })
    assert.equal(direct.worktree, null)
    assert.equal(direct.branch, null)
    assert.equal(runtime.ctx.workingDirectory.get((await session.activate(direct.id)).session), p.directory)
    assert.equal(await repo('worktree', 'list', '--porcelain'), original)
    assert.match((await dispatchPrompts(direct.id, ticketId))[0], /worktree: false/)
    await db.worker.end(direct.id, 'completed', now)
    const defaulted = await create({ branch: 'release-notes' })
    assert.notEqual(defaulted.id, direct.id)
    assert.equal(defaulted.branch, 'dsh/release-notes')
    assert.ok(defaulted.worktree && defaulted.worktree !== p.directory)
    assert.equal(runtime.ctx.workingDirectory.get((await session.activate(defaulted.id)).session), defaulted.workspaceDir)
    const grouped = runtime.ctx.workspaceRegistry.get(p.workspaceId)
    assert.equal(grouped.sessionIds.includes(defaulted.id), true, 'a new worker must be grouped under its repository workspace')
    await db.worker.end(defaulted.id, 'completed', now)
    const isolated = await create({ branch: 'dsh/after-release' })
    assert.equal(isolated.branch, 'dsh/after-release')
    assert.ok(isolated.worktree && isolated.worktree !== p.directory)
    assert.equal(runtime.ctx.workingDirectory.get((await session.activate(isolated.id)).session), isolated.workspaceDir)
    await db.worker.end(isolated.id, 'completed', now)
    const again = await create({ worktree: false })
    assert.notEqual(again.id, isolated.id)
    assert.equal(runtime.ctx.workingDirectory.get((await session.activate(again.id)).session), p.directory)
    assert.equal(again.worktree, null)
    await db.worker.end(again.id, 'completed', now)
    await db.ticket.finish(ticketId, 'done', now, now)
    await workers.archiveSessions(ticketId)
    assert.equal(await readFile(untracked, 'utf8'), 'untouched')
    assert.equal(await repo('worktree', 'list', '--porcelain'), original)
  },
  /** 内部调度只通知编排，不自己建会话：可派工的票投一条通知，被依赖卡住的票不发。 */
  async workerDispatchNotice() {
    const p = await project('dispatch-notice-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const orchestratorId = await session.create('orchestrator', {})
    const orchestrator = await session.activate(orchestratorId)
    let sequence = 0
    async function call(agent, name, args) {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `dispatch-notice-${++sequence}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(15000),
        agent,
      })
      const result = outcome.results[0].result
      if (result.isError)
        throw new Error(result.error.message)
      return result.value
    }
    function receiptId(text) {
      const id = text.match(/· (i:[^\s·]+)$/)?.[1]
      assert.ok(id, `派工回执必须带收件箱短 ID：${text}`)
      return id
    }
    const createTicket = async (id, extra = {}) => db.ticket.create({ id, projectId: p.id, channelId: 'github', title: id, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null, ...extra })

    const freshId = 'dispatch-notice-fresh'
    await createTicket(freshId, { title: '新票不抢跑' })
    await workers.reconcile()
    await workers.reconcile()
    assert.deepEqual(await db.inbox.listByTicket(freshId), [], '新票不得由调度器抢在 dispatch_ticket 之前发提醒')

    const dispatchedId = 'dispatch-notice-dispatched'
    await createTicket(dispatchedId, { title: '建票后立即派票' })
    const dispatched = receiptId(await call(orchestrator, 'dispatch_ticket', { ticketId: dispatchedId }))
    assert.equal((await references.load()).resolve('i', dispatched), `supermesh:dispatch:${dispatchedId}`)
    await workers.reconcile()
    await workers.reconcile()
    let mails = (await db.inbox.listByTicket(dispatchedId)).filter(row => row.kind === 'ticket')
    assert.equal(mails.length, 1, '每张新票只保留一条有效派工通知')
    assert.equal(mails[0].id, `supermesh:dispatch:${dispatchedId}`)
    assert.equal(mails[0].type, 'manager')
    assert.equal(mails[0].projectId, p.id)
    assert.equal(mails[0].origin, 'orchestrator')
    assert.equal(mails[0].title, '建票后立即派票')
    assert.equal(mails[0].message, '建票后立即派票')
    assert.equal(mails[0].status, 'pending')
    assert.equal((await db.worker.listByTicket(dispatchedId)).length, 0, '内部调度不得自己排队建 Worker')
    assert.equal((await db.ticket.findById(dispatchedId)).status, 'queued', '通知不等于派工，票还留在 queued')
    await call(orchestrator, 'dispatch_ticket', { ticketId: dispatchedId, message: '补充派工要求' })
    mails = (await db.inbox.listByTicket(dispatchedId)).filter(row => row.kind === 'ticket')
    assert.equal(mails.length, 1, '同一票的待处理派工通知必须合并')
    assert.equal(mails[0].message, '补充派工要求')
    assert.equal(mails[0].status, 'pending')

    const stale = new Date(Date.now() - 5 * 60_000).toISOString()
    const missedId = 'dispatch-notice-missed'
    await createTicket(missedId, { title: '遗漏派工的票', createdAt: stale, updatedAt: stale })
    await workers.reconcile()
    await workers.reconcile()
    mails = await db.inbox.listByTicket(missedId)
    assert.equal(mails.length, 1, '真正遗漏派工只兜底提醒一次')
    assert.equal(mails[0].id, `supermesh:dispatch:${missedId}`)
    assert.equal(mails[0].origin, 'system')
    assert.equal(mails[0].kind, 'ticket')
    assert.match(mails[0].message, /可以派工/)
    assert.equal((await db.worker.listByTicket(missedId)).length, 0, '内部调度不得自己排队建 Worker')
    assert.equal((await db.ticket.findById(missedId)).status, 'queued', '通知不等于派工，票还留在 queued')
    const lateDispatch = receiptId(await call(orchestrator, 'dispatch_ticket', { ticketId: missedId }))
    await workers.reconcile()
    mails = await db.inbox.listByTicket(missedId)
    assert.equal(mails.length, 1, '提醒先到随后正式派票必须合并为一条有效通知')
    assert.equal((await references.load()).resolve('i', lateDispatch), mails[0].id)
    assert.equal(mails[0].origin, 'orchestrator')
    assert.equal(mails[0].title, '遗漏派工的票')
    assert.equal(mails[0].message, '遗漏派工的票')
    assert.equal(mails[0].status, 'pending')

    const legacyId = 'dispatch-notice-legacy'
    await createTicket(legacyId, { title: '已有旧派工通知', createdAt: stale, updatedAt: stale })
    await db.inbox.enqueue({ type: 'manager', projectId: p.id, origin: 'orchestrator', kind: 'ticket', ticketId: legacyId, title: '已有旧派工通知', message: '已有旧派工通知' })
    await workers.reconcile()
    assert.equal((await db.inbox.listByTicket(legacyId)).filter(row => row.kind === 'ticket').length, 1, '已有派工通知的票不得再补系统提醒')

    const blockedId = 'dispatch-notice-blocked'
    const dependencyId = 'dispatch-notice-dependency'
    await createTicket(blockedId, { title: '依赖未完成不提醒', createdAt: stale, updatedAt: stale })
    await createTicket(dependencyId, { title: '前置票' })
    await db.ticketLink.link(blockedId, dependencyId, 'depends', now)
    await workers.reconcile()
    assert.equal(await db.inbox.findById(`supermesh:dispatch:${blockedId}`), undefined, '依赖没做完的票不得被通知派工')
    await db.ticket.finish(dependencyId, 'done', now, now)
    await workers.reconcile()
    const blockedNotice = await db.inbox.findById(`supermesh:dispatch:${blockedId}`)
    assert.notEqual(blockedNotice, undefined, '依赖完成后遗漏派工的票必须被兜底提醒一次')
    await workers.reconcile()
    assert.equal((await db.inbox.listByTicket(blockedId)).filter(row => row.id === `supermesh:dispatch:${blockedId}`).length, 1)
  },
  /** 建不出工作树就明确失败：不降级到项目目录，票退回 queued 并让编排看见原因。 */
  async workerDispatchFailure() {
    const p = await project('dispatch-failure-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    // 有仓库但还没有任何提交：git 建不出工作树，派工必须明确失败。
    await git('git', ['init'], { cwd: p.directory })
    const ticketId = 'dispatch-failure-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '建不出工作树就失败', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id)
    await workers.reconcile()
    await settle()
    const failed = await db.worker.findById(queued.id)
    const failedRepo = await primaryRepoOf(ticketId)
    assert.equal(failed.status, 'ended', '派工失败必须结束这条 worker 记录')
    assert.equal(failed.endedReason, 'failed')
    assert.equal(failedRepo?.branch ?? null, null, '失败时不得凭空记下一个分支')
    assert.equal(failedRepo?.worktreePath ?? null, null, '失败时不得把项目目录记成工作树')
    const ticket = await db.ticket.findById(ticketId)
    assert.equal(ticket.status, 'queued', '失败后票退回 queued 等编排重派')
    assert.equal(typeof ticket.prepareError === 'string' && ticket.prepareError.length > 0, true, '失败原因必须留在票面上')
    assert.equal(await session.instance(queued.id), null, '建树失败时不得创建或残留孤儿 worker 会话')
    assert.equal(runtime.ctx.agents.get(SessionId(queued.id)), undefined, '建树失败时不得激活孤儿 Agent')
    const notice = (await db.inbox.listByTicket(ticketId)).find(row => row.id.startsWith(`supermesh:dispatch-failed:${ticketId}:`))
    assert.equal(notice?.type, 'manager', '派工失败必须通知项目编排')
    assert.equal(notice.message.includes(ticket.prepareError), true, '通知里必须带上失败原因')
    assert.equal(await session.resolve(queued.id), null, '建树失败的 worker 会话不得再被解析为可用会话')

    // 仓库修复后重派：必须换全新 worker 记录与会话成功派工，不能复用失败会话。
    await git('git', ['-c', 'user.name=Initial author', '-c', 'user.email=initial@example.invalid', '-c', 'core.hooksPath=', '-c', 'commit.gpgSign=false', 'commit', '--allow-empty', '-m', 'Add initial commit'], { cwd: p.directory })
    const retried = await db.worker.queue(ticketId, p.id, false)
    assert.notEqual(retried.id, queued.id, '起跑前失败的 worker 重派必须分配新记录')
    await workers.reconcile()
    await settle()
    const runningRepo = await primaryRepoOf(ticketId)
    assert.equal(typeof runningRepo?.branch, 'string')
    assert.equal(typeof runningRepo?.worktreePath, 'string')
    assert.equal((await dispatchPrompts(retried.id, ticketId)).length, 1, '新 worker 必须收到完整派工 prompt')
    assert.equal(await session.instance(queued.id), null, '失败的旧 worker 仍不得存在任何会话')
  },
  /** 会话已经归档、答案再也送不回去：改投项目编排，并说明退回原因。 */
  async answerRelay() {
    const p = await project('relay-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const ticketId = 'relay-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '答案改投编排', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const worker = await db.worker.queue(ticketId, p.id)
    await db.worker.end(worker.id, 'stopped', now)
    const ask = await db.inbox.enqueueAsk({ type: 'orchestrator', origin: 'worker', projectId: p.id, ticketId, workerId: worker.id, message: '需要你确认方案' })
    await db.inbox.answerScoped(ask.id, '按 A 方案做', { type: 'orchestrator' }, now)
    await inbox.deliverAnswers()
    const relay = await db.inbox.findById(`supermesh:answer-relay:${ask.id}`)
    assert.equal(relay?.type, 'manager', 'an answer that cannot reach the archived worker must be relayed to the manager')
    assert.equal(relay?.projectId, p.id)
    assert.equal(relay?.ticketId, ticketId)
    assert.match(relay.message, /按 A 方案做/)
    assert.match(relay.message, /归档/, 'the relay must say why the answer could not be delivered')
    assert.equal((await db.inbox.findById(ask.id)).deliveryError, null, 'the answered ask must not keep retrying toward the archived worker')
    assert.notEqual((await db.inbox.findById(ask.id)).answerRelayedAt, null, 'a relayed answer must be marked so it is never replayed')
    await inbox.deliverAnswers()
    assert.equal((await db.inbox.listAnswered()).length, 0, 'an already relayed answer must not be queued again on the next pass')
  },
  /**
   * Worker 等答案时这一轮已经结束，但会话还在：答案必须把它重新拉起来送回去，
   * 而不是当成「已结束」丢掉或改投编排。
   */
  async answerResume() {
    const p = await project('answer-resume-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const ticketId = 'answer-resume-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '答案叫醒 Worker', description: null, status: 'running', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const worker = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: worker.id, ticketId, projectId: p.id, directory: p.directory })
    await db.worker.start(worker.id, now)
    await db.ticket.start(ticketId, now, now)
    await session.send(worker.id, `${ticketId}: 执行这张票`, 'queue', 'answer-resume:prompt')
    await settle()
    // Worker 提问后这一轮结束：记录 ended，票保持 running，会话仍在。
    const ask = await db.inbox.enqueueAsk({ type: 'manager', origin: 'worker', projectId: p.id, ticketId, workerId: worker.id, message: '按哪个方案做？' })
    await db.worker.end(worker.id, 'completed', now)
    await db.ticket.update(ticketId, { status: 'running', updatedAt: now })
    await db.inbox.answerScoped(ask.id, '按 A 方案', { type: 'manager', projectId: p.id }, now)
    await inbox.deliverAnswers()
    await settle()
    const history = await session.history(worker.id)
    const texts = history.events.flatMap(event => event.type === 'user/message'
      ? [event.data]
      : event.type === 'agent/inbox/spliced' ? event.data.inserted : [])
      .flatMap(message => message.content.flatMap(part => part.type === 'text' ? [part.text] : []))
    const askRef = (await references.load()).short('i', ask.id)
    assert.equal(texts.some(text => text.includes(`[Answer ${askRef}] 按 A 方案`)), true, 'the answer must reach the ended but live worker session')
    assert.equal(await db.inbox.findById(`supermesh:answer-relay:${ask.id}`), undefined, 'a live worker session must not fall back to relaying')
    assert.notEqual((await db.inbox.findById(ask.id)).answerRelayedAt, null, 'a delivered answer must be marked so it is never replayed')
    await inbox.deliverAnswers()
    assert.equal((await db.inbox.listAnswered()).length, 0, 'a delivered answer must not be queued again on the next pass')
  },
  /**
   * Worker 这一轮结束、会话还在时，编排的 send 必须直接把它拉起来续上。
   * 旧行为抛「Worker 已结束」，把编排逼回 dispatch_worker 重派整条 prompt。
   */
  async sendEndedWorker() {
    const p = await project('send-ended-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const ticketId = 'send-ended-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '结束后还能 send', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const worker = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: worker.id, ticketId, projectId: p.id, directory: p.directory })
    await db.worker.start(worker.id, now)
    await db.ticket.start(ticketId, now, now)
    await session.send(worker.id, `${ticketId}: 执行这张票\n执行配置：{"autoMerge":true,"autoMergeMaxLines":200}`, 'queue', `supermesh:worker:${worker.id}:initial`)
    await settle()
    assert.equal((await db.worker.findById(worker.id)).status, 'ended', 'the first turn must finish and end the worker record')
    assert.equal((await db.ticket.findById(ticketId)).status, 'running', 'the ticket stays running between turns')

    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    const listed = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-list-ended', name: 'list_worker', arguments: JSON.stringify({ response_format: 'detailed' }) }],
      signal: AbortSignal.timeout(15000),
      agent: manager,
    })
    assert.equal(listed.results[0].result.isError, false, `list_worker must succeed: ${JSON.stringify(listed.results[0].result)}`)
    const listedText = listed.results[0].result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
    const workerRef = JSON.parse(listedText)[0].id
    assert.deepEqual(JSON.parse(listedText).map(row => [row.id, row.status]), [[(await references.load()).short('s', worker.id), 'inactive']], 'an ended but live worker stays listed so send can resume it')

    const held = runtime.holdPreStep()
    const outcome = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-send-ended', name: 'send', arguments: JSON.stringify({ workerId: workerRef, text: '继续：把 review 意见改掉', mode: 'queue' }) }],
      signal: AbortSignal.timeout(15000),
      agent: manager,
    })
    assert.equal(outcome.results[0].result.isError, false, `send must accept an ended but live worker: ${JSON.stringify(outcome.results[0].result)}`)
    await held.entered
    assert.equal((await db.worker.findById(worker.id)).status, 'running', 'send must put the worker record back to running')
    assert.equal((await db.ticket.findById(ticketId)).status, 'running', 'send must put the ticket back to running')
    held.release()
    await settle()
    const texts = (await session.history(worker.id)).events.flatMap(event => event.type === 'user/message'
      ? [event.data]
      : event.type === 'agent/inbox/spliced' ? event.data.inserted : []).flatMap(message => message.content.flatMap(part => part.type === 'text' ? [part.text] : []))
    assert.equal(texts.some(text => text.includes('继续：把 review 意见改掉')), true, 'the message must reach the ended worker session')
    assert.equal(texts.filter(text => text.includes(`${ticketId}: 执行这张票`)).length, 1, 'send must not re-dispatch the worker prompt')
    assert.equal(texts.filter(text => text.includes('执行配置：')).length, 1, 'send must not paste the full dispatch prompt again')
  },
  async workerDirectInput() {
    const p = await project('direct-input')
    await initRepository(p.directory)
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    const ticketId = 'direct-input-ticket'
    await session.create('manager', { projectId: p.id })
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, status: 'queued', createdAt: now, updatedAt: now })
    const { id } = await db.worker.queue(ticketId, p.id, false)
    await workers.reconcile()
    await waitFor(async () => (await db.worker.findById(id)).status === 'ended')
    await settle()
    const original = await db.worker.findById(id)
    assert.equal(original.endedReason, 'idle')
    await db.ticketRepository.setPullRequest(ticketId, p.repositoryId, 'https://github.com/example/direct-input/pull/1', 'open', 'failing', now)
    const ids = workspaceIds()
    await runtime.close()
    runtime = await start()
    const checkIds = watchWorkspaceIds(ids)
    await workers.recover()
    assert.equal(runtime.ctx.agents.get(SessionId(id)), undefined)
    assert.equal((await db.worker.findById(id)).status, 'ended')
    const request = { sessionId: SessionId(id), requestId: 'client-owner-direct', mode: 'queue', content: [{ type: 'text', text: '请在这个执行会话继续核实' }] }
    const held = runtime.holdPreStep()
    try {
      await runtime.ctx.sessionController.prompt(request, AbortSignal.timeout(15000))
      await waitFor(() => runtime.proposals.some(item => item.id === id))
      const agent = runtime.ctx.agents.get(SessionId(id))
      assert.ok(agent)
      for (const [name, args] of [['report', { state: 'ready', summary: '已直接继续' }], ['ask', { question: '还需验证什么？' }]]) {
        const outcome = await runtime.ctx.tools.execute({ agent, signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: `direct-${name}`, name, arguments: JSON.stringify(args) }] })
        assert.equal(outcome.results[0].result.isError, false, JSON.stringify(outcome.results[0].result))
      }
      const current = await db.worker.findById(id)
      assert.equal(current.status, 'running')
      assert.equal(current.endedReason, null)
      assert.equal(current.endedAt, null)
      assert.equal(current.report, '已直接继续')
      assert.equal((await db.ticket.findById(ticketId)).status, 'running')
      assert.equal((await primaryRepoOf(ticketId))?.ciState, 'failing')
      assert.equal((await db.inbox.listByTicket(ticketId)).filter(item => item.kind === 'ask' && item.workerId === id && item.status === 'pending').length, 1)
      assert.equal(await checkWorkerLocation(p, original, ids), agent)
      await runtime.ctx.sessionController.prompt(request, AbortSignal.timeout(15000))
    }
    finally {
      held.release()
    }
    await settle()
    await waitFor(async () => (await db.worker.findById(id)).status === 'ended')
    assert.deepEqual((await db.worker.listByTicket(ticketId)).map(row => [row.id, row.status]), [[id, 'ended']])
    assert.equal((await dispatchPrompts(id, ticketId)).length, 1)
    assert.equal(runtime.proposals.filter(item => item.id === id).length, 1)
    checkIds()
  },
  async workerReviewInput() {
    const p = await project('review-input')
    await initRepository(p.directory)
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    const ticketId = 'review-input-ticket'
    await session.create('manager', { projectId: p.id })
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, status: 'queued', createdAt: now, updatedAt: now })
    const prUrl = 'https://github.com/example/review-input/pull/1'
    await db.ticketRepository.attachMany(ticketId, [p.repositoryId], now)
    await db.ticketRepository.setPullRequest(ticketId, p.repositoryId, prUrl, 'open', 'failing', now)
    const { id } = await db.worker.queue(ticketId, p.id, false)
    await workers.reconcile()
    await waitFor(async () => (await db.worker.findById(id)).status === 'ended')
    await settle()
    const original = await db.worker.findById(id)
    const originalRepo = await primaryRepoOf(ticketId)
    assert.equal(original.endedReason, 'idle')
    await db.worker.setReport(id, 'ready', '上一轮已完成', now)
    await db.ticket.setOpenStatus(ticketId, 'ready', now)
    assert.equal((await db.ticket.findById(ticketId)).status, 'ready')
    const ids = workspaceIds()
    const request = { sessionId: SessionId(id), requestId: 'client-owner-review', mode: 'queue', content: [{ type: 'text', text: '截图失效了，继续处理' }] }
    const held = runtime.holdPreStep()
    try {
      await runtime.ctx.sessionController.prompt(request, AbortSignal.timeout(15000))
      await waitFor(() => runtime.proposals.some(item => item.id === id && item.messages.some(message => message.source.rpcId === request.requestId)))
      const resumed = await db.worker.findById(id)
      const resumedRepo = await primaryRepoOf(ticketId)
      assert.equal(resumed.status, 'running')
      assert.equal(resumed.endedReason, null)
      assert.equal(resumed.endedAt, null)
      assert.equal(resumedRepo?.branch, originalRepo?.branch)
      assert.equal(resumedRepo?.worktreePath, originalRepo?.worktreePath)
      const ticket = await db.ticket.findById(ticketId)
      assert.equal(ticket.status, 'running')
      assert.equal(resumedRepo?.ciState, 'failing')
      const agent = await checkWorkerLocation(p, original, ids)
      const outcome = await runtime.ctx.tools.execute({ agent, signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: 'review-report', name: 'report', arguments: JSON.stringify({ state: 'ready', summary: 'review 意见已修复' }) }] })
      assert.equal(outcome.results[0].result.isError, false, JSON.stringify(outcome.results[0].result))
      assert.equal((await db.worker.findById(id)).report, 'review 意见已修复')
    }
    finally {
      held.release()
    }
    await settle()
    await waitFor(async () => (await db.worker.findById(id)).status === 'ended')
    const finished = await db.worker.findById(id)
    assert.equal(finished.endedReason, 'completed')
    assert.equal(finished.reportState, 'ready')
    assert.equal(finished.report, 'review 意见已修复')
    const ticket = await db.ticket.findById(ticketId)
    assert.equal(ticket.status, 'ready')
    assert.equal((await primaryRepoOf(ticketId))?.ciState, 'failing')
    assert.deepEqual((await db.worker.listByTicket(ticketId)).map(row => row.id), [id])
    assert.equal((await dispatchPrompts(id, ticketId)).length, 1)
    assert.equal(runtime.proposals.filter(item => item.id === id && item.messages.some(message => message.source.rpcId === request.requestId)).length, 1)
    await checkWorkerLocation(p, finished, ids)
  },
  async workerDirectGuards() {
    const p = await project('direct-guards')
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    await session.create('manager', { projectId: p.id })
    const checkIds = watchWorkspaceIds()
    const create = async (ticketId) => {
      await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, status: 'queued', createdAt: now, updatedAt: now })
      const { id } = await db.worker.queue(ticketId, p.id, true)
      await session.create('worker', { sessionId: id, ticketId, projectId: p.id })
      await db.worker.start(id, now)
      await db.ticket.start(ticketId, now, now)
      await session.send(id, ticketId, 'queue', `supermesh:worker:${id}:initial`)
      await waitFor(async () => (await db.worker.findById(id)).status === 'ended')
      await settle()
      return id
    }
    const prompt = (id, requestId, text = requestId) => runtime.ctx.sessionController.prompt({ sessionId: SessionId(id), requestId, mode: 'queue', content: [{ type: 'text', text }] }, AbortSignal.timeout(15000))
    const rejected = async (id, ticketId, requestId, pattern) => {
      const workerBefore = await db.worker.findById(id)
      const ticketBefore = await db.ticket.findById(ticketId)
      const before = await session.history(id)
      const endCount = before.events.filter(event => event.type === 'turn/end').length
      const modelCount = before.events.filter(event => event.type === 'assistant/message' || event.type === 'assistant/attempt').length
      const proposalCount = runtime.proposals.filter(item => item.id === id).length
      await prompt(id, requestId, `拒绝 ${requestId}`)
      await waitFor(async () => (await session.history(id)).events.filter(event => event.type === 'turn/end').length > endCount)
      await settle()
      const { events } = await session.history(id)
      const ends = events.filter(event => event.type === 'turn/end')
      assert.equal(ends.at(-1).data.reason.kind, 'blocked', requestId)
      assert.equal(events.filter(event => event.type === 'assistant/message' || event.type === 'assistant/attempt').length, modelCount, `${requestId} must not request a model`)
      assert.equal(runtime.proposals.filter(item => item.id === id).length, proposalCount, `${requestId} must not enter the model step`)
      assert.deepEqual(await db.worker.findById(id), workerBefore, `${requestId} must not change the worker`)
      assert.deepEqual(await db.ticket.findById(ticketId), ticketBefore, `${requestId} must not change the ticket`)
      if (pattern) {
        const notice = events.filter(event => event.type === 'user/message' && event.data.source.kind === 'supermesh-worker').at(-1)
        assert.ok(notice, `${requestId} must leave a worker notice`)
        const text = notice.data.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
        assert.match(text, pattern)
      }
    }
    const allowed = async (id, ticketId, requestId) => {
      const held = runtime.holdPreStep()
      try {
        await prompt(id, requestId)
        await waitFor(() => runtime.proposals.some(item => item.id === id && item.messages.some(message => message.source.rpcId === requestId)))
        const current = await db.worker.findById(id)
        assert.equal(current.status, 'running')
        assert.equal(current.endedAt, null)
        assert.equal(current.endedReason, null)
        assert.equal((await db.ticket.findById(ticketId)).status, 'running')
        const result = await runtime.ctx.tools.execute({ agent: runtime.ctx.agents.get(SessionId(id)), signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: `${requestId}-report`, name: 'report', arguments: JSON.stringify({ state: 'ready', summary: requestId }) }] })
        assert.equal(result.results[0].result.isError, false, JSON.stringify(result.results[0].result))
        assert.equal((await db.worker.findById(id)).report, requestId)
      }
      finally {
        held.release()
      }
      await settle()
      await waitFor(async () => (await db.worker.findById(id)).status === 'ended')
    }
    const id = await create('owner')
    const other = await create('other')
    for (const prefix of ['supermesh', 'api', 'im'])
      await rejected(id, 'owner', `${prefix}:internal`)
    await db.ticket.setPaused('owner', true, now)
    await rejected(id, 'owner', 'client-paused', /已暂停/)
    await db.ticket.setPaused('owner', false, now)
    await db.project.setEnabled(p.id, false, now)
    await rejected(id, 'owner', 'client-disabled', /项目未启用/)
    await db.project.setEnabled(p.id, true, now)
    await db.ticketLink.link('owner', 'other', 'depends', now)
    await rejected(id, 'owner', 'client-dependency', /前置依赖/)
    await db.ticketLink.unlink('owner', 'other', 'depends')
    await db.ticketRepository.attachMany('owner', [p.repositoryId], now)
    for (const state of ['closed', 'merged']) {
      await db.ticketRepository.setPullRequest('owner', p.repositoryId, 'https://github.com/example/direct/pull/1', state, 'passing', now)
      await rejected(id, 'owner', `client-${state}`, state === 'merged' ? /合并/ : /关闭/)
    }
    await db.ticketRepository.setPullRequest('owner', p.repositoryId, null, null, null, now)
    await allowed(id, 'owner', 'client-owner-input')
    await waitFor(async () => (await db.worker.findById(id)).status === 'ended')
    const newer = await db.worker.queue('owner', p.id, true, true)
    await db.worker.end(newer.id, 'completed', now)
    await db.ticket.setOpenStatus('owner', 'running', now)
    await rejected(id, 'owner', 'client-replaced', /取代/)
    await db.ticket.finish('other', 'cancelled', now, now)
    await rejected(other, 'other', 'client-cancelled', /已取消/)
    for (const status of ['done']) {
      const ticketId = `${status}-direct`
      const workerId = await create(ticketId)
      await db.ticket.finish(ticketId, status, now, now)
      await rejected(workerId, ticketId, `client-${status}`, /已结束/)
    }
    const archived = await create('archived')
    await runtime.ctx.workspaceRegistry.archiveSession(SessionId(archived), { stopActivity: true })
    await rejected(archived, 'archived', 'client-archived')
    assert.equal(session.isArchived(archived), true)
    checkIds()
  },
  /** 对外回复彻底送不出去时，必须让编排知道「这条没送到」，而不是只在行上留个错误码。 */
  async replyFailure() {
    const { setting } = await import('@/service/setting.ts')
    const { courier } = await import('@/service/courier.ts')
    const { ChannelError } = await import('@/channel/_shared/error.ts')
    await setting.save({ deliveryMaxAttempts: 1 })
    const p = await project('reply-failure-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const threadId = 'github:reply-failure:1'
    await db.thread.record({ id: threadId, channelId: 'github', refId: 'reply-failure:1', kind: 'issue', title: 'Reply failure', url: 'https://github.com/example/reply-failure/issues/1', createdAt: now, updatedAt: now, projectId: p.id, triage: 'claimed', triagedAt: now })
    const triggerId = `${threadId}:comment:1`
    await db.trigger.ingest({ id: triggerId, channelId: 'github', threadId, kind: 'comment', actorName: 'hairyf', human: 1, mentioned: 1, text: '改一下设置页', url: 'https://github.com/example/reply-failure/issues/1#issuecomment-1', at: now, ref: null })
    const row = await db.inbox.enqueue({ id: 'reply:1', type: 'user', origin: 'manager', kind: 'notice', projectId: p.id, threadId, triggerId, message: '收到，正在把设置页的保存按钮改名' })
    const port = {
      channel: 'github',
      detail: false,
      skipReasons: [],
      parse: async url => ({ url }),
      projectFor: async () => p,
      probe: async () => {
        throw new ChannelError('forbidden')
      },
      scope: () => 'example/reply-failure',
      comments: async () => [],
      post: async () => {
        throw new Error('a forbidden probe must not post')
      },
      authorId: () => '1',
      body: () => '',
      commentUrl: () => '',
    }
    const result = await courier.publish(port, row.id)
    assert.equal(result.ok, false)
    assert.equal((await db.inbox.findById(row.id)).status, 'pending')
    assert.equal((await db.inbox.findById(row.id)).deliveryState, 'failed', 'a reply that cannot be delivered must end up in delivery failure')
    assert.equal((await db.inbox.findById(row.id)).deliveryError, 'forbidden')
    const notice = await db.inbox.findById(`supermesh:reply-failed:${row.id}`)
    assert.equal(notice?.type, 'manager', 'a reply that never reaches the channel must tell the manager')
    assert.equal(notice?.projectId, p.id)
    assert.equal(notice?.kind, 'notice')
    assert.match(notice.message, /收到，正在把设置页的保存按钮改名/, 'the notice must carry the reply that was lost')
    assert.match(notice.message, /forbidden/, 'the notice must carry the failure reason')
  },
  /**
   * 同话题更早的 stalled 回复不能永久堵死后面的回复；被真正在途的行挡住时要记失败并通知编排。
   * 旧行为把 stalled 行也当成阻塞，后面的回复永远停在 pending、连失败都不记。
   */
  async replyQueueGuard() {
    const { setting } = await import('@/service/setting.ts')
    const { courier } = await import('@/service/courier.ts')
    await setting.save({ deliveryMaxAttempts: 1 })
    const p = await project('reply-queue-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const threadId = 'github:reply-queue:1'
    await db.thread.record({ id: threadId, channelId: 'github', refId: 'reply-queue:1', kind: 'issue', title: 'Reply queue', url: 'https://github.com/example/reply-queue/issues/1', createdAt: now, updatedAt: now, projectId: p.id, triage: 'claimed', triagedAt: now })
    const triggerId = `${threadId}:comment:1`
    await db.trigger.ingest({ id: triggerId, channelId: 'github', threadId, kind: 'comment', actorName: 'hairyf', human: 1, mentioned: 1, text: 'ping', url: 'https://github.com/example/reply-queue/issues/1#issuecomment-1', at: now, ref: null })
    const reply = (id, message) => db.inbox.enqueue({ id, type: 'user', origin: 'manager', kind: 'notice', projectId: p.id, threadId, triggerId, message })
    const posted = []
    const port = {
      channel: 'github',
      detail: false,
      skipReasons: [],
      parse: async url => ({ url }),
      projectFor: async () => p,
      probe: async () => ({ providerId: '1', login: 'hairyfbot', repositoryId: '1' }),
      scope: () => 'example/reply-queue',
      comments: async () => [],
      post: async (target, body) => {
        posted.push(body)
        return { id: posted.length, user: { id: '1' }, body, html_url: `https://github.com/example/reply-queue/issues/1#issuecomment-${posted.length}` }
      },
      authorId: row => row.user.id,
      body: row => row.body,
      commentUrl: row => row.html_url,
      askPrompt: row => row.message,
    }

    const stalled = await reply('reply:queue:stalled', '历史回复：结果未知')
    await db.inbox.markStalled(stalled.id, 'transport_unknown')
    const later = await reply('reply:queue:later', 'ping，在的。')
    const delivered = await courier.publish(port, later.id)
    assert.equal(delivered.ok, true, 'a permanently stalled earlier reply must not block later replies')
    assert.equal(posted.length, 1)
    assert.equal((await db.inbox.findById(later.id)).status, 'done')
    assert.equal((await db.inbox.findById(later.id)).deliveryState, 'sent')

    const inFlight = await reply('reply:queue:inflight', '在途回复：发送结果未知')
    await db.inbox.markSending(inFlight.id)
    const behind = await reply('reply:queue:behind', '排在在途回复后面的回复')
    const blocked = await courier.publish(port, behind.id)
    assert.equal(blocked.ok, false)
    assert.equal(blocked.reason, 'earlier_delivery_pending')
    assert.equal(posted.length, 1, 'a reply held behind an in-flight one must not be posted out of order')
    assert.equal((await db.inbox.findById(behind.id)).status, 'pending')
    assert.equal((await db.inbox.findById(behind.id)).deliveryState, 'failed', 'a reply held behind an in-flight one must not stay silently pending')
    const notice = await db.inbox.findById(`supermesh:reply-failed:${behind.id}`)
    assert.equal(notice?.type, 'manager', 'a reply held behind an in-flight one must tell the manager')
    assert.match(notice.message, /排在在途回复后面的回复/)
    assert.match(notice.message, /earlier_delivery_pending/)
  },
  /**
   * 对外回复按 triggerId + purpose 原子占位：ack 不挡 result，同目的跨角色重复返回已有消息；
   * result 需要就绪或结束的工单支撑，重试不重复新建；提问只由主编排的正式 ask_user 承担。
   */
  async replyPurposeDedupe() {
    const p = await project('reply-purpose-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const threadId = 'github:reply-purpose:1'
    await db.thread.record({ id: threadId, channelId: 'github', refId: 'reply-purpose:1', kind: 'issue', title: 'Reply purpose', url: 'https://github.com/example/reply-purpose/issues/1', createdAt: now, updatedAt: now, projectId: p.id, triage: 'claimed', triagedAt: now })
    const triggerId = `${threadId}:comment:1`
    await db.trigger.ingest({ id: triggerId, channelId: 'github', threadId, kind: 'comment', actorName: 'hairyf', human: 1, mentioned: 1, text: '改一下设置页', url: 'https://github.com/example/reply-purpose/issues/1#issuecomment-1', at: now, ref: null })
    const botTriggerId = `${threadId}:comment:bot`
    await db.trigger.ingest({ id: botTriggerId, channelId: 'github', threadId, kind: 'comment', actorName: 'hairyfbot', human: 0, mentioned: 1, text: '自动通知', url: 'https://github.com/example/reply-purpose/issues/1#issuecomment-bot', at: now, ref: null })
    await db.insertInto('channel').values({ id: 'ds-bot', name: 'DS Bot', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const workThreadId = 'ds-bot:c2c:work:mesh:w1'
    await db.thread.record({ id: workThreadId, channelId: 'ds-bot', refId: 'c2c:work:mesh:w1', kind: 'chat', title: 'Bot 委托', url: `thread/${workThreadId}`, createdAt: now, updatedAt: now, projectId: p.id, triage: 'claimed', triagedAt: now })
    const workTriggerId = `${workThreadId}:msg:work`
    const longWorkText = `请完整核对这段超过八十个字符的 Bot 委托正文并给出最终结论：${'甲乙丙丁戊己庚辛壬癸'.repeat(8)}`
    await db.trigger.ingest({ id: workTriggerId, channelId: 'ds-bot', threadId: workThreadId, kind: 'comment', actorName: 'DS Bot · Chief', human: 0, mentioned: 1, text: longWorkText, url: `thread/${workThreadId}`, at: now, ref: null })
    await db.sourceState.set('ds-bot', `trigger_meta:${workTriggerId}`, JSON.stringify({ chatId: 'work:mesh:w1', scope: 'direct', messageId: `${workThreadId}:work`, senderId: 'ds-bot:mesh:bot:chief' }), now)
    const unaddressedWorkTriggerId = `${workThreadId}:msg:unaddressed`
    await db.trigger.ingest({ id: unaddressedWorkTriggerId, channelId: 'ds-bot', threadId: workThreadId, kind: 'comment', actorName: 'DS Bot · Chief', human: 0, mentioned: 0, text: '未点名委托', url: `thread/${workThreadId}`, at: now, ref: null })

    const ticket = await db.ticket.createWithThreads(p.id, '设置页保存按钮', [threadId])
    const orchestrator = await session.activate(await session.create('orchestrator', {}))
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    let seq = 0
    const call = async (agent, name, args) => {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `call-reply-purpose-${++seq}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(15000),
        agent,
      })
      return {
        failed: outcome.results[0].result.isError,
        text: outcome.results[0].result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n'),
      }
    }
    for (const agent of [orchestrator, manager]) {
      const observed = await call(agent, 'read_channel', { resource: `thread/${threadId}`, view: 'meta' })
      assert.equal(observed.failed, false, `read_channel must mark the thread as observed: ${observed.text}`)
    }
    const observedWork = await call(orchestrator, 'read_channel', { resource: `thread/${workThreadId}`, view: 'meta' })
    assert.equal(observedWork.failed, false, `read_channel must mark the work thread: ${observedWork.text}`)
    const parseReply = (text) => {
      const match = /^(queued|done|stalled|asked) (i:[a-f0-9]+) · purpose=([a-z]+) · role=([a-z]+)(?: · error=(\S+))?$/.exec(text)
      assert.ok(match, `unexpected send_channel receipt: ${text}`)
      return { status: match[1], id: match[2], purpose: match[3], role: match[4], ...(match[5] ? { error: match[5] } : {}) }
    }
    const parseAsk = (text) => {
      const match = /^ask (i:[a-f0-9]+) · pending · delivery=(queued|panel)$/.exec(text)
      assert.ok(match, `unexpected ask_user receipt: ${text}`)
      return { id: match[1], status: 'pending', delivery: match[2] }
    }
    const reply = async (agent, purpose, extra = {}) => {
      const outcome = await call(agent, 'send_channel', { purpose, triggerId, text: `${purpose} 文本`, ...extra })
      return { ...outcome, data: outcome.failed ? undefined : parseReply(outcome.text) }
    }

    const blocked = await reply(manager, 'result')
    assert.equal(blocked.failed, true, 'an unready ticket must reject result')
    assert.match(blocked.text, /未就绪/)
    assert.equal((await db.inbox.listRecent(50)).filter(row => row.triggerId === triggerId && row.replyPurpose === 'result').length, 0)

    const ack = await reply(orchestrator, 'ack')
    assert.equal(ack.failed, false, ack.text)
    assert.equal(ack.data.status, 'queued')
    assert.equal(ack.data.role, 'orchestrator')
    const ackRow = await db.inbox.findById((await references.load()).resolve('i', ack.data.id))
    assert.equal(ackRow?.replyPurpose, 'ack')
    assert.equal((await reply(orchestrator, 'ack')).data.id, ack.data.id)
    const duplicateAck = await reply(manager, 'ack', { text: '重复确认' })
    assert.equal(duplicateAck.failed, false, duplicateAck.text)
    assert.equal(duplicateAck.data.id, ack.data.id)
    assert.equal(duplicateAck.data.role, 'orchestrator')
    assert.equal(duplicateAck.data.status, 'queued')
    assert.equal((await db.inbox.listRecent(100)).filter(row => row.triggerId === triggerId && row.replyPurpose === 'ack').length, 1)

    assert.equal(await db.ticket.setOpenStatus(ticket.id, 'ready', now), true)
    const result = await reply(manager, 'result', { text: '已提交 PR' })
    assert.equal(result.failed, false, result.text)
    assert.equal(result.data.status, 'queued')
    assert.equal(result.data.role, 'manager')
    assert.notEqual(result.data.id, ack.data.id)
    const resultRow = await db.inbox.findById((await references.load()).resolve('i', result.data.id))
    assert.equal(resultRow?.replyPurpose, 'result')
    const duplicateResult = await reply(orchestrator, 'result', { text: '重复结果' })
    assert.equal(duplicateResult.failed, false, duplicateResult.text)
    assert.equal(duplicateResult.data.id, result.data.id)
    assert.equal(duplicateResult.data.role, 'manager')
    assert.equal((await db.inbox.listRecent(100)).filter(row => row.triggerId === triggerId && row.replyPurpose === 'result').length, 1)
    await db.inbox.markDone(resultRow.id, now)
    const afterDone = await reply(manager, 'result', { text: '再发一次' })
    assert.equal(afterDone.failed, false, afterDone.text)
    assert.equal(afterDone.data.id, result.data.id)
    assert.equal(afterDone.data.status, 'done')
    assert.equal((await db.inbox.listRecent(100)).filter(row => row.triggerId === triggerId && row.replyPurpose === 'result').length, 1)
    await db.inbox.markStalled(ackRow.id, 'transport_unknown')
    const stalledAck = await reply(manager, 'ack', { text: '失败后重试' })
    assert.equal(stalledAck.failed, false, stalledAck.text)
    assert.equal(stalledAck.data.id, ack.data.id)
    assert.equal(stalledAck.data.role, 'orchestrator')
    assert.equal(stalledAck.data.status, 'stalled')
    assert.equal((await db.inbox.listScoped({ type: 'manager', projectId: p.id })).some(row => row.id === ackRow.id), true, 'a stalled reply must stay visible in the mailbox')

    const botAnswer = await call(orchestrator, 'send_channel', { purpose: 'answer', triggerId: botTriggerId, text: '回复机器人' })
    assert.equal(botAnswer.failed, false, 'answer must not be restricted by the sender being a bot')
    assert.equal(parseReply(botAnswer.text).purpose, 'answer')
    const workAnswer = await call(orchestrator, 'send_channel', { purpose: 'answer', triggerId: workTriggerId, text: '委托回复' })
    assert.equal(workAnswer.failed, false, workAnswer.text)
    assert.equal(parseReply(workAnswer.text).purpose, 'answer')
    const workResult = await call(orchestrator, 'send_channel', { purpose: 'result', triggerId: workTriggerId, text: '委托最终结果' })
    assert.equal(workResult.failed, false, 'direct Bot delegation allows result without a ticket')
    assert.equal(parseReply(workResult.text).purpose, 'result')
    const workResultRow = await db.inbox.findById((await references.load()).resolve('i', parseReply(workResult.text).id))
    assert.equal(workResultRow?.triggerId, workTriggerId)
    assert.equal(workResultRow?.threadId, workThreadId)
    const unaddressedWork = await call(orchestrator, 'send_channel', { purpose: 'answer', triggerId: unaddressedWorkTriggerId, text: '不应发出' })
    assert.equal(unaddressedWork.failed, true, 'unaddressed triggers must remain rejected')
    assert.match(unaddressedWork.text, /没有 @ bot/)
    const humanNoTicketThreadId = 'ds-bot:c2c:dm:mesh'
    await db.thread.record({ id: humanNoTicketThreadId, channelId: 'ds-bot', refId: 'c2c:dm:mesh', kind: 'chat', title: '私聊', url: `thread/${humanNoTicketThreadId}`, createdAt: now, updatedAt: now, projectId: p.id, triage: 'claimed', triagedAt: now })
    const humanNoTicketTriggerId = `${humanNoTicketThreadId}:msg:1`
    await db.trigger.ingest({ id: humanNoTicketTriggerId, channelId: 'ds-bot', threadId: humanNoTicketThreadId, kind: 'comment', actorName: 'DS Bot 用户', human: 1, mentioned: 1, text: '直接私聊', url: `thread/${humanNoTicketThreadId}`, at: now, ref: null })
    const observedHuman = await call(orchestrator, 'read_channel', { resource: `thread/${humanNoTicketThreadId}`, view: 'meta' })
    assert.equal(observedHuman.failed, false, observedHuman.text)
    const humanNoTicketResult = await call(orchestrator, 'send_channel', { purpose: 'result', triggerId: humanNoTicketTriggerId, text: '无工单最终结果' })
    assert.equal(humanNoTicketResult.failed, true, 'ordinary triggers still require a ready or ended ticket for result')
    assert.match(humanNoTicketResult.text, /需要关联工单支撑/)
    const humanAnswer = await reply(orchestrator, 'answer', { text: '这是回答' })
    assert.equal(humanAnswer.failed, false, humanAnswer.text)
    assert.equal(humanAnswer.data.status, 'queued')
    const answerRow = await db.inbox.findById((await references.load()).resolve('i', humanAnswer.data.id))
    assert.equal(answerRow?.kind, 'notice')
    assert.equal(answerRow?.replyPurpose, 'answer')
    assert.equal((await db.inbox.listRecent(100)).filter(row => row.triggerId === triggerId && row.kind === 'ask').length, 0)

    const otherOnlyTriggerId = `${threadId}:comment:other-only`
    await db.trigger.ingest({ id: otherOnlyTriggerId, channelId: 'github', threadId, kind: 'comment', actorName: 'hairyf', human: 1, mentioned: 0, text: '@wally8-8 请看这里', url: 'https://github.com/example/reply-purpose/issues/1#issuecomment-other-only', at: now, ref: null })
    const otherOnlyReply = await call(orchestrator, 'send_channel', { purpose: 'ack', triggerId: otherOnlyTriggerId, text: '不应回复只 @ 别人的评论' })
    assert.equal(otherOnlyReply.failed, true, 'a trigger only mentioning another member must not pass send_channel')
    assert.match(otherOnlyReply.text, /没有 @ bot/)
    assert.equal((await db.inbox.listRecent(100)).filter(row => row.triggerId === otherOnlyTriggerId).length, 0)
    const bothTriggerId = `${threadId}:comment:both`
    await db.trigger.ingest({ id: bothTriggerId, channelId: 'github', threadId, kind: 'comment', actorName: 'hairyf', human: 1, mentioned: 1, text: '@hairyfbot @wally8-8 一起看', url: 'https://github.com/example/reply-purpose/issues/1#issuecomment-both', at: now, ref: null })
    const bothReply = await call(orchestrator, 'send_channel', { purpose: 'ack', triggerId: bothTriggerId, text: '收到' })
    assert.equal(bothReply.failed, false, bothReply.text)
    assert.equal(parseReply(bothReply.text).purpose, 'ack')

    const removedAttention = await call(orchestrator, 'send_channel', { purpose: 'attention', triggerId, question: '不应再接受 attention' })
    assert.equal(removedAttention.failed, true, 'send_channel must not keep a question or attention branch')
    const panel = await call(orchestrator, 'ask_user', { question: '面板选择', detail: '可以多选或补充', options: [{ label: '甲' }, { label: '乙' }], multiSelect: true, allowCustom: true })
    assert.equal(panel.failed, false, panel.text)
    const panelAsk = parseAsk(panel.text)
    assert.equal(panelAsk.status, 'pending')
    assert.equal(panelAsk.delivery, 'panel')
    const panelRow = await db.inbox.findById((await references.load()).resolve('i', panelAsk.id))
    assert.equal(panelRow?.kind, 'ask')
    assert.equal(panelRow?.replyPurpose, null)
    assert.match(panelRow?.dedupeKey ?? '', /^ask:/)
    assert.match(panelRow?.message ?? '', /可以多选或补充/)
    const groupAsk = await call(orchestrator, 'ask_user', { triggerId, question: '请选择范围', options: [{ label: '只改设置页' }, { label: '全站' }] })
    assert.equal(groupAsk.failed, false, groupAsk.text)
    const groupData = parseAsk(groupAsk.text)
    assert.equal(groupData.status, 'pending')
    assert.equal(groupData.delivery, 'queued')
    const sameAsk = await call(orchestrator, 'ask_user', { triggerId, question: '请选择范围', options: [{ label: '只改设置页' }, { label: '全站' }] })
    assert.equal(sameAsk.failed, false, sameAsk.text)
    assert.equal(parseAsk(sameAsk.text).id, groupData.id)

    await db.insertInto('channel').values({ id: 'qq', name: 'QQ', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const chatThreadId = 'qq:group:reply-purpose'
    await db.thread.record({ id: chatThreadId, channelId: 'qq', refId: 'group:reply-purpose', kind: 'chat', title: '确认群', url: `thread/${chatThreadId}`, createdAt: now, updatedAt: now, projectId: p.id, triage: 'claimed', triagedAt: now })
    const chatTriggerId = `${chatThreadId}:batch:m1`
    await db.trigger.ingest({ id: chatTriggerId, channelId: 'qq', threadId: chatThreadId, kind: 'comment', actorName: 'alice', human: 1, mentioned: 0, text: '群内讨论', url: `thread/${chatThreadId}`, at: now, ref: 'passive_batch' })
    const approval = await call(orchestrator, 'ask_user', { triggerId: chatTriggerId, question: '确认建单？', approval: { title: '群内建单', projectId: p.id, summary: '旁听提案' } })
    assert.equal(approval.failed, false, approval.text)
    const approvalData = parseAsk(approval.text)
    assert.equal(approvalData.status, 'pending')
    assert.equal(approvalData.delivery, 'queued')
    const { lookupTicketApproval } = await import('@/channel/chat/index.ts')
    const stored = await lookupTicketApproval((await references.load()).resolve('i', approvalData.id), 'qq')
    assert.equal(stored?.status, 'pending')
    assert.equal(stored?.title, '群内建单')
    assert.equal(stored?.projectId, p.id)
  },
  async workerSettlement() {
    const p = await project('settlement-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const ticketId = 'settlement-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '结算通知', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const managerId = await session.create('manager', { projectId: p.id })
    const queued = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: queued.id, ticketId, projectId: p.id, directory: p.directory })
    await db.worker.start(queued.id, now)
    await db.ticket.start(ticketId, now, now)
    await session.send(queued.id, '执行这张票', 'queue', 'settlement:prompt')
    const notice = await waitFor(() => runtime.proposals
      .filter(item => item.id === managerId)
      .flatMap(item => item.messages)
      .find(message => message.source.kind === 'supermesh-mailbox'))
    await settle()
    const history = await session.history(managerId)
    const durable = history.events.some(event => (event.type === 'user/message' ? [event.data] : event.type === 'agent/inbox/spliced' ? event.data.inserted : []).some(message => message.source.kind === 'supermesh-mailbox'))
    assert.equal(durable, true, 'the settlement notice must be durable')
    assert.equal(notice.content[0].text, '你有1个未处理邮件。用 inbox_read 读取邮件和项目上下文，处理完成后显式完成邮件。')
    assert.equal(history.events.some(event => (event.type === 'user/message' ? [event.data] : []).some(message => message.content.some(part => part.type === 'text' && part.text.includes('Worker settlement-ticket finished')))), false, 'the closing text must not be pasted into the manager conversation')
    const mail = (await db.inbox.listByTicket(ticketId)).find(row => row.id.startsWith(`supermesh:settlement:${queued.id}:`))
    assert.equal(mail?.type, 'manager')
    assert.equal(mail?.projectId, p.id)
    assert.equal(mail?.ticketId, ticketId)
    assert.equal(mail?.workerId, queued.id)
    assert.equal(mail?.kind, 'notice')
    assert.match(mail.message, /Worker settlement-ticket ended its turn without reporting/)
    assert.match(mail.message, /ticket is still open and the worker can receive follow-up messages/)
    assert.match(mail.message, /It left no closing message/)
    assert.equal((await db.worker.findById(queued.id)).status, 'ended')
    assert.equal((await db.worker.findById(queued.id)).endedReason, 'idle')
    assert.equal((await db.worker.findById(queued.id)).reportState, null)
    assert.equal((await db.ticket.findById(ticketId)).status, 'running')
    assert.equal((await db.ticket.findById(ticketId)).resultSummary, null)
    const derived = (await db.ticket.findManyPage(1, 10, { query: 'settlement-ticket' })).data[0]
    assert.equal(derived.status, 'running')
    assert.equal(derived.needsHuman, true, '未汇报结束必须派生为待处理而不是已交付')
    assert.equal(derived.latestWorkerEndedReason, 'idle')
    assert.equal(derived.latestWorkerReportState, null)
  },
  async workerUnreportedEnd() {
    const p = await project('unreported-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const ticketId = 'unreported-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    const worker = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: worker.id, ticketId, projectId: p.id, directory: p.directory })
    await db.worker.start(worker.id, now)
    await db.ticket.start(ticketId, now, now)
    await session.send(worker.id, '执行这张票', 'queue', 'unreported:prompt')
    await waitFor(async () => (await db.worker.findById(worker.id)).status === 'ended')
    await settle()

    const idle = await db.worker.findById(worker.id)
    assert.equal(idle.status, 'ended')
    assert.equal(idle.endedReason, 'idle', '未调用 report 的正常回合结束不得标为 completed')
    assert.equal(idle.reportState, null)
    assert.equal(idle.report, null)
    assert.equal(idle.reportAt, null)
    const ticket = await db.ticket.findById(ticketId)
    assert.equal(ticket.status, 'running')
    assert.equal(ticket.resultSummary, null)
    const derived = (await db.ticket.findManyPage(1, 10, { query: ticketId })).data[0]
    assert.equal(derived.status, 'running')
    assert.equal(derived.needsHuman, true, '未汇报结束必须派生为待处理')
    assert.equal(derived.latestWorkerEndedReason, 'idle')
    assert.equal(derived.latestWorkerReportState, null)
    const mail = await waitFor(async () => (await db.inbox.listByTicket(ticketId)).find(row => row.id.startsWith(`supermesh:settlement:${worker.id}:`)))
    assert.match(mail?.title ?? '', /^Worker unreported-ticket ended its turn without reporting\./)
    assert.doesNotMatch(mail?.title ?? '', /finished\. It cannot receive follow-up messages\./)
    assert.match(mail?.message ?? '', /ticket is still open and the worker can receive follow-up messages/)

    const held = runtime.holdPreStep()
    try {
      const sent = await runtime.ctx.tools.execute({
        agent: manager,
        signal: AbortSignal.timeout(15000),
        calls: [{ type: 'tool-call', id: 'unreported-send', name: 'send', arguments: JSON.stringify({ workerId: (await references.load()).short('s', worker.id), text: '核对会话后继续收口', mode: 'queue' }) }],
      })
      assert.equal(sent.results[0].result.isError, false, JSON.stringify(sent.results[0].result))
      await held.entered
      const resumed = await db.worker.findById(worker.id)
      assert.equal(resumed.status, 'running')
      assert.equal(resumed.endedReason, null)
      assert.equal((await db.ticket.findById(ticketId)).status, 'running')
      const reported = await runtime.ctx.tools.execute({
        signal: AbortSignal.timeout(15000),
        calls: [{ type: 'tool-call', id: 'unreported-ready', name: 'report', arguments: JSON.stringify({ state: 'ready', summary: '核对会话后完成交付' }) }],
        agent: runtime.ctx.agents.get(SessionId(worker.id)),
      })
      assert.equal(reported.results[0].result.isError, false, JSON.stringify(reported.results[0].result))
    }
    finally {
      held.release()
    }
    await settle()
    await waitFor(async () => (await db.worker.findById(worker.id)).status === 'ended')
    const completed = await db.worker.findById(worker.id)
    assert.equal(completed.endedReason, 'completed', '明确 report(ready) 后才能正常完成')
    assert.equal(completed.reportState, 'ready')
    assert.equal(completed.report, '核对会话后完成交付')
    const ready = await db.ticket.findById(ticketId)
    assert.equal(ready.status, 'ready')
    assert.equal(ready.resultSummary, '核对会话后完成交付')
    const derivedAfter = (await db.ticket.findManyPage(1, 10, { query: ticketId })).data[0]
    assert.equal(derivedAfter.needsHuman, false)
    assert.equal(derivedAfter.latestWorkerEndedReason, 'completed')
    assert.equal(derivedAfter.latestWorkerReportState, 'ready')
    const finalMail = await waitFor(async () => (await db.inbox.listByTicket(ticketId)).find(row => row.id.startsWith(`supermesh:settlement:${worker.id}:`) && row.title.startsWith('Worker unreported-ticket finished.')))
    assert.match(finalMail?.message ?? '', /It cannot receive follow-up messages/)
    assert.doesNotMatch(finalMail?.title ?? '', /without reporting/)
  },
  async workerSettledPullRequestWithoutReport() {
    const p = await project('settled-pr-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const ticketId = 'settled-pr-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    await db.ticketRepository.attachMany(ticketId, [p.repositoryId], now)
    await db.ticketRepository.setPullRequest(ticketId, p.repositoryId, 'https://github.com/example/settled-pr/pull/1', 'merged', null, now)
    const worker = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: worker.id, ticketId, projectId: p.id, directory: p.directory })
    await db.worker.start(worker.id, now)
    await db.ticket.start(ticketId, now, now)
    await session.send(worker.id, '执行这张票', 'queue', 'settled-pr:prompt')
    await waitFor(async () => (await db.worker.findById(worker.id)).status === 'ended')
    await settle()

    const settled = await db.worker.findById(worker.id)
    assert.equal(settled.endedReason, 'completed', '已由全部变更请求合并结算的票不应标成待命')
    assert.equal(settled.reportState, null)
    assert.equal((await db.ticket.findById(ticketId)).status, 'done')
    const derived = (await db.ticket.findManyPage(1, 10, { query: ticketId })).data[0]
    assert.equal(derived.status, 'done')
    assert.equal(derived.needsHuman, false)
    assert.equal(derived.latestWorkerEndedReason, 'completed')
    const mail = await waitFor(async () => (await db.inbox.listByTicket(ticketId)).find(row => row.id.startsWith(`supermesh:settlement:${worker.id}:`)))
    assert.match(mail?.title ?? '', /^Worker settled-pr-ticket finished\. It cannot receive follow-up messages\.$/)
  },
  async workerPrepareErrorSettlement() {
    const p = await project('prepare-error-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await session.create('manager', { projectId: p.id })
    const setup = async (ticketId) => {
      await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
      const created = await db.worker.queue(ticketId, p.id)
      await session.create('worker', { sessionId: created.id, ticketId, projectId: p.id, directory: p.directory })
      await db.worker.start(created.id, now)
      await db.ticket.start(ticketId, now, now)
      return created
    }
    const markConflict = async (ticketId, workerId) => {
      assert.equal(await db.ticket.setPrepareError(ticketId, 'worktree_branch_conflict', new Date().toISOString(), { workerId }), true)
      assert.equal((await db.ticket.findById(ticketId)).prepareError, 'worktree_branch_conflict')
    }
    // 运行中的分支冲突在 reconcile 后仍然保留，并派生为运行中阶段。
    const complete = await setup('prep-complete')
    const completeHold = runtime.holdPreStep()
    await session.send(complete.id, '执行这张票', 'queue', 'prep:complete')
    await completeHold.entered
    await markConflict('prep-complete', complete.id)
    await workers.reconcile()
    const runningRow = (await db.ticket.findManyPage(1, 10, { query: 'prep-complete' })).data[0]
    assert.equal(runningRow.status, 'running')
    assert.equal(runningRow.needsHuman, false)
    assert.equal(runningRow.prepareError, 'worktree_branch_conflict', '还在运行的 Worker 分支冲突仍要能被看到')
    const completedBefore = (await db.ticket.countFiltered()).completed
    completeHold.release()
    await waitFor(async () => (await db.worker.findById(complete.id)).status === 'ended')
    await settle()
    assert.equal((await db.worker.findById(complete.id)).endedReason, 'idle')
    assert.equal((await db.ticket.findById('prep-complete')).status, 'running')
    assert.equal((await db.ticket.findById('prep-complete')).prepareError, null, '完成结算后清除准备错误')
    const completeRow = (await db.ticket.findManyPage(1, 10, { query: 'prep-complete' })).data[0]
    assert.equal(completeRow.status, 'running')
    assert.equal(completeRow.needsHuman, true)
    assert.equal(completeRow.prepareError, null)
    assert.equal((await db.ticket.countFiltered()).completed, completedBefore, 'worker 结束但未结单的票不计入 completed')
    assert.equal((await db.ticket.findManyPage(1, 10, { status: 'done' })).data.some(row => row.id === 'prep-complete'), false)
    assert.equal((await db.ticket.listFiltered({ projectId: p.id })).find(row => row.id === 'prep-complete')?.status, 'running')
    // 失败结算：报告失败的 Worker 标记 needsHuman，准备错误被清掉，只留失败摘要。
    const failed = await setup('prep-failed')
    const failedHold = runtime.holdPreStep()
    await session.send(failed.id, '执行这张票', 'queue', 'prep:failed')
    await failedHold.entered
    await markConflict('prep-failed', failed.id)
    const failedResult = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'prep-report-failed', name: 'report', arguments: JSON.stringify({ state: 'failed', summary: '分支冲突导致失败' }) }],
      signal: AbortSignal.timeout(15000),
      agent: runtime.ctx.agents.get(SessionId(failed.id)),
    })
    assert.equal(failedResult.results[0].result.isError, false)
    failedHold.release()
    await waitFor(async () => (await db.worker.findById(failed.id)).status === 'ended')
    await settle()
    assert.equal((await db.worker.findById(failed.id)).endedReason, 'failed')
    assert.equal((await db.ticket.findById('prep-failed')).prepareError, null)
    const failedRow = (await db.ticket.findManyPage(1, 10, { query: 'prep-failed' })).data[0]
    assert.equal(failedRow.needsHuman, true)
    // 提出问题后交回等待：Worker 结束但问题仍 pending，标记 needsHuman，准备错误清理。
    const asking = await setup('prep-ask')
    const askHold = runtime.holdPreStep()
    await session.send(asking.id, '执行这张票', 'queue', 'prep:ask')
    await askHold.entered
    await markConflict('prep-ask', asking.id)
    const askResult = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'prep-ask-question', name: 'ask', arguments: JSON.stringify({ question: '确认下一步？' }) }],
      signal: AbortSignal.timeout(15000),
      agent: runtime.ctx.agents.get(SessionId(asking.id)),
    })
    assert.equal(askResult.results[0].result.isError, false)
    askHold.release()
    await waitFor(async () => (await db.worker.findById(asking.id)).status === 'ended')
    await settle()
    assert.equal((await db.ticket.findById('prep-ask')).prepareError, null)
    const askRow = (await db.ticket.findManyPage(1, 10, { query: 'prep-ask' })).data[0]
    assert.equal(askRow.needsHuman, true)
    // 后台回收：过期后台 Worker 被停止并结单，准备错误清理，票回到等待触发。
    const background = await setup('prep-background')
    const backgroundHold = runtime.holdPreStep()
    await session.send(background.id, '执行这张票', 'queue', 'prep:background')
    await backgroundHold.entered
    await markConflict('prep-background', background.id)
    await db.worker.setBackgroundUntil(background.id, '2000-01-01T00:00:00.000Z')
    await workers.reconcileBackground()
    backgroundHold.release()
    await waitFor(async () => (await db.worker.findById(background.id)).status === 'ended')
    await settle()
    assert.equal((await db.worker.findById(background.id)).endedReason, 'stopped')
    assert.equal((await db.ticket.findById('prep-background')).prepareError, null)
    const backgroundRow = (await db.ticket.findManyPage(1, 10, { query: 'prep-background' })).data[0]
    assert.equal(backgroundRow.status, 'running')
    assert.equal(backgroundRow.needsHuman, false)
  },
  /**
   * 报 ready 后统一进入 ready 待验收状态（无论是否关联 PR）。
   */
  async workerReadySettlement() {
    const p = await project('ready-settlement-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const run = async (ticketId, prUrl) => {
      await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
      if (prUrl) {
        await db.ticketRepository.attachMany(ticketId, [p.repositoryId], now)
        await db.ticketRepository.setPullRequest(ticketId, p.repositoryId, prUrl, 'open', null, now)
      }
      const worker = await db.worker.queue(ticketId, p.id)
      await session.create('worker', { sessionId: worker.id, ticketId, projectId: p.id, directory: p.directory })
      await db.worker.start(worker.id, now)
      await db.ticket.start(ticketId, now, now)
      const held = runtime.holdPreStep()
      await session.send(worker.id, `${ticketId}: 执行这张票`, 'queue', `ready:${ticketId}`)
      await held.entered
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `call-report-${ticketId}`, name: 'report', arguments: JSON.stringify({ state: 'ready', summary: '做完了' }) }],
        signal: AbortSignal.timeout(15000),
        agent: runtime.ctx.agents.get(SessionId(worker.id)),
      })
      assert.equal(outcome.results[0].result.isError, false, 'the worker report must be recorded')
      held.release()
      await settle()
      return worker
    }

    const readyWithoutPrWorker = await run('ready-without-pr', null)
    const readyWithoutPr = await db.ticket.findById('ready-without-pr')
    assert.equal(readyWithoutPr.status, 'ready', 'ready without a pull request must enter ready for acceptance')
    assert.equal(readyWithoutPr.endedAt, null, 'ready is not terminal and must not set endedAt')
    assert.equal((await db.worker.findById(readyWithoutPrWorker.id)).status, 'ended')
    assert.equal((await db.ticket.findManyPage(1, 10, { query: 'ready-without-pr' })).data[0].status, 'ready')

    const readyWithPrWorker = await run('ready-with-pr', 'https://github.com/example/ready-settlement/pull/7')
    assert.equal((await db.ticket.findById('ready-with-pr')).status, 'ready', 'ready with a pull request must wait for acceptance')
    assert.equal((await db.worker.findById(readyWithPrWorker.id)).status, 'ended')
    assert.equal((await db.ticket.findManyPage(1, 10, { query: 'ready-with-pr' })).data[0].status, 'ready')
    assert.equal((await db.ticket.countFiltered()).completed, 0, 'ready 票等待验收，不计入 completed')
  },
  async workerReplacementPrTakeover() {
    const { result } = await import('@/service/result.ts')
    const p = await project('replacement-takeover-project')
    await initRepository(p.directory)
    await db.repository.setRemoteUrl(p.repositoryId, 'https://github.com/example/replacement-takeover', now)
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const textOfTool = item => item.content ? item.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n') : String(item.value)
    const mergedAt = '2026-12-28T16:00:05.000Z'
    const url = 'https://github.com/example/replacement-takeover/pull/277'
    const threadId = 'github:example/replacement-takeover:277'
    const ownerId = 'replacement-takeover-owner'
    const replacementId = 'replacement-takeover-replacement'

    await db.ticket.create({ id: ownerId, projectId: p.id, channelId: 'github', title: '原票', description: null, status: 'running', createdAt: now, updatedAt: mergedAt, startedAt: now, endedAt: null, paused: 0, prepareError: null })
    await db.ticketRepository.attachMany(ownerId, [p.repositoryId], now)
    await db.ticketRepository.setPullRequest(ownerId, p.repositoryId, url, 'merged', 'passing', mergedAt)
    await db.ticketRepository.setStatus(ownerId, p.repositoryId, 'merged', mergedAt, { mergedAt, mergeMethod: 'pr', mergeError: null })
    await db.thread.record({ id: threadId, channelId: 'github', projectId: p.id, refId: 'example/replacement-takeover:277', kind: 'pull', title: 'PR #277', url, createdAt: now, updatedAt: mergedAt, triage: 'claimed', triagedAt: now })
    await db.ticketThread.ownPullRequest(ownerId, threadId, now)
    await db.sourceState.set('github', `thread_closed:${threadId}`, JSON.stringify({ at: mergedAt, outcome: 'merged' }), mergedAt)

    await db.ticket.create({ id: replacementId, projectId: p.id, channelId: 'github', title: '替代票', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    await db.ticketRepository.attachMany(replacementId, [p.repositoryId], now)
    const worker = await db.worker.queue(replacementId, p.id)
    await session.create('worker', { sessionId: worker.id, ticketId: replacementId, projectId: p.id, directory: p.directory })
    await db.worker.start(worker.id, now)
    await db.ticket.start(replacementId, now, now)
    const agent = runtime.ctx.agents.get(SessionId(worker.id)) ?? await session.activate(worker.id)
    assert.ok(agent)
    const reportReady = async () => runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: `takeover-report-${Math.random()}`, name: 'report', arguments: JSON.stringify({ state: 'ready', summary: '已随原 PR #277 合入并承接交付。', changeRequest: url }) }],
      signal: AbortSignal.timeout(15000),
      agent,
    })

    const refused = (await reportReady()).results[0].result
    assert.equal(refused.isError, true, '原票仍活跃时替代票不能承接同一 PR')
    assert.match(textOfTool(refused), /已经绑定在 replacement-takeover-owner 上/)
    assert.equal((await db.ticket.findById(replacementId)).status, 'running', '拒绝承接不得错误收口替代票')
    assert.equal((await db.worker.findById(worker.id)).reportState, null)
    assert.equal((await primaryRepoOf(replacementId)).prUrl, null)
    assert.deepEqual(await db.ticketThread.listByTicket(replacementId), [])

    await db.ticket.finish(ownerId, 'done', mergedAt, mergedAt)
    const accepted = (await reportReady()).results[0].result
    assert.equal(accepted.isError, false, JSON.stringify(accepted))
    assert.match(textOfTool(accepted), /recorded replacement-takeover-replacement · ready/)
    const replacementTicket = await db.ticket.findById(replacementId)
    assert.equal(replacementTicket.status, 'done', '承接已合并 PR 后应直接收口，不进入本地合入')
    assert.equal(replacementTicket.resultSummary, '已随原 PR #277 合入并承接交付。')
    const replacementRepo = await primaryRepoOf(replacementId)
    assert.equal(replacementRepo.prUrl, url)
    assert.equal(replacementRepo.prState, 'merged')
    assert.equal(replacementRepo.status, 'merged')
    assert.equal(replacementRepo.ciState, 'passing')
    assert.equal(replacementRepo.mergedAt, mergedAt)
    const ownerTicket = await db.ticket.findById(ownerId)
    assert.equal(ownerTicket.status, 'done')
    assert.equal(ownerTicket.resultSummary, null)
    const ownerRepo = await db.ticketRepository.find(ownerId, p.repositoryId)
    assert.equal(ownerRepo.prUrl, url)
    assert.equal(ownerRepo.status, 'merged')
    assert.equal(ownerRepo.ciState, 'passing')
    assert.equal((await db.ticketThread.listByTicket(ownerId)).some(link => link.threadId === threadId && link.ownsPullRequest === 1), true)
    const delivered = await result.getTicketResult(replacementId)
    assert.equal(delivered.repositories[0].prUrl, url)
    assert.equal(delivered.repositories[0].status, 'merged')
    assert.deepEqual(delivered.repositories[0].availableMergeMethods, [])
    await settle()
  },
  async answerNotice() {
    const p = await project('answer-notice-project')
    const managerId = await session.create('manager', { projectId: p.id })
    const ask = await db.inbox.enqueueAsk({ type: 'orchestrator', origin: 'manager', projectId: p.id, message: '可以合并吗？' })
    await db.inbox.answerScoped(ask.id, '可以', { type: 'orchestrator' }, now)
    await inbox.deliverAnswers()
    await inbox.deliver()
    const notice = await waitFor(() => runtime.proposals
      .filter(item => item.id === managerId)
      .flatMap(item => item.messages)
      .find(message => message.source.kind === 'supermesh-mailbox'))
    await settle()
    assert.equal(notice.content[0].text, '你有1个未处理邮件。用 inbox_read 读取邮件和项目上下文，处理完成后显式完成邮件。')
    const mail = await db.inbox.findById(`supermesh:answer:${ask.id}`)
    assert.equal(mail?.type, 'manager')
    assert.equal(mail?.kind, 'notice')
    assert.equal(mail?.message, '可以')
    assert.equal((await db.inbox.findById(ask.id)).status, 'done')
    const history = await session.history(managerId)
    assert.equal(history.events.some(event => event.type === 'user/message' && event.data.content.some(part => part.type === 'text' && part.text.includes('[Answer'))), false, 'the answer must not be pasted into the manager conversation')
  },
  async channelNotice() {
    await seedSourceAdmins('github', ['hairyf'])
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const p = await project('channel-notice-project')
    const threadId = 'github:channel-notice:1'
    const triggerId = `${threadId}:comment:1`
    await db.thread.record({ id: threadId, channelId: 'github', refId: 'channel-notice:1', kind: 'issue', title: 'Channel notice', url: 'https://github.com/example/channel-notice/issues/1', createdAt: now, updatedAt: now, projectId: p.id, triage: 'claimed', triagedAt: now })
    await db.trigger.ingest({ id: triggerId, channelId: 'github', threadId, kind: 'comment', actorName: 'hairyf', human: 1, mentioned: 1, text: 'Private channel body', url: 'https://github.com/example/channel-notice/issues/1#issuecomment-1', at: now, ref: null })
    await db.inbox.enqueue({ id: 'channel-notice-mail', type: 'manager', projectId: p.id, origin: 'channel', kind: 'trigger', triggerId, threadId, title: 'Channel notice', message: 'Private channel body' })
    await inbox.deliver()
    const id = (await db.project.findById(p.id)).orchestratorSessionId
    assert.equal(typeof id, 'string')
    await expectWake(id, 1)
    const history = await session.history(id)
    assert.equal(history.events.some(event => event.type === 'user/message' && event.data.content.some(part => part.type === 'text' && part.text.includes('Private channel body'))), false, 'the channel body must not be pasted into the manager conversation')
    const mailbox = await inbox.read(id)
    const mail = mailbox.messages.find(message => message.id === 'channel-notice-mail')
    assert.equal(mail?.message, 'Private channel body')
    assert.equal(mail?.trigger?.actorName, 'hairyf')
    assert.equal(mail?.trigger?.strength, 'explicit')
  },
  async triggerAttribution() {
    const { courier } = await import('@/service/courier.ts')
    const { createGitBinding, github, githubProvider } = await import('@/channel/git/index.ts')
    const { recordThread } = await import('@/channel/_shared/thread.ts')
    await seedSourceAdmins('github', ['hairyf'])
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const p = await project('attribution-project')
    await db.repository.setRemoteUrl(p.repositoryId, 'https://github.com/example/attribution', now)
    const issue = (number, repository) => ({ id: number, number, title: `Issue ${number}`, html_url: `https://github.com/${repository}/issues/${number}`, body: '修复一下', user: { login: 'hairyf', type: 'User' }, created_at: now, updated_at: now })
    const baseline = '1970-01-01T00:00:00.000Z'
    const thread = await recordThread({ channel: 'github', refId: 'example/attribution:5', kind: 'issue', title: 'Attribution', url: 'https://github.com/example/attribution/issues/5', createdAt: now, updatedAt: now, projectId: p.id })
    await courier.ingest(createGitBinding(githubProvider, github).ingestor, thread, issue(5, 'example/attribution'), 'open', baseline, 'open')
    const orchestrator = await session.create('orchestrator', {})
    const mailbox = await inbox.read(orchestrator)
    const mail = mailbox.messages.find(message => message.threadId === thread.id)
    assert.equal(mail?.type, 'orchestrator', 'an unclaimed thread still goes to the orchestrator for triage')
    assert.equal(mail?.projectId, p.id, 'the trigger mail must carry the project its repository maps to')
    assert.equal(mail?.thread?.projectId, p.id)
    assert.equal(mail?.thread?.project?.name, p.name)
    assert.equal(mail?.thread?.repository, 'example/attribution')
    assert.equal(mail?.trigger?.dispositions?.some(item => item.stage === 'admission' && item.outcome === 'admitted'), true, 'mailbox detail exposes the admission decision')
    assert.equal(mail?.trigger?.dispositions?.some(item => item.stage === 'delivery' && item.outcome === 'queued'), true, 'mailbox detail exposes the queued delivery')
    assert.equal(mailbox.projects.find(item => item.id === p.id)?.repository, 'example/attribution', 'projects expose the same normalized repository key as threads')
    // 仓库没有对应项目时邮件里就是空归属：主编排看到的是服务端事实，不需要凭记忆判断。
    const orphan = await recordThread({ channel: 'github', refId: 'example/orphan:6', kind: 'issue', title: 'Orphan', url: 'https://github.com/example/orphan/issues/6', createdAt: now, updatedAt: now })
    await courier.ingest(createGitBinding(githubProvider, github).ingestor, orphan, issue(6, 'example/orphan'), 'open', baseline, 'open')
    const orphanMail = (await inbox.read(orchestrator)).messages.find(message => message.threadId === orphan.id)
    assert.equal(orphanMail?.projectId, null)
    assert.equal(orphanMail?.thread?.project, null)
    assert.equal(orphanMail?.thread?.repository, 'example/orphan')
  },
  async selfTrigger() {
    const { courier } = await import('@/service/courier.ts')
    const { triggerStrength } = await import('@/service/admission.ts')
    const { createGitBinding, github, githubProvider } = await import('@/channel/git/index.ts')
    const { recordThread } = await import('@/channel/_shared/thread.ts')
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, { commitName: 'Supermesh bot', commitEmail: 'bot@example.invalid' }, { name: 'hairyfbot', avatar: null })
    const p = await project('self-trigger-project')
    await db.repository.setRemoteUrl(p.repositoryId, 'https://github.com/example/self-trigger', now)
    const baseline = '1970-01-01T00:00:00.000Z'
    const issue = number => ({ id: 9000 + number, number, title: `Issue ${number}`, html_url: `https://github.com/example/self-trigger/issues/${number}`, body: '主编排在别的仓库自己开的 issue', user: { login: 'hairyfbot', type: 'User' }, created_at: now, updated_at: now })
    const thread = await recordThread({ channel: 'github', refId: 'example/self-trigger:1', kind: 'issue', title: 'Self opened', url: 'https://github.com/example/self-trigger/issues/1', createdAt: now, updatedAt: now, projectId: p.id })
    await db.thread.claim(thread.id, p.id, now)
    const claimed = await db.thread.findById(thread.id)
    await courier.ingest(createGitBinding(githubProvider, github).ingestor, claimed, issue(1), 'open', baseline, 'open')
    const triggerId = `${thread.id}:open:9001`
    const trigger = await db.trigger.findById(triggerId)
    assert.equal(trigger?.actorName, 'hairyfbot')
    assert.equal(trigger?.human, 0)
    assert.equal(await triggerStrength(trigger), 'self')
    const mail = await db.inbox.findById(`${triggerId}:inbox:main`)
    assert.equal(mail?.type, 'orchestrator', 'a self opened issue must reach the orchestrator even when the thread is already claimed')
    assert.equal(mail?.projectId, p.id, 'the mail still carries the project matched by its repository')
    await inbox.deliver()
    const orchestratorId = await session.findOrchestrator()
    await expectWake(orchestratorId, 1)
    const mailbox = await inbox.read(orchestratorId)
    assert.equal(mailbox.messages.find(message => message.id === `${triggerId}:inbox:main`)?.trigger?.strength, 'self')
    const orchestrator = await session.activate(orchestratorId)
    const outcome = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-self-ticket', name: 'dispatch_ticket', arguments: JSON.stringify({ title: '自己开的 issue 直接建票', projectId: p.id, threadIds: [thread.id] }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(outcome.results[0].result.isError, false, 'self strength must pass the dispatch_ticket gate')
    const ticket = (await db.ticket.listAll()).find(row => row.projectId === p.id)
    assert.equal(typeof ticket?.id, 'string')
    assert.equal((await db.ticketThread.listTicketIds(thread.id)).includes(ticket.id), true)
    assert.equal((await db.triggerDisposition.listByTrigger(triggerId)).some(row => row.stage === 'ticket' && row.outcome === 'created' && row.ticketId === ticket.id), true, 'creating a ticket records the result on its source trigger')
    assert.equal((await db.inbox.listByTicket(ticket.id)).filter(row => row.origin === 'system').length, 0, 'dispatch_ticket 不得自动入队系统回执')
    const comment = await recordThread({ channel: 'github', refId: 'example/self-trigger:2', kind: 'issue', title: 'Self comment', url: 'https://github.com/example/self-trigger/issues/2', createdAt: now, updatedAt: now, projectId: p.id })
    const commentRow = { id: 9102, body: '自己补一条评论', html_url: `${comment.url}#issuecomment-9102`, user: { login: 'hairyfbot', type: 'User' }, created_at: now, updated_at: now }
    await courier.ingest(createGitBinding(githubProvider, github).ingestor, comment, commentRow, 'comment', baseline, 'comment')
    const commentTriggerId = `${comment.id}:comment:9102`
    assert.equal(await db.trigger.exists(commentTriggerId), true)
    assert.equal(await triggerStrength(await db.trigger.findById(commentTriggerId)), 'inferred')
    assert.equal(await db.inbox.findById(`${commentTriggerId}:inbox:main`), undefined, 'a bot comment must not wake the orchestrator')
    assert.equal(await db.inbox.findById(`${commentTriggerId}:inbox:${p.id}`), undefined)
    await courier.ingest(createGitBinding(githubProvider, github).ingestor, thread, { ...issue(1), id: 9201, body: '票建好之后再评论' }, 'comment', baseline, 'comment')
    assert.equal(await db.inbox.findById(`${thread.id}:comment:9201:inbox:main`), undefined, 'an already subscribed thread must not let a self comment through')
  },
  async cancelledThread() {
    const { courier } = await import('@/service/courier.ts')
    const { createGitBinding, github, githubProvider } = await import('@/channel/git/index.ts')
    const { recordThread } = await import('@/channel/_shared/thread.ts')
    await seedSourceAdmins('github', ['hairyf'])
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, { commitName: 'Supermesh bot', commitEmail: 'bot@example.invalid' }, { name: 'hairyfbot', avatar: null })
    const p = await project('cancelled-thread-project')
    await db.repository.setRemoteUrl(p.repositoryId, 'https://github.com/example/cancelled-thread', now)
    const baseline = '1970-01-01T00:00:00.000Z'
    const thread = await recordThread({ channel: 'github', refId: 'example/cancelled-thread:1', kind: 'issue', title: 'Cancelled thread', url: 'https://github.com/example/cancelled-thread/issues/1', createdAt: now, updatedAt: now, projectId: p.id })
    await db.thread.claim(thread.id, p.id, now)
    const cancelledId = 'cancelled-thread-ticket'
    await db.ticket.create({ id: cancelledId, projectId: p.id, channelId: 'github', title: '被人叫停的活', description: null, status: 'cancelled', createdAt: now, updatedAt: now, startedAt: now, endedAt: now, paused: 0, prepareError: null })
    await db.ticketThread.link(cancelledId, thread.id, now)
    const comment = (id, login, body, type = 'User') => ({ id, body, html_url: `${thread.url}#issuecomment-${id}`, user: { login, type }, created_at: now, updated_at: now })
    const ingestor = createGitBinding(githubProvider, github).ingestor
    // 人叫停的票保留订阅，但那条线已经停了：票收不到东西，人的话要回到主编排重新分诊。
    await courier.ingest(ingestor, thread, comment(7001, 'hairyf', '这个再开一下'), 'comment', baseline, 'comment')
    const humanTrigger = `${thread.id}:comment:7001`
    assert.notEqual(await db.inbox.findById(`${humanTrigger}:inbox:main`), undefined, 'a human comment on a cancelled thread must reach the orchestrator for triage')
    assert.equal(await db.inbox.findById(`${humanTrigger}:inbox:${p.id}:ticket:${cancelledId}`), undefined, 'a cancelled ticket must not receive the trigger')
    assert.deepEqual(await db.inbox.listByTicket(cancelledId), [], 'a cancelled ticket must stay silent')
    assert.equal((await db.ticketThread.listFollowers(thread.id)).some(row => row.ticketId === cancelledId), true, 'a cancelled ticket keeps its subscription')
    // 机器人说话只作上下文：已取消的票收不到，也不叫醒主编排。
    await courier.ingest(ingestor, thread, comment(7002, 'ci-bot', '构建完成', 'Bot'), 'comment', baseline, 'comment')
    assert.equal(await db.inbox.findById(`${thread.id}:comment:7002:inbox:main`), undefined, 'a bot comment must not wake the orchestrator')
    assert.equal(await db.inbox.findById(`${thread.id}:comment:7002:inbox:${p.id}:ticket:${cancelledId}`), undefined)
    // 主编排重新接受这条话题：分诊和建票都不再被已取消的票挡住。
    const orchestrator = await session.activate(await session.create('orchestrator', {}))
    const triage = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-cancelled-triage', name: 'triage_thread', arguments: JSON.stringify({ threadId: thread.id, action: 'claim', projectId: p.id }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(triage.results[0].result.isError, false, `triage_thread must accept a thread whose only ticket was cancelled: ${JSON.stringify(triage.results[0].result)}`)
    // 触发来源那条仍然摘不掉，但要说清原因和出路，而不是一个互不相干的错。
    const unlink = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-cancelled-unlink', name: 'unlink_thread', arguments: JSON.stringify({ ticketId: cancelledId, threadId: thread.id, reason: '想挂到新票上' }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(unlink.results[0].result.isError, true, 'the trigger source stays attached to the ticket it came from')
    assert.match(JSON.stringify(unlink.results[0].result), /另开一张票/)
    const created = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-cancelled-ticket', name: 'dispatch_ticket', arguments: JSON.stringify({ title: '重新开工', projectId: p.id, threadIds: [thread.id] }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(created.results[0].result.isError, false, `dispatch_ticket must accept a thread whose only ticket was cancelled: ${JSON.stringify(created.results[0].result)}`)
    const reopened = (await db.ticketThread.listFollowers(thread.id)).filter(row => row.status !== 'cancelled')
    assert.equal(reopened.length, 1, 'the new ticket must be the only live subscription')
    const reopenedId = reopened[0].ticketId
    assert.notEqual(reopenedId, cancelledId)
    // 新票跟着之后，同一条话题上的话回到项目编排；同一话题还能继续建新票，但已有活票时不能重复分诊。
    await courier.ingest(ingestor, thread, comment(7003, 'hairyf', '按刚才说的改'), 'comment', baseline, 'comment')
    const followMail = await db.inbox.findById(`${thread.id}:comment:7003:inbox:${p.id}:ticket:${reopenedId}`)
    assert.equal(followMail?.ticketId, reopenedId, 'a live ticket must take the thread back')
    const parallel = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-cancelled-duplicate', name: 'dispatch_ticket', arguments: JSON.stringify({ title: '再来一张', projectId: p.id, threadIds: [thread.id] }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(parallel.results[0].result.isError, false, `a thread with a live ticket must allow another ticket: ${JSON.stringify(parallel.results[0].result)}`)
    assert.equal((await db.ticketThread.listFollowers(thread.id)).length, 3, 'the same thread must keep all three tickets')
    const retriage = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-cancelled-retriage', name: 'triage_thread', arguments: JSON.stringify({ threadId: thread.id, action: 'claim', projectId: p.id }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(retriage.results[0].result.isError, true, 'a live ticket must still block re-triage')
    assert.match(JSON.stringify(retriage.results[0].result), new RegExp(reopenedId))
  },
  async completedThread() {
    const { courier } = await import('@/service/courier.ts')
    const { createGitBinding, github, githubProvider } = await import('@/channel/git/index.ts')
    const { recordThread } = await import('@/channel/_shared/thread.ts')
    await seedSourceAdmins('github', ['hairyf'])
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, { commitName: 'Supermesh bot', commitEmail: 'bot@example.invalid' }, { name: 'hairyfbot', avatar: null })
    const p = await project('completed-thread-project')
    await db.repository.setRemoteUrl(p.repositoryId, 'https://github.com/example/completed-thread', now)
    const baseline = '1970-01-01T00:00:00.000Z'
    const thread = await recordThread({ channel: 'github', refId: 'example/completed-thread:1', kind: 'issue', title: 'Completed thread', url: 'https://github.com/example/completed-thread/issues/1', createdAt: now, updatedAt: now, projectId: p.id })
    await db.thread.claim(thread.id, p.id, now)
    const researchId = 'completed-thread-research'
    await db.ticket.create({ id: researchId, projectId: p.id, channelId: 'github', title: '调研兼容方案', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    await db.ticketThread.link(researchId, thread.id, now)
    const { authorization } = await import('@/service/authorization.ts')
    await authorization.confirm(researchId)
    await db.ticket.finish(researchId, 'done', now, now)
    const comment = (id, login, body, type = 'User') => ({ id, body, html_url: `${thread.url}#issuecomment-${id}`, user: { login, type }, created_at: now, updated_at: now })
    const ingestor = createGitBinding(githubProvider, github).ingestor
    // 做完的票保留订阅：人在原话题继续说话，即使没 @ bot 也恢复这张票。
    await courier.ingest(ingestor, thread, comment(8001, 'hairyf', '就按你这个方向做'), 'comment', baseline, 'comment')
    const approvalTrigger = `${thread.id}:comment:8001`
    assert.equal((await db.inbox.findById(`${approvalTrigger}:inbox:${p.id}:ticket:${researchId}`))?.ticketId, researchId, 'a human follow-up without a mention must revive the done ticket and reach its manager')
    assert.equal(await db.inbox.findById(`${approvalTrigger}:inbox:main`), undefined, 'a done ticket still holds the thread against re-triage')
    assert.equal((await db.ticket.findById(researchId))?.status, 'queued', 'the done ticket must be revived without a mention')
    const revivedWorker = (await db.worker.listByTicket(researchId)).at(-1)
    assert.equal(revivedWorker?.status, 'queued', 'reviving the ticket must queue a worker')
    assert.equal(revivedWorker?.priority, 'human', 'the human follow-up must queue work at human priority')
    await db.worker.end(revivedWorker.id, 'stopped', new Date().toISOString())
    await db.ticket.finish(researchId, 'done', now, now)
    // 做完的票不占话题：调研结论获批后，主编排可以在同一条话题上开实施票。
    const orchestrator = await session.activate(await session.create('orchestrator', {}))
    const created = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-completed-ticket', name: 'dispatch_ticket', arguments: JSON.stringify({ title: '按调研结论做兼容构建', projectId: p.id, threadIds: [thread.id] }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(created.results[0].result.isError, false, `dispatch_ticket must accept a thread whose only ticket is done: ${JSON.stringify(created.results[0].result)}`)
    const followers = await db.ticketThread.listFollowers(thread.id)
    assert.equal(followers.length, 2, 'the done ticket keeps its subscription while the new ticket joins it')
    assert.equal(followers[0].ticketId, researchId, 'the research ticket stays as the trigger source')
    const implementationId = followers[1].ticketId
    assert.notEqual(implementationId, researchId)
    assert.equal(followers.filter(row => row.ticketId === implementationId).length, 1, 'the new ticket must be the current line on the thread')
    // 新票跟着之后，同一条话题上的话回到项目编排，并挂在这张票上。
    await courier.ingest(ingestor, thread, comment(8002, 'hairyf', '开始吧'), 'comment', baseline, 'comment')
    assert.equal((await db.inbox.findById(`${thread.id}:comment:8002:inbox:${p.id}:ticket:${implementationId}`))?.ticketId, implementationId, 'the live ticket must take the thread')
    // 已有活票且没有明确指向旧票时只跟进活票，更早的调研票保持结束。
    await courier.ingest(ingestor, thread, comment(8003, 'hairyf', '@hairyfbot 继续'), 'comment', baseline, 'comment')
    assert.equal((await db.ticket.findById(researchId))?.status, 'done', 'an older done ticket must stay finished')
    assert.deepEqual((await db.worker.listByTicket(researchId)).filter(row => row.status !== 'ended'), [], 'an older done ticket must not queue another worker')
    assert.equal((await db.worker.listByTicket(researchId)).length, 1, 'the revived run history stays attached to its original worker record')
    assert.equal((await db.inbox.findById(`${thread.id}:comment:8003:inbox:${p.id}:ticket:${implementationId}`))?.ticketId, implementationId)
    // 同一话题允许继续新建独立工单。
    const parallel = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-completed-duplicate', name: 'dispatch_ticket', arguments: JSON.stringify({ title: '再来一张', projectId: p.id, threadIds: [thread.id] }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(parallel.results[0].result.isError, false, `a thread with a live ticket must allow another ticket: ${JSON.stringify(parallel.results[0].result)}`)
    assert.equal((await db.ticketThread.listFollowers(thread.id)).length, 3, 'the completed and live tickets must keep the new ticket alongside them')
  },
  async ticketOwnership() {
    const { triggerRouting } = await import('@/service/trigger-routing.ts')
    const p = await project('ownership-project')
    await db.insertInto('channel').values({ id: 'ds-bot', name: 'DS Bot', enabled: 1, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const threadId = 'ds-bot:group:room:session-owner-1:session-owner-2'
    const thread = await db.thread.record({ id: threadId, channelId: 'ds-bot', projectId: p.id, refId: 'group:room:session-owner-1:session-owner-2', kind: 'chat', title: 'Parallel tasks', url: `thread/${threadId}`, createdAt: now, updatedAt: now, triage: 'claimed', triagedAt: now })
    const first = await db.ticket.createWithThreads(p.id, 'First parallel task', [threadId])
    const second = await db.ticket.createWithThreads(p.id, 'Second parallel task', [threadId])
    const triggerId = `${threadId}:msg:ownership-1`
    await db.trigger.ingest({ id: triggerId, channelId: 'ds-bot', threadId, kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: 'Handle this as a new task', url: `thread/${threadId}`, at: now, ref: 'ownership-1' })
    const trigger = await db.trigger.findById(triggerId)
    assert.equal(await triggerRouting.dispatchToSubscribedTickets(triggerId, thread, thread.title, trigger.text), true)
    assert.equal((await db.inbox.listByTicket(first.id)).filter(row => row.triggerId === triggerId).length, 1)
    assert.equal((await db.inbox.listByTicket(second.id)).filter(row => row.triggerId === triggerId).length, 1)

    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    const firstWorker = await db.worker.queue(first.id, p.id)
    const secondWorker = await db.worker.queue(second.id, p.id)
    const secondAgent = await session.activate(await session.create('worker', { sessionId: secondWorker.id, ticketId: second.id, projectId: p.id, directory: p.directory }))
    let sequence = 0
    async function invoke(agent, name, args) {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `ownership-${++sequence}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(15000),
        agent,
      })
      return outcome.results[0].result
    }
    const firstHandback = await invoke(manager, 'hand_back_trigger', { ticketId: first.id, triggerId, reason: 'Not part of the first task' })
    assert.equal(firstHandback.isError, false, `manager handback must succeed: ${JSON.stringify(firstHandback)}`)
    assert.equal(await triggerRouting.owners(triggerId).then(owners => owners.length), 1)
    assert.equal(await db.inbox.findById(`${triggerId}:inbox:main:reassess`), undefined)
    const wrongTicket = await invoke(secondAgent, 'hand_back_trigger', { ticketId: first.id, triggerId, reason: 'Wrong ticket' })
    assert.equal(wrongTicket.isError, true, 'a worker must only hand back its own ticket')
    const secondHandback = await invoke(secondAgent, 'hand_back_trigger', { triggerId, reason: 'Not part of the second task' })
    assert.equal(secondHandback.isError, false, `worker handback must succeed: ${JSON.stringify(secondHandback)}`)
    assert.equal((await db.inbox.findById(`${triggerId}:inbox:main:reassess`))?.ticketId, null)
    assert.equal((await db.triggerRoute.find(triggerId))?.requeued, true)
    const ownershipRoute = await db.triggerRoute.find(triggerId)
    assert.deepEqual(ownershipRoute?.fanout, [first.id, second.id])
    const ownershipTrace = await db.triggerDisposition.listByTrigger(triggerId)
    assert.equal(ownershipTrace.filter(row => row.stage === 'handback').length, 2, 'each ticket handback is recorded once')
    assert.equal(ownershipTrace.some(row => row.stage === 'reassess' && row.outcome === 'queued'), true, 'reassessment queuing is recorded')
    assert.equal(ownershipTrace.some(row => row.stage === 'reassess' && row.outcome === 'waiting' && row.reason.includes(second.id)), true)
    assert.notEqual(await db.inbox.findById(`supermesh:handback:${triggerId}:${second.id}`), undefined)
    assert.notEqual(firstWorker.id, secondWorker.id)
  },
  async inboxPushToggle() {
    const { setting } = await import('@/service/setting.ts')
    const p = await project('push-toggle-project')
    const notices = () => runtime.proposals.flatMap(item => item.messages).filter(message => message.source.kind === 'supermesh-mailbox')
    assert.equal((await setting.load()).inboxPush, true, 'Inbox 推送必须默认开启')
    await setting.save({ inboxPush: false })
    await enqueue('push-orchestrator', 'orchestrator')
    await enqueue('push-manager', 'manager', { projectId: p.id })
    await inbox.deliver()
    await settle()
    const orchestrator = await session.findOrchestrator()
    const manager = (await db.project.findById(p.id)).orchestratorSessionId
    assert.equal(typeof orchestrator, 'string', '关闭推送后邮件仍要投进主编排会话')
    assert.equal(typeof manager, 'string', '关闭推送后邮件仍要投进项目编排会话')
    assert.equal(notices().length, 0, '关闭后不得推送任何 Inbox 通知')
    // 只停推送不停接收：邮箱照常可读，邮件仍待处理。
    assert.equal((await inbox.peek(orchestrator)).pendingCount, 1)
    assert.equal((await inbox.peek(manager)).pendingCount, 1)
    assert.equal((await inbox.read(manager)).messages[0].message, 'Private payload push-manager')
    await setting.save({ inboxPush: true })
    await inbox.deliver()
    await expectWake(orchestrator, 1)
    await expectWake(manager, 1)
    await inbox.deliver()
    await settle()
    assert.equal(notices().length, 2, '同一批待处理邮件只推一条，重复投递不得刷屏')
  },
  async trustedHostOrigin() {
    const { H3 } = await import('h3')
    const { authorize } = await import('@/server/index.ts')
    const owner = runtime.ctx.connection.createPeer({ principal: { kind: 'owner' } })
    const disposeAuthentication = runtime.ctx.connection.authentication.register({
      authenticate: (request) => {
        const { headers } = request
        const credential = typeof headers.get === 'function' ? headers.get('x-supermesh-test-owner') : headers['x-supermesh-test-owner']
        return credential === '1' ? owner : undefined
      },
    })
    const authenticated = { 'x-supermesh-test-owner': '1' }

    const app = new H3()
    app.use((event) => {
      event.context.__host_instance = {
        context: runtime.ctx,
        options: { admit: event => runtime.ctx.connection.admit({ headers: event.req.headers }) },
      }
    })
    app.use(authorize)
    app.get('/api/supermesh/ping', () => ({ ok: true }))

    const call = headers => app.fetch(new Request('http://127.0.0.1/api/supermesh/ping', { headers }))

    const loopback = await call({ host: '127.0.0.1', origin: 'http://127.0.0.1', ...authenticated })
    assert.equal(loopback.status, 200)
    assert.equal(loopback.headers.get('cache-control'), 'no-store')

    const trusted = await call({ host: 'assistant.example.com', origin: 'https://assistant.example.com', ...authenticated })
    assert.equal(trusted.status, 200)

    const unauthenticated = await call({ host: 'assistant.example.com', origin: 'https://assistant.example.com' })
    assert.equal(unauthenticated.status, 401)
    assert.equal((await unauthenticated.json()).message, 'owner_required')

    const untrustedHost = await call({ host: 'evil.example.com', origin: 'https://evil.example.com', ...authenticated })
    assert.equal(untrustedHost.status, 403)
    assert.equal((await untrustedHost.json()).message, 'origin_denied')

    const crossOrigin = await call({ host: 'assistant.example.com', origin: 'https://evil.example.com', ...authenticated })
    assert.equal(crossOrigin.status, 403)
    assert.equal((await crossOrigin.json()).message, 'origin_denied')

    await disposeAuthentication()
  },
  async pluginStartup() {
    const { getServerContext } = await import('dsh-h3/utils')
    const { default: status } = await import('@/server/routes/status.get.ts')
    const ctx = getServerContext(server)
    assert.equal(ctx.webServer.port, undefined)
    const response = await status.fetch(new Request('http://127.0.0.1/api/supermesh/status'))
    assert.equal(response.status, 200)
    assert.equal((await response.json()).state, 'idle')
    const skillsDirectory = join(process.cwd(), 'channel-skills')
    await mkdir(skillsDirectory, { recursive: true })
    await initRepository(skillsDirectory)
    await git('git', ['remote', 'add', 'origin', 'https://github.com/example/channel-skills.git'], { cwd: skillsDirectory })
    const p = await project('channel-skills', true, 'https://github.com/example/channel-skills.git')
    const ordinary = await ctx.sessionController.create({ workspaceId: p.workspaceId, agentPreset: 'standard' })
    const check = async (agent, allowed) => {
      const lookup = { scope: agent, cwd: p.directory }
      const skills = await runtime.ctx.skills.list(lookup)
      assert.equal((await runtime.ctx.skills.get('supermesh', lookup))?.invocation.modelInvocable, false)
      for (const name of channels) {
        assert.equal(skills.filter(item => item.name === name).length, allowed ? 1 : 0, name)
        const loaded = await runtime.ctx.skills.get(name, lookup)
        assert.equal(loaded?.name, allowed ? name : undefined, name)
      }
      if (!agent)
        return
      const catalog = await runtime.ctx.sessionSkillCatalog.list({ sessionId: agent.id }, AbortSignal.timeout(15000))
      for (const name of channels)
        assert.equal(catalog.skills.some(item => item.name === name), allowed, name)
    }
    const checkInvocation = async (agent, allowed, stage) => {
      const name = channels[0]
      const prompt = async (text) => {
        await runtime.ctx.sessionController.prompt({ sessionId: agent.id, content: [{ type: 'text', text }], mode: 'queue', requestId: `${stage}:${text}` }, AbortSignal.timeout(15000))
        await agent.whenIdle()
        return runtime.proposals.findLast(item => item.id === agent.id).messages
      }
      const messages = await prompt('检查渠道技能可见性')
      for (const key of channels)
        assert.equal(messages.some(message => message.source.kind === 'skill-catalog' && message.source.entries.some(entry => entry.name === key)), allowed, key)
      assert.ok(!messages.some(message => message.source.kind === 'skill-invocation'))
      for (const key of channels) {
        const result = await runtime.ctx.tools.execute({ agent, signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: `${stage}-${key}`, name: 'skill', arguments: JSON.stringify({ name: key }) }] })
        assert.equal(result.results[0].result.isError, !allowed, key)
      }
      const slash = await prompt(`/${name}`)
      assert.equal(slash.some(message => message.source.kind === 'skill-invocation' && message.source.name === name), allowed)
    }
    await check(undefined, false)
    const agent = ctx.agents.get(ordinary.sessionId)
    assert.ok(agent)
    await check(agent, false)
    await checkInvocation(agent, false, 'ordinary')
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, { commitName: '', commitEmail: '' }, null)
    await db.ticket.create({ id: 'skills', projectId: p.id, channelId: 'github', title: 'skills', status: 'queued', createdAt: now, updatedAt: now })
    const { id } = await db.worker.queue('skills', p.id, true)
    await db.ticket.setPaused('skills', true, now)
    await session.create('worker', { sessionId: id, ticketId: 'skills', projectId: p.id })
    const worker = await session.activate(id)
    await check(worker, true)
    await checkInvocation(worker, true, 'internal')
    await check(agent, false)
    await check(undefined, false)
    await runtime.close()
    runtime = undefined
    runtime = await start()
    await check(await session.activate(id), true)
    const resumed = await runtime.ctx.sessionController.resolveAgent(ordinary.sessionId)
    assert.ok('agent' in resumed)
    await check(resumed.agent, false)
    await checkInvocation(resumed.agent, false, 'resumed')
  },
  async workerRoleReload() {
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const fixture = await prepareWorkerRoleShell('role-reload')
    const { shell } = await import('@/service/shell.ts')
    await shell.refresh()
    const ticketId = 'role-reload-ticket'
    await db.ticket.create({ id: ticketId, projectId: fixture.projectId, channelId: 'github', title: ticketId, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    await db.ticket.setPaused(ticketId, true, now)
    const worker = { id: crypto.randomUUID() }
    await db.insertInto('worker').values({
      id: worker.id,
      ticketId,
      status: 'queued',
      priority: 'background',
      createdAt: now,
      startedAt: null,
      endedAt: null,
      title: ticketId,
      endedReason: null,
      workspaceDir: null,
      directCheckout: 0,
      reportState: null,
      report: null,
      reportAt: null,
      backgroundUntil: null,
      recoveryNote: null,
      retryAttempts: 0,
      retryAt: null,
    }).execute()
    await session.create('worker', { sessionId: worker.id, ticketId, projectId: fixture.projectId, directory: fixture.linked })
    const agent = await session.activate(worker.id)
    const { assembleContextFor } = await import('@deepseek-ai/dsh-agent')
    const callShell = async (command) => {
      const batch = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `role-reload-${Math.random()}`, name: dialect, arguments: JSON.stringify({ command, description: 'Verify reloaded Worker role runtime', workdir: fixture.linked }) }],
        signal: AbortSignal.timeout(30000),
        agent,
      })
      return batch.results[0].result
    }
    const run = async (command) => {
      const result = await callShell(command)
      assert.equal(result.isError, false, JSON.stringify(result.error ?? result))
      return { code: result.value.exitCode, output: result.value.stdout.text, error: result.value.stderr.text }
    }
    const check = async (stage) => {
      assert.equal(session.roleOf(agent), 'worker', `${stage}: worker role must be recovered from persisted binding`)
      const assembly = await agent.ctx.systemPrompt.assemble(assembleContextFor(agent))
      assert.equal(assembly.sections.filter(section => section.name === 'supermesh:worker').length, 1, `${stage}: worker prompt must be installed once`)
      const prompt = assembly.sections.find(section => section.name === 'supermesh:worker')
      assert.ok(prompt?.text.length > 0, `${stage}: worker prompt must not be empty`)
      const tools = new Set(assembly.tools.map(tool => tool.name))
      for (const name of ['read_channel', 'hand_back_trigger', 'report', 'ask'])
        assert.equal(assembly.tools.filter(tool => tool.name === name).length, 1, `${stage}: worker tool ${name} must be installed once`)
      assert.ok(tools.has('read_channel') && tools.has('hand_back_trigger') && tools.has('report') && tools.has('ask'), `${stage}: four worker tools must exist`)
      assert.ok(assembly.contexts.some(item => item.name === 'supermesh:chat-environment' && item.text.length > 0), `${stage}: chat environment context must be installed`)
      assert.equal(runtime.ctx.shellEnv.collect({ agent }).DSH_SUPERMESH_ROLE, 'worker', `${stage}: role marker must be collected`)
      const skills = await runtime.ctx.sessionSkillCatalog.list({ sessionId: agent.id }, AbortSignal.timeout(15000))
      assert.equal(skills.skills.filter(item => item.name === 'create-pr').length, 1, `${stage}: worker skill must be installed once`)
      const which = await run(dialect === 'pwsh' ? '(Get-Command gh).Source' : 'command -v gh')
      assert.equal(which.code, 0, `${stage}: gh must resolve from the role PATH: ${JSON.stringify(which)}`)
      assert.match(which.output.replaceAll('\\', '/'), /role-cli\/bin\/gh(?:\.cmd)?/i)
      const token = await run('gh auth token')
      assert.equal(token.code, 0, `${stage}: gh auth token must succeed: ${JSON.stringify(token)}`)
      assert.equal(token.output.trim(), fixture.botToken, `${stage}: gh must use the isolated bot credential`)
      assert.equal(token.output.includes(fixture.personalToken), false)
      const identity = await run('git config user.name && git config user.email')
      assert.equal(identity.code, 0, `${stage}: git identity must resolve: ${JSON.stringify(identity)}`)
      assert.equal(identity.output.includes(fixture.metadata.commitName), true)
      assert.equal(identity.output.includes(fixture.metadata.commitEmail), true)
      return assembly
    }
    await check('initial')
    await runtime.reload()
    await check('reloaded')
    await runtime.reload()
    await check('reloaded-again')
    await db.ticket.save(ticketId, { status: 'cancelled', updatedAt: new Date().toISOString() })
    await session.send(worker.id, '继续核实', 'queue', 'owner-role-reload-check')
    await agent.whenIdle()
    const notice = agent.session.snapshotEvents().filter(event => event.type === 'user/message').at(-1)
    assert.equal(notice?.data.source.kind, 'supermesh-worker', 'reloaded pre-step must reject an owner prompt on a terminal ticket')
    assert.match(notice.data.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n'), /已取消/)
    await db.deleteFrom('worker').where('id', '=', worker.id).execute()
    await runtime.reload()
    assert.equal(session.roleOf(agent), null, 'deleted worker binding must no longer be reported as a confirmed role')
    for (const command of [
      'git push origin dsh/shell-test',
      'gh pr create --repo example/supermesh-shell --base main --head dsh/shell-test',
      'gh api user',
    ]) {
      const result = await callShell(command)
      assert.equal(result.isError, true, `missing worker role must block publishing: ${command}`)
      assert.match(result.error.message, /Worker 身份|角色环境/)
      assert.equal(JSON.stringify(result).includes(fixture.personalToken), false)
    }
  },
  async workerSkillAccess() {
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const directory = join(process.cwd(), 'worker-skills')
    await mkdir(directory, { recursive: true })
    await initRepository(directory)
    await git('git', ['remote', 'add', 'origin', 'https://github.com/example/worker-skills.git'], { cwd: directory })
    const p = await project('worker-skills', true, 'https://github.com/example/worker-skills.git')
    const ticketId = 'worker-skills-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, status: 'queued', createdAt: now, updatedAt: now })
    const { id } = await db.worker.queue(ticketId, p.id, false)
    await db.ticket.setPaused(ticketId, true, now)
    await session.create('worker', { sessionId: id, ticketId, projectId: p.id })
    const check = async (stage) => {
      const agent = runtime.ctx.agents.get(SessionId(id))
      assert.ok(agent, stage)
      const catalog = await runtime.ctx.sessionSkillCatalog.list({ sessionId: agent.id }, AbortSignal.timeout(15000))
      assert.equal(catalog.skills.filter(item => item.name === 'create-pr' && item.modelInvocable).length, 1, `${stage} skills/list`)
      for (const name of channels)
        assert.equal(catalog.skills.filter(item => item.name === name).length, 1, `${stage} ${name}`)
      await session.send(id, '检查技能列表', 'queue', `check:${stage}`)
      await agent.whenIdle()
      const plain = runtime.proposals.at(-1).messages
      assert.ok(plain.some(message => message.source.kind === 'skill-catalog' && message.source.entries.some(entry => entry.name === 'create-pr')))
      assert.ok(!plain.some(message => message.source.kind === 'skill-invocation'))
      const result = await runtime.ctx.tools.execute({ agent, signal: AbortSignal.timeout(15000), calls: [{ type: 'tool-call', id: `load-${stage}`, name: 'skill', arguments: JSON.stringify({ name: 'create-pr' }) }] })
      const response = result.results[0].result
      assert.equal(response.isError, false, JSON.stringify(response.content))
      const definition = await runtime.ctx.skills.get('create-pr', { scope: agent, cwd: runtime.ctx.workingDirectory.get(agent.session) })
      assert.equal(definition.provider, 'supermesh-worker')
      assert.ok(response.content.some(part => part.type === 'text' && part.text.includes(definition.content.trim())))
      await session.send(id, '/create-pr', 'queue', `slash:${stage}`)
      await agent.whenIdle()
      const invoked = runtime.proposals.at(-1).messages.filter(message => message.source.kind === 'skill-invocation' && message.source.name === 'create-pr')
      assert.equal(invoked.length, 1)
      assert.ok(invoked[0].content.some(part => part.type === 'text' && part.text.includes(definition.content.trim())))
      for (const file of ['pr-body.md', 'visual-evidence.md']) {
        assert.ok(definition.content.includes(file))
        assert.ok((await readFile(join(definition.resourceBase.path, 'references', file), 'utf8')).trim())
      }
    }
    await check('new')
    const ordinary = await runtime.ctx.sessionController.create({ workspaceId: p.workspaceId, agentPreset: 'standard' })
    const catalog = await runtime.ctx.sessionSkillCatalog.list({ sessionId: ordinary.sessionId }, AbortSignal.timeout(15000))
    assert.ok(!catalog.skills.some(item => item.name === 'create-pr'))
    await runtime.close()
    runtime = undefined
    runtime = await start()
    await session.activate(id)
    await check('resumed')
    await runtime.close()
    runtime = undefined
    runtime = await start({ resumeBeforePlugin: id })
    await check('already-live')
  },
  async roleSkills() {
    const { scopeOf } = await import('@deepseek-ai/dsh-scope')
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, { commitName: 'Supermesh bot', commitEmail: 'bot@example.invalid' }, { name: 'hairyfbot', avatar: null })
    const p = await project('skills-project')
    const unbound = await runtime.ctx.sessionController.create({ workspaceId: p.workspaceId, agentPreset: 'manager' })
    assert.equal(await session.resolve(unbound.sessionId), null)
    const agent = runtime.ctx.agents.get(unbound.sessionId)
    assert.ok(agent)
    const unboundSkills = await runtime.ctx.skills.list({ scope: agent, cwd: p.directory })
    assert.ok(!unboundSkills.some(item => channels.includes(item.name)))
    const orchestratorId = await session.create('orchestrator', {})
    const managerId = await session.create('manager', { projectId: p.id })
    const orchestrator = await session.activate(orchestratorId)
    const manager = await session.activate(managerId)

    await db.ticket.create({ id: 'T-SK-1', projectId: p.id, channelId: 'github', title: 'Skill check', status: 'queued', createdAt: now, updatedAt: now })
    const workerRow = await db.worker.queue('T-SK-1', p.id, false)
    await session.create('worker', { sessionId: workerRow.id, ticketId: 'T-SK-1', projectId: p.id, directory: p.directory })
    const worker = await session.activate(workerRow.id)

    const [orchestratorSkills, managerSkills, workerSkills] = await Promise.all([
      runtime.ctx.skills.list({ scope: scopeOf(orchestrator.ctx), cwd: p.directory }),
      runtime.ctx.skills.list({ scope: scopeOf(manager.ctx), cwd: p.directory }),
      runtime.ctx.skills.list({ scope: scopeOf(worker.ctx), cwd: p.directory }),
    ])
    const names = list => list.map(item => item.name)

    for (const required of ['triage', 'review', 'simplify']) {
      assert.ok(names(managerSkills).includes(required), `manager must load ${required}`)
      assert.ok(!names(orchestratorSkills).includes(required), `orchestrator must not load ${required}`)
      assert.ok(!names(workerSkills).includes(required), `worker must not load ${required}`)
      const loaded = await runtime.ctx.skills.get(required, { scope: scopeOf(manager.ctx), cwd: p.directory })
      assert.equal(loaded?.name, required)
      assert.equal(loaded?.invocation.modelInvocable, true)
      assert.equal(loaded?.invocation.userInvocable, true)
    }

    assert.ok(names(workerSkills).includes('create-pr'), 'worker must load create-pr')
    assert.ok(!names(orchestratorSkills).includes('create-pr'), 'orchestrator must not load create-pr')
    assert.ok(!names(managerSkills).includes('create-pr'), 'manager must not load create-pr')
    const createPr = await runtime.ctx.skills.get('create-pr', { scope: scopeOf(worker.ctx), cwd: p.directory })
    assert.equal(createPr?.name, 'create-pr')
    assert.equal(createPr?.invocation.modelInvocable, true)
    assert.equal(createPr?.invocation.userInvocable, true)
    assert.equal(createPr?.resourceBase?.kind, 'directory')
    assert.equal(existsSync(join(createPr.resourceBase.path, 'references', 'pr-body.md')), true)
    assert.equal(existsSync(join(createPr.resourceBase.path, 'references', 'visual-evidence.md')), true)

    for (const name of ['supermesh', ...channels]) {
      for (const [label, agent, skills] of [
        ['orchestrator', orchestrator, orchestratorSkills],
        ['manager', manager, managerSkills],
        ['worker', worker, workerSkills],
      ]) {
        assert.ok(names(skills).includes(name), `${label} must load ${name}`)
        const loaded = await runtime.ctx.skills.get(name, { scope: scopeOf(agent.ctx), cwd: p.directory })
        assert.equal(loaded?.name, name, `${label} must get ${name}`)
      }
    }
  },
  async inboxListReadOnly() {
    const p = await project('inbox-list-project')
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    const mail = await db.inbox.enqueue({ id: 'inbox-list-readonly', type: 'manager', projectId: p.id, origin: 'worker', kind: 'notice', title: '进度摘要', message: '第一行摘要\n第二行完整正文不应出现在摘要里' })
    const outcome = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-inbox-list', name: 'inbox_list', arguments: '{}' }],
      signal: AbortSignal.timeout(15000),
      agent: manager,
    })
    const result = outcome.results[0].result
    assert.equal(result.isError, false, JSON.stringify(result))
    const text = result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
    const refs = await references.load()
    assert.ok(text.includes(refs.short('i', mail.id)), text)
    assert.ok(text.includes('进度摘要'), text)
    assert.equal(text.includes('第二行完整正文'), false, 'inbox_list must return a summary instead of the full body')
    const before = await db.inbox.findById(mail.id)
    assert.equal(before.readAt, null, 'inbox_list must not mark mail read')
    assert.equal(before.status, 'pending', 'inbox_list must not complete mail')
    const killed = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-inbox-list-kill', name: 'inbox_kill', arguments: JSON.stringify({ ids: [refs.short('i', mail.id)] }) }],
      signal: AbortSignal.timeout(15000),
      agent: manager,
    })
    assert.equal(killed.results[0].result.isError, false, JSON.stringify(killed.results[0].result))
    assert.equal((await db.inbox.findById(mail.id)).status, 'done')
  },
  async managerLinkTicket() {
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const p = await project('link-ticket-project')
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    for (const [id, title] of [['T-LINK-A', '依赖方'], ['T-LINK-B', '前置票']])
      await db.ticket.create({ id, projectId: p.id, channelId: 'github', title, description: null, status: 'running', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const call = (id, args) => runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id, name: 'link_ticket', arguments: JSON.stringify(args) }],
      signal: AbortSignal.timeout(15000),
      agent: manager,
    })
    const missingKind = await call('call-link-missing-kind', { ticketId: 'T-LINK-A', relatedId: 'T-LINK-B' })
    assert.equal(missingKind.results[0].result.isError, true, 'kind is required')
    const depends = await call('call-link-depends', { ticketId: 'T-LINK-A', relatedId: 'T-LINK-B', kind: 'depends' })
    assert.equal(depends.results[0].result.isError, false, JSON.stringify(depends.results[0].result))
    assert.deepEqual((await db.ticketLink.listDependsOn('T-LINK-A')).map(link => link.relatedId), ['T-LINK-B'])
    assert.deepEqual((await db.ticketLink.listDependsOn('T-LINK-B')).map(link => link.relatedId), [])
    assert.equal((await db.ticket.findById('T-LINK-A')).status, 'queued', 'depends must queue ticketId until relatedId completes')
    assert.equal((await db.ticket.findById('T-LINK-B')).status, 'running')
    const relates = await call('call-link-relates', { ticketId: 'T-LINK-B', relatedId: 'T-LINK-A', kind: 'relates' })
    assert.equal(relates.results[0].result.isError, false, JSON.stringify(relates.results[0].result))
    const links = await db.ticketLink.listByTicket('T-LINK-B')
    assert.equal(links.some(link => link.kind === 'relates' && link.relatedId === 'T-LINK-A'), true)
  },
  async delegateManagerWorkflow() {
    const { setting } = await import('@/service/setting.ts')
    await setting.save({ inferred: 'observe' })
    await seedSourceAdmins('github', ['alice'])
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, { commitName: 'Supermesh bot', commitEmail: 'bot@example.invalid' }, { name: 'hairyfbot', avatar: null })
    const enabled = await project('route-enabled', true)
    const disabled = await project('route-disabled', false)
    const orchestratorId = await session.create('orchestrator', {})
    const orchestrator = await session.activate(orchestratorId)
    const managerId = await session.create('manager', { projectId: enabled.id })
    const manager = await session.activate(managerId)

    await db.thread.record({
      id: 'github:org/route:10',
      channelId: 'github',
      projectId: null,
      refId: 'org/route:10',
      kind: 'issue',
      title: 'Triage backlog',
      url: 'https://github.com/org/route/issues/10',
      createdAt: now,
      updatedAt: now,
      triagedAt: null,
    })
    await db.trigger.ingest({
      id: 'github:org/route:10:comment:1',
      channelId: 'github',
      threadId: 'github:org/route:10',
      kind: 'comment',
      actorName: 'alice',
      human: 1,
      mentioned: 0,
      text: 'inferred candidate',
      url: 'https://github.com/org/route/issues/10#issuecomment-1',
      at: now,
      ref: null,
    })
    const inferredDenied = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-delegate-inferred', name: 'dispatch_ticket', arguments: JSON.stringify({ projectId: enabled.id, workflow: 'query', message: '查询 issue 状态', threadId: 'github:org/route:10', triggerId: 'github:org/route:10:comment:1' }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(inferredDenied.results[0].result.isError, true, 'inferred trigger must be rejected when inferred != auto')

    const disabledDenied = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-delegate-disabled', name: 'dispatch_ticket', arguments: JSON.stringify({ projectId: disabled.id, workflow: 'query', message: '查询 PR 状态' }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(disabledDenied.results[0].result.isError, true, 'disabled project must be rejected')

    await db.trigger.ingest({
      id: 'github:org/route:10:comment:2',
      channelId: 'github',
      threadId: 'github:org/route:10',
      kind: 'comment',
      actorName: 'alice',
      human: 1,
      mentioned: 1,
      text: '@bot 请帮我查一下仓库当前有哪些 open issues',
      url: 'https://github.com/org/route/issues/10#issuecomment-2',
      at: new Date(Date.now() + 1000).toISOString(),
      ref: null,
    })
    const delegated = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-delegate-ok', name: 'dispatch_ticket', arguments: JSON.stringify({ projectId: enabled.id, workflow: 'query', message: '只读查询：请列出仓库 open issues 现状', threadId: 'github:org/route:10', triggerId: 'github:org/route:10:comment:2' }) }],
      signal: AbortSignal.timeout(15000),
      agent: orchestrator,
    })
    assert.equal(delegated.results[0].result.isError, false, `dispatch_ticket workflow must succeed: ${JSON.stringify(delegated.results[0].result)}`)
    assert.equal((await db.ticket.listFiltered({ projectId: enabled.id })).length, 0, 'delegating a workflow to a manager must not create a ticket')

    const mailbox = await inbox.read(managerId)
    assert.equal(mailbox.messages.length, 1)
    assert.match(mailbox.messages[0].title, /\[workflow:query\]/)
    assert.equal(mailbox.messages[0].triggerId, 'github:org/route:10:comment:2')

    // 项目编排即使话题尚未写 projectId，也能回复主编排显式委派的 triggerId。
    await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-read-delegated', name: 'read_channel', arguments: JSON.stringify({ resource: 'thread/github:org/route:10', view: 'meta' }) }],
      signal: AbortSignal.timeout(15000),
      agent: manager,
    })
    const replied = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-reply-delegated', name: 'send_channel', arguments: JSON.stringify({ purpose: 'ack', triggerId: 'github:org/route:10:comment:2', text: '收到，开始按 triage 流程整理仓库 open issues。' }) }],
      signal: AbortSignal.timeout(15000),
      agent: manager,
    })
    assert.equal(replied.results[0].result.isError, false, `manager must be able to reply on delegated trigger: ${JSON.stringify(replied.results[0].result)}`)

    // 复用项目编排会话：再次调用 session.create('manager', { projectId }) 返回同一个会话 ID。
    const reopened = await session.create('manager', { projectId: enabled.id })
    assert.equal(reopened, managerId, 'opening an existing manager session must reuse it')
  },
  /**
   * 建树遇到瞬时 ref lock / 残留目录时，自动清理本次失败的 lock 与 worktree 残留并短退避重试，
   * 仍在同一个分支名上建树成功，不撞 already exists 也不凭空跳后缀。
   */
  async worktreeTransientLockRetry() {
    const p = await project('worktree-retry-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    const ticketId = 'worktree-retry-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: 'Transient lock retry', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })

    // 模拟 Windows 上瞬时锁冲突 + 残留 admin 目录：首次 git worktree add 会因 .lock 报 cannot lock ref，
    // 且 prepareDirectory 会留下空 checkout 目录；重试前清理完所有残留后第二次应以原分支名成功。
    const lockFile = join(p.directory, '.git', 'refs', 'heads', 'dsh', 'lock-retry.lock')
    const staleAdmin = join(p.directory, '.git', 'worktrees', 'lock-retry')
    await mkdir(join(p.directory, '.git', 'refs', 'heads', 'dsh'), { recursive: true })
    await writeFile(lockFile, 'stale lock')
    await mkdir(staleAdmin, { recursive: true })
    await writeFile(join(staleAdmin, 'gitdir'), `${join(p.directory, '.agents', 'worktrees', 'dsh', 'lock-retry', '.git')}\n`)
    await writeFile(join(staleAdmin, 'HEAD'), 'ref: refs/heads/dsh/lock-retry\n')

    const created = await worktree.prepareTicketWorkspace(
      ticketId,
      [{ repositoryId: p.repositoryId, directory: p.directory, slug: p.id }],
      { branch: 'dsh/lock-retry' },
    )
    const entry = created.entries[0]
    assert.equal(entry.branch, 'dsh/lock-retry', '清理残留后重试必须保留原分支名，不应跳到 -2')
    assert.equal(existsSync(lockFile), false, '残留的 ref lock 文件必须被清理')
    const branch = await git('git', ['branch', '--show-current'], { cwd: entry.worktreePath })
    assert.equal(branch.stdout.trim(), 'dsh/lock-retry')
    const listed = await git('git', ['worktree', 'list', '--porcelain'], { cwd: p.directory })
    assert.equal(listed.stdout.replace(/\\/g, '/').includes(entry.worktreePath.replace(/\\/g, '/')), true)
  },
  /**
   * 同一仓库并发建树按仓库串行化避免抢锁；持续失败耗尽有限重试后抛出完整 argv 与 stderr，且不留空目录残留。
   */
  async worktreeSerializeAndFailureDetails() {
    const p = await project('worktree-serial-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    const repoInput = { repositoryId: p.repositoryId, directory: p.directory, slug: p.id }

    const [first, second] = await Promise.all([
      worktree.prepareTicketWorkspace('serial-ticket-a', [repoInput], { branch: 'dsh/concurrent-same' }),
      worktree.prepareTicketWorkspace('serial-ticket-b', [repoInput], { branch: 'dsh/concurrent-same' }),
    ])
    assert.deepEqual([first.entries[0].branch, second.entries[0].branch].sort(), ['dsh/concurrent-same', 'dsh/concurrent-same-2'], '同一仓库并发同名建树串行化后应分别落到原名与 -2')

    // 构造确定性的持久 cannot lock ref（D/F 冲突：refs/heads/dsh-blocked 已作为分支存在，无法建 dsh-blocked/child）。
    await git('git', ['branch', 'dsh-blocked'], { cwd: p.directory })
    let caught = null
    try {
      await worktree.prepareTicketWorkspace('serial-ticket-c', [repoInput], { branch: 'dsh-blocked/child' })
    }
    catch (error) {
      caught = error
    }
    assert.ok(caught instanceof Error, '持续 lock 失败在耗尽重试后必须抛错')
    assert.match(caught.message, /after 3 attempts/, '报错必须体现已完成有限重试')
    assert.match(caught.message, /request=/, '报错必须保留建树请求参数（分支/起点/目录/路径）')
    assert.match(caught.message, /cannot lock ref/i, '报错必须保留完整 git stderr')
    assert.match(caught.message, /dsh-blocked/, '报错必须保留具体冲突引用名')
    assert.equal(existsSync(join(p.directory, '.agents', 'worktrees', 'dsh-blocked', 'child')), false, '耗尽重试后不得残留半成品 checkout 目录')
  },
  /**
   * 注入上下文（user 角色、无 rpcId 的裸 source，官方 agent.inject 落盘即此形态）不是人类接管：
   * 已正常派工的干净 worker 会话收到后再派工时仍必须可复用，不能被判成「人用过」而轮换丢上下文。
   */
  async workerInjectedContextStaysDedicated() {
    const p = await project('injected-context-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const ticketId = 'injected-context-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '注入上下文不影响会话归属', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const worker = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: worker.id, ticketId, projectId: p.id, directory: p.directory })
    const agent = await session.activate(worker.id)
    await session.send(worker.id, `${ticketId}: 执行这张票`, 'queue', `supermesh:worker:${worker.id}:injected`)
    await settle()
    const { createUserMessage } = await import('@deepseek-ai/dsh-llm')
    agent.session.append('user/message', createUserMessage({
      content: [{ type: 'text', text: '子目录 AGENTS.md 已更新：新增一条构建约束。' }],
      source: { kind: 'user' },
    }), { surfaceOp: 'append' })
    await runtime.ctx.sessionPersistence.flush()
    await settle()

    const messages = (await session.history(worker.id)).events.flatMap(event => event.type === 'user/message'
      ? [event.data]
      : event.type === 'agent/inbox/spliced' ? event.data.inserted : [])
    const injected = messages.filter(message => message.source.kind === 'user' && !('rpcId' in message.source))
    assert.equal(injected.length > 0, true, '注入的 user 角色上下文必须真的以裸 source 落盘')
    assert.equal(injected.some(message => message.content.some(part => part.type === 'text' && part.text.includes('子目录 AGENTS.md'))), true)
    assert.equal(await session.isDedicatedWorker(worker.id), true, '注入上下文不得把专用 worker 会话判成人类接管')
    assert.equal(await session.dispatched(worker.id), true, '派工记录仍然可识别')
  },
  /**
   * 人工交互只影响会话内容，不改变执行者。重启恢复和重派必须复用原 Worker 记录与会话，
   * 保留 Worker ID、Session ID、角色和 report/ask 能力；只有真正结束或显式取消才停止。
   */
  async workerHumanContaminatedSession() {
    const p = await project('human-contaminated-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    const ticketId = 'human-contaminated-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '人工交互后原 Worker 原地恢复', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const initial = await db.worker.queue(ticketId, p.id, false)
    await session.create('worker', { sessionId: initial.id, ticketId, projectId: p.id, directory: p.directory })
    await workers.reconcile()
    await settle()
    assert.equal((await dispatchPrompts(initial.id, ticketId)).length, 1, '首次派工必须投递完整 prompt')

    // 模拟人在这个 worker 会话里直接发调试消息（客户端非 supermesh 前缀的 requestId）。
    await runtime.ctx.sessionController.prompt({
      sessionId: SessionId(initial.id),
      requestId: 'client-human-debug-1',
      mode: 'queue',
      content: [{ type: 'text', text: '刚才建树报错是什么原因？' }],
    }, new AbortController().signal)
    await settle()
    assert.equal(await session.isDedicatedWorker(initial.id), false, '含有人类消息的 worker 会话必须被判定为非专用会话')

    // 人工交互后编排仍直接复用这个 Worker，不创建替代会话。
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    const sent = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-send-human', name: 'send', arguments: JSON.stringify({ workerId: initial.id, text: '继续做', mode: 'queue' }) }],
      signal: AbortSignal.timeout(15000),
      agent: manager,
    })
    assert.equal(sent.results[0].result.isError, false, 'send 必须复用已有人工交互的原 Worker')
    assert.equal((await db.worker.listByTicket(ticketId)).length, 1)

    // 原会话仍具备 report 和 ask 能力；先恢复运行状态，避免上一轮已结束的记录挡住工具。
    await settle()
    if ((await db.worker.findById(initial.id))?.status !== 'running')
      await db.worker.start(initial.id, now)
    const worker = await session.activate(initial.id)
    const reported = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-report-human', name: 'report', arguments: JSON.stringify({ state: 'ready', summary: '人工交互后仍在执行' }) }],
      signal: AbortSignal.timeout(15000),
      agent: worker,
    })
    assert.equal(reported.results[0].result.isError, false, '原 Worker 必须保留 report 能力')
    await settle()
    if ((await db.worker.findById(initial.id))?.status !== 'running')
      await db.worker.start(initial.id, now)
    const asked = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'call-ask-human', name: 'ask', arguments: JSON.stringify({ question: '继续吗？' }) }],
      signal: AbortSignal.timeout(15000),
      agent: await session.activate(initial.id),
    })
    assert.equal(asked.results[0].result.isError, false, `原 Worker 必须保留 ask 能力: ${JSON.stringify(asked.results[0].result)}`)

    // 重启恢复：原 Worker 仍有效，原地恢复，不新增记录或同名会话。
    // 已有 pending ask 时恢复只保留会话，不主动发恢复提示，状态保持 running。
    if ((await db.worker.findById(initial.id))?.status !== 'running')
      await db.worker.start(initial.id, now)
    await workers.recover()
    const recovered = await db.worker.listByTicket(ticketId)
    assert.equal(recovered.length, 1, '重启恢复不得新增 Worker')
    assert.equal(recovered[0].id, initial.id, '必须保留原 Worker ID')
    assert.equal(recovered[0].status, 'running', `endedReason=${recovered[0].endedReason} prepareError=${(await db.ticket.findById(ticketId))?.prepareError}`)
    assert.equal(runtime.ctx.workspaceRegistry.archivedSessionIds.includes(initial.id), false, '原 Worker 会话不得被归档')

    // 重复恢复不得重复创建或归档。
    await workers.recover()
    await workers.recover()
    assert.equal((await db.worker.listByTicket(ticketId)).length, 1, '重复恢复必须幂等')
    assert.equal((await db.worker.findById(initial.id))?.status, 'running')

    // 显式取消是真实终止：不再复活已结束记录。
    await db.ticket.finish(ticketId, 'cancelled', now, now)
    await workers.recover()
    await settle()
    assert.equal((await db.worker.findById(initial.id))?.status, 'ended', '取消后 Worker 必须结束')
    await workers.recover()
    await settle()
    assert.equal((await db.worker.listByTicket(ticketId)).length, 1, '取消后恢复不得复活已结束 Worker')
  },
  /**
   * 轮换只换会话、不换工作树：续派沿用原 checkout，记录的分支被重派参数改写时先在旧 checkout
   * 上切过去；会话不可复用而换新记录时，新记录也必须指向同一棵工作树，不能越积越多。
   */
  async workerRotationReusesWorktree() {
    const p = await project('rotation-project')
    await session.create('manager', { projectId: p.id })
    const expectedIds = workspaceIds()
    const checkIds = watchWorkspaceIds(expectedIds)
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    const ticketId = 'rotation-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '轮换复用工作树', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id, false)
    await workers.reconcile()
    await settle()
    const first = await db.worker.findById(queued.id)
    const firstRepo = await primaryRepoOf(ticketId)
    assert.equal(typeof firstRepo?.worktreePath, 'string', '首轮派工必须建出工作树')
    await checkWorkerLocation(p, first, expectedIds)
    const managedPrefix = join(p.directory, '.agents', 'worktrees').replace(/\\/g, '/')
    const managed = async () => (await git('git', ['worktree', 'list', '--porcelain'], { cwd: p.directory })).stdout.replace(/\\/g, '/').split('\n').filter(line => line.startsWith('worktree ') && line.slice(9).startsWith(managedPrefix))
    assert.equal((await managed()).length, 1, '首轮只应有一个派工工作树')

    // 记录被重派续跑：派工复用原工作树，不能再建一棵。
    await db.worker.end(first.id, 'completed', now)
    const requeued = await db.worker.queue(ticketId, p.id, false)
    assert.equal(requeued.id, first.id, '续派必须复用同一条 worker 记录')
    assert.equal((await primaryRepoOf(ticketId))?.worktreePath, firstRepo.worktreePath, '续派记录必须保留原工作树')
    await workers.reconcile()
    await settle()
    const adopted = await db.worker.findById(first.id)
    const adoptedRepo = await primaryRepoOf(ticketId)
    assert.equal(adoptedRepo?.branch, firstRepo.branch)
    const current = await git('git', ['branch', '--show-current'], { cwd: adoptedRepo.worktreePath })
    assert.equal(current.stdout.trim(), adoptedRepo.branch, '派工必须停在记录的分支上')
    assert.equal((await managed()).length, 1, '续派不得再建一棵工作树')

    // 会话归档导致轮换：新记录沿用旧分支与旧工作树，仍然只有一棵树。
    const local = join(adoptedRepo.worktreePath, 'uncommitted.txt')
    await writeFile(local, 'keep')
    await runtime.ctx.workspaceRegistry.archiveSession(SessionId(adopted.id), { stopActivity: true })
    assert.deepEqual(workspaceIds(), expectedIds)
    await db.worker.requeue(adopted.id)
    await workers.reconcile()
    await settle()
    const all = await db.worker.listByTicket(ticketId)
    assert.equal(all.length, 2, '会话不可复用时应换新 worker 记录')
    const replacement = all[1]
    assert.notEqual(replacement.id, adopted.id)
    assert.equal(session.isArchived(adopted.id), true)
    assert.equal(await readFile(local, 'utf8'), 'keep')
    await checkWorkerLocation(p, replacement, expectedIds)
    const replacementRepo = await primaryRepoOf(ticketId)
    assert.equal(replacementRepo?.worktreePath, adoptedRepo.worktreePath, '轮换后的新记录必须复用旧工作树')
    assert.equal(replacementRepo?.branch, adoptedRepo.branch, '轮换不得把 branch 与 worktree 拆到两轮')
    assert.equal((await managed()).length, 1, '轮换不得累积孤儿工作树')
    checkIds()
  },
  async workerRotationRestoresWorktree() {
    const p = await project('restore-project')
    await initRepository(p.directory)
    await project('unrelated-project')
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    const expectedIds = workspaceIds()
    const checkIds = watchWorkspaceIds(expectedIds)
    const ticketId = 'restore-ticket'
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '归档后从原分支恢复', status: 'queued', createdAt: now, updatedAt: now })
    const queued = await db.worker.queue(ticketId, p.id, false)
    await workers.reconcile()
    await settle()
    const first = await db.worker.findById(queued.id)
    const firstRepo = await primaryRepoOf(ticketId)
    await checkWorkerLocation(p, first, expectedIds)
    await git('git', ['-c', 'user.name=Worker', '-c', 'user.email=worker@example.invalid', '-c', 'core.hooksPath=', '-c', 'commit.gpgSign=false', 'commit', '--allow-empty', '-m', 'Worker only commit'], { cwd: firstRepo.worktreePath })
    const head = async () => (await git('git', ['rev-parse', 'HEAD'], { cwd: firstRepo.worktreePath })).stdout.trim()
    const commit = await head()
    await runtime.ctx.workspaceRegistry.archiveSession(SessionId(first.id), { stopActivity: true })
    await worktree.reclaim(p.directory, firstRepo.worktreePath)
    assert.equal(existsSync(firstRepo.worktreePath), false)
    assert.deepEqual(workspaceIds(), expectedIds)
    await db.worker.start(first.id, now)
    const result = await runtime.ctx.tools.execute({
      calls: [{ type: 'tool-call', id: 'restore-worker', name: 'dispatch_worker', arguments: JSON.stringify({ ticketId, branch: firstRepo.branch }) }],
      signal: AbortSignal.timeout(30000),
      agent: manager,
    })
    assert.equal(result.results[0].result.isError, false)
    await settle()
    const rows = await db.worker.listByTicket(ticketId)
    assert.equal(rows.length, 2)
    const next = rows[1]
    assert.notEqual(next.id, first.id)
    assert.equal(session.isArchived(first.id), true)
    assert.equal((await db.ticket.findById(ticketId)).prepareError, null)
    const nextRepo = await primaryRepoOf(ticketId)
    assert.equal(nextRepo?.branch, firstRepo.branch)
    assert.equal(nextRepo?.worktreePath, firstRepo.worktreePath)
    assert.equal(await head(), commit)
    await checkWorkerLocation(p, next, expectedIds)
    assert.equal((await dispatchPrompts(next.id, ticketId)).length, 1)
    checkIds()
    await runtime.close()
    runtime = await start()
    const checkRestartIds = watchWorkspaceIds(expectedIds)
    assert.equal(runtime.ctx.agents.list().length, 0)
    assert.deepEqual(workspaceIds(), expectedIds)
    await db.worker.start(next.id, now)
    await db.ticket.start(ticketId, now, now)
    for (let i = 0; i < 2; i++) {
      await workers.recover()
      await settle()
      assert.deepEqual((await db.worker.listByTicket(ticketId)).map(item => item.id), [first.id, next.id])
      assert.equal(session.isArchived(first.id), true)
      const agent = await checkWorkerLocation(p, next, expectedIds)
      assert.equal(session.roleOf(agent), 'worker')
      const { assembleContextFor } = await import('@deepseek-ai/dsh-agent')
      const prompt = await agent.ctx.systemPrompt.assemble(assembleContextFor(agent))
      for (const name of ['report', 'ask'])
        assert.ok(prompt.tools.some(tool => tool.name === name))
      assert.equal((await dispatchPrompts(next.id, ticketId)).length, 1)
      checkRestartIds()
    }
  },
  async workerOfficialWorktreeLifecycle() {
    const p = await project('official-lifecycle-project')
    await initRepository(p.directory)
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    const workspaceA = runtime.ctx.workspaceRegistry.get(p.workspaceId)
    assert.ok(workspaceA)
    const membershipsOf = id => runtime.ctx.workspaceRegistry.list()
      .filter(workspace => workspace.sessionIds.includes(SessionId(id)))
      .map(workspace => workspace.id)
    const createdRecordsOf = async (id) => {
      const { events } = await session.history(id)
      return events
        .filter(event => event.type === 'plugin:worktree/created')
        .map(event => event.data)
    }
    const createTicket = async (id, title, repositoryIds) => {
      await db.ticket.create({ id, projectId: p.id, channelId: 'github', title, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
      for (const repositoryId of repositoryIds)
        await db.ticketRepository.attachMany(id, [repositoryId], now)
    }

    const singleTicket = 'official-single-ticket'
    await createTicket(singleTicket, 'Official lifecycle single', [p.repositoryId])
    const singleQueued = await db.worker.queue(singleTicket, p.id, false)
    await workers.reconcile()
    await settle()
    const singleWorker = await db.worker.findById(singleQueued.id)
    const singleRepo = await primaryRepoOf(singleTicket)
    const singleExpectedPath = join(p.directory, '.agents', 'worktrees', 'dsh', 'official-lifecycle-single')
    assert.equal(singleRepo.worktreePath, singleExpectedPath, 'single-repo worktree must use the official repo-local .agents/worktrees pool')
    assert.equal(singleRepo.branch, 'dsh/official-lifecycle-single')
    assert.equal(singleWorker.workspaceDir, singleExpectedPath)
    const singleAgent = await session.activate(singleWorker.id)
    assert.equal(singleAgent.session.header.cwd, workspacePath(workspaceA), 'worker session header cwd must stay on the project repository workspace')
    assert.equal(runtime.ctx.workingDirectory.get(singleAgent.session), singleExpectedPath, 'worker effective cwd must be its official worktree')
    assert.deepEqual(membershipsOf(singleWorker.id), [p.workspaceId], 'worker must be grouped only in the project repository workspace')
    assert.equal((await session.workspace()).sessionIds.includes(SessionId(singleWorker.id)), false, 'worker must not appear in the generic agent workspace')
    assert.equal(existsSync(join(pluginHome, 'workspaces', singleTicket)), false, 'no user-home ticket workspace may be created')
    const singleCreated = await createdRecordsOf(singleWorker.id)
    assert.equal(singleCreated.length, 1, 'the worker session log must record the official worktree creation')
    assert.equal(singleCreated[0].path, singleExpectedPath)
    assert.equal(singleCreated[0].branch, 'dsh/official-lifecycle-single')
    await db.worker.end(singleWorker.id, 'completed', now)
    await db.ticket.finish(singleTicket, 'done', now, now)
    await workers.archiveSessions(singleTicket)
    assert.equal(existsSync(singleExpectedPath), false, 'archiving the finished worker must let official cleanup remove the clean worktree')
    assert.equal((await runtime.ctx.worktrees.cleanupOf(SessionId(singleWorker.id), null))?.status, 'removed', 'official archive cleanup must report removed')
    assert.equal((await primaryRepoOf(singleTicket))?.worktreePath ?? null, null, 'removed worktree path must be cleared')
    assert.notEqual((await git('git', ['branch', '--list', 'dsh/official-lifecycle-single'], { cwd: p.directory })).stdout.trim(), '', 'official cleanup keeps the branch and commits')

    const dirB = join(process.cwd(), 'official-lifecycle-repo-b')
    await mkdir(dirB, { recursive: true })
    await initRepository(dirB)
    const workspaceB = await runtime.ctx.workspaceRegistry.create(dirB, 'Repository B')
    const repoB = await db.repository.upsertWorkspace({ id: 'repo-official-b', projectId: p.id, workspaceId: workspaceB.id, name: 'Repo B', slug: 'repo-b', directory: dirB, remoteUrl: null }, now)
    const multiTicket = 'official-multi-ticket'
    await createTicket(multiTicket, 'Official lifecycle multi', [p.repositoryId, repoB.id])
    const multiQueued = await db.worker.queue(multiTicket, p.id, false)
    await workers.reconcile()
    await settle()
    const multiWorker = await db.worker.findById(multiQueued.id)
    const multiRepos = await db.ticketRepository.listWithRepositoryByTicket(multiTicket)
    const multiA = multiRepos.find(row => row.repositoryId === p.repositoryId)
    const multiB = multiRepos.find(row => row.repositoryId === repoB.id)
    const multiExpectedA = join(p.directory, '.agents', 'worktrees', 'dsh', 'official-lifecycle-multi')
    const multiExpectedB = join(dirB, '.agents', 'worktrees', 'dsh', 'official-lifecycle-multi')
    assert.equal(multiA.worktreePath, multiExpectedA, 'primary repo worktree must be repo-local')
    assert.equal(multiB.worktreePath, multiExpectedB, 'secondary repo worktree must also be repo-local')
    assert.equal(multiWorker.workspaceDir, multiExpectedA, 'multi-repo worker cwd is the primary worktree path')
    const multiAgent = await session.activate(multiWorker.id)
    assert.equal(multiAgent.session.header.cwd, workspacePath(workspaceA))
    assert.equal(runtime.ctx.workingDirectory.get(multiAgent.session), multiExpectedA)
    assert.deepEqual(membershipsOf(multiWorker.id), [p.workspaceId], 'multi-repo worker belongs to the primary participating repo workspace')
    assert.equal(workspaceB.sessionIds.includes(SessionId(multiWorker.id)), false)
    const multiCreated = await createdRecordsOf(multiWorker.id)
    assert.deepEqual(new Set(multiCreated.map(record => record.path.replace(/\\/g, '/'))), new Set([multiExpectedA.replace(/\\/g, '/'), multiExpectedB.replace(/\\/g, '/')]), 'each participating repo worktree must be recorded on the worker session')
    assert.equal(existsSync(join(pluginHome, 'workspaces', multiTicket)), false)
    await mkdir(join(multiExpectedB, '.evidence'), { recursive: true })
    await writeFile(join(multiExpectedB, '.evidence', 'note.txt'), 'unresolved evidence\n')
    await db.worker.end(multiWorker.id, 'completed', now)
    await db.ticket.finish(multiTicket, 'done', now, now)
    await workers.archiveSessions(multiTicket)
    assert.equal(existsSync(multiExpectedA), false, 'the primary clean worktree must be reclaimed by official cleanup')
    assert.equal(existsSync(multiExpectedB), true, 'a secondary worktree with untracked evidence must be retained')
    assert.equal((await db.ticketRepository.find(multiTicket, p.repositoryId))?.worktreePath ?? null, null)
    assert.equal((await db.ticketRepository.find(multiTicket, repoB.id))?.worktreePath, multiExpectedB, 'retained worktree path must stay recorded')
    await rm(join(multiExpectedB, '.evidence'), { recursive: true, force: true })
    await workers.archiveSessions(multiTicket)
    await waitFor(async () => !existsSync(multiExpectedB) && ((await db.ticketRepository.find(multiTicket, repoB.id))?.worktreePath ?? null) === null)

    const legacyTicket = 'official-legacy-ticket'
    await createTicket(legacyTicket, 'Official legacy session', [p.repositoryId])
    const legacy = await db.worker.queue(legacyTicket, p.id, false)
    const legacyDir = join(pluginHome, 'workspaces', legacyTicket)
    await mkdir(legacyDir, { recursive: true })
    await runtime.ctx.sessionController.create({ sessionId: SessionId(legacy.id), cwd: legacyDir })
    const legacyHistoryBefore = await session.history(legacy.id)
    await workers.reconcile()
    await settle()
    const legacyRows = await db.worker.listByTicket(legacyTicket)
    assert.equal(legacyRows.length, 2, 'a legacy worker with a non-project immutable header cwd must rotate to a new worker on dispatch')
    const replacement = legacyRows.find(row => row.id !== legacy.id)
    assert.ok(replacement)
    assert.equal((await db.worker.findById(legacy.id))?.status, 'ended')
    assert.equal((await db.worker.findById(legacy.id))?.endedReason, 'stopped')
    assert.equal(await session.resolve(legacy.id) !== null, true, 'the legacy session log must remain resolvable as evidence')
    assert.deepEqual(await session.history(legacy.id), legacyHistoryBefore, 'rotating must not rewrite the legacy session log')
    const replacementAgent = await session.activate(replacement.id)
    assert.equal(replacementAgent.session.header.cwd, workspacePath(workspaceA))
    assert.deepEqual(membershipsOf(replacement.id), [p.workspaceId], 'the rotated replacement must be grouped in the project workspace')
    assert.equal(runtime.ctx.workingDirectory.get(replacementAgent.session).replace(/\\/g, '/').startsWith(`${join(p.directory, '.agents', 'worktrees').replace(/\\/g, '/')}/`), true)
    const replacementRepo = await primaryRepoOf(legacyTicket)
    assert.equal(typeof replacementRepo?.worktreePath, 'string')
    assert.equal(existsSync(join(pluginHome, 'workspaces', legacyTicket)), true, 'existing legacy directory evidence is not deleted by rotation')
    await db.worker.end(replacement.id, 'completed', now)
    await db.ticket.finish(legacyTicket, 'done', now, now)
    await workers.archiveSessions(legacyTicket)
    assert.equal(existsSync(replacementRepo.worktreePath), false)

    const orphanTicket = 'official-legacy-orphan'
    await createTicket(orphanTicket, 'Archived legacy directory', [p.repositoryId])
    const orphanRepo = (await db.ticketRepository.listWithRepositoryByTicket(orphanTicket))[0]
    const orphanWorker = await db.worker.queue(orphanTicket, p.id, false)
    await db.worker.end(orphanWorker.id, 'failed', now)
    const orphanDir = join(pluginHome, 'workspaces', orphanTicket)
    const orphanWorktree = join(orphanDir, orphanRepo.repositorySlug)
    await mkdir(orphanDir, { recursive: true })
    await git('git', ['worktree', 'add', '-b', 'dsh/official-legacy-orphan', orphanWorktree, 'HEAD'], { cwd: p.directory })
    await db.ticket.finish(orphanTicket, 'cancelled', now, now)
    await workers.recover()
    await waitFor(async () => !existsSync(orphanWorktree) && !existsSync(orphanDir))

    const dirtyTicket = 'official-legacy-dirty'
    await createTicket(dirtyTicket, 'Archived legacy evidence', [p.repositoryId])
    const dirtyRepo = (await db.ticketRepository.listWithRepositoryByTicket(dirtyTicket))[0]
    const dirtyDir = join(pluginHome, 'workspaces', dirtyTicket)
    const dirtyWorktree = join(dirtyDir, dirtyRepo.repositorySlug)
    await mkdir(dirtyDir, { recursive: true })
    await git('git', ['worktree', 'add', '-b', 'dsh/official-legacy-dirty', dirtyWorktree, 'HEAD'], { cwd: p.directory })
    await mkdir(join(dirtyWorktree, '.evidence'), { recursive: true })
    await writeFile(join(dirtyWorktree, '.evidence', 'note.txt'), 'preserve legacy evidence\n')
    await db.ticket.finish(dirtyTicket, 'cancelled', now, now)
    await workers.recover()
    assert.equal(existsSync(dirtyWorktree), true, 'recovery must preserve a dirty legacy worktree')
    assert.equal(existsSync(dirtyDir), true)
    await rm(join(dirtyWorktree, '.evidence'), { recursive: true, force: true })
    await workers.recover()
    await waitFor(async () => !existsSync(dirtyWorktree) && !existsSync(dirtyDir))

    const restartTicket = 'official-restart-ticket'
    await createTicket(restartTicket, 'Official restart grouping', [p.repositoryId])
    const restartQueued = await db.worker.queue(restartTicket, p.id, false)
    await workers.reconcile()
    await settle()
    await runtime.ctx.workspaceRegistry.delete(p.workspaceId)
    await runtime.close()
    runtime = await start()
    const restoredAgent = await session.activate(restartQueued.id)
    const restoredWorkspace = await runtime.ctx.workspaceRegistry.resolveByPath(p.directory)
    assert.ok(restoredWorkspace, 'host restart must repair a missing repository workspace for an existing worker session')
    assert.equal((await db.repository.findById(p.repositoryId))?.workspaceId, restoredWorkspace.id)
    assert.equal(restoredAgent.session.header.cwd, workspacePath(restoredWorkspace))
    assert.deepEqual(membershipsOf(restartQueued.id), [restoredWorkspace.id], 'an existing worker session must return to its project workspace after host restart')
  },
  async workerWorkspaceMissing() {
    const p = await project('missing-project')
    await initRepository(p.directory)
    await session.create('manager', { projectId: p.id })
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    const ticketId = 'missing-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '缺失仓库目录阻塞派工', status: 'queued', createdAt: now, updatedAt: now })
    const queued = await db.worker.queue(ticketId, p.id, false)
    const registry = runtime.ctx.workspaceRegistry
    await registry.delete(p.workspaceId)
    await rm(p.directory, { recursive: true, force: true })
    const expectedIds = workspaceIds()
    const checkIds = watchWorkspaceIds(expectedIds)
    await workers.reconcile()
    const failedTicket = await db.ticket.findById(ticketId)
    assert.equal(failedTicket.status, 'queued')
    assert.match(failedTicket.prepareError ?? '', /ENOENT/)
    const failedWorker = await db.worker.findById(queued.id)
    assert.equal(failedWorker.status, 'ended')
    assert.equal(failedWorker.endedReason, 'failed')
    assert.equal(await session.resolve(queued.id), null)
    assert.equal(await session.instance(queued.id), null)
    checkIds()
    assert.equal(existsSync(join(pluginHome, 'workspaces', ticketId, p.id)), false)
  },
  async workerWorkspaceGrouping() {
    const p = await project('grouping-project')
    await initRepository(p.directory)
    const dirB = join(process.cwd(), 'grouping-repo-b')
    await mkdir(dirB, { recursive: true })
    await initRepository(dirB)
    const workspaceB = await runtime.ctx.workspaceRegistry.create(dirB, 'Repository B')
    const repoB = await db.repository.upsertWorkspace({
      id: 'repo-grouping-b',
      projectId: p.id,
      workspaceId: workspaceB.id,
      name: 'Repo B',
      slug: 'b-repo',
      directory: dirB,
      remoteUrl: null,
    }, now)
    const dirC = join(process.cwd(), 'grouping-repo-c')
    await mkdir(dirC, { recursive: true })
    await initRepository(dirC)
    const repoC = await db.repository.upsertWorkspace({
      id: 'repo-grouping-c',
      projectId: p.id,
      workspaceId: 'missing-grouping-workspace',
      name: 'Repo C',
      slug: 'c-repo',
      directory: dirC,
      remoteUrl: null,
    }, now)
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    await session.create('manager', { projectId: p.id })
    await session.workspace()
    const expectedIds = workspaceIds()
    const workspaceA = runtime.ctx.workspaceRegistry.get(p.workspaceId)
    assert.ok(workspaceA)

    let sequence = 0
    const createTicket = async (suffix, repositories, title) => {
      const id = `grouping-${suffix}`
      const createdAt = new Date(Date.parse(now) + (++sequence) * 1000).toISOString()
      await db.ticket.create({
        id,
        projectId: p.id,
        channelId: 'github',
        title,
        description: null,
        status: 'queued',
        createdAt,
        updatedAt: createdAt,
        startedAt: null,
        endedAt: null,
        paused: 0,
        prepareError: null,
      })
      for (const repositoryId of repositories) {
        const attachedAt = new Date(Date.parse(now) + (++sequence) * 1000).toISOString()
        await db.ticketRepository.attachMany(id, [repositoryId], attachedAt)
      }
      return id
    }
    const dispatch = async (ticketId) => {
      const queued = await db.worker.queue(ticketId, p.id, false)
      await workers.reconcile()
      await settle()
      const worker = await db.worker.findById(queued.id)
      assert.ok(worker)
      return worker
    }
    const expectGrouped = async (worker, workspace) => {
      const agent = await session.activate(worker.id)
      assert.ok(workspace)
      assert.equal(workspace.sessionIds.includes(SessionId(worker.id)), true, `worker ${worker.id} must belong to workspace ${workspace.id}`)
      assert.equal(agent.session.header.cwd, workspacePath(workspace), 'DSH workspace membership requires the immutable header cwd to match the workspace path')
      assert.equal(runtime.ctx.workingDirectory.get(agent.session), worker.workspaceDir, 'the worker must run in its repository worktree')
    }

    const single = await dispatch(await createTicket('single', [p.repositoryId], 'Single repository grouping'))
    await expectGrouped(single, workspaceA)

    const multi = await dispatch(await createTicket('multi', [p.repositoryId, repoB.id], 'Multi repository grouping'))
    await expectGrouped(multi, workspaceA)
    assert.equal(workspaceB.sessionIds.includes(SessionId(multi.id)), false)

    const skipped = await dispatch(await createTicket('invalid', [repoC.id, repoB.id], 'Repair missing first repo workspace'))
    const repairedC = await runtime.ctx.workspaceRegistry.resolveByPath(dirC)
    assert.ok(repairedC, 'a missing repository workspace record must be re-registered for its existing directory')
    assert.notEqual(repairedC.id, 'missing-grouping-workspace')
    assert.equal((await db.repository.findById(repoC.id))?.workspaceId, repairedC.id, 'the repaired workspace id must be persisted on the repository')
    expectedIds.add(repairedC.id)
    assert.deepEqual(workspaceIds(), expectedIds)
    const checkIds = watchWorkspaceIds(expectedIds)
    await expectGrouped(skipped, repairedC)
    assert.equal(workspaceA.sessionIds.includes(SessionId(skipped.id)), false)
    assert.equal(workspaceB.sessionIds.includes(SessionId(skipped.id)), false, 'a stale first repository workspace must be repaired instead of falling through to another repository')

    const fallback = await dispatch(await createTicket('repaired', [repoC.id], 'Reuse repaired repository workspace'))
    const proxy = await session.workspace()
    await expectGrouped(fallback, repairedC)
    assert.equal(proxy.sessionIds.includes(SessionId(fallback.id)), false, 'workers must never fall back to the generic agent workspace')
    checkIds()

    await workspaceA.detachSession(SessionId(single.id))
    assert.equal(workspaceA.sessionIds.includes(SessionId(single.id)), false)
    await runtime.close()
    runtime = await start()
    const checkRestartIds = watchWorkspaceIds(expectedIds)
    assert.deepEqual(workspaceIds(), expectedIds)
    const restoredA = runtime.ctx.workspaceRegistry.get(p.workspaceId)
    assert.ok(restoredA)
    assert.equal(restoredA.sessionIds.includes(SessionId(multi.id)), true, 'a grouped worker must remain in its repository workspace after restart')
    assert.equal(restoredA.sessionIds.includes(SessionId(single.id)), false)
    const restoredSingle = await session.activate(single.id)
    assert.equal(restoredA.sessionIds.includes(SessionId(single.id)), true, 'an ungrouped worker whose cwd matches its repository workspace must be rebound on load')
    assert.equal(restoredSingle.session.header.cwd, workspacePath(restoredA))
    const restoredMulti = await session.activate(multi.id)
    assert.equal(restoredMulti.session.header.cwd, workspacePath(restoredA))

    const restoredC = runtime.ctx.workspaceRegistry.get(repairedC.id)
    assert.ok(restoredC)
    await assert.rejects(restoredA.attachSession(SessionId(skipped.id)), { code: 'WORKSPACE_SESSION_OWNED' }, 'official workspace attach must reject a session already owned by another workspace')
    assert.equal(restoredC.sessionIds.includes(SessionId(skipped.id)), true, 'rejected attach must leave the session in its owning workspace')
    checkRestartIds()
  },
  async workerHumanPrioritySlots() {
    const p = await project('human-priority-slots')
    await initRepository(p.directory)
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    const { setting } = await import('@/service/setting.ts')
    await setting.save({ maxWorkers: 1, humanReservedSlots: 1 })
    const createTicket = id => db.ticket.create({ id, projectId: p.id, channelId: 'github', title: id, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    for (const id of ['bg-running', 'bg-queued', 'human-1', 'human-2'])
      await createTicket(id)
    const bgRunning = await db.worker.queue('bg-running', p.id)
    await session.create('worker', { sessionId: bgRunning.id, ticketId: 'bg-running', projectId: p.id, directory: p.directory })
    await db.worker.start(bgRunning.id, now)
    await db.ticket.start('bg-running', now, now)
    const bgQueued = await db.worker.queue('bg-queued', p.id)
    const human1 = await db.worker.queue('human-1', p.id, false, false, 'human')
    assert.equal(human1.priority, 'human')
    assert.equal((await db.worker.listQueued()).some(row => row.ticketId === 'human-1'), true)
    assert.deepEqual((await db.worker.listQueued()).map(row => row.ticketId).slice(0, 2), ['human-1', 'bg-queued'])
    assert.equal(await workers.queuePriority('human-1'), 'background', '没有任何人工触发的新票不能凭空进入人工槽位')
    const held = runtime.holdPreStep()
    await workers.reconcile()
    await waitFor(async () => (await db.worker.findById(human1.id))?.status === 'running')
    await waitFor(() => runtime.proposals.some(item => item.id === human1.id))
    assert.equal((await db.worker.findById(bgQueued.id)).status, 'queued', '后台 Worker 不得占用或突破 maxWorkers')
    assert.equal((await db.worker.findById(bgRunning.id)).status, 'running', '人工任务先在保留槽位起跑，不结束正在跑的后台任务')
    const human2 = await db.worker.queue('human-2', p.id, false, false, 'human')
    const queueBefore = await db.worker.listQueued()
    assert.equal(queueBefore.find(row => row.ticketId === 'bg-queued').id, bgQueued.id)
    const { workerQueueStatus } = await import('@/utils/worker-slots.ts')
    const waitingStatus = workerQueueStatus(await setting.load(), await db.worker.listRunning(), queueBefore, 'bg-queued')
    assert.equal(waitingStatus.position, 2)
    assert.equal(waitingStatus.priority, 'background')
    assert.equal(waitingStatus.running, 2)
    assert.equal(waitingStatus.capacity, 2)
    await workers.reconcile()
    await waitFor(async () => (await db.worker.findById(human2.id))?.status === 'running')
    await waitFor(() => runtime.proposals.some(item => item.id === human2.id))
    const yielded = await db.worker.findById(bgRunning.id)
    assert.equal(yielded.status, 'queued', '人工请求需要槽位时后台 Worker 先让出普通槽位')
    assert.equal((await db.ticket.findById('bg-running')).status, 'queued')
    assert.equal((await db.worker.findById(human1.id)).status, 'running', '已经起跑的人工 Worker 不被结束')
    assert.equal((await db.worker.listByTicket('bg-running')).length, 1, '让出槽位复用原 Worker 记录，不重复派工')
    assert.equal((await db.worker.listRunning()).length, 2, '总占用不超过 maxWorkers + humanReservedSlots')
    assert.equal((await db.worker.listRunning()).filter(row => row.priority === 'background').length, 0)
    assert.equal((await dispatchPrompts(human1.id, 'human-1')).length, 1)
    assert.equal((await dispatchPrompts(human2.id, 'human-2')).length, 1)
    assert.equal((await dispatchPrompts(bgRunning.id, 'bg-running')).length, 0)
    await held.release()
    await settle()
    const threadId = 'github:priority-source:1'
    await db.thread.record({ id: threadId, channelId: 'github', projectId: p.id, refId: 'priority-source:1', kind: 'issue', title: '人工来源', url: 'https://github.com/example/priority-source/issues/1', createdAt: now, updatedAt: now, triage: 'claimed', triagedAt: now })
    await db.ticket.create({ id: 'priority-source', projectId: p.id, channelId: 'github', title: '人工来源判定', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    await db.ticketThread.link('priority-source', threadId, now)
    const oldAt = new Date(Date.now() - 5000).toISOString()
    await db.trigger.ingest({ id: 'priority-human-old', channelId: 'github', threadId, kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: '请处理', url: null, at: oldAt, ref: null })
    assert.equal(await workers.queuePriority('priority-source'), 'human', '新票的人工触发让它优先派工')
    const sourceWorker = await db.worker.queue('priority-source', p.id)
    await db.worker.end(sourceWorker.id, 'completed', new Date().toISOString())
    assert.equal(await workers.queuePriority('priority-source'), 'background', '旧人工触发之后的自动续跑不占人工槽位')
    await db.trigger.ingest({ id: 'priority-human-new', channelId: 'github', threadId, kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: '继续处理', url: null, at: new Date(Date.now() + 5000).toISOString(), ref: null })
    await db.inbox.enqueue({ id: 'priority-human-mail', type: 'manager', projectId: p.id, origin: 'channel', kind: 'trigger', ticketId: 'priority-source', triggerId: 'priority-human-new', threadId, message: '继续处理', title: '继续处理' })
    assert.equal(await workers.queuePriority('priority-source'), 'human', '待处理的人工触发邮件让重派进入人工槽位')
    await db.inbox.markDone('priority-human-mail', new Date().toISOString())
    assert.equal(await workers.queuePriority('priority-source'), 'human', '较新的人工跟进仍然识别为人工请求')
    await db.trigger.ingest({ id: 'priority-ci-new', channelId: 'github', threadId, kind: 'ci', actorName: 'ci-bot', human: 0, mentioned: 0, text: 'CI 失败', url: null, at: new Date(Date.now() + 6000).toISOString(), ref: 'sha' })
    assert.equal(await workers.queuePriority('priority-source'), 'background', 'CI 触发与自动续跑回到后台')
    await db.ticket.create({ id: 'human-restart', projectId: p.id, channelId: 'github', title: '重启后人工优先', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const humanRestart = await db.worker.queue('human-restart', p.id, false, false, 'human')
    await setting.save({ maxWorkers: 1, humanReservedSlots: 0 })
    await runtime.close()
    runtime = await start()
    await workers.reconcile()
    await settle()
    assert.equal((await dispatchPrompts(humanRestart.id, 'human-restart')).length, 1, '重启后持久化的人工优先级仍先于后台队列派工')
    assert.equal((await dispatchPrompts(bgRunning.id, 'bg-running')).length, 0)
    assert.equal((await db.worker.findById(bgRunning.id)).status, 'queued')
    assert.equal((await db.worker.findById(bgQueued.id)).status, 'queued')
  },
  async workerHumanPriorityLiveYield() {
    const p = await project('human-priority-live-yield')
    await initRepository(p.directory)
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', false, {}, null)
    const { setting } = await import('@/service/setting.ts')
    await setting.save({ maxWorkers: 1, humanReservedSlots: 0 })
    const createTicket = id => db.ticket.create({ id, projectId: p.id, channelId: 'github', title: id, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    for (const id of ['live-bg', 'live-human'])
      await createTicket(id)
    const liveBg = await db.worker.queue('live-bg', p.id, false)
    const held = runtime.holdPreStep()
    await workers.reconcile()
    await waitFor(() => runtime.proposals.some(item => item.id === liveBg.id))
    const runningBg = await db.worker.findById(liveBg.id)
    const runningBgRepo = await primaryRepoOf('live-bg')
    assert.equal(runningBg.status, 'running')
    assert.equal(typeof runningBgRepo?.worktreePath, 'string')
    assert.equal((await dispatchPrompts(liveBg.id, 'live-bg')).length, 1)
    const liveHuman = await db.worker.queue('live-human', p.id, false, false, 'human')
    await workers.reconcile()
    await waitFor(async () => (await db.worker.findById(liveBg.id))?.status === 'queued')
    await waitFor(() => runtime.proposals.some(item => item.id === liveHuman.id))
    assert.equal(session.isArchived(liveBg.id), false, '让出槽位必须保留原会话')
    assert.equal((await db.worker.listByTicket('live-bg')).length, 1, '让出槽位不新建 Worker 记录')
    assert.equal((await primaryRepoOf('live-bg'))?.worktreePath, runningBgRepo.worktreePath, '保留原工作树记录')
    assert.equal((await db.worker.listByTicket('live-human')).length, 1)
    await waitFor(async () => (await dispatchPrompts(liveHuman.id, 'live-human')).length === 1)
    held.release()
    await settle()
    await workers.reconcile()
    await settle()
    assert.equal((await db.worker.listByTicket('live-bg')).length, 1, '恢复时不重复创建 Worker')
    const resumedPrompts = await dispatchPrompts(liveBg.id, 'live-bg')
    assert.equal(resumedPrompts.length, 2, '被让出槽位的后台工作恢复时只补一条续跑通知，不重复首轮派工')
    assert.match(resumedPrompts[1], /恢复继续/)
    assert.doesNotMatch(resumedPrompts[1], /执行配置：/)
    assert.equal((await db.worker.findById(liveBg.id)).status, 'ended')
    assert.equal((await db.ticket.findById('live-bg')).prepareError, null)
  },
  /**
   * 结单即视为任务完成：官方归档清理回收干净的 .agents/worktrees 工作树，
   * 未跟踪证据与脏现场保留；多仓/复用的历史遗留由安全补偿回收，进程重启后 recover 也能补收。
   */
  async workerCompletionReclaims() {
    const p = await project('reclaim-project')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await initRepository(p.directory)
    const ticketId = 'reclaim-ticket'
    await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: '结单回收', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const queued = await db.worker.queue(ticketId, p.id)
    await session.create('worker', { sessionId: queued.id, ticketId, projectId: p.id, directory: p.directory })
    await workers.reconcile()
    await settle()
    const dispatched = await db.worker.findById(queued.id)
    const dispatchedRepo = await primaryRepoOf(ticketId)
    assert.equal(typeof dispatchedRepo?.worktreePath, 'string', '派工必须建出工作树')
    const managedPrefix = join(p.directory, '.agents', 'worktrees').replace(/\\/g, '/')
    const managed = async () => (await git('git', ['worktree', 'list', '--porcelain'], { cwd: p.directory })).stdout.replace(/\\/g, '/').split('\n').filter(line => line.startsWith('worktree ') && line.slice(9).startsWith(managedPrefix))

    // 票还没结单：会话可以按设置归档，但工作树必须留着。
    await db.worker.end(dispatched.id, 'completed', now)
    await workers.archiveSessions(ticketId)
    assert.equal(existsSync(dispatchedRepo.worktreePath), true, '还没结单的票不得回收工作树')

    // 结单后干净工作树由官方归档生命周期自动回收，分支与提交保留。
    await db.ticket.finish(ticketId, 'done', now, now)
    await workers.archiveSessions(ticketId)
    assert.equal(existsSync(dispatchedRepo.worktreePath), false, '结单后干净工作树必须由官方清理回收')
    assert.equal((await primaryRepoOf(ticketId))?.worktreePath ?? null, null, '回收后记录不得再指向已删除的目录')
    assert.equal(runtime.ctx.workspaceRegistry.archivedSessionIds.includes(dispatched.id), true, '结单后旧会话必须归档')
    const officialCleanup = await runtime.ctx.worktrees.cleanupOf(SessionId(dispatched.id), null)
    assert.equal(officialCleanup?.status, 'removed', '干净工作树必须走官方 cleanupOf 生命周期')
    assert.equal((await managed()).length, 0, 'git worktree 里不得留下已回收的登记')

    // 失败/未跟踪证据现场不得盲删；清除脏文件后重启恢复仍能补收历史结单票遗留的工作树。
    const historyTicket = 'reclaim-history-ticket'
    await db.ticket.create({ id: historyTicket, projectId: p.id, channelId: 'github', title: '历史孤儿', description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
    const history = await db.worker.queue(historyTicket, p.id, false)
    await session.create('worker', { sessionId: history.id, ticketId: historyTicket, projectId: p.id, directory: p.directory })
    await workers.reconcile()
    await settle()
    const orphan = await db.worker.findById(history.id)
    const orphanRepo = await primaryRepoOf(historyTicket)
    assert.equal(typeof orphanRepo?.worktreePath, 'string', '历史孤儿场景必须先建出工作树')
    await mkdir(join(orphanRepo.worktreePath, '.qoder', 'skills'), { recursive: true })
    await writeFile(join(orphanRepo.worktreePath, '.qoder', 'skills', 'cache.json'), '{}')
    await db.worker.end(orphan.id, 'completed', now)
    await db.ticket.finish(historyTicket, 'cancelled', now, now)
    await runtime.close()
    runtime = await start()
    await workers.recover()
    assert.equal(runtime.ctx.workspaceRegistry.archivedSessionIds.includes(orphan.id), true, '重启回收历史结单票遗留的会话')
    assert.equal(existsSync(orphanRepo.worktreePath), true, '含未跟踪证据的工作树不得被自动清理')
    assert.equal((await primaryRepoOf(historyTicket))?.worktreePath, orphanRepo.worktreePath, '保留现场时记录必须仍指向工作树')
    await rm(join(orphanRepo.worktreePath, '.qoder'), { recursive: true, force: true })
    await workers.archiveSessions(historyTicket)
    await waitFor(async () => !existsSync(orphanRepo.worktreePath) && ((await primaryRepoOf(historyTicket))?.worktreePath ?? null) === null)
  },
  async ticketStop() {
    const { setting } = await import('@/service/setting.ts')
    await setting.save({ inferred: 'auto', inboxPush: false, maxWorkers: 1, humanReservedSlots: 0 })
    await seedSourceAdmins('github', ['alice'])
    await seedSourceAdmins('qq', ['alice'])
    for (const [id, name] of [['github', 'GitHub'], ['qq', 'QQ']])
      await db.insertInto('channel').values({ id, name, enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const p = await project('ticket-stop-project')
    await initRepository(p.directory)
    const orchestrator = await session.activate(await session.create('orchestrator', {}))
    const manager = await session.activate(await session.create('manager', { projectId: p.id }))
    let sequence = 0
    const call = async (agent, name, args, denied) => {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `stop-${++sequence}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(15000),
        agent,
      })
      const result = outcome.results[0].result
      if (denied) {
        assert.equal(result.isError, true, `${name} must be rejected`)
        assert.match(JSON.stringify(result), denied)
        return null
      }
      assert.equal(result.isError, false, `${name} failed: ${JSON.stringify(result)}`)
      return result.content ? result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n') : result.value
    }
    const botTicket = async (name) => {
      const threadId = `github:bot/${name}:1`
      await db.thread.record({ id: threadId, channelId: 'github', projectId: p.id, refId: `bot/${name}:1`, kind: 'issue', title: name, url: `https://github.com/bot/${name}/issues/1`, createdAt: now, updatedAt: now, triage: 'claimed', triagedAt: now })
      await db.trigger.ingest({ id: `${threadId}:open`, channelId: 'github', threadId, kind: 'open', actorName: 'hairyfbot', human: 0, mentioned: 0, text: 'bot opened issue', url: `https://github.com/bot/${name}/issues/1`, at: now, ref: null })
      return db.ticket.createWithThreads(p.id, `bot ticket ${name}`, [threadId])
    }
    const qqTrigger = async (name, actorName = 'alice', human = 1) => {
      const threadId = `qq:group:${name}`
      await db.thread.record({ id: threadId, channelId: 'qq', projectId: null, refId: `group:${name}`, kind: 'chat', title: name, url: `thread/${threadId}`, createdAt: now, updatedAt: now })
      return db.trigger.ingest({ id: `${threadId}:message:1`, channelId: 'qq', threadId, kind: 'comment', actorName, human, mentioned: 1, text: '管理员要求停止该票', at: new Date().toISOString() })
    }
    const blocker = await botTicket('stop-blocker')
    const blockerWorker = await db.worker.queue(blocker.id, p.id)
    const held = runtime.holdPreStep()
    await workers.reconcile()
    await waitFor(async () => (await db.worker.findById(blockerWorker.id))?.status === 'running')
    await waitFor(() => runtime.proposals.some(item => item.id === blockerWorker.id))

    const queuedTicket = await botTicket('stop-queued')
    const queuedWorker = await db.worker.queue(queuedTicket.id, p.id)
    assert.equal(queuedWorker.status, 'queued', '槽位被占用时目标 Worker 留在队列')
    const admin = await qqTrigger('stop-admin-1')
    const cancelled = await call(manager, 'stop_ticket', { ticketId: queuedTicket.id, triggerId: admin.id, reason: '管理员在会话中要求停止' })
    assert.equal(cancelled, `cancelled ${queuedTicket.id}`)
    const stoppedTicket = await db.ticket.findById(queuedTicket.id)
    assert.equal(stoppedTicket.status, 'cancelled')
    assert.equal(typeof stoppedTicket.endedAt, 'string')
    const stoppedWorker = await db.worker.findById(queuedWorker.id)
    assert.equal(stoppedWorker.status, 'ended')
    assert.equal(stoppedWorker.endedReason, 'stopped')
    assert.equal(stoppedWorker.endedAt, stoppedTicket.endedAt)
    const queuedRecord = (await db.triggerDisposition.listByTrigger(admin.id)).find(row => row.stage === 'stop')
    assert.equal(queuedRecord?.ticketId, queuedTicket.id)
    assert.equal(queuedRecord?.outcome, 'cancelled')
    assert.equal(queuedRecord?.at, stoppedTicket.endedAt)
    assert.match(queuedRecord.reason, /操作者=alice/)
    assert.match(queuedRecord.reason, /来源=qq/)
    assert.match(queuedRecord.reason, /管理员在会话中要求停止/)
    assert.equal((await db.worker.findById(blockerWorker.id)).status, 'running', '停票只回收本票的 Worker')
    held.release()
    await settle()
    await workers.reconcile()
    await settle()
    assert.equal((await db.worker.findById(queuedWorker.id)).status, 'ended')
    assert.equal((await db.ticket.findById(queuedTicket.id)).status, 'cancelled')
    assert.equal(runtime.proposals.some(item => item.id === queuedWorker.id), false, '槽位释放后已撤回的 Worker 不得自动启动')
    assert.equal(await session.resolve(queuedWorker.id), null)

    const raceTicket = await botTicket('stop-race')
    const raceWorker = await db.worker.queue(raceTicket.id, p.id)
    const raceAdmin = await qqTrigger('stop-admin-2')
    const raceHold = runtime.holdPreStep()
    const dispatching = workers.reconcile()
    const racingStop = call(manager, 'stop_ticket', { ticketId: raceTicket.id, triggerId: raceAdmin.id })
    const [raceReceipt] = await Promise.all([racingStop, dispatching])
    assert.equal(raceReceipt, `cancelled ${raceTicket.id}`)
    raceHold.release()
    await settle()
    await workers.reconcile()
    await settle()
    assert.equal((await db.ticket.findById(raceTicket.id)).status, 'cancelled')
    assert.equal((await db.worker.findById(raceWorker.id)).status, 'ended')
    assert.equal((await db.triggerDisposition.listByTrigger(raceAdmin.id)).some(row => row.stage === 'stop' && row.outcome === 'cancelled'), true)

    const cancelTicket = await botTicket('stop-cancel-queued')
    const cancelWorker = await db.worker.queue(cancelTicket.id, p.id)
    const cancelReceipt = await call(manager, 'cancel', { workerId: cancelWorker.id })
    assert.match(cancelReceipt, /^accepted worker=s:[a-f0-9]+ · cancelled$/)
    assert.equal((await db.worker.findById(cancelWorker.id)).status, 'ended')
    assert.equal((await db.worker.findById(cancelWorker.id)).endedReason, 'stopped')
    assert.equal((await db.ticket.findById(cancelTicket.id)).status, 'queued')
    await workers.reconcile()
    await settle()
    assert.equal(runtime.proposals.some(item => item.id === cancelWorker.id), false)
    assert.equal((await db.worker.findById(cancelWorker.id)).status, 'ended')

    const guardTicket = await botTicket('stop-guard')
    const guardWorker = await db.worker.queue(guardTicket.id, p.id)
    const nonAdmin = await qqTrigger('stop-non-admin', 'bob')
    await db.inbox.enqueue({ id: 'stop-non-admin-mail', type: 'manager', projectId: p.id, origin: 'channel', kind: 'notice', ticketId: guardTicket.id, triggerId: nonAdmin.id, threadId: nonAdmin.threadId, message: '普通成员要求停止' })
    await call(manager, 'stop_ticket', { ticketId: guardTicket.id, triggerId: nonAdmin.id }, /必须绑定/)
    const botTrigger = await qqTrigger('stop-bot', 'hairyfbot', 0)
    await db.inbox.enqueue({ id: 'stop-bot-mail', type: 'manager', projectId: p.id, origin: 'channel', kind: 'notice', ticketId: guardTicket.id, triggerId: botTrigger.id, threadId: botTrigger.threadId, message: '机器人要求停止' })
    await call(manager, 'stop_ticket', { ticketId: guardTicket.id, triggerId: botTrigger.id }, /人发出的触发/)
    await call(orchestrator, 'stop_ticket', { ticketId: guardTicket.id, triggerId: admin.id }, /unknown tool|仅项目编排/)
    assert.equal((await db.ticket.findById(guardTicket.id)).status, 'queued')
    assert.equal((await db.worker.findById(guardWorker.id)).status, 'queued')
    assert.equal((await db.triggerDisposition.listByTrigger(nonAdmin.id)).some(row => row.stage === 'stop'), false)
    assert.equal((await db.triggerDisposition.listByTrigger(botTrigger.id)).some(row => row.stage === 'stop'), false)
  },
  async authorizationRecheck() {
    const { setting } = await import('@/service/setting.ts')
    const { administrator } = await import('@/service/administrator.ts')
    const { authorization } = await import('@/service/authorization.ts')
    await setting.save({ inferred: 'observe' })
    await administrator.setForChannel('github', ['alice'])
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const p = await project('authorization-recheck-project')
    await db.repository.setRemoteUrl(p.repositoryId, 'https://github.com/example/authorization-recheck', now)
    const threadId = 'github:example/authorization-recheck:1'
    await db.thread.record({ id: threadId, channelId: 'github', refId: 'example/authorization-recheck:1', kind: 'issue', title: '授权快照', url: 'https://github.com/example/authorization-recheck/issues/1', createdAt: now, updatedAt: now, projectId: p.id, triage: 'claimed', triagedAt: now })
    const triggerId = `${threadId}:comment:1`
    await db.trigger.ingest({ id: triggerId, channelId: 'github', threadId, kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: '请实现授权快照', url: 'https://github.com/example/authorization-recheck/issues/1#issuecomment-1', at: now, ref: null })
    const orchestrator = await session.activate(await session.create('orchestrator', {}))
    let sequence = 0
    const call = async (name, args) => {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `auth-${++sequence}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(15000),
        agent: orchestrator,
      })
      return outcome.results[0].result
    }
    const created = await call('dispatch_ticket', { title: '授权快照与复核', projectId: p.id, threadIds: [threadId] })
    assert.equal(created.isError, false, `dispatch_ticket must succeed: ${JSON.stringify(created)}`)
    const ticket = (await db.ticket.listAll()).find(row => row.projectId === p.id)
    assert.equal(typeof ticket?.id, 'string')
    const grants = await authorization.list(ticket.id)
    assert.equal(grants.length, 1)
    assert.equal(grants[0].basis, 'admin_mention')
    assert.equal(grants[0].channelId, 'github')
    assert.equal(grants[0].actorName, 'alice')
    assert.equal(grants[0].triggerId, triggerId)
    assert.match(grants[0].policyDigest, /^[a-f0-9]{64}$/)
    assert.equal(await call('dispatch_ticket', { ticketId: ticket.id }).then(result => result.isError), false)
    const firstRecheck = (await authorization.list(ticket.id)).at(-1)
    assert.equal(firstRecheck.recheckResult, 'allowed')
    await administrator.setForChannel('github', [])
    const denied = await call('dispatch_ticket', { ticketId: ticket.id })
    assert.equal(denied.isError, true)
    assert.match(JSON.stringify(denied), /授权复核未通过/)
    assert.match(JSON.stringify(denied), /管理员身份已被移除/)
    const rows = await authorization.list(ticket.id)
    assert.equal(rows.filter(row => row.recheckResult === null).length, 1)
    assert.equal(rows[0].policyDigest, grants[0].policyDigest, '原授权快照不得被复核覆盖')
    assert.equal(rows.at(-1).recheckResult, 'denied')
    assert.equal(rows.at(-1).recheckReason, 'administrator_removed')
    await authorization.confirm(ticket.id)
    const resumed = await call('dispatch_ticket', { ticketId: ticket.id })
    assert.equal(resumed.isError, false, `dispatch must succeed after reconfirmation: ${JSON.stringify(resumed)}`)
    assert.equal((await authorization.list(ticket.id)).at(-1).recheckResult, 'allowed')
  },
  async resultHumanMerge() {
    const { credentialRef } = await import('@deepseek-ai/dsh-credentials')
    const { shell } = await import('@/service/shell.ts')
    const { startGithubMergeEndpoint, writeHostGithubLogin } = await import('./github-merge-endpoint.mjs')
    const hostToken = 'supermesh-synthetic-host-merge-token'
    const botToken = 'supermesh-synthetic-bot-merge-token'
    const ambientToken = 'ambient-token-must-not-be-used'
    const hostLogin = 'host-merge-owner'
    const botLogin = 'hairyfbot'
    const metadata = { commitName: 'Supermesh isolated bot', commitEmail: 'supermesh-bot@example.invalid' }
    await runtime.ctx.credentials.set(credentialRef('SUPERMESH_GITHUB_TOKEN'), botToken)
    await db.channel.saveConfiguration('github', 'GitHub', 'https://github.com', true, metadata, { name: botLogin, avatar: null })
    await mkdir(process.env.GH_CONFIG_DIR, { recursive: true })
    await writeFile(join(process.env.GH_CONFIG_DIR, 'hosts.yml'), JSON.stringify({ 'github.com': { oauth_token: ambientToken, user: 'ambient-account', git_protocol: 'https' } }), { mode: 0o600 })
    await writeHostGithubLogin(process.env.HOME, hostToken, hostLogin)
    const endpoint = await startGithubMergeEndpoint({
      directory: join(process.cwd(), 'merge-endpoint'),
      hostToken,
      hostLogin,
      botToken,
      botLogin,
    })
    process.env.HTTPS_PROXY = endpoint.proxyUrl
    process.env.NO_PROXY = ''
    process.env.no_proxy = ''
    process.env.SSL_CERT_FILE = endpoint.caFile
    const previousToken = process.env.GH_TOKEN
    const previousHost = process.env.GH_HOST
    process.env.GH_TOKEN = ambientToken
    process.env.GH_HOST = 'ambient-host.invalid'
    let stop
    try {
      stop = await shell.start()
      const { H3 } = await import('h3')
      const { default: mergeRoute } = await import('@/server/routes/ticket.[id].merge.post.ts')
      const app = new H3()
      app.post('/api/supermesh/ticket/:id/merge', mergeRoute)
      const postMerge = async (ticketId, body) => {
        const response = await app.fetch(new Request(`http://127.0.0.1/api/supermesh/ticket/${ticketId}/merge`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }))
        const text = await response.text()
        assert.equal(response.status, 200, text)
        return JSON.parse(text)
      }
      const createRepository = async (label, sourceKind, options = {}) => {
        const directory = join(process.cwd(), `${label}-repository`)
        const origin = join(process.cwd(), `${label}-origin.git`)
        await mkdir(directory)
        await git('git', ['init', '--bare', origin], { cwd: process.cwd() })
        await git('git', ['init'], { cwd: directory })
        await git('git', ['symbolic-ref', 'HEAD', 'refs/heads/main'], { cwd: directory })
        await git('git', ['-c', 'user.name=Initial author', '-c', 'user.email=initial@example.invalid', '-c', 'core.hooksPath=', '-c', 'commit.gpgSign=false', 'commit', '--allow-empty', '-m', 'Initialize isolated test repository'], { cwd: directory })
        await git('git', ['remote', 'add', 'origin', origin], { cwd: directory })
        await git('git', ['push', '-u', 'origin', 'HEAD'], { cwd: directory })
        if (options.branch) {
          await git('git', ['checkout', '-b', options.branch], { cwd: directory })
          await writeFile(join(directory, 'delivered.txt'), `${label}\n`)
          await git('git', ['add', '.'], { cwd: directory })
          await git('git', ['-c', 'user.name=Worker', '-c', 'user.email=worker@example.invalid', '-c', 'commit.gpgSign=false', 'commit', '-m', 'feat: deliver local change'], { cwd: directory })
          await git('git', ['checkout', 'main'], { cwd: directory })
        }
        const projectId = `project-${label}`
        await db.project.createProject({ id: projectId, name: `Project ${label}`, createdAt: now, updatedAt: now })
        const repositoryId = `repo-${label}`
        await db.repository.create({
          id: repositoryId,
          projectId,
          name: `owner/${label}`,
          slug: label,
          directory,
          remoteUrl: options.remoteUrl ?? null,
          sourceKind,
          defaultBranch: 'main',
          createdAt: now,
          updatedAt: now,
        })
        return { directory, projectId, repositoryId }
      }
      const createTicket = async (ticketId, projectId, repositories) => {
        await db.ticket.create({ id: ticketId, projectId, channelId: 'github', title: ticketId, status: 'ready', createdAt: now, updatedAt: now })
        await db.ticketRepository.attachMany(ticketId, repositories.map(item => item.repositoryId), now)
        for (const item of repositories)
          await db.ticketRepository.setStatus(ticketId, item.repositoryId, 'ready', now)
      }

      const single = await createRepository('single-pr', 'local')
      const singleTicket = 'ticket-human-merge-single'
      await createTicket(singleTicket, single.projectId, [single])
      await db.ticketRepository.setPullRequest(singleTicket, single.repositoryId, endpoint.url, 'open', null, now)
      const singleResponse = await postMerge(singleTicket, { repositoryId: single.repositoryId, method: 'pr' })
      assert.equal(singleResponse.ok, true, JSON.stringify(singleResponse))
      assert.equal(singleResponse.results[0].ok, true, JSON.stringify(singleResponse))
      assert.equal(singleResponse.results[0].method, 'pr')
      assert.equal(singleResponse.ticketDone, true)
      assert.equal(endpoint.attempts.at(-1)?.login, hostLogin, JSON.stringify(endpoint.attempts))
      assert.equal(endpoint.attempts.at(-1)?.allowed, true)
      assert.equal(endpoint.attempts.at(-1)?.input?.mergeMethod, 'MERGE')
      assert.equal(endpoint.attempts.length, 1)
      assert.equal((await db.ticketRepository.find(singleTicket, single.repositoryId))?.status, 'merged')
      assert.equal((await db.ticket.findById(singleTicket))?.status, 'done')

      const clone = await createRepository('clone-pr', 'clone', { remoteUrl: 'https://github.com/owner/clone-pr' })
      const cloneTicket = 'ticket-human-merge-clone'
      await createTicket(cloneTicket, clone.projectId, [clone])
      await db.ticketRepository.setPullRequest(cloneTicket, clone.repositoryId, endpoint.url, 'open', null, now)
      const cloneResponse = await postMerge(cloneTicket, { repositoryId: clone.repositoryId, method: 'squash' })
      assert.equal(cloneResponse.ok, true, JSON.stringify(cloneResponse))
      assert.equal(cloneResponse.results[0].method, 'squash')
      assert.equal(endpoint.attempts.at(-1)?.login, hostLogin, JSON.stringify(endpoint.attempts))
      assert.equal(endpoint.attempts.at(-1)?.input?.mergeMethod, 'SQUASH')
      assert.equal(endpoint.attempts.length, 2)
      assert.equal((await db.ticketRepository.find(cloneTicket, clone.repositoryId))?.status, 'merged')

      const allPr = await createRepository('all-pr', 'local')
      const allLocal = await createRepository('all-local', 'local', { branch: 'dsh/all-local' })
      const allTicket = 'ticket-human-merge-all'
      await createTicket(allTicket, allPr.projectId, [allPr, allLocal])
      await db.ticketRepository.setPullRequest(allTicket, allPr.repositoryId, endpoint.url, 'open', null, now)
      await db.ticketRepository.setWorktree(allTicket, allLocal.repositoryId, { worktreePath: null, branch: 'dsh/all-local', baseBranch: 'main' }, now)
      const allResponse = await postMerge(allTicket, {})
      assert.equal(allResponse.ok, true, JSON.stringify(allResponse))
      assert.equal(allResponse.ticketDone, true)
      assert.equal(allResponse.results.length, 2)
      assert.equal(allResponse.results.every(item => item.ok), true, JSON.stringify(allResponse))
      assert.equal(endpoint.attempts.at(-1)?.login, hostLogin, JSON.stringify(endpoint.attempts))
      assert.equal(endpoint.attempts.at(-1)?.input?.mergeMethod, 'MERGE')
      assert.equal(endpoint.attempts.length, 3)
      assert.equal(await readFile(join(allLocal.directory, 'delivered.txt'), 'utf8'), 'all-local\n')
      assert.equal((await db.ticketRepository.find(allTicket, allPr.repositoryId))?.status, 'merged')
      assert.equal((await db.ticketRepository.find(allTicket, allLocal.repositoryId))?.status, 'merged')

      const guarded = await createRepository('worker-guard', 'local')
      const guardTicket = 'ticket-worker-merge-guard'
      await createTicket(guardTicket, guarded.projectId, [guarded])
      await db.ticketRepository.setPullRequest(guardTicket, guarded.repositoryId, endpoint.url, 'open', null, now)
      const { agent: workerAgent } = await createRoleWorkerSession(guarded.projectId, 'ticket-worker-session', guarded.directory)
      let sequence = 0
      const callShell = async (command) => {
        const batch = await runtime.ctx.tools.execute({
          calls: [{ type: 'tool-call', id: `merge-guard-${++sequence}`, name: dialect, arguments: JSON.stringify({ command, description: 'Verify Worker merge boundary', workdir: guarded.directory }) }],
          signal: AbortSignal.timeout(30000),
          agent: workerAgent,
        })
        return batch.results[0].result
      }
      const beforeGuard = endpoint.attempts.length
      const directDefault = await callShell('gh-default pr merge 1 --merge --repo owner/worker-guard')
      assert.equal(directDefault.isError, false, JSON.stringify(directDefault.error ?? directDefault))
      assert.notEqual(directDefault.value.exitCode, 0)
      assert.match(`${directDefault.value.stdout.text}${directDefault.value.stderr.text}`, /only allows auto-merge/)
      const directSquash = await callShell('gh-default pr merge 1 --squash --repo owner/worker-guard')
      assert.equal(directSquash.isError, false, JSON.stringify(directSquash.error ?? directSquash))
      assert.notEqual(directSquash.value.exitCode, 0)
      assert.match(`${directSquash.value.stdout.text}${directSquash.value.stderr.text}`, /only allows auto-merge/)
      const directBot = await callShell(`gh pr merge ${endpoint.url} --merge`)
      assert.equal(directBot.isError, false, JSON.stringify(directBot.error ?? directBot))
      assert.notEqual(directBot.value.exitCode, 0)
      assert.match(`${directBot.value.stdout.text}${directBot.value.stderr.text}`, /hairyfbot does not have the correct permissions to execute `MergePullRequest`/)
      assert.equal(endpoint.attempts.length, beforeGuard + 1, JSON.stringify(endpoint.attempts))
      assert.equal(endpoint.attempts.at(-1)?.token, botToken)
      assert.equal(endpoint.attempts.at(-1)?.login, botLogin)
      assert.equal(endpoint.attempts.at(-1)?.allowed, false)
      assert.equal((await db.ticketRepository.find(guardTicket, guarded.repositoryId))?.status, 'ready')
    }
    finally {
      if (stop)
        await stop()
      await endpoint.close()
      if (previousToken === undefined)
        delete process.env.GH_TOKEN
      else
        process.env.GH_TOKEN = previousToken
      if (previousHost === undefined)
        delete process.env.GH_HOST
      else
        process.env.GH_HOST = previousHost
    }
  },
  async chatEnvironment() {
    const { recordChatRoomMeta } = await import('@/channel/chat/archive.ts')
    const suffix = Math.random().toString(16).slice(2, 10)
    const at = new Date().toISOString()
    await db.channel.saveConfiguration('qq', 'QQ', null, true, { commitName: '', commitEmail: '' })
    const projectA = await project('environment-project-a')
    const projectB = await project('environment-project-b')
    const chatId = `env-${suffix}`
    const threadId = `qq:group:${chatId}`
    await recordChatRoomMeta('qq', { chatId, scope: 'group', title: '环境群 A' })
    await db.thread.record({ id: threadId, channelId: 'qq', projectId: projectA.id, refId: `group:${chatId}`, kind: 'chat', title: '环境群 A', url: `thread/${threadId}`, createdAt: at, updatedAt: at, triagedAt: null })
    const envTexts = async (sessionId) => {
      const { events } = await session.history(sessionId)
      return events.flatMap(event => event.type === 'agent/inbox/spliced' ? event.data.inserted : event.type === 'user/message' ? [event.data] : [])
        .filter(message => message.source.kind === 'supermesh-chat-environment')
        .map(message => message.content.flatMap(part => part.type === 'text' ? [part.text] : []).join(''))
    }
    const orchestratorId = await session.create('orchestrator', {})
    const orchestrator = await session.activate(orchestratorId)
    const managerAId = await session.create('manager', { projectId: projectA.id })
    const managerBId = await session.create('manager', { projectId: projectB.id })
    const initial = await envTexts(orchestratorId)
    assert.ok(initial.some(text => text.includes('[上下文注入 rev=1]') && text.includes('Disabled channels: DS Bot, 飞书, 微信')), JSON.stringify(initial))
    assert.ok(initial.some(text => text.includes('环境群 A target: tgt_group_')), JSON.stringify(initial))
    assert.ok((await envTexts(managerAId)).some(text => text.includes('环境群 A target: tgt_group_')))
    assert.ok(!(await envTexts(managerBId)).some(text => text.includes('环境群 A')))
    const ticket = await db.ticket.createWithThreads(projectA.id, 'env worker', [threadId])
    const queued = await db.worker.queue(ticket.id, projectA.id, false)
    await session.create('worker', { sessionId: queued.id, ticketId: ticket.id, projectId: projectA.id, directory: projectA.directory })
    const workerAgent = await session.activate(queued.id)
    const { scopeOf } = await import('@deepseek-ai/dsh-scope')
    const workerContext = async () => {
      const assembly = await workerAgent.ctx.systemPrompt.assemble({ session: workerAgent.session, scope: scopeOf(workerAgent.ctx) })
      return assembly.contexts.find(entry => entry.name === 'supermesh:chat-environment')?.text ?? ''
    }
    assert.ok((await workerContext()).includes('环境群 A target: tgt_group_'), await workerContext())
    const handle = /环境群 A target: (tgt_group_[a-f0-9]+)/.exec(initial.find(text => text.includes('环境群 A target:')))[1]
    await recordChatRoomMeta('qq', { chatId, scope: 'group', title: '环境群 B' })
    await inbox.notify(orchestrator)
    assert.ok((await envTexts(orchestratorId)).some(text => text.includes('[上下文变更 rev=2]') && text.includes('~ QQ / Group: "环境群 A" → "环境群 B"')))
    const callOn = async (agent, name, args) => {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `call-${name}-${Math.random()}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(15000),
        agent,
      })
      const result = outcome.results[0].result
      return { failed: result.isError, text: result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n') }
    }
    const call = async (name, args) => callOn(orchestrator, name, args)
    const parseSend = (text) => {
      const match = /^(queued|done|stalled|asked) (i:[a-f0-9]+) · purpose=([a-z]+) · role=([a-z]+)(?: · error=(\S+))?$/.exec(text)
      assert.ok(match, `unexpected send_channel receipt: ${text}`)
      return { status: match[1], id: match[2], purpose: match[3], role: match[4], ...(match[5] ? { error: match[5] } : {}) }
    }
    const notice = await call('send_channel', { purpose: 'notice', target: handle, text: '单向通知', idempotencyKey: 'notice-1' })
    assert.equal(notice.failed, false, notice.text)
    const noticeBody = parseSend(notice.text)
    assert.equal(noticeBody.purpose, 'notice')
    assert.equal(noticeBody.status, 'queued')
    assert.equal(noticeBody.role, 'orchestrator')
    const noticeRows = (await db.inbox.listRecent(100)).filter(row => row.replyPurpose === 'notice' && row.targetId === chatId)
    assert.equal(noticeRows.length, 1)
    assert.equal(noticeRows[0].triggerId, null)
    assert.equal(noticeRows[0].channelId, 'qq')
    assert.equal(noticeRows[0].targetType, 'group')
    assert.equal(noticeRows[0].kind, 'notice')
    const retriedNotice = await call('send_channel', { purpose: 'notice', target: handle, text: '不同正文但同幂等键', idempotencyKey: 'notice-1' })
    assert.equal(retriedNotice.failed, false, retriedNotice.text)
    assert.equal(parseSend(retriedNotice.text).id, noticeBody.id)
    assert.equal((await db.inbox.listRecent(100)).filter(row => row.replyPurpose === 'notice' && row.targetId === chatId).length, 1)
    const secondNotice = await call('send_channel', { purpose: 'notice', target: handle, text: '第二条单向通知' })
    assert.equal(secondNotice.failed, false, secondNotice.text)
    assert.notEqual(parseSend(secondNotice.text).id, noticeBody.id)
    assert.equal((await db.inbox.listPendingAsk()).some(row => row.message.includes('单向通知')), false)
    const managerB = await session.activate(managerBId)
    const deniedNotice = await callOn(managerB, 'send_channel', { purpose: 'notice', target: handle, text: '越权通知' })
    assert.equal(deniedNotice.failed, true)
    assert.match(deniedNotice.text, /scope_denied/)
    const read = await call('read_channel', { resource: handle, view: 'meta' })
    assert.equal(read.failed, false, read.text)
    assert.ok(read.text.includes('环境群 B'), read.text)
    await db.sourceState.remove('qq', `chat_meta:${chatId}`)
    await db.deleteFrom('thread').where('id', '=', threadId).execute()
    const gone = await call('read_channel', { resource: handle, view: 'meta' })
    assert.equal(gone.failed, true)
    assert.match(gone.text, /target_gone/)
    const goneSend = await call('send_channel', { purpose: 'notice', target: handle, text: '发往已删除目标' })
    assert.equal(goneSend.failed, true)
    assert.match(goneSend.text, /target_gone/)
    const afterGone = await envTexts(orchestratorId)
    assert.ok(afterGone.at(-1)?.includes('[上下文注入 rev=3]'), afterGone.at(-1))
    assert.ok(!afterGone.at(-1)?.includes('环境群 B'))
    await inbox.notify(workerAgent)
    assert.ok((await workerContext()).includes('[上下文注入 rev=3]'), await workerContext())
    const held = runtime.holdPreStep()
    await session.send(orchestratorId, '首次决策输入检查', 'queue', 'supermesh:test:chat-environment')
    await held.entered.promise
    const proposal = runtime.proposals.findLast(item => item.id === orchestratorId)
    const input = proposal.messages.flatMap(message => message.content.flatMap(part => part.type === 'text' ? [part.text] : []))
    assert.ok(input.some(text => text.includes('[上下文注入 rev=3]')), JSON.stringify(input))
    assert.ok(input.includes('首次决策输入检查'))
    held.release()
    await settle()
  },
  async chiefOrchestratorRouting() {
    const { bot: botService } = await import('@/service/bot.ts')
    const { chatEnvironment } = await import('@/service/chat-environment.ts')
    await db.insertInto('channel').values({ id: 'ds-bot', name: 'DS Bot', enabled: 1, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.sourceState.set('ds-bot', 'configuration', JSON.stringify({ commitName: '', commitEmail: '', providerId: 'mesh', meshBot: true }), now)
    botService.readDirectory = () => ({
      self: { id: 'mesh', name: 'Mesh' },
      adminName: 'Chief',
      bots: [
        { id: 'mesh', name: 'Mesh', role: 'Engineering delivery', self: true, main: false },
        { id: 'chief', name: 'Chief', role: 'Chief of Staff', self: false, main: true },
        { id: 'admin-bot', name: 'admin', role: 'main', self: false, main: false },
      ],
      groups: [
        {
          chatId: 'room:mesh:r1',
          roomId: 'r1',
          name: 'DSH Supermesh',
          directories: [],
          adminId: 'chief',
          adminName: 'Chief',
          members: [
            { id: 'mesh', name: 'Mesh', role: 'Engineering delivery', self: true, admin: false },
            { id: 'chief', name: 'Chief', role: 'Chief of Staff', self: false, admin: true },
          ],
          rosterComplete: true,
        },
      ],
    })
    const threadId = 'ds-bot:group:room:mesh:r1'
    const humanTriggerId = `${threadId}:msg:human-1`
    const passiveTriggerId = `${threadId}:batch:passive-1`
    const chiefBotTriggerId = `${threadId}:msg:chief-1`
    await db.thread.record({ id: threadId, channelId: 'ds-bot', refId: 'group:room:mesh:r1', kind: 'chat', title: 'DSH Supermesh', url: `thread/${threadId}`, projectId: null, mainAgentId: 'default', createdAt: now, updatedAt: now })
    await db.trigger.ingest({ id: humanTriggerId, channelId: 'ds-bot', threadId, kind: 'comment', actorName: 'alice', human: 1, mentioned: 1, text: '这个 bug 帮我转交主编排处理', url: `thread/${threadId}`, at: now, ref: 'human-1' })
    await db.trigger.ingest({ id: passiveTriggerId, channelId: 'ds-bot', threadId, kind: 'comment', actorName: 'alice', human: 1, mentioned: 0, text: '旁听提案：建议后台排查轮询问题', url: `thread/${threadId}`, at: now, ref: 'passive_batch' })
    await db.trigger.ingest({ id: chiefBotTriggerId, channelId: 'ds-bot', threadId, kind: 'comment', actorName: 'Chief', human: 0, mentioned: 1, text: '收到，这里是 Chief 的聊天回复', url: `thread/${threadId}`, at: now, ref: 'chief-1' })

    const receptionId = await session.create('reception', { mainAgentId: 'default' })
    const reception = await session.activate(receptionId)
    const catalog = await chatEnvironment.snapshot({ role: 'reception', mainAgentId: 'default' })
    const chiefTarget = catalog.targets.find(target => target.name === 'Chief' && target.targetType === 'bot')
    assert.ok(chiefTarget, 'the DS Bot directory must expose Chief as a channel bot target')
    assert.match(chiefTarget.target, /^tgt_bot_[a-f0-9]{12}$/)
    assert.equal(chiefTarget.targetType, 'bot')
    assert.equal(catalog.targets.some(target => ['orchestrator', 'reception', 'manager', 'worker'].includes(target.target)), false)
    const envText = async (sessionId) => {
      const { events } = await session.history(sessionId)
      return events.flatMap(event => event.type === 'agent/inbox/spliced' ? event.data.inserted : event.type === 'user/message' ? [event.data] : [])
        .filter(message => message.source.kind === 'supermesh-chat-environment')
        .map(message => message.content.flatMap(part => part.type === 'text' ? [part.text] : []).join(''))
        .join('\n')
    }
    const initial = await envText(receptionId)
    assert.ok(initial.includes('Internal roles (reception, orchestrator, manager, worker) are not chat targets'), initial)
    assert.ok(initial.includes('Bots (external chat bots, not Supermesh roles):'), initial)
    assert.ok(initial.includes(`Chief target: ${chiefTarget.target}`), initial)
    assert.ok(initial.includes('Admin (chat bot): Chief'), initial)
    assert.ok(initial.includes('Chief (group admin)'), initial)
    assert.equal(/Chief \(main|main, /.test(initial), false, initial)

    let sequence = 0
    const call = async (name, args) => {
      const outcome = await runtime.ctx.tools.execute({
        calls: [{ type: 'tool-call', id: `chief-routing-${++sequence}`, name, arguments: JSON.stringify(args) }],
        signal: AbortSignal.timeout(15000),
        agent: reception,
      })
      const result = outcome.results[0].result
      const text = result.content ? result.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n') : ''
      return { failed: result.isError, text: text || result.error?.message || '' }
    }
    const chiefNotices = async () => (await db.inbox.listRecent(200)).filter(row => row.origin === 'reception' && row.replyPurpose === 'notice' && row.channelId === 'ds-bot' && row.targetType === 'bot' && row.targetId === 'chief')
    const orchestratorMail = async triggerId => (await db.inbox.listScoped({ type: 'orchestrator', mainAgentId: 'default' })).filter(row => triggerId === undefined || row.triggerId === triggerId)

    const roleTarget = await call('send_channel', { purpose: 'notice', target: 'orchestrator', text: '内部反馈：请后台排查' })
    assert.equal(roleTarget.failed, true, roleTarget.text)
    assert.match(roleTarget.text, /内部角色|仅支持.*target/)
    const displayNameTarget = await call('send_channel', { purpose: 'notice', target: 'Chief', text: '内部反馈：请后台排查' })
    assert.equal(displayNameTarget.failed, true, displayNameTarget.text)
    assert.match(displayNameTarget.text, /仅支持.*target|不接受显示名/)
    const silentlyBotTarget = await call('send_channel', { purpose: 'notice', target: chiefTarget.target, text: '[转主编排] 用户反馈 bug，请后台排查' })
    assert.equal(silentlyBotTarget.failed, true, silentlyBotTarget.text)
    assert.match(silentlyBotTarget.text, /chat=true|聊天机器人|delegate_to_orchestrator/)
    assert.deepEqual(await chiefNotices(), [])

    const delegated = await call('delegate_to_orchestrator', { summary: '用户反馈 bug 需后台排查', details: '用户反馈：把 bug 转交主编排，不得发给 Chief。', triggerId: humanTriggerId })
    assert.equal(delegated.failed, false, delegated.text)
    const delegatedReceipt = JSON.parse(delegated.text)
    assert.equal(delegatedReceipt.target, 'orchestrator')
    assert.equal((await db.inbox.findById(delegatedReceipt.id))?.type, 'orchestrator')
    assert.equal((await db.inbox.findById(delegatedReceipt.id))?.status, 'pending')
    assert.ok((await orchestratorMail(humanTriggerId)).some(row => row.id === delegatedReceipt.id))
    const passive = await call('delegate_to_orchestrator', { summary: '旁听提案转后台评估', details: '旁听提案需要后台主编排评估。', triggerId: passiveTriggerId })
    assert.equal(passive.failed, false, passive.text)
    assert.ok((await orchestratorMail(passiveTriggerId)).some(row => row.id === JSON.parse(passive.text).id))
    assert.deepEqual(await chiefNotices(), [])
    const orchestratorId = await waitFor(() => session.findOrchestrator())
    const mailbox = await inbox.peek(orchestratorId)
    assert.ok(mailbox?.messages.some(row => row.id === delegatedReceipt.id && row.message.includes('用户反馈')), 'orchestrator mailbox must hold the delegated feedback')

    const asked = await call('ask_user', { triggerId: chiefBotTriggerId, question: '请主编排确认是否继续', options: [{ label: '继续' }, { label: '停止' }] })
    assert.equal(asked.failed, true, asked.text)
    assert.match(asked.text, /仅支持向人类提问|机器人/)
    const botDelegated = await call('delegate_to_orchestrator', { summary: 'Chief 回复', details: 'Chief 聊天回复不是用户委托', triggerId: chiefBotTriggerId })
    assert.equal(botDelegated.failed, true, botDelegated.text)
    assert.match(botDelegated.text, /机器人|人类|Chief/)
    assert.deepEqual(await orchestratorMail(chiefBotTriggerId), [])

    const chatToChief = await call('send_channel', { purpose: 'notice', target: chiefTarget.target, chat: true, text: '用户想找你聊聊方案' })
    assert.equal(chatToChief.failed, false, chatToChief.text)
    assert.match(chatToChief.text, /purpose=notice/)
    const chatRows = await chiefNotices()
    assert.equal(chatRows.some(row => row.message === '用户想找你聊聊方案'), true)
    assert.deepEqual((await orchestratorMail()).filter(row => row.message.includes('用户想找你聊聊方案')), [])

    const observed = await call('read_channel', { resource: `thread/${threadId}`, view: 'meta' })
    assert.equal(observed.failed, false, observed.text)
    const groupReply = await call('send_channel', { purpose: 'answer', triggerId: humanTriggerId, text: '@Chief 用户想找你聊聊，请答复' })
    assert.equal(groupReply.failed, false, groupReply.text)
    assert.match(groupReply.text, /purpose=answer/)
    assert.deepEqual((await orchestratorMail()).filter(row => row.message.includes('@Chief 用户想找你聊聊')), [])
  },
  async workerModelScope() {
    const p = await project('worker-model-scope')
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 0, host: null, createdAt: now }).onConflict(oc => oc.column('id').doNothing()).execute()
    const oldModel = { provider: 'deepseek-official', model: 'deepseek-chat' }
    const nextModel = { provider: 'deepseek-official', model: 'deepseek-v4-flash' }
    const registerModel = async () => {
      const { LlmAdapter } = await import('@deepseek-ai/dsh-llm')
      class TestModelAdapter extends LlmAdapter {
        async* stream() {
          throw new Error('workerModelScope does not call model streams')
        }
      }
      runtime.ctx.llm.registerAdapter(['deepseek-official'], new TestModelAdapter())
    }
    const patchWorkerModel = async (model) => {
      const { H3 } = await import('h3')
      const { default: agentModelPatch } = await import('@/server/routes/agent.model.patch.ts')
      const app = new H3()
      app.patch('/api/supermesh/agent/model', agentModelPatch)
      const response = await app.fetch(new Request('http://127.0.0.1/api/supermesh/agent/model', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'worker', ...model }),
      }))
      assert.equal(response.status, 200, await response.clone().text())
      return response.json()
    }
    const selectionOf = async (id) => {
      const { events } = await session.history(id)
      return events.findLast(event => event.type === 'model/selection')?.data ?? null
    }
    const createWorker = async (ticketId) => {
      await db.ticket.create({ id: ticketId, projectId: p.id, channelId: 'github', title: ticketId, description: null, status: 'queued', createdAt: now, updatedAt: now, startedAt: null, endedAt: null, paused: 0, prepareError: null })
      return db.worker.queue(ticketId, p.id)
    }
    const createWorkerSession = (ticketId, id) => session.create('worker', { sessionId: id, ticketId, projectId: p.id, directory: p.directory })

    await registerModel()
    assert.deepEqual((await patchWorkerModel(oldModel)).models.worker, oldModel)
    const running = await createWorker('model-running')
    await createWorkerSession('model-running', running.id)
    await db.worker.start(running.id, now)
    const queued = await createWorker('model-queued')
    await createWorkerSession('model-queued', queued.id)
    const queuedWithoutSession = await createWorker('model-queued-without-session')
    const ended = await createWorker('model-ended')
    await createWorkerSession('model-ended', ended.id)
    await db.worker.end(ended.id, 'completed', now)
    const archived = await createWorker('model-archived')
    await createWorkerSession('model-archived', archived.id)
    await db.worker.end(archived.id, 'completed', now)
    for (const id of [running.id, queued.id, ended.id, archived.id])
      assert.deepEqual(await selectionOf(id), oldModel, '每个已有 Worker 会话在创建时必须先记录旧模型')
    await runtime.ctx.workspaceRegistry.archiveSession(SessionId(archived.id), { stopActivity: true })
    await settle()
    await runtime.close()
    runtime = await start()
    await registerModel()
    assert.equal(runtime.ctx.agents.list().length, 0, '重启后所有已有 Worker 会话都必须先处于冷态')

    assert.deepEqual((await patchWorkerModel(nextModel)).models.worker, nextModel)
    const live = new Set(runtime.ctx.agents.list().map(agent => agent.id))
    assert.deepEqual(live, new Set([running.id, queued.id, ended.id]), '保存必须恢复并更新 running、排队且已有日志、已结束但仍保留的 Worker 会话')
    for (const id of [running.id, queued.id, ended.id]) {
      const agent = runtime.ctx.agents.get(SessionId(id))
      assert.ok(agent, `${id} must be resumed for model selection`)
      assert.deepEqual(agent.model.current(), nextModel)
      assert.deepEqual(await selectionOf(id), nextModel)
    }
    assert.equal(runtime.ctx.agents.get(SessionId(archived.id)), undefined, '已归档会话不得为切换模型而恢复')
    assert.deepEqual(await selectionOf(archived.id), oldModel, '已归档会话不得被改写模型')

    await createWorkerSession('model-queued-without-session', queuedWithoutSession.id)
    const fresh = await session.activate(queuedWithoutSession.id)
    assert.deepEqual(fresh.model.current(), nextModel, '保存时还没有日志的排队 Worker 在创建会话时应使用新设置')
    assert.deepEqual(await selectionOf(queuedWithoutSession.id), nextModel)

    await settle()
    await runtime.close()
    runtime = await start()
    assert.equal(runtime.ctx.agents.list().length, 0)
    for (const id of [running.id, queued.id, queuedWithoutSession.id, ended.id])
      assert.deepEqual(await selectionOf(id), nextModel, '切换后的模型选择必须持久化到会话日志')
    assert.deepEqual(await selectionOf(archived.id), oldModel)
    assert.deepEqual((await session.activate(ended.id)).model.current(), nextModel, '重启后恢复已结束的 Worker 会话仍使用保存时的模型')
  },
  async multiMainAgentSessions() {
    const { mainAgent } = await import('@/service/main-agent.ts')
    const defaultAgent = await mainAgent.ensureDefault()
    const [defaultOrch, defaultRecep] = await Promise.all([
      session.create('orchestrator', { mainAgentId: defaultAgent.id }),
      session.create('reception', { mainAgentId: defaultAgent.id }),
    ])
    const agentA = await mainAgent.create({ name: 'Agent Alpha' })
    const agentB = await mainAgent.create({ name: 'Agent Beta' })

    const [aRecep, bRecep, aOrch, bOrch] = await Promise.all([
      session.create('reception', { mainAgentId: agentA.id }),
      session.create('reception', { mainAgentId: agentB.id }),
      session.create('orchestrator', { mainAgentId: agentA.id }),
      session.create('orchestrator', { mainAgentId: agentB.id }),
    ])

    const allIds = new Set([defaultOrch, defaultRecep, aRecep, bRecep, aOrch, bOrch])
    assert.equal(allIds.size, 6, '每个主代理的 reception 与 orchestrator 必须拥有独立会话 ID')

    assert.deepEqual(await session.resolve(defaultRecep), { role: 'reception', mainAgentId: defaultAgent.id })
    assert.deepEqual(await session.resolve(aRecep), { role: 'reception', mainAgentId: agentA.id })
    assert.deepEqual(await session.resolve(bRecep), { role: 'reception', mainAgentId: agentB.id })
    assert.deepEqual(await session.resolve(aOrch), { role: 'orchestrator', mainAgentId: agentA.id })
    assert.deepEqual(await session.resolve(bOrch), { role: 'orchestrator', mainAgentId: agentB.id })

    assert.equal(await session.findReception(agentA.id), aRecep)
    assert.equal(await session.findReception(agentB.id), bRecep)
    assert.equal(await session.findOrchestrator(agentA.id), aOrch)
    assert.equal(await session.findOrchestrator(agentB.id), bOrch)
    assert.equal(await session.findReception(defaultAgent.id), defaultRecep)
  },
}

try {
  const manifest = require('@deepseek-ai/dsh/package.json')
  assert.equal(manifest.name, '@deepseek-ai/dsh')
  assert.equal(process.cwd(), process.env.SUPERMESH_TEST_CWD)
  assert.equal(process.env.DSH_HOME, join(process.cwd(), 'home'))
  assert.equal(Object.hasOwn(cases, process.argv[2]), true, 'unknown integration case')
  runtime = await start(['workerCrashOnRecovery', 'workerRepeatedCrash'].includes(caseName) ? { pluginStartup: true, hold: true } : {})
  await cases[process.argv[2]]()
  process.stdout.write(`SUPERMESH_RUNTIME_PASS ${process.argv[2]} DSH=${manifest.version}\n`)
}
finally {
  if (runtime)
    await runtime.close()
  await storage.dispose()
  await db.destroy()
}
