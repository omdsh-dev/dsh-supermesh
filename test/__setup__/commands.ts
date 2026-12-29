import type { Page } from 'playwright'
import type { BrowserCommand } from 'vitest/node'
import type { ShellScaffold } from './shell'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { launchShell, logs } from './shell'

const REPO_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))

interface BrowserDshSession {
  scaffold: ShellScaffold
  page?: Page
  errors: () => string[]
  previewDismissed?: boolean
  mutableRoot?: string
}
const sessions = new Map<string, BrowserDshSession>()

async function dismissPreview(session: BrowserDshSession, page: Page): Promise<void> {
  if (session.previewDismissed)
    return
  const preview = page.getByRole('dialog', { name: /^(?:预览版说明|Preview notice)$/iu })
  await preview.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined)
  if (!await preview.isVisible().catch(() => false))
    return
  await preview.getByRole('button', { name: /^(?:继续|Continue)$/u }).click()
  await preview.waitFor({ state: 'hidden' })
  session.previewDismissed = true
}

function runBuild(root: string): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [join(REPO_ROOT, 'scripts', 'build.ts'), '--root', root], {
      cwd: REPO_ROOT,
      env: { ...process.env, FORCE_COLOR: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    let output = ''
    child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
      output += chunk
    })
    child.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
      output += chunk
    })
    child.once('error', reject)
    child.once('exit', (code) => {
      if (code === 0)
        resolvePromise()
      else
        reject(new Error(`rebuild failed (${code}): ${output.slice(-2_000)}`))
    })
  })
}

export const launchDsh: BrowserCommand<[], { baseUrl: string }> = async (context) => {
  if (context.provider.name !== 'playwright')
    throw new Error('DSH E2E requires the Playwright browser provider')
  const scaffold = await launchShell()
  sessions.set(context.sessionId, { scaffold, errors: () => [] })
  if (scaffold.cookie)
    await context.context.addCookies([scaffold.cookie.cookie])
  return { baseUrl: scaffold.baseUrl }
}

export const launchMutableDsh: BrowserCommand<[], { baseUrl: string }> = async (context) => {
  if (context.provider.name !== 'playwright')
    throw new Error('DSH E2E requires the Playwright browser provider')
  const temporary = join(REPO_ROOT, '.temp')
  await mkdir(temporary, { recursive: true })
  const root = await mkdtemp(join(temporary, 'dsh-e2e-plugin-'))
  for (const directory of ['src', 'assets', 'locale'])
    await cp(join(REPO_ROOT, directory), join(root, directory), { recursive: true })
  for (const file of ['package.json', 'tsconfig.json', 'tsdown.config.ts', 'cordis.patch.yml'])
    await copyFile(join(REPO_ROOT, file), join(root, file))
  let scaffold: ShellScaffold
  try {
    await runBuild(root)
    scaffold = await launchShell({ pluginRoot: root })
  }
  catch (error) {
    await rm(root, { recursive: true, force: true })
    throw error
  }
  sessions.set(context.sessionId, { scaffold, errors: () => [], mutableRoot: root })
  if (scaffold.cookie)
    await context.context.addCookies([scaffold.cookie.cookie])
  return { baseUrl: scaffold.baseUrl }
}

