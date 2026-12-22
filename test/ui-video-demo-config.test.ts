import type { DB } from '@/database/types'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import { FileSystemSkillProvider } from '@deepseek-ai/dsh-skill-filesystem'
import { NodeSqliteDialect } from '@fileshed/kysely-node-sqlite'
import { Kysely } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrations } from '@/database/migrations'
import { Project } from '@/database/models/project'
import { setting } from '@/service/setting'
import { skill } from '@/service/skill'
import { formatWorkerDispatchPrompt, formatWorkerExecutionConfig } from '@/service/worker.prompt'
import { ShortIds } from '@/utils/short-ids'

describe('uI 演示视频配置与项目三态覆盖', () => {
  it('按 project.uiVideoDemo ?? settings.uiVideoDemo 解析生效值', () => {
    expect(setting.resolveUiVideoDemo(null, { uiVideoDemo: false })).toBe(false)
    expect(setting.resolveUiVideoDemo(undefined, { uiVideoDemo: true })).toBe(true)
    expect(setting.resolveUiVideoDemo({ uiVideoDemo: null }, { uiVideoDemo: false })).toBe(false)
    expect(setting.resolveUiVideoDemo({ uiVideoDemo: null }, { uiVideoDemo: true })).toBe(true)
    expect(setting.resolveUiVideoDemo({ uiVideoDemo: 1 }, { uiVideoDemo: false })).toBe(true)
    expect(setting.resolveUiVideoDemo({ uiVideoDemo: 0 }, { uiVideoDemo: true })).toBe(false)
    expect(setting.resolveUiVideoDemo({ uiVideoDemo: true }, { uiVideoDemo: false })).toBe(true)
    expect(setting.resolveUiVideoDemo({ uiVideoDemo: false }, { uiVideoDemo: true })).toBe(false)
  })

  it('setting.save 校验 uiVideoDemo 为布尔值并支持读写', async () => {
    const initial = await setting.load()
    expect(initial.uiVideoDemo).toBe(false)
    await expect(setting.save({ uiVideoDemo: 'true' as unknown as boolean })).rejects.toThrow('invalid_config')
    await expect(setting.save({ uiVideoDemo: null as unknown as boolean })).rejects.toThrow('invalid_config')
    const enabled = await setting.save({ uiVideoDemo: true })
    expect(enabled.uiVideoDemo).toBe(true)
    const reloaded = await setting.load()
    expect(reloaded.uiVideoDemo).toBe(true)
    const disabled = await setting.save({ uiVideoDemo: false })
    expect(disabled.uiVideoDemo).toBe(false)
  })
})

describe('project 表 uiVideoDemo 迁移与三态持久化', () => {
  let native: DatabaseSync
  let connection: Kysely<DB>
  let projects: Project

  beforeEach(() => {
    native = new DatabaseSync(':memory:')
    for (const sql of Object.values(migrations))
      native.exec(sql)
    connection = new Kysely<DB>({ dialect: new NodeSqliteDialect({ database: native }) })
    projects = new Project(connection)
  })

  afterEach(async () => connection.destroy())

  it('默认落库 null，支持切换 1 / 0 / null', async () => {
    const created = await projects.createProject({ id: 'p-video', name: 'Video Demo' })
    expect(created.uiVideoDemo).toBeNull()

    const on = await projects.save('p-video', { uiVideoDemo: 1 })
    expect(on?.uiVideoDemo).toBe(1)

    const off = await projects.save('p-video', { uiVideoDemo: 0 })
    expect(off?.uiVideoDemo).toBe(0)

    const inherit = await projects.save('p-video', { uiVideoDemo: null })
    expect(inherit?.uiVideoDemo).toBeNull()
  })
})

