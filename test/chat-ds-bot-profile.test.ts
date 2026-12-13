import { describe, expect, it } from 'vitest'
import { meshProfile, meshProfilePatch } from '@/channel/ds-bot/profile'

describe('mesh 专属机器人资料', () => {
  it('旧版空资料只补一次，补齐后不触发重复更新', () => {
    const patch = meshProfilePatch({ role: '', instructions: '  ' })
    expect(patch).toEqual(meshProfile)
    expect(meshProfile.role.length).toBeLessThanOrEqual(24)
    expect(meshProfile.role).toMatch(/DSH.*工作区.*GitHub.*GitLab/)
    expect(meshProfile.instructions).toMatch(/所有 DSH 工作区.*GitHub.*GitLab/)
    expect(meshProfile.instructions).toContain('Supermesh')
    expect(meshProfilePatch(meshProfile)).toBeUndefined()
  })

  it('逐字段升级旧版默认资料，保留用户改写的内容', () => {
    const role = 'Supermesh 任务协调'
    const instructions = '负责把私聊和群聊中的任务交给 Supermesh，协调多个智能体分工协作，在原会话里追问细节、汇报进度和结果。'
    expect(meshProfilePatch({ role, instructions })).toEqual(meshProfile)
    expect(meshProfilePatch({ role: '项目经理', instructions })).toEqual({ instructions: meshProfile.instructions })
    expect(meshProfilePatch({ role, instructions: '汇总进度' })).toEqual({ role: meshProfile.role })
  })

  it('只补空白字段，不重写用户填写的标签和关于', () => {
    expect(meshProfilePatch({ role: '项目经理' })).toEqual({ instructions: meshProfile.instructions })
    expect(meshProfilePatch({ instructions: '汇总进度' })).toEqual({ role: meshProfile.role })
    expect(meshProfilePatch({ role: '项目经理', instructions: '汇总进度' })).toBeUndefined()
  })
})
