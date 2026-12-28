import type { DeliveryInput, VisualBlockInput } from '@/service/deliverable.types'
import { defineTool } from '@/ai/_shared/tools/define'
import { visualBlockParameterSpec } from '@/ai/_shared/tools/visual-schema'
import { db } from '@/database'
import { askScopeKeyOf, askWait } from '@/service/ask-wait'
import { deliverable } from '@/service/deliverable'
import { forge } from '@/service/forge'
import { inbox } from '@/service/inbox'
import { references } from '@/service/references'
import { repository as repositoryService } from '@/service/repository'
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
      description: '面向人类的简洁交付摘要（写入 Ticket.resultSummary）：用结果视角写清完成了什么、核心成果与验证结论，避免堆砌繁琐代码细节。',
    },
    deliverables: {
      ...visualBlockParameterSpec,
      description: '可选可视化交付成果（用于 Web 成果页与飞书/微信/QQ 图片及 PDF 交付展示）：UI 改动优先附真实截图或前后对比图，非 UI 任务按需附关键指标对比、变更全景雷达、Mermaid 流程图或报告/PDF 产物。',
    },
    changeRequest: {
      type: 'string',
      description: '单仓变更请求的真实 Web 地址（GitHub PR / GitLab MR）；票会跟踪多条（替换或拆分也逐条传入），多仓或多条 PR/MR 请用 pullRequests。不要编造。',
    },
    pullRequests: {
      type: 'array',
      description: '多仓或多条 PR/MR 交付时每个远端仓对应的 PR/MR URL 列表。纯本地仓无需填写。',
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
      if (projectRepos.length && !(await Promise.all(projectRepos.map(repo => repositoryService.gitAvailable(repo.id)))).some(Boolean))
        throw new Error('普通目录项目不是 Git 仓库，不支持绑定 PR/MR；请直接在目录内完成交付并省略 changeRequest/pullRequests。')
      const repoById = new Map(projectRepos.map(repo => [repo.id, repo.id]))
      const repoBySlug = new Map(projectRepos.map(repo => [repo.slug, repo.id]))
      const seen = new Set<string>()
      const requests: { url: string, repositoryId?: string }[] = []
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
        requests.push({ url: entry.url, repositoryId: resolvedRepoId })
      }
      const bound = await forge.bindMany(identity.ticketId, requests)
      if (!bound.ok) {
        const latest = await db.ticket.findById(identity.ticketId)
        if (!latest || ['done', 'cancelled'].includes(latest.status))
          throw new Error('工单已结束')
        if (bound.reason === 'owned')
          throw new Error(`这个变更请求已经绑定在 ${bound.owner} 上：一个 PR 只能属于一张票，不能同时挂到两张。`)
        throw new Error('changeRequest 不是这个项目仓库的 PR/MR 地址')
      }
    }

    if (args.state === 'ready')
      await db.ticket.setResultSummary(identity.ticketId, summary)
    await db.worker.reportProgress(worker.id, args.state, summary)
    if (args.state === 'ready') {
      const project = await db.project.findById(ticket.projectId)
      const rawDeliverables = args.deliverables && typeof args.deliverables === 'object'
        ? args.deliverables as DeliveryInput
        : undefined
      if (rawDeliverables) {
        await deliverable.save(identity.ticketId, summary, rawDeliverables, {
          workspaceDir: worker.workspaceDir ?? ticket.workspaceDir,
          title: ticket.title,
          projectName: project?.name,
        }).catch(() => undefined)
      }
    }
    return `recorded ${identity.ticketId} · ${args.state}`
  },
})

export const ask = defineTool({
  name: 'ask',
  description: '问项目编排。运行中默认原地异步阻塞等待答复（可被新消息打断并传 waitAskId 续等）；传 wait=false 仅排队立即返回。',
  parameters: {
    question: {
      type: 'string',
      description: '要问的问题，一句话说清卡在哪。首次提问必填；传 waitAskId 恢复等待时可省略。',
    },
    waitAskId: {
      type: 'string',
      description: '恢复等待此前被中断的待答 ask（传原 ask 短 ID 或完整 ID）。',
    },
    wait: {
      type: 'boolean',
      description: '是否阻塞等待答复；运行中默认 true，传 false 仅排队后立即返回。',
    },
    visual: visualBlockParameterSpec,
  },
  output: {
    schema: { type: 'string', description: '单行回执：答复内容、关闭原因、打断提示或已排队 ask 短 id。' },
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

    let askId: string
    const resumeId = args.waitAskId?.trim()
    if (resumeId) {
      const resolvedId = refs.resolve('i', resumeId)
      const existing = await db.inbox.findById(resolvedId)
      if (!existing || existing.kind !== 'ask' || existing.workerId !== worker.id)
        throw new Error('找不到属于当前 Worker 的待答 ask')
      askId = existing.id
    }
    else {
      const question = args.question?.trim()
      if (!question)
        throw new Error('提问必须提供 question，或传 waitAskId 恢复等待')
      const row = await db.inbox.enqueueAsk({
        type: 'manager',
        projectId: ticket.projectId,
        mainAgentId: ticket.mainAgentId,
        origin: 'worker',
        kind: 'ask',
        ticketId: ticket.id,
        workerId: worker.id,
        message: question,
      })
      if (args.visual && typeof args.visual === 'object') {
        await deliverable.saveVisualPackage(row.id, args.visual as VisualBlockInput, {
          workspaceDir: worker.workspaceDir ?? ticket.workspaceDir,
          title: ticket.title,
          summary: question,
        }).catch(() => undefined)
      }
      void inbox.deliver().catch(() => undefined)
      askId = row.id
    }

    const shouldWait = args.wait === true || (args.wait !== false && (Boolean(resumeId) || Boolean(exec.toolStep)))
    if (!shouldWait)
      return `queued ask ${refs.short('i', askId)} → manager`

    const outcome = await askWait.wait({
      askId,
      sessionId: exec.agent?.session.id ?? worker.id,
      scopeKey: askScopeKeyOf({ role: 'worker', workerId: worker.id }),
      signal: exec.signal,
    })
    if (outcome.status === 'answered') {
      askWait.markResolvedInProcess(askId)
      const current = await db.inbox.findById(askId)
      if (current && !current.answerRelayedAt)
        await db.inbox.finishAnswer(askId, new Date().toISOString())
      return `answered ${refs.short('i', askId)} · ${outcome.answer}`
    }
    if (outcome.status === 'dismissed')
      return `dismissed ${refs.short('i', askId)} · ${outcome.reason}`
    return `interrupted ${refs.short('i', askId)} · reason=${outcome.reason}${outcome.detail ? ` (${outcome.detail})` : ''} · 原提问保持待答，处理完新消息后可传 waitAskId="${refs.short('i', askId)}" 继续等待`
  },
})
