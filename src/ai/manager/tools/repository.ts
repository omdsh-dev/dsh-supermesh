import type { ResponseFormat } from '@/ai/_shared/tools/output'
import { defineTool } from '@/ai/_shared/tools/define'
import { responseFormat, toon, wantsDetailed } from '@/ai/_shared/tools/output'
import { shortJson } from '@/ai/_shared/tools/rows'
import { db } from '@/database'
import { references } from '@/service/references'
import { repository as repositoryService } from '@/service/repository'
import { session } from '@/service/session'

export const list_repositories = defineTool({
  name: 'list_repositories',
  description: '列出当前项目绑定的全部目录与仓库（含本地路径、slug、远端地址、默认分支、来源类型、启停状态与是否为 Git 仓库 gitAvailable），供多仓核对与 dispatch_worker 选择参与仓库。',
  parameters: {
    enabledOnly: {
      type: 'boolean',
      description: 'true 时仅返回已启用的仓库；默认返回本项目全部仓库。',
    },
    response_format: responseFormat,
  },
  output: {
    schema: { type: 'string', description: '当前项目绑定的仓库清单；detailed 返回完整 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'manager' || !identity.projectId)
      throw new Error('仅项目编排可调用')

    const repos = args.enabledOnly
      ? await db.repository.listEnabledByProject(identity.projectId)
      : await db.repository.listByProject(identity.projectId)
    const rows = await Promise.all(repos.map(async repo => ({
      id: repo.id,
      name: repo.name,
      slug: repo.slug,
      directory: repo.directory,
      remoteUrl: repo.remoteUrl,
      defaultBranch: repo.defaultBranch,
      sourceKind: repo.sourceKind,
      enabled: Boolean(repo.enabled),
      gitAvailable: await repositoryService.gitAvailable(repo.id),
    })))
    const refs = await references.load(identity)
    if (wantsDetailed(args.response_format as ResponseFormat | undefined))
      return shortJson(refs, { projectId: identity.projectId, repositories: rows })
    return toon({ repositories: rows })
  },
})
