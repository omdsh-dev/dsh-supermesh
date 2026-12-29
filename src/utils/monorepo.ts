import { lstat, readdir, readFile } from 'node:fs/promises'
import { join, posix, resolve } from 'node:path'

export type MonorepoTool = 'pnpm' | 'npm' | 'yarn' | 'turbo' | 'nx' | 'lerna' | 'cargo' | 'go' | 'uv' | 'git-submodules'

export interface MonorepoPackageInfo {
  path: string
  name: string | null
}

export interface MonorepoInfo {
  tool: MonorepoTool
  tools: MonorepoTool[]
  packages: MonorepoPackageInfo[]
  totalPackages: number
  truncated: boolean
}

const DEFAULT_MAX_PACKAGES = 40
const MAX_GLOB_DEPTH = 4
const CACHE_TTL_MS = 30_000
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.agents',
  '.turbo',
  '.next',
  '.nuxt',
  '.output',
  '.cache',
  'dist',
  'build',
  'out',
  'target',
  'coverage',
  'vendor',
])

const monorepoCache = new Map<string, { value: MonorepoInfo | null, expiresAt: number }>()

export function clearMonorepoCache(): void {
  monorepoCache.clear()
}

async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, 'utf8')
  }
  catch {
    return null
  }
}

async function isDirectory(target: string): Promise<boolean> {
  const stat = await lstat(target).catch(() => undefined)
  return Boolean(stat?.isDirectory())
}

function unquote(raw: string): string {
  const trimmed = raw.trim()
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith('\'') && trimmed.endsWith('\'')))
    return trimmed.slice(1, -1).trim()
  return trimmed
}

export function parsePnpmWorkspaceYaml(content: string): string[] {
  const patterns: string[] = []
  const lines = content.split(/\r?\n/)
  let inPackages = false
  let baseIndent = -1

  for (const rawLine of lines) {
    const commentStripped = rawLine.replace(/\s+#.*$/, '')
    const trimmed = commentStripped.trim()
    if (!trimmed || trimmed.startsWith('#'))
      continue

    const indent = rawLine.length - rawLine.trimStart().length
    if (!inPackages) {
      const inlineMatch = /^packages\s*:\s*\[([^\]]*)\]$/.exec(trimmed)
      if (inlineMatch) {
        for (const item of inlineMatch[1]!.split(',')) {
          const cleaned = unquote(item)
          if (cleaned)
            patterns.push(cleaned)
        }
        break
      }
      if (/^packages\s*:\s*$/.test(trimmed)) {
        inPackages = true
        baseIndent = indent
      }
      continue
    }

    if (indent <= baseIndent && !trimmed.startsWith('-'))
      break
    if (trimmed.startsWith('-')) {
      const value = unquote(trimmed.slice(1))
      if (value)
        patterns.push(value)
    }
  }
  return patterns
}

export function parseCargoWorkspaceToml(content: string): { isWorkspace: boolean, members: string[], exclude: string[] } {
  const sectionRe = /^\s*\[([^\]]+)\]\s*$/
  const lines = content.split(/\r?\n/)
  let inWorkspace = false
  const workspaceLines: string[] = []
  for (const line of lines) {
    const match = sectionRe.exec(line)
    if (match) {
      inWorkspace = match[1]!.trim() === 'workspace'
      continue
    }
    if (inWorkspace)
      workspaceLines.push(line)
  }
  if (workspaceLines.length === 0)
    return { isWorkspace: false, members: [], exclude: [] }

  const block = workspaceLines
    .map(line => line.replace(/#.*$/, ''))
    .join('\n')
  const extractArray = (key: string): string[] => {
    const re = new RegExp(`\\b${key}\\s*=\\s*\\[([\\s\\S]*?)\\]`)
    const match = re.exec(block)
    if (!match)
      return []
    const items: string[] = []
    const stringRe = /"([^"]+)"|'([^']+)'/g
    for (let m = stringRe.exec(match[1]!); m !== null; m = stringRe.exec(match[1]!)) {
      const value = (m[1] ?? m[2] ?? '').trim()
      if (value)
        items.push(value)
    }
    return items
  }
  return {
    isWorkspace: true,
    members: extractArray('members'),
    exclude: extractArray('exclude'),
  }
}

