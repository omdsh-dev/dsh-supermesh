import type { ChatRepoAddPrompt, ChatResultCardData } from '@/channel/chat/types'
import type { DeliveryPackage } from '@/service/deliverable.types'
import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import {
  collectDeliverableImageFiles,
  collectDeliverablePdfFiles,
} from '@/channel/chat/deliverable-media'
import {
  buildFeishuRepoAddCard,
  buildFeishuRepoAddDecisionCard,
  buildFeishuResultCard,
  parseFeishuCardAction,
} from '@/channel/chat/providers/feishu/card'
import {
  buildQqRepoAddKeyboard,
  buildQqResultKeyboard,
  formatQqRepoAddFallbackText,
  formatQqRepoAddMarkdown,
  formatQqResultFallbackText,
  formatQqResultMarkdown,
  parseQqInteractionAction,
} from '@/channel/chat/providers/qq/keyboard'
import {
  formatPlainResultCard,
  notifyTicketReady,
  parseNaturalResultReply,
  parseRepoActionPayload,
} from '@/channel/chat/result-card'
import { db } from '@/database'

const createdProjectIds: string[] = []
const createdTicketIds: string[] = []
const createdThreadIds: string[] = []

function sampleResultCardData(overrides: Partial<ChatResultCardData> = {}): ChatResultCardData {
  return {
    ticketId: 'T-501',
    title: '支持双仓协同合入',
    projectName: 'SuperMesh',
    status: 'ready',
    deliveryMode: 'code',
    summary: '已完成后端服务与前端结果页联调，全部单元测试通过。',
    resultUrl: 'https://mesh.example.com/#/result/T-501',
    repositories: [
      {
        repositoryId: 'repo-a',
        name: 'backend',
        slug: 'backend',
        status: 'ready',
        sourceKind: 'local',
        branch: 'supermesh/T-501',
        baseBranch: 'main',
        prUrl: null,
        prState: null,
        ciState: null,
        filesChanged: 4,
        additions: 120,
        deletions: 18,
        mergeError: null,
      },
      {
        repositoryId: 'repo-b',
        name: 'frontend',
        slug: 'frontend',
        status: 'ready',
        sourceKind: 'clone',
        branch: 'supermesh/T-501',
        baseBranch: 'main',
        prUrl: 'https://github.com/acme/frontend/pull/88',
        prState: 'open',
        ciState: 'passing',
        filesChanged: 2,
        additions: 45,
        deletions: 6,
        mergeError: null,
      },
    ],
    totals: { filesChanged: 6, additions: 165, deletions: 24 },
    hasConflicts: false,
    conflictFiles: [],
    canMerge: true,
    ...overrides,
  }
}

const sampleRepoPrompt: ChatRepoAddPrompt = {
  askId: 'ask-repo-42',
  question: '需要将该本地仓库接入当前项目以执行修复任务。',
  payload: {
    sourceKind: 'local',
    projectId: 'proj-1',
    projectName: 'SuperMesh',
    directory: '/srv/work/backend',
    name: 'backend',
    slug: 'backend',
    defaultBranch: 'main',
  },
}

afterAll(async () => {
  for (const ticketId of createdTicketIds)
    await db.deleteFrom('ticket').where('id', '=', ticketId).execute().catch(() => undefined)
  for (const threadId of createdThreadIds)
    await db.deleteFrom('thread').where('id', '=', threadId).execute().catch(() => undefined)
  for (const projectId of createdProjectIds)
    await db.deleteFrom('project').where('id', '=', projectId).execute().catch(() => undefined)
})

