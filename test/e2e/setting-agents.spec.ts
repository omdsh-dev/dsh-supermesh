import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    openSupermeshAgentsSettings: () => Promise<{ alerts: string[], errors: string[] }>
    openSupermeshAgentsSettingsAfterSessionExpiry: () => Promise<{ alerts: string[] }>
  }
}

describe('agents settings in the official DSH shell', () => {
  beforeAll(async () => {
    await commands.launchDsh()
    await commands.openDshPage()
  })
  afterAll(async () => {
    await commands.closeDsh()
  })

  it('shows no catalog error while loading or reopening the section from cache', async () => {
    const result = await commands.openSupermeshAgentsSettings()
    expect(result.alerts).toEqual([])
    expect(result.errors).toEqual([])
  })
})

describe('agents settings failure state in the official DSH shell', () => {
  beforeAll(async () => {
    await commands.launchDsh()
    await commands.openDshPage()
  })
  afterAll(async () => {
    await commands.closeDsh()
  })

  it('shows the catalog error after the catalog request fails', async () => {
    const result = await commands.openSupermeshAgentsSettingsAfterSessionExpiry()
    expect(result.alerts).toHaveLength(1)
    expect(result.alerts[0]).toMatch(/^(?:无法加载模型目录：|Model catalog unavailable: )HTTP 401/u)
  })
})
