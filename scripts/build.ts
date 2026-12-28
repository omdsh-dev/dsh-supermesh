import { spawn } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, watch, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import process from 'node:process'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { publint } from 'publint'

const SCRIPT_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const ROOT = resolve(option('--root') ?? process.env.SUPERMESH_BUILD_ROOT ?? SCRIPT_ROOT)
const TSDOWN = join(SCRIPT_ROOT, 'node_modules', 'tsdown', 'dist', 'run.mjs')
const REQUIRED = ['index.js', 'index.d.ts', 'client.cjs']
const RETAIN_MS = Number(process.env.SUPERMESH_CHUNK_RETENTION_MS ?? 24 * 60 * 60 * 1000)
const WATCH_TARGETS = ['src/', 'assets/', 'locale/', 'tsdown.config.ts', 'package.json']
const HASH_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-'
const outDirArg = option('--out-dir') ?? process.env.SUPERMESH_BUILD_OUT_DIR ?? 'dist'
const outDir = resolve(ROOT, outDirArg)
const watchMode = process.argv.includes('--watch')

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

function isChunkFile(name: string): boolean {
  let base = name
  if (base.endsWith('.map'))
    base = base.slice(0, -4)
  const suffix = base.endsWith('.cjs') ? '.cjs' : base.endsWith('.js') ? '.js' : ''
  if (!suffix)
    return false
  const stem = base.slice(0, -suffix.length)
  const dash = stem.lastIndexOf('-')
  if (dash <= 0)
    return false
  const hash = stem.slice(dash + 1)
  return hash.length >= 6 && [...hash].every(char => HASH_CHARS.includes(char))
}

function filesUnder(directory: string, prefix = ''): string[] {
  const entries: string[] = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory())
      entries.push(...filesUnder(join(directory, entry.name), relativePath))
    else if (entry.isFile())
      entries.push(relativePath)
  }
  return entries
}

async function acquireLock(path: string): Promise<() => void> {
  const deadline = Date.now() + 120_000
  while (true) {
    try {
      const fd = openSync(path, 'wx')
      writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }))
      closeSync(fd)
      return () => {
        try {
          unlinkSync(path)
        }
        catch {}
      }
    }
    catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST')
        throw error
      try {
        if (Date.now() - statSync(path).mtimeMs > 10 * 60 * 1000) {
          unlinkSync(path)
          continue
        }
      }
      catch {}
      if (Date.now() > deadline)
        throw new Error('build_lock_timeout')
      await delay(100)
    }
  }
}

function renameWithRetry(from: string, to: string): void {
  let lastError: unknown
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      renameSync(from, to)
      return
    }
    catch (error) {
      lastError = error
      if (!(error instanceof Error) || !('code' in error) || !['EPERM', 'EACCES', 'EBUSY'].includes(String(error.code)))
        throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
    }
  }
  throw lastError
}

function buildStaging(staging: string): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [TSDOWN], {
      cwd: ROOT,
      env: { ...process.env, SUPERMESH_BUILD_OUT_DIR: staging },
      stdio: 'inherit',
      windowsHide: true,
    })
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      if (code === 0)
        resolvePromise()
      else
        reject(new Error(`tsdown exited with code ${code ?? 'null'}${signal ? ` (${signal})` : ''}`))
    })
  })
}

function validate(staging: string): void {
  for (const file of REQUIRED) {
    if (!existsSync(join(staging, file)))
      throw new Error(`build output is missing ${file}`)
  }
}

function pruneChunks(directory: string, published: Set<string>): void {
  const cutoff = Date.now() - RETAIN_MS
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile() || published.has(entry.name) || ['index.js', 'index.d.ts', 'client.cjs', 'client.cjs.map'].includes(entry.name) || !isChunkFile(entry.name))
      continue
    const path = join(directory, entry.name)
    try {
      if (statSync(path).mtimeMs < cutoff)
        rmSync(path, { force: true })
    }
    catch {}
  }
}

async function publish(staging: string): Promise<void> {
  const files = filesUnder(staging)
  validate(staging)
  mkdirSync(outDir, { recursive: true })
  const backup = `${staging}.backup`
  mkdirSync(backup, { recursive: true })
  const priority = (file: string) => file === 'client.cjs' ? 3 : file === 'index.js' ? 2 : file === 'index.d.ts' ? 1 : 0
  const ordered = [...files].sort((left, right) => priority(left) - priority(right) || left.localeCompare(right))
  const moved: string[] = []
  const backups: { target: string, path: string }[] = []
  try {
    for (const file of ordered) {
      const source = join(staging, file)
      const target = join(outDir, file)
      mkdirSync(dirname(target), { recursive: true })
      if (existsSync(target)) {
        const saved = join(backup, file)
        mkdirSync(dirname(saved), { recursive: true })
        renameWithRetry(target, saved)
        backups.push({ target, path: saved })
      }
      renameWithRetry(source, target)
      moved.push(target)
    }
    const lint = await publint({ pkgDir: ROOT, pack: false, level: 'error' })
    if (lint.messages.length)
      throw new Error(`publint failed: ${lint.messages.map(message => message.code).join(', ')}`)
    pruneChunks(outDir, new Set(files))
  }
  catch (error) {
    for (const target of moved.reverse()) {
      try {
        rmSync(target, { force: true })
      }
      catch {}
    }
    for (const entry of backups.reverse()) {
      if (existsSync(entry.path))
        renameWithRetry(entry.path, entry.target)
    }
    throw error
  }
  finally {
    rmSync(backup, { recursive: true, force: true })
  }
}

async function buildOnce(): Promise<void> {
  mkdirSync(dirname(outDir), { recursive: true })
  const release = await acquireLock(join(dirname(outDir), `.${basename(outDir)}.build.lock`))
  const staging = join(dirname(outDir), `.${basename(outDir)}.staging-${process.pid}-${Date.now()}`)
  try {
    mkdirSync(staging, { recursive: true })
    await buildStaging(staging)
    validate(staging)
    await publish(staging)
  }
  finally {
    rmSync(staging, { recursive: true, force: true })
    release()
  }
}

async function watchBuilds(): Promise<void> {
  await buildOnce()
  let timer: NodeJS.Timeout | undefined
  let running = false
  let pending = false
  let closed = false
  let trigger: () => void
  const schedule = (): void => {
    if (timer)
      clearTimeout(timer)
    timer = setTimeout(trigger, 120)
  }
  const run = async (): Promise<void> => {
    if (running) {
      pending = true
      return
    }
    running = true
    try {
      await buildOnce()
      console.log(`[build] published ${relative(ROOT, outDir) || '.'}`)
    }
    catch (error) {
      console.error(`[build] failed; keeping previous output: ${error instanceof Error ? error.message : String(error)}`)
    }
    finally {
      running = false
      if (pending && !closed) {
        pending = false
        schedule()
      }
    }
  }
  trigger = () => void run()
  const watcher = watch(ROOT, { recursive: true }, (_event, filename) => {
    if (!filename)
      return
    const normalized = filename.replaceAll('\\', '/')
    if (WATCH_TARGETS.some(target => target.endsWith('/') ? normalized.startsWith(target) : normalized === target))
      schedule()
  })
  const close = (): void => {
    closed = true
    if (timer)
      clearTimeout(timer)
    watcher.close()
  }
  process.once('SIGINT', () => {
    close()
    process.exit(0)
  })
  process.once('SIGTERM', () => {
    close()
    process.exit(0)
  })
}

if (watchMode)
  await watchBuilds()
else
  await buildOnce()