function sampleDeliverables(overrides: Partial<DeliveryPackage> = {}): DeliveryPackage {
  return {
    version: 1,
    ticketId: 'T-501',
    headline: '多仓交付结果验收与可视化展示上线',
    highlights: [
      '完成成果图与前后对比并排视图渲染',
      '构建耗时由 11.2s 降至 3.7s',
      '同步输出 PDF 验收报告',
    ],
    metrics: [
      { label: '构建耗时', before: '11.2s', value: '3.7s', delta: '-67%', tone: 'good' },
      { label: '首屏渲染', before: '640ms', value: '290ms', delta: '-55%', tone: 'good' },
      { label: '内存峰值', value: '412MB', delta: '+4%', tone: 'warn' },
    ],
    visuals: [
      {
        id: 'vis-img-1',
        kind: 'image',
        title: '新版成果总览页',
        caption: '首屏卡片与指标区实拍',
        fileName: 'img-overview.png',
        mimeType: 'image/png',
        url: '/api/supermesh/ticket/T-501/artifact/img-overview.png',
      },
      {
        id: 'vis-cmp-1',
        kind: 'compare',
        title: '列表布局前后对比',
        beforeLabel: '改动前',
        afterLabel: '改动后',
        beforeFileName: 'before-list.png',
        afterFileName: 'after-list.png',
        beforeMimeType: 'image/png',
        afterMimeType: 'image/png',
        beforeUrl: '/api/supermesh/ticket/T-501/artifact/before-list.png',
        afterUrl: '/api/supermesh/ticket/T-501/artifact/after-list.png',
      },
      {
        id: 'vis-mmd-1',
        kind: 'mermaid',
        title: '交付流转架构图',
        diagram: 'graph LR; A-->B;',
        renderedFileName: 'mermaid-flow.png',
        renderedUrl: '/api/supermesh/ticket/T-501/artifact/mermaid-flow.png',
      },
    ],
    artifacts: [
      {
        id: 'art-pdf-1',
        title: '完整验收报告',
        kind: 'pdf',
        fileName: 'art-report.pdf',
        mimeType: 'application/pdf',
        url: '/api/supermesh/ticket/T-501/artifact/art-report.pdf',
      },
      {
        id: 'art-url-1',
        title: '在线预览环境',
        kind: 'url',
        url: 'https://preview.example.com/T-501',
      },
    ],
    createdAt: '2026-12-19T12:00:00.000Z',
    ...overrides,
  }
}