export const rebuildMutableDsh: BrowserCommand<[], { oldChunk: string, newChunk: string, oldChunkRetained: boolean, statuses: number[], fetchErrors: string[], finalStatus: number, recovered: boolean, reloadedDescriptionCount: number, pageText: string, pageErrors: string[] }> = async (context) => {
  const session = sessions.get(context.sessionId)
  const page = session?.page
  if (!session?.mutableRoot || !page)
    throw new Error('mutable DSH shell must be launched and opened first')
  const root = session.mutableRoot
  await dismissPreview(session, page)
  await page.getByRole('button', { name: 'Supermesh', exact: true }).click()
  await page.getByText(/多渠道协作与任务编排|Multi-channel collaboration and task orchestration/).first().waitFor({ state: 'visible' })
  const dist = join(root, 'dist')
  const oldChunk = (await readdir(dist)).find(name => name.startsWith('room-') && name.endsWith('.js'))
  if (!oldChunk)
    throw new Error('initial build has no room chunk')
  const sessionFile = join(root, 'src', 'service', 'session.ts')
  const source = await readFile(sessionFile, 'utf8')
  await writeFile(sessionFile, source.replaceAll('runtime_stopping', `runtime_stopping_reload_${Date.now()}`))
  const localeFile = join(root, 'src', 'client', 'locale', 'index.ts')
  const locale = await readFile(localeFile, 'utf8')
  await writeFile(localeFile, locale
    .replace(/desc: '多渠道协作与任务编排[^']*'/, 'desc: \'多渠道协作与任务编排 · reload\'')
    .replace(/desc: 'Multi-channel collaboration and task orchestration[^']*'/, 'desc: \'Multi-channel collaboration and task orchestration · reload\''))
  await page.evaluate(() => {
    const state = { statuses: [] as number[], fetchErrors: [] as string[], stopped: false }
    ;(window as Window & { __supermeshReloadProbe?: typeof state }).__supermeshReloadProbe = state
    void (async () => {
      while (!state.stopped) {
        try {
          const response = await fetch('/api/supermesh/status')
          state.statuses.push(response.status)
        }
        catch (error) {
          state.fetchErrors.push(String(error))
        }
        await new Promise(resolve => setTimeout(resolve, 150))
      }
    })()
  })
  await runBuild(root)
  const probe = await page.evaluate(() => {
    const state = (window as Window & { __supermeshReloadProbe?: { statuses: number[], fetchErrors: string[], stopped: boolean } }).__supermeshReloadProbe
    if (state)
      state.stopped = true
    return state ?? { statuses: [], fetchErrors: [], stopped: true }
  })
  const newChunk = (await readdir(dist)).find(name => name.startsWith('room-') && name.endsWith('.js') && name !== oldChunk)
  if (!newChunk)
    throw new Error('rebuilt dist has no new room chunk')
  let recovered = false
  const reloadedDescription = page.getByText(/多渠道协作与任务编排 · reload|Multi-channel collaboration and task orchestration · reload/)
  try {
    await reloadedDescription.waitFor({ state: 'visible', timeout: 8_000 })
    recovered = true
  }
  catch {
    await page.getByRole('button', { name: 'Supermesh', exact: true }).click()
    try {
      await reloadedDescription.waitFor({ state: 'visible', timeout: 30_000 })
      recovered = true
    }
    catch {}
  }
  const finalStatus = await page.evaluate(async () => (await fetch('/api/supermesh/status')).status)
  const pageText = await page.locator('body').textContent().catch(() => '') ?? ''
  const reloadedDescriptionCount = await reloadedDescription.count()
  return { oldChunk, newChunk, oldChunkRetained: existsSync(join(dist, oldChunk)), statuses: probe.statuses, fetchErrors: probe.fetchErrors, finalStatus, recovered, reloadedDescriptionCount, pageText, pageErrors: session.errors() }
}

export const exerciseOfflineRecovery: BrowserCommand<[], { bannerShown: boolean, bannerHidden: boolean, alerts: string[] }> = async (context) => {
  const session = sessions.get(context.sessionId)
  const page = session?.page
  if (!session || !page)
    throw new Error('DSH page must be opened first')
  await dismissPreview(session, page)
  await session.scaffold.suspend()
  let resumed = false
  try {
    await page.getByRole('button', { name: 'Supermesh', exact: true }).click()
    const banner = page.getByRole('status').filter({ hasText: /Supermesh 连接暂时中断|Supermesh connection interrupted/ })
    await banner.waitFor({ state: 'visible', timeout: 20_000 })
    const cookie = await session.scaffold.resume()
    resumed = true
    if (cookie)
      await context.context.addCookies([cookie.cookie])
    await banner.waitFor({ state: 'hidden', timeout: 30_000 })
    await page.getByText(/多渠道协作与任务编排|Multi-channel collaboration and task orchestration/).first().waitFor({ state: 'visible' })
    let alerts = await page.locator('[role="alert"]').allTextContents()
    const deadline = Date.now() + 12_000
    while (alerts.length && Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 300))
      alerts = await page.locator('[role="alert"]').allTextContents()
    }
    return { bannerShown: true, bannerHidden: true, alerts }
  }
  catch (error) {
    if (!resumed)
      await session.scaffold.resume().catch(() => undefined)
    throw error
  }
}

export const restartDsh: BrowserCommand<[], void> = async (context) => {
  const session = sessions.get(context.sessionId)
  if (!session)
    throw new Error('DSH shell must be launched first')
  await session.page?.close()
  session.page = undefined
  const cookie = await session.scaffold.restart()
  if (cookie)
    await context.context.addCookies([cookie.cookie])
}

export const openDshPage: BrowserCommand<[], { url: string }> = async (context) => {
  const session = sessions.get(context.sessionId)
  if (!session)
    throw new Error('DSH shell must be launched first')
  await session.page?.close()
  const page = await context.context.newPage()
  session.page = page
  session.errors = logs(page).errors
  await page.goto(session.scaffold.baseUrl, { waitUntil: 'load' })
  await page.getByRole('button', { name: 'Supermesh', exact: true }).waitFor({ timeout: 90_000 })
  return { url: page.url() }
}

export const supermeshRequest: BrowserCommand<[string, string, unknown?], { status: number, body: unknown }> = async (context, path, method, body) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  if (!path.startsWith('/api/supermesh/'))
    throw new Error('E2E only permits Supermesh endpoints')
  return page.evaluate(async ({ path, method, body }) => {
    const response = await fetch(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: response.status, body: await response.json() }
  }, { path, method, body })
}

