import type { Buffer } from 'node:buffer'
import type { TicketDeliveryMode } from '@/database/types'
import type { DeliveryPackage, DeliveryVisual } from '@/service/deliverable.types'
import { readFile, writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'

interface RenderMeta {
  ticketId: string
  title: string
  projectName?: string
  summary?: string
  deliveryMode?: TicketDeliveryMode
}

export interface CompositeSummaryImageInput {
  ticketId: string
  title: string
  projectName?: string
  deliveryMode?: TicketDeliveryMode
  badgeText?: string
  headline: string
  highlights?: readonly string[]
  inputImages?: readonly { path: string, label?: string | null }[]
  outputImages?: readonly { path: string, label?: string | null }[]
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
      <span class="header-tag">${meta.deliveryMode === 'task' ? '任务交付' : '交付成果'}</span>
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

async function filePathToDataUri(filePath: string): Promise<string | null> {
  const ext = extname(filePath).toLowerCase()
  const mime = ext === '.jpg' || ext === '.jpeg'
    ? 'image/jpeg'
    : ext === '.webp'
      ? 'image/webp'
      : ext === '.gif'
        ? 'image/gif'
        : ext === '.svg'
          ? 'image/svg+xml'
          : 'image/png'
  try {
    const bytes = await readFile(filePath)
    if (bytes.byteLength === 0)
      return null
    return `data:${mime};base64,${bytes.toString('base64')}`
  }
  catch {
    return null
  }
}

export function renderMermaidToSvg(source: string): string | null {
  const rawLines = source
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('%%'))
  if (!rawLines.length)
    return null

  const header = rawLines[0]!
  if (/^sequenceDiagram\b/i.test(header))
    return renderSequenceDiagramSvg(rawLines.slice(1))
  if (/^(?:flowchart|graph)\b/i.test(header)) {
    const dir = /\b(LR|RL|BT|TD|TB)\b/i.exec(header)?.[1]?.toUpperCase() ?? 'TD'
    return renderFlowDiagramSvg(rawLines.slice(1), dir === 'LR' || dir === 'RL')
  }
  if (/^stateDiagram(?:-v2)?\b/i.test(header))
    return renderFlowDiagramSvg(rawLines.slice(1), false, true)
  return null
}

function renderSequenceDiagramSvg(lines: readonly string[]): string | null {
  const participants: string[] = []
  const labels = new Map<string, string>()
  const messages: Array<{ from: string, to: string, text: string, dashed: boolean }> = []
  const ensure = (id: string, label?: string) => {
    const clean = id.trim()
    if (!clean)
      return
    if (!participants.includes(clean))
      participants.push(clean)
    if (label?.trim())
      labels.set(clean, label.trim())
  }
  for (const line of lines) {
    const partMatch = /^(?:participant|actor)\s+(\S+)(?:\s+as\s+(\S.*))?$/i.exec(line)
    if (partMatch) {
      ensure(partMatch[1]!, partMatch[2])
      continue
    }
    const colonIdx = line.indexOf(':')
    if (colonIdx <= 0)
      continue
    const leftSide = line.slice(0, colonIdx).trim()
    const msgMatch = /^([^-\s>]+)\s*(--?>>?)\s*([^-\s>]+)$/.exec(leftSide)
    if (msgMatch) {
      const from = msgMatch[1]!
      const arrow = msgMatch[2]!
      const to = msgMatch[3]!
      const text = line.slice(colonIdx + 1).trim()
      ensure(from)
      ensure(to)
      messages.push({ from, to, text, dashed: arrow.startsWith('--') })
    }
  }
  if (!participants.length || !messages.length)
    return null

  const colGap = 170
  const padX = 80
  const topY = 24
  const boxW = 132
  const boxH = 38
  const rowGap = 46
  const width = Math.max(420, padX * 2 + Math.max(0, participants.length - 1) * colGap)
  const height = topY + boxH + 34 + messages.length * rowGap + 30
  const xOf = (id: string) => padX + participants.indexOf(id) * colGap

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="max-width:100%;height:auto;display:block;margin:0 auto">`,
    `<defs><marker id="sm-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#2563eb"/></marker></defs>`,
  ]
  for (const id of participants) {
    const cx = xOf(id)
    const label = clampText(labels.get(id) ?? id, 18)
    parts.push(`<line x1="${cx}" y1="${topY + boxH}" x2="${cx}" y2="${height - 16}" stroke="#d4d4d8" stroke-width="1.5" stroke-dasharray="4 4"/>`)
    parts.push(`<rect x="${cx - boxW / 2}" y="${topY}" width="${boxW}" height="${boxH}" rx="8" fill="#eff6ff" stroke="#93c5fd" stroke-width="1.5"/>`)
    parts.push(`<text x="${cx}" y="${topY + 23}" text-anchor="middle" font-size="12" font-weight="600" fill="#1e3a8a">${escapeHtml(label)}</text>`)
  }
  messages.forEach((msg, index) => {
    const y = topY + boxH + 32 + index * rowGap
    const x1 = xOf(msg.from)
    const x2 = xOf(msg.to)
    const dash = msg.dashed ? ' stroke-dasharray="5 3"' : ''
    if (x1 === x2) {
      parts.push(`<path d="M ${x1} ${y - 8} C ${x1 + 48} ${y - 8}, ${x1 + 48} ${y + 14}, ${x1} ${y + 14}" fill="none" stroke="#2563eb" stroke-width="1.5"${dash} marker-end="url(#sm-arrow)"/>`)
      if (msg.text)
        parts.push(`<text x="${x1 + 54}" y="${y + 6}" font-size="11" fill="#3f3f46">${escapeHtml(clampText(msg.text, 28))}</text>`)
    }
    else {
      const dir = x2 > x1 ? 1 : -1
      parts.push(`<line x1="${x1}" y1="${y}" x2="${x2 - dir * 6}" y2="${y}" stroke="#2563eb" stroke-width="1.5"${dash} marker-end="url(#sm-arrow)"/>`)
      if (msg.text)
        parts.push(`<text x="${(x1 + x2) / 2}" y="${y - 7}" text-anchor="middle" font-size="11" fill="#3f3f46">${escapeHtml(clampText(msg.text, 34))}</text>`)
    }
  })
  parts.push('</svg>')
  return parts.join('')
}

function parseMermaidNodeToken(raw: string): { id: string, label: string, shape: 'rect' | 'round' | 'diamond' | 'circle' } {
  const token = raw.trim()
  if (token === '[*]')
    return { id: '__start__', label: '●', shape: 'circle' }
  const patterns: Array<{ re: RegExp, shape: 'rect' | 'round' | 'diamond' | 'circle' }> = [
    { re: /^([\w.-]+)\(\((.+)\)\)$/, shape: 'circle' },
    { re: /^([\w.-]+)\{(.+)\}$/, shape: 'diamond' },
    { re: /^([\w.-]+)\((.+)\)$/, shape: 'round' },
    { re: /^([\w.-]+)\[(.+)\]$/, shape: 'rect' },
  ]
  for (const { re, shape } of patterns) {
    const match = re.exec(token)
    if (match) {
      const label = match[2]!.trim().replace(/^["']|["']$/g, '')
      return { id: match[1]!, label: label || match[1]!, shape }
    }
  }
  const cleanId = token.replace(/^["']|["']$/g, '')
  return { id: cleanId, label: cleanId, shape: 'rect' }
}

function renderFlowDiagramSvg(lines: readonly string[], horizontal: boolean, isState = false): string | null {
  const nodes = new Map<string, { id: string, label: string, shape: 'rect' | 'round' | 'diamond' | 'circle' }>()
  const edges: Array<{ from: string, to: string, label?: string, dashed?: boolean }> = []
  const upsertNode = (token: string) => {
    const parsed = parseMermaidNodeToken(token)
    const prev = nodes.get(parsed.id)
    if (!prev || (prev.label === prev.id && parsed.label !== parsed.id))
      nodes.set(parsed.id, parsed)
    return parsed.id
  }

  for (const line of lines) {
    if (/^(?:subgraph|end|classDef|class|style|linkStyle|direction)\b/i.test(line))
      continue
    const clean = line.replace(/;$/, '').trim()
    if (isState) {
      const arrowIdx = clean.indexOf('-->')
      if (arrowIdx > 0) {
        const left = clean.slice(0, arrowIdx).trim()
        const rightRaw = clean.slice(arrowIdx + 3).trim()
        const colonIdx = rightRaw.indexOf(':')
        const right = (colonIdx >= 0 ? rightRaw.slice(0, colonIdx) : rightRaw).trim()
        const label = colonIdx >= 0 ? rightRaw.slice(colonIdx + 1).trim() : ''
        if (/^(?:\[\*\]|[\w.-]+)$/.test(left) && /^(?:\[\*\]|[\w.-]+)$/.test(right)) {
          const from = upsertNode(left)
          const to = upsertNode(right === '[*]' ? '__end__' : right)
          if (right === '[*]')
            nodes.set('__end__', { id: '__end__', label: '◉', shape: 'circle' })
          edges.push({ from, to, ...(label ? { label } : {}) })
          continue
        }
      }
    }
    const arrowToken = ['-.->', '==>', '-->'].find(tok => clean.includes(tok))
    if (!arrowToken)
      continue
    const arrowIdx = clean.indexOf(arrowToken)
    let leftRaw = clean.slice(0, arrowIdx).trim()
    let rightRaw = clean.slice(arrowIdx + arrowToken.length).trim()
    if (!leftRaw || !rightRaw)
      continue
    let label = ''
    if (rightRaw.startsWith('|')) {
      const endPipe = rightRaw.indexOf('|', 1)
      if (endPipe > 1) {
        label = rightRaw.slice(1, endPipe).trim()
        rightRaw = rightRaw.slice(endPipe + 1).trim()
      }
    }
    else {
      const inlineIdx = leftRaw.lastIndexOf(' -- ')
      if (inlineIdx > 0) {
        label = leftRaw.slice(inlineIdx + 4).trim()
        leftRaw = leftRaw.slice(0, inlineIdx).trim()
      }
    }
    if (!leftRaw || !rightRaw)
      continue
    const from = upsertNode(leftRaw)
    const to = upsertNode(rightRaw)
    edges.push({ from, to, ...(label ? { label } : {}), dashed: arrowToken === '-.->' })
  }

  if (nodes.size === 0 || edges.length === 0)
    return null

  const nodeIds = [...nodes.keys()]
  const inDegree = new Map(nodeIds.map(id => [id, 0]))
  const outgoing = new Map<string, string[]>(nodeIds.map(id => [id, []]))
  for (const edge of edges) {
    if (edge.from !== edge.to) {
      outgoing.get(edge.from)?.push(edge.to)
      inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1)
    }
  }
  const rank = new Map<string, number>()
  const queue = nodeIds.filter(id => (inDegree.get(id) ?? 0) === 0)
  if (!queue.length)
    queue.push(nodeIds[0]!)
  for (const id of queue)
    rank.set(id, 0)
  let guard = 0
  while (queue.length && guard < nodeIds.length * 6) {
    guard++
    const current = queue.shift()!
    const currentRank = rank.get(current) ?? 0
    for (const next of outgoing.get(current) ?? []) {
      const nextRank = currentRank + 1
      if ((rank.get(next) ?? -1) < nextRank && nextRank < nodeIds.length) {
        rank.set(next, nextRank)
        queue.push(next)
      }
    }
  }
  for (const id of nodeIds) {
    if (!rank.has(id))
      rank.set(id, 0)
  }

  const layers = new Map<number, string[]>()
  for (const id of nodeIds) {
    const r = rank.get(id) ?? 0
    const list = layers.get(r)
    if (list)
      list.push(id)
    else
      layers.set(r, [id])
  }

  const sortedRanks = [...layers.keys()].sort((a, b) => a - b)
  const boxW = horizontal ? 156 : 176
  const boxH = 44
  const gapX = horizontal ? 72 : 34
  const gapY = horizontal ? 28 : 56
  const pad = 28
  const maxPerLayer = Math.max(...sortedRanks.map(r => layers.get(r)!.length))

  const width = horizontal
    ? pad * 2 + sortedRanks.length * boxW + Math.max(0, sortedRanks.length - 1) * gapX
    : Math.max(380, pad * 2 + maxPerLayer * boxW + Math.max(0, maxPerLayer - 1) * gapX)
  const height = horizontal
    ? Math.max(220, pad * 2 + maxPerLayer * boxH + Math.max(0, maxPerLayer - 1) * gapY)
    : pad * 2 + sortedRanks.length * boxH + Math.max(0, sortedRanks.length - 1) * gapY

  const pos = new Map<string, { x: number, y: number }>()
  for (const [layerIndex, r] of sortedRanks.entries()) {
    const items = layers.get(r)!
    if (horizontal) {
      const colH = items.length * boxH + Math.max(0, items.length - 1) * gapY
      const startY = (height - colH) / 2
      const x = pad + layerIndex * (boxW + gapX)
      items.forEach((id, idx) => {
        pos.set(id, { x, y: startY + idx * (boxH + gapY) })
      })
    }
    else {
      const rowW = items.length * boxW + Math.max(0, items.length - 1) * gapX
      const startX = (width - rowW) / 2
      const y = pad + layerIndex * (boxH + gapY)
      items.forEach((id, idx) => {
        pos.set(id, { x: startX + idx * (boxW + gapX), y })
      })
    }
  }

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="max-width:100%;height:auto;display:block;margin:0 auto">`,
    `<defs><marker id="fl-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#3b82f6"/></marker></defs>`,
  ]

  for (const edge of edges) {
    const p1 = pos.get(edge.from)
    const p2 = pos.get(edge.to)
    if (!p1 || !p2)
      continue
    const dash = edge.dashed ? ' stroke-dasharray="5 3"' : ''
    let d: string
    let lx: number
    let ly: number
    if (horizontal) {
      const sx = p1.x + boxW
      const sy = p1.y + boxH / 2
      const tx = p2.x
      const ty = p2.y + boxH / 2
      const midX = (sx + tx) / 2
      d = `M ${sx} ${sy} C ${midX} ${sy}, ${midX} ${ty}, ${tx} ${ty}`
      lx = midX
      ly = (sy + ty) / 2 - 6
    }
    else {
      const sx = p1.x + boxW / 2
      const sy = p1.y + boxH
      const tx = p2.x + boxW / 2
      const ty = p2.y
      const midY = (sy + ty) / 2
      d = `M ${sx} ${sy} C ${sx} ${midY}, ${tx} ${midY}, ${tx} ${ty}`
      lx = (sx + tx) / 2
      ly = midY - 4
    }
    parts.push(`<path d="${d}" fill="none" stroke="#3b82f6" stroke-width="1.6"${dash} marker-end="url(#fl-arrow)"/>`)
    if (edge.label) {
      const label = clampText(edge.label, 22)
      parts.push(`<rect x="${lx - Math.min(84, label.length * 4.5 + 8)}" y="${ly - 11}" width="${Math.min(168, label.length * 9 + 16)}" height="16" rx="4" fill="#ffffff" stroke="#e4e4e7" stroke-width="1"/>`)
      parts.push(`<text x="${lx}" y="${ly + 1}" text-anchor="middle" font-size="10.5" fill="#52525b">${escapeHtml(label)}</text>`)
    }
  }

  for (const [id, node] of nodes) {
    const p = pos.get(id)
    if (!p)
      continue
    const cx = p.x + boxW / 2
    const cy = p.y + boxH / 2
    const label = clampText(node.label, 22)
    if (node.shape === 'circle') {
      parts.push(`<circle cx="${cx}" cy="${cy}" r="18" fill="#dbeafe" stroke="#2563eb" stroke-width="1.6"/>`)
    }
    else if (node.shape === 'diamond') {
      parts.push(`<polygon points="${cx},${p.y} ${p.x + boxW},${cy} ${cx},${p.y + boxH} ${p.x},${cy}" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>`)
    }
    else {
      const rx = node.shape === 'round' ? 20 : 8
      parts.push(`<rect x="${p.x}" y="${p.y}" width="${boxW}" height="${boxH}" rx="${rx}" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>`)
    }
    parts.push(`<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="12" font-weight="600" fill="#0f172a">${escapeHtml(label)}</text>`)
  }

  parts.push('</svg>')
  return parts.join('')
}

