import type { ResponseFormat } from '@/ai/_shared/tools/output'
import { defineTool } from '@/ai/_shared/tools/define'
import { line, responseFormat, toon, wantsDetailed } from '@/ai/_shared/tools/output'
import { shortenValue, shortJson } from '@/ai/_shared/tools/rows'
import { db } from '@/database'
import { isOpenAsk } from '@/database/inbox-roles'
import { askWait } from '@/service/ask-wait'
import { authorization, authorizationDenialMessage } from '@/service/authorization'
import { processing } from '@/service/processing'
import { references } from '@/service/references'
import { repository as repositoryService } from '@/service/repository'
import { session } from '@/service/session'
import { triggerRouting } from '@/service/trigger-routing'
import { worker as workerService } from '@/service/worker'

function workerBranch(rawBranch?: string): string {
  const branch = rawBranch?.trim().replace(/^dsh\//, '')
  if (!branch)
    throw new Error('使用独立工作树时必须指定 branch')
  return `dsh/${branch}`
}

async function resolveWorkerRepositories(
  projectId: string,
  ticketId: string,
  requested?: readonly string[],
): Promise<string[]> {
  let projectRepos = await db.repository.listByProject(projectId)
  let enabled = projectRepos.filter(repo => repo.enabled === 1)
  if (!enabled.length) {
    await repositoryService.ensureDefaultWorkspace(projectId)
    projectRepos = await db.repository.listByProject(projectId)
    enabled = projectRepos.filter(repo => repo.enabled === 1)
  }
  const uniqueRequested = requested ? [...new Set(requested.map(id => id.trim()).filter(Boolean))] : []
  if (uniqueRequested.length) {
    const byId = new Map(projectRepos.map(repo => [repo.id, repo]))
    const bySlug = new Map(projectRepos.map(repo => [repo.slug, repo]))
    const selected: typeof projectRepos = []
    const seen = new Set<string>()
    for (const key of uniqueRequested) {
      const repo = byId.get(key) ?? bySlug.get(key)
      if (!repo)
        throw new Error(`仓库 "${key}" 不属于当前项目或不存在`)
      if (!repo.enabled)
        throw new Error(`仓库 "${repo.slug}" 已停用，不能挂载给 Worker`)
      if (!seen.has(repo.id)) {
        seen.add(repo.id)
        selected.push(repo)
      }
    }
    const existing = await db.ticketRepository.listByTicket(ticketId)
    for (const row of existing) {
      if (!seen.has(row.repositoryId) && !row.worktreePath && !row.prUrl && row.status === 'pending')
        await db.ticketRepository.detach(ticketId, row.repositoryId)
    }
    await db.ticketRepository.attachMany(ticketId, selected.map(repo => repo.id))
    return selected.map(repo => repo.slug)
  }

  const existing = await db.ticketRepository.listWithRepositoryByTicket(ticketId)
  if (existing.length)
    return existing.map(repo => repo.repositorySlug)

  if (enabled.length === 1) {
    await db.ticketRepository.attachMany(ticketId, [enabled[0]!.id])
    return [enabled[0]!.slug]
  }
  throw new Error(`当前项目绑定了多个已启用仓库（${enabled.map(repo => repo.slug).join(', ')}），禁止隐式全仓挂载：请显式传入 repositoryIds 指定参与仓库。`)
}

export const dispatch_worker = defineTool({
  name: 'dispatch_worker',
  description: '给本项目的一张票拉起单 Worker，在参与仓库本地 .agents/worktrees 的独立 worktree 中协同执行；普通非 Git 目录项目不支持 worktree（会提示需要 Git），请传 worktree: false 直接在该目录执行，系统不会自动 git init。复用工单已绑仓库或显式指定 repositoryIds[]（多仓项目禁止隐式全仓挂载）。人工触发或人工跟进的任务优先派工，并发槽位满时自动排队。',
  parameters: {
    ticketId: {
      type: 'string',
      required: true,
      description: '要开跑的票，必须是本项目的。',
    },
    repositoryIds: {
      type: 'array',
      items: { type: 'string' },
      description: '可选本工单参与的仓库 ID 或 slug 列表（须属于本项目且已启用）。省略时复用工单已绑仓库或单仓项目的唯一仓库；多仓项目未绑仓时必填。',
    },
    worktree: {
      type: 'boolean',
      description: '默认 true，通过官方 worktree 服务在参与仓库根目录 .agents/worktrees/<branch> 创建独立 worktree（需要参与目录是 Git 仓库）。仅在发布版本、用户明确要求直推当前分支，或参与目录是普通非 Git 目录时传 false（原目录直接执行，不创建分支/PR）。',
    },
    branch: {
      type: 'string',
      description: '使用独立工作树时必填，传描述改动的英文短语，自动加 dsh/ 前缀（已带 dsh/ 不会重复添加）。worktree 为 false 时不传。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：Worker 短 id、票号、状态、分支与参与仓库。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    if (await processing.isPaused())
      throw new Error('全局处理已暂停，恢复处理后再派工')
    const isolated = args.worktree ?? true
    if (!isolated && args.branch !== undefined)
      throw new Error('worktree 为 false 时使用原仓库当前分支，不要指定 branch')
    const targetBranch = isolated ? workerBranch(args.branch) : undefined
    if (targetBranch && !/^[\w./-]+$/.test(targetBranch))
      throw new Error('分支名只能是 ASCII')
    const refs = await references.load(identity)
    const current = await db.ticket.requireOpen(args.ticketId, identity.projectId)
    const decision = await authorization.recheck(current.id)
    if (!decision.allowed)
      throw new Error(authorizationDenialMessage(current.id, decision.reason))

    const repoSlugs = await resolveWorkerRepositories(identity.projectId, current.id, args.repositoryIds)
    const boundRepos = await db.ticketRepository.listWithRepositoryByTicket(current.id)
    if (isolated) {
      const nonGit = []
      for (const bound of boundRepos) {
        if (!(await repositoryService.gitAvailable(bound.repositoryId)))
          nonGit.push(bound.repositorySlug)
      }
      if (nonGit.length) {
        throw new Error(`普通目录项目不支持 Git worktree：${nonGit.join('、')} 不是 Git 仓库，无法创建独立工作树或分支。请改用 worktree: false 直接在该目录内执行（系统不会自动 git init，也不走分支/PR 流程）；如需独立工作树，请由用户自行在目录中执行 git init。`)
      }
    }
    if (targetBranch) {
      const now = new Date().toISOString()
      for (const bound of boundRepos)
        await db.ticketRepository.setWorktree(current.id, bound.repositoryId, { worktreePath: bound.worktreePath, branch: targetBranch, baseBranch: bound.baseBranch }, now)
    }
    const priority = await workerService.queuePriority(current.id)
    const worker = await db.worker.queue(current.id, identity.projectId, !isolated, false, priority)
    if (worker.status === 'running' && session.isArchived(worker.id))
      await db.worker.requeue(worker.id)
    await triggerRouting.claimPendingForTicket(current.id)
    await workerService.reconcile()
    const latest = (await db.worker.listByTicket(current.id))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .at(-1)
    const result = latest ?? await db.worker.findById(worker.id)
    if (!result)
      throw new Error('Worker 不存在')
    const ticketRepos = await db.ticketRepository.listByTicket(current.id)
    const resultBranch = result.directCheckout === 1 ? null : (ticketRepos.find(repo => repo.branch)?.branch ?? null)
    return line(
      `created worker=${refs.short('s', result.id)}`,
      result.ticketId,
      `status=${result.status}`,
      `branch=${resultBranch ?? 'null'}`,
      repoSlugs.length ? `repos=[${repoSlugs.join(',')}]` : undefined,
    )
  },
})

export const send = defineTool({
  name: 'send',
  description: '直接把消息交给 Worker，跳过业务排队；这一轮已结束、会话还在时会把它重新拉起来。只有需要立刻止损才用 interrupt。Worker 没有收件箱。票已结束不拦，Worker 还活着就能收到。',
  parameters: {
    workerId: {
      type: 'string',
      required: true,
      description: '目标 Worker。',
    },
    text: {
      type: 'string',
      required: true,
      description: '要说的话。',
    },
    mode: {
      type: 'string',
      enum: ['queue', 'interrupt', 'reply'],
      default: 'queue',
      description: '默认 queue（运行中 steer 到最近一步，空闲时开新回合）；interrupt 中止当前回合再 steer；reply 回答它的待答 ask。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：消息已入队，或 ask 答案已入队等待投递。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    if (await processing.isPaused())
      throw new Error('全局处理已暂停，恢复处理后再发送')
    const refs = await references.load(identity)
    const worker = await db.worker.findById(refs.resolve('s', args.workerId))
    if (!worker)
      throw new Error('Worker 不存在')
    const ticket = await db.ticket.findById(worker.ticketId)
    if (!ticket || ticket.projectId !== identity.projectId)
      throw new Error('Worker 不属于当前项目')
    const mode = args.mode ?? 'queue'
    if (mode === 'reply') {
      const asks = (await db.inbox.listByTicket(ticket.id)).filter(row => row.workerId === worker.id && isOpenAsk(row))
      if (asks.length !== 1 || !db.inbox.owns(asks[0]!, { type: 'manager', projectId: identity.projectId }))
        throw new Error('reply 必须唯一对应当前项目编排待答的 ask；若该 ask 已答复或已升级，请改用 mode="queue" 直接发消息给 Worker')
      const now = new Date().toISOString()
      await db.inbox.answerScoped(asks[0]!.id, args.text, { type: 'manager', projectId: identity.projectId }, now)
      if (askWait.resolveAnswered(asks[0]!.id, args.text)) {
        await db.inbox.finishAnswer(asks[0]!.id, now)
        return `answered ${refs.short('i', asks[0]!.id)} · done · delivery=in_process`
      }
      return `answered ${refs.short('i', asks[0]!.id)} · done · delivery=queued`
    }
    if (worker.status === 'queued')
      throw new Error('Worker 还在排队，派工完成后再发送')
    const human = await workerService.queuePriority(ticket.id) === 'human'
    if (human && worker.priority !== 'human')
      await db.worker.setPriority(worker.id, 'human')
    const decision = await authorization.recheck(ticket.id)
    if (!decision.allowed)
      throw new Error(authorizationDenialMessage(ticket.id, decision.reason))
    if (!(await session.resolve(worker.id)))
      throw new Error('Worker 会话已归档或日志缺失，不能直接发送')
    if (worker.status === 'ended') {
      const resumed = await workerService.resume(worker.id, new Date().toISOString(), human ? { priority: 'human' } : {})
      if (!resumed)
        throw new Error('Worker 槽位已满，暂时无法直接发送，请稍后重试或改为排队派工')
    }
    await db.worker.clearRetry(worker.id, true)
    await session.activate(worker.id)
    await db.worker.resume(worker.id, new Date().toISOString())
    await session.send(worker.id, refs.text(args.text), mode === 'interrupt' ? 'interrupt' : 'wake')
    await db.worker.resume(worker.id, new Date().toISOString())
    await triggerRouting.claimPendingForTicket(ticket.id)
    return `queued worker=${refs.short('s', worker.id)} · mode=${mode}`
  },
})

export const view = defineTool({
  name: 'view',
  description: '读 Worker 会话正文，分片返回。这不是 report —— report 是阶段收口通道。',
  parameters: {
    workerId: {
      type: 'string',
      required: true,
      description: '要读的 Worker。',
    },
    offset: {
      type: 'integer',
      description: '从上次的 next_offset 续读；0 表示从头读。',
    },
    response_format: responseFormat,
  },
  output: {
    schema: { type: 'string', description: '会话正文分片与 next_offset；detailed 返回完整 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const refs = await references.load(identity)
    const worker = await db.worker.findById(refs.resolve('s', args.workerId))
    if (!worker || (await db.ticket.findById(worker.ticketId))?.projectId !== identity.projectId)
      throw new Error('Worker 不属于当前项目')
    if (args.offset !== undefined && (!Number.isInteger(args.offset) || args.offset < 0))
      throw new Error('offset 必须是非负整数')
    const page = await session.view(worker.id, args.offset)
    if (wantsDetailed(args.response_format as ResponseFormat | undefined))
      return shortJson(refs, page)
    return `${refs.text(page.text)}\nnext_offset=${page.next_offset === null ? 'null' : page.next_offset}`
  },
})

export const cancel = defineTool({
  name: 'cancel',
  description: '取消 Worker：运行中中断当前回合，排队中撤回排队且不再自动启动。',
  parameters: {
    workerId: {
      type: 'string',
      required: true,
      description: '要取消的 Worker。',
    },
    keepInbox: {
      type: 'boolean',
      description: 'true 保留官方 Agent 尚未接收的输入；省略则清除。不涉及业务收件箱。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：取消已受理的 Worker 短 id。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const refs = await references.load(identity)
    const worker = await db.worker.findById(refs.resolve('s', args.workerId))
    if (!worker)
      throw new Error('Worker 不存在')
    const ticket = await db.ticket.findById(worker.ticketId)
    if (!ticket || ticket.projectId !== identity.projectId)
      throw new Error('Worker 不属于当前项目')
    if (worker.status === 'ended')
      throw new Error('Worker 已结束')
    if (worker.status === 'queued') {
      const outcome = await workerService.withdraw(worker.id)
      if (outcome === 'missing')
        throw new Error('Worker 不存在')
      if (outcome === 'ended')
        throw new Error('Worker 已结束')
      if (outcome === 'withdrawn')
        return `accepted worker=${refs.short('s', worker.id)} · cancelled`
    }
    await session.cancel(worker.id, args.keepInbox)
    await db.worker.clearRetry(worker.id)
    return `accepted worker=${refs.short('s', worker.id)} · cancelled`
  },
})

export const archive_worker = defineTool({
  name: 'archive_worker',
  description: '归档本项目已结束（status=ended）的 Worker 执行会话，使其从 DSH 侧栏移除且不再接收 send；保留 Worker 记录、工单、汇报、Timeline 及工作树/分支记录。已归档时幂等返回。',
  parameters: {
    workerId: {
      type: 'string',
      required: true,
      description: '要归档的 Worker（支持 s: 短 ID）。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：已归档的 Worker 短 id 与票号。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const refs = await references.load(identity)
    const { worker, alreadyArchived } = await workerService.archiveWorker(refs.resolve('s', args.workerId), identity.projectId)
    return line(
      `archived worker=${refs.short('s', worker.id)}`,
      worker.ticketId,
      alreadyArchived ? 'already_archived' : undefined,
    )
  },
})

export const list_worker = defineTool({
  name: 'list_worker',
  description: '列出本项目还能接消息的 Worker 和当前回合状态（detailed 返回 JSON 字符串，在 run_code 中请用 JSON.parse 解析）。running 表示正在跑；inactive 表示没有回合在跑，可以 send 继续。会话已归档的不会列出。',
  parameters: { response_format: responseFormat },
  output: {
    schema: { type: 'string', description: 'Worker 列表；detailed 返回完整 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (identity?.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')
    const rows = []
    for (const ticket of await db.ticket.listByProject(identity.projectId)) {
      if (['done', 'cancelled'].includes(ticket.status))
        continue
      for (const worker of await db.worker.listByTicket(ticket.id)) {
        if (!(await session.resolve(worker.id)))
          continue
        const agent = await session.lookup(worker.id)
        rows.push({ id: worker.id, ticketId: ticket.id, title: ticket.title, status: agent?.status === 'running' ? 'running' : 'inactive' })
      }
    }
    const refs = await references.load(identity)
    if (wantsDetailed(args.response_format as ResponseFormat | undefined))
      return shortJson(refs, rows, 's')
    return toon({ workers: shortenValue(refs, rows, 's') as Record<string, unknown>[] })
  },
})