async function dismissPreviewNotice(page: Page): Promise<boolean> {
  const preview = page.getByRole('dialog', { name: /^(?:预览版说明|Preview notice)$/iu })
  if (await preview.count()) {
    await preview.getByRole('button', { name: /^(?:继续|Continue)$/u }).click().catch(() => undefined)
    await preview.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => undefined)
    return true
  }
  return false
}

async function ensurePanel(page: Page): Promise<void> {
  const ticketsTab = page.getByRole('tab', { name: /^(?:工单|Tickets)$/u })
  const preview = page.getByRole('dialog', { name: /^(?:预览版说明|Preview notice)$/iu })
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    await dismissPreviewNotice(page)
    if (await ticketsTab.count()) {
      await page.waitForTimeout(200)
      if (!(await dismissPreviewNotice(page)))
        return
      continue
    }
    const button = page.getByRole('button', { name: 'Supermesh', exact: true })
    if (await button.count()) {
      const clicked = await button.click({ timeout: 2_000 }).then(() => true, () => false)
      if (clicked) {
        await Promise.race([
          preview.waitFor({ state: 'visible', timeout: 3_000 }).catch(() => undefined),
          ticketsTab.waitFor({ state: 'visible', timeout: 3_000 }).catch(() => undefined),
        ])
        await dismissPreviewNotice(page)
        continue
      }
    }
    await page.waitForTimeout(200)
  }
  await dismissPreviewNotice(page)
}

