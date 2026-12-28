import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

declare module 'vitest/browser' {
  interface BrowserCommands {
    launchMutableDsh: () => Promise<{ baseUrl: string }>
    rebuildMutableDsh: () => Promise<{ oldChunk: string, newChunk: string, oldChunkRetained: boolean, statuses: number[], fetchErrors: string[], finalStatus: number, recovered: boolean, reloadedDescriptionCount: number, pageText: string, pageErrors: string[] }>
  }
}

describe('supermesh build and hot reload in the official DSH shell', () => {
  beforeAll(async () => {
    await commands.launchMutableDsh()
    await commands.openDshPage()
  })

  afterAll(async () => {
    await commands.closeDsh()
  })

  it('publishes a new build while the panel is open and keeps serving the new panel', async () => {
    const result = await commands.rebuildMutableDsh()
    expect(result.newChunk).not.toBe(result.oldChunk)
    expect(result.oldChunkRetained).toBe(true)
    expect(result.fetchErrors).toEqual([])
    expect(result.statuses).toContain(200)
    expect(result.finalStatus).toBe(200)
    expect(result.recovered, `${result.pageText}\n${result.pageErrors.join('\n')}`).toBe(true)
    expect(result.reloadedDescriptionCount).toBe(1)
  }, 120_000)
})
