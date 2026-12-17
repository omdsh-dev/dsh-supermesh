import { existsSync } from 'node:fs'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const OUT_DIR = resolve(REPO_ROOT, 'docs/screenshots')
const WORK_DIR = resolve(REPO_ROOT, '.temp/screenshots-app')

async function findReactDom(): Promise<string> {
  const pnpmDir = resolve(REPO_ROOT, 'node_modules/.pnpm')
  const entries = await readdir(pnpmDir)
  const match = entries.find(name => name.startsWith('react-dom@'))
  if (!match)
    throw new Error('react-dom not found under node_modules/.pnpm')
  return resolve(pnpmDir, match, 'node_modules/react-dom')
}

const PREVIEW_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>DSH Supermesh Screenshots</title>
  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
  <style>
    :root {
      --dsw-alias-bg-layer-1: #ffffff;
      --dsw-alias-bg-layer-2: #f6f7f9;
      --dsw-alias-bg-layer-3: #eef0f4;
      --dsw-alias-border-l1: #c5cad2;
      --dsw-alias-border-l2: #dcdfe6;
      --dsw-alias-border-l3: #e9ecf1;
      --dsw-alias-label-primary: #171a20;
      --dsw-alias-label-secondary: #555d6b;
      --dsw-alias-label-tertiary: #8790a0;
      --dsw-alias-button-primary-fill: #171a20;
      --dsw-alias-button-primary-hover: #2c313a;
      --dsw-alias-state-business-primary: #3563eb;
      --dsw-alias-state-business-secondary: rgba(53, 99, 235, 0.1);
      --dsw-alias-state-success-primary: #16a34a;
      --dsw-alias-state-warn-primary: #d97706;
      --dsw-alias-state-danger-primary: #dc2626;
      --dsw-font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    html, body {
      height: 100%;
      margin: 0;
      background: transparent;
      color: var(--dsw-alias-label-primary);
      font-family: var(--dsw-font-family);
      -webkit-font-smoothing: antialiased;
    }
    #root {
      height: 100%;
      overflow: hidden;
      border-radius: 16px;
      background: #ffffff;
      border: 1px solid var(--dsw-alias-border-l3);
      box-sizing: border-box;
    }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/.temp/screenshots-app/entry.tsx"></script>
</body>
</html>
`

const STORE_SHIM = `export function defineStore<S, A extends Record<string, (draft: S, ...args: any[]) => void>>(config: { init: () => S, actions: A }) {
  return config
}
`

const PRIMITIVES_SHIM = `import React from 'react'

export function Button({ icon, children, className = '', variant = 'ghost', size = 'sm', disabled, ...rest }: any) {
  const base = 'inline-flex items-center justify-center rounded-lg font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'
  const sz = icon && !children ? 'h-7 w-7 p-0' : size === 'sm' ? 'h-7.5 px-2.5 text-xs gap-1.5' : 'h-8.5 px-3 text-[13px] gap-1.5'
  const style = variant === 'primary'
    ? 'border border-transparent bg-(--dsw-alias-button-primary-fill) text-white hover:bg-(--dsw-alias-button-primary-hover)'
    : variant === 'outline'
      ? 'border border-(--dsw-alias-border-l2) bg-(--dsw-alias-bg-layer-1) text-(--dsw-alias-label-primary) hover:bg-(--dsw-alias-bg-layer-2)'
      : 'border border-transparent bg-transparent text-(--dsw-alias-label-secondary) hover:bg-(--dsw-alias-bg-layer-2)'
  return <button type="button" disabled={disabled} className={[base, sz, style, className].join(' ')} {...rest}>{icon}{children}</button>
}

export function Tag({ tone = 'quiet', className = '', children }: any) {
  const colors: Record<string, string> = {
    info: 'bg-blue-50 text-blue-600 border-blue-100',
    warning: 'bg-amber-50 text-amber-700 border-amber-100',
    danger: 'bg-red-50 text-red-600 border-red-100',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    quiet: 'bg-slate-100 text-slate-600 border-slate-200/70',
    neutral: 'bg-slate-100 text-slate-600 border-slate-200/70',
  }
  return <span className={['inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] leading-4 font-medium', colors[tone] ?? colors.quiet, className].join(' ')}>{children}</span>
}

