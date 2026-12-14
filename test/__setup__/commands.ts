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
  const created = page.waitForResponse(response => new URL(response.url()).pathname === '/api/supermesh/session/orchestrator' && response.request().method() === 'PUT')
  await openOrchestrator.click()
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

export const openSupermeshManagerSessionEmptyMenu: BrowserCommand<[], { emptyText: string, errors: string[] }> = async (context) => {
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
  const empty = menu.getByText(/^(?:暂无项目|No projects yet)$/u)
  await empty.waitFor({ state: 'visible' })
  const emptyText = (await empty.textContent())?.trim() ?? ''
  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'hidden' })
  return { emptyText, errors: session.errors() }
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
    await session.scaffold.close()
  }
}
