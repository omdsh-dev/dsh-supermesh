import type {
  MemoryEntry,
  MemoryLimits,
  MemoryLimitsSource,
  MemoryQuota,
  MemorySection,
  MemorySnapshot,
  MemoryUpsertInput,
} from '@/service/memory.types'
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { DSH_PLUGIN_HOME } from '@/config/paths'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { DEFAULT_MEMORY_LIMITS, MEMORY_LIMIT_BOUNDS } from '@/service/memory.types'
import { setting } from '@/service/setting'
import { storage } from '@/storage'
import { defineService } from '@/utils/service'

export { DEFAULT_MEMORY_LIMITS, MEMORY_LIMIT_BOUNDS }

const SECTION_ORDER: readonly MemorySection[] = ['facts', 'people', 'groups', 'decisions']

const SECTION_TITLES: Record<MemorySection, string> = {
  facts: '业务事实',
  people: '人物与偏好',
  groups: '群聊约定',
  decisions: '近期决策',
}

const TITLE_TO_SECTION: Record<string, MemorySection> = {
  业务事实: 'facts',
  facts: 'facts',
  人物与偏好: 'people',
  人物偏好: 'people',
  people: 'people',
  群聊约定: 'groups',
  群约定: 'groups',
  groups: 'groups',
  近期决策: 'decisions',
  decisions: 'decisions',
}

const ENTRY_LINE_RE = /^-\s+\[([\w-]{2,32})\]\s+\((\d{4}-\d{2}-\d{2})\)\s+(\S.*)$/
const MAIN_AGENT_ID_SAFE_RE = /^[\w-]{1,64}$/

const writeLocks = new Map<string, Promise<unknown>>()

function memoryRoot(customRoot?: string): string {
  if (customRoot)
    return customRoot
  const worker = process.env.VITEST_POOL_ID ?? process.env.VITEST_WORKER_ID
  if (worker)
    return join(process.cwd(), '.temp', `memory-worker-${worker}`)
  return join(DSH_PLUGIN_HOME, 'memory')
}

function sanitizeAgentId(mainAgentId?: string | null): string {
  const trimmed = (mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID
  if (!MAIN_AGENT_ID_SAFE_RE.test(trimmed))
    throw new TypeError('invalid_main_agent_id')
  return trimmed
}

function memoryFilePath(mainAgentId: string, customRoot?: string): string {
  return join(memoryRoot(customRoot), mainAgentId, 'MEMORY.md')
}

function serializeWrite<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = writeLocks.get(key) ?? Promise.resolve()
  const task = previous.then(fn)
  const barrier = task.then(() => undefined, () => undefined)
  writeLocks.set(key, barrier)
  return task.finally(() => {
    if (writeLocks.get(key) === barrier)
      writeLocks.delete(key)
  })
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function generateEntryId(existing: readonly MemoryEntry[]): string {
  const used = new Set(existing.map(item => item.id))
  for (let i = 0; i < 8; i++) {
    const candidate = `m-${randomBytes(3).toString('hex')}`
    if (!used.has(candidate))
      return candidate
  }
  return `m-${randomBytes(6).toString('hex')}`
}

function normalizeContent(raw: string): string {
  return raw.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim()
}

export function isMemorySection(value: string): value is MemorySection {
  return value === 'facts' || value === 'people' || value === 'groups' || value === 'decisions'
}

export function parseMemoryMarkdown(markdown: string): MemoryEntry[] {
  const entries: MemoryEntry[] = []
  const seen = new Set<string>()
  let currentSection: MemorySection = 'facts'
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line)
      continue
    if (line.startsWith('## ')) {
      const heading = line.slice(3).trim().toLowerCase()
      const matched = TITLE_TO_SECTION[line.slice(3).trim()] ?? TITLE_TO_SECTION[heading]
      if (matched)
        currentSection = matched
      continue
    }
    if (!line.startsWith('- '))
      continue
    const structured = ENTRY_LINE_RE.exec(line)
    if (structured) {
      const id = structured[1]!.trim()
      const updatedAt = structured[2]!
      const content = normalizeContent(structured[3]!)
      if (!content || seen.has(id))
        continue
      seen.add(id)
      entries.push({ id, section: currentSection, content, updatedAt })
      continue
    }
    const plain = normalizeContent(line.slice(2))
    if (!plain)
      continue
    const id = generateEntryId(entries)
    seen.add(id)
    entries.push({ id, section: currentSection, content: plain, updatedAt: todayDate() })
  }
  return entries
}

