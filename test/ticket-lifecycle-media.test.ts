import type { ChatResultCardData } from '@/channel/chat/types'
import type { DB } from '@/database/types'
import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterAll, describe, expect, it } from 'vitest'
import { formatFailedImageLines } from '@/channel/chat/media'
import { buildFeishuAskClosedCard, buildFeishuResultCard } from '@/channel/chat/providers/feishu/card'
import { formatQqResultFallbackText, formatQqResultMarkdown } from '@/channel/chat/providers/qq/keyboard'
import { DSH_PLUGIN_HOME } from '@/config/paths'
import { db } from '@/database'
import { migrations } from '@/database/migrations'
import { DEFAULT_PROJECT_ID } from '@/database/models/project'
import { rasterizeSvgToPng, renderCompositeSummaryImage, renderMermaidToSvg } from '@/service/deliverable-render'
import { project } from '@/service/project'
import { repository } from '@/service/repository'
import { ticketIssues } from '@/service/ticket-issues'
import { chatUploadUrlFromPath, extractImagePathsFromText, ticketMedia } from '@/service/ticket-media'
import { formatWorkerDispatchPrompt } from '@/service/worker.prompt'
import { ShortIds } from '@/utils/short-ids'

const tempRoot = resolve(process.cwd(), '.temp')
mkdirSync(tempRoot, { recursive: true })
const sandboxRoot = mkdtempSync(join(tempRoot, 'ticket-lifecycle-media-'))

const ONE_PIXEL_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
)

const createdProjectIds: string[] = []
const createdTicketIds: string[] = []
const createdThreadIds: string[] = []
const createdTriggerIds: string[] = []

afterAll(async () => {
  if (createdTicketIds.length) {
    await db.deleteFrom('ticket_media').where('ticketId', 'in', createdTicketIds).execute().catch(() => undefined)
    await db.deleteFrom('ticket_repository').where('ticketId', 'in', createdTicketIds).execute().catch(() => undefined)
    await db.deleteFrom('ticket_thread').where('ticketId', 'in', createdTicketIds).execute().catch(() => undefined)
    await db.deleteFrom('worker').where('ticketId', 'in', createdTicketIds).execute().catch(() => undefined)
    await db.deleteFrom('inbox').where('ticketId', 'in', createdTicketIds).execute().catch(() => undefined)
    await db.deleteFrom('ticket').where('id', 'in', createdTicketIds).execute().catch(() => undefined)
  }
  if (createdTriggerIds.length)
    await db.deleteFrom('trigger').where('id', 'in', createdTriggerIds).execute().catch(() => undefined)
  if (createdThreadIds.length)
    await db.deleteFrom('thread').where('id', 'in', createdThreadIds).execute().catch(() => undefined)
  if (createdProjectIds.length) {
    await db.deleteFrom('repository').where('projectId', 'in', createdProjectIds).execute().catch(() => undefined)
    await db.deleteFrom('project').where('id', 'in', createdProjectIds).execute().catch(() => undefined)
  }
  await rm(sandboxRoot, { recursive: true, force: true }).catch(() => undefined)
})

