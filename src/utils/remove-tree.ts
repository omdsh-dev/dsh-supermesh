import { lstat, readdir, rm, unlink } from 'node:fs/promises'
import { join } from 'node:path'

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

/**
 * Electron treats `.asar` paths as archives on Windows. Unlink those files explicitly; otherwise
 * `fs.rm` recurses into them as directories and retries indefinitely when it cannot remove them.
 */
async function unlinkAsarFiles(target: string): Promise<void> {
  let info
  try {
    info = await lstat(target)
  }
  catch (error) {
    if (isMissing(error))
      return
    throw error
  }
  if (!info.isDirectory()) {
    if (target.toLowerCase().endsWith('.asar')) {
      await unlink(target).catch((error) => {
        if (!isMissing(error))
          throw error
      })
    }
    return
  }
  let entries
  try {
    entries = await readdir(target, { withFileTypes: true })
  }
  catch (error) {
    if (isMissing(error))
      return
    throw error
  }
  for (const entry of entries) {
    const child = join(target, entry.name)
    if (entry.isDirectory()) {
      await unlinkAsarFiles(child)
    }
    else if (entry.name.toLowerCase().endsWith('.asar')) {
      await unlink(child).catch((error) => {
        if (!isMissing(error))
          throw error
      })
    }
  }
}

export async function removeTree(target: string): Promise<void> {
  await unlinkAsarFiles(target)
  await rm(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 })
}
