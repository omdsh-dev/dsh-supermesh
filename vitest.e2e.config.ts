import { fileURLToPath } from 'node:url'
import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'
import { closeDsh, exerciseOfflineRecovery, getDshErrors, launchDsh, launchMutableDsh, openDshPage, openSupermeshAgentsSettings, openSupermeshAgentsSettingsAfterSessionExpiry, openSupermeshManagerSessionMenu, openSupermeshOrchestratorSession, processingBarMetrics, rebuildMutableDsh, recoveryDbState, reenableWithForge, restartDsh, seedOverviewLoad, seedRecoveryFixture, supermeshAnonymousRequest, supermeshRequest, ticketDetailLayoutMetrics, uiClickButton, uiClickRowButton, uiOpen, uiReload, uiSetViewport, uiStopwatch, uiWaitForText } from './test/__setup__/commands'

const srcDirectory = fileURLToPath(new URL('./src', import.meta.url)).replaceAll('\\', '/')

export default defineConfig({
  resolve: { alias: { '@': srcDirectory } },
  test: {
    name: 'e2e',
    include: [
      'test/e2e/**/*.test.ts',
      'test/e2e/**/*.spec.ts',
      'test/e2e/**/*.test.tsx',
      'test/e2e/**/*.spec.tsx',
    ],
    testTimeout: 180_000,
    hookTimeout: 300_000,
    fileParallelism: false,
    maxConcurrency: 1,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
      commands: {
        launchDsh,
        launchMutableDsh,
        rebuildMutableDsh,
        exerciseOfflineRecovery,
        restartDsh,
        reenableWithForge,
        openDshPage,
        getDshErrors,
        closeDsh,
        supermeshRequest,
        openSupermeshOrchestratorSession,
        openSupermeshManagerSessionMenu,
        openSupermeshAgentsSettings,
        openSupermeshAgentsSettingsAfterSessionExpiry,
        seedRecoveryFixture,
        uiOpen,
        uiClickButton,
        uiWaitForText,
        uiStopwatch,
        uiClickRowButton,
        supermeshAnonymousRequest,
        recoveryDbState,
        seedOverviewLoad,
        processingBarMetrics,
        ticketDetailLayoutMetrics,
        uiReload,
        uiSetViewport,
      },
    },
    sequence: {
      groupOrder: 1,
    },
  },
})
