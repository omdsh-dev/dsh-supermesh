import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    restartDsh: () => Promise<void>
    reenableWithForge: () => Promise<void>
    openSupermeshOrchestratorSession: () => Promise<{ sessionId: string, panelSessionId: unknown, errors: string[] }>
    openSupermeshManagerSessionMenu: (projectId: string, name: string) => Promise<{ menuItems: string[], sessionId: string, panelSessionId: string | null, errors: string[] }>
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

  it('lists only the user-created project after sync and opens its manager session', async () => {
    const name = '订单中心'
    const created = await commands.supermeshRequest('/api/supermesh/project', 'POST', { name })
    expect(created.status).toBe(200)
    if (!created.body || typeof created.body !== 'object' || !('id' in created.body) || typeof created.body.id !== 'string')
      throw new Error('expected a project id')
    const id = created.body.id
    expect(await commands.supermeshRequest('/api/supermesh/project/sync', 'POST')).toMatchObject({ status: 200, body: [{ id, name }] })
    const before = await commands.supermeshRequest('/api/supermesh/project', 'GET')
    expect(before.status).toBe(200)
    expect(before.body).toEqual([
      expect.objectContaining({ id, name, isGroup: 1, enabled: 1, available: true, repositories: [], session: { sessionId: null, status: 'not_created' } }),
    ])
    const result = await commands.openSupermeshManagerSessionMenu(id, name)
    expect(result.menuItems).toEqual([name])
    expect(result.sessionId).toEqual(expect.any(String))
    expect(result.sessionId.length).toBeGreaterThan(0)
    expect(result.panelSessionId).toBe(result.sessionId)
    expect(result.errors).toEqual([])
    const after = await commands.supermeshRequest('/api/supermesh/project', 'GET')
    expect(after.status).toBe(200)
    expect(after.body).toEqual([
      expect.objectContaining({
        id,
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
