import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { afterAll, describe, expect, it } from 'vitest'

const tempRoot = resolve(process.cwd(), '.temp')
mkdirSync(tempRoot, { recursive: true })
const sandboxRoot = mkdtempSync(join(tempRoot, 'deliverable-test-'))
const previousDshHome = process.env.DSH_HOME
process.env.DSH_HOME = join(sandboxRoot, 'dsh-home')

const { deliverable, summarizeDeliveryPreview } = await import('@/service/deliverable')
const { buildDeliveryReportHtml } = await import('@/service/deliverable-render')
const { ticketArtifactsDir } = await import('@/config/paths')

const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK0kAAAAASUVORK5CYII=',
  'base64',
)

afterAll(async () => {
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  await rm(sandboxRoot, { recursive: true, force: true }).catch(() => undefined)
})

describe('可视化交付成果托管与 HTML 导出渲染', () => {
  it('验收预览按交付顺序保留第三张以后的图片', async () => {
    const workspaceDir = mkdtempSync(join(sandboxRoot, 'gallery-'))
    const names = ['首页', '列表', '详情', '设置', '导出']
    const visuals = names.map((title, i) => ({ kind: 'image' as const, title, path: `${i}.png` }))
    await Promise.all(visuals.map(visual => writeFile(join(workspaceDir, visual.path), ONE_PIXEL_PNG)))
    const pkg = await deliverable.save(`T-${randomUUID()}`, '验收截图', { visuals }, { workspaceDir, renderExports: false })
    expect(summarizeDeliveryPreview(pkg)?.thumbnails.map(item => item.title)).toEqual(names)
  })

  it('deliverable.save 持久化托管图片/前后对比/Mermaid/报告产物，拦截敏感文件与路径穿越', async () => {
    const workspaceDir = join(sandboxRoot, 'workspace')
    mkdirSync(workspaceDir, { recursive: true })

    const beforePath = join(workspaceDir, 'before.png')
    const afterPath = join(workspaceDir, 'after.png')
    const shotPath = join(workspaceDir, 'dashboard.png')
    const reportPath = join(workspaceDir, 'usage-report.md')
    const secretPath = join(workspaceDir, '.env')

    await Promise.all([
      writeFile(beforePath, ONE_PIXEL_PNG),
      writeFile(afterPath, ONE_PIXEL_PNG),
      writeFile(shotPath, ONE_PIXEL_PNG),
      writeFile(reportPath, '# 交付报告\n\n- 全部验证通过\n', 'utf8'),
      writeFile(secretPath, 'SECRET=should-never-copy\n', 'utf8'),
    ])

    const ticketId = `T-DEL-${randomUUID().slice(0, 6)}`
    const saved = await deliverable.save(
      ticketId,
      '重构了可视化交付摘要展示',
      {
        headline: '交付成果已全面切换为可视化成果展示，告别代码 Diff 噪音',
        highlights: ['支持高清成果图与交互式前后对比', '支持一键导出 PDF 与成果长图'],
        metrics: [
          { label: '验收耗时', before: '10 分钟', value: '30 秒', delta: '-95%', tone: 'good' },
        ],
        visuals: [
          { kind: 'image', title: '首页可视化总览', caption: '深浅双主题均已适配', path: 'dashboard.png' },
          { kind: 'compare', title: '结果页前后对比', beforePath, afterPath, beforeLabel: '旧版纯文本', afterLabel: '新版成果台' },
          { kind: 'mermaid', title: '多渠道分发流', diagram: 'flowchart LR\n  Worker --> Web\n  Worker --> Feishu' },
        ],
        artifacts: [
          { title: '完整分析报告', kind: 'report', pathOrUrl: 'usage-report.md' },
          { title: '线上预览', kind: 'url', pathOrUrl: 'https://example.com/preview' },
          { title: '敏感环境文件', kind: 'file', pathOrUrl: secretPath },
        ],
      },
      { workspaceDir, title: '可视化交付改造', projectName: 'SuperMesh', renderExports: false },
    )

    expect(saved).not.toBeNull()
    expect(saved!.headline).toContain('可视化成果展示')
    expect(saved!.highlights).toHaveLength(2)
    expect(saved!.metrics).toHaveLength(1)
    expect(saved!.visuals).toHaveLength(3)
    expect(saved!.artifacts).toHaveLength(2)
    expect(saved!.artifacts.some(item => item.title === '敏感环境文件')).toBe(false)

    const reportArtifact = saved!.artifacts.find(item => item.kind === 'report')
    expect(reportArtifact?.previewText).toContain('交付报告')

    const loaded = await deliverable.load(ticketId)
    expect(loaded).toEqual(saved)

    const imageVisual = saved!.visuals[0]!
    expect(imageVisual.kind).toBe('image')
    if (imageVisual.kind === 'image') {
      const readBack = await deliverable.readArtifactFile(ticketId, imageVisual.fileName)
      expect(readBack?.mimeType).toBe('image/png')
      expect(readBack?.bytes.equals(ONE_PIXEL_PNG)).toBe(true)
    }

    expect(await deliverable.readArtifactFile(ticketId, '../manifest.json')).toBeNull()

    const preview = summarizeDeliveryPreview(saved)
    expect(preview).toMatchObject({
      visualCount: 3,
      artifactCount: 2,
    })
    expect(preview?.thumbnails).toHaveLength(2)

    const html = await buildDeliveryReportHtml(saved!, join(ticketArtifactsDir(ticketId), 'files'), {
      ticketId,
      title: '可视化交付改造',
      projectName: 'SuperMesh',
    })
    expect(html).toContain('data:image/png;base64,')
    expect(html).toContain('旧版纯文本')
    expect(html).toContain('新版成果台')
    expect(html).toContain('验收耗时')
    expect(html).toContain('-95%')
  })

  it('deliverable.save 保留完整指标、验证记录、步骤与改动明细，不在落盘时用省略号截断', async () => {
    const workspaceDir = join(sandboxRoot, 'workspace-long')
    mkdirSync(workspaceDir, { recursive: true })
    const headline = '已按管理员批准将 PR #1510 的完整只读评审结论反馈到飞书来源话题，方向正确但当前不建议直接合入，需改基 dev、补齐 0.4 冒号服务键迁移、README/docs/changelog 与 Node 基线，并与 PR #1501 收敛。本工单不涉及代码修改，已结案。'
    const metricLabel = '双标签问题超时（5s）与 PTC 预算（8s）完整等待链路'
    const metricValue = '第二标签页不再提前结算，保持等待超过 13s 后才由用户答复完成'
    const verificationName = '真实飞书卡片回调与桌面端展示核对完整通过，覆盖长文本折叠展开、结果摘要与验证记录'
    const verificationDetail = '全部用例通过且无需截断提示，卡片正文与面板内容保持完整可读'
    const dimDetail = '仅调整飞书卡片构建与折叠面板标题，不改变宿主 DSH 接口、数据库结构或消息回调协议。'
    const moduleSummary = '同步补齐长内容折叠入口标识与完整内容展示回归测试，覆盖进度卡、结果卡和普通长回复。'
    const pkg = await deliverable.save(
      `T-LONG-${randomUUID().slice(0, 6)}`,
      '长内容完整展示',
      {
        metrics: [{ label: metricLabel, value: metricValue, before: metricLabel, delta: '保持完整等待' }],
        steps: [{ title: verificationName, detail: dimDetail, status: 'done' }],
        changeOverview: {
          dimensions: [{ key: 'ui', label: '界面与交互', status: 'changed', detail: dimDetail }],
          modules: [{ area: '飞书卡片完整展示', action: 'modified', summary: moduleSummary }],
          verifications: [{ name: verificationName, status: 'passed', detail: verificationDetail }],
        },
      },
      { workspaceDir, title: '长内容', renderExports: false },
    )
    expect(pkg).not.toBeNull()
    expect(pkg!.headline).toBe('长内容完整展示')
    expect(pkg!.metrics[0]).toMatchObject({ label: metricLabel, value: metricValue, before: metricLabel, delta: '保持完整等待' })
    expect(pkg!.steps?.[0]).toMatchObject({ title: verificationName, detail: dimDetail })
    expect(pkg!.changeOverview?.dimensions[0]?.detail).toBe(dimDetail)
    expect(pkg!.changeOverview?.modules[0]?.summary).toBe(moduleSummary)
    expect(pkg!.changeOverview?.verifications[0]).toMatchObject({ name: verificationName, detail: verificationDetail })
    expect(JSON.stringify(pkg)).not.toContain('…')
    const html = await buildDeliveryReportHtml(pkg!, join(ticketArtifactsDir(pkg!.ticketId), 'files'), { ticketId: pkg!.ticketId, title: '长内容' })
    expect(html).toContain(metricLabel)
    expect(html).toContain(metricValue)
    expect(html).toContain(verificationName)
    expect(html).toContain(verificationDetail)
    expect(html).toContain(dimDetail)
    expect(html).toContain(moduleSummary)
    expect(html).not.toContain('…')

    const fallbackHeadline = await deliverable.save(
      `T-LONG-${randomUUID().slice(0, 6)}`,
      headline,
      { highlights: [headline] },
      { workspaceDir, title: '长摘要', renderExports: false },
    )
    expect(fallbackHeadline?.headline).toBe(headline)
  })

  it('统一可视化模块支持改动维度雷达、步骤计划与独立可视化包托管', async () => {
    const visualId = `vis-${randomUUID().slice(0, 6)}`
    const workspaceDir = join(sandboxRoot, 'workspace-visual')
    mkdirSync(workspaceDir, { recursive: true })
    const imgPath = join(workspaceDir, 'arch.png')
    await writeFile(imgPath, ONE_PIXEL_PNG)

    const pkg = await deliverable.saveVisualPackage(
      visualId,
      {
        headline: '重构派单与可视化交付方案',
        highlights: ['未变更底层框架', '支持飞书/微信/QQ 跨渠道复用'],
        steps: [
          { title: '调研改动范围', detail: '只读扫描仓库结构', status: 'done' },
          { title: '输出可视化 Plan 卡', detail: '确认后再进入执行', status: 'active' },
        ],
        changeOverview: {
          dimensions: [
            { key: 'framework', label: '框架与构建', status: 'unchanged', detail: '未改动框架' },
            { key: 'api', label: '接口与工具', status: 'changed', detail: '扩展 visual 与 waitAskId 参数' },
          ],
          modules: [
            { area: 'src/service/ask-wait', action: 'added', summary: '新增持久异步阻塞等待服务' },
          ],
          verifications: [
            { name: '类型检查', status: 'passed' },
          ],
        },
        visuals: [
          { kind: 'image', title: '架构示意图', path: 'arch.png' },
        ],
      },
      { workspaceDir, title: '方案可视化', renderExports: false },
    )

    expect(pkg).not.toBeNull()
    expect(pkg!.steps).toHaveLength(2)
    expect(pkg!.changeOverview?.dimensions).toHaveLength(2)
    expect(pkg!.changeOverview?.modules).toHaveLength(1)

    const reloaded = await deliverable.loadVisualPackage(visualId)
    expect(reloaded).toEqual(pkg)

    const img = pkg!.visuals[0]!
    if (img.kind === 'image') {
      expect(img.url).toContain(`/api/supermesh/visual/${visualId}/artifact/`)
      const file = await deliverable.readVisualArtifactFile(visualId, img.fileName)
      expect(file?.bytes.equals(ONE_PIXEL_PNG)).toBe(true)
    }

    const html = await buildDeliveryReportHtml(pkg!, join(process.env.DSH_HOME!, '.supermesh', 'artifacts', '_visuals', visualId, 'files'), {
      ticketId: visualId,
      title: '方案可视化',
    })
    expect(html).toContain('改动影响面')
    expect(html).toContain('框架与构建')
    expect(html).toContain('src/service/ask-wait')
    expect(html).toContain('执行步骤')
  })
})