export const seedRecoveryFixture: BrowserCommand<[], {
  projectId: string
  ticketId: string
  otherTicketId: string
  failedWorkerId: string
  sourceThreadId: string
  followedThreadId: string
  contextThreadId: string
  rejectedTriggerId: string
  followedTriggerId: string
  pendingInboxId: string
}> = async (context) => {
  const session = sessions.get(context.sessionId)
  if (!session?.page)
    throw new Error('DSH page must be opened first')
  const suffix = randomUUID().slice(0, 8)
  const projectId = `p-recovery-${suffix}`
  const ticketId = `T-${suffix}`
  const otherTicketId = `T-other-${suffix}`
  const failedWorkerId = `s-failed-${suffix}`
  const sourceThreadId = `github:recovery/${suffix}:1`
  const followedThreadId = `github:recovery/${suffix}:2`
  const contextThreadId = `github:recovery/${suffix}:3`
  const rejectedTriggerId = `${sourceThreadId}:comment:${suffix}`
  const followedTriggerId = `${followedThreadId}:comment:${suffix}`
  const pendingInboxId = `recovery-inbox-${suffix}`
  const at = new Date().toISOString()
  const url = (n: number) => `https://github.com/recovery/${suffix}/issues/${n}`
  const sqlite = new DatabaseSync(join(session.scaffold.home, '.supermesh', 'data.db'))
  sqlite.exec('PRAGMA busy_timeout = 5000;')
  try {
    sqlite.exec('BEGIN')
    const channel = sqlite.prepare('INSERT OR IGNORE INTO "channel" ("id", "name", "enabled", "host", "createdAt") VALUES (?, ?, 1, NULL, ?)')
    channel.run('github', 'GitHub', at)
    channel.run('feishu', 'Feishu', at)
    sqlite.prepare('INSERT INTO "project" ("id", "name", "enabled", "isDefault", "isGroup", "orchestratorSessionId", "defaultMainAgentId", "createdAt", "updatedAt") VALUES (?, ?, 1, 0, 0, NULL, NULL, ?, ?)')
      .run(projectId, `演示项目 ${suffix}`, at, at)
    const thread = sqlite.prepare('INSERT INTO "thread" ("id", "channelId", "mainAgentId", "projectId", "refId", "kind", "title", "url", "createdAt", "updatedAt", "triage", "triagedAt") VALUES (?, \'github\', NULL, ?, ?, \'issue\', ?, ?, ?, ?, \'claimed\', ?)')
    thread.run(sourceThreadId, projectId, `recovery/${suffix}:1`, `修复登录超时问题 ${suffix}`, url(1), at, at, at)
    thread.run(followedThreadId, projectId, `recovery/${suffix}:2`, `跟进接口超时评审 ${suffix}`, url(2), at, at, at)
    thread.run(contextThreadId, projectId, `recovery/${suffix}:3`, `相关背景讨论 ${suffix}`, url(3), at, at, at)
    const ticket = sqlite.prepare('INSERT INTO "ticket" ("id", "projectId", "channelId", "mainAgentId", "title", "description", "status", "deliveryMode", "resultSummary", "workspaceDir", "createdAt", "updatedAt", "startedAt", "endedAt", "paused", "prepareError") VALUES (?, ?, \'github\', NULL, ?, ?, \'running\', \'code\', NULL, NULL, ?, ?, ?, NULL, 0, NULL)')
    ticket.run(ticketId, projectId, `修复登录超时并补充回归测试 ${suffix}`, '失败的 Worker 等待人工重试。', at, at, at)
    ticket.run(otherTicketId, projectId, `其他工单 ${suffix}`, null, at, at, at)
    const link = sqlite.prepare('INSERT INTO "ticket_thread" ("ticketId", "threadId", "relation", "ownsPullRequest", "createdAt") VALUES (?, ?, ?, 0, ?)')
    link.run(ticketId, sourceThreadId, 'source', at)
    link.run(ticketId, followedThreadId, 'followed', at)
    link.run(ticketId, contextThreadId, 'context', at)
    link.run(otherTicketId, followedThreadId, 'followed', at)
    sqlite.prepare('INSERT INTO "worker" ("id", "ticketId", "status", "priority", "createdAt", "startedAt", "endedAt", "title", "endedReason", "workspaceDir", "directCheckout", "reportState", "report", "reportAt", "backgroundUntil", "recoveryNote", "retryAttempts", "retryAt") VALUES (?, ?, \'ended\', \'human\', ?, ?, ?, ?, \'failed\', NULL, 0, \'failed\', ?, ?, NULL, NULL, 0, NULL)')
      .run(failedWorkerId, ticketId, at, at, at, '失败 Worker', 'Worker 执行失败：测试进程异常退出', at)
    const trigger = sqlite.prepare('INSERT INTO "trigger" ("id", "channelId", "kind", "actorName", "human", "mentioned", "text", "url", "at", "ref") VALUES (?, \'github\', \'comment\', ?, 1, 1, ?, ?, ?, NULL)')
    trigger.run(rejectedTriggerId, 'guest', '请修复这个登录问题', url(1), at)
    trigger.run(followedTriggerId, 'guest', '这条跟进消息需要重新评估', url(2), at)
    const triggerThread = sqlite.prepare('INSERT INTO "trigger_thread" ("triggerId", "threadId", "relation", "createdAt") VALUES (?, ?, \'primary\', ?)')
    triggerThread.run(rejectedTriggerId, sourceThreadId, at)
    triggerThread.run(followedTriggerId, followedThreadId, at)
    const disposition = sqlite.prepare('INSERT INTO "trigger_disposition" ("id", "triggerId", "stage", "outcome", "reason", "at", "ticketId") VALUES (?, ?, ?, ?, ?, ?, NULL)')
    disposition.run(`d-${suffix}-1`, rejectedTriggerId, 'admission', 'not_administrator', '发送者不是管理员，不能直接发起任务；请由管理员确认', at)
    disposition.run(`d-${suffix}-2`, rejectedTriggerId, 'evaluation', 'skipped', '未通过来源准入，未进入评估', at)
    const grant = sqlite.prepare('INSERT INTO "ticket_authorization" ("id", "ticketId", "channelId", "triggerId", "threadId", "actorName", "actorId", "basis", "scope", "policyDigest", "createdAt", "recheckedAt", "recheckResult", "recheckReason", "revokedAt") VALUES (?, ?, \'github\', NULL, ?, NULL, NULL, \'manual\', ?, \'seed\', ?, NULL, NULL, NULL, NULL)')
    grant.run(`auth-${suffix}`, ticketId, sourceThreadId, JSON.stringify({ projectId, threadIds: [sourceThreadId, followedThreadId, contextThreadId] }), at)
    grant.run(`auth-other-${suffix}`, otherTicketId, followedThreadId, JSON.stringify({ projectId, threadIds: [followedThreadId] }), at)
    sqlite.prepare('INSERT INTO "inbox" ("id", "seq", "type", "origin", "kind", "message", "createdAt", "projectId", "ticketId", "threadId", "triggerId", "title", "status", "deliveryState", "deliveryAttempts", "escalations") VALUES (?, ?, \'manager\', \'channel\', \'trigger\', ?, ?, ?, ?, ?, ?, ?, \'pending\', \'queued\', 0, 0)')
      .run(pendingInboxId, Number.parseInt(suffix.slice(0, 4), 16) % 100000, '待处理跟进', at, projectId, ticketId, followedThreadId, followedTriggerId, '待处理跟进')
    sqlite.exec('COMMIT')
  }
  catch (error) {
    sqlite.exec('ROLLBACK')
    throw error
  }
  finally {
    sqlite.close()
  }
  return { projectId, ticketId, otherTicketId, failedWorkerId, sourceThreadId, followedThreadId, contextThreadId, rejectedTriggerId, followedTriggerId, pendingInboxId }
}

export const uiOpen: BrowserCommand<[string], void> = async (context, hash) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  await ensurePanel(page)
  await page.evaluate((value) => {
    window.location.hash = value
  }, hash)
  await page.waitForFunction(value => window.location.hash === value, hash)
}