describe('工单重构迁移回填与单源事实', () => {
  it('将旧版 ticket.pr* 与 worker.branch/worktree 安全回填至 ticket_repository 与 worker.directCheckout', async () => {
    const entries = Object.entries(migrations).sort(([a], [b]) => a.localeCompare(b))
    const targetIndex = entries.findIndex(([name]) => name.includes('refactor_ticket_model_and_media'))
    expect(targetIndex).toBeGreaterThan(0)

    const native = new DatabaseSync(':memory:')
    try {
      for (const [, sql] of entries.slice(0, targetIndex))
        native.exec(sql)

      const at = '2026-12-20T00:00:00.000Z'
      native.exec(`
        INSERT INTO "channel" ("id", "name", "enabled", "createdAt") VALUES ('github', 'GitHub', 1, '${at}');
        INSERT INTO "project" ("id", "name", "enabled", "createdAt", "updatedAt") VALUES ('p-mig', 'MigProject', 1, '${at}', '${at}');
        INSERT INTO "repository" ("id", "projectId", "name", "slug", "directory", "sourceKind", "enabled", "createdAt", "updatedAt")
          VALUES ('r-mig', 'p-mig', 'mig', 'mig', '/tmp/mig', 'clone', 1, '${at}', '${at}');
        INSERT INTO "ticket" ("id", "projectId", "channelId", "title", "status", "prUrl", "prState", "ciState", "createdAt", "updatedAt")
          VALUES ('T-MIG-1', 'p-mig', 'github', 'Legacy PR ticket', 'ready', 'https://github.com/org/mig/pull/42', 'open', 'passing', '${at}', '${at}');
        INSERT INTO "ticket_repository" ("ticketId", "repositoryId", "status", "createdAt", "updatedAt")
          VALUES ('T-MIG-1', 'r-mig', 'ready', '${at}', '${at}');
        INSERT INTO "worker" ("id", "ticketId", "status", "branch", "worktree", "createdAt")
          VALUES ('w-direct', 'T-MIG-1', 'ended', '', NULL, '${at}');
        INSERT INTO "worker" ("id", "ticketId", "status", "branch", "worktree", "createdAt")
          VALUES ('w-wt', 'T-MIG-1', 'ended', 'supermesh/T-MIG-1', '/tmp/wt/T-MIG-1', '2026-12-20T00:01:00.000Z');
      `)

      for (const [, sql] of entries.slice(targetIndex))
        native.exec(sql)

      const conn = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
      try {
        const ticketRow = await conn.selectFrom('ticket').selectAll().where('id', '=', 'T-MIG-1').executeTakeFirstOrThrow()
        expect(ticketRow.deliveryMode).toBe('code')

        const projectRow = await conn.selectFrom('project').selectAll().where('id', '=', 'p-mig').executeTakeFirstOrThrow()
        expect(projectRow.isDefault).toBe(0)

        const repoRow = await conn.selectFrom('ticket_repository').selectAll().where('ticketId', '=', 'T-MIG-1').executeTakeFirstOrThrow()
        expect(repoRow).toMatchObject({
          prUrl: 'https://github.com/org/mig/pull/42',
          prState: 'open',
          ciState: 'passing',
          branch: 'supermesh/T-MIG-1',
          worktreePath: '/tmp/wt/T-MIG-1',
        })

        const directWorker = await conn.selectFrom('worker').selectAll().where('id', '=', 'w-direct').executeTakeFirstOrThrow()
        const wtWorker = await conn.selectFrom('worker').selectAll().where('id', '=', 'w-wt').executeTakeFirstOrThrow()
        expect(directWorker.directCheckout).toBe(1)
        expect(wtWorker.directCheckout).toBe(0)
      }
      finally {
        await conn.destroy()
      }
    }
    catch (error) {
      native.close()
      throw error
    }
  })
})

