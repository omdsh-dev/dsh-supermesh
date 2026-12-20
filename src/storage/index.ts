import process from 'node:process'
import { createStorage } from 'unstorage'
import fs from 'unstorage/drivers/fs'
import { DSH_PLUGIN_HOME } from '@/config/paths'

const RETRYABLE_WRITE_CODES = new Set(['EACCES', 'EBUSY', 'EPERM'])

async function retryWindowsWrite<T>(operation: () => Promise<T>): Promise<T> {
  let attempt = 0
  for (;;) {
    try {
      return await operation()
    }
    catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
      if (process.platform !== 'win32' || !RETRYABLE_WRITE_CODES.has(code) || attempt >= 5)
        throw error
      await new Promise(resolve => setTimeout(resolve, 10 * 2 ** attempt))
      attempt += 1
    }
  }
}

const driver = fs({
  atomic: true,
  base: DSH_PLUGIN_HOME,
})
if (driver.setItem) {
  const setItem = driver.setItem.bind(driver)
  driver.setItem = (key, value, options) => retryWindowsWrite(() => Promise.resolve(setItem(key, value, options)))
}

export const storage = createStorage({
  driver,
})