describe('飞书 V2 结果卡片与仓库变更确认卡片', () => {
  it('buildFeishuResultCard 按状态生成 V2 交互卡片、不含代码 Diff 统计并区分本地/无仓按钮与冲突告警', () => {
    const readyCard = buildFeishuResultCard(sampleResultCardData())
    expect(readyCard.schema).toBe('2.0')
    expect(readyCard.header?.template).toBe('blue')
    expect(readyCard.header?.title.content).toContain('T-501')

    const serializedReady = JSON.stringify(readyCard)
    expect(serializedReady).toContain('backend')
    expect(serializedReady).toContain('[PR](https://github.com/acme/frontend/pull/88)')
    expect(serializedReady).not.toContain('+120/-18')
    expect(serializedReady).not.toContain('+45/-6')
    expect(serializedReady).not.toContain('个文件')

    const findButtonSet = (card: ReturnType<typeof buildFeishuResultCard>) => card.body.elements.find(
      el => el.tag === 'column_set' && Array.isArray((el as { columns?: unknown[] }).columns) && ((el as { columns: Array<{ elements?: Array<{ tag?: string }> }> }).columns[0]?.elements?.[0]?.tag === 'button'),
    ) as { columns: { elements: { text: { content: string }, behaviors: unknown[] }[] }[] }

    const columnSet = findButtonSet(readyCard)
    expect(columnSet.columns).toHaveLength(3)
    expect(columnSet.columns.map(col => col.elements[0]!.text.content)).toEqual(['同意合入', '放弃', '查看详情'])

    const noRepoCard = buildFeishuResultCard(sampleResultCardData({ repositories: [], resultUrl: '/result/T-501' }))
    const noRepoColumns = findButtonSet(noRepoCard).columns
    expect(noRepoColumns.map(col => col.elements[0]!.text.content)).toEqual(['确认完成', '放弃'])
    expect(JSON.stringify(noRepoCard)).not.toContain('单测')

    const conflictCard = buildFeishuResultCard(sampleResultCardData({ hasConflicts: true, conflictFiles: ['合入冲突（app.ts）'] }))
    expect(conflictCard.header?.template).toBe('orange')
    expect(conflictCard.header?.title.content).toContain('合入遇冲突')

    const doneCard = buildFeishuResultCard(sampleResultCardData({ status: 'done' }))
    expect(doneCard.header?.template).toBe('green')
    const doneColumns = findButtonSet(doneCard).columns
    expect(doneColumns.map(col => col.elements[0]!.text.content)).toEqual(['查看详情'])

    const cancelledCard = buildFeishuResultCard(sampleResultCardData({ status: 'cancelled' }))
    expect(cancelledCard.header?.template).toBe('grey')
  })

  it('buildFeishuResultCard 方案 A 首屏展示结论/短指标/首图，更多图与细节进折叠面板，且不重复嵌入 exportedImage 或 PDF', () => {
    const richCard = buildFeishuResultCard(sampleResultCardData({
      deliverables: sampleDeliverables(),
      feishuImageKeys: {
        'img-overview.png': 'img_key_overview',
        'before-list.png': 'img_key_before',
        'after-list.png': 'img_key_after',
        'mermaid-flow.png': 'img_key_mermaid',
      },
    }))

    const serialized = JSON.stringify(richCard)
    expect(serialized).not.toContain('+120/-18')
    expect(serialized).not.toContain('个文件')
    expect(serialized).not.toContain('PDF 报告')
    expect(serialized).toContain('多仓交付结果验收与可视化展示上线')
    expect(serialized).toContain('完成成果图与前后对比并排视图渲染')
    expect(serialized).toContain('[在线预览环境](https://preview.example.com/T-501)')

    const kpiColumnSet = richCard.body.elements.find(
      el => el.tag === 'column_set' && el.flex_mode === 'trisect',
    ) as { columns: Array<{ elements: Array<{ content: string }> }> } | undefined
    expect(kpiColumnSet).toBeDefined()
    expect(kpiColumnSet!.columns).toHaveLength(3)
    expect(kpiColumnSet!.columns[0]!.elements[0]!.content).toContain('11.2s → **3.7s**')
    expect(kpiColumnSet!.columns[0]!.elements[0]!.content).toContain('<text_tag color=\'green\'>-67%</text_tag>')

    const directImages = richCard.body.elements.filter(el => el.tag === 'img') as Array<{ img_key: string, preview: boolean }>
    expect(directImages.map(el => el.img_key)).toEqual(['img_key_overview'])
    expect(directImages.every(el => el.preview === true)).toBe(true)

    const detailPanel = richCard.body.elements.find(el => el.tag === 'collapsible_panel') as {
      expanded: boolean
      elements: Record<string, unknown>[]
    } | undefined
    expect(detailPanel).toBeDefined()
    expect(detailPanel!.expanded).toBe(false)
    const detailSerialized = JSON.stringify(detailPanel!.elements)
    expect(detailSerialized).toContain('img_key_before')
    expect(detailSerialized).toContain('img_key_after')
    expect(detailSerialized).toContain('img_key_mermaid')

    const noDuplicatePosterCard = buildFeishuResultCard(sampleResultCardData({
      deliverables: sampleDeliverables({
        visuals: [],
        exportedImage: {
          fileName: 'export-summary.png',
          mimeType: 'image/png',
          url: '/api/supermesh/ticket/T-501/artifact/export-summary.png',
        },
      }),
      feishuImageKeys: {
        'export-summary.png': 'img_key_export',
      },
    }))
    const exportImgs = noDuplicatePosterCard.body.elements.filter(el => el.tag === 'img') as Array<{ img_key: string }>
    expect(exportImgs).toHaveLength(0)
  })

  it('buildFeishuRepoAddCard 与 buildFeishuRepoAddDecisionCard 构造仓库接入确认卡片并能被回调解析', () => {
    const promptCard = buildFeishuRepoAddCard(sampleRepoPrompt)
    expect(promptCard.schema).toBe('2.0')
    expect(promptCard.header?.template).toBe('orange')
    expect((promptCard.body.elements[0] as { content: string }).content).toContain('/srv/work/backend')

    const parsedMerge = parseFeishuCardAction({
      header: { event_id: 'evt-merge-1' },
      event: {
        operator: { open_id: 'ou_admin', name: 'Admin' },
        context: { open_chat_id: 'oc_1', open_message_id: 'om_res_1' },
        action: { value: { action: 'result_merge', ticketId: 'T-501', channelId: 'feishu' } },
      },
    })
    expect(parsedMerge).toMatchObject({
      decision: 'result_merge',
      ticketId: 'T-501',
      senderId: 'ou_admin',
    })

    const parsedApprove = parseFeishuCardAction({
      header: { event_id: 'evt-repo-1' },
      event: {
        operator: { open_id: 'ou_admin', name: 'Admin' },
        context: { open_chat_id: 'oc_1', open_message_id: 'om_repo_1' },
        action: { value: { action: 'repo_add_approve', askId: 'ask-repo-42', channelId: 'feishu' } },
      },
    })
    expect(parsedApprove).toMatchObject({
      decision: 'repo_add_approve',
      askId: 'ask-repo-42',
    })

    const approvedCard = buildFeishuRepoAddDecisionCard(sampleRepoPrompt.payload, 'approved', '已绑定仓库 backend')
    const rejectedCard = buildFeishuRepoAddDecisionCard(sampleRepoPrompt.payload, 'rejected', '管理员已拒绝')
    const failedCard = buildFeishuRepoAddDecisionCard(sampleRepoPrompt.payload, 'failed', '路径非法')
    expect(approvedCard.header?.template).toBe('green')
    expect(rejectedCard.header?.template).toBe('grey')
    expect(failedCard.header?.template).toBe('red')
  })

  it('结果卡完整展示摘要、要点、验证与改动明细，不以省略号截断且折叠入口带点击展开标识', () => {
    const summary = '已按管理员批准将 PR #1510 的完整只读评审结论反馈到飞书来源话题。方向正确但当前不建议直接合入，需改基 dev、补齐 0.4 冒号服务键迁移、README/docs/changelog 与 Node 基线，并与 PR #1501 收敛。本工单不涉及代码修改，已结案。'
    const summaryCard = buildFeishuResultCard(sampleResultCardData({ summary }))
    const summarySerialized = JSON.stringify(summaryCard.body.elements.filter(el => el.tag !== 'form'))
    expect(summarySerialized).toContain('本工单不涉及代码修改，已结案。')
    expect(summarySerialized).not.toContain('…')

    const longHighlight = '同步完成全部回归验证，并确认飞书进度卡与结果卡在长描述、长报告和多个验证项下都完整展示，不再以省略号截断任何正文内容。'
    const longVerification = '真实飞书卡片回调与桌面端展示核对完整通过，覆盖长文本折叠展开、结果摘要与验证记录。'
    const longDimension = '仅调整飞书卡片构建与折叠面板标题，不改变宿主 DSH 接口、数据库结构或消息回调协议。'
    const longModule = '同步补齐长内容折叠入口标识与完整内容展示回归测试，覆盖进度卡、结果卡和普通长回复。'
    const richCard = buildFeishuResultCard(sampleResultCardData({
      deliverables: sampleDeliverables({
        headline: '长内容完整展示与折叠标识上线',
        highlights: [longHighlight, '构建耗时由 11.2s 降至 3.7s', '同步输出 PDF 验收报告', '额外保留第四条完整要点'],
        changeOverview: {
          dimensions: [{ key: 'ui', label: '界面与交互', status: 'changed', detail: longDimension }],
          modules: [{ area: '飞书卡片完整展示', action: 'modified', summary: longModule }],
          verifications: [{ name: longVerification, status: 'passed', detail: '全部用例通过且无需截断提示' }],
        },
      }),
    }))
    const serialized = JSON.stringify(richCard.body.elements.filter(el => el.tag !== 'form'))
    expect(serialized).toContain('额外保留第四条完整要点')
    expect(serialized).toContain(longVerification)
    expect(serialized).toContain(longDimension)
    expect(serialized).toContain(longModule)
    expect(serialized).not.toContain('…')
    const panel = richCard.body.elements.find(el => el.tag === 'collapsible_panel') as { header: { title: { content: string } } }
    expect(panel.header.title.content).toContain('▸ 点击展开/收起')
  })
})

