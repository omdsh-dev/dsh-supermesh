import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { SessionRequestId } from '@deepseek-ai/dsh-api-session-controller'
import type { SessionHeader } from '@deepseek-ai/dsh-session'
import type { SessionLogSnapshot } from '@deepseek-ai/dsh-session-query'
import type {} from '@deepseek-ai/dsh-session-title'
import type { Workspace } from '@deepseek-ai/dsh-workspace'
import { randomUUID } from 'node:crypto'
import { lstat, mkdir } from 'node:fs/promises'
import { basename } from 'node:path'
import { agentPresetProjectionDefinition } from '@deepseek-ai/dsh-agent-preset-registry'
import { checkSessionLog, SessionId } from '@deepseek-ai/dsh-session'
import { ArraySessionData } from '@deepseek-ai/dsh-session-data'
import { Session } from '@deepseek-ai/dsh-session-store'
import { realpathNormalize, WorkspaceId } from '@deepseek-ai/dsh-workspace'
import { getServerContext } from 'dsh-h3/utils'
import { DSH_PLUGIN_HOME, DSH_WORKSPACE_HOME } from '@/config/paths'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { singlet } from '@/runtime/singlet'
import { server } from '@/server'
import { askWait } from '@/service/ask-wait'
import { inbox } from '@/service/inbox'
import { mainAgent } from '@/service/main-agent'
import { references } from '@/service/references'
import { setting } from '@/service/setting'
import { storage } from '@/storage'
import { orchestratorId } from '@/storage/orchestrator'
import { defineService } from '@/utils/service'
import { isSessionContentionError, sessionErrorMessage } from '@/utils/session-errors'
import { isWorkspaceAvailable, workspaceDirectory } from '@/utils/workspace'

declare module '@deepseek-ai/cordis' {
  interface Context {
    goals: {
      get: (agent: Agent) => { id: string, revision: number, phase: 'active' | 'paused' | 'blocked' | 'complete', activation: 'armed' | 'disarmed', roundsStarted: number, maxGoalRounds: number } | undefined
    }
  }
}

const presets = ['reception', 'orchestrator', 'manager'] as const
const presetIds = new Set<string>(presets)
type Role = typeof presets[number] | 'worker'
interface Identity { role: Role, mainAgentId?: string, projectId?: string, ticketId?: string, workerId?: string, ticketTitle?: string }
const workerExcludedPresets = new Set(['cordis', 'worker'])

const registered = new Set<string>()
const workers = new Set<string>()
const hintStore = globalThis as unknown as Record<symbol, Set<string> | undefined>
const workerHints = hintStore[Symbol.for('dsh-supermesh.worker-session-hints')] ??= new Set<string>()
const persistedMetaCache = new Map<string, { header: SessionHeader, preset: string | null, expiresAt: number }>()
const PERSISTED_META_TTL_MS = 15_000
const creatingSessions = new Map<string, Promise<unknown>>()
const pendingSessionBindings = new Map<string, { role: Role, mainAgentId?: string, projectId?: string }>()
const activatingSessions = new Map<string, Promise<Agent>>()
const contentionLogAt = new Map<string, number>()
const CONTENTION_LOG_INTERVAL_MS = 15_000
let controller = new AbortController()
let stopped = false

function detached(ctx: Context, sid: SessionId, snapshot: SessionLogSnapshot): Session {
  const log = checkSessionLog(sid, snapshot.session, snapshot.events, snapshot.inheritedEventCount, 'snapshot')
  return Session.fromData(new ArraySessionData(log, ctx.sessionData), { mode: 'restore', projections: ctx.sessions.messageProjections })
}

function markWorker(agent: Agent): void {
  workers.add(agent.session.id)
  workerHints.add(agent.session.id)
}

function isWorkerAncestor(agent: Agent, ids: ReadonlySet<string>): boolean {
  const parent = agent.session.header.parentSession
  return Boolean(parent && ids.has(parent))
}