export function parseGoWork(content: string): string[] {
  const dirs: string[] = []
  const lines = content.split(/\r?\n/)
  let inUseBlock = false
  for (const rawLine of lines) {
    const line = rawLine.replace(/\/\/.*$/, '').trim()
    if (!line)
      continue
    if (inUseBlock) {
      if (line.startsWith(')')) {
        inUseBlock = false
        continue
      }
      const value = unquote(line)
      if (value)
        dirs.push(value)
      continue
    }
    if (/^use\s*\($/.test(line)) {
      inUseBlock = true
      continue
    }
    const single = /^use\s+(\S.*)$/.exec(line)
    if (single) {
      const value = unquote(single[1]!)
      if (value && !value.startsWith('('))
        dirs.push(value)
    }
  }
  return dirs
}

export function parseUvWorkspaceToml(content: string): { isWorkspace: boolean, members: string[], exclude: string[] } {
  const sectionRe = /^\s*\[([^\]]+)\]\s*$/
  const lines = content.split(/\r?\n/)
  let inWorkspace = false
  const workspaceLines: string[] = []
  for (const line of lines) {
    const match = sectionRe.exec(line)
    if (match) {
      inWorkspace = match[1]!.trim() === 'tool.uv.workspace'
      continue
    }
    if (inWorkspace)
      workspaceLines.push(line)
  }
  if (workspaceLines.length === 0)
    return { isWorkspace: false, members: [], exclude: [] }

  const block = workspaceLines
    .map(line => line.replace(/#.*$/, ''))
    .join('\n')
  const extractArray = (key: string): string[] => {
    const re = new RegExp(`\\b${key}\\s*=\\s*\\[([\\s\\S]*?)\\]`)
    const match = re.exec(block)
    if (!match)
      return []
    const items: string[] = []
    const stringRe = /"([^"]+)"|'([^']+)'/g
    for (let m = stringRe.exec(match[1]!); m !== null; m = stringRe.exec(match[1]!)) {
      const value = (m[1] ?? m[2] ?? '').trim()
      if (value)
        items.push(value)
    }
    return items
  }
  return {
    isWorkspace: true,
    members: extractArray('members'),
    exclude: extractArray('exclude'),
  }
}

export function parseGitmodules(content: string): { path: string, name: string | null }[] {
  const entries: { path: string, name: string | null }[] = []
  const lines = content.split(/\r?\n/)
  let currentName: string | null = null
  let currentPath: string | null = null

  const flush = () => {
    if (!currentPath)
      return
    const cleaned = currentPath
      .trim()
      .replaceAll('\\', '/')
      .replace(/^\.\/+/, '')
      .replace(/^\/+/, '')
      .replace(/\/+$/, '')
    if (!cleaned || cleaned === '.' || cleaned.split('/').includes('..'))
      return
    const normalizedName = currentName && currentName !== cleaned ? currentName : null
    entries.push({ path: cleaned, name: normalizedName })
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith(';'))
      continue
    const headerMatch = /^\[submodule\s+"([^"]+)"\]\s*$/.exec(trimmed)
    if (headerMatch) {
      flush()
      currentName = headerMatch[1]!.trim() || null
      currentPath = null
      continue
    }
    if (trimmed.startsWith('[')) {
      flush()
      currentName = null
      currentPath = null
      continue
    }
    if (currentName !== null) {
      const pathMatch = /^path\s*=\s*(\S.*)$/.exec(trimmed)
      if (pathMatch)
        currentPath = unquote(pathMatch[1]!)
    }
  }
  flush()
  return entries
}

function normalizePattern(raw: string): { negated: boolean, segments: string[] } | null {
  let text = raw.trim().replaceAll('\\', '/')
  if (!text)
    return null
  const negated = text.startsWith('!')
  if (negated)
    text = text.slice(1).trim()
  text = text.replace(/^\.\/+/, '').replace(/^\/+/, '').replace(/\/+$/, '')
  if (!text || text === '.')
    return null
  const segments = text.split('/').filter(Boolean)
  if (segments.length === 0 || segments.includes('..'))
    return null
  return { negated, segments }
}

function segmentMatches(pattern: string, value: string): boolean {
  if (pattern === '*')
    return true
  if (!pattern.includes('*'))
    return pattern === value
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '[^/]*')
  return new RegExp(`^${escaped}$`).test(value)
}

function matchesSegments(pattern: readonly string[], relSegments: readonly string[]): boolean {
  const matchAt = (pi: number, si: number): boolean => {
    if (pi === pattern.length)
      return si === relSegments.length
    if (pattern[pi] === '**') {
      if (matchAt(pi + 1, si))
        return true
      return si < relSegments.length && matchAt(pi, si + 1)
    }
    if (si >= relSegments.length)
      return false
    return segmentMatches(pattern[pi]!, relSegments[si]!) && matchAt(pi + 1, si + 1)
  }
  return matchAt(0, 0)
}