export function renderMemoryMarkdown(
  mainAgentId: string,
  entries: readonly MemoryEntry[],
  limits: MemoryLimits = DEFAULT_MEMORY_LIMITS,
): string {
  const lines: string[] = [
    `# 主代理记忆 · ${mainAgentId}`,
    `<!-- supermesh-memory v1 | maxEntries=${limits.maxEntries} | maxEntryChars=${limits.maxEntryChars} | maxTotalChars=${limits.maxTotalChars} -->`,
  ]
  for (const section of SECTION_ORDER) {
    const group = entries.filter(item => item.section === section)
    lines.push('', `## ${SECTION_TITLES[section]}`)
    for (const entry of group)
      lines.push(`- [${entry.id}] (${entry.updatedAt}) ${entry.content}`)
  }
  return `${lines.join('\n').trimEnd()}\n`
}

function buildQuota(entries: readonly MemoryEntry[], markdown: string, limits: MemoryLimits): MemoryQuota {
  return {
    entries: entries.length,
    maxEntries: limits.maxEntries,
    totalChars: markdown.length,
    maxTotalChars: limits.maxTotalChars,
    maxEntryChars: limits.maxEntryChars,
  }
}

async function readRawMemory(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, 'utf8')
  }
  catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
      return null
    throw error
  }
}

async function writeAtomic(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true })
  const tempPath = `${filePath}.${randomBytes(4).toString('hex')}.tmp`
  await writeFile(tempPath, content, 'utf8')
  await rename(tempPath, filePath)
}

function validateEntries(
  mainAgentId: string,
  entries: readonly MemoryEntry[],
  limits: MemoryLimits,
): string {
  if (entries.length > limits.maxEntries)
    throw new Error(`memory_entries_limit_exceeded: 最多保存 ${limits.maxEntries} 条记忆，当前已有 ${entries.length} 条；请先合并更新（memory_upsert 带 id）或删除过时记忆（memory_delete）`)
  for (const entry of entries) {
    if (!entry.content)
      throw new Error('memory_content_empty')
    if (entry.content.length > limits.maxEntryChars)
      throw new Error(`memory_entry_too_long: 单条记忆最长 ${limits.maxEntryChars} 字，当前 ${entry.content.length} 字，请精简后再保存`)
  }
  const markdown = renderMemoryMarkdown(mainAgentId, entries, limits)
  if (markdown.length > limits.maxTotalChars)
    throw new Error(`memory_total_chars_exceeded: 记忆总长度上限 ${limits.maxTotalChars} 字，当前将达到 ${markdown.length} 字；请先精简或淘汰旧记忆`)
  return markdown
}

function memoryLimitsStorageKey(mainAgentId: string): string {
  return `memory-limits:${mainAgentId}.json`
}

function validateMemoryLimitsPatch(patch: Partial<MemoryLimits>): Partial<MemoryLimits> {
  const result: Partial<MemoryLimits> = {}
  const entries = Object.entries(patch)
  if (entries.length === 0)
    throw new TypeError('invalid_memory_limits')
  for (const [key, value] of entries) {
    if (!Object.hasOwn(MEMORY_LIMIT_BOUNDS, key))
      throw new TypeError('invalid_memory_limits')
    const [min, max] = MEMORY_LIMIT_BOUNDS[key as keyof typeof MEMORY_LIMIT_BOUNDS]
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max)
      throw new TypeError(`invalid_memory_limits: ${key} must be an integer between ${min} and ${max}`)
    result[key as keyof MemoryLimits] = value
  }
  return result
}

