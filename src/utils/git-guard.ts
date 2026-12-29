const GIT_PUSH = /(?<![\w-])git(?:\s+(?:-c\s+\S+|--[\w-]+(?:=\S+)?))*\s+push\b/i
const GIT_SPAWN_PUSH = /\b(?:execFile|execFileSync|exec|execSync|spawn|spawnSync|execa)\s*\(\s*['"`]git['"`][^\n]*?['"`]push['"`]/i
const CLI_CALL = /(?<![\w-])(?:gh|glab)(?![\w-])/i
const CLI_WRITE_OPERATION = /(?:^|[\s'"`(,[\]])(?:pr\s+(?:create|merge|edit|close|comment|review)|mr\s+(?:create|merge|edit|close|note|approve)|repo\s+(?:create|delete|edit|fork)|release\s+create|issue\s+(?:create|close|edit|comment)|auth\s+(?:login|logout|refresh|switch|setup-git))/i
const CLI_API_CALL = /(?:^|[\s'"`(,[\]])api(?=[\s'"`),\]&|;]|$)/i
const CLI_API_WRITE_FLAG = /(?:^|\s)(?:-X\s*(?:POST|PUT|PATCH|DELETE)|--method(?:=|\s+)(?:POST|PUT|PATCH|DELETE)|-f\s|--field(?:=|\s)|--raw-field(?:=|\s)|--input(?:=|\s))/i
const CLI_SPAWN_PUBLISH = /\b(?:execFile|execFileSync|exec|execSync|spawn|spawnSync|execa)\s*\(\s*['"`](?:gh|glab)['"`][^\n]*?['"`](?:create|merge|auth|repo)['"`]/i

const DEFAULT_PROTECTED_BRANCHES = ['main', 'master', 'production', 'release'] as const
const COMMAND_WRAPPERS = new Set(['env', 'command', 'exec', 'nohup', 'time'])
const HEREDOC_RE = /<<-?\s*(?:['"]([A-Z_][\w-]*)['"]|\\?([A-Z_][\w-]*))/i

export interface UnsafePushCheckOptions {
  allowDirectPush?: boolean
  protectedBranches?: readonly string[]
}

export function writesAuthentication(command: string, cliPattern = 'gh|glab'): boolean {
  const cliAuthPattern = new RegExp(`\\b(?:${cliPattern})(?:\\.exe|\\.cmd)?\\s+auth\\s+(?:setup-git|login|logout|switch|refresh)\\b`, 'i')
  return stripHeredocBodies(command).replaceAll(/["'`]/g, '').split(/[;&|\n]/).some((part) => {
    if (cliAuthPattern.test(part))
      return true
    const words = part.toLowerCase().trim().split(/\s+/)
    const gitIndex = words.findIndex(word => /(?:^|[\\/])git(?:\.exe)?$/.test(word))
    const config = words.indexOf('config', gitIndex + 1)
    if (gitIndex < 0 || config < 0)
      return false
    for (const word of words.slice(config + 1)) {
      if (/^(?:--get(?:-all|-regexp|-urlmatch)?|--list|get|list)$/.test(word))
        return false
      if (/^(?:credential\.|http\..*extraheader|include(?:if)?\.)/.test(word))
        return true
    }
    return false
  })
}

export function publishesOrAccounts(command: string): boolean {
  const cleaned = stripHeredocBodies(command)
  if (GIT_PUSH.test(cleaned) || GIT_SPAWN_PUSH.test(cleaned) || CLI_SPAWN_PUBLISH.test(cleaned))
    return true
  if (!CLI_CALL.test(cleaned))
    return false
  if (CLI_WRITE_OPERATION.test(cleaned))
    return true
  if (CLI_API_CALL.test(cleaned) && CLI_API_WRITE_FLAG.test(cleaned))
    return true
  return false
}

function stripHeredocBodies(command: string): string {
  const lines = command.split(/\r?\n/)
  const kept: string[] = []
  let endMarker: string | null = null
  for (const line of lines) {
    if (endMarker !== null) {
      if (line.trim() === endMarker)
        endMarker = null
      continue
    }
    kept.push(line)
    const match = HEREDOC_RE.exec(line)
    if (match)
      endMarker = match[1] ?? match[2] ?? null
  }
  return kept.join('\n')
}

function tokenizeSegment(segment: string): string[] {
  const tokens: string[] = []
  let current = ''
  let quote: '"' | '\'' | null = null
  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i]!
    if (quote) {
      if (ch === quote)
        quote = null
      else
        current += ch
      continue
    }
    if (ch === '"' || ch === '\'') {
      quote = ch
      continue
    }
    if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current)
        current = ''
      }
      continue
    }
    current += ch
  }
  if (current)
    tokens.push(current)
  return tokens
}

function findGitCommandIndex(words: readonly string[]): number {
  let index = 0
  while (index < words.length) {
    let token = words[index]!.replace(/^[({!]+/, '').replace(/^\$\(/, '')
    if (!token) {
      index++
      continue
    }
    if (token.startsWith('#'))
      return -1
    if (/^[A-Z_]\w*=/i.test(token)) {
      index++
      continue
    }
    if (COMMAND_WRAPPERS.has(token.toLowerCase())) {
      index++
      continue
    }
    token = token.replace(/\)+$/, '')
    return /(?:^|[\\/])git(?:\.exe)?$/i.test(token) ? index : -1
  }
  return -1
}

function normalizeTargetBranch(refspec: string): string {
  const stripped = refspec.startsWith('+') ? refspec.slice(1) : refspec
  const colon = stripped.indexOf(':')
  const target = colon >= 0 ? stripped.slice(colon + 1) : stripped
  return target.replace(/^refs\/heads\//i, '').trim()
}

export function checkUnsafeGitPush(command: string, options: UnsafePushCheckOptions = {}): string | undefined {
  const protectedSet = new Set(
    (options.protectedBranches?.length ? options.protectedBranches : DEFAULT_PROTECTED_BRANCHES)
      .map(name => name.trim().toLowerCase())
      .filter(Boolean),
  )
  const segments = stripHeredocBodies(command).split(/&&|\|\||[;\n|]/)
  for (const segment of segments) {
    const words = tokenizeSegment(segment)
    const gitIndex = findGitCommandIndex(words)
    if (gitIndex < 0)
      continue
    let pushIndex = -1
    for (let i = gitIndex + 1; i < words.length; i++) {
      const token = words[i]!
      if (token === 'push') {
        pushIndex = i
        break
      }
      if (token === '-c' || token === '-C' || token === '--git-dir' || token === '--work-tree') {
        i++
        continue
      }
      if (token.startsWith('-'))
        continue
      break
    }
    if (pushIndex < 0)
      continue

    const args = words.slice(pushIndex + 1).map(arg => arg.replace(/[)}]+$/, ''))
    let forceMode: 'none' | 'bare' | 'lease' = 'none'
    let hasDelete = false
    let hasRepoFlag = false
    let hasAllOrMirror = false
    const positionals: string[] = []
    let endOfFlags = false
    for (let i = 0; i < args.length; i++) {
      const arg = args[i]!
      if (!arg)
        continue
      if (!endOfFlags && arg === '--') {
        endOfFlags = true
        continue
      }
      if (!endOfFlags && arg.startsWith('-')) {
        if (arg === '--force' || arg === '-f' || /^-[A-Za-eg-z]*f[A-Za-z]*$/.test(arg))
          forceMode = 'bare'
        if (arg === '--force-with-lease' || arg.startsWith('--force-with-lease=') || arg === '--force-if-includes')
          forceMode = 'lease'
        if (arg === '--no-force-with-lease' && forceMode === 'lease')
          forceMode = 'none'
        if (arg === '--delete' || arg === '-d')
          hasDelete = true
        if (arg === '--all' || arg === '--mirror')
          hasAllOrMirror = true
        if (arg === '--repo') {
          hasRepoFlag = true
          i++
          continue
        }
        if (arg.startsWith('--repo=')) {
          hasRepoFlag = true
          continue
        }
        if (arg === '--receive-pack' || arg === '--exec' || arg === '-o' || arg === '--push-option')
          i++
        continue
      }
      positionals.push(arg)
    }

    if (forceMode === 'bare') {
      return '禁止使用裸 `git push --force / -f` 强推；如确需更新已推送的工单分支，请改用 `git push --force-with-lease` 并确认不会覆盖他人提交。'
    }

    if (options.allowDirectPush)
      continue

    if (hasAllOrMirror) {
      return '未经人类明确授权，禁止使用 `git push --all / --mirror` 批量推送分支；请仅推送当前工单分支。'
    }

    const refspecs = hasRepoFlag ? positionals : positionals.slice(1)
    for (const refspec of refspecs) {
      const isForceRefspec = refspec.startsWith('+')
      if (isForceRefspec && forceMode !== 'lease') {
        return '禁止使用 `+refspec` 强推；请改用 `git push --force-with-lease`。'
      }
      const target = normalizeTargetBranch(refspec)
      const isDeletingProtected = (hasDelete && protectedSet.has(target.toLowerCase()))
        || (refspec.startsWith(':') && protectedSet.has(refspec.slice(1).replace(/^refs\/heads\//i, '').toLowerCase()))
      if (isDeletingProtected) {
        return `禁止删除远端默认/受保护分支（${target || refspec}）。`
      }
      if (target && protectedSet.has(target.toLowerCase())) {
        return `未经人类明确授权，禁止直接 git push 到默认/受保护分支（${target}）；请推送工单分支（如 dsh/*）并通过 PR 或结果页由人类验收合入。`
      }
    }
  }
  return undefined
}

export function buildGitConfigCountEnv(entries: readonly (readonly [string, string])[]): Record<string, string> {
  if (!entries.length)
    return {}
  const env: Record<string, string> = {
    GIT_CONFIG_COUNT: String(entries.length),
  }
  entries.forEach(([key, value], index) => {
    env[`GIT_CONFIG_KEY_${index}`] = key
    env[`GIT_CONFIG_VALUE_${index}`] = value
  })
  return env
}