async function expandPositivePattern(root: string, segments: readonly string[], maxCandidates: number): Promise<string[]> {
  const results: string[] = []

  const walk = async (currentAbs: string, currentRel: string[], segIndex: number, depth: number): Promise<void> => {
    if (results.length >= maxCandidates || depth > MAX_GLOB_DEPTH)
      return
    if (segIndex >= segments.length) {
      if (currentRel.length > 0 && await isDirectory(currentAbs))
        results.push(posix.join(...currentRel))
      return
    }

    const seg = segments[segIndex]!
    if (seg === '**') {
      // Zero-segment match
      await walk(currentAbs, currentRel, segIndex + 1, depth)
      if (results.length >= maxCandidates || depth >= MAX_GLOB_DEPTH)
        return
      const entries = await readdir(currentAbs, { withFileTypes: true }).catch(() => [])
      for (const entry of entries) {
        if (results.length >= maxCandidates)
          break
        if (!entry.isDirectory() || SKIP_DIRS.has(entry.name) || entry.name.startsWith('.'))
          continue
        await walk(join(currentAbs, entry.name), [...currentRel, entry.name], segIndex, depth + 1)
      }
      return
    }

    if (!seg.includes('*')) {
      if (SKIP_DIRS.has(seg))
        return
      const nextAbs = join(currentAbs, seg)
      if (await isDirectory(nextAbs))
        await walk(nextAbs, [...currentRel, seg], segIndex + 1, depth + 1)
      return
    }

    const entries = await readdir(currentAbs, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (results.length >= maxCandidates)
        break
      if (!entry.isDirectory() || SKIP_DIRS.has(entry.name))
        continue
      if (entry.name.startsWith('.') && !seg.startsWith('.'))
        continue
      if (!segmentMatches(seg, entry.name))
        continue
      await walk(join(currentAbs, entry.name), [...currentRel, entry.name], segIndex + 1, depth + 1)
    }
  }

  await walk(root, [], 0, 0)
  return results
}

async function inspectPackageDir(root: string, relPath: string, kind: 'js' | 'cargo' | 'go' | 'python' | 'any'): Promise<MonorepoPackageInfo | null> {
  const dir = join(root, ...relPath.split('/'))

  if (kind === 'js' || kind === 'any') {
    const pkgText = await readTextIfExists(join(dir, 'package.json'))
    if (pkgText !== null) {
      try {
        const parsed = JSON.parse(pkgText) as { name?: unknown }
        const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : null
        return { path: relPath, name }
      }
      catch {
        return { path: relPath, name: null }
      }
    }
    const projectJsonText = await readTextIfExists(join(dir, 'project.json'))
    if (projectJsonText !== null) {
      try {
        const parsed = JSON.parse(projectJsonText) as { name?: unknown }
        const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : null
        return { path: relPath, name }
      }
      catch {
        return { path: relPath, name: null }
      }
    }
  }

  if (kind === 'cargo' || kind === 'any') {
    const cargoText = await readTextIfExists(join(dir, 'Cargo.toml'))
    if (cargoText !== null) {
      const nameMatch = /^\s*name\s*=\s*["']([^"']+)["']/m.exec(cargoText)
      return { path: relPath, name: nameMatch?.[1]?.trim() || null }
    }
  }

  if (kind === 'go' || kind === 'any') {
    const goModText = await readTextIfExists(join(dir, 'go.mod'))
    if (goModText !== null) {
      const modMatch = /^\s*module\s+(\S+)/m.exec(goModText)
      return { path: relPath, name: modMatch?.[1]?.trim() || null }
    }
  }

  if (kind === 'python' || kind === 'any') {
    const pyprojectText = await readTextIfExists(join(dir, 'pyproject.toml'))
    if (pyprojectText !== null) {
      const nameMatch = /^\s*name\s*=\s*["']([^"']+)["']/m.exec(pyprojectText)
      return { path: relPath, name: nameMatch?.[1]?.trim() || null }
    }
  }

  return null
}

