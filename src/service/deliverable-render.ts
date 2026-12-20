import type { Buffer } from 'node:buffer'
import type { DeliveryPackage, DeliveryVisual } from '@/service/deliverable.types'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

interface RenderMeta {
  ticketId: string
  title: string
  projectName?: string
  summary?: string
}

export interface RenderedVisualOutputs {
  mermaidFiles: Map<string, string>
  exportedImageFile?: string
}

function clampText(value: string, maxLen: number): string {
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (normalized.length <= maxLen)
    return normalized
  return `${normalized.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll('\'', '&#39;')
}

async function toDataUri(filesDir: string, fileName: string, mimeType: string): Promise<string | null> {
  try {
    const bytes = await readFile(join(filesDir, fileName))
    return `data:${mimeType};base64,${bytes.toString('base64')}`
  }
  catch {
    return null
  }
}

interface PosterStatItem {
  label: string
  value: string
  before?: string
  delta?: string
  tone: 'good' | 'warn' | 'risk' | 'neutral'
}

function buildPosterStatItems(pkg: DeliveryPackage): PosterStatItem[] {
  const stats: PosterStatItem[] = []
  for (const metric of pkg.metrics.slice(0, 3)) {
    stats.push({
      label: clampText(metric.label, 20),
      value: clampText(metric.value, 24),
      ...(metric.before ? { before: clampText(metric.before, 16) } : {}),
      ...(metric.delta ? { delta: clampText(metric.delta, 16) } : {}),
      tone: metric.tone ?? 'neutral',
    })
  }

  const verifications = pkg.changeOverview?.verifications ?? []
  if (stats.length < 3 && verifications.length > 0) {
    const passed = verifications.filter(v => v.status === 'passed').length
    const failed = verifications.filter(v => v.status === 'failed').length
    stats.push({
      label: '验证状态',
      value: failed > 0 ? `${failed} 项失败` : `${passed}/${verifications.length} 通过`,
      tone: failed > 0 ? 'risk' : 'good',
    })
  }

  const dimensions = pkg.changeOverview?.dimensions ?? []
  if (stats.length < 3 && dimensions.length > 0) {
    const fw = dimensions.find(d => d.key === 'framework')
    const deps = dimensions.find(d => d.key === 'dependencies')
    const risks = dimensions.filter(d => d.status === 'risk')
    const changed = dimensions.filter(d => d.status === 'changed')
    if (risks.length > 0) {
      stats.push({
        label: '风险提示',
        value: clampText(risks[0]!.label, 18),
        delta: `${risks.length} 项关注`,
        tone: 'warn',
      })
    }
    else if (fw?.status === 'unchanged' && deps?.status === 'unchanged' && changed.length === 0) {
      stats.push({
        label: '框架与依赖',
        value: '均未变更',
        tone: 'neutral',
      })
    }
    else if (changed.length > 0) {
      stats.push({
        label: '改动维度',
        value: `${changed.length} 项变更`,
        tone: 'neutral',
      })
    }
    else if (fw?.status === 'unchanged' && deps?.status === 'unchanged') {
      stats.push({
        label: '框架与依赖',
        value: '均未变更',
        tone: 'neutral',
      })
    }
  }

  return stats
}

export async function buildDeliveryReportHtml(
  pkg: DeliveryPackage,
  filesDir: string,
  meta: RenderMeta,
): Promise<string> {
  const headline = clampText(pkg.headline.trim() || meta.summary?.trim() || meta.title, 200)
  const statItems = buildPosterStatItems(pkg)
  const statColsClass = statItems.length === 1 ? 'cols-1' : statItems.length === 2 ? 'cols-2' : 'cols-3'
  const statCards = statItems.map((item) => {
    const toneClass = item.tone === 'good'
      ? 'tone-good'
      : item.tone === 'warn'
        ? 'tone-warn'
        : item.tone === 'risk'
          ? 'tone-risk'
          : 'tone-neutral'
    const valueToneClass = item.tone === 'good'
      ? 'val-good'
      : item.tone === 'risk'
        ? 'val-risk'
        : item.tone === 'warn'
          ? 'val-warn'
          : ''
    const beforeHtml = item.before ? `<span class="stat-before">${escapeHtml(item.before)} →</span>` : ''
    const deltaHtml = item.delta ? `<span class="stat-delta ${toneClass}">${escapeHtml(item.delta)}</span>` : ''
    return `
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(item.label)}</div>
        <div class="stat-value-row">
          ${beforeHtml}
          <span class="stat-value ${valueToneClass}">${escapeHtml(item.value)}</span>
          ${deltaHtml}
        </div>
      </div>
    `
  }).join('')

  const highlightItems = pkg.highlights
    .slice(0, 6)
    .map(item => `<li>${escapeHtml(clampText(item, 120))}</li>`)
    .join('')

  const changeOverview = pkg.changeOverview
  const orderedDimensions = changeOverview
    ? [
        ...changeOverview.dimensions.filter(d => d.status === 'risk'),
        ...changeOverview.dimensions.filter(d => d.status === 'changed'),
        ...changeOverview.dimensions.filter(d => d.status === 'unchanged'),
      ].slice(0, 8)
    : []
  const radarChips = orderedDimensions.map((dim) => {
    const cls = dim.status === 'risk'
      ? 'chip-risk'
      : dim.status === 'changed'
        ? 'chip-changed'
        : 'chip-unchanged'
    const prefix = dim.status === 'risk' ? '! ' : dim.status === 'changed' ? '● ' : ''
    const suffix = dim.status === 'unchanged' ? '未变' : ''
    return `<span class="radar-pill ${cls}">${prefix}${escapeHtml(dim.label)}${suffix}</span>`
  }).join('')

  const moduleRows = changeOverview?.modules.slice(0, 8).map((mod) => {
    const actionLabel = mod.action === 'added'
      ? '新增'
      : mod.action === 'refactored'
        ? '重构'
        : mod.action === 'removed'
          ? '移除'
          : mod.action === 'fixed'
            ? '修复'
            : '修改'
    return `
      <div class="module-row">
        <span class="module-action action-${escapeHtml(mod.action)}">${actionLabel}</span>
        <span class="module-area">${escapeHtml(clampText(mod.area, 40))}</span>
        <span class="module-summary">${escapeHtml(clampText(mod.summary, 96))}</span>
      </div>
    `
  }).join('') ?? ''

  const verifyBadges = changeOverview?.verifications.slice(0, 8).map((item) => {
    const cls = item.status === 'passed'
      ? 'tone-good'
      : item.status === 'failed'
        ? 'tone-risk'
        : 'tone-neutral'
    const icon = item.status === 'passed' ? '✓' : item.status === 'failed' ? '✕' : '○'
    return `<span class="verify-pill ${cls}">${icon} ${escapeHtml(clampText(item.name, 28))}${item.detail ? ` · ${escapeHtml(clampText(item.detail, 40))}` : ''}</span>`
  }).join('') ?? ''

  const stepItems = (pkg.steps ?? []).slice(0, 8).map((step, index) => {
    const statusCls = step.status === 'done'
      ? 'step-done'
      : step.status === 'active'
        ? 'step-active'
        : step.status === 'risk'
          ? 'step-risk'
          : 'step-pending'
    return `
      <div class="step-row">
        <span class="step-num ${statusCls}">${index + 1}</span>
        <div class="step-body">
          <div class="step-title">${escapeHtml(clampText(step.title, 80))}</div>
          ${step.detail ? `<div class="step-detail">${escapeHtml(clampText(step.detail, 140))}</div>` : ''}
        </div>
      </div>
    `
  }).join('')

  const compareBlocks: string[] = []
  const singleVisualCards: string[] = []
  for (const visual of pkg.visuals.slice(0, 6)) {
    if (visual.kind === 'compare') {
      const [beforeUri, afterUri] = await Promise.all([
        toDataUri(filesDir, visual.beforeFileName, visual.beforeMimeType),
        toDataUri(filesDir, visual.afterFileName, visual.afterMimeType),
      ])
      if (!beforeUri && !afterUri)
        continue
      compareBlocks.push(`
        <figure class="visual-card">
          <figcaption class="visual-title">${escapeHtml(clampText(visual.title, 60))}</figcaption>
          <div class="compare-grid">
            <div class="compare-pane">
              <div class="compare-label">${escapeHtml(visual.beforeLabel)}</div>
              ${beforeUri ? `<img class="visual-img" src="${beforeUri}" alt="${escapeHtml(visual.beforeLabel)}" />` : ''}
            </div>
            <div class="compare-pane">
              <div class="compare-label after">${escapeHtml(visual.afterLabel)}</div>
              ${afterUri ? `<img class="visual-img" src="${afterUri}" alt="${escapeHtml(visual.afterLabel)}" />` : ''}
            </div>
          </div>
        </figure>
      `)
    }
    else if (visual.kind === 'image') {
      const dataUri = await toDataUri(filesDir, visual.fileName, visual.mimeType)
      if (!dataUri)
        continue
      singleVisualCards.push(`
        <figure class="visual-card">
          <figcaption class="visual-title">${escapeHtml(clampText(visual.title, 60))}</figcaption>
          <img class="visual-img" src="${dataUri}" alt="${escapeHtml(visual.title)}" />
        </figure>
      `)
    }
    else if (visual.kind === 'mermaid') {
      const renderedUri = visual.renderedFileName
        ? await toDataUri(filesDir, visual.renderedFileName, 'image/png')
        : null
      if (renderedUri) {
        singleVisualCards.push(`
          <figure class="visual-card">
            <figcaption class="visual-title">${escapeHtml(clampText(visual.title, 60))}</figcaption>
            <img class="visual-img" src="${renderedUri}" alt="${escapeHtml(visual.title)}" />
          </figure>
        `)
      }
      else {
        singleVisualCards.push(`
          <figure class="visual-card">
            <figcaption class="visual-title">${escapeHtml(clampText(visual.title, 60))}</figcaption>
            <pre class="diagram-code">${escapeHtml(visual.diagram.slice(0, 1200))}</pre>
          </figure>
        `)
      }
    }
  }

  const singleGridHtml = singleVisualCards.length > 1
    ? `<div class="image-grid">${singleVisualCards.join('')}</div>`
    : singleVisualCards.join('')
  const visualsHtml = `${compareBlocks.join('')}${singleGridHtml}`

  const footerMeta = meta.projectName
    ? `${escapeHtml(meta.ticketId)} · ${escapeHtml(meta.projectName)}`
    : escapeHtml(meta.ticketId)

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(meta.ticketId)} · ${escapeHtml(meta.title)}</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 20px;
    background: #f2f4f7;
    color: #111827;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    line-height: 1.55;
    -webkit-font-smoothing: antialiased;
  }
  .poster {
    max-width: 720px;
    margin: 0 auto;
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 14px;
    overflow: hidden;
  }
  .header-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 24px;
    background: #111827;
    color: #f9fafb;
  }
  .header-badges {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .badge {
    display: inline-block;
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 600;
    letter-spacing: 0.01em;
    white-space: nowrap;
  }
  .badge-ticket {
    background: #2563eb;
    color: #ffffff;
  }
  .badge-project {
    background: rgba(255, 255, 255, 0.14);
    color: #e5e7eb;
  }
  .header-tag {
    font-size: 11.5px;
    color: #9ca3af;
    white-space: nowrap;
  }
  .content {
    padding: 22px 24px 20px;
  }
  h1 {
    margin: 0 0 14px;
    font-size: 19px;
    line-height: 1.35;
    font-weight: 700;
    color: #0f172a;
  }
  .headline-box {
    margin: 0;
    padding: 12px 16px;
    border-radius: 10px;
    background: #f4f5f7;
    border: 1px solid #e5e7eb;
    font-size: 14px;
    font-weight: 500;
    color: #1f2937;
  }
  .section {
    margin-top: 16px;
  }
  .section-title {
    margin: 0 0 8px;
    font-size: 12px;
    font-weight: 600;
    color: #6b7280;
    letter-spacing: 0.02em;
  }
  .stat-strip {
    display: grid;
    gap: 10px;
  }
  .stat-strip.cols-1 { grid-template-columns: 1fr; }
  .stat-strip.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .stat-strip.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .stat-card {
    padding: 10px 13px;
    border-radius: 10px;
    border: 1px solid #e5e7eb;
    background: #fafafa;
  }
  .stat-label {
    font-size: 11.5px;
    color: #6b7280;
  }
  .stat-value-row {
    margin-top: 4px;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 5px;
  }
  .stat-before {
    font-size: 11.5px;
    color: #9ca3af;
  }
  .stat-value {
    font-size: 16px;
    font-weight: 700;
    color: #111827;
  }
  .stat-value.val-good { color: #15803d; }
  .stat-value.val-warn { color: #b45309; }
  .stat-value.val-risk { color: #b91c1c; }
  .stat-delta {
    font-size: 11px;
    padding: 1px 6px;
    border-radius: 999px;
    font-weight: 600;
  }
  .tone-good { background: #dcfce7; color: #15803d; }
  .tone-warn { background: #fef3c7; color: #b45309; }
  .tone-risk { background: #fee2e2; color: #b91c1c; }
  .tone-neutral { background: #e5e7eb; color: #374151; }
  .radar-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .radar-pill {
    display: inline-block;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 500;
    border: 1px solid #e5e7eb;
  }
  .chip-changed {
    background: #eff6ff;
    border-color: #bfdbfe;
    color: #1d4ed8;
  }
  .chip-risk {
    background: #fff7ed;
    border-color: #fed7aa;
    color: #c2410c;
  }
  .chip-unchanged {
    background: #f9fafb;
    border-color: #e5e7eb;
    color: #6b7280;
  }
  .highlights {
    margin: 0;
    padding-left: 18px;
    font-size: 13px;
    color: #1f2937;
  }
  .highlights li + li { margin-top: 5px; }
  .module-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .module-row {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 7px 10px;
    border-radius: 8px;
    border: 1px solid #e5e7eb;
    background: #f9fafb;
    font-size: 12.5px;
  }
  .module-action {
    flex-shrink: 0;
    font-size: 11px;
    font-weight: 600;
    padding: 1px 6px;
    border-radius: 5px;
    background: #e5e7eb;
    color: #374151;
  }
  .action-added { background: #dcfce7; color: #15803d; }
  .action-modified { background: #dbeafe; color: #1d4ed8; }
  .action-refactored { background: #ede9fe; color: #6d28d9; }
  .action-fixed { background: #fef3c7; color: #b45309; }
  .action-removed { background: #fee2e2; color: #b91c1c; }
  .module-area {
    flex-shrink: 0;
    font-weight: 600;
    color: #111827;
  }
  .module-summary {
    color: #4b5563;
  }
  .verify-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .verify-pill {
    display: inline-block;
    font-size: 11.5px;
    font-weight: 500;
    padding: 3px 9px;
    border-radius: 999px;
  }
  .step-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .step-row {
    display: flex;
    align-items: flex-start;
    gap: 9px;
    padding: 8px 10px;
    border-radius: 8px;
    border: 1px solid #e5e7eb;
    background: #f9fafb;
  }
  .step-num {
    flex-shrink: 0;
    width: 20px;
    height: 20px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 600;
    background: #e5e7eb;
    color: #374151;
  }
  .step-done { background: #dcfce7; color: #15803d; }
  .step-active { background: #dbeafe; color: #1d4ed8; }
  .step-risk { background: #fee2e2; color: #b91c1c; }
  .step-title { font-size: 12.5px; font-weight: 600; color: #111827; }
  .step-detail { margin-top: 2px; font-size: 11.5px; color: #6b7280; }
  .visual-card {
    margin: 0 0 10px;
    padding: 10px;
    border-radius: 10px;
    border: 1px solid #e5e7eb;
    background: #ffffff;
  }
  .visual-card:last-child { margin-bottom: 0; }
  .visual-title {
    font-size: 12px;
    font-weight: 600;
    color: #1f2937;
    margin-bottom: 8px;
  }
  .visual-img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 6px;
    border: 1px solid #e5e7eb;
  }
  .compare-grid, .image-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .image-grid .visual-card { margin-bottom: 0; }
  .compare-label {
    font-size: 11px;
    font-weight: 600;
    color: #6b7280;
    margin-bottom: 5px;
  }
  .compare-label.after { color: #1d4ed8; }
  .diagram-code {
    margin: 0;
    padding: 10px;
    border-radius: 6px;
    background: #f4f4f5;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11.5px;
    white-space: pre-wrap;
    word-break: break-word;
    color: #27272a;
  }
  .footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 24px;
    border-top: 1px solid #e5e7eb;
    background: #fafafa;
    font-size: 11.5px;
    color: #9ca3af;
  }
</style>
</head>
<body>
  <article class="poster">
    <header class="header-bar">
      <div class="header-badges">
        <span class="badge badge-ticket">${escapeHtml(meta.ticketId)}</span>
        ${meta.projectName ? `<span class="badge badge-project">${escapeHtml(meta.projectName)}</span>` : ''}
      </div>
      <span class="header-tag">交付成果</span>
    </header>
    <div class="content">
      <h1>${escapeHtml(meta.title)}</h1>
      <p class="headline-box">${escapeHtml(headline)}</p>
      ${statCards ? `<section class="section"><div class="stat-strip ${statColsClass}">${statCards}</div></section>` : ''}
      ${highlightItems ? `<section class="section"><h2 class="section-title">核心要点</h2><ul class="highlights">${highlightItems}</ul></section>` : ''}
      ${radarChips ? `<section class="section"><h2 class="section-title">改动影响面</h2><div class="radar-strip">${radarChips}</div></section>` : ''}
      ${moduleRows ? `<section class="section"><h2 class="section-title">涉及模块</h2><div class="module-list">${moduleRows}</div></section>` : ''}
      ${verifyBadges ? `<section class="section"><h2 class="section-title">验证状态</h2><div class="verify-row">${verifyBadges}</div></section>` : ''}
      ${stepItems ? `<section class="section"><h2 class="section-title">执行步骤</h2><div class="step-list">${stepItems}</div></section>` : ''}
      ${visualsHtml ? `<section class="section"><h2 class="section-title">效果预览</h2>${visualsHtml}</section>` : ''}
    </div>
    <footer class="footer">
      <span>${footerMeta}</span>
      <span>SuperMesh</span>
    </footer>
  </article>
</body>
</html>`
}

