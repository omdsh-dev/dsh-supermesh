import { describe, expect, it } from 'vitest'
import { meshProfile, meshProfilePatch } from '@/channel/ds-bot/profile'

const previousProfile = {
  role: 'Workspaces·GitHub/GitLab',
  instructions: '受 DSH Superagent 启发，管理所有 DSH 工作区，打通 DS Bot、GitHub、GitLab 等渠道。查项目进度、跨工作区分派任务、跟进 Issue、PR 或 MR，通过 Supermesh 协调各工作区的智能体，在原会话或对应的讨论中追问细节、汇报进度和结果。',
}

describe('mesh 专属机器人资料', () => {
  it('项目交付资料说明接手工程事项和跟进 PR、CI 的职责', () => {
    expect(meshProfile.role).toBe('项目交付')
    expect(meshProfile.instructions).toMatch(/接手.*工程事项.*跟进.*PR.*CI/)
    expect(meshProfile.instructions).toContain('Supermesh')
  })

  it('空资料和上一版默认资料只更新一次', () => {
    expect(meshProfilePatch({ role: '', instructions: '  ' })).toEqual(meshProfile)
    expect(meshProfilePatch(previousProfile)).toEqual(meshProfile)
    expect(meshProfilePatch(meshProfile)).toBeUndefined()
  })

  it('逐字段替换上一版默认值，保留另一项自定义资料', () => {
    expect(meshProfilePatch({ ...previousProfile, role: '项目经理' })).toEqual({ instructions: meshProfile.instructions })
    expect(meshProfilePatch({ ...previousProfile, instructions: '汇总进度' })).toEqual({ role: meshProfile.role })
    expect(meshProfilePatch({ role: 'Supermesh 任务协调', instructions: '汇总进度' })).toBeUndefined()
  })

  it('只补空白字段，不重写用户填写的标签和关于', () => {
    expect(meshProfilePatch({ role: '项目经理' })).toEqual({ instructions: meshProfile.instructions })
    expect(meshProfilePatch({ instructions: '汇总进度' })).toEqual({ role: meshProfile.role })
    expect(meshProfilePatch({ role: '项目经理', instructions: '汇总进度' })).toBeUndefined()
  })
})
