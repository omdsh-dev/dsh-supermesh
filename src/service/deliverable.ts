import type { Buffer } from 'node:buffer'
import type { ReadStream } from 'node:fs'
import type {
  ChangeModuleAction,
  ChangeModuleItem,
  ChangeRadarDimension,
  ChangeRadarDimensionKey,
  ChangeRadarStatus,
  DeliveryArtifact,
  DeliveryArtifactFileStat,
  DeliveryArtifactKind,
  DeliveryChangeOverview,
  DeliveryInput,
  DeliveryMetric,
  DeliveryPackage,
  DeliveryPreviewSummary,
  DeliveryVisual,
  VerificationBadge,
  VerificationStatus,
  VisualBlockInput,
  VisualPlanStep,
  VisualPlanStepStatus,
} from '@/service/deliverable.types'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { access, copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, resolve } from 'node:path'
import process from 'node:process'
import { promisify } from 'node:util'
import { DSH_ARTIFACTS_HOME, DSH_HOME, ticketArtifactsDir } from '@/config/paths'
import { db } from '@/database'
import { rasterizeSvgToPng, renderDeliveryVisualExports } from '@/service/deliverable-render'
import { ticketMedia } from '@/service/ticket-media'
import { defineService } from '@/utils/service'
import { latestWorker } from '@/utils/ticket-state'

const execGit = promisify(execFile)

const MAX_ARTIFACT_BYTES = 20 * 1024 * 1024
const MAX_VIDEO_ARTIFACT_BYTES = 100 * 1024 * 1024
const MAX_PREVIEW_CHARS = 24_000
const MAX_HIGHLIGHTS = 8
const MAX_METRICS = 8
const MAX_VISUALS = 12
const MAX_ARTIFACTS = 12
const MAX_STEPS = 12
const MAX_RADAR_DIMENSIONS = 8
const MAX_CHANGE_MODULES = 10
const MAX_VERIFICATIONS = 8

const VALID_RADAR_KEYS = new Set<ChangeRadarDimensionKey>([
  'framework',
  'dependencies',
  'schema',
  'api',
  'config',
  'ui',
  'tests',
  'breaking',
])
const VALID_RADAR_STATUSES = new Set<ChangeRadarStatus>(['changed', 'unchanged', 'risk'])
const VALID_MODULE_ACTIONS = new Set<ChangeModuleAction>(['added', 'modified', 'refactored', 'removed', 'fixed'])
const VALID_VERIFY_STATUSES = new Set<VerificationStatus>(['passed', 'failed', 'skipped'])
const VALID_STEP_STATUSES = new Set<VisualPlanStepStatus>(['pending', 'active', 'done', 'risk'])

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.md': 'text/markdown; charset=utf-8',
  '.markdown': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
}

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'])
const VIDEO_EXTS = new Set(['.mp4', '.m4v', '.webm', '.mov'])
const PREVIEWABLE_TEXT_EXTS = new Set(['.md', '.markdown', '.txt', '.json', '.csv'])
const SENSITIVE_PATH_RE = /(?:^|[/\\])(?:\.env(?:\.[^/\\]+)?|\.credentials(?:\.[^/\\]+)?|id_rsa|id_ed25519|known_hosts|hosts\.yml|auth\.json|secrets?\.ya?ml|private\.key|.*\.pem)$/i

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim())
}

function safeArtifactUrl(ticketId: string, fileName: string): string {
  return `/api/supermesh/ticket/${encodeURIComponent(ticketId)}/artifact/${encodeURIComponent(fileName)}`
}

function isSafeFileName(fileName: string): boolean {
  const trimmed = fileName.trim()
  return Boolean(trimmed) && !trimmed.includes('/') && !trimmed.includes('\\') && !trimmed.includes('..') && !trimmed.includes('\0')
}

function mimeForFile(fileName: string): string {
  return MIME_BY_EXT[extname(fileName).toLowerCase()] ?? 'application/octet-stream'
}

function resolveSourcePath(rawPath: string, workspaceDir?: string | null): string | null {
  const trimmed = rawPath.trim()
  if (!trimmed || trimmed.includes('\0'))
    return null
  const resolved = isAbsolute(trimmed)
    ? resolve(trimmed)
    : workspaceDir?.trim()
      ? resolve(workspaceDir.trim(), trimmed)
      : null
  if (!resolved)
    return null
  if (SENSITIVE_PATH_RE.test(resolved))
    return null
  const dshSecretsRoot = resolve(DSH_HOME, '.supermesh', 'role-cli')
  if (resolved.startsWith(`${dshSecretsRoot}/`) || resolved === dshSecretsRoot)
    return null
  return resolved
}

async function copyManagedFile(
  filesDir: string,
  sourcePath: string,
  prefix: string,
  allowedExtensions?: ReadonlySet<string>,
  maxBytes = MAX_ARTIFACT_BYTES,
): Promise<{ fileName: string, mimeType: string } | null> {
  const info = await stat(sourcePath).catch(() => null)
  if (!info || !info.isFile() || info.size <= 0 || info.size > maxBytes)
    return null
  const ext = extname(sourcePath).toLowerCase()
  if (allowedExtensions && !allowedExtensions.has(ext))
    return null
  const rawBase = basename(sourcePath, ext).replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'file'
  const fileName = `${prefix}-${rawBase}-${randomUUID().slice(0, 6)}${ext}`
  await copyFile(sourcePath, join(filesDir, fileName))
  return { fileName, mimeType: mimeForFile(fileName) }
}

