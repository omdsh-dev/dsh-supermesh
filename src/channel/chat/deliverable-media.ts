import type { Buffer } from 'node:buffer'
import type {
  ChangeModuleAction,
  ChangeModuleItem,
  ChangeRadarDimension,
  DeliveryChangeOverview,
  DeliveryMetric,
  DeliveryPackage,
  VerificationBadge,
  VisualPlanStep,
  VisualPlanStepStatus,
} from '@/service/deliverable.types'
import { extname } from 'node:path'
import { deliverable } from '@/service/deliverable'

const UPLOADABLE_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif'])

export const CHANGE_MODULE_ACTION_LABELS: Record<ChangeModuleAction, string> = {
  added: '新增',
  modified: '调整',
  refactored: '重构',
  removed: '移除',
  fixed: '修复',
}

export const VISUAL_STEP_STATUS_LABELS: Record<VisualPlanStepStatus, string> = {
  pending: '待执行',
  active: '进行中',
  done: '已完成',
  risk: '需关注',
}

export async function readDeliverableAsset(
  id: string,
  fileName: string,
): Promise<{ bytes: Buffer, mimeType: string, fileName: string } | null> {
  const fromTicket = await deliverable.readArtifactFile(id, fileName).catch(() => null)
  if (fromTicket && fromTicket.bytes.byteLength > 0)
    return fromTicket
  const fromVisual = await deliverable.readVisualArtifactFile(id, fileName).catch(() => null)
  if (fromVisual && fromVisual.bytes.byteLength > 0)
    return fromVisual
  return null
}

export function isUploadableDeliverableImage(fileName: string): boolean {
  return UPLOADABLE_IMAGE_EXTS.has(extname(fileName.trim()).toLowerCase())
}

export function collectDeliverableImageFiles(
  pkg: DeliveryPackage | null | undefined,
  maxCount: number,
  options?: { includeExportedImage?: boolean },
): string[] {
  if (!pkg || maxCount <= 0)
    return []
  const result: string[] = []
  const seen = new Set<string>()
  const push = (fileName: string | undefined): void => {
    const trimmed = fileName?.trim()
    if (!trimmed || seen.has(trimmed) || !isUploadableDeliverableImage(trimmed))
      return
    seen.add(trimmed)
    result.push(trimmed)
  }

  for (const visual of pkg.visuals) {
    if (visual.kind === 'image') {
      push(visual.fileName)
    }
    else if (visual.kind === 'compare') {
      push(visual.beforeFileName)
      push(visual.afterFileName)
    }
    else if (visual.kind === 'mermaid') {
      push(visual.renderedFileName)
    }
  }

  if (options?.includeExportedImage !== false && result.length === 0 && pkg.exportedImage?.fileName)
    push(pkg.exportedImage.fileName)

  return result.slice(0, maxCount)
}

export function collectNonCardDeliverableImageFiles(
  pkg: DeliveryPackage | null | undefined,
  maxVisualCount = 2,
): string[] {
  if (!pkg)
    return []
  const result: string[] = []
  const seen = new Set<string>()
  const push = (fileName: string | undefined): void => {
    const trimmed = fileName?.trim()
    if (!trimmed || seen.has(trimmed) || !isUploadableDeliverableImage(trimmed))
      return
    seen.add(trimmed)
    result.push(trimmed)
  }

  if (pkg.exportedImage?.fileName)
    push(pkg.exportedImage.fileName)

  const visualFiles = collectDeliverableImageFiles(pkg, maxVisualCount, { includeExportedImage: false })
  for (const fileName of visualFiles)
    push(fileName)

  return result
}

export function collectDeliverablePdfFiles(pkg: DeliveryPackage | null | undefined): string[] {
  if (!pkg)
    return []
  const result: string[] = []
  const seen = new Set<string>()
  const push = (fileName: string | undefined): void => {
    const trimmed = fileName?.trim()
    if (!trimmed || seen.has(trimmed))
      return
    seen.add(trimmed)
    result.push(trimmed)
  }

  for (const artifact of pkg.artifacts) {
    if (!artifact.fileName?.trim())
      continue
    if (artifact.kind === 'pdf' || extname(artifact.fileName).toLowerCase() === '.pdf')
      push(artifact.fileName)
  }

  if (pkg.exportedPdf?.fileName && extname(pkg.exportedPdf.fileName).toLowerCase() === '.pdf')
    push(pkg.exportedPdf.fileName)

  return result
}

export function formatDeliveryMetricLine(metric: DeliveryMetric): string {
  const valuePart = metric.before ? `${metric.before} → ${metric.value}` : metric.value
  const deltaPart = metric.delta ? ` (${metric.delta})` : ''
  return `${metric.label}: ${valuePart}${deltaPart}`
}