describe('qq 结果卡片 Markdown / InlineKeyboard / 降级纯文本与回调解析', () => {
  it('构造结果与仓库确认键盘、Markdown 与降级纯文本，并正确解析交互回调', () => {
    const data = sampleResultCardData()
    const kb = buildQqResultKeyboard(data)
    expect(kb.content.rows).toHaveLength(1)
    expect(kb.content.rows[0]!.buttons.map(btn => btn.id)).toEqual(['result-merge', 'result-dismiss', 'result-view'])

    const doneKb = buildQqResultKeyboard(sampleResultCardData({ status: 'done' }))
    expect(doneKb.content.rows[0]!.buttons.map(btn => btn.id)).toEqual(['result-view'])

    const md = formatQqResultMarkdown(data)
    expect(md).toContain('**【结果待验收】T-501 · 支持双仓协同合入**')
    expect(md).toContain('[查看完整结果](https://mesh.example.com/#/result/T-501)')
    expect(md).toContain('backend')
    expect(md).not.toContain('+120/-18')
    expect(md).not.toContain('文件')

    const richMd = formatQqResultMarkdown(sampleResultCardData({ deliverables: sampleDeliverables() }))
    expect(richMd).toContain('多仓交付结果验收与可视化展示上线')
    expect(richMd).toContain('构建耗时: 11.2s → 3.7s (-67%)')
    expect(richMd).toContain('已附带 4 张成果图 / 1 份产物附件')
    expect(richMd).not.toContain('PDF 报告')
    expect(richMd).not.toContain('+120/-18')

    const fallback = formatQqResultFallbackText(data)
    expect(fallback).toContain('【结果待验收】T-501 · 支持双仓协同合入')
    expect(fallback).toContain('查看结果：https://mesh.example.com/#/result/T-501')
    expect(fallback).not.toContain('+120/-18')

    const repoKb = buildQqRepoAddKeyboard(sampleRepoPrompt)
    expect(repoKb.content.rows[0]!.buttons.map(btn => btn.id)).toEqual(['repo-add-approve', 'repo-add-reject'])
    expect(formatQqRepoAddMarkdown(sampleRepoPrompt)).toContain('绑定本地仓库')
    expect(formatQqRepoAddFallbackText(sampleRepoPrompt)).toContain('回复「批准」执行落地')

    const mergeEvent = parseQqInteractionAction({
      id: 'qq-int-1',
      group_openid: 'grp_1',
      group_member_openid: 'user_admin',
      data: {
        resolved: {
          button_data: kb.content.rows[0]!.buttons[0]!.action.data,
          message_id: 'msg_1',
        },
      },
    })
    expect(mergeEvent).toMatchObject({
      decision: 'result_merge',
      ticketId: 'T-501',
      senderId: 'user_admin',
    })

    const repoRejectEvent = parseQqInteractionAction({
      id: 'qq-int-2',
      group_openid: 'grp_1',
      group_member_openid: 'user_admin',
      data: {
        resolved: {
          button_data: repoKb.content.rows[0]!.buttons[1]!.action.data,
        },
      },
    })
    expect(repoRejectEvent).toMatchObject({
      decision: 'repo_add_reject',
      askId: 'ask-repo-42',
    })
  })
})