function inferArtifactKind(pathOrUrl: string, explicit?: DeliveryArtifactKind): DeliveryArtifactKind {
  if (explicit)
    return explicit
  if (isHttpUrl(pathOrUrl))
    return 'url'
  const ext = extname(pathOrUrl).toLowerCase()
  if (ext === '.pdf')
    return 'pdf'
  if (ext === '.html' || ext === '.htm')
    return 'html'
  if (VIDEO_EXTS.has(ext))
    return 'video'
  if (ext === '.md' || ext === '.markdown' || ext === '.txt')
    return 'report'
  return 'file'
}

async function statManagedFile(filesDir: string, fileName: string): Promise<DeliveryArtifactFileStat | null> {
  if (!isSafeFileName(fileName))
    return null
  const fullPath = join(filesDir, fileName)
  const info = await stat(fullPath).catch(() => null)
  if (!info || !info.isFile())
    return null
  return {
    fullPath,
    fileName,
    mimeType: mimeForFile(fileName),
    size: info.size,
  }
}

function openManagedFileStream(
  filesDir: string,
  fileName: string,
  range?: { start: number, end: number },
): ReadStream | null {
  if (!isSafeFileName(fileName))
    return null
  const fullPath = join(filesDir, fileName)
  return range
    ? createReadStream(fullPath, { start: range.start, end: range.end })
    : createReadStream(fullPath)
}

const KNOWN_VERIFICATION_RUNNERS = new Set([
  'node',
  'pnpm',
  'npm',
  'npx',
  'yarn',
  'bun',
  'vitest',
  'jest',
  'pytest',
  'cargo',
  'go',
  'tsc',
  'eslint',
  'biome',
  'tsdown',
  'vite',
  'playwright',
  'python',
  'python3',
  'bash',
  'sh',
  'zsh',
  'make',
])

function clampSingleLine(value: string, maxLen: number): string {
  const normalized = value.replace(/\s+/g, ' ').trim()
  if (normalized.length <= maxLen)
    return normalized
  return `${normalized.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`
}