export const uiClickButton: BrowserCommand<[string, { inDialog?: boolean }?], string> = async (context, pattern, options) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  if (!options?.inDialog)
    await dismissPreviewNotice(page)
  const scope = options?.inDialog ? page.getByRole('dialog').last() : page
  const button = scope.getByRole('button', { name: new RegExp(pattern, 'u') }).first()
  const text = (await button.textContent())?.trim() ?? ''
  try {
    await button.click({ timeout: options?.inDialog ? 15_000 : 5_000 })
  }
  catch (error) {
    if (options?.inDialog || !(await dismissPreviewNotice(page)))
      throw error
    await button.click()
  }
  return text
}

export const uiWaitForText: BrowserCommand<[string], void> = async (context, pattern) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  await page.getByText(new RegExp(pattern, 'u')).first().waitFor({ state: 'visible', timeout: 15_000 })
}

export const uiStopwatch: BrowserCommand<[], { status: string[], alerts: string[] }> = async (context) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  return page.evaluate(() => ({
    status: [...document.querySelectorAll('[role="status"]')].map(node => node.textContent?.trim() ?? '').filter(Boolean),
    alerts: [...document.querySelectorAll('[role="alert"]')].map(node => node.textContent?.trim() ?? '').filter(Boolean),
  }))
}

export const uiClickRowButton: BrowserCommand<[string, string], void> = async (context, rowPattern, buttonPattern) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  const button = page.locator('li').filter({ hasText: new RegExp(rowPattern, 'u') }).getByRole('button', { name: new RegExp(buttonPattern, 'u') }).first()
  await button.click()
}

export const uiReload: BrowserCommand<[], void> = async (context) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  await page.reload({ waitUntil: 'load' })
  await page.getByRole('button', { name: 'Supermesh', exact: true }).waitFor({ timeout: 60_000 })
  await ensurePanel(page)
  await page.getByRole('tab', { name: /^(?:工单|Tickets)$/u }).waitFor({ state: 'visible', timeout: 60_000 })
}

export const uiSetViewport: BrowserCommand<[number, number], void> = async (context, width, height) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(400)
}

export const seedOverviewLoad: BrowserCommand<[number], string> = async (context, count) => {
  const session = sessions.get(context.sessionId)
  if (!session)
    throw new Error('DSH shell must be launched first')
  const sqlite = new DatabaseSync(join(session.scaffold.home, '.supermesh', 'data.db'))
  sqlite.exec('PRAGMA busy_timeout = 5000;')
  const tag = randomUUID().slice(0, 8)
  const at = new Date().toISOString()
  try {
    sqlite.exec('BEGIN')
    const channel = sqlite.prepare('INSERT OR IGNORE INTO "channel" ("id", "name", "enabled", "host", "createdAt") VALUES (?, ?, 1, NULL, ?)')
    channel.run('github', 'GitHub', at)
    sqlite.prepare('INSERT OR IGNORE INTO "project" ("id", "name", "enabled", "isDefault", "isGroup", "orchestratorSessionId", "defaultMainAgentId", "createdAt", "updatedAt") VALUES (?, ?, 1, 0, 0, NULL, NULL, ?, ?)')
      .run('p-overview-load', '批量任务压测项目', at, at)
    const maxSeq = Number((sqlite.prepare('SELECT COALESCE(MAX("seq"), 0) AS maxSeq FROM "inbox"').get() as { maxSeq: number }).maxSeq)
    const inbox = sqlite.prepare('INSERT INTO "inbox" ("id", "seq", "type", "origin", "kind", "message", "createdAt", "projectId", "title", "status", "deliveryState", "deliveryAttempts", "escalations") VALUES (?, ?, \'user\', \'channel\', \'ask\', ?, ?, \'p-overview-load\', ?, \'pending\', \'queued\', 0, 0)')
    for (let index = 0; index < count; index++)
      inbox.run(`load-ask-${tag}-${index}`, maxSeq + index + 1, `待回答任务 ${tag}-${index}`, at, `待回答任务 ${tag}-${index}`)
    const ticket = sqlite.prepare('INSERT INTO "ticket" ("id", "projectId", "channelId", "mainAgentId", "title", "description", "status", "deliveryMode", "resultSummary", "workspaceDir", "createdAt", "updatedAt", "startedAt", "endedAt", "paused", "prepareError") VALUES (?, \'p-overview-load\', \'github\', NULL, ?, NULL, \'ready\', \'code\', ?, NULL, ?, ?, ?, NULL, 0, NULL)')
    for (let index = 0; index < count; index++)
      ticket.run(`T-load-${tag}-${index}`, `待验收任务 ${tag}-${index}`, `交付摘要 ${tag}-${index}`, at, at, at)
    sqlite.exec('COMMIT')
  }
  catch (error) {
    sqlite.exec('ROLLBACK')
    throw error
  }
  finally {
    sqlite.close()
  }
  return tag
}

