import { describe, expect, it } from 'vitest'
import { meshProfile, missingMeshProfile } from '@/channel/ds-bot/profile'

describe('mesh 专属机器人资料', () => {
  it('旧版空资料只补一次，补齐后不触发重复更新', () => {
    const patch = missingMeshProfile({ role: '', instructions: '  ' })
    expect(patch).toEqual(meshProfile)
    expect(meshProfile.role.length).toBeLessThanOrEqual(24)
    expect(meshProfile.instructions).toContain('Supermesh')
    expect(missingMeshProfile(meshProfile)).toBeUndefined()
  })

  it('只提交空白字段，不重写用户填写的标签和关于', () => {
    expect(missingMeshProfile({ role: '项目经理' })).toEqual({ instructions: meshProfile.instructions })
    expect(missingMeshProfile({ instructions: '汇总进度' })).toEqual({ role: meshProfile.role })
    expect(missingMeshProfile({ role: '项目经理', instructions: '汇总进度' })).toBeUndefined()
  })
})
