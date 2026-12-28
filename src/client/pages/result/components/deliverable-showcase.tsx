import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResultResponse } from '@/client/apis/index.type'
import {
  Button,
  IconCodeOutlineRegular,
  IconCopyOutlineRegular,
  IconDownloadOutlineRegular,
  IconEyeOutlineRegular,
  IconFullscreenOutlineRegular,
  MarkdownText,
  Modal,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'
import { CodePreview } from '@/client/pages/result/components/code-preview'
import { Section } from '@/client/pages/ticket/detail/components/section'

type ResultDeliverables = NonNullable<GetApiSupermeshTicketidResultResponse['deliverables']>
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
    mode: CompareMode
    split: number
    onSplitChange: (next: number) => void
  }

const ARTIFACT_LABELS = {
  pdf: 'resultPageArtifactKindPdf',
  report: 'resultPageArtifactKindReport',
  html: 'resultPageArtifactKindHtml',
  video: 'resultPageArtifactKindVideo',
  file: null,
  url: null,
} as const

const VIDEO_FILE_RE = /\.(?:mp4|webm|mov|m4v)(?:[?#].*)?$/i
const CODE_FILE_RE = /\.(?:diff|patch|json|yaml|yml|ts|tsx|js|jsx|mjs|cjs|py|go|rs|sql|sh|bash|zsh|css|scss|less|html|htm|xml|svg|csv|tsv|toml|ini|env|conf|cfg|log|mmd|c|cc|cpp|h|hpp|java|kt|rb|php|swift|vue|svelte|graphql|gql|prisma)$/i
const DOT_ENV_FILE_RE = /(?:^|[/\\])\.env(?:\.[^/?#\\]+)?$/i
const CODE_MIME_TYPES = new Set([
  'text/csv',
  'text/tab-separated-values',
  'text/css',
  'text/html',
  'text/xml',
  'text/javascript',
  'text/typescript',
  'text/yaml',
  'text/x-yaml',
  'text/x-diff',
  'text/x-patch',
  'text/x-python',
  'text/x-shellscript',
  'text/x-sh',
  'text/x-sql',
  'application/json',
  'application/xml',
  'application/yaml',
  'application/x-yaml',
  'application/toml',
  'application/javascript',
  'application/typescript',
  'application/sql',
  'application/x-sh',
])

export function isCodePreviewArtifact(artifact: Pick<DeliveryArtifact, 'kind' | 'mimeType' | 'fileName'>): boolean {
  if (String(artifact.kind) === 'code' || artifact.kind === 'html')
    return true
  const fileName = (artifact.fileName ?? '').trim().replace(/[?#].*$/, '')
  if (fileName && (CODE_FILE_RE.test(fileName) || DOT_ENV_FILE_RE.test(fileName)))
    return true
  const mimeType = artifact.mimeType?.split(';', 1)[0]?.trim().toLowerCase() ?? ''
  if (!mimeType || mimeType === 'text/markdown' || mimeType === 'text/x-markdown')
    return false
  return CODE_MIME_TYPES.has(mimeType) || mimeType.endsWith('+json') || mimeType.endsWith('+xml')
}

export function isVideoArtifact(artifact: Pick<DeliveryArtifact, 'kind' | 'mimeType' | 'fileName' | 'url'>): boolean {
  if (artifact.kind === 'video')
    return true
  if (artifact.mimeType?.toLowerCase().startsWith('video/'))
    return true
  return VIDEO_FILE_RE.test(artifact.fileName || artifact.url || '')
}

function safeDeliverableUrl(url: string | undefined | null): string | null {
  if (!url)
    return null
  const trimmed = url.trim()
  if (trimmed.startsWith('/api/supermesh/') || /^https?:\/\//i.test(trimmed))
    return trimmed
  return null
}

type ImagePreview = Extract<LightboxState, { kind: 'image' }>

function ImageActions({ image, onZoom }: { image: ImagePreview, onZoom?: (image: ImagePreview) => void }): ReactNode {
  const { t } = useTranslation()
  return (
    <span className="flex shrink-0 items-center gap-1">
      {onZoom && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          icon={<IconFullscreenOutlineRegular size={13} />}
          aria-label={`${t('resultPageZoomImage')} · ${image.title}`}
          title={t('resultPageZoomImage')}
          onClick={() => onZoom(image)}
        >
          <span className="hidden @min-[560px]:inline">{t('resultPageZoomImage')}</span>
        </Button>
      )}
      <a
        href={image.url}
        download={image.fileName || true}
        aria-label={`${t('resultPageDownloadOriginal')} · ${image.title}`}
        className="inline-flex h-7 items-center rounded-lg px-2 text-xs text-(--dsw-alias-label-secondary) no-underline transition-colors hover:bg-(--dsw-alias-interactive-bg-hover) hover:text-(--dsw-alias-label-primary)"
        title={t('resultPageDownloadOriginal')}
      >
        <IconDownloadOutlineRegular size={13} />
      </a>
    </span>
  )
}

function CompareStage({ visual, split, onSplitChange, mode, onZoom }: {
  visual: Pick<CompareVisual, 'beforeLabel' | 'afterLabel' | 'beforeUrl' | 'afterUrl' | 'beforeFileName' | 'afterFileName'>
  split: number
  onSplitChange: (next: number) => void
  mode: CompareMode
  onZoom?: (image: ImagePreview) => void
}): ReactNode {
  const { t } = useTranslation()
  const { beforeLabel, afterLabel, beforeUrl, afterUrl } = visual
  const sides: ImagePreview[] = [
    { kind: 'image', url: beforeUrl, title: beforeLabel, fileName: visual.beforeFileName },
    { kind: 'image', url: afterUrl, title: afterLabel, fileName: visual.afterFileName },
  ]
  const caption = (side: ImagePreview) => (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{side.title}</span>
      <ImageActions image={side} onZoom={onZoom} />
    </div>
  )
  if (mode === 'side') {
    return (
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {sides.map((side, index) => (
          <figure key={index} className="row-span-2 m-0 grid min-w-0 grid-rows-subgrid">
            <figcaption>{caption(side)}</figcaption>
            {onZoom
              ? <button type="button" onClick={() => onZoom(side)} className="flex min-w-0 cursor-pointer items-center rounded-lg border-0 bg-(--dsw-alias-card-fill) p-0"><img src={side.url} alt={side.title} className="max-h-96 w-full rounded-lg object-contain" /></button>
              : <img src={side.url} alt={side.title} className="max-h-[60vh] w-full flex-1 rounded-lg object-contain" />}
          </figure>
        ))}
      </div>
    )
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="grid min-w-0 grid-cols-2 gap-3">
        {sides.map((side, index) => <div key={index}>{caption(side)}</div>)}
      </div>
      <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-lg bg-(--dsw-alias-card-fill) select-none focus-within:ring-2 focus-within:ring-(--dsw-alias-state-business-primary)">
        <img src={afterUrl} alt={afterLabel} draggable={false} className={onZoom ? 'block max-h-96 max-w-full' : 'block max-h-[60vh] max-w-full'} />
        <img src={beforeUrl} alt={beforeLabel} draggable={false} style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} className="pointer-events-none absolute inset-0 h-full w-full bg-(--dsw-alias-bg-layer-1) object-contain" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-(--dsw-alias-label-primary) shadow-[0_0_2px_white]" style={{ left: `${split}%` }} />
        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) text-sm text-(--dsw-alias-label-primary) shadow-sm" style={{ left: `clamp(14px, ${split}%, 100% - 14px)` }}>↔</span>
        <input
          type="range"
          min={0}
          max={100}
          value={split}
          aria-label={t('resultPageCompareSliderAria', { before: beforeLabel, after: afterLabel })}
          aria-valuetext={`${beforeLabel} ${split}%, ${afterLabel} ${100 - split}%`}
          onChange={event => onSplitChange(Number(event.currentTarget.value))}
          className="absolute inset-0 m-0 h-full w-full cursor-ew-resize touch-pan-y opacity-0"
        />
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
  const url = safeDeliverableUrl(visual.url)
  if (!url)
    return null
  const image: ImagePreview = { kind: 'image', title: visual.title, caption: visual.caption, url, fileName: visual.fileName }

  return (
    <figure className="m-0 flex flex-col min-w-0 overflow-hidden">
      <div className="flex items-center justify-between gap-2 py-2">
        <span className="min-w-0 text-[13px] font-medium text-(--dsw-alias-label-primary)" title={visual.title}>
          {visual.title}
        </span>
        <ImageActions image={image} onZoom={onZoom} />
      </div>
      <button
        type="button"
        onClick={() => onZoom(image)}
        className="flex flex-1 cursor-pointer items-center justify-center border-0 bg-(--dsw-alias-bg-layer-2)/15 p-2 outline-none"
      >
        <img
          src={url}
          alt={visual.title}
          loading="lazy"
          className="block max-h-96 w-full object-contain"
        />
      </button>
      {visual.caption && (
        <figcaption className="py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">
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
  const [split, setSplit] = useState(50)
  const [mode, setMode] = useState<CompareMode>('side')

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
      mode,
      split,
      onSplitChange: setSplit,
    })
  }

  return (
    <figure className="col-span-full m-0 flex min-w-0 flex-col gap-2">
      <figcaption className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-[1_1_15rem] text-[13px] leading-5 [overflow-wrap:anywhere]">
          <span className="font-medium">{visual.title}</span>
          {visual.caption && <p className="m-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-secondary)">{visual.caption}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setMode(mode === 'side' ? 'slider' : 'side')}>
            {t(mode === 'side' ? 'resultPageCompareModeSlider' : 'resultPageCompareModeSide')}
          </Button>
          <Button type="button" variant="outline" size="sm" aria-label={`${t('resultPageZoomImage')} · ${visual.title}`} onClick={openCompareLightbox}>
            {t('resultPageZoomImage')}
          </Button>
        </div>
      </figcaption>
      <CompareStage
        visual={{ ...visual, beforeUrl, afterUrl }}
        mode={mode}
        onZoom={onZoom}
        split={split}
        onSplitChange={setSplit}
      />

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
    <figure className="m-0 flex flex-col min-w-0 overflow-hidden @min-[720px]:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-xs text-(--dsw-alias-label-secondary)">Mermaid</span>
          <span className="min-w-0 text-[13px] font-medium text-(--dsw-alias-label-primary)" title={visual.title}>
            {visual.title}
          </span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-1">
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
              className="flex cursor-pointer items-center justify-center border-0 bg-(--dsw-alias-bg-layer-2)/15 p-3 outline-none"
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
            <CodePreview
              code={visual.diagram}
              path="diagram.mmd"
              wrap
              className="flex max-h-96 min-h-0 flex-col overflow-hidden bg-(--dsw-alias-bg-layer-2)/30"
              fallbackClassName="m-0 max-h-96 overflow-auto bg-(--dsw-alias-bg-layer-2)/30 p-3.5 font-mono text-xs leading-5 text-(--dsw-alias-label-primary)"
            />
          )}

      {visual.caption && (
        <figcaption className="py-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">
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

  const href = safeDeliverableUrl(artifact.url)
  const isVideo = isVideoArtifact(artifact)
  const kindLabel = ARTIFACT_LABELS[isVideo ? 'video' : artifact.kind]
  const previewText = artifact.previewText?.trim() ?? ''
  const canOpenTab = Boolean(href && (artifact.kind === 'url' || artifact.kind === 'pdf' || artifact.kind === 'html' || isVideo))
  const canDownload = Boolean(href && artifact.kind !== 'url')

  return (
    <li className="flex min-w-0 flex-col gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 max-w-full truncate text-[13px] leading-5">
          {kindLabel && <span className="mr-2 text-xs text-(--dsw-alias-label-secondary)">{t(kindLabel)}</span>}
          {canOpenTab && href
            ? (
                <a href={href} target="_blank" rel="noopener noreferrer" title={artifact.title || artifact.fileName || href} aria-description={t('resultPageArtifactOpenNewTab')} className="font-medium text-inherit no-underline underline-offset-4 hover:text-(--dsw-alias-state-business-primary) hover:underline focus-visible:underline">
                  {artifact.title || artifact.fileName || href}
                </a>
              )
            : <span className="font-medium" title={artifact.title || artifact.fileName}>{artifact.title || artifact.fileName}</span>}
          {artifact.fileName && artifact.fileName !== artifact.title && (
            <span className="ml-2 font-mono text-[11px] text-(--dsw-alias-label-tertiary)" title={artifact.fileName}>
              {artifact.fileName}
            </span>
          )}
        </div>
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 empty:hidden">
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
        <div className="min-w-0">
          <div className="overflow-hidden rounded-lg border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)">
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
        isCodePreviewArtifact(artifact)
          ? (
              <CodePreview
                code={previewText}
                path={artifact.fileName}
                wrap
                className="flex max-h-120 min-h-0 flex-col overflow-hidden rounded-lg bg-(--dsw-alias-card-fill)"
                fallbackClassName="m-0 max-h-120 overflow-auto rounded-lg bg-(--dsw-alias-card-fill) p-3 font-mono text-xs leading-5 whitespace-pre-wrap text-(--dsw-alias-label-primary)"
              />
            )
          : (
              <div className="max-h-120 overflow-auto rounded-lg bg-(--dsw-alias-card-fill) p-3 text-[13px] leading-6 text-(--dsw-alias-label-primary) [overflow-wrap:anywhere]">
                <MarkdownText text={previewText} labels={markdownLabels} />
              </div>
            )
      )}
    </li>
  )
}

export function getAttachments(data: Pick<GetApiSupermeshTicketidResultResponse, 'deliverables' | 'media'> | null) {
  const deliverables = data?.deliverables
  const visuals = (deliverables?.visuals ?? []).filter((visual) => {
    if (visual.kind === 'image')
      return Boolean(safeDeliverableUrl(visual.url))
    if (visual.kind === 'compare')
      return Boolean(safeDeliverableUrl(visual.beforeUrl) && safeDeliverableUrl(visual.afterUrl))
    return Boolean(visual.diagram.trim())
  })
  const artifacts = [...(deliverables?.artifacts ?? [])]
  const pdf = deliverables?.exportedPdf
  if (pdf && !artifacts.some(item => item.url === pdf.url))
    artifacts.push({ ...pdf, id: pdf.url, title: pdf.fileName, kind: 'pdf' })
  for (const item of data?.media ?? []) {
    if (item.role !== 'output' || !item.url.startsWith('/api/supermesh/'))
      continue
    if (item.kind === 'image') {
      const matches = (url?: string, name?: string) => url === item.url || name === item.name
      const covered = visuals.some((visual) => {
        if (visual.kind === 'compare')
          return matches(visual.beforeUrl, visual.beforeFileName) || matches(visual.afterUrl, visual.afterFileName)
        if (visual.kind === 'mermaid')
          return Boolean(safeDeliverableUrl(visual.renderedUrl)) && matches(visual.renderedUrl, visual.renderedFileName)
        return matches(visual.url, visual.fileName)
      })
      if (!covered)
        visuals.push({ id: item.id, kind: 'image', title: item.name, fileName: item.name, mimeType: item.mimeType ?? '', caption: item.caption ?? undefined, url: item.url })
    }
    else if (!artifacts.some(artifact => artifact.url === item.url || artifact.fileName === item.name)) {
      artifacts.push({ id: item.id, kind: 'file', title: item.caption || item.name, fileName: item.name, mimeType: item.mimeType ?? undefined, url: item.url })
    }
  }
  return { visuals, artifacts }
}

export function ExportActions({ deliverables, exporting, onExport }: {
  deliverables: ResultDeliverables | null
  exporting: boolean
  onExport: () => void
}): ReactNode {
  const { t } = useTranslation()
  const exportedImageUrl = safeDeliverableUrl(deliverables?.exportedImage?.url)
  return (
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
        variant="ghost"
        disabled={exporting}
        icon={<IconDownloadOutlineRegular size={13} />}
        onClick={onExport}
      >
        {t(exporting ? 'resultPageExporting' : (exportedImageUrl ? 'resultPageReExportButton' : 'resultPageExportButton'))}
      </Button>
    </div>
  )
}

export function ArtifactList({ artifacts, markdownLabels }: {
  artifacts: DeliveryArtifact[]
  markdownLabels: MarkdownLabels
}): ReactNode {
  const { t } = useTranslation()
  return (
    <Section title={t('resultPageArtifactsTitle')}>
      <ul className="m-0 min-w-0 list-none divide-y divide-(--dsw-alias-border-l3) p-0">
        {artifacts.map(artifact => <ArtifactCard key={artifact.id} artifact={artifact} markdownLabels={markdownLabels} />)}
      </ul>
    </Section>
  )
}

export function DeliverableShowcase({ visuals }: { visuals: DeliveryVisual[] }): ReactNode {
  const { t } = useTranslation()
  const [lightbox, setLightbox] = useState<LightboxState | null>(null)
  const [lightboxCompareMode, setLightboxCompareMode] = useState<CompareMode>('slider')

  const openLightbox = (item: LightboxState): void => {
    setLightboxCompareMode(item.kind === 'compare' ? item.mode : 'slider')
    setLightbox(item)
  }

  return (
    <div className="@container flex min-w-0 flex-col gap-5 [overflow-wrap:anywhere]">
      {visuals.length > 0 && (
        <div className="flex flex-col gap-2.5" aria-label={t('resultPageVisualsTitle')}>
          <div className={`grid grid-cols-1 items-start gap-5 ${visuals.length > 1 ? '@min-[720px]:grid-cols-2' : ''}`}>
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
                <button type="button" className="cursor-pointer border-0 bg-transparent px-1 py-1 text-xs text-(--dsw-alias-label-primary) underline-offset-4 hover:underline" onClick={() => setLightboxCompareMode(lightboxCompareMode === 'slider' ? 'side' : 'slider')}>
                  {t(lightboxCompareMode === 'slider' ? 'resultPageCompareModeSide' : 'resultPageCompareModeSlider')}
                </button>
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
          <div className="@container min-w-0">
            <CompareStage
              visual={lightbox}
              mode={lightboxCompareMode}
              split={lightbox.split}
              onSplitChange={(split) => {
                lightbox.onSplitChange(split)
                setLightbox({ ...lightbox, split })
              }}
            />
          </div>
        )}
      </Modal>
    </div>
  )
}
