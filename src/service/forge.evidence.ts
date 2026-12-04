import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { resource as githubResource } from '@/channel/github/service/resource'

declare module '@deepseek-ai/dsh-session' {
  interface SessionEventMap {
    /**
     * 程序化工具调用：Worker 在 run_code 里调 `tools.pwsh({ command })` 时，
     * 命令只出现在这个事件里，结果仍以 rootCallId 对应的 `tool/result` 落库。
     */
    'tool/ptc-dispatch': {
      rootCallId: string
      parentCallId?: string
      subCallId?: string
      name: string
      arguments: unknown
    }
  }
}

/** 直接把命令交给 shell 的工具；程序模式下 `run_code` 里也可能直跑子进程，同样留证据。 */
const SHELL_TOOLS = new Set(['bash', 'pwsh'])
const PROGRAM_TOOLS = new Set(['run_code'])
// 开单命令可能走渠道包装脚本：机器人没有写权限时只能用 `gh-default pr create` 这类入口，
// 包装名不固定，所以 `gh` / `glab` 后面跟一个 `-<名字>` 也要认。
const CREATE = /\b(?:glab(?:-\w+)?\s+mr\s+(?:create|new)|gh(?:-\w+)?\s+pr\s+(?:create|new))\b/
const PUSH = /\bgit(?:\s+(?:-[Cc]\s+\S+|--[\w-]+(?:=\S+)?))*\s+push\b/
// execFile / spawn 把 argv 分开传时命令词不在一个字符串里，普通命令正则看不到。
const SPAWN_PUSH = /\b(?:execFile|execFileSync|spawn|spawnSync)\s*\(\s*['"`]git['"`]\s*,\s*\[[^\]]*?['"`]push['"`]/
const SPAWN_CREATE = /\b(?:execFile|execFileSync|spawn|spawnSync)\s*\(\s*['"`](?:gh(?:-\w+)?|glab(?:-\w+)?)['"`]\s*,\s*\[[^\]]*?['"`](?:pr|mr)['"`]\s*,\s*['"`](?:create|new)['"`]/
const TARGET = /^To (\S+)$/
const REF = /^ [ +*=] (\[[^\]]+\]|\S+) +\S+ -> (\S+)(?: \(.*\))?$/
const CHANGE_REQUEST_URL = /\bhttps?:\/\/[^\s"'<>]+?\/(?:merge_requests|pull)\/\d+(?![\w-])/g

export interface PushedRef {
  remote: string
  branch: string
}

export interface ShellEvidence {
  /** `glab mr create` 打印的 MR 地址与 `gh pr create` 打印的 PR 地址。 */
  urls: string[]
  /** `git push` 报告已创建或已更新的分支。 */
  branches: PushedRef[]
  /** 有工具发出过 `git push`：结果没打印 ref 行时，只有 Worker 自己的分支可以反查。 */
  pushed: boolean
}

export interface GithubEvidence {
  /** 属于这个仓库的 PR 地址。 */
  urls: string[]
  /** 推到这个仓库的分支。 */
  branches: PushedRef[]
  /** 推到别的 GitHub 仓库的分支：fork PR 的 head 在这里，PR 本身仍开在本仓库。 */
  forks: PushedRef[]
  /** 有直 spawn 的 `git push`：命令里没有远程地址，只能按分支反查。 */
  pushed: boolean
}

/**
 * 读 `git push` 输出里被推上去的分支。每条引用行归属最近一条 `To <remote>`，
 * 被拒绝、被删除的引用和新标签不算 —— 它们不会开出变更请求。
 */
export function pushedBranches(text: string): PushedRef[] {
  const pushed: PushedRef[] = []
  let remote: string | undefined
  for (const line of text.split(/\r?\n/)) {
    const target = TARGET.exec(line)
    if (target) {
      remote = target[1]
      continue
    }
    const ref = REF.exec(line)
    if (!remote || !ref)
      continue
    const [, summary = '', destination = ''] = ref
    if (summary === '[new tag]')
      continue
    const branch = destination.startsWith('refs/heads/') ? destination.slice(11) : destination
    if (branch.startsWith('refs/'))
      continue
    if (!pushed.some(entry => entry.remote === remote && entry.branch === branch))
      pushed.push({ remote, branch })
  }
  return pushed
}

/** 取命令输出里的变更请求地址，保持首次出现的顺序。 */
export function changeRequestUrls(text: string): string[] {
  return [...new Set(text.match(CHANGE_REQUEST_URL) ?? [])]
}

/**
 * 从会话日志里取属于这个仓库的 GitHub 证据：`gh pr create` 打印的 PR 地址，
 * 以及推到这个仓库的分支。官方 forge-session 投影只认 `tool/call` 里的
 * `bash` / `pwsh`，Worker 在程序模式下用 `run_code` 调 shell 时它一条都看不到，
 * 所以 GitHub 与 GitLab 共用同一份 shell 证据。
 *
 * @param events - Worker 会话的完整事件。
 * @param repository - 项目仓库全名，小写 `owner/name`。
 */
export function githubEvidence(events: readonly SessionEvent[], repository: string): GithubEvidence {
  const evidence = shellEvidence(events)
  const pushed = evidence.branches.flatMap((entry) => {
    const remote = githubResource.of(entry.remote)
    return remote === null ? [] : [{ entry, remote }]
  })
  return {
    urls: evidence.urls.filter(url => pullRepositoryOf(url) === repository),
    branches: pushed.filter(item => item.remote === repository).map(item => item.entry),
    forks: pushed.filter(item => item.remote !== repository).map(item => item.entry),
    pushed: evidence.pushed,
  }
}

function pullRepositoryOf(url: string): string | null {
  try {
    const target = githubResource.parse(url)
    return target.kind === 'pull' ? target.repository : null
  }
  catch {
    return null
  }
}

/**
 * 从会话日志里取 Worker 自己留下的开单证据：`glab mr create` / `gh pr create`
 * 打印的地址，以及 `git push` 推上去的分支。只认工具调用本身成功的结果。
 *
 * 三种调用形态都要认，Worker 换模式时不能丢绑定：
 * - 标准模式：模型直接调 `pwsh` / `bash`，命令在 `tool/call` 里；
 * - 程序模式调用工具：模型在 `run_code` 里调 `tools.pwsh(...)`，命令在 `tool/ptc-dispatch` 里；
 * - 程序模式直跑子进程：模型在 `run_code` 里用 `execSync` / `spawn` 执行命令，
 *   命令只在 `run_code` 的代码文本里，结果在同一个 `tool/result` 里。
 */
export function shellEvidence(events: readonly SessionEvent[]): ShellEvidence {
  const pending = new Map<string, { urls: boolean, pushes: boolean }>()
  const urls: string[] = []
  const branches: PushedRef[] = []
  let pushed = false
  for (const event of events) {
    if (event.type === 'turn/end') {
      pending.clear()
      continue
    }
    const call = shellCall(event)
    if (call) {
      const creates = CREATE.test(call.command) || SPAWN_CREATE.test(call.command)
      const pushes = PUSH.test(call.command) || SPAWN_PUSH.test(call.command)
      if (!creates && !pushes)
        continue
      if (pushes)
        pushed = true
      // 同一个 run_code 里可以先 push 再开单：同一条结果要同时按两种证据读。
      const previous = pending.get(call.key)
      pending.set(call.key, { urls: creates || Boolean(previous?.urls), pushes: pushes || Boolean(previous?.pushes) })
      continue
    }
    if (event.type !== 'tool/result')
      continue
    const { message } = event.data
    const evidence = pending.get(message.toolCallId)
    if (!evidence)
      continue
    pending.delete(message.toolCallId)
    if (message.isError === true)
      continue
    const text = message.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('\n')
    if (evidence.urls)
      urls.push(...changeRequestUrls(text))
    if (evidence.pushes)
      branches.push(...pushedBranches(text))
  }
  return {
    urls: [...new Set(urls)],
    branches: branches.filter((entry, index) => branches.findIndex(other => other.remote === entry.remote && other.branch === entry.branch) === index),
    pushed,
  }
}

/** 直接调用的 shell 工具、run_code 里代理调用的同一个工具、以及 run_code 里直跑的子进程都算一次 shell 调用。 */
function shellCall(event: SessionEvent): { key: string, name: string, command: string } | null {
  if (event.type === 'tool/call') {
    const program = PROGRAM_TOOLS.has(event.data.name)
    if (!program && !SHELL_TOOLS.has(event.data.name))
      return null
    const command = program ? codeOf(event.data.arguments) : commandOf(event.data.arguments)
    return command === undefined ? null : { key: event.data.callId, name: event.data.name, command }
  }
  if (event.type === 'tool/ptc-dispatch') {
    if (!SHELL_TOOLS.has(event.data.name))
      return null
    const command = commandOf(event.data.arguments)
    return command === undefined ? null : { key: event.data.rootCallId, name: event.data.name, command }
  }
  return null
}

function argumentsOf(raw: unknown): Record<string, unknown> | undefined {
  let parsed: unknown = raw
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    }
    catch {
      return undefined
    }
  }
  return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : undefined
}

function commandOf(raw: unknown): string | undefined {
  const command = argumentsOf(raw)?.command
  return typeof command === 'string' ? command : undefined
}

function codeOf(raw: unknown): string | undefined {
  const code = argumentsOf(raw)?.code
  return typeof code === 'string' ? code : undefined
}