export const processingBarMetrics: BrowserCommand<[], {
  count: number
  bars: { height: number, width: number, top: number, text: string, buttons: number, listItems: number, scrollWidth: number, clientWidth: number }[]
  viewportWidth: number
  documentOverflow: number
}> = async (context) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  return page.evaluate(() => {
    const bars = [...document.querySelectorAll('section[aria-label]')]
      .filter(element => /^(?:全局处理控制|Global processing control)$/u.test(element.getAttribute('aria-label') ?? ''))
      .map((element) => {
        const rect = element.getBoundingClientRect()
        return {
          height: rect.height,
          width: rect.width,
          top: rect.top,
          text: (element.textContent ?? '').replace(/\s+/gu, ' ').trim(),
          buttons: element.querySelectorAll('button').length,
          listItems: element.querySelectorAll('li').length,
          scrollWidth: element.scrollWidth,
          clientWidth: element.clientWidth,
        }
      })
    return {
      count: bars.length,
      bars,
      viewportWidth: window.innerWidth,
      documentOverflow: document.documentElement.scrollWidth - window.innerWidth,
    }
  })
}

export const ticketDetailLayoutMetrics: BrowserCommand<[], {
  headings: { title: string, inAside: boolean, x: number, y: number, width: number, height: number }[]
  asideFirstHeading: string | null
  viewportWidth: number
  documentOverflow: number
}> = async (context) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  return page.evaluate(() => {
    const titles = ['关联上下文', 'Related context', '授权与复核', 'Authorization snapshot and recheck', '触发记录', 'Trigger history', '执行会话', 'Worker executions']
    const headingOf = (element: Element): { title: string, inAside: boolean, x: number, y: number, width: number, height: number } | null => {
      const text = (element.textContent ?? '').replace(/\s+/gu, ' ').trim()
      const title = titles.find(candidate => text.startsWith(candidate))
      if (!title)
        return null
      const section = element.closest('section') ?? element
      const rect = section.getBoundingClientRect()
      return { title, inAside: Boolean(element.closest('aside')), x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    }
    const headings = [...document.querySelectorAll('h3')].map(headingOf).filter((item): item is NonNullable<typeof item> => item !== null)
    const aside = document.querySelector('aside')
    const asideHeadings = aside ? [...aside.querySelectorAll('h3')].map(element => (element.textContent ?? '').replace(/\s+/gu, ' ').trim()) : []
    const firstTitle = asideHeadings.map(text => titles.find(candidate => text.startsWith(candidate))).find(Boolean) ?? null
    return {
      headings,
      asideFirstHeading: firstTitle,
      viewportWidth: window.innerWidth,
      documentOverflow: document.documentElement.scrollWidth - window.innerWidth,
    }
  })
}