describe('worker 派工提示词与动态可选 skill', () => {
  it('uiVideoDemo 关闭时不输出任何演示视频提示，开启时 code 与 task 模式均输出单行提示', () => {
    expect(formatWorkerExecutionConfig({ autoMerge: false, autoMergeMaxLines: 200, uiVideoDemo: false }))
      .toBe('执行配置：\nAuto Merge：关闭')
    expect(formatWorkerExecutionConfig({ autoMerge: false, autoMergeMaxLines: 200, uiVideoDemo: false }, { deliveryMode: 'task' }))
      .toBe('')

    const codeOn = formatWorkerExecutionConfig({ autoMerge: true, autoMergeMaxLines: 200, uiVideoDemo: true })
    expect(codeOn).toContain('Auto Merge：开启')
    expect(codeOn).toContain('Auto Merge Max Lines：200')
    expect(codeOn).toContain('UI 演示视频：开启')
    expect(codeOn).toContain('ui-demo-video')
    expect(codeOn).toContain('单脚本连续录制')
    expect(codeOn).toContain('60 秒内')

    const taskOn = formatWorkerExecutionConfig({ autoMerge: true, autoMergeMaxLines: 200, uiVideoDemo: true }, { deliveryMode: 'task' })
    expect(taskOn).toContain('执行配置：')
    expect(taskOn).not.toContain('Auto Merge')
    expect(taskOn).toContain('UI 演示视频：开启')

    const refs = new ShortIds()
    const taskPromptOff = formatWorkerDispatchPrompt({
      ticket: { id: 'T-201', title: '巡检', description: '检查页面', workspaceDir: null, deliveryMode: 'task' },
      settings: { autoMerge: false, autoMergeMaxLines: 200, uiVideoDemo: false },
      sources: [],
      dispatched: false,
      resumeNote: '恢复继续',
    }, refs)
    expect(taskPromptOff).not.toContain('UI 演示视频')
    expect(taskPromptOff).not.toContain('执行配置：')

    const taskPromptOn = formatWorkerDispatchPrompt({
      ticket: { id: 'T-202', title: '巡检', description: '检查页面', workspaceDir: null, deliveryMode: 'task' },
      settings: { autoMerge: false, autoMergeMaxLines: 200, uiVideoDemo: true },
      sources: [],
      dispatched: false,
      resumeNote: '恢复继续',
    }, refs)
    expect(taskPromptOn).toContain('执行配置：\nUI 演示视频：开启')
  })

  it('ui-demo-video 位于 skills-worker-optional，默认 worker 技能不包含它，按需根目录可由真实 FileSystemSkillProvider 加载', async () => {
    const workerRoots = skill.roots('worker')
    expect(workerRoots).toHaveLength(1)
    const workerEntries = readdirSync(workerRoots[0]!, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
    expect(workerEntries).not.toContain('ui-demo-video')

    const optionalRoot = skill.optionalWorkerSkillRoot('ui-demo-video')
    expect(optionalRoot).toBeTruthy()
    expect(existsSync(join(optionalRoot!, 'SKILL.md'))).toBe(true)
    const driverPath = join(optionalRoot!, 'scripts', 'demo-driver.mjs')
    expect(existsSync(driverPath)).toBe(true)
    const driverModule = await import(pathToFileURL(driverPath).href)
    expect(typeof driverModule.installDemoCursor).toBe('function')
    expect(typeof driverModule.createDemoDriver).toBe('function')
    expect(skill.optionalWorkerSkillRoot('non-existent-skill')).toBeNull()

    const ctx = new Context()
    const defaultWorkerProvider = new FileSystemSkillProvider(ctx, { signal: new AbortController().signal, invalidate() {} }, {
      includeDefaultRoots: false,
      customSkillDirs: workerRoots,
      watch: false,
    })
    const optionalProvider = new FileSystemSkillProvider(ctx, { signal: new AbortController().signal, invalidate() {} }, {
      includeDefaultRoots: false,
      customSkillDirs: [optionalRoot!],
      watch: false,
    })
    try {
      const defaultCatalog = await defaultWorkerProvider.list({})
      const defaultSkills = Array.isArray(defaultCatalog) ? defaultCatalog : defaultCatalog.candidates
      expect(defaultSkills.map(item => item.name)).toContain('create-pr')
      expect(defaultSkills.map(item => item.name)).not.toContain('ui-demo-video')

      const optionalCatalog = await optionalProvider.list({})
      const optionalSkills = Array.isArray(optionalCatalog) ? optionalCatalog : optionalCatalog.candidates
      expect(optionalSkills.map(item => item.name)).toEqual(['ui-demo-video'])
      expect(optionalSkills[0]?.description).toContain('subagent')
      const loaded = await optionalProvider.get(optionalSkills[0]!, {})
      expect(loaded?.content).toContain('deliverables.artifacts')
      expect(loaded?.content).toContain('demo-driver.mjs')
      expect(loaded?.content).toContain('installDemoCursor')
    }
    finally {
      await defaultWorkerProvider.dispose()
      await optionalProvider.dispose()
      await ctx.fiber.dispose()
    }
  })
})