describe('纯文本结果卡片、自然回复与仓库载荷解析', () => {
  it('formatPlainResultCard 区分纯文本渠道与交互卡片渠道、展示成果包且移除代码 Diff 统计', () => {
    const data = sampleResultCardData({ deliverables: sampleDeliverables() })
    const wechatText = formatPlainResultCard(data, { channelPlatform: 'wechat' })
    expect(wechatText).toContain('可回复「合入」一键合入')
    expect(wechatText).toContain('多仓交付结果验收与可视化展示上线')
    expect(wechatText).toContain('构建耗时: 11.2s → 3.7s (-67%)')
    expect(wechatText).toContain('已附带 4 张成果图 / 1 份产物附件')
    expect(wechatText).not.toContain('PDF 报告')
    expect(wechatText).toContain('- backend · 待合入')
    expect(wechatText).toContain('- frontend · 待合入 · PR: https://github.com/acme/frontend/pull/88')
    expect(wechatText).not.toContain('+120/-18')
    expect(wechatText).not.toContain('个文件')

    const feishuText = formatPlainResultCard(data, { channelPlatform: 'feishu' })
    expect(feishuText).toContain('可点击卡片按钮操作')

    const doneText = formatPlainResultCard(sampleResultCardData({ status: 'done' }), { channelPlatform: 'ds-bot' })
    expect(doneText).toContain('【已合入完成】T-501')
    expect(doneText).not.toContain('可回复「合入」')
    expect(doneText).not.toContain('+120/-18')
  })

  it('collectDeliverableImageFiles 与 collectDeliverablePdfFiles 过滤 SVG、限制上限并支持导出图回退', () => {
    const pkgWithSvg = sampleDeliverables({
      visuals: [
        {
          id: 'svg-1',
          kind: 'image',
          title: '矢量图',
          fileName: 'diagram.svg',
          mimeType: 'image/svg+xml',
          url: '/api/supermesh/ticket/T-501/artifact/diagram.svg',
        },
        ...sampleDeliverables().visuals,
      ],
      exportedImage: {
        fileName: 'export.png',
        mimeType: 'image/png',
        url: '/api/supermesh/ticket/T-501/artifact/export.png',
      },
      exportedPdf: {
        fileName: 'export.pdf',
        mimeType: 'application/pdf',
        url: '/api/supermesh/ticket/T-501/artifact/export.pdf',
      },
    })
    expect(collectDeliverableImageFiles(pkgWithSvg, 3)).toEqual([
      'img-overview.png',
      'before-list.png',
      'after-list.png',
    ])
    expect(collectDeliverablePdfFiles(pkgWithSvg)).toEqual([
      'art-report.pdf',
      'export.pdf',
    ])

    const svgOnlyPkg = sampleDeliverables({
      visuals: [
        {
          id: 'svg-only',
          kind: 'image',
          title: '仅矢量图',
          fileName: 'only.svg',
          mimeType: 'image/svg+xml',
          url: '/api/supermesh/ticket/T-501/artifact/only.svg',
        },
      ],
      exportedImage: {
        fileName: 'export-fallback.png',
        mimeType: 'image/png',
        url: '/api/supermesh/ticket/T-501/artifact/export-fallback.png',
      },
    })
    expect(collectDeliverableImageFiles(svgOnlyPkg, 6)).toEqual(['export-fallback.png'])
  })

  it('parseNaturalResultReply 准确识别合入、放弃与带反馈打回，忽略普通讨论', () => {
    expect(parseNaturalResultReply('合入')).toEqual({ action: 'merge' })
    expect(parseNaturalResultReply('@SuperMesh 一键合入！')).toEqual({ action: 'merge' })
    expect(parseNaturalResultReply('merge')).toEqual({ action: 'merge' })
    expect(parseNaturalResultReply('放弃。')).toEqual({ action: 'dismiss' })
    expect(parseNaturalResultReply('dismiss')).toEqual({ action: 'dismiss' })
    expect(parseNaturalResultReply('修改：请补一下空值边界测试')).toEqual({ action: 'reject', feedback: '请补一下空值边界测试' })
    expect(parseNaturalResultReply('@bot reject: handle timeout properly')).toEqual({ action: 'reject', feedback: 'handle timeout properly' })

    expect(parseNaturalResultReply('修改：   ')).toBeNull()
    expect(parseNaturalResultReply('这个方案我再看看，明天讨论')).toBeNull()
    expect(parseNaturalResultReply('合入\n顺便帮我看下日志')).toBeNull()
  })

  it('parseRepoActionPayload 校验 sourceKind 并归一化合法载荷', () => {
    expect(parseRepoActionPayload(JSON.stringify({
      sourceKind: 'clone',
      projectName: '  Demo  ',
      url: ' https://github.com/acme/demo.git ',
      defaultBranch: ' main ',
    }))).toEqual({
      sourceKind: 'clone',
      projectName: 'Demo',
      url: 'https://github.com/acme/demo.git',
      defaultBranch: 'main',
    })

    expect(parseRepoActionPayload(null)).toBeNull()
    expect(parseRepoActionPayload('{not-json')).toBeNull()
    expect(parseRepoActionPayload(JSON.stringify({ sourceKind: 'invalid' }))).toBeNull()
    expect(parseRepoActionPayload('[]')).toBeNull()
  })
})

