import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    launchDsh: () => Promise<{ baseUrl: string }>
    openDshPage: () => Promise<{ url: string }>
    exerciseOfflineRecovery: () => Promise<{ bannerShown: boolean, bannerHidden: boolean, alerts: string[] }>
    closeDsh: () => Promise<void>
  }
}

describe('supermesh transient connection recovery in the official DSH shell', () => {
  beforeAll(async () => {
    await commands.launchDsh()
    await commands.openDshPage()
  })

  afterAll(async () => {
    await commands.closeDsh()
  })

  it('shows a retry state while requests fail and automatically restores the panel after the host returns', async () => {
    const result = await commands.exerciseOfflineRecovery()
    expect(result).toEqual({ bannerShown: true, bannerHidden: true, alerts: [] })
  }, 120_000)
})
