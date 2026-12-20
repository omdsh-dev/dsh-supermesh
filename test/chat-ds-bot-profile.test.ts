import { describe, expect, it } from 'vitest'
import { meshProfile, meshProfilePatch } from '@/channel/bot/ds-bot/profile'

const previousProfile = {
  role: 'Workspaces·GitHub/GitLab',
  instructions: '受 DSH Superagent 启发，管理所有 DSH 工作区，打通 DS Bot、GitHub、GitLab 等渠道。查项目进度、跨工作区分派任务、跟进 Issue、PR 或 MR，通过 Supermesh 协调各工作区的智能体，在原会话或对应的讨论中追问细节、汇报进度和结果。',
}

describe('mesh 专属机器人资料', () => {
  it('默认资料说明跨工作区交付范围，不展示底层产品名', () => {
    expect(meshProfile.role).toBe('Engineering delivery')
    expect(meshProfile.instructions).toContain('管理所有工作区的工程任务，协调跨项目开发与交付。')
    expect(meshProfile.instructions).toContain('GitHub / GitLab 上的 Issue、PR、MR 和 CI')
    expect(meshProfile.instructions).not.toContain('Supermesh')
  })

  it('空资料和上一版默认资料只更新一次', () => {
    expect(meshProfilePatch({ role: '', instructions: '  ' })).toEqual(meshProfile)
    expect(meshProfilePatch(previousProfile)).toEqual(meshProfile)
    expect(meshProfilePatch({
      role: '项目交付',
      instructions: '我通过 Supermesh 接手工程事项，协调问题排查和代码修改。我会跟进 GitHub PR、GitLab MR 和 CI 结果，在原对话中汇报进度。',
    })).toEqual(meshProfile)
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
