import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)))
const TEMP = join(REPO, '.temp')
const BUILD = join(REPO, 'scripts', 'build.ts')

interface Result { code: number | null, output: string }

function runBuild(root: string): Promise<Result> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [BUILD, '--root', root], {
      cwd: REPO,
      env: { ...process.env, FORCE_COLOR: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    let output = ''
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      output += chunk
    })
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      output += chunk
    })
    child.once('error', reject)
    child.once('exit', code => resolvePromise({ code, output: output.slice(-8_000) }))
  })
}

function snapshot(directory: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const name of readdirSync(directory).sort()) {
    const content = readFileSync(join(directory, name))
    result[name] = createHash('sha256').update(content).digest('hex')
  }
  return result
}

async function createFixture(root: string): Promise<void> {
  await mkdir(join(root, 'src'), { recursive: true })
  await writeFile(join(root, 'package.json'), JSON.stringify({
    name: 'atomic-build-fixture',
    version: '0.0.0',
    type: 'module',
    main: './dist/index.js',
    module: './dist/index.js',
    types: './dist/index.d.ts',
    exports: { '.': './dist/index.js', './client': './dist/client.cjs' },
  }, null, 2))
  await writeFile(join(root, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      target: 'ESNext',
      module: 'ESNext',
      moduleResolution: 'Bundler',
      strict: true,
      noEmit: true,
      skipLibCheck: true,
    },
  }, null, 2))
  await writeFile(join(root, 'tsdown.config.ts'), [
    `import { defineConfig } from 'tsdown'`,
    `const outDir = process.env.SUPERMESH_BUILD_OUT_DIR ?? 'dist'`,
    `export default defineConfig([`,
    `  { entry: { index: 'src/index.ts' }, outDir, format: 'esm', outExtensions: () => ({ js: '.js', dts: '.d.ts' }), dts: true, clean: false },`,
    `  { entry: { client: 'src/client.ts' }, outDir, format: 'cjs', outExtensions: () => ({ js: '.cjs' }), dts: false, clean: false },`,
    `])`,
    '',
  ].join('\n'))
  await writeFile(join(root, 'src', 'index.ts'), [
    `export async function load() {`,
    `  const mod = await import('./session')`,
    `  return mod.probe`,
    `}`,
    '',
  ].join('\n'))
  await writeFile(join(root, 'src', 'session.ts'), `export const probe = 'v1'\n`)
  await writeFile(join(root, 'src', 'client.ts'), `export const client = 'ready'\n`)
}

describe('atomic isolated build', () => {
  it('keeps old chunks readable for running processes, preserves dist on failure and serializes rapid builds', async () => {
    await mkdir(TEMP, { recursive: true })
    const temporary = await mkdtemp(join(TEMP, 'atomic-build-'))
    const root = join(temporary, 'project')
    const dist = join(root, 'dist')
    let oldProcess: ReturnType<typeof spawn> | undefined
    try {
      await createFixture(root)
      const first = await runBuild(root)
      expect(first.code, first.output).toBe(0)
      const firstFiles = readdirSync(dist)
      const oldChunk = firstFiles.find(name => name !== 'index.js' && name.endsWith('.js') && name.includes('-'))
      expect(oldChunk, firstFiles.join(', ')).toBeTruthy()
      const oldChunkContent = await readFile(join(dist, oldChunk!))
      const gate = join(temporary, 'release-old-process')
      oldProcess = spawn(process.execPath, ['--input-type=module', '-e', [
        `import { existsSync } from 'node:fs'`,
        `import { pathToFileURL } from 'node:url'`,
        `while (!existsSync(${JSON.stringify(gate)})) await new Promise(resolve => setTimeout(resolve, 25))`,
        `const loaded = await import(pathToFileURL(${JSON.stringify(join(dist, oldChunk!))}).href)`,
        `console.log('OLD_CHUNK_OK', Object.keys(loaded).length)`,
      ].join('\n')], {
        cwd: root,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
      let oldOutput = ''
      oldProcess.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
        oldOutput += chunk
      })
      oldProcess.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
        oldOutput += chunk
      })
      const oldExit = new Promise<number | null>((resolvePromise, reject) => {
        oldProcess!.once('error', reject)
        oldProcess!.once('exit', code => resolvePromise(code))
      })

      const sessionFile = join(root, 'src', 'session.ts')
      await writeFile(sessionFile, `export const probe = 'v2'\n`)
      const second = await runBuild(root)
      expect(second.code, second.output).toBe(0)
      const secondFiles = readdirSync(dist)
      const newChunk = secondFiles.find(name => name !== oldChunk && name !== 'index.js' && name.endsWith('.js') && name.includes('-'))
      expect(newChunk, secondFiles.join(', ')).toBeTruthy()
      expect(secondFiles).toContain(oldChunk)
      expect((await readFile(join(dist, oldChunk!))).equals(oldChunkContent)).toBe(true)
      const serverEntry = await readFile(join(dist, 'index.js'), 'utf8')
      expect(serverEntry).toContain(newChunk!)
      await writeFile(gate, 'go')
      expect(await oldExit, oldOutput).toBe(0)
      expect(oldOutput).toContain('OLD_CHUNK_OK')

      const intact = snapshot(dist)
      const indexFile = join(root, 'src', 'index.ts')
      const indexSource = await readFile(indexFile, 'utf8')
      await writeFile(indexFile, `${indexSource}\nconst broken = ;\n`)
      const failed = await runBuild(root)
      expect(failed.code, failed.output).not.toBe(0)
      expect(snapshot(dist)).toEqual(intact)
      await writeFile(indexFile, indexSource)

      await writeFile(sessionFile, `export const probe = 'v3'\n`)
      const [rapidA, rapidB] = await Promise.all([runBuild(root), runBuild(root)])
      expect(rapidA.code, rapidA.output).toBe(0)
      expect(rapidB.code, rapidB.output).toBe(0)
      const finalFiles = readdirSync(dist)
      for (const required of ['index.js', 'index.d.ts', 'client.cjs'])
        expect(finalFiles, finalFiles.join(', ')).toContain(required)
      const finalEntry = await readFile(join(dist, 'index.js'), 'utf8')
      const imports = [...finalEntry.matchAll(/from ["'](\.\/[^"']+)["']|import\(["'](\.\/[^"']+)["']\)/g)].map(match => (match[1] ?? match[2])!)
      expect(imports.length).toBeGreaterThan(0)
      for (const specifier of imports)
        expect(existsSync(join(dist, specifier)), specifier).toBe(true)
      expect(finalFiles).toContain(oldChunk)
      expect(finalFiles).toContain(newChunk)
      expect(readdirSync(temporary).filter(name => /staging|backup|build\.lock/.test(name))).toEqual([])
    }
    finally {
      if (oldProcess && oldProcess.exitCode === null)
        oldProcess.kill()
      await rm(temporary, { recursive: true, force: true })
    }
  }, 60_000)
})
