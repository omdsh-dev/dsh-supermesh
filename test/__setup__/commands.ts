import type { Page } from 'playwright'
import type { BrowserCommand } from 'vitest/node'
import type { ShellScaffold } from './shell'
import { launchShell, logs } from './shell'

interface BrowserDshSession {
  scaffold: ShellScaffold
  page?: Page
  errors: () => string[]
  previewDismissed?: boolean
}
const sessions = new Map<string, BrowserDshSession>()

export const launchDsh: BrowserCommand<[], { baseUrl: string }> = async (context) => {
  if (context.provider.name !== 'playwright')
    throw new Error('DSH E2E requires the Playwright browser provider')
  const scaffold = await launchShell()
  sessions.set(context.sessionId, { scaffold, errors: () => [] })
  if (scaffold.cookie)
    await context.context.addCookies([scaffold.cookie.cookie])
  return { baseUrl: scaffold.baseUrl }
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
    await session.scaffold.close()
  }
}