export const session = defineService({
  register(id: string): () => void {
    registered.add(id)
    return () => {
      registered.delete(id)
    }
  },
  isOwnPreset(id: string): boolean {
    return registered.has(id) || presetIds.has(id)
  },
  isWorkerPresetAllowed(id: string): boolean {
    return !session.isOwnPreset(id) && !workerExcludedPresets.has(id)
  },
  /** 同步判定一个 Agent 是不是插件的四个角色会话：Worker 靠持久绑定缓存及父会话，其余按预设判断。 */
  roleOf(agent: Agent): Role | null {
    if (workers.has(agent.session.id) || isWorkerAncestor(agent, workers))
      return 'worker'
    const preset = getServerContext<Context>(server).agentPresets.composedPreset(agent.ctx)
    if (!preset || !registered.has(preset))
      return null
    return presets.find(role => role === preset) ?? null
  },
  isWorkerHint(agent: Agent): boolean {
    return workerHints.has(agent.session.id) || isWorkerAncestor(agent, workerHints)
  },
  async syncWorkers(): Promise<void> {
    const ids = await db.worker.listSessionIds()
    workers.clear()
    for (const id of ids)
      workers.add(id)
  },
  async attach(agent: Agent): Promise<Role | null> {
    const ctx = getServerContext<Context>(server)
    if (agent.session.header.origin === 'subagent' || agent.session.header.parentSession || ctx.workspaceRegistry.archivedSessionIds.includes(agent.session.id))
      return null
    const worker = await db.worker.findById(agent.session.id)
    if (worker) {
      markWorker(agent)
      await bindWorkerWorkspace(agent.session.id, worker.ticketId, agent.session.header.cwd)
      return 'worker'
    }
    const preset = ctx.agentPresets.composedPreset(agent.ctx)
    if (!preset || !registered.has(preset))
      return null
    const role = presets.find(role => role === preset)
    if (!role)
      return null
    if (role === 'orchestrator' || role === 'reception') {
      const bound = await db.mainAgent.findBySession(agent.session.id)
      if (bound) {
        if (bound.role !== role)
          throw new Error('session_binding_conflict')
        await bindWorkspace(agent.session.id, agent.session.header.cwd)
        if (role === 'orchestrator' && bound.agent.isDefault)
          await orchestratorId(() => storage.setItem('orchestrator.id', agent.session.id))
        return role
      }
      const pending = pendingSessionBindings.get(agent.session.id)
      if (pending) {
        if (pending.role !== role || !pending.mainAgentId)
          throw new Error('session_binding_conflict')
        const current = role === 'orchestrator'
          ? await session.findOrchestrator(pending.mainAgentId)
          : await session.findReception(pending.mainAgentId)
        if (current && current !== agent.session.id)
          throw new Error(role === 'orchestrator' ? 'ambiguous_orchestrator_session' : 'ambiguous_reception_session')
        await bindWorkspace(agent.session.id, agent.session.header.cwd)
        return role
      }
      const defaultRow = await mainAgent.ensureDefault()
      const current = role === 'orchestrator'
        ? await session.findOrchestrator(defaultRow.id)
        : await session.findReception(defaultRow.id)
      if (current && current !== agent.session.id)
        throw new Error(role === 'orchestrator' ? 'ambiguous_orchestrator_session' : 'ambiguous_reception_session')
      await bindWorkspace(agent.session.id, agent.session.header.cwd)
      if (role === 'orchestrator') {
        await db.mainAgent.setOrchestratorSession(defaultRow.id, agent.session.id)
        await orchestratorId(() => storage.setItem('orchestrator.id', agent.session.id))
      }
      else {
        await db.mainAgent.setReceptionSession(defaultRow.id, agent.session.id)
      }
      return role
    }
    await bindWorkspace(agent.session.id, agent.session.header.cwd)
    return role
  },
  start(): () => Promise<void> {
    if (singlet.busy('session:workspace'))
      throw new Error('session_busy')
    controller = new AbortController()
    stopped = false
    persistedMetaCache.clear()
    creatingSessions.clear()
    pendingSessionBindings.clear()
    activatingSessions.clear()
    contentionLogAt.clear()
    return async () => {
      stopped = true
      persistedMetaCache.clear()
      pendingSessionBindings.clear()
      controller.abort(new Error('session_stopped'))
      await Promise.allSettled([singlet.drain()])
    }
  },
  async resolve(id: string): Promise<Identity | null> {
    const ctx = getServerContext<Context>(server)
    const sid = SessionId(id)
    if (ctx.workspaceRegistry.archivedSessionIds.includes(sid))
      return null
    let header: SessionHeader
    let preset: string | null
    const live = ctx.agents.get(sid)
    if (live) {
      header = live.session.header
      preset = ctx.agentPresets.composedPreset(live.ctx) ?? ctx.agentPresets.presetForSession(live.session)
    }
    else {
      const cached = persistedMetaCache.get(id)
      if (cached && cached.expiresAt > Date.now()) {
        header = cached.header
        preset = cached.preset
      }
      else {
        try {
          const snapshot = await ctx.sessionQuery.readSession(sid)
          header = snapshot.session
          preset = snapshot.events.reduce(agentPresetProjectionDefinition.apply, agentPresetProjectionDefinition.init(header))
          persistedMetaCache.set(id, { header, preset, expiresAt: Date.now() + PERSISTED_META_TTL_MS })
        }
        catch (error) {
          if (error instanceof Error && 'code' in error && error.code === 'SESSION_QUERY_SESSION_NOT_FOUND')
            return null
          throw error
        }
      }
    }
    if (header.origin === 'subagent' || header.parentSession)
      return null
    const [worker, project, boundMain] = await Promise.all([
      db.worker.findById(id),
      db.project.findBySession(id),
      db.mainAgent.findBySession(id),
    ])
    if ([worker, project, boundMain].filter(Boolean).length > 1)
      throw new Error('session_binding_conflict')
    if (worker) {
      workers.add(worker.id)
      workerHints.add(worker.id)
      const ticket = await db.ticket.findById(worker.ticketId)
      return ticket ? { role: 'worker', projectId: ticket.projectId, ticketId: ticket.id, workerId: worker.id, ticketTitle: worker.title?.trim() || ticket.title } : null
    }
    if (!preset || !registered.has(preset))
      return null
    if (project)
      return preset === 'manager' ? { role: preset, projectId: project.id } : null
    if (boundMain) {
      if (boundMain.role === 'reception')
        return preset === 'reception' ? { role: 'reception', mainAgentId: boundMain.agent.id } : null
      if (boundMain.agent.isDefault) {
        const canonical = await orchestratorId(() => storage.getItem<string>('orchestrator.id'))
        if (canonical !== id)
          return null
      }
      return preset === 'orchestrator' ? { role: 'orchestrator', mainAgentId: boundMain.agent.id } : null
    }
    const pending = pendingSessionBindings.get(id)
    if (pending) {
      if (pending.role === 'manager' && pending.projectId)
        return preset === 'manager' ? { role: 'manager', projectId: pending.projectId } : null
      if ((pending.role === 'orchestrator' || pending.role === 'reception') && pending.mainAgentId)
        return preset === pending.role ? { role: pending.role, mainAgentId: pending.mainAgentId } : null
    }
    return preset === 'orchestrator' && await orchestratorId(() => storage.getItem<string>('orchestrator.id')) === id
      ? { role: 'orchestrator', mainAgentId: DEFAULT_MAIN_AGENT_ID }
      : null
  },
  /**
   * 按会话日志重建一个 Session 实例。没有活动 Agent 的票（Worker 已结束）也要能读
   * 它自己的投影 —— 官方 forge-session 的绑定正是从这份日志折出来的。
   */
  async instance(id: string): Promise<Session | null> {
    const ctx = getServerContext<Context>(server)
    const sid = SessionId(id)
    if (ctx.workspaceRegistry.archivedSessionIds.includes(sid))
      return null
    try {
      const snapshot = await ctx.sessionQuery.readSession(sid)
      return detached(ctx, sid, snapshot)
    }
    catch {
      return null
    }
  },
  async findOrchestrator(mainAgentId?: string): Promise<string | null> {
    const targetId = (mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID
    const row = targetId === DEFAULT_MAIN_AGENT_ID
      ? await mainAgent.ensureDefault()
      : await db.mainAgent.findById(targetId)
    const id = targetId === DEFAULT_MAIN_AGENT_ID
      ? await orchestratorId(() => storage.getItem<string>('orchestrator.id'))
      : row?.orchestratorSessionId ?? null
    if (!id)
      return null
    const identity = await session.resolve(id)
    return identity?.role === 'orchestrator' && (identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID) === targetId ? id : null
  },
  async findReception(mainAgentId?: string): Promise<string | null> {
    const targetId = (mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID
    const row = targetId === DEFAULT_MAIN_AGENT_ID
      ? await mainAgent.ensureDefault()
      : await db.mainAgent.findById(targetId)
    const id = row?.receptionSessionId
    if (!id)
      return null
    const identity = await session.resolve(id)
    return identity?.role === 'reception' && (identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID) === targetId ? id : null
  },
  async resolveWorkerWorkspace(ticketId: string, projectId?: string): Promise<{ id: string, path: string }> {
    const ctx = getServerContext<Context>(server)
    const workspace = await workerWorkspace(ticketId, projectId)
    const path = workspaceDirectory(ctx.workspaceRegistry, workspace)
    if (!path)
      throw new Error('project_workspace_missing')
    return { id: workspace.id, path }
  },
  create: singlet(
    (role, options) => `session:create:${role}:${role === 'worker' ? options.sessionId : role === 'manager' ? options.projectId : ((options.mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID)}`,
    async (role: Role, options: { sessionId?: string, mainAgentId?: string, projectId?: string, ticketId?: string, directory?: string, title?: string, prompt?: string }): Promise<string> => {
      if (stopped)
        throw new Error('runtime_stopping')

      const ctx = getServerContext<Context>(server)
      const project = options.projectId ? await db.project.findById(options.projectId) : undefined
      const targetMainAgentId = (options.mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID
      const mainAgentRow = (role === 'orchestrator' || role === 'reception')
        ? (targetMainAgentId === DEFAULT_MAIN_AGENT_ID ? await mainAgent.ensureDefault() : await db.mainAgent.findById(targetMainAgentId))
        : undefined
      if ((role === 'orchestrator' || role === 'reception') && !mainAgentRow)
        throw new Error('main_agent_not_found')
      if (role === 'manager' && !project)
        throw new Error('project_not_found')
      if (role === 'orchestrator') {
        const existing = await session.findOrchestrator(mainAgentRow!.id)
        if (existing) {
          await bindWorkspace(existing)
          await ctx.workspaceRegistry.pinSession(SessionId(existing)).catch(() => undefined)
          return existing
        }
      }
      if (role === 'reception') {
        const existing = await session.findReception(mainAgentRow!.id)
        if (existing) {
          await bindWorkspace(existing)
          await ctx.workspaceRegistry.pinSession(SessionId(existing)).catch(() => undefined)
          return existing
        }
      }
      if (role === 'manager' && project?.orchestratorSessionId) {
        const identity = await session.resolve(project.orchestratorSessionId)
        if (identity?.role === 'manager' && identity.projectId === project.id) {
          await bindWorkspace(project.orchestratorSessionId)
          return project.orchestratorSessionId
        }
        if (identity)
          throw new Error('session_binding_conflict')
      }
      const requestedId = options.sessionId ?? randomUUID()
      const rawWorkerPreset = role === 'worker' ? (await setting.load()).workerPreset : undefined
      const workerPreset = rawWorkerPreset && session.isWorkerPresetAllowed(rawWorkerPreset) ? rawWorkerPreset : undefined
      if (options.sessionId && ctx.workspaceRegistry.archivedSessionIds.includes(SessionId(requestedId)))
        throw new Error('session_identity_conflict')

      let created: { sessionId: SessionId }
      let workerDirectory: string | undefined
      let workerTicketTitle: string | undefined
      const pendingBinding = (role === 'orchestrator' || role === 'reception') && mainAgentRow
        ? { role, mainAgentId: mainAgentRow.id }
        : (role === 'manager' && project ? { role, projectId: project.id } : null)
      if (pendingBinding)
        pendingSessionBindings.set(requestedId, pendingBinding)
      let id: SessionId
      try {
        if (role === 'worker') {
          const worker = await db.worker.findById(requestedId)
          const ticket = worker ? await db.ticket.findById(worker.ticketId) : undefined
          if (!worker || !ticket || worker.ticketId !== options.ticketId || worker.status === 'ended' || !project || ticket.projectId !== project.id)
            throw new Error('worker_binding_required')
          workerTicketTitle = options.title?.trim() || worker.title?.trim() || ticket.title
          workerDirectory = options.directory?.trim() || ticket.workspaceDir?.trim() || worker.workspaceDir?.trim() || undefined
          const workspace = await workerWorkspace(ticket.id, project.id)
          created = await trackSessionCreation(requestedId, () => ctx.sessionController.create({
            sessionId: SessionId(requestedId),
            workspaceId: workspace.id,
            ...(workerPreset ? { agentPreset: workerPreset } : {}),
          }))
        }
        else {
          const workspaceId = (await session.workspace()).id
          created = await trackSessionCreation(requestedId, () => ctx.sessionController.create({
            sessionId: SessionId(requestedId),
            workspaceId,
            agentPreset: role,
          }))
        }
        id = created.sessionId
        if (id !== requestedId) {
          await ctx.workspaceRegistry.archiveSession(id, { stopActivity: true }).catch(() => undefined)
          throw new Error('session_identity_conflict')
        }
        if (workerDirectory && ctx.workingDirectory && await realpathNormalize(workerDirectory).catch(() => undefined)) {
          const agent = ctx.agents.get(SessionId(id))
          if (!agent)
            throw new Error('worker_agent_missing')
          await ctx.workingDirectory.set(agent, workerDirectory)
        }
        if (role === 'orchestrator' && mainAgentRow) {
          await db.mainAgent.setOrchestratorSession(mainAgentRow.id, id)
          if (mainAgentRow.isDefault)
            await orchestratorId(() => storage.setItem('orchestrator.id', id))
        }
        if (role === 'reception' && mainAgentRow)
          await db.mainAgent.setReceptionSession(mainAgentRow.id, id)
        if (project && role === 'manager')
          await db.project.setManager(project.id, id, new Date().toISOString())
      }
      finally {
        if (pendingBinding)
          pendingSessionBindings.delete(requestedId)
      }
      if (role === 'worker') {
        workers.add(id)
        const agent = ctx.agents.get(SessionId(id))
        if (!agent)
          throw new Error('worker_agent_missing')
        markWorker(agent)
        pinWorkerTitle(agent, workerTicketTitle ?? '')
      }
      else {
        const title = role === 'orchestrator'
          ? (mainAgentRow?.isDefault ? '[路由] 主编排' : `[路由] ${mainAgentRow!.name}`)
          : role === 'reception'
            ? (mainAgentRow?.isDefault ? '[前台] 前台接待' : `[前台] ${mainAgentRow!.name}`)
            : `[路由] ${project!.name}`
        await ctx.sessionController.rename({ sessionId: id, title })
      }
      if (role === 'orchestrator' || role === 'reception')
        await ctx.workspaceRegistry.pinSession(SessionId(id)).catch(() => undefined)
      if (role !== 'worker')
        await inbox.notify(await resolveAgent(id))
      if (options.prompt)
        await session.send(id, (await references.load()).text(options.prompt))
      return id
    },
  ),
  send: singlet(
    // key 必须带上正文摘要：worker 派工传的是固定 requestId，只按 id+requestId 去重会把
    // 第二轮及以后的所有 prompt 都判成重复投递，Worker 永远只收到第一条。
    (id, text, _mode, requestId = '') => `session:send:${id}:${requestId}:${text.length}:${text.slice(0, 64)}`,
    async (id: string, text: string, mode: 'queue' | 'interrupt' | 'reply' | 'wake' | 'recover' = 'queue', requestId: string = `supermesh:send:${randomUUID()}`): Promise<string> => {
      if (!text.trim())
        throw new Error('empty_message')
      if (stopped)
        throw new Error('runtime_stopping')
      const identity = await session.resolve(id)
      // worker.status === 'ended' 只是「这一轮跑完了」，会话还在就还能续：把它当成不可投递
      // 会让答案、追问在 Worker 结束后全部丢失。真正投不出去的是会话已归档（resolve 不到）。
      if (!identity)
        throw new Error(await db.worker.findById(id) ? 'worker_session_unavailable' : 'unknown_session')
      if (mode !== 'reply')
        askWait.interruptSession(id, text.slice(0, 80))
      const ctx = getServerContext<Context>(server)
      if (mode === 'interrupt')
        await session.cancel(id, true)
      // 与官方 sendWaking 一致：运行中 steer 到下一步，空闲时 queue 开新回合。
      const live = ctx.agents.get(SessionId(id))
      if (live && identity.role === 'worker')
        pinWorkerTitle(live, identity.ticketTitle ?? '')
      if (mode === 'recover' && live) {
        if (live.status === 'running')
          return requestId
        const goal = ctx.get('goals')?.get(live)
        // 崩溃后尚未进入 step 的输入会回到队首。旧进程的目标轮预约已失效，
        // 旧恢复通知也不能与本轮通知一起再次进入模型；普通输入原样保留。
        for (const message of [...live.inbox.nextTurn, ...live.inbox.nextStep]) {
          const source: { kind: string, rpcId?: unknown, goalId?: unknown, revision?: unknown, round?: unknown } = message.source
          if (source.kind === 'user' && typeof source.rpcId === 'string' && source.rpcId.startsWith(`supermesh:recovery:${id}:`) && source.rpcId !== requestId)
            live.inbox.remove(message.id)
          if (goal?.phase === 'active' && goal.activation === 'disarmed' && source.kind === 'goal' && source.goalId === goal.id && source.revision === goal.revision && typeof source.round === 'number' && source.round > 0)
            live.inbox.remove(message.id)
        }
      }
      const target = mode === 'interrupt' || (mode === 'recover' && live?.inbox.nextTurn.length)
        ? 'steer'
        : mode === 'queue' || live?.status !== 'running'
          ? 'queue'
          : 'steer'
      if (!live && identity.role === 'worker')
        pinWorkerTitle(await resolveAgent(id), identity.ticketTitle ?? '')
      const admitted = await ctx.sessionController.prompt({
        sessionId: SessionId(id),
        requestId: requestId as SessionRequestId,
        mode: target,
        content: [{ type: 'text', text }],
      }, controller.signal)
      // prompt 以 RemoteResult 返回失败，不抛异常；不检查就会静默丢消息，
      // 派工侧看到的是「成功」，票却永远等不到这一轮。
      if (admitted && typeof admitted === 'object' && 'ok' in admitted && admitted.ok === false)
        throw new Error(`prompt_rejected: ${String((admitted as { error?: unknown }).error ?? 'unknown')}`)
      return requestId
    },
  ),
  async cancel(id: string, keepInbox = false): Promise<void> {
    const agent = await resolveAgent(id)
    agent.cancel({ kind: 'hook', reason: 'supermesh_cancel' }, { keepInbox })
  },
  async rename(id: string, title: string): Promise<void> {
    if (!(await session.resolve(id)))
      throw new Error('unknown_session')
    await getServerContext<Context>(server).sessionController.rename({ sessionId: SessionId(id), title })
  },
  async view(id: string, offset = 0, limit = 12000): Promise<{ text: string, next_offset: number | null }> {
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50000)
      throw new Error('invalid_page')
    if (!(await session.resolve(id)))
      throw new Error('unknown_session')
    const { events } = await getServerContext<Context>(server).sessionQuery.readSession(SessionId(id))
    const text = events.flatMap((event) => {
      if (event.type !== 'user/message' && event.type !== 'assistant/message')
        return []
      const message = event.type === 'assistant/message' ? event.data.message : event.data
      return message.content.flatMap(part => part.type === 'text' ? [part.text] : [])
    }).join(String.fromCharCode(10, 10))
    const end = Math.min(text.length, offset + limit)
    return { text: text.slice(offset, end), next_offset: end < text.length ? end : null }
  },
  workspace: singlet('session:workspace', async () => {
    const ctx = getServerContext<Context>(server)
    await mkdir(DSH_WORKSPACE_HOME, { recursive: true })
    await retireLegacyWorkspace(ctx)
    return ctx.workspaceRegistry.create(DSH_WORKSPACE_HOME, '代理工作区')
  }),
  // 不能用 singlet 缓存：worker 每轮结束后会话是 end-seed，复用同一 worker 时必须重新
  // resolveAgent 才能续上。缓存会把上一轮已结束的 Agent 一直返回，新一轮 prompt 无处可投。
  activate: (id: string) => activateAgent(id),
  async lookup(id: string): Promise<Agent | null> {
    if (!(await session.resolve(id)))
      return null
    return getServerContext<Context>(server).agents.get(SessionId(id)) ?? null
  },
  async history(id: string) {
    return getServerContext<Context>(server).sessionQuery.readSession(SessionId(id))
  },
  async lastActivity(id: string): Promise<number | null> {
    try {
      const { events } = await getServerContext<Context>(server).sessionQuery.readSession(SessionId(id))
      let latest = 0
      for (const event of events) {
        const time = Number((event as { time?: number }).time ?? 0)
        if (time > latest)
          latest = time
      }
      return latest || null
    }
    catch {
      return null
    }
  },
  async receipts(id: string): Promise<{ requestId: string, consumedAt: string }[]> {
    const { events } = await getServerContext<Context>(server).sessionQuery.readSession(SessionId(id))
    const receipts: { requestId: string, consumedAt: string }[] = []
    let pending: string[] = []
    for (const event of events) {
      if (event.type === 'turn/start')
        pending = []
      if (event.type === 'user/message' && 'rpcId' in event.data.source && typeof event.data.source.rpcId === 'string')
        pending.push(event.data.source.rpcId)
      if (event.type === 'turn/end' && event.data.reason.kind === 'completed') {
        receipts.push(...pending.map(requestId => ({ requestId, consumedAt: new Date(event.time).toISOString() })))
        pending = []
      }
    }
    return receipts
  },
  isArchived(id: string): boolean {
    return getServerContext<Context>(server).workspaceRegistry.archivedSessionIds.includes(SessionId(id))
  },
  /**
   * 核验会话是否仍是未被人工接管的专用 Worker 会话：
   * 出现非 supermesh 前缀的 user/retry 消息、斜杠命令（command/run）或人工中断（aborted(user)），
   * 说明人已经把它当普通会话使用，重派绝不能再往里灌派工指令。
   */
  async isDedicatedWorker(id: string): Promise<boolean> {
    const identity = await session.resolve(id)
    if (!identity || identity.role !== 'worker')
      return false
    const ctx = getServerContext<Context>(server)
    const sid = SessionId(id)
    const { events } = await ctx.sessionQuery.readSession(sid)
    const live = ctx.agents.get(sid)
    const pendingMessages = live ? [...live.inbox.nextTurn, ...live.inbox.nextStep] : []
    if (pendingMessages.some(isHumanUserMessage))
      return false
    for (const event of events) {
      if (event.type === 'user/message') {
        if (isHumanUserMessage(event.data))
          return false
      }
      else if (event.type === 'agent/inbox/spliced') {
        if (event.data.inserted.some(isHumanUserMessage))
          return false
      }
      else if (event.type === 'turn/end') {
        if (event.data.reason.kind === 'aborted' && event.data.reason.reason.kind === 'user')
          return false
      }
      else if ((event as { type: string }).type === 'command/run') {
        return false
      }
    }
    return true
  },
  /**
   * 会话里是否已经投递过派工指令。派工 prompt 的 rpcId 固定以
   * `supermesh:worker:<id>:` 开头：有记录说明 Worker 已经知道票号、标题和边界，
   * 重派只能发续跑通知，不能再把整条指令铺一遍。
   */
  async dispatched(id: string): Promise<boolean> {
    const { events } = await getServerContext<Context>(server).sessionQuery.readSession(SessionId(id))
    const prefix = `supermesh:worker:${id}:`
    return events.some((event) => {
      const messages = event.type === 'user/message'
        ? [event.data]
        : event.type === 'agent/inbox/spliced'
          ? event.data.inserted
          : []
      return messages.some(message => message.source.kind === 'user' && 'rpcId' in message.source && typeof message.source.rpcId === 'string' && message.source.rpcId.startsWith(prefix))
    })
  },
  async activity(id: string): Promise<{ running: boolean, background: boolean, queued: boolean }> {
    const ctx = getServerContext<Context>(server)
    const activities = await ctx.waterfall('workspace/session-activity', { sessionId: SessionId(id) }, () => Promise.resolve([]))
    const state = await ctx.sessionController.state({ sessionId: SessionId(id) }, controller.signal)
    const agent = ctx.agents.get(SessionId(id))
    const goal = agent && session.roleOf(agent) === 'worker' ? ctx.get('goals')?.get(agent) : undefined
    // 目标驱动器在回合之间要先刷盘，临时 idle 并不表示 Worker 执行结束。
    const continuing = goal?.phase === 'active' && goal.activation === 'armed' && goal.roundsStarted < goal.maxGoalRounds
    return { running: state.running || continuing, background: activities.some(item => String(item.kind) !== 'turn'), queued: Boolean(state.queue?.length) }
  },
  async stop(id: string): Promise<void> {
    const ctx = getServerContext<Context>(server)
    await ctx.parallel('workspace/session-stop', { sessionIds: [SessionId(id)] })
    const agent = ctx.agents.get(SessionId(id))
    if (agent) {
      agent.cancel({ kind: 'hook', reason: 'supermesh_stop' }, { keepInbox: true })
      await agent.whenIdle()
    }
    if ((await session.activity(id)).background)
      throw new Error('background_stop_pending')
  },
})

/**
 * 旧版本把「代理工作区」注册在 `.supermesh` 根本身，那里同时存着插件状态。
 * 工作区路径不可改，只能删掉这条注册；目录与会话日志都保留，旧会话退化为未分组。
 */
async function retireLegacyWorkspace(ctx: Context): Promise<void> {
  const legacy = await realpathNormalize(DSH_PLUGIN_HOME).catch(() => undefined)
  if (!legacy)
    return
  for (const workspace of ctx.workspaceRegistry.list()) {
    if (workspaceDirectory(ctx.workspaceRegistry, workspace) === legacy)
      await ctx.workspaceRegistry.delete(workspace.id).catch(() => undefined)
  }
}

async function bindWorkspace(id: string, cwd?: string): Promise<void> {
  const ctx = getServerContext<Context>(server)
  const sid = SessionId(id)
  const directory = cwd ?? (await ctx.sessionQuery.readSession(sid)).session.cwd
  if (!directory)
    return
  const actual = await realpathNormalize(directory).catch(() => undefined)
  if (!actual)
    return
  // `.supermesh` 根只放插件状态：旧会话的 cwd 停在这里，自动挂载不能再把它注册成工作区，
  // 否则侧栏会多出一条与插件数据共树的同类条目。
  if (actual === await realpathNormalize(DSH_PLUGIN_HOME).catch(() => undefined))
    return
  for (const workspace of [await session.workspace(), ...ctx.workspaceRegistry.list()]) {
    if (workspace.sessionIds.includes(sid))
      return
    if (workspaceDirectory(ctx.workspaceRegistry, workspace) !== actual)
      continue
    await workspace.attachSession(sid).catch(() => undefined)
    return
  }
  const created = await ctx.workspaceRegistry.create(actual, basename(actual)).catch(() => undefined)
  await created?.attachSession(sid).catch(() => undefined)
}

async function ensureRepositoryWorkspace(repo: { id: string, name: string, directory: string, workspaceId: string | null }): Promise<Workspace | undefined> {
  const ctx = getServerContext<Context>(server)
  const directory = await realpathNormalize(repo.directory).catch(() => undefined)
  if (!directory)
    return undefined
  const entry = await lstat(directory).catch(() => undefined)
  if (!entry?.isDirectory())
    return undefined
  const registry = ctx.workspaceRegistry
  let workspace = repo.workspaceId ? registry.get(WorkspaceId(repo.workspaceId)) : undefined
  if (!workspace || workspaceDirectory(registry, workspace) !== directory || !(await isWorkspaceAvailable(registry, workspace))) {
    workspace = registry.list().find(item => workspaceDirectory(registry, item) === directory)
    if (!workspace)
      workspace = await registry.create(directory, repo.name)
  }
  if (workspace && repo.workspaceId !== workspace.id) {
    await db.repository.save(repo.id, { workspaceId: workspace.id, updatedAt: new Date().toISOString() }).catch(() => undefined)
  }
  return workspace
}

async function workerWorkspace(ticketId: string, projectId?: string): Promise<Workspace> {
  const ticket = await db.ticket.findById(ticketId)
  const targetProjectId = projectId ?? ticket?.projectId
  const candidates: { id: string, name: string, directory: string, workspaceId: string | null }[] = []
  for (const linked of await db.ticketRepository.listWithRepositoryByTicket(ticketId)) {
    const repo = await db.repository.findById(linked.repositoryId)
    if (repo)
      candidates.push(repo)
  }
  if (!candidates.length && targetProjectId) {
    for (const repo of await db.repository.listByProject(targetProjectId))
      candidates.push(repo)
  }
  for (const repo of candidates) {
    const workspace = await ensureRepositoryWorkspace(repo)
    if (workspace)
      return workspace
  }
  throw new Error('project_workspace_missing')
}

async function bindWorkerWorkspace(id: string, ticketId: string, headerCwd?: string): Promise<void> {
  const ctx = getServerContext<Context>(server)
  const sid = SessionId(id)
  if (ctx.workspaceRegistry.list().some(workspace => workspace.sessionIds.includes(sid)))
    return
  const storedCwd = headerCwd ?? (await ctx.sessionQuery.readSession(sid)).session.cwd ?? ''
  const cwd = await realpathNormalize(storedCwd).catch(() => undefined)
  if (!cwd)
    return
  const workspace = await workspaceForRepositoryCwd(ticketId, cwd)
  if (!workspace || workspaceDirectory(ctx.workspaceRegistry, workspace) !== cwd)
    return
  await workspace.attachSession(sid).catch((error: unknown) => {
    ctx.logger.warn('supermesh: worker workspace attach failed for %s: %s', id, error instanceof Error ? error.message : String(error))
  })
}

async function workspaceForRepositoryCwd(ticketId: string, cwd: string): Promise<Workspace | undefined> {
  const ticket = await db.ticket.findById(ticketId)
  const repos: { id: string, name: string, directory: string, workspaceId: string | null }[] = []
  for (const linked of await db.ticketRepository.listWithRepositoryByTicket(ticketId)) {
    const repo = await db.repository.findById(linked.repositoryId)
    if (repo)
      repos.push(repo)
  }
  if (ticket) {
    for (const repo of await db.repository.listByProject(ticket.projectId)) {
      if (!repos.some(item => item.id === repo.id))
        repos.push(repo)
    }
  }
  for (const repo of repos) {
    if (await realpathNormalize(repo.directory).catch(() => undefined) !== cwd)
      continue
    return ensureRepositoryWorkspace(repo)
  }
  return undefined
}

function isHumanUserMessage(message: { source: { kind: string, rpcId?: unknown, principal?: unknown } }): boolean {
  if (message.source.kind !== 'user' && message.source.kind !== 'retry')
    return false
  if (message.source.principal !== undefined)
    return true
  // 无 rpcId 的 user 消息是 agent.inject() 合成的注入上下文（文件变更、子目录 AGENTS.md、定时通知），
  // 协议上只有 user-rpc / retry-rpc 才带 rpcId；不能把它当成人类接管了会话。
  if (typeof message.source.rpcId !== 'string' || !message.source.rpcId)
    return false
  return !message.source.rpcId.startsWith('supermesh:')
}

function pinWorkerTitle(agent: Agent, workerTicketTitle: string): void {
  const titles = getServerContext<Context>(server).get('sessionTitle')
  if (!titles)
    return
  const current = titles.get(agent.session)
  if (current?.source.kind === 'user')
    return
  titles.rename(agent.session, current?.title ?? workerTicketTitle.trim())
}

async function resolveAgent(id: string): Promise<Agent> {
  const pendingCreate = creatingSessions.get(id)
  if (pendingCreate)
    await pendingCreate.catch(() => undefined)
  if (!(await session.resolve(id)))
    throw new Error('unknown_session')
  const ctx = getServerContext<Context>(server)
  const sid = SessionId(id)
  const live = ctx.agents.get(sid)
  if (live)
    return live
  const result = await ctx.sessionController.resolveAgent(sid)
  if ('error' in result) {
    if (isSessionContentionError(result.error)) {
      const raced = ctx.agents.get(sid)
      if (raced)
        return raced
      logSessionContention(ctx, id, result.error)
    }
    throw result.error
  }
  return result.agent
}

function trackSessionCreation<T>(id: string, create: () => Promise<T>): Promise<T> {
  const task = create()
  creatingSessions.set(id, task)
  return task.finally(() => {
    if (creatingSessions.get(id) === task)
      creatingSessions.delete(id)
  })
}

function activateAgent(id: string): Promise<Agent> {
  const current = activatingSessions.get(id)
  if (current)
    return current
  const task = resolveAgent(id).finally(() => {
    if (activatingSessions.get(id) === task)
      activatingSessions.delete(id)
  })
  activatingSessions.set(id, task)
  return task
}

function logSessionContention(ctx: Context, id: string, error: unknown): void {
  const now = Date.now()
  const previous = contentionLogAt.get(id)
  if (previous !== undefined && now - previous < CONTENTION_LOG_INTERVAL_MS)
    return
  if (contentionLogAt.size >= 256) {
    const oldest = contentionLogAt.keys().next().value
    if (oldest !== undefined)
      contentionLogAt.delete(oldest)
  }
  contentionLogAt.set(id, now)
  ctx.logger.warn(
    'supermesh: session %s is writer-held (liveAgent=%s liveSession=%s): %s; activation deferred for retry',
    id,
    Boolean(ctx.agents.get(SessionId(id))),
    Boolean(ctx.sessions.get(SessionId(id))),
    sessionErrorMessage(error),
  )
}
