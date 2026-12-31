import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { configDefaults, defineConfig } from 'vitest/config'

const srcDirectory = fileURLToPath(new URL('./src', import.meta.url)).replaceAll('\\', '/')
const windows = process.platform === 'win32'

export default defineConfig({
  resolve: { alias: { '@': srcDirectory } },
  test: {
    projects: [
      './vitest.e2e.config.ts',
      {
        resolve: { alias: { '@': srcDirectory } },
        test: {
          name: 'unit',
          setupFiles: ['./test/__setup__/unit-home.ts'],
          include: ['test/**/*.test.ts'],
          exclude: [...configDefaults.exclude, 'test/supermesh-runtime.test.ts'],
          ...(windows ? { maxWorkers: 2, testTimeout: 15_000 } : {}),
          sequence: {
            groupOrder: 0,
          },
        },
      },
      {
        resolve: { alias: { '@': srcDirectory } },
        test: {
          name: 'runtime',
          setupFiles: ['./test/__setup__/unit-home.ts'],
          include: ['test/supermesh-runtime.test.ts'],
          maxWorkers: 1,
          sequence: {
            groupOrder: 2,
          },
        },
      },
    ],
  },
})
