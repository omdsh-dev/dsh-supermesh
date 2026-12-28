import { describe, expect, it } from 'vitest'
import { dicts } from '@/client/locale'
import { repositoryBadgePlan } from '@/client/pages/project/model'
import { resultRepositoryKindLabel } from '@/client/pages/result/components/repo-delivery-card'

describe('普通目录项目的紧凑展示', () => {
  it('普通目录只显示一个统一的类型标签，不再重复 slug、来源、分支或仅本地标签', () => {
    expect(repositoryBadgePlan({
      available: true,
      gitAvailable: false,
      remoteUrl: null,
      defaultBranch: 'main',
    })).toEqual({
      kind: 'plain',
      showSlug: false,
      showSource: false,
      showPlain: true,
      showBranch: false,
      showLocalOnly: false,
      showUnavailable: false,
    })
  })

  it('git 本地仓与远端仓继续保留原有 slug、来源、分支和本地标识', () => {
    expect(repositoryBadgePlan({
      available: true,
      gitAvailable: true,
      remoteUrl: null,
      defaultBranch: 'main',
    })).toEqual({
      kind: 'git',
      showSlug: true,
      showSource: true,
      showPlain: false,
      showBranch: true,
      showLocalOnly: true,
      showUnavailable: false,
    })
    expect(repositoryBadgePlan({
      available: true,
      gitAvailable: true,
      remoteUrl: 'https://github.com/example/project',
      defaultBranch: 'main',
    })).toMatchObject({
      kind: 'git',
      showSlug: true,
      showSource: true,
      showBranch: true,
      showLocalOnly: false,
    })
    expect(repositoryBadgePlan({
      available: false,
      gitAvailable: false,
      remoteUrl: 'https://github.com/example/project',
      defaultBranch: 'main',
    })).toMatchObject({
      kind: 'unavailable',
      showUnavailable: true,
      showPlain: false,
      showLocalOnly: false,
    })
  })

  it('交付概览标题不再重复普通目录类型，保留待验收状态与下方说明', () => {
    expect(resultRepositoryKindLabel(false, false, false)).toBeNull()
    expect(resultRepositoryKindLabel(true, true, true)).toBeNull()
    expect(resultRepositoryKindLabel(true, false, false)).toBe('resultPageRepoKindLocal')
    expect(resultRepositoryKindLabel(true, false, true)).toBe('resultPageRepoKindPr')
    expect('resultPageRepoKindPlain' in dicts.zh).toBe(false)
    expect('resultPageRepoKindPlain' in dicts.en).toBe(false)
    expect(dicts.zh.resultPageRepoPlainReady).toBe('待验收')
    expect(dicts.en.resultPageRepoPlainReady).toBe('Ready for acceptance')
    expect(dicts.zh.resultPagePlainDirectoryHint).toContain('不是 Git 仓库')
    expect(dicts.en.resultPagePlainDirectoryHint).toContain('not a Git repository')
  })

  it('项目卡片使用简短统一的标签和本地能力说明', () => {
    expect(dicts.zh.projectRepoPlainDirectory).toBe('普通目录')
    expect(dicts.en.projectRepoPlainDirectory).toBe('Plain directory')
    expect(dicts.zh.projectRepoPlainDirectory).not.toMatch(/非 Git|non-Git/i)
    expect(dicts.en.projectRepoPlainDirectory).not.toMatch(/non-Git/i)
    expect(dicts.zh.projectRepoPlainHint).toContain('本地普通目录')
    expect(dicts.zh.projectRepoPlainHint).toContain('worktree')
    expect(dicts.en.projectRepoPlainHint).toContain('Local plain directory')
    expect(dicts.en.projectRepoPlainHint).toContain('Git repository')
  })
})