async function detectMonorepoUncached(directory: string, maxPackages: number): Promise<MonorepoInfo | null> {
  const root = resolve(directory)
  if (!(await isDirectory(root)))
    return null

  const [pnpmYaml, pkgJsonRaw, lernaJsonRaw, turboJsonRaw, nxJsonRaw, cargoTomlRaw, goWorkRaw, pyprojectTomlRaw, gitmodulesRaw, yarnLockExists] = await Promise.all([
    readTextIfExists(join(root, 'pnpm-workspace.yaml')),
    readTextIfExists(join(root, 'package.json')),
    readTextIfExists(join(root, 'lerna.json')),
    readTextIfExists(join(root, 'turbo.json')),
    readTextIfExists(join(root, 'nx.json')),
    readTextIfExists(join(root, 'Cargo.toml')),
    readTextIfExists(join(root, 'go.work')),
    readTextIfExists(join(root, 'pyproject.toml')),
    readTextIfExists(join(root, '.gitmodules')),
    readTextIfExists(join(root, 'yarn.lock')).then(v => v !== null),
  ])

  const tools: MonorepoTool[] = []
  const jsPatterns: string[] = []
  const cargoPatterns: string[] = []
  const cargoExcludes: string[] = []
  const goDirs: string[] = []
  const uvPatterns: string[] = []
  const uvExcludes: string[] = []
  const submodules: { path: string, name: string | null }[] = []
  let hasWorkspaceDeclaration = false

  if (pnpmYaml !== null) {
    const parsed = parsePnpmWorkspaceYaml(pnpmYaml)
    if (parsed.length > 0) {
      tools.push('pnpm')
      jsPatterns.push(...parsed)
      hasWorkspaceDeclaration = true
    }
  }

  if (pkgJsonRaw !== null) {
    try {
      const pkg = JSON.parse(pkgJsonRaw) as {
        workspaces?: unknown
        packageManager?: unknown
      }
      const rawWs = Array.isArray(pkg.workspaces)
        ? pkg.workspaces
        : (pkg.workspaces && typeof pkg.workspaces === 'object' && Array.isArray((pkg.workspaces as { packages?: unknown }).packages))
            ? (pkg.workspaces as { packages: unknown[] }).packages
            : []
      const wsPatterns = rawWs.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      if (wsPatterns.length > 0) {
        hasWorkspaceDeclaration = true
        jsPatterns.push(...wsPatterns)
        const pm = typeof pkg.packageManager === 'string' ? pkg.packageManager.toLowerCase() : ''
        const detectedJsTool: MonorepoTool = pm.startsWith('pnpm@')
          ? 'pnpm'
          : (pm.startsWith('yarn@') || yarnLockExists)
              ? 'yarn'
              : 'npm'
        if (!tools.includes(detectedJsTool))
          tools.push(detectedJsTool)
      }
    }
    catch {}
  }

  if (lernaJsonRaw !== null) {
    try {
      const lerna = JSON.parse(lernaJsonRaw) as { packages?: unknown }
      const lernaPatterns = Array.isArray(lerna.packages)
        ? lerna.packages.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : ['packages/*']
      if (lernaPatterns.length > 0) {
        hasWorkspaceDeclaration = true
        jsPatterns.push(...lernaPatterns)
        if (!tools.includes('lerna'))
          tools.push('lerna')
      }
    }
    catch {}
  }

  if (turboJsonRaw !== null && !tools.includes('turbo'))
    tools.push('turbo')

  if (nxJsonRaw !== null) {
    if (!tools.includes('nx'))
      tools.push('nx')
    if (!hasWorkspaceDeclaration) {
      jsPatterns.push('apps/*', 'packages/*', 'libs/*')
      hasWorkspaceDeclaration = true
    }
  }

  if (cargoTomlRaw !== null) {
    const cargo = parseCargoWorkspaceToml(cargoTomlRaw)
    if (cargo.isWorkspace) {
      hasWorkspaceDeclaration = true
      if (!tools.includes('cargo'))
        tools.push('cargo')
      cargoPatterns.push(...cargo.members)
      cargoExcludes.push(...cargo.exclude)
    }
  }

  if (goWorkRaw !== null) {
    const parsedGo = parseGoWork(goWorkRaw)
    if (parsedGo.length > 0) {
      hasWorkspaceDeclaration = true
      if (!tools.includes('go'))
        tools.push('go')
      goDirs.push(...parsedGo)
    }
  }

  if (pyprojectTomlRaw !== null) {
    const uv = parseUvWorkspaceToml(pyprojectTomlRaw)
    if (uv.isWorkspace) {
      hasWorkspaceDeclaration = true
      if (!tools.includes('uv'))
        tools.push('uv')
      uvPatterns.push(...uv.members)
      uvExcludes.push(...uv.exclude)
    }
  }

  if (gitmodulesRaw !== null) {
    const parsedSubmodules = parseGitmodules(gitmodulesRaw)
    if (parsedSubmodules.length > 0) {
      hasWorkspaceDeclaration = true
      if (!tools.includes('git-submodules'))
        tools.push('git-submodules')
      submodules.push(...parsedSubmodules)
    }
  }

  if (!hasWorkspaceDeclaration || tools.length === 0)
    return null

  const candidateCap = Math.max(maxPackages * 4, 200)
  const resolvedByPath = new Map<string, MonorepoPackageInfo>()

  const resolvePatterns = async (
    rawPatterns: readonly string[],
    rawExcludes: readonly string[],
    kind: 'js' | 'cargo' | 'go' | 'python',
  ): Promise<void> => {
    const parsed = rawPatterns.map(normalizePattern).filter((item): item is NonNullable<typeof item> => Boolean(item))
    const positives = parsed.filter(item => !item.negated)
    const negatives = [
      ...parsed.filter(item => item.negated),
      ...rawExcludes.map(normalizePattern).filter((item): item is NonNullable<typeof item> => Boolean(item)),
    ]

    const candidatePaths = new Set<string>()
    for (const pat of positives) {
      const found = await expandPositivePattern(root, pat.segments, candidateCap)
      for (const rel of found) {
        const segs = rel.split('/')
        if (negatives.some(neg => matchesSegments(neg.segments, segs)))
          continue
        candidatePaths.add(rel)
      }
    }

    const inspected = await Promise.all(
      [...candidatePaths].map(rel => inspectPackageDir(root, rel, kind)),
    )
    for (const pkg of inspected) {
      if (pkg && !resolvedByPath.has(pkg.path))
        resolvedByPath.set(pkg.path, pkg)
    }
  }

  const resolveSubmodules = async (): Promise<void> => {
    const inspected = await Promise.all(
      submodules.slice(0, candidateCap).map(async (entry): Promise<MonorepoPackageInfo> => {
        const detected = await inspectPackageDir(root, entry.path, 'any')
        return {
          path: entry.path,
          name: detected?.name ?? entry.name,
        }
      }),
    )
    for (const pkg of inspected) {
      if (!resolvedByPath.has(pkg.path))
        resolvedByPath.set(pkg.path, pkg)
    }
  }

  await Promise.all([
    jsPatterns.length > 0 ? resolvePatterns(jsPatterns, [], 'js') : Promise.resolve(),
    cargoPatterns.length > 0 ? resolvePatterns(cargoPatterns, cargoExcludes, 'cargo') : Promise.resolve(),
    goDirs.length > 0 ? resolvePatterns(goDirs, [], 'go') : Promise.resolve(),
    uvPatterns.length > 0 ? resolvePatterns(uvPatterns, uvExcludes, 'python') : Promise.resolve(),
    submodules.length > 0 ? resolveSubmodules() : Promise.resolve(),
  ])

  const allPackages = [...resolvedByPath.values()].sort((a, b) => a.path.localeCompare(b.path))
  // If nx.json was the only indicator and no packages matched, avoid false positives.
  if (allPackages.length === 0 && tools.length === 1 && tools[0] === 'nx')
    return null

  return {
    tool: tools[0]!,
    tools,
    packages: allPackages.slice(0, maxPackages),
    totalPackages: allPackages.length,
    truncated: allPackages.length > maxPackages,
  }
}

export async function detectMonorepo(
  directory: string,
  options?: { maxPackages?: number, fresh?: boolean },
): Promise<MonorepoInfo | null> {
  const maxPackages = options?.maxPackages ?? DEFAULT_MAX_PACKAGES
  const key = `${resolve(directory)}\0${maxPackages}`
  if (!options?.fresh) {
    const cached = monorepoCache.get(key)
    if (cached && cached.expiresAt > Date.now())
      return cached.value
  }
  const value = await detectMonorepoUncached(directory, maxPackages).catch(() => null)
  monorepoCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS })
  return value
}

export function formatMonorepoSummary(info: MonorepoInfo, maxListed = 10): string {
  const toolLabel = info.tools.join('+')
  if (info.packages.length === 0)
    return `${toolLabel} monorepo`
  const listed = info.packages.slice(0, maxListed).map(pkg => pkg.name ? `${pkg.path} (${pkg.name})` : pkg.path)
  const suffix = info.totalPackages > listed.length ? ` 等共 ${info.totalPackages} 个子包` : ''
  return `${toolLabel} monorepo (${info.totalPackages} packages): ${listed.join(', ')}${suffix}`
}