describe('notifyTicketReady 渠道分发边界（GitHub / GitLab 跳过，聊天渠道入队）', () => {
  it('对 github 与 gitlab 渠道工单不推送结果卡片，对 feishu 聊天工单入队结果卡片通知', async () => {
    const now = new Date().toISOString()
    for (const channelId of ['github', 'gitlab', 'feishu'] as const) {
      if (!(await db.channel.findById(channelId)))
        await db.channel.saveConfiguration(channelId, channelId, null, true, { commitName: '', commitEmail: '' })
    }

    const project = await db.project.createProject({
      id: `proj_${randomUUID().slice(0, 8)}`,
      name: 'Result Card Routing',
    })
    createdProjectIds.push(project.id)

    const createReadyTicket = async (channelId: 'github' | 'gitlab' | 'feishu', threadKind: 'issue' | 'chat', refId: string) => {
      const suffix = randomUUID().slice(0, 6)
      const threadId = `${channelId}:${refId}:${suffix}`
      const ticketId = `T-RC-${suffix}`
      createdThreadIds.push(threadId)
      createdTicketIds.push(ticketId)
      await db.insertInto('thread').values({
        id: threadId,
        channelId,
        projectId: project.id,
        refId: `${refId}:${suffix}`,
        kind: threadKind,
        title: `Thread ${suffix}`,
        url: null,
        createdAt: now,
        updatedAt: now,
        triage: 'claimed',
        triagedAt: now,
      }).execute()
      await db.ticket.create({
        id: ticketId,
        projectId: project.id,
        channelId,
        mainAgentId: null,
        title: `Ready ticket ${channelId}`,
        description: null,
        status: 'ready',
        createdAt: now,
        updatedAt: now,
        startedAt: now,
        endedAt: null,
        paused: 0,
        prepareError: null,
        resultSummary: '交付摘要',
        workspaceDir: null,
      })
      await db.ticketThread.link(ticketId, threadId, now, 'source')
      return ticketId
    }

    const githubTicket = await createReadyTicket('github', 'issue', 'acme/app')
    const gitlabTicket = await createReadyTicket('gitlab', 'issue', 'acme/app')
    const feishuTicket = await createReadyTicket('feishu', 'chat', 'group:oc_rc')

    await notifyTicketReady(githubTicket)
    await notifyTicketReady(gitlabTicket)
    await notifyTicketReady(feishuTicket)

    expect(await db.inbox.findLatestResultByTicket(githubTicket, 'github')).toBeUndefined()
    expect(await db.inbox.findLatestResultByTicket(gitlabTicket, 'gitlab')).toBeUndefined()

    const feishuResultMail = await db.inbox.findLatestResultByTicket(feishuTicket, 'feishu')
    expect(feishuResultMail).toBeDefined()
    expect(feishuResultMail?.replyPurpose).toBe('result')
    expect(feishuResultMail?.origin).toBe('system')
    expect(feishuResultMail?.message).toContain(`【结果待验收】${feishuTicket}`)
    expect(feishuResultMail?.message).toContain('交付摘要')
  })
})
