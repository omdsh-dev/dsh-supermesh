import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { packageRoot } from '@/utils/package-root'

function packaged(name: string): string {
  const path = join(packageRoot(), 'assets', 'prompts', `${name}.md`)
  let text: string
  try {
    text = readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
  }
  catch (error) {
    throw (error as NodeJS.ErrnoException).code === 'ENOENT' ? new Error(`Missing packaged prompt: ${path}`, { cause: error }) : error
  }
  if (!text.trim())
    throw new Error(`Empty packaged prompt: ${path}`)
  return text
}

const cache = new Map<string, string>()

/**
 * 读 `assets/prompts/<name>.md`，段内换行合并为空格、段间只留单换行。
 * 与官方 `skill-files.ts` 的 `promptFile` 一致：让模型按段落读，不被手写换行干扰。
 */
export function promptFile(name: string): string {
  const hit = cache.get(name)
  if (hit !== undefined)
    return hit
  const paragraphs = packaged(name).trim().split(/\n(?:[ \t]*\n)+/)
  const text = paragraphs.map(paragraph => paragraph.split('\n').map(line => line.trim()).join(' ')).join('\n')
  cache.set(name, text)
  return text
}