export function formatChangeRadarLines(dimensions: readonly ChangeRadarDimension[]): string[] {
  return dimensions.map((dim) => {
    const prefix = dim.status === 'risk' ? '⚠ ' : dim.status === 'changed' ? '● ' : ''
    return `${prefix}${dim.label}：${dim.detail}`
  })
}

export function formatChangeModuleLines(modules: readonly ChangeModuleItem[]): string[] {
  return modules.map((mod) => {
    const actionLabel = CHANGE_MODULE_ACTION_LABELS[mod.action] ?? mod.action
    return `[${actionLabel}] ${mod.area} — ${mod.summary}`
  })
}

export function formatVerificationBadgesLine(verifications: readonly VerificationBadge[]): string | null {
  if (!verifications.length)
    return null
  return verifications.map((item) => {
    const icon = item.status === 'passed' ? '✓' : item.status === 'failed' ? '✕' : '○'
    return `${icon} ${item.name}${item.detail ? ` (${item.detail})` : ''}`
  }).join(' · ')
}

export function formatChangeOverviewLines(overview: DeliveryChangeOverview | null | undefined): string[] {
  if (!overview)
    return []
  const lines: string[] = []
  if (overview.dimensions.length) {
    lines.push('改动维度：')
    for (const line of formatChangeRadarLines(overview.dimensions))
      lines.push(`• ${line}`)
  }
  if (overview.modules.length) {
    if (lines.length > 0)
      lines.push('')
    lines.push('涉及模块：')
    for (const line of formatChangeModuleLines(overview.modules))
      lines.push(`• ${line}`)
  }
  const verifyLine = formatVerificationBadgesLine(overview.verifications)
  if (verifyLine) {
    if (lines.length > 0)
      lines.push('')
    lines.push(`验证情况：${verifyLine}`)
  }
  return lines
}

export function formatVisualPlanStepLines(steps: readonly VisualPlanStep[] | undefined): string[] {
  if (!steps?.length)
    return []
  return steps.map((step, index) => {
    const statusTag = step.status ? ` [${VISUAL_STEP_STATUS_LABELS[step.status] ?? step.status}]` : ''
    const detail = step.detail?.trim() ? ` — ${step.detail.trim()}` : ''
    return `${index + 1}. ${step.title}${statusTag}${detail}`
  })
}

export function formatVisualPackageSummaryLines(
  pkg: DeliveryPackage | null | undefined,
  options?: { omitHeadline?: boolean },
): string[] {
  if (!pkg)
    return []
  const lines: string[] = []
  if (!options?.omitHeadline && pkg.headline?.trim())
    lines.push(pkg.headline.trim())
  if (pkg.highlights.length) {
    if (lines.length > 0)
      lines.push('')
    lines.push('核心要点：')
    for (const item of pkg.highlights.slice(0, 6))
      lines.push(`• ${item}`)
  }
  const overviewLines = formatChangeOverviewLines(pkg.changeOverview)
  if (overviewLines.length) {
    if (lines.length > 0)
      lines.push('')
    lines.push(...overviewLines)
  }
  const stepLines = formatVisualPlanStepLines(pkg.steps)
  if (stepLines.length) {
    if (lines.length > 0)
      lines.push('')
    lines.push('执行步骤：', ...stepLines)
  }
  if (pkg.metrics.length) {
    if (lines.length > 0)
      lines.push('')
    lines.push('关键指标：')
    for (const metric of pkg.metrics)
      lines.push(`• ${formatDeliveryMetricLine(metric)}`)
  }
  const attachmentSummary = summarizeDeliverableAttachments(pkg)
  if (attachmentSummary) {
    if (lines.length > 0)
      lines.push('')
    lines.push(attachmentSummary)
  }
  return lines
}

export function summarizeDeliverableAttachments(pkg: DeliveryPackage | null | undefined): string | null {
  if (!pkg)
    return null
  const imageCount = collectDeliverableImageFiles(pkg, 24).length
  const otherArtifactCount = pkg.artifacts.filter(
    artifact => !(artifact.kind === 'pdf' || (artifact.fileName && extname(artifact.fileName).toLowerCase() === '.pdf')),
  ).length

  const parts: string[] = []
  if (imageCount > 0)
    parts.push(`${imageCount} 张成果图`)
  if (otherArtifactCount > 0)
    parts.push(`${otherArtifactCount} 份产物附件`)

  return parts.length > 0 ? `已附带 ${parts.join(' / ')}` : null
}
