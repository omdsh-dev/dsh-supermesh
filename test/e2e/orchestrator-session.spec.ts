import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    restartDsh: () => Promise<void>
    reenableWithForge: () => Promise<void>
    openSupermeshOrchestratorSession: () => Promise<{ sessionId: string, panelSessionId: unknown, errors: string[] }>
    openSupermeshManagerSessionMenu: () => Promise<{ menuItems: string[], sessionId: string, panelSessionId: string | null, errors: string[] }>
  }
}

describe('supermesh orchestrator session in an isolated official DSH instance', () => {
  beforeAll(async () => {
    await commands.launchDsh()
    await commands.openDshPage()
  })
  afterAll(async () => {
    await commands.closeDsh()
  })

  it('reuses the orchestrator session live and restores its role after a host restart', async () => {
    const first = await commands.openSupermeshOrchestratorSession()
    expect(first.sessionId).toEqual(expect.any(String))
    expect(first.sessionId.length).toBeGreaterThan(0)
    expect(first.panelSessionId).toBe(first.sessionId)
    expect(first.errors).toEqual([])
    const second = await commands.openSupermeshOrchestratorSession()
    expect(second.sessionId).toBe(first.sessionId)
    expect(second.panelSessionId).toBe(first.sessionId)
    expect(second.errors).toEqual([])

    await commands.restartDsh()
    await commands.openDshPage()
    const roles = await commands.supermeshRequest('/api/supermesh/session/role', 'GET')
    expect(roles.status).toBe(200)
    expect(roles.body).toMatchObject({ sessions: [{ sessionId: first.sessionId, role: 'orchestrator' }] })
    const restored = await commands.supermeshRequest('/api/supermesh/session/orchestrator', 'PUT')
    expect(restored.status).toBe(200)
    expect(restored.body).toMatchObject({ sessionId: first.sessionId })
  })

  it('lists the default project in the manager session menu and opens its session', async () => {
    const before = await commands.supermeshRequest('/api/supermesh/project', 'GET')
    expect(before.status).toBe(200)
    expect(before.body).toEqual([
      expect.objectContaining({ id: 'default_ops', name: '通用与运维', isDefault: 1, enabled: 1 }),
    ])
    const result = await commands.openSupermeshManagerSessionMenu()
    expect(result.menuItems).toEqual(['通用与运维'])
    expect(result.sessionId).toEqual(expect.any(String))
    expect(result.sessionId.length).toBeGreaterThan(0)
    expect(result.panelSessionId).toBe(result.sessionId)
    expect(result.errors).toEqual([])
    const after = await commands.supermeshRequest('/api/supermesh/project', 'GET')
    expect(after.status).toBe(200)
    expect(after.body).toEqual([
      expect.objectContaining({
        id: 'default_ops',
        session: expect.objectContaining({ sessionId: result.sessionId }),
      }),
    ])
  })

  it('reactivates on the same page after enabling Forge and survives another restart', async () => {
    await commands.openDshPage()
    await commands.reenableWithForge()
    expect((await commands.supermeshRequest('/api/supermesh/status', 'GET')).status).toBe(200)
    expect(await commands.getDshErrors()).toEqual([])
    await commands.restartDsh()
    await commands.openDshPage()
    expect((await commands.supermeshRequest('/api/supermesh/status', 'GET')).status).toBe(200)
    expect(await commands.getDshErrors()).toEqual([])
  })
})
