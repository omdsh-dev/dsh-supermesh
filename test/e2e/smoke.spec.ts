import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    launchDsh: () => Promise<{ baseUrl: string }>
    openDshPage: () => Promise<{ url: string }>
    supermeshRequest: (path: string, method: string, body?: unknown) => Promise<{ status: number, body: unknown }>
    getDshErrors: () => Promise<string[]>
    closeDsh: () => Promise<void>
  }
}

describe('supermesh in the official DSH shell', () => {
  let openedUrl = ''
  beforeAll(async () => {
    await commands.launchDsh()
  })
  beforeEach(async () => {
    openedUrl = (await commands.openDshPage()).url
  })
  afterEach(async () => {
    const restored = await commands.supermeshRequest('/api/supermesh/setting', 'PATCH', { maxWorkers: 10, humanReservedSlots: 1, inboxPush: true })
    expect(restored.status).toBe(200)
    expect(restored.body).toMatchObject({ maxWorkers: 10, inboxPush: true })
  })
  afterAll(async () => {
    await commands.closeDsh()
  })

  it('loads the Supermesh client and its authenticated resource routes in Chromium', async () => {
    expect(new URL(openedUrl).pathname).toBe('/')
    const [project, ticket, node, edge, group, status, setting] = await Promise.all([
      commands.supermeshRequest('/api/supermesh/project', 'GET'),
      commands.supermeshRequest('/api/supermesh/ticket', 'GET'),
      commands.supermeshRequest('/api/supermesh/node', 'GET'),
      commands.supermeshRequest('/api/supermesh/edge', 'GET'),
      commands.supermeshRequest('/api/supermesh/group', 'GET'),
      commands.supermeshRequest('/api/supermesh/status', 'GET'),
      commands.supermeshRequest('/api/supermesh/setting', 'GET'),
    ])
    expect(project.status).toBe(200)
    expect(project.body).toEqual([
      expect.objectContaining({
        id: 'default_ops',
        name: '通用与运维',
        isDefault: 1,
        isGroup: 0,
        enabled: 1,
        available: true,
        session: { sessionId: null, status: 'not_created' },
        collection: null,
        repositories: [
          expect.objectContaining({
            name: 'workspace',
            slug: 'workspace',
            sourceKind: 'init',
            defaultBranch: 'main',
            enabled: 1,
            available: true,
            remoteUrl: null,
          }),
        ],
      }),
    ])
    expect(ticket.status).toBe(200)
    expect(ticket.body).toMatchObject({ data: [], total: 0 })
    expect(node.status).toBe(200)
    expect(node.body).toEqual([])
    expect(edge.status).toBe(200)
    expect(edge.body).toEqual([])
    expect(group.status).toBe(200)
    expect(group.body).toEqual([])
    expect(status.status).toBe(200)
    expect(status.body).toMatchObject({ state: 'idle', reason: null })
    expect(setting.status).toBe(200)
    expect(setting.body).toMatchObject({ maxWorkers: 10, humanReservedSlots: 1, autoMerge: false, inboxPush: true })
    expect(await commands.getDshErrors()).toEqual([])
  })

  it('rejects Mesh creation and deletion without the DS Bot host', async () => {
    const result = await commands.supermeshRequest('/api/supermesh/channel/ds-bot/configuration', 'PUT', { createMeshBot: true, enabled: true })
    expect(result.status).toBe(400)
    expect(result.body).toMatchObject({ message: 'channel_account_required' })
    const deletion = await commands.supermeshRequest('/api/supermesh/channel/ds-bot/role/missing', 'DELETE')
    expect(deletion.status).toBe(503)
    expect(deletion.body).toMatchObject({ message: 'mesh_bot_unavailable' })
    const channels = await commands.supermeshRequest('/api/supermesh/channel', 'GET')
    expect(channels.status).toBe(200)
    expect(channels.body).toContainEqual(expect.objectContaining({
      id: 'ds-bot',
      dsBotAvailable: false,
      enabled: false,
      status: 'unconfigured',
      accounts: [],
    }))
  })

  it('persists a safe settings change through real services and rejects invalid input without changing it', async () => {
    const saved = await commands.supermeshRequest('/api/supermesh/setting', 'PATCH', { maxWorkers: 3, humanReservedSlots: 2 })
    expect(saved.status).toBe(200)
    expect(saved.body).toMatchObject({ maxWorkers: 3, humanReservedSlots: 2, autoMerge: false })
    const invalid = await commands.supermeshRequest('/api/supermesh/setting', 'PATCH', { maxWorkers: 0 })
    expect(invalid.status).toBe(400)
    expect(invalid.body).toMatchObject({ message: 'invalid_config' })
    const invalidReserved = await commands.supermeshRequest('/api/supermesh/setting', 'PATCH', { humanReservedSlots: 17 })
    expect(invalidReserved.status).toBe(400)
    expect(invalidReserved.body).toMatchObject({ message: 'invalid_config' })
    const setting = await commands.supermeshRequest('/api/supermesh/setting', 'GET')
    expect(setting.status).toBe(200)
    expect(setting.body).toMatchObject({ maxWorkers: 3, humanReservedSlots: 2, autoMerge: false })
  })

  it('persists the Inbox push switch through the real settings API', async () => {
    const initial = await commands.supermeshRequest('/api/supermesh/setting', 'GET')
    expect(initial.status).toBe(200)
    expect(initial.body).toMatchObject({ inboxPush: true })
    const disabled = await commands.supermeshRequest('/api/supermesh/setting', 'PATCH', { inboxPush: false })
    expect(disabled.status).toBe(200)
    expect(disabled.body).toMatchObject({ inboxPush: false })
    const reloaded = await commands.supermeshRequest('/api/supermesh/setting', 'GET')
    expect(reloaded.status).toBe(200)
    expect(reloaded.body).toMatchObject({ inboxPush: false })
    expect(await commands.getDshErrors()).toEqual([])
  })
})
