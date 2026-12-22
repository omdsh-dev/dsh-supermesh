import type { MemorySection } from '@/service/memory.types'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { isMemorySection, memory } from '@/service/memory'
import { session } from '@/service/session'

function requireMainOrReception(identity: Awaited<ReturnType<typeof session.resolve>>): { role: 'orchestrator' | 'reception', mainAgentId: string } {
  if (!identity)
    throw new Error('当前会话没有 Supermesh 身份')
  if (identity.role !== 'orchestrator' && identity.role !== 'reception')
    throw new Error('仅主代理（前台接待 / 后台主编排）可读写持久记忆')
  return {
    role: identity.role,
    mainAgentId: identity.mainAgentId ?? 'default',
  }
}

export const memory_list = defineTool({
  name: 'memory_list',
  description: '读取当前主代理的轻量持久记忆（MEMORY.md）与条数/字数配额。前台接待与后台主编排共享同一份主代理记忆。',
  parameters: {},
  output: {
    schema: { type: 'string', description: '当前主代理的记忆条目与配额 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (_args, exec) => {
    const { mainAgentId } = requireMainOrReception(await session.resolve(exec.agent?.session.id ?? ''))
    const snapshot = await memory.read(mainAgentId)
    return JSON.stringify({
      mainAgentId: snapshot.mainAgentId,
      quota: snapshot.quota,
      limitsSource: snapshot.limitsSource,
      entries: snapshot.entries,
    })
  },
})

export const memory_upsert = defineTool({
  name: 'memory_upsert',
  description: '写入或更新一条持久记忆（默认单条上限 500 字、总条数 40 条、总字数 8000 字，具体以 memory_list 配额为准）。仅保存跨会话仍有效的长期事实、人物偏好、群聊约定或重要决策；临时寒暄或一次性的工单过程不要写入。传 id 表示就地更新/合并已有条目。',
  parameters: {
    id: {
      type: 'string',
      description: '可选既有记忆 ID（如 m-a1b2c3）；传入时更新该条目，省略则新增。',
    },
    section: {
      type: 'string',
      required: true,
      enum: ['facts', 'people', 'groups', 'decisions'],
      description: '记忆分区：facts=业务事实，people=人物与偏好，groups=群聊约定，decisions=近期决策。',
    },
    content: {
      type: 'string',
      required: true,
      description: '单行精炼记忆内容（遵循当前单条字数上限，写清楚关键实体与约束）。',
    },
  },
  output: {
    schema: { type: 'string', description: '保存结果与剩余配额 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const { mainAgentId } = requireMainOrReception(await session.resolve(exec.agent?.session.id ?? ''))
    if (!isMemorySection(args.section))
      throw new Error('section 必须是 facts / people / groups / decisions 之一')
    const { entry, snapshot } = await memory.upsert(mainAgentId, {
      ...(args.id ? { id: args.id } : {}),
      section: args.section as MemorySection,
      content: args.content,
    })
    return JSON.stringify({
      entry,
      quota: snapshot.quota,
    })
  },
})

export const memory_delete = defineTool({
  name: 'memory_delete',
  description: '删除一条过时或已失效的持久记忆，释放记忆条数与字数配额。',
  parameters: {
    id: {
      type: 'string',
      required: true,
      description: '要删除的记忆 ID（由 memory_list 或注入的 MEMORY.md 获取）。',
    },
  },
  output: {
    schema: { type: 'string', description: '删除结果与剩余配额 JSON。' },
    render: (_args, value) => [{ type: 'text', text: value }],
  },
  execute: async (args, exec) => {
    const { mainAgentId } = requireMainOrReception(await session.resolve(exec.agent?.session.id ?? ''))
    const { removed, snapshot } = await memory.remove(mainAgentId, args.id)
    return JSON.stringify({
      removed,
      quota: snapshot.quota,
    })
  },
})