async function resolveEffectiveLimits(
  mainAgentId: string,
  explicitLimits?: MemoryLimits,
): Promise<{ limits: MemoryLimits, limitsSource: MemoryLimitsSource }> {
  if (explicitLimits)
    return { limits: explicitLimits, limitsSource: 'override' }
  const globalLimits = (await setting.load().catch(() => null))?.memoryLimits ?? DEFAULT_MEMORY_LIMITS
  const stored = await storage.getItem<Partial<MemoryLimits>>(memoryLimitsStorageKey(mainAgentId)).catch(() => null)
  if (stored && typeof stored === 'object' && !Array.isArray(stored) && Object.keys(stored).length > 0) {
    const clamp = (raw: unknown, fallback: number, [min, max]: readonly [number, number]): number =>
      typeof raw === 'number' && Number.isInteger(raw) ? Math.max(min, Math.min(max, raw)) : fallback
    return {
      limits: {
        maxEntries: clamp(stored.maxEntries, globalLimits.maxEntries, MEMORY_LIMIT_BOUNDS.maxEntries),
        maxEntryChars: clamp(stored.maxEntryChars, globalLimits.maxEntryChars, MEMORY_LIMIT_BOUNDS.maxEntryChars),
        maxTotalChars: clamp(stored.maxTotalChars, globalLimits.maxTotalChars, MEMORY_LIMIT_BOUNDS.maxTotalChars),
      },
      limitsSource: 'override',
    }
  }
  return { limits: { ...globalLimits }, limitsSource: 'global' }
}