function buildMermaidCardHtml(visual: Extract<DeliveryVisual, { kind: 'mermaid' }>): string {
  const svg = renderMermaidToSvg(visual.diagram)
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
    max-width: 820px;
    border: 1px solid #e4e4e7;
    border-radius: 12px;
    padding: 18px 20px;
    background: #ffffff;
  }
  .title { font-size: 15px; font-weight: 600; margin: 0 0 6px; color: #0f172a; }
  .caption { font-size: 12px; color: #71717a; margin: 0 0 14px; }
  .diagram-canvas {
    padding: 14px;
    border-radius: 8px;
    background: #fafafa;
    border: 1px solid #e4e4e7;
  }
  pre {
    margin: 0;
    padding: 14px;
    border-radius: 8px;
    background: #fafafa;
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
    ${svg ? `<div class="diagram-canvas">${svg}</div>` : `<pre>${escapeHtml(visual.diagram)}</pre>`}
  </div>
</body>
</html>`
}

export async function rasterizeSvgToPng(
  svgPath: string,
  outPngPath: string,
  timeoutMs = 12_000,
): Promise<boolean> {
  const chromium = await loadPlaywrightChromium()
  if (!chromium)
    return false
  let svgText: string
  try {
    svgText = await readFile(svgPath, 'utf8')
  }
  catch {
    return false
  }
  if (!svgText.trim())
    return false

  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null
  try {
    browser = await Promise.race([
      chromium.launch({ headless: true }),
      new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('chromium_launch_timeout')), timeoutMs)),
    ])
    const page = await browser.newPage({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 2 })
    try {
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>body{margin:0;padding:16px;background:#fff;display:inline-block;}svg{max-width:920px;height:auto;display:block;}</style></head><body>${svgText}</body></html>`
      await page.setContent(html, { waitUntil: 'load', timeout: timeoutMs })
      const png = await page.screenshot({ fullPage: true, type: 'png', timeout: timeoutMs })
      await writeFile(outPngPath, png)
      return true
    }
    finally {
      await page.close().catch(() => undefined)
    }
  }
  catch {
    return false
  }
  finally {
    if (browser)
      await browser.close().catch(() => undefined)
  }
}

