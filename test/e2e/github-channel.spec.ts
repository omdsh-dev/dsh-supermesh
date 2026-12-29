import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    launchMutableDsh: () => Promise<{ baseUrl: string }>
    openDshPage: () => Promise<{ url: string }>
    uiOpen: (hash: string) => Promise<void>
    uiClickButton: (pattern: string, options?: { inDialog?: boolean }) => Promise<string>
    uiWaitForText: (pattern: string) => Promise<void>
    supermeshRequest: (path: string, method: string, body?: unknown) => Promise<{ status: number, body: unknown }>
    getDshErrors: () => Promise<string[]>
    closeDsh: () => Promise<void>
  }
}

describe('github channel pool, monitor cadence, and auth routes in isolated DSH', () => {
  beforeAll(async () => {
    await commands.launchMutableDsh()
    await commands.openDshPage()
  }, 120_000)
  afterEach(async () => {
    await commands.supermeshRequest('/api/supermesh/channel/github/configuration', 'PUT', {
      collectIntervalSeconds: 120,
      mergeMode: 'host_default',
      mergeAccountId: null,
    })
  })
  afterAll(async () => {
    await commands.closeDsh()
  })

  it('renders GitHub channel pool and monitor controls in Chromium and persists preset interval click', async () => {
    await commands.uiOpen('#/channel/github')
    await commands.uiWaitForText('账号池与角色分配|Account Pool & Role Assignment')
    await commands.uiWaitForText('监控频率与配额水位|Polling Cadence & Rate Limit')
    await commands.uiClickButton('^5m$')

    await expect.poll(async () => {
      const response = await commands.supermeshRequest('/api/supermesh/setting', 'GET')
      return (response.body as { collectIntervalSeconds?: number }).collectIntervalSeconds
    }, { timeout: 10_000 }).toBe(300)

    expect(await commands.getDshErrors()).toEqual([])
  })

  it('exposes github account pool, persists polling interval and merge mode, and validates auth/account routes', async () => {
    const initial = await commands.supermeshRequest('/api/supermesh/channel', 'GET')
    expect(initial.status).toBe(200)
    const list = initial.body as Array<{ id: string, collectIntervalSeconds?: number, githubPool?: { accounts: unknown[], mergeMode: string, rateLimit: { baseIntervalSeconds: number, effectiveIntervalSeconds: number } | null } }>
    const github = list.find(item => item.id === 'github')
    expect(github).toBeDefined()
    expect(github?.collectIntervalSeconds).toBe(120)
    expect(github?.githubPool).toMatchObject({
      accounts: [],
      mergeMode: 'host_default',
      rateLimit: {
        baseIntervalSeconds: 120,
        effectiveIntervalSeconds: 120,
      },
    })

    const updated = await commands.supermeshRequest('/api/supermesh/channel/github/configuration', 'PUT', {
      collectIntervalSeconds: 300,
      mergeMode: 'bot',
    })
    expect(updated.status).toBe(200)
    expect(updated.body).toMatchObject({
      channel: {
        id: 'github',
        collectIntervalSeconds: 300,
        githubPool: {
          mergeMode: 'bot',
        },
      },
    })

    const invalidInterval = await commands.supermeshRequest('/api/supermesh/channel/github/configuration', 'PUT', {
      collectIntervalSeconds: 10,
    })
    expect(invalidInterval.status).toBe(400)

    const cancelAuth = await commands.supermeshRequest('/api/supermesh/channel/github/authentication', 'DELETE')
    expect(cancelAuth).toEqual({ status: 200, body: { cancelled: true } })

    const missingAccount = await commands.supermeshRequest('/api/supermesh/channel/github/account/github%3Amissing', 'DELETE')
    expect(missingAccount.status).toBe(400)
    expect(missingAccount.body).toMatchObject({ message: 'account_not_found' })

    const diag = await commands.supermeshRequest('/api/supermesh/channel/github/diagnostics', 'GET')
    expect(diag.status).toBe(200)
    expect(diag.body).toMatchObject({
      cliInstalled: expect.any(Boolean),
      proxyConfigured: expect.any(Boolean),
      proxyReachable: expect.any(Boolean),
      hostDefault: {
        cliInstalled: expect.any(Boolean),
        authenticated: expect.any(Boolean),
      },
    })
  })
})