export function Input({ className = '', value, onChange, placeholder, ...rest }: any) {
  return (
    <input
      value={value ?? ''}
      onChange={onChange}
      placeholder={placeholder}
      className={['h-8 w-full rounded-lg border border-(--dsw-alias-border-l2) bg-(--dsw-alias-bg-layer-1) px-2.5 text-xs text-(--dsw-alias-label-primary) placeholder:text-(--dsw-alias-label-tertiary) outline-none focus:border-(--dsw-alias-state-business-primary)', className].join(' ')}
      {...rest}
    />
  )
}

export function Switch({ checked, onChange, disabled, 'aria-label': ariaLabel }: any) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={\`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-0 transition-colors \${checked ? 'bg-(--dsw-alias-state-business-primary)' : 'bg-(--dsw-alias-border-l2)'}\`}
    >
      <span className={\`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform \${checked ? 'translate-x-4.5' : 'translate-x-0.5'}\`} />
    </button>
  )
}

export function SegmentedTabs({ items, value, onChange, label, className = '' }: any) {
  return (
    <div role="tablist" aria-label={label} className={['inline-flex items-center gap-0.5 rounded-xl bg-(--dsw-alias-bg-layer-2) p-1', className].join(' ')}>
      {items.map((item: any) => {
        const active = item.value === value
        return (
          <button
            key={item.value}
            id={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={item.panelId}
            onClick={() => onChange(item.value)}
            className={\`cursor-pointer rounded-lg border-0 px-3 py-1 text-xs font-medium transition-colors \${active ? 'bg-(--dsw-alias-bg-layer-1) text-(--dsw-alias-label-primary) shadow-xs' : 'bg-transparent text-(--dsw-alias-label-secondary) hover:text-(--dsw-alias-label-primary)'}\`}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

export function StateDot({ tone = 'neutral' }: any) {
  const colors: Record<string, string> = {
    info: 'bg-blue-500',
    warning: 'bg-amber-500',
    danger: 'bg-red-500',
    success: 'bg-emerald-500',
    neutral: 'bg-slate-400',
  }
  return <span className={['inline-block h-2 w-2 shrink-0 rounded-full', colors[tone] ?? colors.neutral].join(' ')} />
}

export function Menu({ children }: any) { return <>{children}</> }
export function MenuGroup({ children }: any) { return <div>{children}</div> }
export function MenuSurface({ children }: any) { return <div>{children}</div> }
export function Modal({ open, children }: any) { return open ? <div>{children}</div> : null }
export function MarkdownText({ children }: any) { return <div className="whitespace-pre-wrap text-xs">{children}</div> }
export function Toast() { return null }
export function isMobileDevice() { return false }
export function observeStickyMenuGroups() { return () => {} }
export function rankByName<T>(items: T[]) { return items }

function SvgIcon({ children, size = 14, className = '' }: any) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{children}</svg>
}
export function IconChevronDownOutlineRegular(props: any) { return <SvgIcon {...props}><path d="m6 9 6 6 6-6" /></SvgIcon> }
export function IconChevronRightOutlineRegular(props: any) { return <SvgIcon {...props}><path d="m9 18 6-6-6-6" /></SvgIcon> }
export function IconPlusOutlineRegular(props: any) { return <SvgIcon {...props}><path d="M5 12h14" /><path d="M12 5v14" /></SvgIcon> }
export function IconCloseOutlineRegular(props: any) { return <SvgIcon {...props}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></SvgIcon> }
export function IconCloseFillRegular(props: any) { return <SvgIcon {...props}><circle cx="12" cy="12" r="10" /><path d="m15 9-6 6" /><path d="m9 9 6 6" /></SvgIcon> }
export function IconRefreshOutlineRegular(props: any) { return <SvgIcon {...props}><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" /><path d="M21 3v5h-5" /></SvgIcon> }
export function IconRightUpOutlineRegular(props: any) { return <SvgIcon {...props}><path d="M7 17 17 7" /><path d="M7 7h10v10" /></SvgIcon> }
export function IconBranchOutlineRegular(props: any) { return <SvgIcon {...props}><line x1="6" x2="6" y1="3" y2="15" /><circle cx="18" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M18 9a9 9 0 0 1-9 9" /></SvgIcon> }
export function IconSendOutlineRegular(props: any) { return <SvgIcon {...props}><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></SvgIcon> }
export function IconSlidersTwoOutlineRegular(props: any) { return <SvgIcon {...props}><line x1="4" x2="4" y1="21" y2="14" /><line x1="4" x2="4" y1="10" y2="3" /><line x1="12" x2="12" y1="21" y2="12" /><line x1="12" x2="12" y1="8" y2="3" /><line x1="20" x2="20" y1="21" y2="16" /><line x1="20" x2="20" y1="12" y2="3" /></SvgIcon> }
export function IconSettingsOutlineRegular(props: any) { return <SvgIcon {...props}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" /></SvgIcon> }
export function IconSlidersOutlineRegular(props: any) { return <SvgIcon {...props}><line x1="4" x2="4" y1="21" y2="14" /><line x1="4" x2="4" y1="10" y2="3" /><line x1="12" x2="12" y1="21" y2="12" /><line x1="12" x2="12" y1="8" y2="3" /><line x1="20" x2="20" y1="21" y2="16" /><line x1="20" x2="20" y1="12" y2="3" /></SvgIcon> }
export function IconCpuOutlineRegular(props: any) { return <SvgIcon {...props}><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" /></SvgIcon> }
export function IconFolderOutlineRegular(props: any) { return <SvgIcon {...props}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /></SvgIcon> }
export function IconAgentPresetOutlineRegular(props: any) { return <SvgIcon {...props}><circle cx="12" cy="8" r="4" /><path d="M5 20a7 7 0 0 1 14 0" /></SvgIcon> }
export function IconWarningOutlineRegular(props: any) { return <SvgIcon {...props}><path d="m12 3 9 16H3Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></SvgIcon> }
export function IconCheckOutlineRegular(props: any) { return <SvgIcon {...props}><path d="M20 6 9 17l-5-5" /></SvgIcon> }
export function IconSearchOutlineRegular(props: any) { return <SvgIcon {...props}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></SvgIcon> }
`

const ENTRY_TSX = `import React, { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PluginContext } from '@/client/config/context'
import { dicts } from '@/client/locale'
import { Panel } from '@/client/panel'
import { store } from '@/client/store'

const now = new Date().toISOString()
const minutesAgo = (m: number) => new Date(Date.parse(now) - m * 60_000).toISOString()

const projects = [
  { id: 'p1', name: 'github/dsh-supermesh', enabled: 1, workspaceId: 'ws-1', directory: '/workspaces/dsh-supermesh', remoteUrl: 'https://github.com/omdsh-dev/dsh-supermesh', orchestratorSessionId: 'sess-p1', createdAt: minutesAgo(2400), updatedAt: minutesAgo(3), available: true, session: { sessionId: 'sess-p1', status: 'running' }, collection: { ok: true, reasons: [], collectedAt: minutesAgo(1) } },
  { id: 'p2', name: 'github/dsh-core', enabled: 1, workspaceId: 'ws-2', directory: '/workspaces/dsh-core', remoteUrl: 'https://github.com/omdsh-dev/dsh-core', orchestratorSessionId: 'sess-p2', createdAt: minutesAgo(2100), updatedAt: minutesAgo(8), available: true, session: { sessionId: 'sess-p2', status: 'idle' }, collection: { ok: true, reasons: [], collectedAt: minutesAgo(1) } },
  { id: 'p3', name: 'gitlab/dsh-ui', enabled: 1, workspaceId: 'ws-3', directory: '/workspaces/dsh-ui', remoteUrl: 'https://gitlab.example.com/omdsh/dsh-ui', orchestratorSessionId: 'sess-p3', createdAt: minutesAgo(1800), updatedAt: minutesAgo(22), available: true, session: { sessionId: 'sess-p3', status: 'idle' }, collection: { ok: true, reasons: [], collectedAt: minutesAgo(2) } },
]

const tickets = [
  { id: 'T-101', title: '优化概览页代理编排层级布局与滚轮缩放', description: '支持画布滚轮缩放、任务超 3 个自动堆叠、点击展开容器及全屏视图', status: 'review', stage: 'review', latestWorkerId: 'w-101-a', latestWorkerEndedAt: null, channelId: 'ch-github', channelName: 'GitHub', projectId: 'p1', projectName: 'github/dsh-supermesh', activeSessionId: 'w-101-a', activeSessionStatus: 'running', latestTriggerRef: '#107', latestTriggerKind: 'pull', createdAt: minutesAgo(95), updatedAt: minutesAgo(2), startedAt: minutesAgo(90), endedAt: null, prUrl: 'https://github.com/omdsh-dev/dsh-supermesh/pull/107', prState: 'open', ciState: 'passing', paused: 0, prepareError: null },
  { id: 'T-102', title: '修复 GitLab 自建实例 MR 评审评论去重逻辑', description: '避免重复触发项目编排邮箱通知', status: 'running', stage: 'running', latestWorkerId: 'w-102-a', latestWorkerEndedAt: null, channelId: 'ch-gitlab', channelName: 'GitLab', projectId: 'p3', projectName: 'gitlab/dsh-ui', activeSessionId: 'w-102-a', activeSessionStatus: 'running', latestTriggerRef: '!42', latestTriggerKind: 'pull', createdAt: minutesAgo(62), updatedAt: minutesAgo(4), startedAt: minutesAgo(58), endedAt: null, prUrl: 'https://gitlab.example.com/omdsh/dsh-ui/-/merge_requests/42', prState: 'open', ciState: 'running', paused: 0, prepareError: null },
  { id: 'T-103', title: '补齐任务页筛选器与本地查询分页性能优化', description: '对齐触发页交互与服务端计数索引', status: 'done', stage: 'ended', latestWorkerId: null, latestWorkerEndedAt: minutesAgo(30), channelId: 'ch-github', channelName: 'GitHub', projectId: 'p1', projectName: 'github/dsh-supermesh', activeSessionId: null, activeSessionStatus: null, latestTriggerRef: '#106', latestTriggerKind: 'pull', createdAt: minutesAgo(320), updatedAt: minutesAgo(30), startedAt: minutesAgo(310), endedAt: minutesAgo(30), prUrl: 'https://github.com/omdsh-dev/dsh-supermesh/pull/106', prState: 'merged', ciState: 'passing', paused: 0, prepareError: null },
  { id: 'T-104', title: '补充 run_code 推送分支后的 PR 证据反查', description: '支持直接执行 git push 的工作流', status: 'review', stage: 'review', latestWorkerId: 'w-104-a', latestWorkerEndedAt: null, channelId: 'ch-github', channelName: 'GitHub', projectId: 'p2', projectName: 'github/dsh-core', activeSessionId: 'w-104-a', activeSessionStatus: 'running', latestTriggerRef: '#105', latestTriggerKind: 'issue', createdAt: minutesAgo(180), updatedAt: minutesAgo(15), startedAt: minutesAgo(170), endedAt: null, prUrl: 'https://github.com/omdsh-dev/dsh-core/pull/88', prState: 'open', ciState: 'failing', paused: 0, prepareError: null },
  { id: 'T-105', title: '支持 Worker 会话自动归档与超时后台清理', description: '终端状态后按设置决定是否归档执行会话', status: 'queued', stage: 'queued', latestWorkerId: null, latestWorkerEndedAt: null, channelId: 'ch-github', channelName: 'GitHub', projectId: 'p2', projectName: 'github/dsh-core', activeSessionId: null, activeSessionStatus: null, latestTriggerRef: '#99', latestTriggerKind: 'issue', createdAt: minutesAgo(40), updatedAt: minutesAgo(18), startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null },
  { id: 'T-106', title: '排查 CLI Windows worktree 路径引号转义', description: '路径含空格时 git worktree add 失败', status: 'idle', stage: 'ended', latestWorkerId: null, latestWorkerEndedAt: null, channelId: 'ch-github', channelName: 'GitHub', projectId: 'p3', projectName: 'gitlab/dsh-ui', activeSessionId: null, activeSessionStatus: null, latestTriggerRef: '#64', latestTriggerKind: 'issue', createdAt: minutesAgo(260), updatedAt: minutesAgo(50), startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 1, prepareError: null },
]

const extraTickets = Array.from({ length: 18 }, (_, index) => {
  const p = projects[index % projects.length]!
  const id = 'T-' + (107 + index)
  const statuses = ['running', 'review', 'queued', 'idle'] as const
  return {
    id: 'ticket:' + id,
    kind: 'ticket',
    label: '任务 #' + (107 + index),
    status: statuses[index % statuses.length],
    projectId: p.id,
    ticketId: id,
    sessionId: null,
  }
})

const graphNodes = [
  { id: 'channel', kind: 'channel', label: 'GitHub · GitLab', status: 'configured', projectId: null, ticketId: null, sessionId: null },
  { id: 'orchestrator', kind: 'orchestrator', label: 'sess-orchestrator', status: 'running', projectId: null, ticketId: null, sessionId: 'sess-orchestrator' },
  ...projects.map(p => ({ id: 'manager:' + p.id, kind: 'manager', label: p.name.split('/')[1] ?? p.name, status: p.session.status, projectId: p.id, ticketId: null, sessionId: p.session.sessionId })),
  ...tickets.filter(tk => tk.status !== 'done').map(tk => ({ id: 'ticket:' + tk.id, kind: 'ticket', label: tk.title, status: tk.paused ? 'paused' : tk.status, projectId: tk.projectId, ticketId: tk.id, sessionId: null })),
  ...extraTickets,
  { id: 'worker:w-101-a', kind: 'worker', label: 'worker-101-layout', status: 'running', projectId: 'p1', ticketId: 'T-101', sessionId: 'w-101-a' },
  { id: 'worker:w-101-b', kind: 'worker', label: 'worker-101-tests', status: 'queued', projectId: 'p1', ticketId: 'T-101', sessionId: null },
  { id: 'worker:w-102-a', kind: 'worker', label: 'worker-102-gitlab', status: 'running', projectId: 'p3', ticketId: 'T-102', sessionId: 'w-102-a' },
  { id: 'worker:w-104-a', kind: 'worker', label: 'worker-104-ci', status: 'running', projectId: 'p2', ticketId: 'T-104', sessionId: 'w-104-a' },
]

const graphGroups = [
  { id: 'supervisor:s1', label: 'Release', sessionId: 'sess-sup-1', nodeIds: ['manager:p1', 'manager:p2'] },
]

const channels = [
  { id: 'github', kind: 'github', name: 'GitHub', host: 'github.com', enabled: true, createdAt: minutesAgo(5000), configured: true, supported: true, hasCredential: true, status: 'online', commitName: 'supermesh-bot', commitEmail: 'bot@omdsh.dev', commitEmailSuggestion: 'bot@omdsh.dev', providerId: 'github', lastDrop: null, accounts: [{ id: 'a1', channelId: 'github', role: 'bot', name: 'hairyfbot', avatar: null, status: 'online', createdAt: minutesAgo(5000) }, { id: 'a2', channelId: 'github', role: 'admin', name: 'hairyf', avatar: null, status: 'online', createdAt: minutesAgo(5000) }] },
  { id: 'gitlab', kind: 'gitlab', name: 'GitLab', host: 'gitlab.example.com', enabled: true, createdAt: minutesAgo(4200), configured: true, supported: true, hasCredential: true, status: 'online', commitName: 'supermesh-bot', commitEmail: 'bot@omdsh.dev', commitEmailSuggestion: 'bot@omdsh.dev', providerId: 'gitlab', lastDrop: null, accounts: [{ id: 'a3', channelId: 'gitlab', role: 'bot', name: 'supermesh-bot', avatar: null, status: 'online', createdAt: minutesAgo(4200) }] },
  { id: 'feishu', kind: 'feishu', name: '飞书', host: null, enabled: false, createdAt: minutesAgo(4200), configured: false, supported: false, hasCredential: false, status: 'unsupported', commitName: '', commitEmail: '', commitEmailSuggestion: '', providerId: 'feishu', lastDrop: null, accounts: [] },
]

const topicItems = [
  { id: 'ev-1', channel: 'github', kind: 'comment', actor: 'hairyf', human: true, mentioned: true, text: '@hairyfbot 请优化概览页代理编排层级：支持滚轮缩放、任务折叠堆叠、全屏视图和树形执行会话面板。', at: minutesAgo(4), ref: '#107', url: 'https://github.com/omdsh-dev/dsh-supermesh/pull/107', thread: { id: 'th-1', kind: 'pull', ref: '#107', title: 'feat(overview): 优化概览页代理编排层级体验', triage: 'claimed', project: 'github/dsh-supermesh', url: 'https://github.com/omdsh-dev/dsh-supermesh/pull/107' }, tickets: ['T-101'], deliveries: [{ target: 'manager', project: 'github/dsh-supermesh', status: 'done', read: true }] },
  { id: 'ev-2', channel: 'gitlab', kind: 'open', actor: 'lin', human: true, mentioned: true, text: '@supermesh-bot 修复自建 GitLab MR 评审评论重复入队的问题。', at: minutesAgo(16), ref: '!42', url: 'https://gitlab.example.com/omdsh/dsh-ui/-/merge_requests/42', thread: { id: 'th-2', kind: 'pull', ref: '!42', title: 'fix(gitlab): MR review comment deduplication', triage: 'claimed', project: 'gitlab/dsh-ui', url: 'https://gitlab.example.com/omdsh/dsh-ui/-/merge_requests/42' }, tickets: ['T-102'], deliveries: [{ target: 'manager', project: 'gitlab/dsh-ui', status: 'done', read: true }] },
  { id: 'ev-3', channel: 'github', kind: 'ci', actor: 'github-actions', human: false, mentioned: false, text: 'Workflow test (windows-latest, 24) failed on branch dsh/fix-pr-evidence', at: minutesAgo(28), ref: '#88', url: 'https://github.com/omdsh-dev/dsh-core/pull/88', thread: { id: 'th-3', kind: 'ci', ref: '#88', title: 'CI: windows-latest unit test failure', triage: 'claimed', project: 'github/dsh-core', url: 'https://github.com/omdsh-dev/dsh-core/pull/88' }, tickets: ['T-104'], deliveries: [{ target: 'manager', project: 'github/dsh-core', status: 'pending', read: false }] },
]
const topics = topicItems.map(item => ({ latest: item, events: [item] }))

const settingData = {
  models: {
    orchestrator: { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' },
    manager: { provider: 'deepseek', model: 'deepseek-chat' },
    supervisor: { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'medium' },
    worker: { provider: 'deepseek', model: 'deepseek-chat' },
  },
  workerPreset: 'default',
  administrators: ['hairyf', 'lin'],
  inferred: 'observe',
  maxWorkers: 6,
  backgroundLimitMinutes: 30,
  autoMerge: false,
  autoMergeMaxLines: 200,
  autoArchiveWorkers: true,
  deliveryMaxAttempts: 3,
  deliveryRetryCeilingSeconds: 60,
  collectIntervalSeconds: 60,
  updatedAt: minutesAgo(12),
}

const modelCatalog = {
  default: { provider: 'deepseek', model: 'deepseek-chat' },
  routableProviders: ['deepseek'],
  groups: [
    {
      id: 'deepseek',
      name: 'DeepSeek',
      models: [
        { id: 'deepseek-chat', name: 'DeepSeek Chat' },
        { id: 'deepseek-reasoner', name: 'DeepSeek Reasoner', reasoning: { efforts: [{ id: 'medium', name: 'Medium' }, { id: 'high', name: 'High' }], defaultEffort: 'medium' } },
      ],
    },
  ],
  failures: [],
}

const presetCatalog = {
  selected: 'default',
  defaultId: 'default',
  presets: [{ id: 'default', isDefault: true, name: 'Default Coding Agent', description: '通用代码执行预设' }],
}

const pendingMessages = [
  { id: 'ask-1', seq: 12, kind: 'ask', type: 'user', origin: 'manager', status: 'pending', title: '确认是否需要兼容旧版 GitLab Webhook 格式', message: '检测到 gitlab/dsh-ui 仓库仍配置了旧版事件字段，是否保留兼容分支？', projectId: 'p3', supervisorId: null, ticketId: 'T-102', workerId: null, threadId: 'th-2', triggerId: null, createdAt: minutesAgo(11), doneAt: null, deliveryAttempts: 1, deliveryError: null, nextRetryAt: null, readAt: null, escalations: 0, lastEscalatedAt: null, answer: null, answeredBy: null, answeredAt: null, answerRelayedAt: null },
]

const hourlyCounts = [3, 2, 1, 1, 2, 1, 2, 3, 5, 4, 2, 1, 2, 4, 6, 5, 3, 2, 1, 0, 1, 0, 0, 1]
const triggers = hourlyCounts.flatMap((count, hoursBack) =>
  Array.from({ length: count }, (_, idx) => {
    const seq = hoursBack * 10 + idx
    return {
      id: 'tr-' + seq,
      channelId: seq % 3 === 0 ? 'gitlab' : 'github',
      threadId: 'th-' + ((seq % 3) + 1),
      kind: seq % 5 === 0 ? 'ci' : seq % 3 === 0 ? 'open' : 'comment',
      ref: '#' + (80 + (seq % 30)),
      url: 'https://github.com/omdsh-dev/dsh-supermesh/pull/' + (80 + (seq % 30)),
      text: 'trigger event #' + seq,
      actorName: seq % 5 === 0 ? 'github-actions' : seq % 2 === 0 ? 'hairyf' : 'lin',
      human: seq % 5 === 0 ? 0 : 1,
      mentioned: seq % 3 === 0 ? 0 : 1,
      at: minutesAgo(hoursBack * 60 + 8 + idx * 7),
    }
  }),
)

function jsonResponse(data: unknown) {
  return new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

const originalFetch = window.fetch.bind(window)
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url, window.location.origin)
  const path = url.pathname
  if (!path.startsWith('/api/supermesh'))
    return originalFetch(input, init)
  if (path === '/api/supermesh/status')
    return jsonResponse({ state: 'running', reason: null })
  if (path === '/api/supermesh/project')
    return jsonResponse(projects)
  if (path === '/api/supermesh/ticket/current')
    return jsonResponse(tickets)
  if (path === '/api/supermesh/ticket/count')
    return jsonResponse({ all: tickets.length, added: 1, inProgress: 3, completed: 1, blocked: 1 })
  if (path === '/api/supermesh/ticket')
    return jsonResponse({ data: tickets, total: tickets.length, page: 1, pageSize: 20 })
  if (path === '/api/supermesh/node')
    return jsonResponse(graphNodes)
  if (path === '/api/supermesh/edge')
    return jsonResponse([])
  if (path === '/api/supermesh/group')
    return jsonResponse(graphGroups)
  if (path === '/api/supermesh/channel')
    return jsonResponse(channels)
  if (path === '/api/supermesh/trigger')
    return jsonResponse(triggers)
  if (path === '/api/supermesh/topic/count')
    return jsonResponse({ all: topics.length, pending: 1, done: 2, stalled: 0 })
  if (path === '/api/supermesh/topic')
    return jsonResponse({ data: topics, total: topics.length, page: 1, pageSize: 20 })
  if (path === '/api/supermesh/pending')
    return jsonResponse(pendingMessages)
  if (path === '/api/supermesh/message')
    return jsonResponse(pendingMessages)
  if (path === '/api/supermesh/delivery')
    return jsonResponse([])
  if (path === '/api/supermesh/thread')
    return jsonResponse([])
  if (path === '/api/supermesh/worker')
    return jsonResponse([])
  if (path === '/api/supermesh/supervisor')
    return jsonResponse([])
  if (path === '/api/supermesh/scope')
    return jsonResponse([])
  if (path === '/api/supermesh/setting')
    return jsonResponse(settingData)
  if (path === '/api/supermesh/agent/model')
    return jsonResponse(settingData.models)
  if (path === '/api/supermesh/agent/model/catalog')
    return jsonResponse(modelCatalog)
  if (path === '/api/supermesh/agent/preset')
    return jsonResponse(presetCatalog)
  return jsonResponse([])
}

let state = store.init()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(fn => fn())

const actions = Object.fromEntries(
  Object.entries(store.actions).map(([key, reducer]) => [
    key,
    (...args: unknown[]) => {
      const draft = structuredClone(state)
      ;(reducer as (d: typeof state, ...a: unknown[]) => void)(draft, ...args)
      state = draft
      emit()
    },
  ]),
)

function useStore<T>(selector: (s: typeof state) => T): T {
  return useSyncExternalStore(
    cb => { listeners.add(cb); return () => listeners.delete(cb) },
    () => selector(state),
  )
}

const t = (key: string, params?: Record<string, string | number>) => {
  let text = (dicts.zh as Record<string, string>)[key] ?? key
  if (params) {
    for (const [k, v] of Object.entries(params))
      text = text.replaceAll('{' + k + '}', String(v))
  }
  return text
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })

const ctx = {
  layout: { beginNavigation: () => ({ aborted: false }) },
  uiWorkspace: { openSession: () => {} },
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <PluginContext.Provider value={{ ctx: ctx as any, t: t as any, useStore: useStore as any, actions: actions as any }}>
      <Panel />
    </PluginContext.Provider>
  </QueryClientProvider>,
)
`

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  await mkdir(WORK_DIR, { recursive: true })

  await writeFile(resolve(WORK_DIR, 'index.html'), PREVIEW_HTML)
  await writeFile(resolve(WORK_DIR, 'store-shim.ts'), STORE_SHIM)
  await writeFile(resolve(WORK_DIR, 'primitives-shim.tsx'), PRIMITIVES_SHIM)
  await writeFile(resolve(WORK_DIR, 'entry.tsx'), ENTRY_TSX)

  const reactDomPath = await findReactDom()

  const server = await createServer({
    root: REPO_ROOT,
    plugins: [react()],
    resolve: {
      alias: {
        '@': resolve(REPO_ROOT, 'src'),
        'react-dom': reactDomPath,
        '@deepseek-ai/dsh-client-store': resolve(WORK_DIR, 'store-shim.ts'),
        '@deepseek-ai/dsh-client-ui-primitives': resolve(WORK_DIR, 'primitives-shim.tsx'),
      },
    },
    server: { port: 0, host: '127.0.0.1' },
    logLevel: 'error',
  })

  await server.listen()
  const address = server.httpServer?.address()
  const port = typeof address === 'object' && address ? address.port : 5173
  const url = `http://127.0.0.1:${port}/.temp/screenshots-app/index.html`

  const browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: { width: 1280, height: 840 },
    deviceScaleFactor: 2,
  })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', err => errors.push(err.message))

  try {
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)

    await page.screenshot({ path: resolve(OUT_DIR, 'overview.png'), omitBackground: true })

    await page.getByRole('tab', { name: '代理层级' }).click()
    await page.waitForSelector('svg[role="group"]')
    await page.waitForTimeout(300)
    await page.getByRole('button', { name: /任务 T-101/ }).click()
    await page.waitForTimeout(200)
    await page.evaluate(() => {
      const scroller = document.querySelector('section.overflow-y-auto')
      if (scroller)
        scroller.scrollTop = scroller.scrollHeight
    })
    await page.waitForTimeout(250)
    await page.screenshot({ path: resolve(OUT_DIR, 'overview-hierarchy.png'), omitBackground: true })

    await page.getByRole('button', { name: '全屏' }).click()
    await page.waitForTimeout(250)
    await page.getByRole('button', { name: /其余 \d+ 个任务/ }).first().click()
    await page.waitForTimeout(300)
    await page.screenshot({ path: resolve(OUT_DIR, 'overview-hierarchy-fullscreen.png'), omitBackground: true })
    await page.getByRole('button', { name: '退出全屏' }).click()
    await page.waitForTimeout(200)

    await page.getByRole('tab', { name: '任务', exact: true }).click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: resolve(OUT_DIR, 'tickets.png'), omitBackground: true })

    await page.getByRole('tab', { name: '触发', exact: true }).click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: resolve(OUT_DIR, 'triggers.png'), omitBackground: true })

    await page.getByRole('tab', { name: '渠道', exact: true }).click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: resolve(OUT_DIR, 'channels.png'), omitBackground: true })

    await page.getByRole('tab', { name: '设置', exact: true }).click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: resolve(OUT_DIR, 'settings.png'), omitBackground: true })

    if (errors.length)
      throw new Error(`Page errors during screenshot capture:\n${errors.join('\n')}`)

    console.log('Screenshots generated in docs/screenshots/ (2x DPR)')
  }
  finally {
    await browser.close()
    await server.close()
    if (existsSync(WORK_DIR))
      await rm(WORK_DIR, { recursive: true, force: true })
  }
}

await main()
