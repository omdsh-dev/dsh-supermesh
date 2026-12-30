import type { ResponseFormat } from '@/ai/_shared/tools/output'
import type { RepositorySourceKind } from '@/database/types'
import type { RepoActionPayload } from '@/service/repository.types'
import { randomUUID } from 'node:crypto'
import { isAbsolute, resolve } from 'node:path'
import { defineTool } from '@/ai/_shared/tools/define'
import { line, responseFormat, toon, wantsDetailed } from '@/ai/_shared/tools/output'
import { shortenValue, shortJson } from '@/ai/_shared/tools/rows'
import { digest } from '@/channel/_shared/primitives'
import { isBotChannelId } from '@/channel/bot'
import { isChatChannelId } from '@/channel/chat'
import { isForbiddenRepoPath } from '@/config/paths'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { bot } from '@/service/bot'
import { chat } from '@/service/chat'
import { references } from '@/service/references'
import { repository } from '@/service/repository'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { worktree } from '@/service/worktree'
import { detectMonorepo, formatMonorepoSummary } from '@/utils/monorepo'

const REMOTE_URL_PATTERN = /^(?:https?:\/\/|ssh:\/\/|git:\/\/|git@[\w.-]+:)\S+$/i

const SOURCE_KIND_LABELS: Record<RepositorySourceKind, string> = {
  local: '绑定本地已有目录（local，支持 Git 仓库或普通非 Git 目录）',
  clone: '克隆远端仓库（clone）',
  init: '初始化新本地仓库（init）',
}

export const list_projects = defineTool({
  name: 'list_projects',
  description: '列出独立目录/仓库与分组项目，包含远端及纯本地 Git 仓库、普通非 Git 目录。同一分组的所有仓库与目录作为一个项目处理，共用 projectId。可按 projectId 查看单个项目，或筛选仅启用项目。',
  parameters: {
    projectId: {
      type: 'string',
      description: '可选项目 ID（p: 短 ID 或完整 ID），省略则列出全部项目。',
    },
    enabledOnly: {
      type: 'boolean',
      description: 'true 时仅返回已启用的项目及其已启用的仓库；默认返回全部以便核查状态。',
    },
    response_format: responseFormat,
  },
  output: {
    schema: { type: 'string', description: '项目与绑定仓库清单；detailed 返回完整 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator' && identity.role !== 'reception')
      throw new Error('仅前台接待或主编排可调用')

    const refs = await references.load(identity)
    const mainAgentId = identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID
    const projectId = args.projectId?.trim() ? refs.resolve('p', args.projectId.trim()) : undefined
    const visible = await db.project.listVisibleForMainAgent(mainAgentId, Boolean(args.enabledOnly))
    const projects = projectId ? visible.filter(project => project.id === projectId) : visible

    if (projectId && !projects.length)
      throw new Error('项目不存在')

    const repos = await db.repository.listByProjectIds(projects.map(project => project.id))
    const byProject = new Map<string, typeof repos>()
    for (const repo of repos) {
      if (args.enabledOnly && !repo.enabled)
        continue
      const list = byProject.get(repo.projectId)
      if (list)
        list.push(repo)
      else
        byProject.set(repo.projectId, [repo])
    }

    const items = await Promise.all(projects.map(async project => ({
      id: project.id,
      name: project.name,
      isGroup: Boolean(project.isGroup),
      enabled: Boolean(project.enabled),
      defaultMainAgentId: project.defaultMainAgentId,
      repositories: await Promise.all((byProject.get(project.id) ?? []).map(async (repo) => {
        const [gitAvailable, monorepo] = await Promise.all([
          worktree.isGitRepository(repo.directory),
          detectMonorepo(repo.directory).catch(() => null),
        ])
        return {
          id: repo.id,
          name: repo.name,
          slug: repo.slug,
          directory: repo.directory,
          remoteUrl: repo.remoteUrl,
          defaultBranch: repo.defaultBranch,
          sourceKind: repo.sourceKind,
          enabled: Boolean(repo.enabled),
          gitAvailable,
          monorepo,
        }
      })),
    })))

    if (wantsDetailed(args.response_format as ResponseFormat | undefined))
      return shortJson(refs, { projects: items })

    const view = shortenValue(refs, items, 'p') as typeof items
    const lines = [
      toon({
        projects: view.map(project => ({
          id: project.id,
          name: project.name,
          isGroup: project.isGroup,
          enabled: project.enabled,
          repoCount: project.repositories.length,
        })),
      }),
    ]
    for (const project of view) {
      if (!project.repositories.length)
        continue
      lines.push(toon({
        [`repos:${project.id}`]: project.repositories.map(repo => ({
          id: repo.id,
          slug: repo.slug,
          name: repo.name,
          sourceKind: repo.sourceKind,
          enabled: repo.enabled,
          defaultBranch: repo.defaultBranch ?? null,
          directory: repo.directory,
          remoteUrl: repo.remoteUrl ?? null,
          gitAvailable: repo.gitAvailable,
          ...(repo.monorepo ? { monorepo: formatMonorepoSummary(repo.monorepo, 8) } : {}),
        })),
      }))
    }
    return lines.join('\n')
  },
})

