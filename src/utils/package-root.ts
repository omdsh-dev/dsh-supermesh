import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

let cached: string | undefined

/**
 * 从当前模块往上找 `package.json` 得到包根目录。
 * 不能写死 `../..`：源码在 `src/`、打包后在 `dist/`，层级不同。
 * 与官方 `infra/paths.ts` 的 `packageRoot` 同一策略。
 */
export function packageRoot(): string {
  if (cached)
    return cached
  let directory = dirname(fileURLToPath(import.meta.url))
  for (let depth = 0; depth < 6; depth++) {
    const manifest = join(directory, 'package.json')
    if (existsSync(manifest)) {
      try {
        if ((JSON.parse(readFileSync(manifest, 'utf8')) as { name?: string }).name === 'dsh-supermesh')
          return cached = directory
      }
      catch {}
    }
    const parent = dirname(directory)
    if (parent === directory)
      break
    directory = parent
  }
  throw new Error('dsh-supermesh package root not found')
}