function buildMermaidCardHtml(visual: Extract<DeliveryVisual, { kind: 'mermaid' }>): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  body {
    margin: 0;
    padding: 20px;
    background: #ffffff;
    color: #18181b;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  }
  .card {
    max-width: 780px;
    border: 1px solid #e4e4e7;
    border-radius: 12px;
    padding: 18px 20px;
    background: #fafafa;
  }
  .title { font-size: 14px; font-weight: 600; margin: 0 0 6px; }
  .caption { font-size: 12px; color: #71717a; margin: 0 0 12px; }
  pre {
    margin: 0;
    padding: 14px;
    border-radius: 8px;
    background: #ffffff;
    border: 1px solid #e4e4e7;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12.5px;
    line-height: 1.55;
    white-space: pre-wrap;
    word-break: break-word;
  }
</style>
</head>
<body>
  <div class="card">
    <h1 class="title">${escapeHtml(visual.title)}</h1>
    ${visual.caption ? `<p class="caption">${escapeHtml(visual.caption)}</p>` : ''}
    <pre>${escapeHtml(visual.diagram)}</pre>
  </div>
</body>
</html>`
}

async function loadPlaywrightChromium(): Promise<{ launch: (options?: Record<string, unknown>) => Promise<{ newPage: (options?: Record<string, unknown>) => Promise<{ setContent: (html: string, options?: Record<string, unknown>) => Promise<void>, screenshot: (options?: Record<string, unknown>) => Promise<Buffer>, close: () => Promise<void> }>, close: () => Promise<void> }> } | null> {
  for (const name of ['playwright', 'playwright-core']) {
    try {
      const mod = await import(/* @vite-ignore */ name) as { chromium?: unknown }
      if (mod?.chromium && typeof (mod.chromium as { launch?: unknown }).launch === 'function')
        return mod.chromium as never
    }
    catch {
      continue
    }
  }
  return null
}

export async function renderDeliveryVisualExports(
  pkg: DeliveryPackage,
  filesDir: string,
  meta: RenderMeta,
  options?: { timeoutMs?: number },
): Promise<RenderedVisualOutputs> {
  const outputs: RenderedVisualOutputs = { mermaidFiles: new Map() }
  const chromium = await loadPlaywrightChromium()
  if (!chromium)
    return outputs

  const timeoutMs = options?.timeoutMs ?? 15_000
  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null
  try {
    browser = await Promise.race([
      chromium.launch({ headless: true }),
      new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('chromium_launch_timeout')), timeoutMs)),
    ])

    for (const visual of pkg.visuals) {
      if (visual.kind !== 'mermaid')
        continue
      const page = await browser.newPage({ viewport: { width: 820, height: 600 }, deviceScaleFactor: 2 })
      try {
        await page.setContent(buildMermaidCardHtml(visual), { waitUntil: 'load', timeout: timeoutMs })
        const png = await page.screenshot({ fullPage: true, type: 'png', timeout: timeoutMs })
        const fileName = `mermaid-${visual.id}.png`
        await writeFile(join(filesDir, fileName), png)
        outputs.mermaidFiles.set(visual.id, fileName)
      }
      finally {
        await page.close().catch(() => undefined)
      }
    }

    const html = await buildDeliveryReportHtml(pkg, filesDir, meta)
    const page = await browser.newPage({ viewport: { width: 760, height: 640 }, deviceScaleFactor: 2 })
    try {
      await page.setContent(html, { waitUntil: 'load', timeout: timeoutMs })
      const png = await page.screenshot({ fullPage: true, type: 'png', timeout: timeoutMs })
      const imageFile = 'summary-card.png'
      await writeFile(join(filesDir, imageFile), png)
      outputs.exportedImageFile = imageFile
    }
    finally {
      await page.close().catch(() => undefined)
    }
  }
  catch {
    return outputs
  }
  finally {
    if (browser)
      await browser.close().catch(() => undefined)
  }
  return outputs
}