export const create_project = defineTool({
  name: 'create_project',
  description: '创建一个空分组，组内仓库按同一个项目处理。添加独立仓库无需先建组，直接调用 request_add_repository 经人类确认。',
  parameters: {
    name: {
      type: 'string',
      required: true,
      description: '项目展示名（非空）。',
    },
    defaultMainAgentId: {
      type: 'string',
      description: '可选默认归属主代理 ID；省略则默认归属当前主编排所在主代理。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：新建项目的短 ID 与名称。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')

    const name = args.name.trim()
    if (!name)
      throw new Error('项目名称不能为空')

    const ownerMainAgentId = args.defaultMainAgentId?.trim() || identity.mainAgentId || DEFAULT_MAIN_AGENT_ID
    const project = await db.project.createProject({
      id: randomUUID(),
      name,
      isGroup: 1,
      enabled: 1,
      defaultMainAgentId: ownerMainAgentId,
    })
    await db.mainAgent.grantProject(identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID, project.id)
    if (ownerMainAgentId !== (identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID))
      await db.mainAgent.grantProject(ownerMainAgentId, project.id)
    const refs = await references.load(identity)
    return line(`created project=${refs.short('p', project.id)}`, `name=${project.name}`, 'enabled=true')
  },
})

export const request_add_repository = defineTool({
  name: 'request_add_repository',
  description: '向人类发起「新增/绑定本地目录（local，支持 Git 仓库或普通非 Git 目录，不会自动 git init）、克隆远端仓库（clone）或初始化新本地仓（init）」的确认请求。本工具绝不直接写盘或执行 Git 操作，而是创建带 actionKind=repo_add 的人类确认单（聊天渠道发确认卡，Web 同步进入行动中心），仅在人类明确批准后由后端自动执行落地。',
  parameters: {
    sourceKind: {
      type: 'string',
      enum: ['local', 'clone', 'init'],
      required: true,
      description: '目录/仓库来源：local=绑定已有本地目录（Git 仓库或普通非 Git 目录），clone=克隆远端 URL，init=在受控目录初始化新本地仓。',
    },
    projectId: {
      type: 'string',
      description: '目标已有项目 ID（p: 短 ID 或完整 ID）；与 projectName 至少提供一项。',
    },
    projectName: {
      type: 'string',
      description: '省略 projectId 时用于新建项目的名称。',
    },
    directory: {
      type: 'string',
      description: 'sourceKind=local 时必填已有本地目录绝对路径（Git 仓库或普通目录均可）；clone/init 可选目标目录（拒绝 /、$HOME、$DSH_HOME 等敏感路径）。',
    },
    url: {
      type: 'string',
      description: 'sourceKind=clone 时必填远端仓库地址（支持 http/https/ssh/git）。',
    },
    name: {
      type: 'string',
      description: 'sourceKind=init 时必填仓库名；local/clone 可选展示名。',
    },
    slug: {
      type: 'string',
      description: '可选同项目内唯一的仓库 slug（用于派工提示与工作树记录）。',
    },
    defaultBranch: {
      type: 'string',
      description: '可选默认分支名（如 main）。',
    },
    triggerId: {
      type: 'string',
      description: '可选来源触发 ID（tr: 短 ID）；传入后会在对应聊天渠道发确认卡，省略则仅留在 Web 行动中心。',
    },
    reason: {
      type: 'string',
      description: '向人类说明为什么需要接入该仓库的简短理由。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：已创建的 repo_add 人类确认单短 ID 与投递方式。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')

    const refs = await references.load(identity)
    const requesterMainAgentId = identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID
    const sourceKind = args.sourceKind as RepositorySourceKind
    const rawProjectId = args.projectId?.trim()
    const projectName = args.projectName?.trim()
    if (!rawProjectId && !projectName)
      throw new Error('必须提供 projectId 或 projectName 之一')

    const project = rawProjectId ? await db.project.findById(refs.resolve('p', rawProjectId)) : undefined
    if (rawProjectId && (!project || !(await db.mainAgent.isProjectVisible(requesterMainAgentId, project.id))))
      throw new Error('目标项目不存在')

    const rawDirectory = args.directory?.trim()
    let normalizedDirectory: string | undefined
    if (rawDirectory) {
      if (!isAbsolute(rawDirectory))
        throw new Error('directory 必须是绝对路径')
      normalizedDirectory = resolve(rawDirectory)
      const reposBaseDir = (await setting.load()).reposBaseDir
      if (isForbiddenRepoPath(normalizedDirectory, reposBaseDir))
        throw new Error(`禁止绑定或操作敏感目录：${normalizedDirectory}`)
    }

    const url = args.url?.trim()
    const name = args.name?.trim()
    const slug = args.slug?.trim()
    const defaultBranch = args.defaultBranch?.trim()

    if (sourceKind === 'local') {
      if (!normalizedDirectory)
        throw new Error('sourceKind=local 必须提供本地目录的绝对路径 directory')
      const facts = await worktree.identify(normalizedDirectory)
      if (!facts)
        throw new Error(`目录不存在或不是有效文件夹：${normalizedDirectory}`)
      normalizedDirectory = facts.directory
      const existing = await db.repository.findByDirectory(normalizedDirectory)
      if (existing) {
        const visibleIds = new Set(await db.mainAgent.listVisibleProjectIds(requesterMainAgentId))
        const existingGroups = await db.repository.listGroupIds(existing.id)
        const alreadyVisible = visibleIds.has(existing.projectId)
          || Boolean(existing.standaloneProjectId && visibleIds.has(existing.standaloneProjectId))
          || existingGroups.some(groupId => visibleIds.has(groupId))
        if (alreadyVisible && (!project || existing.projectId === project.id || existingGroups.includes(project.id)))
          throw new Error(`目录 ${normalizedDirectory} 已在当前主代理范围内绑定到仓库 ${existing.name}（${existing.id}）`)
      }
    }
    else if (sourceKind === 'clone') {
      if (!url || !REMOTE_URL_PATTERN.test(url))
        throw new Error('sourceKind=clone 必须提供合法的远端仓库地址（http/https/ssh/git）')
    }
    else if (sourceKind === 'init') {
      if (!name)
        throw new Error('sourceKind=init 必须提供仓库名称 name')
    }

    const triggerId = args.triggerId?.trim() ? refs.resolve('tr', args.triggerId.trim()) : undefined
    const trigger = triggerId ? await db.trigger.findById(triggerId) : null
    if (triggerId && !trigger)
      throw new Error('触发不存在')
    const thread = trigger ? await db.thread.findById(trigger.threadId) : null
    if (trigger && (!thread || thread.kind === 'ci' || (thread.kind !== 'chat' && !thread.url)))
      throw new Error('该触发没有可回复地址')

    const mainAgentId = identity.mainAgentId ?? thread?.mainAgentId ?? DEFAULT_MAIN_AGENT_ID
    const payload: RepoActionPayload = {
      sourceKind,
      ...(project ? { projectId: project.id, projectName: project.name } : { projectName }),
      ...(normalizedDirectory ? { directory: normalizedDirectory } : {}),
      ...(url ? { url } : {}),
      ...(name ? { name } : {}),
      ...(slug ? { slug } : {}),
      ...(defaultBranch ? { defaultBranch } : {}),
      mainAgentId,
    }

    const targetProjectLabel = project ? `${project.name}（已有项目）` : `${projectName}（将新建项目）`
    const detailLines = [
      `申请接入本地目录/仓库，请人类确认后自动执行落地：`,
      `- 目标项目：${targetProjectLabel}`,
      `- 接入方式：${SOURCE_KIND_LABELS[sourceKind]}`,
      ...(name ? [`- 仓库名称：${name}`] : []),
      ...(slug ? [`- 工作区目录名（slug）：${slug}`] : []),
      ...(normalizedDirectory ? [`- 本地路径：${normalizedDirectory}`] : []),
      ...(url ? [`- 远端地址：${url}`] : []),
      ...(defaultBranch ? [`- 默认分支：${defaultBranch}`] : []),
      ...(args.reason?.trim() ? [`- 说明：${args.reason.trim()}`] : []),
    ]
    const message = detailLines.join('\n')
    const dedupeKey = `repo_add:${digest([mainAgentId, trigger?.id ?? null, JSON.stringify(payload)])}`

    const row = await db.inbox.enqueueAsk({
      type: 'user',
      origin: 'orchestrator',
      mainAgentId,
      projectId: project?.id ?? null,
      triggerId: trigger?.id ?? null,
      threadId: thread?.id ?? null,
      title: `确认接入仓库（${sourceKind}）：${name ?? slug ?? url ?? normalizedDirectory ?? targetProjectLabel}`,
      message,
      dedupeKey,
      actionKind: 'repo_add',
      actionPayload: JSON.stringify(payload),
    })

    if (trigger && thread?.kind === 'chat') {
      if (isBotChannelId(thread.channelId))
        void bot.getChannel(thread.channelId)?.publish(row.id).catch(() => undefined)
      else if (isChatChannelId(thread.channelId))
        void chat.getChannel(thread.channelId)?.publish(row.id).catch(() => undefined)
    }

    return line(
      `pending_confirmation ${refs.short('i', row.id)}`,
      'action=repo_add',
      `sourceKind=${sourceKind}`,
      `delivery=${row.triggerId ? 'queued' : 'panel'}`,
    )
  },
})