export async function renderCompositeSummaryImage(
  input: CompositeSummaryImageInput,
  outPngPath: string,
  timeoutMs = 15_000,
): Promise<boolean> {
  const chromium = await loadPlaywrightChromium()
  if (!chromium)
    return false

  const loadEntries = async (items: readonly { path: string, label?: string | null }[] | undefined, maxCount: number) => {
    const result: Array<{ dataUri: string, label: string }> = []
    for (const item of (items ?? []).slice(0, maxCount)) {
      const uri = await filePathToDataUri(item.path)
      if (uri)
        result.push({ dataUri: uri, label: clampText(item.label?.trim() || '', 48) })
    }
    return result
  }

  const [inputs, outputs] = await Promise.all([
    loadEntries(input.inputImages, 3),
    loadEntries(input.outputImages, 4),
  ])
  const highlights = (input.highlights ?? []).slice(0, 5)
  const modeLabel = input.badgeText || (input.deliveryMode === 'task' ? '任务交付' : '代码交付')

  const renderGallery = (sectionTitle: string, items: Array<{ dataUri: string, label: string }>) => {
    if (!items.length)
      return ''
    const cols = items.length === 1 ? 'grid-1' : 'grid-2'
    const cards = items.map(item => `
      <figure class="img-card">
        <img src="${item.dataUri}" alt="${escapeHtml(item.label || sectionTitle)}" />
        ${item.label ? `<figcaption>${escapeHtml(item.label)}</figcaption>` : ''}
      </figure>
    `).join('')
    return `<section class="section"><h2 class="section-title">${escapeHtml(sectionTitle)}</h2><div class="img-grid ${cols}">${cards}</div></section>`
  }

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 20px; background: #f4f4f5; color: #18181b; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; }
  .poster { width: 760px; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 14px; overflow: hidden; }
  .header { display: flex; justify-content: space-between; align-items: center; padding: 14px 22px; background: #fafafa; border-bottom: 1px solid #e4e4e7; }
  .badges { display: flex; gap: 8px; align-items: center; }
  .badge { font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 999px; }
  .badge-id { background: #18181b; color: #ffffff; }
  .badge-proj { background: #eff6ff; color: #1d4ed8; }
  .badge-mode { font-size: 12px; font-weight: 600; color: #059669; }
  .body { padding: 20px 22px 22px; }
  h1 { margin: 0 0 10px; font-size: 18px; line-height: 1.35; color: #09090b; }
  .headline { margin: 0 0 14px; padding: 11px 14px; background: #f8fafc; border-left: 3px solid #2563eb; border-radius: 6px; font-size: 13.5px; line-height: 1.55; color: #27272a; }
  .section { margin-top: 16px; }
  .section-title { margin: 0 0 8px; font-size: 12.5px; font-weight: 700; color: #52525b; letter-spacing: 0.02em; }
  ul.highlights { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.6; color: #3f3f46; }
  .img-grid { display: grid; gap: 10px; }
  .img-grid.grid-1 { grid-template-columns: 1fr; }
  .img-grid.grid-2 { grid-template-columns: 1fr 1fr; }
  .img-card { margin: 0; border: 1px solid #e4e4e7; border-radius: 8px; overflow: hidden; background: #fafafa; }
  .img-card img { width: 100%; max-height: 360px; object-fit: contain; display: block; background: #ffffff; }
  .img-card figcaption { padding: 6px 10px; font-size: 11.5px; color: #52525b; border-top: 1px solid #f4f4f5; }
  .footer { display: flex; justify-content: space-between; padding: 10px 22px; background: #fafafa; border-top: 1px solid #e4e4e7; font-size: 11.5px; color: #71717a; }
</style>
</head>
<body>
  <article class="poster">
    <header class="header">
      <div class="badges">
        <span class="badge badge-id">${escapeHtml(input.ticketId)}</span>
        ${input.projectName ? `<span class="badge badge-proj">${escapeHtml(input.projectName)}</span>` : ''}
      </div>
      <span class="badge-mode">${escapeHtml(modeLabel)}</span>
    </header>
    <div class="body">
      <h1>${escapeHtml(clampText(input.title, 120))}</h1>
      <p class="headline">${escapeHtml(clampText(input.headline, 240))}</p>
      ${highlights.length ? `<section class="section"><h2 class="section-title">核心要点</h2><ul class="highlights">${highlights.map(item => `<li>${escapeHtml(clampText(item, 120))}</li>`).join('')}</ul></section>` : ''}
      ${renderGallery('交付成果图', outputs)}
      ${renderGallery('工单发起图片', inputs)}
    </div>
    <footer class="footer">
      <span>${escapeHtml(input.ticketId)}</span>
      <span>SuperMesh</span>
    </footer>
  </article>
</body>
</html>`

  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null
  try {
    browser = await Promise.race([
      chromium.launch({ headless: true }),
      new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('chromium_launch_timeout')), timeoutMs)),
    ])
    const page = await browser.newPage({ viewport: { width: 800, height: 640 }, deviceScaleFactor: 2 })
    try {
      await page.setContent(html, { waitUntil: 'load', timeout: timeoutMs })
      const png = await page.screenshot({ fullPage: true, type: 'png', timeout: timeoutMs })
      await writeFile(outPngPath, png)
      return true
    }
    finally {
      await page.close().catch(() => undefined)
    }
  }
  catch {
    return false
  }
  finally {
    if (browser)
      await browser.close().catch(() => undefined)
  }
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
