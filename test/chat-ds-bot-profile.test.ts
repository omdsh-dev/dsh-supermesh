import { describe, expect, it } from 'vitest'
import { meshProfile, meshProfilePatch } from '@/channel/ds-bot/profile'

describe('mesh 专属机器人资料', () => {
  it('旧版空资料只补一次，补齐后不触发重复更新', () => {
    const patch = meshProfilePatch({ role: '', instructions: '  ' })
    expect(patch).toEqual(meshProfile)
    expect(meshProfile.role.length).toBeLessThanOrEqual(24)
    expect(meshProfile.role).toBe('Workspaces·GitHub/GitLab')
    expect(meshProfile.instructions).toMatch(/所有 DSH 工作区.*GitHub.*GitLab/)
    expect(meshProfile.instructions).toContain('Supermesh')
    expect(meshProfilePatch(meshProfile)).toBeUndefined()
  })

  it('保留已有的非空标签，即使来自旧版默认值', () => {
    expect(meshProfilePatch({ role: 'Supermesh 任务协调', instructions: '汇总进度' })).toBeUndefined()
  })

  it('只补空白字段，不重写用户填写的标签和关于', () => {
    expect(meshProfilePatch({ role: '项目经理' })).toEqual({ instructions: meshProfile.instructions })
    expect(meshProfilePatch({ instructions: '汇总进度' })).toEqual({ role: meshProfile.role })
    expect(meshProfilePatch({ role: '项目经理', instructions: '汇总进度' })).toBeUndefined()
  })
})