describe('默认项目、默认本地仓与显式挂仓规则', () => {
  it('ensureDefault 创建默认通用/OPS 项目并自动初始化本地 Git 仓，空项目也能自动补齐本地仓', async () => {
    const defaultProj = await project.ensureDefault()
    expect(defaultProj.id).toBe(DEFAULT_PROJECT_ID)
    expect(defaultProj.isDefault).toBe(1)
    const defaultRepos = await db.repository.listByProject(DEFAULT_PROJECT_ID)
    expect(defaultRepos.length).toBeGreaterThanOrEqual(1)
    expect(existsSync(join(defaultRepos[0]!.directory, '.git'))).toBe(true)

    const suffix = randomUUID().slice(0, 6)
    const emptyProjId = `proj-empty-${suffix}`
    createdProjectIds.push(emptyProjId)
    const nowIso = new Date().toISOString()
    await db.project.createProject({ id: emptyProjId, name: `Empty ${suffix}`, createdAt: nowIso, updatedAt: nowIso })
    const initialized = await repository.ensureDefaultWorkspace(emptyProjId)
    expect(initialized.projectId).toBe(emptyProjId)
    expect(initialized.sourceKind).toBe('init')
    expect(existsSync(join(initialized.directory, '.git'))).toBe(true)

    const again = await repository.ensureDefaultWorkspace(emptyProjId)
    expect(again.id).toBe(initialized.id)
  })

  it('单仓项目建单自动绑定，多仓项目未显式指定 repositoryIds 时拒绝建单，并支持 task 升级为 code 与无变更仓免合入', async () => {
    const suffix = randomUUID().slice(0, 6)
    const nowIso = new Date().toISOString()
    const singleProjId = `proj-single-${suffix}`
    const multiProjId = `proj-multi-${suffix}`
    createdProjectIds.push(singleProjId, multiProjId)

    await db.insertInto('channel').values({ id: 'feishu', name: '飞书', enabled: 1, host: null, createdAt: nowIso }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.project.createProject({ id: singleProjId, name: `Single ${suffix}`, createdAt: nowIso, updatedAt: nowIso })
    await db.project.createProject({ id: multiProjId, name: `Multi ${suffix}`, createdAt: nowIso, updatedAt: nowIso })

    const singleRepo = await repository.ensureDefaultWorkspace(singleProjId)
    const repoA = await db.repository.createRepository({
      id: `repo-a-${suffix}`,
      projectId: multiProjId,
      name: 'repo-a',
      slug: `repo-a-${suffix}`,
      directory: join(sandboxRoot, `repo-a-${suffix}`),
      sourceKind: 'local',
      enabled: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    const repoB = await db.repository.createRepository({
      id: `repo-b-${suffix}`,
      projectId: multiProjId,
      name: 'repo-b',
      slug: `repo-b-${suffix}`,
      directory: join(sandboxRoot, `repo-b-${suffix}`),
      sourceKind: 'local',
      enabled: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    })

    const singleThreadId = `feishu:oc_single_${suffix}:om_1`
    const multiThreadId = `feishu:oc_multi_${suffix}:om_2`
    createdThreadIds.push(singleThreadId, multiThreadId)
    await db.thread.record({ id: singleThreadId, channelId: 'feishu', projectId: singleProjId, refId: `oc_single_${suffix}:om_1`, kind: 'chat', title: 'OPS 排查', url: `thread/${singleThreadId}`, createdAt: nowIso, updatedAt: nowIso })
    await db.thread.record({ id: multiThreadId, channelId: 'feishu', projectId: multiProjId, refId: `oc_multi_${suffix}:om_2`, kind: 'chat', title: '多仓需求', url: `thread/${multiThreadId}`, createdAt: nowIso, updatedAt: nowIso })

    const taskCreated = await ticketIssues.create({
      projectId: singleProjId,
      title: '排查线上告警',
      description: '分析错误日志并输出排查结论',
      deliveryMode: 'task',
      threadIds: [singleThreadId],
    })
    expect('id' in taskCreated).toBe(true)
    if (!('id' in taskCreated))
      return
    createdTicketIds.push(taskCreated.id)
    expect(taskCreated.deliveryMode).toBe('task')
    const attachedSingle = await db.ticketRepository.listByTicket(taskCreated.id)
    expect(attachedSingle.map(r => r.repositoryId)).toEqual([singleRepo.id])

    const upgraded = await db.ticket.setDeliveryMode(taskCreated.id, 'code', nowIso)
    expect(upgraded?.deliveryMode).toBe('code')

    await expect(ticketIssues.create({
      projectId: multiProjId,
      title: '未指定仓库的多仓工单',
      threadIds: [multiThreadId],
    })).rejects.toThrow(/多个仓库|repositoryIds/i)

    const multiCreated = await ticketIssues.create({
      projectId: multiProjId,
      title: '显式指定双仓工单',
      deliveryMode: 'code',
      threadIds: [multiThreadId],
      repositoryIds: [repoA.id, repoB.id],
    })
    expect('id' in multiCreated).toBe(true)
    if (!('id' in multiCreated))
      return
    createdTicketIds.push(multiCreated.id)
    await db.ticketRepository.setStatus(multiCreated.id, repoA.id, 'ready', nowIso)
    await db.ticketRepository.markNoChanges(multiCreated.id, repoB.id, nowIso)
    const repoBState = await db.ticketRepository.find(multiCreated.id, repoB.id)
    expect(repoBState).toMatchObject({ status: 'closed', mergeMethod: 'no_changes' })
    expect(await db.ticketRepository.areAllSettled(multiCreated.id)).toBe(false)
    await db.ticketRepository.setStatus(multiCreated.id, repoA.id, 'merged', nowIso, { mergeMethod: 'squash', mergedAt: nowIso })
    expect(await db.ticketRepository.areAllSettled(multiCreated.id)).toBe(true)
  })
})

describe('工单媒体资产归档、安全读取与 Worker 注入', () => {
  it('提取文本中的图片附件路径、入库 TicketMedia、校验路径穿越防护并注入 Worker 提示词', async () => {
    const suffix = randomUUID().slice(0, 6)
    const nowIso = new Date().toISOString()
    const projId = `proj-media-${suffix}`
    const ticketId = `T-MED-${suffix}`
    createdProjectIds.push(projId)
    createdTicketIds.push(ticketId)

    await db.insertInto('channel').values({ id: 'feishu', name: '飞书', enabled: 1, host: null, createdAt: nowIso }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.project.createProject({ id: projId, name: `Media ${suffix}`, createdAt: nowIso, updatedAt: nowIso })
    await db.ticket.create({ id: ticketId, projectId: projId, channelId: 'feishu', title: '带图工单', description: '见附图', status: 'running', deliveryMode: 'task', createdAt: nowIso, updatedAt: nowIso, startedAt: nowIso, endedAt: null, paused: 0, prepareError: null })

    const imgPath = join(sandboxRoot, `screenshot-${suffix}.png`)
    await writeFile(imgPath, ONE_PIXEL_PNG)
    const msgText = `页面报错了，见截图\n[图片附件: ${imgPath}]`
    expect(extractImagePathsFromText(msgText)).toEqual([imgPath])

    const ingested = await ticketMedia.ingestFromText(ticketId, msgText, { createdAt: nowIso })
    expect(ingested).toHaveLength(1)
    expect(ingested[0]).toMatchObject({ ticketId, role: 'input', kind: 'image' })

    const readBack = await ticketMedia.readMediaFile(ticketId, ingested[0]!.id)
    expect(readBack).not.toBeNull()
    expect(readBack!.bytes.subarray(0, 4).toString('hex')).toBe('89504e47')
    expect(await ticketMedia.readUploadFile('feishu', '../escape.png')).toBeNull()
    expect(chatUploadUrlFromPath(join(DSH_PLUGIN_HOME, 'uploads', 'feishu', 'demo-1.png'))).toBe('/api/supermesh/chat/upload/feishu/demo-1.png')
    expect(chatUploadUrlFromPath('/any/root/other/demo-1.png')).toBeNull()

    const prompt = formatWorkerDispatchPrompt({
      ticket: { id: ticketId, title: '带图工单', description: '见附图', workspaceDir: sandboxRoot, deliveryMode: 'task' },
      settings: { autoMerge: false, autoMergeMaxLines: 200 },
      sources: [],
      inputMedia: [{ name: ingested[0]!.name, path: ingested[0]!.path, caption: '页面报错截图' }],
      dispatched: false,
      resumeNote: '',
    }, new ShortIds())
    expect(prompt).toContain('交付模式：task（非代码执行')
    expect(prompt).toContain('工单发起图片')
    expect(prompt).toContain(ingested[0]!.path)
  })
})

describe('离线 Mermaid 渲染、合成汇总图与全渠道图片呈现', () => {
  it('renderMermaidToSvg 支持 flowchart、stateDiagram 与 sequenceDiagram，且可光栅化与合成单张汇总图', async () => {
    const flowSvg = renderMermaidToSvg('flowchart LR\nA[用户提问] --> B[生成方案]\nB -->|确认| C[自动执行]')
    expect(flowSvg).toContain('<svg')
    expect(flowSvg).toContain('用户提问')
    expect(flowSvg).toContain('确认')

    const stateSvg = renderMermaidToSvg('stateDiagram-v2\n[*] --> queued\nqueued --> running: 派发\nrunning --> done')
    expect(stateSvg).toContain('<svg')
    expect(stateSvg).toContain('派发')

    const seqSvg = renderMermaidToSvg('sequenceDiagram\nUser->>Bot: 发图求助\nBot-->>User: 返回诊断图')
    expect(seqSvg).toContain('<svg')
    expect(seqSvg).toContain('发图求助')

    const svgFile = join(sandboxRoot, 'flow.svg')
    const pngFile = join(sandboxRoot, 'flow.png')
    await writeFile(svgFile, flowSvg!, 'utf8')
    const rasterized = await rasterizeSvgToPng(svgFile, pngFile)
    if (rasterized) {
      const pngBytes = await readFile(pngFile)
      expect(pngBytes.subarray(0, 4).toString('hex')).toBe('89504e47')
    }

    const inputImg = join(sandboxRoot, 'in.png')
    const outputImg = join(sandboxRoot, 'out.png')
    const compositeImg = join(sandboxRoot, 'composite.png')
    await writeFile(inputImg, ONE_PIXEL_PNG)
    await writeFile(outputImg, ONE_PIXEL_PNG)
    const composed = await renderCompositeSummaryImage({
      ticketId: 'T-COMP-1',
      title: '多图合成验收卡片',
      projectName: '默认通用 / OPS',
      deliveryMode: 'task',
      headline: '已完成排查并输出对比图',
      highlights: ['定位到慢查询索引缺失', '已验证修复方案'],
      inputImages: [{ path: inputImg, label: '告警截图' }],
      outputImages: [{ path: outputImg, label: '优化后监控' }],
    }, compositeImg)
    if (composed) {
      const bytes = await readFile(compositeImg)
      expect(bytes.subarray(0, 4).toString('hex')).toBe('89504e47')
    }
  }, 30_000)

  it('飞书结果卡、关闭卡与 QQ 文本均正确处理发起图、交付图、task 模式与无变更仓', () => {
    const taskCardData: ChatResultCardData = {
      ticketId: 'T-TASK-1',
      title: '生产集群磁盘扩容巡检',
      projectName: '默认通用 / OPS',
      status: 'done',
      deliveryMode: 'task',
      summary: '已完成三台节点巡检，清理了 42GB 过期日志，水位降至 48%。',
      resultUrl: 'https://mesh.example.com/#/result/T-TASK-1',
      repositories: [
        {
          repositoryId: 'r-ws',
          name: 'workspace',
          slug: 'workspace',
          status: 'closed',
          sourceKind: 'init',
          branch: null,
          baseBranch: 'main',
          prUrl: null,
          prState: null,
          ciState: null,
          filesChanged: 0,
          additions: 0,
          deletions: 0,
          mergeError: null,
        },
      ],
      totals: { filesChanged: 0, additions: 0, deletions: 0 },
      hasConflicts: false,
      conflictFiles: [],
      canMerge: false,
      inputImages: [{ id: 'm-1', name: 'alert.png', path: '/tmp/alert.png', caption: '告警截图' }],
      feishuInputImageKeys: { '/tmp/alert.png': 'img_input_1' },
      feishuImageKeys: { 'after.png': 'img_output_1' },
      deliverables: {
        version: 1,
        ticketId: 'T-TASK-1',
        headline: '磁盘水位已恢复安全区间',
        highlights: ['释放 42GB 过期归档日志'],
        metrics: [{ label: '磁盘占用', before: '91%', value: '48%', delta: '-43%', tone: 'good' }],
        visuals: [{ id: 'v-1', kind: 'image', title: '清理后水位图', fileName: 'after.png', mimeType: 'image/png', url: '/api/supermesh/ticket/T-TASK-1/artifact/after.png' }],
        artifacts: [],
        createdAt: '2026-12-21T00:00:00.000Z',
      },
    }

    const feishuCard = buildFeishuResultCard(taskCardData)
    const raw = JSON.stringify(feishuCard)
    expect(raw).toContain('任务已完成')
    expect(raw).toContain('img_output_1')
    expect(raw).toContain('img_input_1')
    expect(raw).toContain('继续处理')
    expect(raw).not.toContain('result_merge')

    const closedAsk = buildFeishuAskClosedCard({
      question: '请确认截图中的环境',
      status: 'answered',
      answer: '是预发环境',
      note: '已回答',
      preservedImages: [{ imageKey: 'img_preserved_1', caption: '现场截图' }],
    })
    expect(JSON.stringify(closedAsk)).toContain('img_preserved_1')

    const qqMd = formatQqResultMarkdown(taskCardData)
    expect(qqMd).toContain('任务已完成')
    expect(qqMd).toContain('修改：<你的意见>')
    expect(qqMd).not.toContain('workspace')

    const qqPlain = formatQqResultFallbackText(taskCardData)
    expect(qqPlain).toContain('任务已完成')
    expect(qqPlain).toContain('修改：<你的意见>')

    const errLine = formatFailedImageLines([{ fileName: 'err.png', error: 'attachment_timeout' }])
    expect(errLine).toContain('图片附件下载失败')
    expect(errLine).toContain('下载超时')
  })
})
