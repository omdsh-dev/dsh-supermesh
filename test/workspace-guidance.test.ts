import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { composePrompt } from '@/ai/_shared/compose-prompt'
import { formatWorkerDispatchPrompt } from '@/service/worker.prompt'
import { ShortIds } from '@/utils/short-ids'

const repoA = '/repos/alpha/.agents/worktrees/dsh/task-901'
const repoB = '/repos/beta/.agents/worktrees/dsh/task-901-b'
const dispatch = {
  ticket: { id: 'T-901', title: '订单事件重试', description: null, workspaceDir: repoA },
  settings: { autoMerge: false, autoMergeMaxLines: 200 },
  sources: [],
  repositories: [
    { name: 'Alpha', slug: 'alpha', branch: 'dsh/task-901', baseBranch: 'main', remoteUrl: 'https://github.com/example/alpha', worktreePath: repoA },
    { name: 'Beta', slug: 'beta', branch: 'dsh/task-901-b', baseBranch: 'main', remoteUrl: null, worktreePath: repoB },
  ],
  dispatched: false,
  worktree: true,
  resumeNote: '恢复继续',
}
const stalePatterns = [/共享工单工作区/, /共享工作区/, /共享工单目录/, /<ticketId>\/<repoSlug>/, /\.supermesh\/workspaces/]

describe('agent-facing 工作区说明与真实 worktree 一致', () => {
  it('派工提示以首个仓库 worktree 为工作目录，并逐仓给出真实路径、分支与远端模式', () => {
    const prompt = formatWorkerDispatchPrompt(dispatch, new ShortIds())
    expect(prompt).toContain(`工作目录：${repoA}`)
    expect(prompt).toContain('参与仓库（各自为独立的 Git worktree，按下列路径访问）：')
    expect(prompt).toContain(`- alpha (Alpha) | path=${repoA} | branch=dsh/task-901 | base=main | mode=remote`)
    expect(prompt).toContain(`- beta (Beta) | path=${repoB} | branch=dsh/task-901-b | base=main | mode=local`)
  })

  it('直推模式使用项目原目录，不输出 worktree 路径清单', () => {
    const prompt = formatWorkerDispatchPrompt({ ...dispatch, worktree: false }, new ShortIds())
    expect(prompt).toContain('工作目录：项目原目录（worktree: false）')
    expect(prompt).not.toContain('参与仓库（各自为独立的 Git worktree')
    expect(prompt).not.toContain(repoA)
  })

  it('manager 与 worker 提示词不再复述已废弃的共享工单目录', () => {
    for (const role of ['manager', 'worker'] as const) {
      const prompt = composePrompt(role)
      for (const pattern of stalePatterns)
        expect(prompt, role).not.toMatch(pattern)
    }
  })

  it('工作区文档引用项目本地 worktree，不回写旧共享目录或生成细节', () => {
    const flow = readFileSync(join(process.cwd(), 'docs', 'flow.md'), 'utf8')
    const agents = readFileSync(join(process.cwd(), 'docs', 'agents.md'), 'utf8')
    for (const text of [flow, agents]) {
      for (const pattern of stalePatterns)
        expect(text).not.toMatch(pattern)
      expect(text).toContain('.agents/worktrees')
    }
    expect(flow).not.toMatch(/工单标题生成，无可用 ASCII|<repo\.slug>/)
    expect(agents).not.toMatch(/任务号摘要兜底|未覆盖的复用|仓库根目录 `\.agents/)
  })
})