export const memory = defineService({
  async getLimits(mainAgentId?: string | null): Promise<{ limits: MemoryLimits, limitsSource: MemoryLimitsSource }> {
    const id = sanitizeAgentId(mainAgentId)
    return resolveEffectiveLimits(id)
  },

  async setLimits(
    mainAgentId: string | null | undefined,
    patch: Partial<MemoryLimits> | null,
  ): Promise<{ limits: MemoryLimits, limitsSource: MemoryLimitsSource }> {
    const id = sanitizeAgentId(mainAgentId)
    const key = memoryLimitsStorageKey(id)
    if (patch === null) {
      await storage.removeItem(key)
      return resolveEffectiveLimits(id)
    }
    const validated = validateMemoryLimitsPatch(patch)
    const existing = await storage.getItem<Partial<MemoryLimits>>(key).catch(() => null)
    const next = { ...(existing && typeof existing === 'object' ? existing : {}), ...validated }
    await storage.setItem(key, next)
    return resolveEffectiveLimits(id)
  },

  async read(mainAgentId?: string | null, options?: { rootDir?: string, limits?: MemoryLimits }): Promise<MemorySnapshot> {
    const id = sanitizeAgentId(mainAgentId)
    const { limits, limitsSource } = await resolveEffectiveLimits(id, options?.limits)
    const filePath = memoryFilePath(id, options?.rootDir)
    const raw = await readRawMemory(filePath)
    const entries = raw === null ? [] : parseMemoryMarkdown(raw)
    const markdown = raw === null ? renderMemoryMarkdown(id, [], limits) : renderMemoryMarkdown(id, entries, limits)
    return {
      mainAgentId: id,
      filePath,
      markdown,
      entries,
      quota: buildQuota(entries, markdown, limits),
      limitsSource,
    }
  },

  async upsert(mainAgentId: string | null | undefined, input: MemoryUpsertInput, options?: { rootDir?: string, limits?: MemoryLimits }): Promise<{ entry: MemoryEntry, snapshot: MemorySnapshot }> {
    const id = sanitizeAgentId(mainAgentId)
    const { limits, limitsSource } = await resolveEffectiveLimits(id, options?.limits)
    if (!isMemorySection(input.section))
      throw new TypeError('invalid_memory_section')
    const content = normalizeContent(input.content)
    if (!content)
      throw new TypeError('memory_content_empty')
    if (content.length > limits.maxEntryChars)
      throw new Error(`memory_entry_too_long: 单条记忆最长 ${limits.maxEntryChars} 字，当前 ${content.length} 字，请精简后再保存`)

    const filePath = memoryFilePath(id, options?.rootDir)
    return serializeWrite(filePath, async () => {
      const raw = await readRawMemory(filePath)
      const existing = raw === null ? [] : parseMemoryMarkdown(raw)
      const date = todayDate()
      const requestedId = input.id?.trim()
      const idx = requestedId ? existing.findIndex(item => item.id === requestedId) : -1
      let entry: MemoryEntry
      let next: MemoryEntry[]
      if (idx >= 0) {
        entry = { id: existing[idx]!.id, section: input.section, content, updatedAt: date }
        next = existing.map((item, i) => i === idx ? entry : item)
      }
      else {
        const entryId = requestedId && /^[\w-]{2,32}$/.test(requestedId) ? requestedId : generateEntryId(existing)
        entry = { id: entryId, section: input.section, content, updatedAt: date }
        next = [...existing, entry]
      }
      const markdown = validateEntries(id, next, limits)
      await writeAtomic(filePath, markdown)
      return {
        entry,
        snapshot: {
          mainAgentId: id,
          filePath,
          markdown,
          entries: next,
          quota: buildQuota(next, markdown, limits),
          limitsSource,
        },
      }
    })
  },

  async remove(mainAgentId: string | null | undefined, entryId: string, options?: { rootDir?: string, limits?: MemoryLimits }): Promise<{ removed: boolean, snapshot: MemorySnapshot }> {
    const id = sanitizeAgentId(mainAgentId)
    const { limits, limitsSource } = await resolveEffectiveLimits(id, options?.limits)
    const targetId = entryId.trim()
    if (!targetId)
      throw new TypeError('invalid_memory_entry_id')
    const filePath = memoryFilePath(id, options?.rootDir)
    return serializeWrite(filePath, async () => {
      const raw = await readRawMemory(filePath)
      const existing = raw === null ? [] : parseMemoryMarkdown(raw)
      const next = existing.filter(item => item.id !== targetId)
      const removed = next.length !== existing.length
      const markdown = renderMemoryMarkdown(id, next, limits)
      if (removed)
        await writeAtomic(filePath, markdown)
      return {
        removed,
        snapshot: {
          mainAgentId: id,
          filePath,
          markdown,
          entries: next,
          quota: buildQuota(next, markdown, limits),
          limitsSource,
        },
      }
    })
  },

  async replaceMarkdown(mainAgentId: string | null | undefined, rawMarkdown: string, options?: { rootDir?: string, limits?: MemoryLimits }): Promise<MemorySnapshot> {
    const id = sanitizeAgentId(mainAgentId)
    const { limits, limitsSource } = await resolveEffectiveLimits(id, options?.limits)
    const filePath = memoryFilePath(id, options?.rootDir)
    return serializeWrite(filePath, async () => {
      const entries = parseMemoryMarkdown(rawMarkdown)
      const markdown = validateEntries(id, entries, limits)
      await writeAtomic(filePath, markdown)
      return {
        mainAgentId: id,
        filePath,
        markdown,
        entries,
        quota: buildQuota(entries, markdown, limits),
        limitsSource,
      }
    })
  },

  async clear(mainAgentId?: string | null, options?: { rootDir?: string }): Promise<void> {
    const id = sanitizeAgentId(mainAgentId)
    const filePath = memoryFilePath(id, options?.rootDir)
    await serializeWrite(filePath, async () => {
      await rm(filePath, { force: true })
    })
  },

  async buildInjectionText(mainAgentId?: string | null, options?: { rootDir?: string, limits?: MemoryLimits }): Promise<string | null> {
    const snapshot = await memory.read(mainAgentId, options)
    if (snapshot.entries.length === 0)
      return null
    const header = `[持久记忆 · 主代理 ${snapshot.mainAgentId}（${snapshot.quota.entries}/${snapshot.quota.maxEntries} 条，${snapshot.quota.totalChars}/${snapshot.quota.maxTotalChars} 字）]`
    const body = snapshot.markdown.trim()
    const footer = '以上为跨会话持久记忆（不含向量检索），请作为长期事实与约定参考；如有变更请通过 memory_upsert / memory_delete 精简维护。'
    return `${header}\n${body}\n\n${footer}`
  },
})
