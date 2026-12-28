import type { Page } from 'playwright'
import type { BrowserCommand } from 'vitest/node'
import type { ShellScaffold } from './shell'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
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
  for (const [name, checked] of [[mesh, false], [forge, true], [mesh, true]] as const) {
    await page.getByRole('switch', { name, checked: !checked }).click()
    await page.getByRole('switch', { name, checked, disabled: false }).waitFor()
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
