import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    restartDsh: () => Promise<void>
    reenableWithForge: () => Promise<void>
    openSupermeshOrchestratorSession: () => Promise<{ sessionId: string, panelSessionId: unknown, errors: string[] }>
    openSupermeshManagerSessionEmptyMenu: () => Promise<{ emptyText: string, errors: string[] }>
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

  it('shows an empty manager session menu when no projects exist', async () => {
    const result = await commands.openSupermeshManagerSessionEmptyMenu()
    expect(result.emptyText).toMatch(/^(?:暂无项目|No projects yet)$/u)
    expect(result.errors).toEqual([])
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