function cleanVerificationName(raw: string): string {
  let cleaned = raw.replace(/\s+/g, ' ').trim()
  while (/^cd\s+\S+\s*&&\s*/i.test(cleaned))
    cleaned = cleaned.replace(/^cd\s+\S+\s*&&\s*/i, '').trim()

  for (let i = 0; i < 6; i += 1) {
    const next = cleaned
      .replace(/^(?:env\s+)?(?:[A-Z_]\w*=(?:"[^"]*"|'[^']*'|[^\s"']+)\s+)+/i, '')
      .trim()
    if (next === cleaned)
      break
    cleaned = next
  }

  const pathWithRest = /^(~?\/\S+|\.\.?\/\S+)\s+(\S[\s\S]*)$/.exec(cleaned)
  if (pathWithRest) {
    const firstToken = pathWithRest[1]!
    const rest = pathWithRest[2]!.trim()
    if (firstToken.endsWith('/')) {
      cleaned = rest
    }
    else {
      const base = basename(firstToken)
      if (KNOWN_VERIFICATION_RUNNERS.has(base.toLowerCase()) || /\.(?:sh|mjs|cjs|js|ts|py)$/i.test(base))
        cleaned = `${base} ${rest}`
      else
        cleaned = rest
    }
  }
  else if (/^(?:~?\/|\.\.?\/)\S+$/.test(cleaned)) {
    const base = basename(cleaned)
    if (base)
      cleaned = base
  }

  return clampSingleLine(cleaned, 28)
}

function sanitizeMetrics(items: readonly DeliveryMetric[] | undefined): DeliveryMetric[] {
  if (!Array.isArray(items))
    return []
  const result: DeliveryMetric[] = []
  for (const item of items.slice(0, MAX_METRICS)) {
    const label = item?.label?.trim()
    const value = item?.value?.trim()
    if (!label || !value)
      continue
    result.push({
      label: clampSingleLine(label, 24),
      value: clampSingleLine(value, 32),
      ...(item.before?.trim() ? { before: clampSingleLine(item.before, 24) } : {}),
      ...(item.delta?.trim() ? { delta: clampSingleLine(item.delta, 20) } : {}),
      ...(item.tone === 'good' || item.tone === 'warn' || item.tone === 'neutral' ? { tone: item.tone } : {}),
    })
  }
  return result
}

function extractHeadlineFallback(summary: string): string {
  const firstLine = summary
    .split(/\r?\n/)
    .map(line => line.replace(/^[#>*\-\s]+/, '').trim())
    .find(Boolean)
  return (firstLine ?? summary.trim()).slice(0, 220)
}

function sanitizeSteps(items: readonly VisualPlanStep[] | undefined): VisualPlanStep[] {
  if (!Array.isArray(items))
    return []
  const result: VisualPlanStep[] = []
  for (const item of items.slice(0, MAX_STEPS)) {
    const title = item?.title?.trim()
    if (!title)
      continue
    result.push({
      title: title.slice(0, 140),
      ...(item.detail?.trim() ? { detail: item.detail.trim().slice(0, 320) } : {}),
      ...(item.status && VALID_STEP_STATUSES.has(item.status) ? { status: item.status } : {}),
    })
  }
  return result
}

function sanitizeChangeOverview(input: DeliveryChangeOverview | undefined): DeliveryChangeOverview | undefined {
  if (!input || typeof input !== 'object')
    return undefined
  const dimensions: ChangeRadarDimension[] = []
  if (Array.isArray(input.dimensions)) {
    for (const item of input.dimensions.slice(0, MAX_RADAR_DIMENSIONS)) {
      const label = item?.label?.trim()
      const detail = item?.detail?.trim()
      if (!label || !detail)
        continue
      const key: ChangeRadarDimensionKey = VALID_RADAR_KEYS.has(item.key) ? item.key : 'config'
      const status: ChangeRadarStatus = VALID_RADAR_STATUSES.has(item.status) ? item.status : 'unchanged'
      dimensions.push({ key, label: label.slice(0, 32), status, detail: detail.slice(0, 120) })
    }
  }
  const modules: ChangeModuleItem[] = []
  if (Array.isArray(input.modules)) {
    for (const item of input.modules.slice(0, MAX_CHANGE_MODULES)) {
      const area = item?.area?.trim()
      const summary = item?.summary?.trim()
      if (!area || !summary)
        continue
      const action: ChangeModuleAction = VALID_MODULE_ACTIONS.has(item.action) ? item.action : 'modified'
      modules.push({ area: area.slice(0, 64), action, summary: summary.slice(0, 180) })
    }
  }
  const verifications: VerificationBadge[] = []
  if (Array.isArray(input.verifications)) {
    for (const item of input.verifications.slice(0, MAX_VERIFICATIONS)) {
      const rawName = item?.name?.trim()
      if (!rawName)
        continue
      const name = cleanVerificationName(rawName)
      if (!name)
        continue
      const status: VerificationStatus = VALID_VERIFY_STATUSES.has(item.status) ? item.status : 'passed'
      verifications.push({
        name,
        status,
        ...(item.detail?.trim() ? { detail: clampSingleLine(item.detail, 40) } : {}),
      })
    }
  }
  if (!dimensions.length && !modules.length && !verifications.length)
    return undefined
  return {
    dimensions,
    modules,
    verifications,
    ...(input.autoGenerated ? { autoGenerated: true } : {}),
  }
}

async function gitChangedFiles(cwd: string, baseBranch?: string | null, headBranch?: string | null): Promise<Array<{ status: string, path: string }>> {
  const run = async (args: string[]) => {
    const { stdout } = await execGit('git', args, {
      cwd,
      timeout: 15_000,
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
      env: { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0' },
    })
    return stdout
  }
  const parseLines = (raw: string): Array<{ status: string, path: string }> => {
    const entries: Array<{ status: string, path: string }> = []
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed)
        continue
      const parts = trimmed.split('\t')
      if (parts.length < 2)
        continue
      const status = parts[0]!.trim().charAt(0).toUpperCase() || 'M'
      const filePath = (parts[2] ?? parts[1]!).trim()
      if (filePath)
        entries.push({ status, path: filePath })
    }
    return entries
  }
  const candidates: string[] = []
  if (baseBranch) {
    candidates.push(baseBranch, `origin/${baseBranch}`)
  }
  candidates.push('main', 'origin/main', 'master', 'origin/master', 'dev', 'origin/dev')
  let baseRef: string | null = null
  for (const ref of candidates) {
    const ok = await run(['rev-parse', '--verify', '--quiet', ref]).then(() => true, () => false)
    if (ok) {
      baseRef = ref
      break
    }
  }
  const targetRef = headBranch && await run(['rev-parse', '--verify', '--quiet', `refs/heads/${headBranch}`]).then(() => true, () => false)
    ? headBranch
    : 'HEAD'
  if (baseRef) {
    const diffOut = await run(['diff', '--name-status', `${baseRef}...${targetRef}`]).catch(() => '')
    const parsed = parseLines(diffOut)
    if (parsed.length > 0)
      return parsed
  }
  const statusOut = await run(['status', '--porcelain=v1']).catch(() => '')
  return statusOut
    .split(/\r?\n/)
    .map(line => line.trimEnd())
    .filter(Boolean)
    .map((line) => {
      const code = line.slice(0, 2).trim().charAt(0).toUpperCase() || 'M'
      const filePath = line.slice(3).trim()
      return { status: code === '?' ? 'A' : code, path: filePath }
    })
    .filter(item => Boolean(item.path))
}

function classifyArea(filePath: string): string {
  const normalized = filePath.replaceAll('\\', '/')
  const parts = normalized.split('/').filter(Boolean)
  if (parts.length === 1)
    return '根目录配置'
  if (parts[0] === 'src' && parts.length >= 3)
    return `${parts[1]}/${parts[2]}`
  if (parts[0] === 'src' && parts.length === 2)
    return parts[1]!
  if (parts[0] === 'packages' && parts.length >= 3)
    return `${parts[1]}/${parts[2]}`
  return parts.slice(0, 2).join('/')
}

function inferVerificationsFromSummary(summary: string): VerificationBadge[] {
  const text = summary.trim()
  if (!text)
    return []
  const badges: VerificationBadge[] = []
  const patterns: Array<{ name: string, re: RegExp }> = [
    { name: '类型检查', re: /(?:typecheck|tsc|类型检查)[^。；\n]*(?:通过|pass|0\s*err|正常)/i },
    { name: '代码规范', re: /(?:lint|eslint)[^。；\n]*(?:通过|pass|0\s*err|无误)/i },
    { name: '单元测试', re: /(?:单测|单元测试|vitest|pytest|cargo\s+test|测试)[^。；\n]*(?:通过|pass|全部通过)/i },
    { name: '集成验证', re: /(?:集成测试|e2e|真机|host\s*集成)[^。；\n]*(?:通过|pass)/i },
    { name: '构建产物', re: /(?:build|构建|编译|打包)[^。；\n]*(?:通过|成功|pass)/i },
  ]
  for (const item of patterns) {
    if (item.re.test(text))
      badges.push({ name: item.name, status: 'passed' })
  }
  return badges
}

async function synthesizeChangeOverviewFromRepos(ticketId: string, summary: string): Promise<DeliveryChangeOverview | undefined> {
  const repos = await db.ticketRepository.listWithRepositoryByTicket(ticketId)
  const collected: Array<{ repo: string, status: string, path: string }> = []
  for (const repo of repos) {
    const cwd = (repo.worktreePath && await access(repo.worktreePath).then(() => true, () => false))
      ? repo.worktreePath
      : (await access(repo.directory).then(() => true, () => false) ? repo.directory : null)
    if (!cwd)
      continue
    const files = await gitChangedFiles(cwd, repo.baseBranch ?? repo.defaultBranch, repo.branch).catch(() => [])
    for (const file of files)
      collected.push({ repo: repo.repositoryName, status: file.status, path: file.path })
  }

  const verifications = inferVerificationsFromSummary(summary)
  if (collected.length === 0 && verifications.length === 0)
    return undefined

  const paths = collected.map(item => item.path.toLowerCase())
  const hasFramework = paths.some(p => /(?:^|\/)(?:vite|next|nuxt|webpack|rollup|tsdown|tsconfig|eslint|biome|babel|tailwind|postcss|cargo|pyproject)\./i.test(p))
  const hasDeps = paths.some(p => /(?:^|\/)(?:package\.json|pnpm-lock\.yaml|package-lock\.json|yarn\.lock|cargo\.toml|cargo\.lock|go\.mod|go\.sum|requirements.*\.txt|pyproject\.toml)$/i.test(p))
  const hasSchema = paths.some(p => /database|migrations?|schema|prisma|\.sql$/i.test(p))
  const hasApi = paths.some(p => /routes?\/|api\/|server\/|tools\/|controllers?\/|endpoints?\/|openapi/i.test(p))
  const hasConfig = paths.some(p => /\.github\/|config\/|dockerfile|makefile|scripts\/|\.ya?ml$/i.test(p))
  const hasUi = paths.some(p => /client\/|pages\/|components\/|views\/|styles?\/|\.css$|\.tsx$|\.vue$|\.svelte$/i.test(p))
  const hasTests = paths.some(p => /(?:^|\/)(?:tests?\/|__tests__\/)|\.(?:test|spec)\.[^/]+$/i.test(p))
  const hasBreakingHint = /破坏性|不兼容|breaking\s*change|迁移步骤|需重启迁移/i.test(summary)

  const dimensions: ChangeRadarDimension[] = [
    {
      key: 'framework',
      label: '框架与构建',
      status: hasFramework ? 'changed' : 'unchanged',
      detail: hasFramework ? '涉及框架/构建配置调整' : '未改动底层框架',
    },
    {
      key: 'dependencies',
      label: '依赖清单',
      status: hasDeps ? 'changed' : 'unchanged',
      detail: hasDeps ? '已更新依赖声明或锁文件' : '无新增或升级依赖',
    },
    {
      key: 'schema',
      label: '数据层',
      status: hasSchema ? 'changed' : 'unchanged',
      detail: hasSchema ? '涉及数据结构或持久化逻辑' : '无数据库迁移变更',
    },
    {
      key: 'api',
      label: '接口与工具',
      status: hasApi ? 'changed' : 'unchanged',
      detail: hasApi ? '调整服务端接口或工具契约' : '对外接口保持不变',
    },
    {
      key: 'ui',
      label: '界面与交互',
      status: hasUi ? 'changed' : 'unchanged',
      detail: hasUi ? '包含前端界面或交互展示更新' : '不涉及界面层变动',
    },
    {
      key: 'breaking',
      label: '兼容性风险',
      status: hasBreakingHint ? 'risk' : 'unchanged',
      detail: hasBreakingHint ? '摘要提示存在兼容性/迁移注意点' : '向后兼容，无已知破坏性变更',
    },
  ]
  if (hasConfig) {
    dimensions.push({
      key: 'config',
      label: '配置与流程',
      status: 'changed',
      detail: '涉及配置项、脚本或 CI 流程',
    })
  }
  if (hasTests) {
    dimensions.push({
      key: 'tests',
      label: '测试覆盖',
      status: 'changed',
      detail: '已同步补充或更新自动化测试',
    })
  }

  const areaBuckets = new Map<string, { added: number, modified: number, removed: number }>()
  for (const item of collected) {
    const area = repos.length > 1 ? `${item.repo} · ${classifyArea(item.path)}` : classifyArea(item.path)
    const bucket = areaBuckets.get(area) ?? { added: 0, modified: 0, removed: 0 }
    if (item.status === 'A')
      bucket.added += 1
    else if (item.status === 'D')
      bucket.removed += 1
    else
      bucket.modified += 1
    areaBuckets.set(area, bucket)
  }

  const modules: ChangeModuleItem[] = [...areaBuckets.entries()]
    .sort((a, b) => (b[1].added + b[1].modified + b[1].removed) - (a[1].added + a[1].modified + a[1].removed))
    .slice(0, 6)
    .map(([area, counts]) => {
      const action: ChangeModuleAction = counts.added > 0 && counts.modified === 0 && counts.removed === 0
        ? 'added'
        : counts.removed > 0 && counts.added === 0 && counts.modified === 0
          ? 'removed'
          : 'modified'
      const parts: string[] = []
      if (counts.added > 0)
        parts.push('新增能力')
      if (counts.modified > 0)
        parts.push('逻辑调整')
      if (counts.removed > 0)
        parts.push('清理旧实现')
      return {
        area,
        action,
        summary: parts.join('、') || '功能更新',
      }
    })

  return {
    dimensions: dimensions.slice(0, MAX_RADAR_DIMENSIONS),
    modules,
    verifications,
    autoGenerated: true,
  }
}

function manifestPath(ticketId: string): string {
  return join(ticketArtifactsDir(ticketId), 'manifest.json')
}

function filesDirOf(ticketId: string): string {
  return join(ticketArtifactsDir(ticketId), 'files')
}

function visualPackageDir(visualId: string): string {
  return join(DSH_ARTIFACTS_HOME, '_visuals', visualId.replace(/[^\w.-]/g, '_'))
}

function visualArtifactUrl(visualId: string, fileName: string): string {
  return `/api/supermesh/visual/${encodeURIComponent(visualId)}/artifact/${encodeURIComponent(fileName)}`
}

export function summarizeDeliveryPreview(pkg: DeliveryPackage | null): DeliveryPreviewSummary | null {
  if (!pkg)
    return null
  const thumbnails: Array<{ title: string, url: string }> = []
  for (const visual of pkg.visuals) {
    if (thumbnails.length >= 3)
      break
    if (visual.kind === 'image')
      thumbnails.push({ title: visual.title, url: visual.url })
    else if (visual.kind === 'compare')
      thumbnails.push({ title: visual.title, url: visual.afterUrl })
    else if (visual.kind === 'mermaid' && visual.renderedUrl)
      thumbnails.push({ title: visual.title, url: visual.renderedUrl })
  }
  return {
    headline: pkg.headline,
    highlights: pkg.highlights.slice(0, 3),
    metrics: pkg.metrics.slice(0, 3),
    ...(pkg.changeOverview ? { changeOverview: pkg.changeOverview } : {}),
    thumbnails,
    visualCount: pkg.visuals.length,
    artifactCount: pkg.artifacts.length,
    ...(pkg.exportedImage ? { exportedImageUrl: pkg.exportedImage.url } : {}),
  }
}

export const deliverable = defineService({
  async save(
    ticketId: string,
    summary: string,
    input: DeliveryInput | undefined,
    options?: { workspaceDir?: string | null, title?: string, projectName?: string, renderExports?: boolean },
  ): Promise<DeliveryPackage | null> {
    if (!input)
      return null
    const headline = input.headline?.trim() || extractHeadlineFallback(summary)
    const highlights = Array.isArray(input.highlights)
      ? input.highlights.map(item => item.trim()).filter(Boolean).slice(0, MAX_HIGHLIGHTS)
      : []
    const metrics = sanitizeMetrics(input.metrics)
    const steps = sanitizeSteps(input.steps)
    const changeOverview = sanitizeChangeOverview(input.changeOverview)
    const filesDir = filesDirOf(ticketId)
    await mkdir(filesDir, { recursive: true })

    const visuals: DeliveryVisual[] = []
    if (Array.isArray(input.visuals)) {
      for (const raw of input.visuals.slice(0, MAX_VISUALS)) {
        const title = raw?.title?.trim()
        if (!title)
          continue
        const caption = raw.caption?.trim() || undefined
        const id = randomUUID().slice(0, 8)

        if (raw.kind === 'image' && raw.path) {
          const resolved = resolveSourcePath(raw.path, options?.workspaceDir)
          if (!resolved)
            continue
          const copied = await copyManagedFile(filesDir, resolved, `img-${id}`, IMAGE_EXTS)
          if (!copied)
            continue
          let finalFileName = copied.fileName
          let finalMimeType = copied.mimeType
          if (extname(finalFileName).toLowerCase() === '.svg' && options?.renderExports !== false) {
            const pngName = `${finalFileName.slice(0, -4)}.png`
            if (await rasterizeSvgToPng(join(filesDir, finalFileName), join(filesDir, pngName)).catch(() => false)) {
              finalFileName = pngName
              finalMimeType = 'image/png'
            }
          }
          visuals.push({
            id,
            kind: 'image',
            title,
            ...(caption ? { caption } : {}),
            fileName: finalFileName,
            mimeType: finalMimeType,
            url: safeArtifactUrl(ticketId, finalFileName),
          })
        }
        else if (raw.kind === 'compare' && raw.beforePath && raw.afterPath) {
          const resolvedBefore = resolveSourcePath(raw.beforePath, options?.workspaceDir)
          const resolvedAfter = resolveSourcePath(raw.afterPath, options?.workspaceDir)
          if (!resolvedBefore || !resolvedAfter)
            continue
          const [beforeCopied, afterCopied] = await Promise.all([
            copyManagedFile(filesDir, resolvedBefore, `before-${id}`, IMAGE_EXTS),
            copyManagedFile(filesDir, resolvedAfter, `after-${id}`, IMAGE_EXTS),
          ])
          if (!beforeCopied || !afterCopied)
            continue
          let beforeFileName = beforeCopied.fileName
          let beforeMimeType = beforeCopied.mimeType
          let afterFileName = afterCopied.fileName
          let afterMimeType = afterCopied.mimeType
          if (options?.renderExports !== false) {
            if (extname(beforeFileName).toLowerCase() === '.svg') {
              const pngName = `${beforeFileName.slice(0, -4)}.png`
              if (await rasterizeSvgToPng(join(filesDir, beforeFileName), join(filesDir, pngName)).catch(() => false)) {
                beforeFileName = pngName
                beforeMimeType = 'image/png'
              }
            }
            if (extname(afterFileName).toLowerCase() === '.svg') {
              const pngName = `${afterFileName.slice(0, -4)}.png`
              if (await rasterizeSvgToPng(join(filesDir, afterFileName), join(filesDir, pngName)).catch(() => false)) {
                afterFileName = pngName
                afterMimeType = 'image/png'
              }
            }
          }
          visuals.push({
            id,
            kind: 'compare',
            title,
            ...(caption ? { caption } : {}),
            beforeLabel: raw.beforeLabel?.trim() || '改动前',
            afterLabel: raw.afterLabel?.trim() || '改动后',
            beforeFileName,
            afterFileName,
            beforeMimeType,
            afterMimeType,
            beforeUrl: safeArtifactUrl(ticketId, beforeFileName),
            afterUrl: safeArtifactUrl(ticketId, afterFileName),
          })
        }
        else if (raw.kind === 'mermaid' && raw.diagram?.trim()) {
          visuals.push({
            id,
            kind: 'mermaid',
            title,
            ...(caption ? { caption } : {}),
            diagram: raw.diagram.trim().slice(0, 12_000),
          })
        }
      }
    }

    const artifacts: DeliveryArtifact[] = []
    if (Array.isArray(input.artifacts)) {
      for (const raw of input.artifacts.slice(0, MAX_ARTIFACTS)) {
        const title = raw?.title?.trim()
        const pathOrUrl = raw?.pathOrUrl?.trim()
        if (!title || !pathOrUrl)
          continue
        const id = randomUUID().slice(0, 8)
        const kind = inferArtifactKind(pathOrUrl, raw.kind)
        if (isHttpUrl(pathOrUrl)) {
          artifacts.push({ id, title, kind: 'url', url: pathOrUrl })
          continue
        }
        const resolved = resolveSourcePath(pathOrUrl, options?.workspaceDir)
        if (!resolved)
          continue
        const maxBytes = kind === 'video' || VIDEO_EXTS.has(extname(resolved).toLowerCase())
          ? MAX_VIDEO_ARTIFACT_BYTES
          : MAX_ARTIFACT_BYTES
        const copied = await copyManagedFile(filesDir, resolved, `art-${id}`, undefined, maxBytes)
        if (!copied)
          continue
        let previewText: string | undefined
        if (PREVIEWABLE_TEXT_EXTS.has(extname(copied.fileName).toLowerCase())) {
          const text = await readFile(join(filesDir, copied.fileName), 'utf8').catch(() => '')
          if (text.trim())
            previewText = text.slice(0, MAX_PREVIEW_CHARS)
        }
        artifacts.push({
          id,
          title,
          kind,
          fileName: copied.fileName,
          mimeType: copied.mimeType,
          url: safeArtifactUrl(ticketId, copied.fileName),
          ...(previewText ? { previewText } : {}),
        })
      }
    }

    if (!headline && !highlights.length && !metrics.length && !steps.length && !changeOverview && !visuals.length && !artifacts.length)
      return null

    const pkg: DeliveryPackage = {
      version: 1,
      ticketId,
      headline,
      highlights,
      metrics,
      ...(steps.length ? { steps } : {}),
      ...(changeOverview ? { changeOverview } : {}),
      visuals,
      artifacts,
      createdAt: new Date().toISOString(),
    }

    if (options?.renderExports !== false) {
      const rendered = await renderDeliveryVisualExports(pkg, filesDir, {
        ticketId,
        title: options?.title ?? ticketId,
        projectName: options?.projectName,
        summary,
      }).catch(() => ({ mermaidFiles: new Map<string, string>() }))

      for (const visual of pkg.visuals) {
        if (visual.kind === 'mermaid') {
          const renderedFile = rendered.mermaidFiles.get(visual.id)
          if (renderedFile) {
            visual.renderedFileName = renderedFile
            visual.renderedUrl = safeArtifactUrl(ticketId, renderedFile)
          }
        }
      }
      if ('exportedImageFile' in rendered && rendered.exportedImageFile) {
        pkg.exportedImage = {
          fileName: rendered.exportedImageFile,
          mimeType: 'image/png',
          url: safeArtifactUrl(ticketId, rendered.exportedImageFile),
        }
      }
    }

    await writeFile(manifestPath(ticketId), JSON.stringify(pkg, null, 2), 'utf8')
    await ticketMedia.syncOutputsFromDeliverables(ticketId, pkg).catch(() => undefined)
    return pkg
  },

  async load(ticketId: string): Promise<DeliveryPackage | null> {
    try {
      const raw = await readFile(manifestPath(ticketId), 'utf8')
      const parsed = JSON.parse(raw) as DeliveryPackage
      if (!parsed || parsed.version !== 1 || parsed.ticketId !== ticketId)
        return null
      return parsed
    }
    catch {
      return null
    }
  },

  async statArtifactFile(ticketId: string, fileName: string): Promise<DeliveryArtifactFileStat | null> {
    return statManagedFile(filesDirOf(ticketId), fileName)
  },

  createArtifactStream(ticketId: string, fileName: string, range?: { start: number, end: number }): ReadStream | null {
    return openManagedFileStream(filesDirOf(ticketId), fileName, range)
  },

  async readArtifactFile(ticketId: string, fileName: string): Promise<{ bytes: Buffer, mimeType: string, fileName: string } | null> {
    if (!isSafeFileName(fileName))
      return null
    const fullPath = join(filesDirOf(ticketId), fileName)
    try {
      const bytes = await readFile(fullPath)
      return { bytes, mimeType: mimeForFile(fileName), fileName }
    }
    catch {
      return null
    }
  },

  async exportNow(ticketId: string): Promise<DeliveryPackage | null> {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      return null
    const project = await db.project.findById(ticket.projectId)
    const filesDir = filesDirOf(ticketId)
    await mkdir(filesDir, { recursive: true })
    const existing = await deliverable.load(ticketId)
    const pkg: DeliveryPackage = existing ?? {
      version: 1,
      ticketId,
      headline: extractHeadlineFallback(ticket.resultSummary || ticket.title),
      highlights: [],
      metrics: [],
      visuals: [],
      artifacts: [],
      createdAt: new Date().toISOString(),
    }
    const rendered = await renderDeliveryVisualExports(pkg, filesDir, {
      ticketId,
      title: ticket.title,
      projectName: project?.name,
      summary: ticket.resultSummary ?? undefined,
      deliveryMode: ticket.deliveryMode,
    })
    for (const visual of pkg.visuals) {
      if (visual.kind === 'mermaid') {
        const renderedFile = rendered.mermaidFiles.get(visual.id)
        if (renderedFile) {
          visual.renderedFileName = renderedFile
          visual.renderedUrl = safeArtifactUrl(ticketId, renderedFile)
        }
      }
    }
    if (rendered.exportedImageFile) {
      pkg.exportedImage = {
        fileName: rendered.exportedImageFile,
        mimeType: 'image/png',
        url: safeArtifactUrl(ticketId, rendered.exportedImageFile),
      }
    }
    delete pkg.exportedPdf
    await writeFile(manifestPath(ticketId), JSON.stringify(pkg, null, 2), 'utf8')
    await ticketMedia.syncOutputsFromDeliverables(ticketId, pkg).catch(() => undefined)
    return pkg
  },

  async ensureForTicket(
    ticketId: string,
    options?: { renderExports?: boolean },
  ): Promise<DeliveryPackage | null> {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket)
      return null
    const [project, existing, workers] = await Promise.all([
      db.project.findById(ticket.projectId),
      deliverable.load(ticketId),
      db.worker.listByTicket(ticketId),
    ])
    const summary = ticket.resultSummary?.trim() || latestWorker(workers)?.report?.trim() || ticket.title
    const autoOverview = existing?.changeOverview || ticket.deliveryMode === 'task'
      ? undefined
      : await synthesizeChangeOverviewFromRepos(ticketId, summary).catch(() => undefined)

    if (existing && !autoOverview) {
      await ticketMedia.syncOutputsFromDeliverables(ticketId, existing).catch(() => undefined)
      return existing
    }

    const filesDir = filesDirOf(ticketId)
    await mkdir(filesDir, { recursive: true })

    const pkg: DeliveryPackage = existing
      ? {
          ...existing,
          ...(autoOverview ? { changeOverview: autoOverview } : {}),
        }
      : {
          version: 1,
          ticketId,
          headline: extractHeadlineFallback(summary),
          highlights: summary
            .split(/\r?\n/)
            .map(line => line.replace(/^[•\-*\d.)\s]+/, '').trim())
            .filter(line => line.length >= 6 && line !== extractHeadlineFallback(summary))
            .slice(0, 4),
          metrics: [],
          ...(autoOverview ? { changeOverview: autoOverview } : {}),
          visuals: [],
          artifacts: [],
          createdAt: new Date().toISOString(),
        }

    if (options?.renderExports !== false && (!pkg.exportedImage || autoOverview)) {
      const rendered = await renderDeliveryVisualExports(pkg, filesDir, {
        ticketId,
        title: ticket.title,
        projectName: project?.name,
        summary,
        deliveryMode: ticket.deliveryMode,
      }).catch(() => ({ mermaidFiles: new Map<string, string>() }))

      if ('exportedImageFile' in rendered && rendered.exportedImageFile) {
        pkg.exportedImage = {
          fileName: rendered.exportedImageFile,
          mimeType: 'image/png',
          url: safeArtifactUrl(ticketId, rendered.exportedImageFile),
        }
      }
    }
    delete pkg.exportedPdf

    await writeFile(manifestPath(ticketId), JSON.stringify(pkg, null, 2), 'utf8')
    await ticketMedia.syncOutputsFromDeliverables(ticketId, pkg).catch(() => undefined)
    return pkg
  },

  async saveVisualPackage(
    visualId: string,
    input: VisualBlockInput | undefined,
    options?: { workspaceDir?: string | null, title?: string, projectName?: string, summary?: string, renderExports?: boolean },
  ): Promise<DeliveryPackage | null> {
    if (!input)
      return null
    const headline = input.headline?.trim() || (options?.summary ? extractHeadlineFallback(options.summary) : '')
    const highlights = Array.isArray(input.highlights)
      ? input.highlights.map(item => item.trim()).filter(Boolean).slice(0, MAX_HIGHLIGHTS)
      : []
    const metrics = sanitizeMetrics(input.metrics)
    const steps = sanitizeSteps(input.steps)
    const changeOverview = sanitizeChangeOverview(input.changeOverview)
    const dir = visualPackageDir(visualId)
    const filesDir = join(dir, 'files')
    await mkdir(filesDir, { recursive: true })

    const visuals: DeliveryVisual[] = []
    if (Array.isArray(input.visuals)) {
      for (const raw of input.visuals.slice(0, MAX_VISUALS)) {
        const title = raw?.title?.trim()
        if (!title)
          continue
        const caption = raw.caption?.trim() || undefined
        const id = randomUUID().slice(0, 8)
        if (raw.kind === 'image' && raw.path) {
          const resolved = resolveSourcePath(raw.path, options?.workspaceDir)
          if (!resolved)
            continue
          const copied = await copyManagedFile(filesDir, resolved, `img-${id}`, IMAGE_EXTS)
          if (!copied)
            continue
          visuals.push({
            id,
            kind: 'image',
            title,
            ...(caption ? { caption } : {}),
            fileName: copied.fileName,
            mimeType: copied.mimeType,
            url: visualArtifactUrl(visualId, copied.fileName),
          })
        }
        else if (raw.kind === 'compare' && raw.beforePath && raw.afterPath) {
          const resolvedBefore = resolveSourcePath(raw.beforePath, options?.workspaceDir)
          const resolvedAfter = resolveSourcePath(raw.afterPath, options?.workspaceDir)
          if (!resolvedBefore || !resolvedAfter)
            continue
          const [beforeCopied, afterCopied] = await Promise.all([
            copyManagedFile(filesDir, resolvedBefore, `before-${id}`, IMAGE_EXTS),
            copyManagedFile(filesDir, resolvedAfter, `after-${id}`, IMAGE_EXTS),
          ])
          if (!beforeCopied || !afterCopied)
            continue
          visuals.push({
            id,
            kind: 'compare',
            title,
            ...(caption ? { caption } : {}),
            beforeLabel: raw.beforeLabel?.trim() || '改动前',
            afterLabel: raw.afterLabel?.trim() || '改动后',
            beforeFileName: beforeCopied.fileName,
            afterFileName: afterCopied.fileName,
            beforeMimeType: beforeCopied.mimeType,
            afterMimeType: afterCopied.mimeType,
            beforeUrl: visualArtifactUrl(visualId, beforeCopied.fileName),
            afterUrl: visualArtifactUrl(visualId, afterCopied.fileName),
          })
        }
        else if (raw.kind === 'mermaid' && raw.diagram?.trim()) {
          visuals.push({
            id,
            kind: 'mermaid',
            title,
            ...(caption ? { caption } : {}),
            diagram: raw.diagram.trim().slice(0, 12_000),
          })
        }
      }
    }

    const artifacts: DeliveryArtifact[] = []
    if (Array.isArray(input.artifacts)) {
      for (const raw of input.artifacts.slice(0, MAX_ARTIFACTS)) {
        const title = raw?.title?.trim()
        const pathOrUrl = raw?.pathOrUrl?.trim()
        if (!title || !pathOrUrl)
          continue
        const id = randomUUID().slice(0, 8)
        const kind = inferArtifactKind(pathOrUrl, raw.kind)
        if (isHttpUrl(pathOrUrl)) {
          artifacts.push({ id, title, kind: 'url', url: pathOrUrl })
          continue
        }
        const resolved = resolveSourcePath(pathOrUrl, options?.workspaceDir)
        if (!resolved)
          continue
        const maxBytes = kind === 'video' || VIDEO_EXTS.has(extname(resolved).toLowerCase())
          ? MAX_VIDEO_ARTIFACT_BYTES
          : MAX_ARTIFACT_BYTES
        const copied = await copyManagedFile(filesDir, resolved, `art-${id}`, undefined, maxBytes)
        if (!copied)
          continue
        let previewText: string | undefined
        if (PREVIEWABLE_TEXT_EXTS.has(extname(copied.fileName).toLowerCase())) {
          const text = await readFile(join(filesDir, copied.fileName), 'utf8').catch(() => '')
          if (text.trim())
            previewText = text.slice(0, MAX_PREVIEW_CHARS)
        }
        artifacts.push({
          id,
          title,
          kind,
          fileName: copied.fileName,
          mimeType: copied.mimeType,
          url: visualArtifactUrl(visualId, copied.fileName),
          ...(previewText ? { previewText } : {}),
        })
      }
    }

    if (!headline && !highlights.length && !metrics.length && !steps.length && !changeOverview && !visuals.length && !artifacts.length)
      return null

    const pkg: DeliveryPackage = {
      version: 1,
      ticketId: visualId,
      headline,
      highlights,
      metrics,
      ...(steps.length ? { steps } : {}),
      ...(changeOverview ? { changeOverview } : {}),
      visuals,
      artifacts,
      createdAt: new Date().toISOString(),
    }

    if (options?.renderExports !== false) {
      const rendered = await renderDeliveryVisualExports(pkg, filesDir, {
        ticketId: visualId,
        title: options?.title ?? headline,
        projectName: options?.projectName,
        summary: options?.summary,
      }).catch(() => ({ mermaidFiles: new Map<string, string>() }))

      for (const visual of pkg.visuals) {
        if (visual.kind === 'mermaid') {
          const renderedFile = rendered.mermaidFiles.get(visual.id)
          if (renderedFile) {
            visual.renderedFileName = renderedFile
            visual.renderedUrl = visualArtifactUrl(visualId, renderedFile)
          }
        }
      }
      if ('exportedImageFile' in rendered && rendered.exportedImageFile) {
        pkg.exportedImage = {
          fileName: rendered.exportedImageFile,
          mimeType: 'image/png',
          url: visualArtifactUrl(visualId, rendered.exportedImageFile),
        }
      }
    }

    await writeFile(join(dir, 'manifest.json'), JSON.stringify(pkg, null, 2), 'utf8')
    return pkg
  },

  async loadVisualPackage(visualId: string): Promise<DeliveryPackage | null> {
    try {
      const raw = await readFile(join(visualPackageDir(visualId), 'manifest.json'), 'utf8')
      const parsed = JSON.parse(raw) as DeliveryPackage
      if (!parsed || parsed.version !== 1)
        return null
      return parsed
    }
    catch {
      return null
    }
  },

  async statVisualArtifactFile(visualId: string, fileName: string): Promise<DeliveryArtifactFileStat | null> {
    return statManagedFile(join(visualPackageDir(visualId), 'files'), fileName)
  },

  createVisualArtifactStream(visualId: string, fileName: string, range?: { start: number, end: number }): ReadStream | null {
    return openManagedFileStream(join(visualPackageDir(visualId), 'files'), fileName, range)
  },

  async readVisualArtifactFile(visualId: string, fileName: string): Promise<{ bytes: Buffer, mimeType: string, fileName: string } | null> {
    if (!isSafeFileName(fileName))
      return null
    const fullPath = join(visualPackageDir(visualId), 'files', fileName)
    try {
      const bytes = await readFile(fullPath)
      return { bytes, mimeType: mimeForFile(fileName), fileName }
    }
    catch {
      return null
    }
  },
})
