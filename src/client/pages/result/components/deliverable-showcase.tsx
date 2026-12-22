import type { MarkdownLabels, TagTone } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResultResponse } from '@/client/apis/index.type'
import type {
  ChangeModuleAction,
  ChangeRadarStatus,
  DeliveryChangeOverview,
  VisualPlanStep,
  VisualPlanStepStatus,
} from '@/service/deliverable.types'
import {
  Button,
  IconCheckCircleOutlineRegular,
  IconChevronDownOutlineRegular,
  IconCloseOutlineRegular,
  IconCodeOutlineRegular,
  IconCopyOutlineRegular,
  IconDownloadOutlineRegular,
  IconEyeOutlineRegular,
  IconFullscreenOutlineRegular,
  IconRightUpOutlineRegular,
  IconWarningOutlineRegular,
  MarkdownText,
  Modal,
  SegmentedControl,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useId, useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'

export type ResultDeliverables = NonNullable<GetApiSupermeshTicketidResultResponse['deliverables']> & {
  steps?: VisualPlanStep[]
  changeOverview?: DeliveryChangeOverview
}
type DeliveryMetric = ResultDeliverables['metrics'][number]
type DeliveryVisual = ResultDeliverables['visuals'][number]
type DeliveryArtifact = ResultDeliverables['artifacts'][number]
type CompareVisual = Extract<DeliveryVisual, { kind: 'compare' }>
type ImageVisual = Extract<DeliveryVisual, { kind: 'image' }>
type MermaidVisual = Extract<DeliveryVisual, { kind: 'mermaid' }>
type CompareMode = 'slider' | 'side'

type LightboxState
  = | {
    kind: 'image'
    title: string
    caption?: string
    url: string
    fileName?: string
  }
  | {
    kind: 'compare'
    title: string
    caption?: string
    beforeLabel: string
    afterLabel: string
    beforeUrl: string
    afterUrl: string
    beforeFileName: string
    afterFileName: string
  }

const ARTIFACT_KIND_META: Record<DeliveryArtifact['kind'], {
  label: 'resultPageArtifactKindPdf' | 'resultPageArtifactKindReport' | 'resultPageArtifactKindHtml' | 'resultPageArtifactKindVideo' | 'resultPageArtifactKindFile' | 'resultPageArtifactKindUrl'
  tone: TagTone
}> = {
  pdf: { label: 'resultPageArtifactKindPdf', tone: 'danger' },
  report: { label: 'resultPageArtifactKindReport', tone: 'info' },
  html: { label: 'resultPageArtifactKindHtml', tone: 'warning' },
  video: { label: 'resultPageArtifactKindVideo', tone: 'success' },
  file: { label: 'resultPageArtifactKindFile', tone: 'neutral' },
  url: { label: 'resultPageArtifactKindUrl', tone: 'outline' },
}

const VIDEO_FILE_RE = /\.(?:mp4|webm|mov|m4v)(?:[?#].*)?$/i

export function isVideoArtifact(artifact: Pick<DeliveryArtifact, 'kind' | 'mimeType' | 'fileName' | 'url'>): boolean {
  if (artifact.kind === 'video')
    return true
  if (artifact.mimeType?.toLowerCase().startsWith('video/'))
    return true
  return VIDEO_FILE_RE.test(artifact.fileName || artifact.url || '')
}

const RADAR_STATUS_META: Record<ChangeRadarStatus, {
  label: 'resultPageRadarStatusChanged' | 'resultPageRadarStatusUnchanged' | 'resultPageRadarStatusRisk'
  tone: TagTone
  tileClass: string
  dotClass: string
}> = {
  changed: {
    label: 'resultPageRadarStatusChanged',
    tone: 'info',
    tileClass: 'border-(--dsw-alias-state-business-primary)/35 bg-(--dsw-alias-state-business-primary)/6',
    dotClass: 'bg-(--dsw-alias-state-business-primary)',
  },
  risk: {
    label: 'resultPageRadarStatusRisk',
    tone: 'warning',
    tileClass: 'border-(--dsw-alias-state-warn-primary)/45 bg-(--dsw-alias-state-warn-primary)/8',
    dotClass: 'bg-(--dsw-alias-state-warn-primary)',
  },
  unchanged: {
    label: 'resultPageRadarStatusUnchanged',
    tone: 'quiet',
    tileClass: 'border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)',
    dotClass: 'bg-(--dsw-alias-state-success-primary)/70',
  },
}

const MODULE_ACTION_META: Record<ChangeModuleAction, {
  label: 'resultPageModuleActionAdded' | 'resultPageModuleActionModified' | 'resultPageModuleActionRefactored' | 'resultPageModuleActionFixed' | 'resultPageModuleActionRemoved'
  tone: TagTone
}> = {
  added: { label: 'resultPageModuleActionAdded', tone: 'success' },
  modified: { label: 'resultPageModuleActionModified', tone: 'info' },
  refactored: { label: 'resultPageModuleActionRefactored', tone: 'neutral' },
  fixed: { label: 'resultPageModuleActionFixed', tone: 'warning' },
  removed: { label: 'resultPageModuleActionRemoved', tone: 'danger' },
}

const STEP_STATUS_META: Record<VisualPlanStepStatus, {
  label: 'resultPageStepStatusPending' | 'resultPageStepStatusActive' | 'resultPageStepStatusDone' | 'resultPageStepStatusRisk'
  tone: TagTone
  badgeClass: string
}> = {
  pending: {
    label: 'resultPageStepStatusPending',
    tone: 'quiet',
    badgeClass: 'border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/50 text-(--dsw-alias-label-secondary)',
  },
  active: {
    label: 'resultPageStepStatusActive',
    tone: 'info',
    badgeClass: 'border-(--dsw-alias-state-business-primary)/50 bg-(--dsw-alias-state-business-primary)/12 text-(--dsw-alias-state-business-primary)',
  },
  done: {
    label: 'resultPageStepStatusDone',
    tone: 'success',
    badgeClass: 'border-(--dsw-alias-state-success-primary)/40 bg-(--dsw-alias-state-success-primary)/10 text-(--dsw-alias-state-success-primary)',
  },
  risk: {
    label: 'resultPageStepStatusRisk',
    tone: 'warning',
    badgeClass: 'border-(--dsw-alias-state-warn-primary)/50 bg-(--dsw-alias-state-warn-primary)/12 text-(--dsw-alias-state-warn-primary)',
  },
}

function ChangeOverviewSection({ overview }: { overview: DeliveryChangeOverview }): ReactNode {
  const { t } = useTranslation()
  const hasDimensions = overview.dimensions.length > 0
  const hasModules = overview.modules.length > 0
  const hasVerifications = overview.verifications.length > 0
  if (!hasDimensions && !hasModules && !hasVerifications)
    return null

  return (
    <div
      className="flex flex-col gap-3.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/20 p-4"
      aria-label={t('resultPageChangeOverviewTitle')}
    >
      {hasDimensions && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">
              {t('resultPageChangeRadarTitle')}
            </span>
            {overview.autoGenerated && (
              <Tag tone="quiet" className="px-1.5! py-0! text-[10px]! leading-4!">
                {t('resultPageChangeAutoGenerated')}
              </Tag>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 @min-[480px]:grid-cols-2 @min-[820px]:grid-cols-3">
            {overview.dimensions.map((dim, index) => {
              const meta = RADAR_STATUS_META[dim.status]
              return (
                <div
                  key={`${index}:${dim.key}:${dim.label}`}
                  className={`flex flex-col gap-1 rounded-xl border px-3 py-2.5 ${meta.tileClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {dim.status === 'risk'
                        ? <IconWarningOutlineRegular size={13} className="shrink-0 text-(--dsw-alias-state-warn-primary)" />
                        : <span className={`size-1.5 shrink-0 rounded-full ${meta.dotClass}`} aria-hidden="true" />}
                      <span className="min-w-0 truncate text-xs font-medium text-(--dsw-alias-label-primary)" title={dim.label}>
                        {dim.label}
                      </span>
                    </div>
                    <Tag tone={meta.tone} className="shrink-0 px-1.5! py-0! text-[10px]! leading-4!">
                      {t(meta.label)}
                    </Tag>
                  </div>
                  <p className="m-0 truncate text-[11px] leading-4 text-(--dsw-alias-label-secondary)" title={dim.detail}>
                    {dim.detail}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {hasModules && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">
            {t('resultPageChangedModulesTitle')}
          </span>
          <ul className="m-0 flex list-none flex-col divide-y divide-(--dsw-alias-border-l3) overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-0">
            {overview.modules.map((mod, index) => {
              const meta = MODULE_ACTION_META[mod.action]
              return (
                <li
                  key={`${index}:${mod.area}`}
                  className="flex flex-wrap items-baseline gap-2 px-3 py-2 text-xs leading-5"
                >
                  <Tag tone={meta.tone} className="shrink-0 px-1.5! py-0! text-[10px]! leading-4!">
                    {t(meta.label)}
                  </Tag>
                  <span className="max-w-full min-w-0 font-semibold text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                    {mod.area}
                  </span>
                  <span className="min-w-0 flex-1 text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]">
                    {mod.summary}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {hasVerifications && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">
            {t('resultPageVerificationsTitle')}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {overview.verifications.map((item, index) => {
              const pillClass = item.status === 'passed'
                ? 'border-(--dsw-alias-state-success-primary)/30 bg-(--dsw-alias-state-success-primary)/6 text-(--dsw-alias-label-primary)'
                : item.status === 'failed'
                  ? 'border-(--dsw-alias-state-error-primary)/35 bg-(--dsw-alias-state-error-primary)/6 text-(--dsw-alias-state-error-primary)'
                  : 'border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) text-(--dsw-alias-label-secondary)'
              return (
                <span
                  key={`${index}:${item.name}`}
                  className={`inline-flex max-w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-lg border px-2.5 py-1 text-xs ${pillClass}`}
                  title={item.detail ? `${item.name} · ${item.detail}` : item.name}
                >
                  {item.status === 'passed'
                    ? <IconCheckCircleOutlineRegular size={12} className="shrink-0 text-(--dsw-alias-state-success-primary)" />
                    : item.status === 'failed'
                      ? <IconCloseOutlineRegular size={12} className="shrink-0 text-(--dsw-alias-state-error-primary)" />
                      : <span className="size-1.5 shrink-0 rounded-full bg-(--dsw-alias-label-tertiary)" aria-hidden="true" />}
                  <span className="min-w-0 max-w-64 truncate font-medium" title={item.name}>
                    {item.name}
                  </span>
                  {item.detail && (
                    <span className="min-w-0 max-w-56 truncate text-[11px] text-(--dsw-alias-label-tertiary)" title={item.detail}>
                      {`· ${item.detail}`}
                    </span>
                  )}
                </span>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function PlanStepsSection({ steps }: { steps: readonly VisualPlanStep[] }): ReactNode {
  const { t } = useTranslation()
  if (steps.length === 0)
    return null

  return (
    <div className="flex flex-col gap-2" aria-label={t('resultPagePlanStepsTitle')}>
      <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">
        {t('resultPagePlanStepsTitle')}
      </span>
      <ol className="m-0 flex list-none flex-col divide-y divide-(--dsw-alias-border-l3) overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-0">
        {steps.map((step, index) => {
          const status = step.status ?? 'pending'
          const meta = STEP_STATUS_META[status]
          return (
            <li key={`${index}:${step.title}`} className="flex items-start gap-2.5 px-3.5 py-2.5">
              <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border font-mono text-[11px] font-semibold tabular-nums ${meta.badgeClass}`}>
                {status === 'done'
                  ? <IconCheckCircleOutlineRegular size={12} />
                  : status === 'risk'
                    ? <IconWarningOutlineRegular size={12} />
                    : index + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] leading-5 font-medium text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                    {step.title}
                  </span>
                  {step.status && (
                    <Tag tone={meta.tone} className="px-1.5! py-0! text-[10px]! leading-4!">
                      {t(meta.label)}
                    </Tag>
                  )}
                </div>
                {step.detail && (
                  <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary) [overflow-wrap:anywhere]">
                    {step.detail}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function safeDeliverableUrl(url: string | undefined | null): string | null {
  if (!url)
    return null
  const trimmed = url.trim()
  if (trimmed.startsWith('/api/supermesh/') || /^https?:\/\//i.test(trimmed))
    return trimmed
  return null
}

function metricToneToTagTone(tone: DeliveryMetric['tone']): TagTone {
  if (tone === 'good')
    return 'success'
  if (tone === 'warn')
    return 'warning'
  return 'neutral'
}

function metricGridClass(count: number): string {
  if (count <= 1)
    return 'grid-cols-1'
  if (count === 2)
    return 'grid-cols-1 @min-[420px]:grid-cols-2'
  if (count === 3)
    return 'grid-cols-1 @min-[420px]:grid-cols-3'
  return 'grid-cols-1 @min-[420px]:grid-cols-2 @min-[820px]:grid-cols-4'
}

function CompareStage({
  beforeLabel,
  afterLabel,
  beforeUrl,
  afterUrl,
  mode,
  split,
  onSplitChange,
  large = false,
  onOpenLightbox,
}: {
  beforeLabel: string
  afterLabel: string
  beforeUrl: string
  afterUrl: string
  mode: CompareMode
  split: number
  onSplitChange: (next: number) => void
  large?: boolean
  onOpenLightbox?: () => void
}): ReactNode {
  const { t } = useTranslation()
  const sliderAria = t('resultPageCompareSliderAria', { before: beforeLabel, after: afterLabel })
  const imgMaxHeight = large ? 'max-h-[68vh]' : 'max-h-104'

  if (mode === 'side') {
    return (
      <div className="grid grid-cols-1 gap-px bg-(--dsw-alias-border-l3) @min-[540px]:grid-cols-2">
        <div className="flex flex-col bg-(--dsw-alias-bg-layer-1)">
          <div className="border-b border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/35 px-3 py-1.5 text-[11px] font-medium text-(--dsw-alias-label-secondary)">
            {beforeLabel}
          </div>
          {onOpenLightbox
            ? (
                <button
                  type="button"
                  onClick={onOpenLightbox}
                  className="flex flex-1 cursor-zoom-in items-center justify-center border-0 bg-(--dsw-alias-bg-layer-2)/15 p-2 outline-none"
                >
                  <img src={beforeUrl} alt={beforeLabel} loading="lazy" className={`block w-full object-contain ${imgMaxHeight}`} />
                </button>
              )
            : (
                <div className="flex flex-1 items-center justify-center bg-(--dsw-alias-bg-layer-2)/15 p-2">
                  <img src={beforeUrl} alt={beforeLabel} className={`block w-full object-contain ${imgMaxHeight}`} />
                </div>
              )}
        </div>
        <div className="flex flex-col bg-(--dsw-alias-bg-layer-1)">
          <div className="border-b border-(--dsw-alias-border-l3) bg-(--dsw-alias-state-business-primary)/8 px-3 py-1.5 text-[11px] font-medium text-(--dsw-alias-state-business-primary)">
            {afterLabel}
          </div>
          {onOpenLightbox
            ? (
                <button
                  type="button"
                  onClick={onOpenLightbox}
                  className="flex flex-1 cursor-zoom-in items-center justify-center border-0 bg-(--dsw-alias-bg-layer-2)/15 p-2 outline-none"
                >
                  <img src={afterUrl} alt={afterLabel} loading="lazy" className={`block w-full object-contain ${imgMaxHeight}`} />
                </button>
              )
            : (
                <div className="flex flex-1 items-center justify-center bg-(--dsw-alias-bg-layer-2)/15 p-2">
                  <img src={afterUrl} alt={afterLabel} className={`block w-full object-contain ${imgMaxHeight}`} />
                </div>
              )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      <div className="relative overflow-hidden bg-(--dsw-alias-bg-layer-2)/20 select-none">
        <img
          src={afterUrl}
          alt={afterLabel}
          draggable={false}
          className={`block w-full object-contain ${imgMaxHeight}`}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        >
          <img
            src={beforeUrl}
            alt={beforeLabel}
            draggable={false}
            className="h-full w-full object-contain"
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-px bg-(--dsw-alias-state-business-primary)"
          style={{ left: `${split}%` }}
        >
          <span className="absolute top-1/2 left-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-bg-layer-1) text-[11px] font-semibold text-(--dsw-alias-state-business-primary)">
            ↔
          </span>
        </div>
        <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)/92 px-2 py-0.5 text-[11px] font-medium text-(--dsw-alias-label-primary)">
          {beforeLabel}
        </span>
        <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-md border border-(--dsw-alias-state-business-primary)/40 bg-(--dsw-alias-bg-layer-1)/92 px-2 py-0.5 text-[11px] font-medium text-(--dsw-alias-state-business-primary)">
          {afterLabel}
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={split}
          aria-label={sliderAria}
          onChange={event => onSplitChange(Number(event.currentTarget.value))}
          className="absolute inset-0 m-0 h-full w-full cursor-ew-resize opacity-0"
        />
      </div>
      <div className="flex items-center gap-2.5 border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/35 px-3.5 py-2 text-[11px] text-(--dsw-alias-label-secondary)">
        <span className="shrink-0 font-medium">{beforeLabel}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={split}
          aria-label={sliderAria}
          onChange={event => onSplitChange(Number(event.currentTarget.value))}
          className="h-1.5 min-w-0 flex-1 cursor-pointer accent-(--dsw-alias-state-business-primary)"
        />
        <span className="shrink-0 font-medium text-(--dsw-alias-state-business-primary)">{afterLabel}</span>
        <span className="w-8 shrink-0 text-right font-mono tabular-nums text-(--dsw-alias-label-tertiary)">
          {`${split}%`}
        </span>
      </div>
    </div>
  )
}

function ImageVisualCard({
  visual,
  onZoom,
}: {
  visual: ImageVisual
  onZoom: (item: LightboxState) => void
}): ReactNode {
  const { t } = useTranslation()
  const url = safeDeliverableUrl(visual.url)
  if (!url)
    return null

  return (
    <figure className="m-0 flex flex-col overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
      <div className="flex items-center justify-between gap-2 border-b border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/35 px-3.5 py-2">
        <span className="min-w-0 truncate text-xs font-medium text-(--dsw-alias-label-primary)" title={visual.title}>
          {visual.title}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            icon={<IconFullscreenOutlineRegular size={13} />}
            onClick={() => onZoom({
              kind: 'image',
              title: visual.title,
              caption: visual.caption,
              url,
              fileName: visual.fileName,
            })}
          >
            {t('resultPageZoomImage')}
          </Button>
          <a
            href={url}
            download={visual.fileName || true}
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-(--dsw-alias-label-secondary) no-underline transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary)"
            title={t('resultPageDownloadOriginal')}
          >
            <IconDownloadOutlineRegular size={13} />
          </a>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onZoom({
          kind: 'image',
          title: visual.title,
          caption: visual.caption,
          url,
          fileName: visual.fileName,
        })}
        className="flex flex-1 cursor-zoom-in items-center justify-center border-0 bg-(--dsw-alias-bg-layer-2)/15 p-2 outline-none"
      >
        <img
          src={url}
          alt={visual.title}
          loading="lazy"
          className="block max-h-96 w-full object-contain"
        />
      </button>
      {visual.caption && (
        <figcaption className="border-t border-(--dsw-alias-border-l3) px-3.5 py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">
          {visual.caption}
        </figcaption>
      )}
    </figure>
  )
}

function CompareVisualCard({
  visual,
  onZoom,
}: {
  visual: CompareVisual
  onZoom: (item: LightboxState) => void
}): ReactNode {
  const { t } = useTranslation()
  const controlId = useId()
  const [mode, setMode] = useState<CompareMode>('slider')
  const [split, setSplit] = useState(50)

  const beforeUrl = safeDeliverableUrl(visual.beforeUrl)
  const afterUrl = safeDeliverableUrl(visual.afterUrl)
  if (!beforeUrl || !afterUrl)
    return null

  const openCompareLightbox = (): void => {
    onZoom({
      kind: 'compare',
      title: visual.title,
      caption: visual.caption,
      beforeLabel: visual.beforeLabel,
      afterLabel: visual.afterLabel,
      beforeUrl,
      afterUrl,
      beforeFileName: visual.beforeFileName,
      afterFileName: visual.afterFileName,
    })
  }

  return (
    <figure className="m-0 flex flex-col overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) @min-[720px]:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/35 px-3.5 py-2">
        <span className="min-w-0 truncate text-xs font-medium text-(--dsw-alias-label-primary)" title={visual.title}>
          {visual.title}
        </span>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <SegmentedControl
            id={`${controlId}-compare-mode`}
            label={visual.title}
            value={mode}
            onChange={value => setMode(value as CompareMode)}
            options={[
              { value: 'slider', label: t('resultPageCompareModeSlider') },
              { value: 'side', label: t('resultPageCompareModeSide') },
            ]}
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            icon={<IconFullscreenOutlineRegular size={13} />}
            onClick={openCompareLightbox}
          >
            {t('resultPageZoomImage')}
          </Button>
        </div>
      </div>

      <CompareStage
        beforeLabel={visual.beforeLabel}
        afterLabel={visual.afterLabel}
        beforeUrl={beforeUrl}
        afterUrl={afterUrl}
        mode={mode}
        split={split}
        onSplitChange={setSplit}
        onOpenLightbox={openCompareLightbox}
      />

      {visual.caption && (
        <figcaption className="border-t border-(--dsw-alias-border-l3) px-3.5 py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">
          {visual.caption}
        </figcaption>
      )}
    </figure>
  )
}

function MermaidVisualCard({
  visual,
  onZoom,
}: {
  visual: MermaidVisual
  onZoom: (item: LightboxState) => void
}): ReactNode {
  const { t } = useTranslation()
  const renderedUrl = safeDeliverableUrl(visual.renderedUrl)
  const [showSource, setShowSource] = useState(!renderedUrl)
  const [copied, setCopied] = useState(false)

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(visual.diagram)
      setCopied(true)
      window.setTimeout(setCopied, 1800, false)
    }
    catch {
      setCopied(false)
    }
  }

  return (
    <figure className="m-0 flex flex-col overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) @min-[720px]:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/35 px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Tag tone="info" className="px-1.5! py-0! text-[10px]! leading-4!">Mermaid</Tag>
          <span className="min-w-0 truncate text-xs font-medium text-(--dsw-alias-label-primary)" title={visual.title}>
            {visual.title}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {renderedUrl && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              icon={showSource ? <IconEyeOutlineRegular size={13} /> : <IconCodeOutlineRegular size={13} />}
              onClick={() => setShowSource(current => !current)}
            >
              {t(showSource ? 'resultPageMermaidShowDiagram' : 'resultPageMermaidShowSource')}
            </Button>
          )}
          {renderedUrl && !showSource && (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                icon={<IconFullscreenOutlineRegular size={13} />}
                onClick={() => onZoom({
                  kind: 'image',
                  title: visual.title,
                  caption: visual.caption,
                  url: renderedUrl,
                  fileName: visual.renderedFileName,
                })}
              >
                {t('resultPageZoomImage')}
              </Button>
              <a
                href={renderedUrl}
                download={visual.renderedFileName || true}
                className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs text-(--dsw-alias-label-secondary) no-underline transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary)"
                title={t('resultPageDownloadOriginal')}
              >
                <IconDownloadOutlineRegular size={13} />
              </a>
            </>
          )}
          {(!renderedUrl || showSource) && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              icon={<IconCopyOutlineRegular size={13} />}
              onClick={() => void handleCopy()}
            >
              {t(copied ? 'resultPageMermaidCopied' : 'resultPageMermaidCopy')}
            </Button>
          )}
        </div>
      </div>

      {renderedUrl && !showSource
        ? (
            <button
              type="button"
              onClick={() => onZoom({
                kind: 'image',
                title: visual.title,
                caption: visual.caption,
                url: renderedUrl,
                fileName: visual.renderedFileName,
              })}
              className="flex cursor-zoom-in items-center justify-center border-0 bg-(--dsw-alias-bg-layer-2)/15 p-3 outline-none"
            >
              <img
                src={renderedUrl}
                alt={visual.title}
                loading="lazy"
                className="block max-h-104 w-full object-contain"
              />
            </button>
          )
        : (
            <pre className="m-0 max-h-96 overflow-auto bg-(--dsw-alias-bg-layer-2)/30 p-3.5 font-mono text-xs leading-5 text-(--dsw-alias-label-primary)">
              <code>{visual.diagram}</code>
            </pre>
          )}

      {visual.caption && (
        <figcaption className="border-t border-(--dsw-alias-border-l3) px-3.5 py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">
          {visual.caption}
        </figcaption>
      )}
    </figure>
  )
}

function ArtifactCard({
  artifact,
  markdownLabels,
}: {
  artifact: DeliveryArtifact
  markdownLabels: MarkdownLabels
}): ReactNode {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const meta = ARTIFACT_KIND_META[artifact.kind]
  const href = safeDeliverableUrl(artifact.url)
  const isVideo = isVideoArtifact(artifact)
  const previewText = artifact.previewText?.trim() ?? ''
  const canOpenTab = Boolean(href && (artifact.kind === 'url' || artifact.kind === 'pdf' || artifact.kind === 'html' || isVideo))
  const canDownload = Boolean(href && artifact.kind !== 'url')

  return (
    <li className="overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Tag tone={meta.tone} className="shrink-0 px-1.5! py-0! text-[10px]! leading-4!">
            {t(meta.label)}
          </Tag>
          <span className="min-w-0 truncate text-[13px] font-medium text-(--dsw-alias-label-primary)" title={artifact.title}>
            {artifact.title}
          </span>
          {artifact.fileName && artifact.fileName !== artifact.title && (
            <span className="hidden truncate font-mono text-[11px] text-(--dsw-alias-label-tertiary) @min-[720px]:inline" title={artifact.fileName}>
              {artifact.fileName}
            </span>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {previewText && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              icon={<IconEyeOutlineRegular size={13} />}
              onClick={() => setExpanded(current => !current)}
            >
              {t(expanded ? 'resultPageArtifactHideInline' : 'resultPageArtifactReadInline')}
            </Button>
          )}
          {canOpenTab && href && (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 text-xs font-medium text-(--dsw-alias-label-primary) no-underline transition-colors hover:bg-(--dsw-alias-interactive-bg-hover)"
            >
              <span>{t('resultPageArtifactOpenNewTab')}</span>
              <IconRightUpOutlineRegular size={12} />
            </a>
          )}
          {canDownload && href && (
            <a
              href={href}
              download={artifact.fileName || true}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-2.5 text-xs font-medium text-(--dsw-alias-label-primary) no-underline transition-colors hover:bg-(--dsw-alias-interactive-bg-hover)"
            >
              <IconDownloadOutlineRegular size={12} />
              <span>{t('resultPageArtifactDownload')}</span>
            </a>
          )}
        </div>
      </div>

      {isVideo && href && (
        <div className="border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/20 p-3">
          <div className="overflow-hidden rounded-lg border border-(--dsw-alias-border-l3) bg-black/85">
            <video
              controls
              playsInline
              preload="metadata"
              src={href}
              aria-label={artifact.title}
              className="block max-h-[480px] w-full object-contain"
            />
          </div>
        </div>
      )}

      {expanded && previewText && (
        <div className="max-h-120 overflow-auto border-t border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/25 p-4 text-[13px] leading-6 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
          <MarkdownText text={previewText} labels={markdownLabels} />
        </div>
      )}
    </li>
  )
}

export function DeliverableShowcase({
  deliverables,
  summaryMarkdown,
  markdownLabels,
  exporting,
  onExport,
}: {
  deliverables: ResultDeliverables | null
  summaryMarkdown: string
  markdownLabels: MarkdownLabels
  exporting: boolean
  onExport: () => void
}): ReactNode {
  const { t } = useTranslation()
  const lightboxControlId = useId()
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const [lightboxCompareMode, setLightboxCompareMode] = useState<CompareMode>('slider')
  const [lightboxSplit, setLightboxSplit] = useState(50)

  const exportedImageUrl = safeDeliverableUrl(deliverables?.exportedImage?.url)

  const headline = deliverables?.headline.trim() ?? ''
  const highlights = (deliverables?.highlights ?? []).map(point => point.trim()).filter(Boolean)
  const steps = (deliverables?.steps ?? []).filter(step => step.title.trim())
  const metrics = (deliverables?.metrics ?? []).filter(metric => metric.label.trim() && metric.value.trim())
  const visuals = (deliverables?.visuals ?? []).filter((visual) => {
    if (visual.kind === 'image')
      return Boolean(safeDeliverableUrl(visual.url))
    if (visual.kind === 'compare')
      return Boolean(safeDeliverableUrl(visual.beforeUrl) && safeDeliverableUrl(visual.afterUrl))
    return Boolean(visual.diagram.trim())
  })
  const artifacts = deliverables?.artifacts ?? []
  const showCollapsibleSummary = Boolean(
    deliverables && summaryMarkdown && summaryMarkdown.trim() !== headline,
  )
  const hasSummaryBlock = Boolean(headline || highlights.length > 0 || showCollapsibleSummary)
  const hasOverview = Boolean(
    deliverables?.changeOverview
    && (
      deliverables.changeOverview.dimensions.length > 0
      || deliverables.changeOverview.modules.length > 0
      || deliverables.changeOverview.verifications.length > 0
    ),
  )
  const hasAnyDeliverableContent = hasSummaryBlock || hasOverview || steps.length > 0 || metrics.length > 0 || visuals.length > 0 || artifacts.length > 0

  const openLightbox = (item: LightboxState): void => {
    setLightboxCompareMode('slider')
    setLightboxSplit(50)
    setLightbox(item)
  }

  return (
    <section
      className="flex flex-col gap-5 rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-5"
      aria-label={t('resultPageDeliverablesTitle')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-(--dsw-alias-border-l3) pb-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="m-0 text-sm font-semibold text-(--dsw-alias-label-primary)">
            {t('resultPageDeliverablesTitle')}
          </h3>
          {visuals.length > 0 && (
            <Tag tone="info">{t('resultPageVisualsCount', { count: visuals.length })}</Tag>
          )}
          {artifacts.length > 0 && (
            <Tag tone="neutral">{t('resultPageArtifactsCount', { count: artifacts.length })}</Tag>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {exportedImageUrl && (
            <a
              href={exportedImageUrl}
              download={deliverables?.exportedImage?.fileName || true}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/45 px-2.5 text-xs font-medium text-(--dsw-alias-label-primary) no-underline transition-colors hover:bg-(--dsw-alias-interactive-bg-hover)"
            >
              <IconDownloadOutlineRegular size={13} />
              <span>{t('resultPageDownloadImage')}</span>
            </a>
          )}
          <Button
            type="button"
            size="sm"
            variant={exportedImageUrl ? 'ghost' : 'outline'}
            disabled={exporting}
            icon={<IconDownloadOutlineRegular size={13} />}
            onClick={onExport}
          >
            {t(exporting ? 'resultPageExporting' : (exportedImageUrl ? 'resultPageReExportButton' : 'resultPageExportButton'))}
          </Button>
        </div>
      </div>

      {deliverables
        ? hasSummaryBlock
          ? (
              <div className="flex flex-col gap-3">
                {headline && (
                  <p className="m-0 text-[15px] leading-6 font-semibold text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                    {headline}
                  </p>
                )}

                {highlights.length > 0 && (
                  <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={t('resultPageHighlightsTitle')}>
                    {highlights.map((point, index) => (
                      <li key={`${index}:${point}`} className="flex items-start gap-2 text-[13px] leading-5 text-(--dsw-alias-label-primary)">
                        <IconCheckCircleOutlineRegular
                          size={15}
                          className="mt-0.5 shrink-0 text-(--dsw-alias-state-success-primary)"
                        />
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{point}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {showCollapsibleSummary && (
                  <details className="group rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/30 px-3.5 py-2.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium text-(--dsw-alias-label-secondary) [&::-webkit-details-marker]:hidden">
                      <span>{t('resultPageFullSummaryToggle')}</span>
                      <IconChevronDownOutlineRegular size={14} className="shrink-0 text-(--dsw-alias-label-tertiary) transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-2.5 border-t border-(--dsw-alias-border-l3) pt-2.5 text-[13px] leading-6 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                      <MarkdownText text={summaryMarkdown} labels={markdownLabels} />
                    </div>
                  </details>
                )}
              </div>
            )
          : !hasAnyDeliverableContent
              ? (
                  <p className="m-0 text-xs text-(--dsw-alias-label-tertiary)">
                    {t('resultPageSummaryEmpty')}
                  </p>
                )
              : null
        : summaryMarkdown
          ? (
              <div className="min-w-0 text-[13px] leading-6 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                <MarkdownText text={summaryMarkdown} labels={markdownLabels} />
              </div>
            )
          : (
              <p className="m-0 text-xs text-(--dsw-alias-label-tertiary)">
                {t('resultPageSummaryEmpty')}
              </p>
            )}

      {deliverables?.changeOverview && hasOverview && (
        <ChangeOverviewSection overview={deliverables.changeOverview} />
      )}

      {steps.length > 0 && (
        <PlanStepsSection steps={steps} />
      )}

      {metrics.length > 0 && (
        <div className="flex flex-col gap-2" aria-label={t('resultPageMetricsTitle')}>
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">
            {t('resultPageMetricsTitle')}
          </span>
          <div className={`grid gap-2.5 ${metricGridClass(metrics.length)}`}>
            {metrics.map((metric, index) => (
              <div
                key={`${index}:${metric.label}`}
                className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/35 px-3.5 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-[11px] font-medium text-(--dsw-alias-label-secondary)" title={metric.label}>
                    {metric.label}
                  </span>
                  {metric.delta && (
                    <Tag tone={metricToneToTagTone(metric.tone)} className="shrink-0 px-1.5! py-0! text-[10px]! leading-4!">
                      {metric.delta}
                    </Tag>
                  )}
                </div>
                <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums">
                  {metric.before && (
                    <>
                      <span className="text-xs text-(--dsw-alias-label-tertiary) line-through">{metric.before}</span>
                      <span className="text-xs text-(--dsw-alias-label-tertiary)">→</span>
                    </>
                  )}
                  <span className="text-[16px] leading-6 font-semibold text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                    {metric.value}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {visuals.length > 0 && (
        <div className="flex flex-col gap-2.5" aria-label={t('resultPageVisualsTitle')}>
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">
            {t('resultPageVisualsTitle')}
          </span>
          <div className={`grid grid-cols-1 gap-3 ${visuals.length > 1 ? '@min-[720px]:grid-cols-2' : ''}`}>
            {visuals.map((visual) => {
              if (visual.kind === 'image')
                return <ImageVisualCard key={visual.id} visual={visual} onZoom={openLightbox} />
              if (visual.kind === 'compare')
                return <CompareVisualCard key={visual.id} visual={visual} onZoom={openLightbox} />
              return <MermaidVisualCard key={visual.id} visual={visual} onZoom={openLightbox} />
            })}
          </div>
        </div>
      )}

      {artifacts.length > 0 && (
        <div className="flex flex-col gap-2" aria-label={t('resultPageArtifactsTitle')}>
          <span className="text-xs font-medium text-(--dsw-alias-label-secondary)">
            {t('resultPageArtifactsTitle')}
          </span>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {artifacts.map(artifact => (
              <ArtifactCard key={artifact.id} artifact={artifact} markdownLabels={markdownLabels} />
            ))}
          </ul>
        </div>
      )}

      <Modal
        open={Boolean(lightbox)}
        onClose={() => setLightbox(null)}
        title={lightbox?.title ?? ''}
        description={lightbox?.caption}
        closeLabel={t('resultPageCloseLightbox')}
        className="w-[min(92vw,1080px)]! max-w-5xl!"
        footer={lightbox && (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {lightbox.kind === 'image' && (
                <a
                  href={lightbox.url}
                  download={lightbox.fileName || true}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-3 text-xs font-medium text-(--dsw-alias-label-primary) no-underline transition-colors hover:bg-(--dsw-alias-interactive-bg-hover)"
                >
                  <IconDownloadOutlineRegular size={13} />
                  <span>{t('resultPageDownloadOriginal')}</span>
                </a>
              )}
              {lightbox.kind === 'compare' && (
                <>
                  <SegmentedControl
                    id={`${lightboxControlId}-mode`}
                    label={lightbox.title}
                    value={lightboxCompareMode}
                    onChange={value => setLightboxCompareMode(value as CompareMode)}
                    options={[
                      { value: 'slider', label: t('resultPageCompareModeSlider') },
                      { value: 'side', label: t('resultPageCompareModeSide') },
                    ]}
                  />
                  <a
                    href={lightbox.beforeUrl}
                    download={lightbox.beforeFileName || true}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) px-2.5 text-xs text-(--dsw-alias-label-secondary) no-underline hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary)"
                  >
                    <IconDownloadOutlineRegular size={12} />
                    <span>{lightbox.beforeLabel}</span>
                  </a>
                  <a
                    href={lightbox.afterUrl}
                    download={lightbox.afterFileName || true}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-(--dsw-alias-border-l3) px-2.5 text-xs text-(--dsw-alias-label-secondary) no-underline hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary)"
                  >
                    <IconDownloadOutlineRegular size={12} />
                    <span>{lightbox.afterLabel}</span>
                  </a>
                </>
              )}
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => setLightbox(null)}>
              {t('resultPageCloseLightbox')}
            </Button>
          </div>
        )}
      >
        {lightbox?.kind === 'image' && (
          <div className="flex items-center justify-center">
            <img
              src={lightbox.url}
              alt={lightbox.title}
              className="block max-h-[72vh] max-w-full rounded-xl object-contain"
            />
          </div>
        )}
        {lightbox?.kind === 'compare' && (
          <div className="overflow-hidden rounded-xl border border-(--dsw-alias-border-l3)">
            <CompareStage
              beforeLabel={lightbox.beforeLabel}
              afterLabel={lightbox.afterLabel}
              beforeUrl={lightbox.beforeUrl}
              afterUrl={lightbox.afterUrl}
              mode={lightboxCompareMode}
              split={lightboxSplit}
              onSplitChange={setLightboxSplit}
              large
            />
          </div>
        )}
      </Modal>
    </section>
  )
}