export const update_project_repository = defineTool({
  name: 'update_project_repository',
  description: '更新当前主代理可见的已有项目或已有仓库的启用状态、名称、默认分支，或将仓库加入/移出仓库组。仅改已有数据库记录，绝不新建、克隆或删除磁盘目录。',
  parameters: {
    projectId: {
      type: 'string',
      description: '要更新的项目 ID；当同时传入 repositoryId 且未传 addProjectId/removeProjectId 时，表示将该仓库加入此仓库组。',
    },
    addProjectId: {
      type: 'string',
      description: '将 repositoryId 加入该目标仓库组（保留原独立身份与其他组归属）。',
    },
    removeProjectId: {
      type: 'string',
      description: '将 repositoryId 从指定仓库组移出（不再属于任何组时自动恢复为独立项目）。',
    },
    repositoryId: {
      type: 'string',
      description: '要更新的已有仓库 ID（省略时更新 projectId 对应的项目本身）。',
    },
    name: {
      type: 'string',
      description: '可选新名称。',
    },
    enabled: {
      type: 'boolean',
      description: '可选启停开关。',
    },
    defaultBranch: {
      type: 'string',
      description: '可选默认分支名（仅传 repositoryId 时有效；传空字符串可清空）。',
    },
  },
  output: {
    schema: { type: 'string', description: '单行回执：更新后的项目或仓库状态。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const identity = await session.resolve(exec.agent?.session.id ?? '')
    if (!identity)
      throw new Error('当前会话没有 Supermesh 身份')
    if (identity.role !== 'orchestrator')
      throw new Error('仅主编排可调用')

    const refs = await references.load(identity)
    const mainAgentId = identity.mainAgentId ?? DEFAULT_MAIN_AGENT_ID
    const repositoryId = args.repositoryId?.trim()
    const projectId = args.projectId?.trim() ? refs.resolve('p', args.projectId.trim()) : undefined
    const addProjectId = args.addProjectId?.trim() ? refs.resolve('p', args.addProjectId.trim()) : undefined
    const removeProjectId = args.removeProjectId?.trim() ? refs.resolve('p', args.removeProjectId.trim()) : undefined

    if (!repositoryId && !projectId)
      throw new Error('必须提供 projectId 或 repositoryId 之一')

    if (repositoryId) {
      const existingRepo = await db.repository.findById(repositoryId)
      if (!existingRepo)
        throw new Error('仓库不存在')
      const visibleIds = new Set(await db.mainAgent.listVisibleProjectIds(mainAgentId))
      const repoGroups = await db.repository.listGroupIds(existingRepo.id)
      const repoVisible = visibleIds.has(existingRepo.projectId)
        || Boolean(existingRepo.standaloneProjectId && visibleIds.has(existingRepo.standaloneProjectId))
        || repoGroups.some(groupId => visibleIds.has(groupId))
      if (!repoVisible)
        throw new Error('仓库不存在')

      const targetAdd = addProjectId ?? (removeProjectId ? undefined : projectId)
      if (args.name === undefined && args.enabled === undefined && targetAdd === undefined && removeProjectId === undefined && args.defaultBranch === undefined)
        throw new Error('至少需要提供 name、enabled、addProjectId、removeProjectId 或 defaultBranch 中的一项')
      if (targetAdd && (!(await db.project.findById(targetAdd)) || !visibleIds.has(targetAdd)))
        throw new Error('目标项目不存在')
      if (removeProjectId && (!(await db.project.findById(removeProjectId)) || !visibleIds.has(removeProjectId)))
        throw new Error('目标项目不存在')
      const updated = await repository.update(repositoryId, {
        ...(args.name !== undefined ? { name: args.name.trim() } : {}),
        ...(args.enabled !== undefined ? { enabled: args.enabled } : {}),
        ...(targetAdd !== undefined ? { addProjectId: targetAdd } : {}),
        ...(removeProjectId !== undefined ? { removeProjectId } : {}),
        ...(args.defaultBranch !== undefined ? { defaultBranch: args.defaultBranch.trim() || null } : {}),
      })
      return line(
        `updated repository=${updated.id}`,
        `slug=${updated.slug}`,
        `project=${refs.short('p', updated.projectId)}`,
        `enabled=${Boolean(updated.enabled)}`,
        updated.defaultBranch ? `defaultBranch=${updated.defaultBranch}` : undefined,
      )
    }

    if (args.defaultBranch !== undefined || addProjectId !== undefined || removeProjectId !== undefined)
      throw new Error('defaultBranch / addProjectId / removeProjectId 仅适用于更新仓库（需提供 repositoryId）')
    if (args.name === undefined && args.enabled === undefined)
      throw new Error('至少需要提供 name 或 enabled 中的一项')
    const existing = await db.project.findById(projectId!)
    if (!existing || !(await db.mainAgent.isProjectVisible(mainAgentId, existing.id)))
      throw new Error('项目不存在')
    const nextName = args.name !== undefined ? args.name.trim() : undefined
    if (nextName !== undefined && !nextName)
      throw new Error('项目名称不能为空')
    const updated = await db.project.save(projectId!, {
      ...(nextName !== undefined ? { name: nextName } : {}),
      ...(args.enabled !== undefined ? { enabled: args.enabled ? 1 : 0 } : {}),
    })
    if (!updated)
      throw new Error('项目不存在')
    return line(
      `updated project=${refs.short('p', updated.id)}`,
      `name=${updated.name}`,
      `enabled=${Boolean(updated.enabled)}`,
    )
  },
})
