import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { formatWorkerDispatchPrompt } from '@/service/worker.prompt'
import { clearMonorepoCache, detectMonorepo, formatMonorepoSummary } from '@/utils/monorepo'
import { ShortIds } from '@/utils/short-ids'

const cleanupDirs: string[] = []

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  cleanupDirs.push(dir)
  return dir
}

afterEach(async () => {
  clearMonorepoCache()
  while (cleanupDirs.length > 0) {
    const dir = cleanupDirs.pop()!
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
})

describe('lightweight monorepo detection and prompt formatting', () => {
  it('detects pnpm + turbo workspace packages and respects negated exclusions', async () => {
    const root = await makeTempDir('supermesh-mono-pnpm-')
    await writeFile(join(root, 'pnpm-workspace.yaml'), [
      'packages:',
      '  - "apps/*"',
      '  - \'packages/*\'',
      '  - "!packages/ignored"',
    ].join('\n'))
    await writeFile(join(root, 'turbo.json'), JSON.stringify({ tasks: { build: {} } }))
    await mkdir(join(root, 'apps/web'), { recursive: true })
    await writeFile(join(root, 'apps/web/package.json'), JSON.stringify({ name: '@acme/web' }))
    await mkdir(join(root, 'packages/core'), { recursive: true })
    await writeFile(join(root, 'packages/core/package.json'), JSON.stringify({ name: '@acme/core' }))
    await mkdir(join(root, 'packages/ignored'), { recursive: true })
    await writeFile(join(root, 'packages/ignored/package.json'), JSON.stringify({ name: '@acme/ignored' }))

    const info = await detectMonorepo(root, { fresh: true })
    expect(info).not.toBeNull()
    expect(info?.tool).toBe('pnpm')
    expect(info?.tools).toEqual(['pnpm', 'turbo'])
    expect(info?.totalPackages).toBe(2)
    expect(info?.packages).toEqual([
      { path: 'apps/web', name: '@acme/web' },
      { path: 'packages/core', name: '@acme/core' },
    ])
    expect(formatMonorepoSummary(info!)).toContain('pnpm+turbo monorepo (2 packages)')
    expect(formatMonorepoSummary(info!)).toContain('apps/web (@acme/web)')
  })

  it('detects npm/yarn workspaces from package.json', async () => {
    const root = await makeTempDir('supermesh-mono-yarn-')
    await writeFile(join(root, 'yarn.lock'), '')
    await writeFile(join(root, 'package.json'), JSON.stringify({
      name: 'root',
      private: true,
      workspaces: { packages: ['libs/*'] },
    }))
    await mkdir(join(root, 'libs/ui'), { recursive: true })
    await writeFile(join(root, 'libs/ui/package.json'), JSON.stringify({ name: '@acme/ui' }))

    const info = await detectMonorepo(root, { fresh: true })
    expect(info?.tool).toBe('yarn')
    expect(info?.packages).toEqual([{ path: 'libs/ui', name: '@acme/ui' }])
  })

  it('detects Cargo workspace members and excludes', async () => {
    const root = await makeTempDir('supermesh-mono-cargo-')
    await writeFile(join(root, 'Cargo.toml'), [
      '[workspace]',
      'members = ["crates/*"]',
      'exclude = ["crates/scratch"]',
    ].join('\n'))
    await mkdir(join(root, 'crates/engine'), { recursive: true })
    await writeFile(join(root, 'crates/engine/Cargo.toml'), '[package]\nname = "mesh-engine"\n')
    await mkdir(join(root, 'crates/scratch'), { recursive: true })
    await writeFile(join(root, 'crates/scratch/Cargo.toml'), '[package]\nname = "scratch"\n')

    const info = await detectMonorepo(root, { fresh: true })
    expect(info?.tool).toBe('cargo')
    expect(info?.packages).toEqual([{ path: 'crates/engine', name: 'mesh-engine' }])
  })

  it('detects Go workspaces from go.work', async () => {
    const root = await makeTempDir('supermesh-mono-go-')
    await writeFile(join(root, 'go.work'), [
      'go 1.23',
      'use (',
      '  ./services/api',
      '  ./pkg/shared',
      ')',
    ].join('\n'))
    await mkdir(join(root, 'services/api'), { recursive: true })
    await writeFile(join(root, 'services/api/go.mod'), 'module example.com/acme/api\n')
    await mkdir(join(root, 'pkg/shared'), { recursive: true })
    await writeFile(join(root, 'pkg/shared/go.mod'), 'module example.com/acme/shared\n')

    const info = await detectMonorepo(root, { fresh: true })
    expect(info?.tool).toBe('go')
    expect(info?.packages).toEqual([
      { path: 'pkg/shared', name: 'example.com/acme/shared' },
      { path: 'services/api', name: 'example.com/acme/api' },
    ])
  })

  it('detects Git submodule monorepos from .gitmodules even before submodules are initialized', async () => {
    const root = await makeTempDir('supermesh-mono-submodules-')
    await writeFile(join(root, '.gitmodules'), [
      '[submodule "modules/alpha"]',
      '\tpath = modules/alpha',
      '\turl = https://example.invalid/acme/alpha.git',
      '[submodule "beta-service"]',
      '\tpath = services/beta',
      '\turl = https://example.invalid/acme/beta.git',
    ].join('\n'))
    await mkdir(join(root, 'modules/alpha'), { recursive: true })
    await mkdir(join(root, 'services/beta'), { recursive: true })
    await writeFile(join(root, 'services/beta/package.json'), JSON.stringify({ name: '@acme/beta' }))

    const info = await detectMonorepo(root, { fresh: true })
    expect(info?.tool).toBe('git-submodules')
    expect(info?.tools).toEqual(['git-submodules'])
    expect(info?.totalPackages).toBe(2)
    expect(info?.packages).toEqual([
      { path: 'modules/alpha', name: null },
      { path: 'services/beta', name: '@acme/beta' },
    ])
  })

  it('detects Python uv workspaces from pyproject.toml', async () => {
    const root = await makeTempDir('supermesh-mono-uv-')
    await writeFile(join(root, 'pyproject.toml'), [
      '[project]',
      'name = "workspace-root"',
      '',
      '[tool.uv.workspace]',
      'members = ["packages/*"]',
      'exclude = ["packages/legacy"]',
    ].join('\n'))
    await mkdir(join(root, 'packages/core'), { recursive: true })
    await writeFile(join(root, 'packages/core/pyproject.toml'), '[project]\nname = "acme-core"\n')
    await mkdir(join(root, 'packages/legacy'), { recursive: true })
    await writeFile(join(root, 'packages/legacy/pyproject.toml'), '[project]\nname = "acme-legacy"\n')

    const info = await detectMonorepo(root, { fresh: true })
    expect(info?.tool).toBe('uv')
    expect(info?.packages).toEqual([{ path: 'packages/core', name: 'acme-core' }])
  })

  it('returns null for ordinary single-package repositories', async () => {
    const root = await makeTempDir('supermesh-single-')
    await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'single-app' }))

    const info = await detectMonorepo(root, { fresh: true })
    expect(info).toBeNull()
  })

  it('injects monorepo workspace layout into worker dispatch prompt', () => {
    const refs = new ShortIds()
    const prompt = formatWorkerDispatchPrompt({
      ticket: { id: 'T-10', title: 'Fix web header', description: 'Adjust header height', workspaceDir: '/tmp/wt' },
      settings: { autoMerge: false, autoMergeMaxLines: 200 },
      sources: [],
      dispatched: false,
      worktree: true,
      repositories: [{
        name: 'acme-monorepo',
        slug: 'acme',
        branch: 'dsh/t-10',
        baseBranch: 'main',
        remoteUrl: 'https://github.com/acme/monorepo',
        worktreePath: '/tmp/wt',
        monorepo: {
          tool: 'pnpm',
          tools: ['pnpm', 'turbo'],
          totalPackages: 2,
          truncated: false,
          packages: [
            { path: 'apps/web', name: '@acme/web' },
            { path: 'packages/core', name: '@acme/core' },
          ],
        },
      }],
      resumeNote: '',
    }, refs)

    expect(prompt).toContain('Monorepo 工作区结构')
    expect(prompt).toContain('pnpm+turbo monorepo (2 packages): apps/web (@acme/web), packages/core (@acme/core)')
  })
})
