import type { UserConfig } from 'tsdown'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import pluginBabel from '@rolldown/plugin-babel'
import { reactCompilerPreset } from '@vitejs/plugin-react'
import { DshClientHoist } from 'dsh-client-hoist/tsdown'
import { defineConfig } from 'tsdown'

export const neverBundle = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  /^@deepseek-ai\//,
]

/** Platform modules and Node builtins the browser module table never resolves from a bundle. */
export const clientNeverBundle = [...neverBundle, 'node:*', /^dsh-unified-model(?:\/.*)?$/]

/** Client-safe dependencies that must be inlined into the Client artifact. */
export const clientAlwaysBundle = [/^@reause\//, /^react-if-lite$/]

const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { name: string }
const id = JSON.stringify(pkg.name)
const srcDirectory = fileURLToPath(new URL('./src', import.meta.url)).replaceAll('\\', '/')

const common: UserConfig = {
  alias: { '@': srcDirectory },
  outDir: 'dist',
  format: 'esm',
  outExtensions: () => ({ js: '.js' }),
  publint: true,
  deps: { neverBundle },
}

export default defineConfig([
  {
    ...common,
    entry: { index: 'src/index.ts' },
    dts: true,
    sourcemap: false,
    clean: true,
  },
  {
    ...common,
    entry: { client: 'src/client/index.tsx' },
    // Client bundles are classic scripts consumed by dsh-client-modules.
    // CJS output is required so its exports remain inside the loader factory.
    format: 'cjs',
    outExtensions: () => ({ js: '.cjs' }),
    deps: { neverBundle: clientNeverBundle, alwaysBundle: clientAlwaysBundle },
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    banner: `window.__ModuleLoader__.load({id:${id},factory:(require)=>{var module={exports:{}};var exports=module.exports;`,
    footer: 'return module.exports;}});',
    // The Host shell provides React 18, which has no `react/compiler-runtime`
    // entry; target 18 makes React Compiler emit `react-compiler-runtime`,
    // a standalone runtime shared through dsh-client-hoist.
    plugins: [
      DshClientHoist(),
      pluginBabel({
        presets: [reactCompilerPreset({ target: '18' })],
      }),
    ],
    dts: false,
    platform: 'neutral',
    sourcemap: true,
    // minify: true,
    clean: false,
  },
])
