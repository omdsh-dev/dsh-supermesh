import { defineTool } from '@/ai/_shared/tools/define'
import { db } from '@/database'
import { forge } from '@/service/forge'
import { references } from '@/service/references'
import { session } from '@/service/session'

export const report = defineTool({
  name: 'report',
  description: '阶段收口汇报（ready / failed / dropped）。过程进度由 DSH Timeline（timeline_tree / timeline_tasks）维护，不再用 report 上报 progress；需要上级决策走 ask。',
  parameters: {
    state: {
      type: 'string',
      enum: ['ready', 'failed', 'dropped'],
      required: true,
      description: 'ready 已自查并通过验证可供验收或合入 / failed 无法继续需人工介入 / dropped 无需继续。',
    },
    summary: {
      type: 'string',
      required: true,
      description: '面向人类的清晰交付摘要（写入 Ticket.resultSummary 供 Web 独立结果页与聊天结果卡片展示）：写明用户可见变化、各仓库改动要点、验证命令与结果及已知限制。',
    },
    changeRequest: {
      type: 'string',
      description: '单仓变更请求的真实 Web 地址（GitHub PR / GitLab MR）；多仓请用 pullRequests。不要编造。',
    },
    pullRequests: {
      type: 'array',
      description: '多仓交付时每个远端仓对应的 PR/MR URL 列表。纯本地仓无需填写。',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          repositoryId: {
            type: 'string',
            description: '可选仓库 ID 或目录 slug，用于精确绑定到对应 TicketRepository。',
          },
          url: {
            type: 'string',
            required: true,
            description: '真实的 GitHub PR / GitLab MR Web 地址。',
          },
        },
      },
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：已记录票号与状态。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'worker' || !identity.workerId || !identity.ticketId)
      throw new Error('仅 Worker 可调用')
    const worker = await db.worker.findById(identity.workerId)
    if (!worker || worker.status === 'ended')
      throw new Error('Worker 已结束')
    const summary = args.summary.trim()
    if (!summary)
      throw new Error('summary 不能为空')

    const ticket = await db.ticket.findById(identity.ticketId)
    if (!ticket || ['done', 'cancelled'].includes(ticket.status))
      throw new Error('工单已结束')

    const prEntries: { repositoryId?: string, url: string }[] = []
    if (args.changeRequest?.trim())
      prEntries.push({ url: args.changeRequest.trim() })
    if (Array.isArray(args.pullRequests)) {
      for (const item of args.pullRequests) {
        if (item?.url?.trim()) {
          prEntries.push({
            repositoryId: item.repositoryId?.trim() || undefined,
            url: item.url.trim(),
          })
        }
      }
    }

    if (prEntries.length) {
      const projectRepos = await db.repository.listByProject(ticket.projectId)
      const repoById = new Map(projectRepos.map(repo => [repo.id, repo.id]))
      const repoBySlug = new Map(projectRepos.map(repo => [repo.slug, repo.id]))
      const seen = new Set<string>()
      for (const entry of prEntries) {
        let resolvedRepoId: string | undefined
        if (entry.repositoryId) {
          resolvedRepoId = repoById.get(entry.repositoryId) ?? repoBySlug.get(entry.repositoryId)
          if (!resolvedRepoId)
            throw new Error(`仓库 "${entry.repositoryId}" 不属于当前工单项目`)
        }
        const dedupeKey = `${resolvedRepoId ?? ''}|${entry.url}`
        if (seen.has(dedupeKey))
          continue
        seen.add(dedupeKey)
        const bound = await forge.bind(identity.ticketId, entry.url, resolvedRepoId)
        if (!bound.ok) {
          const latest = await db.ticket.findById(identity.ticketId)
          if (!latest || ['done', 'cancelled'].includes(latest.status))
            throw new Error('工单已结束')
          if (bound.reason === 'owned')
            throw new Error(`这个变更请求已经绑定在 ${bound.owner} 上：一个 PR 只能属于一张票，不能同时挂到两张。`)
          throw new Error('changeRequest 不是这个项目仓库的 PR/MR 地址')
        }
      }
    }

    if (args.state === 'ready')
      await db.ticket.setResultSummary(identity.ticketId, summary)

    await db.worker.reportProgress(worker.id, args.state, summary)
    return `recorded ${identity.ticketId} · ${args.state}`
  },
})

export const ask = defineTool({
  name: 'ask',
  description: '问项目编排。发完这条工作线停下，等答案被 prompt 回来。不要一边问一边继续做。',
  parameters: {
    question: {
      type: 'string',
      required: true,
      description: '要问的问题，一句话说清卡在哪。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：已排队给项目编排的 ask 短 id。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'worker' || !identity.workerId || !identity.ticketId)
      throw new Error('仅 Worker 可调用')
    const ticket = await db.ticket.requireOpen(identity.ticketId)
    const worker = await db.worker.findById(identity.workerId)
    if (!worker || worker.status === 'ended')
      throw new Error('Worker 已结束')
    const refs = await references.load(identity)
    const row = await db.inbox.enqueueAsk({
      type: 'manager',
      projectId: ticket.projectId,
      mainAgentId: ticket.mainAgentId,
      origin: 'worker',
      kind: 'ask',
      ticketId: ticket.id,
      workerId: worker.id,
      message: args.question,
    })
    return `queued ask ${refs.short('i', row.id)} → manager`
  },
})