export const supermeshAnonymousRequest: BrowserCommand<[string, string, unknown?], { status: number, body: unknown }> = async (context, path, method, body) => {
  const page = sessions.get(context.sessionId)?.page
  if (!page)
    throw new Error('DSH page must be opened first')
  if (!path.startsWith('/api/supermesh/'))
    throw new Error('E2E only permits Supermesh endpoints')
  return page.evaluate(async ({ path, method, body }) => {
    const response = await fetch(path, {
      method,
      credentials: 'omit',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: response.status, body: await response.json().catch(() => ({})) }
  }, { path, method, body })
}

export const recoveryDbState: BrowserCommand<[string], { ticket: unknown, workers: unknown[] }> = async (context, ticketId) => {
  const session = sessions.get(context.sessionId)
  if (!session)
    throw new Error('DSH shell must be launched first')
  const sqlite = new DatabaseSync(join(session.scaffold.home, '.supermesh', 'data.db'))
  sqlite.exec('PRAGMA busy_timeout = 5000;')
  try {
    const ticket = sqlite.prepare('SELECT id, status, paused, prepareError FROM ticket WHERE id = ?').get(ticketId)
    const workers = sqlite.prepare('SELECT id, status, endedReason, reportState, report, startedAt FROM worker WHERE ticketId = ? ORDER BY createdAt, id').all(ticketId)
    return { ticket, workers }
  }
  finally {
    sqlite.close()
  }
}

export const openSupermeshOrchestratorSession: BrowserCommand<[], { sessionId: string, panelSessionId: unknown, errors: string[] }> = async (context) => {
  const session = sessions.get(context.sessionId)
  const page = session?.page
  if (!session || !page)
    throw new Error('DSH page must be opened first')
  const preview = page.getByRole('dialog', { name: /^(?:预览版说明|Preview notice)$/iu })
  if (!session.previewDismissed) {
    await preview.getByRole('button', { name: /^(?:继续|Continue)$/u }).click()
    await preview.waitFor({ state: 'hidden' })
    session.previewDismissed = true
  }
  await page.getByRole('button', { name: 'Supermesh', exact: true }).click()
  const openOrchestrator = page.getByRole('button', { name: /^(?:打开主会话|Open orchestrator session)$/u })
  await openOrchestrator.waitFor({ state: 'visible' })
  await openOrchestrator.click()
  const menu = page.getByRole('menu')
  await menu.waitFor({ state: 'visible' })
  const created = page.waitForResponse(response => new URL(response.url()).pathname === '/api/supermesh/session/orchestrator' && response.request().method() === 'PUT')
  await menu.getByRole('menuitem', { name: /^(?:打开主会话|Open orchestrator session)$/u }).click()
  const response = await created
  if (response.status() !== 200)
    throw new Error(`orchestrator session creation failed: ${await response.text()}`)
  const result = await response.json() as { sessionId: string }
  const panel = await page.evaluate(async () => {
    const response = await fetch('/api/supermesh/session/role')
    if (!response.ok)
      throw new Error('session role lookup failed')
    const value = await response.json() as { sessions: { sessionId: string, role: string }[] }
    return { orchestratorSessionId: value.sessions.find(session => session.role === 'orchestrator')?.sessionId ?? null }
  })
  return { sessionId: result.sessionId, panelSessionId: panel.orchestratorSessionId, errors: session.errors() }
}

export const openSupermeshManagerSessionMenu: BrowserCommand<[string, string], { menuItems: string[], sessionId: string, panelSessionId: string | null, errors: string[] }> = async (context, projectId, name) => {
  const session = sessions.get(context.sessionId)
  const page = session?.page
  if (!session || !page)
    throw new Error('DSH page must be opened first')
  const preview = page.getByRole('dialog', { name: /^(?:预览版说明|Preview notice)$/iu })
  if (!session.previewDismissed) {
    await preview.getByRole('button', { name: /^(?:继续|Continue)$/u }).click()
    await preview.waitFor({ state: 'hidden' })
    session.previewDismissed = true
  }
  await page.getByRole('button', { name: 'Supermesh', exact: true }).click()
  const trigger = page.getByRole('button', { name: /^(?:打开项目会话|Open manager session)$/u })
  await trigger.waitFor({ state: 'visible' })
  await trigger.click()
  const menu = page.getByRole('menu')
  await menu.waitFor({ state: 'visible' })
  const items = menu.getByRole('menuitem')
  await items.first().waitFor({ state: 'visible' })
  const menuItems = (await items.allTextContents()).map(text => text.trim())
  const target = menu.getByRole('menuitem', { name, exact: true })
  await target.waitFor({ state: 'visible' })
  const created = page.waitForResponse(response => new URL(response.url()).pathname === `/api/supermesh/project/${encodeURIComponent(projectId)}/session` && response.request().method() === 'PUT')
  await target.click()
  const response = await created
  if (response.status() !== 200)
    throw new Error(`manager session creation failed: ${await response.text()}`)
  const result = await response.json() as { sessionId: string }
  await menu.waitFor({ state: 'hidden' })
  const panel = await page.evaluate(async (sessionId) => {
    const response = await fetch('/api/supermesh/session/role')
    if (!response.ok)
      throw new Error('session role lookup failed')
    const value = await response.json() as { sessions: { sessionId: string, role: string }[] }
    return { managerSessionId: value.sessions.find(item => item.role === 'manager' && item.sessionId === sessionId)?.sessionId ?? null }
  }, result.sessionId)
  return { menuItems, sessionId: result.sessionId, panelSessionId: panel.managerSessionId, errors: session.errors() }
}

export const openSupermeshAgentsSettings: BrowserCommand<[], { alerts: string[], errors: string[] }> = async (context) => {
  const session = sessions.get(context.sessionId)
  const page = session?.page
  if (!session || !page)
    throw new Error('DSH page must be opened first')
  const preview = page.getByRole('dialog', { name: /^(?:预览版说明|Preview notice)$/iu })
  if (!session.previewDismissed) {
    await preview.getByRole('button', { name: /^(?:继续|Continue)$/u }).click()
    await preview.waitFor({ state: 'hidden' })
    session.previewDismissed = true
  }
  await page.getByRole('button', { name: 'Supermesh', exact: true }).click()
  await page.getByRole('tab', { name: /^(?:设置|Settings)$/u }).click()
  const section = page.getByRole('button', { name: /^(?:智能体|Agents)$/u })
  await section.waitFor({ state: 'visible' })
  await page.evaluate(() => {
    const observed: string[] = []
    const watch = (): void => {
      for (const alert of document.querySelectorAll('[role="alert"]')) {
        const text = alert.textContent?.trim() ?? ''
        if (/无法加载模型目录|Model catalog unavailable/u.test(text) && !observed.includes(text))
          observed.push(text)
      }
    }
    watch()
    new MutationObserver(watch).observe(document.body, { childList: true, subtree: true, characterData: true })
    ;(window as Window & { __supermeshCatalogAlerts?: string[] }).__supermeshCatalogAlerts = observed
  })
  await section.click()
  await page.getByRole('heading', { name: /^(?:智能体|Agents)$/u }).waitFor({ state: 'visible' })
  await page.getByRole('button', { name: /^(?:通用设置|General)$/u }).click()
  await section.click()
  await page.getByRole('heading', { name: /^(?:智能体|Agents)$/u }).waitFor({ state: 'visible' })
  const alerts = await page.evaluate(() => (window as Window & { __supermeshCatalogAlerts?: string[] }).__supermeshCatalogAlerts ?? [])
  return { alerts, errors: session.errors() }
}

export const openSupermeshAgentsSettingsAfterSessionExpiry: BrowserCommand<[], { alerts: string[] }> = async (context) => {
  const session = sessions.get(context.sessionId)
  const page = session?.page
  if (!session || !page)
    throw new Error('DSH page must be opened first')
  const preview = page.getByRole('dialog', { name: /^(?:预览版说明|Preview notice)$/iu })
  if (!session.previewDismissed) {
    await preview.getByRole('button', { name: /^(?:继续|Continue)$/u }).click()
    await preview.waitFor({ state: 'hidden' })
    session.previewDismissed = true
  }
  await page.getByRole('button', { name: 'Supermesh', exact: true }).click()
  await page.getByRole('tab', { name: /^(?:设置|Settings)$/u }).click()
  const section = page.getByRole('button', { name: /^(?:智能体|Agents)$/u })
  await section.waitFor({ state: 'visible' })
  const cookie = session.scaffold.cookie?.cookie
  if (!cookie)
    throw new Error('DSH launch returned no session cookie')
  await context.context.clearCookies({ name: cookie.name })
  await page.evaluate(() => {
    const observed: string[] = []
    const watch = (): void => {
      for (const alert of document.querySelectorAll('[role="alert"]')) {
        const text = alert.textContent?.trim() ?? ''
        if (/无法加载模型目录|Model catalog unavailable/u.test(text) && !observed.includes(text))
          observed.push(text)
      }
    }
    watch()
    new MutationObserver(watch).observe(document.body, { childList: true, subtree: true, characterData: true })
    ;(window as Window & { __supermeshCatalogAlerts?: string[] }).__supermeshCatalogAlerts = observed
  })
  await section.click()
  const alert = page.getByRole('alert').filter({ hasText: /无法加载模型目录|Model catalog unavailable/u })
  await alert.waitFor({ state: 'visible' })
  const alerts = await page.evaluate(() => (window as Window & { __supermeshCatalogAlerts?: string[] }).__supermeshCatalogAlerts ?? [])
  return { alerts }
}

export const reenableWithForge: BrowserCommand<[], void> = async (context) => {
  const session = sessions.get(context.sessionId)
  const page = session?.page
  if (!session || !page)
    throw new Error('DSH page must be opened first')
  const preview = page.getByRole('dialog', { name: /^(?:预览版说明|Preview notice)$/iu })
  if (!session.previewDismissed) {
    await preview.getByRole('button', { name: /^(?:继续|Continue)$/u }).click()
    await preview.waitFor({ state: 'hidden' })
    session.previewDismissed = true
  }
  await page.getByRole('button', { name: /^(?:插件|Plugins)$/iu }).click()
  const mesh = /Supermesh/iu
  const forge = /变更请求与工作树|Change requests & worktrees/iu
  const button = page.getByRole('button', { name: 'Supermesh', exact: true })
  const list = page.locator('[data-plugin-scroll-list]')
  await list.locator('[data-mine-group]').first().waitFor({ state: 'visible' })
  for (const [name, checked] of [[mesh, false], [forge, true], [mesh, true]] as const) {
    const entry = list.getByRole('button', { name })
    if (!await entry.isVisible()) {
      for (const expand of await list.locator('button[aria-expanded="false"]').all())
        await expand.click()
    }
    await entry.click()
    const toggle = new RegExp(`^(?:启用\\s+|Enable\\s+)(?:${name.source})`, 'iu')
    await page.getByRole('switch', { name: toggle, checked: !checked }).click()
    await page.getByRole('switch', { name: toggle, checked, disabled: false }).waitFor()
    if (name === mesh)
      await button.waitFor({ state: checked ? 'visible' : 'hidden' })
    if (await page.getByText(/entries did not activate|missed the module table/u).count())
      throw new Error('DSH failed to activate the bundle or synchronize the page')
  }
}

export const getDshErrors: BrowserCommand<[], string[]> = async (context) => {
  const session = sessions.get(context.sessionId)
  if (!session?.page)
    throw new Error('DSH page must be opened first')
  return session.errors()
}

export const closeDsh: BrowserCommand<[], void> = async (context) => {
  const session = sessions.get(context.sessionId)
  if (!session)
    return
  sessions.delete(context.sessionId)
  try {
    await session.page?.close()
  }
  finally {
    try {
      await session.scaffold.close()
    }
    finally {
      if (session.mutableRoot)
        await rm(session.mutableRoot, { recursive: true, force: true })
    }
  }
}
