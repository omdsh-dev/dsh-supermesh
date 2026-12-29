import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import type { ConfigureCall } from '@deepseek-ai/dsh-llm'
import type { Selectable, Updateable } from 'kysely'
import type { DB } from '@/database/types'
import type {
  CreateMainAgentInput,
  GitMainAgentClassificationInput,
  GitMainAgentClassificationResult,
  MainAgentModelOverrides,
  MainAgentView,
  UpdateMainAgentInput,
} from '@/service/main-agent.types'
import type { RoleModel } from '@/service/role-model.types'
import { randomBytes } from 'node:crypto'
import { AuxiliaryModelError } from '@deepseek-ai/dsh-auxiliary-model'
import { LlmError, ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { getServerContext } from 'dsh-h3/utils'
import { db } from '@/database'
import { DEFAULT_MAIN_AGENT_ID } from '@/database/models/main-agent'
import { server } from '@/server'
import { auxiliary } from '@/service/auxiliary'
import { roleModel } from '@/service/role-model'
import { storage } from '@/storage'
import { orchestratorId } from '@/storage/orchestrator'
import { defineService } from '@/utils/service'

const MAIN_AGENT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/
const MAX_NAME_LENGTH = 80
const MAX_DESCRIPTION_LENGTH = 1000
const MAX_PERSONA_LENGTH = 2000
const CLASSIFIER_MAX_TOKENS = 256

function parseModelOverrides(raw: string | null | undefined): MainAgentModelOverrides {
  if (!raw)
    return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return {}
    const obj = parsed as Record<string, unknown>
    const result: MainAgentModelOverrides = {}
    const readEntry = (candidate: unknown): RoleModel | null | undefined => {
      if (candidate === null)
        return null
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        const modelObj = candidate as Record<string, unknown>
        if (typeof modelObj.provider === 'string' && modelObj.provider.trim() && typeof modelObj.model === 'string' && modelObj.model.trim()) {
          return {
            provider: modelObj.provider.trim(),
            model: modelObj.model.trim(),
            ...(typeof modelObj.reasoningEffort === 'string' && modelObj.reasoningEffort.trim()
              ? { reasoningEffort: modelObj.reasoningEffort.trim() }
              : {}),
          }
        }
      }
      return undefined
    }
    const reception = readEntry(obj.reception)
    if (reception !== undefined)
      result.reception = reception
    const orchestrator = readEntry(obj.orchestrator !== undefined ? obj.orchestrator : obj.main)
    if (orchestrator !== undefined)
      result.orchestrator = orchestrator
    return result
  }
  catch {
    return {}
  }
}

function serializeModelOverrides(value: MainAgentModelOverrides | undefined): string | null {
  if (!value)
    return null
  const normalized: MainAgentModelOverrides = {}
  for (const key of ['reception', 'orchestrator'] as const) {
    const entry = value[key]
    if (entry === undefined)
      continue
    if (entry === null) {
      normalized[key] = null
      continue
    }
    const provider = entry.provider.trim()
    const model = entry.model.trim()
    if (!provider || !model)
      throw new TypeError('invalid_model_override')
    normalized[key] = {
      provider,
      model,
      ...(entry.reasoningEffort?.trim() ? { reasoningEffort: entry.reasoningEffort.trim() } : {}),
    }
  }
  return Object.keys(normalized).length > 0 ? JSON.stringify(normalized) : null
}

function slugifyId(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
  const suffix = randomBytes(3).toString('hex')
  return ascii ? `${ascii}-${suffix}` : `agent-${suffix}`
}

function toView(row: Selectable<DB['main_agent']>, channelIds: string[], visibleProjectIds: string[]): MainAgentView {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isDefault: Boolean(row.isDefault),
    enabled: Boolean(row.enabled),
    persona: row.persona,
    orchestratorSessionId: row.orchestratorSessionId,
    receptionSessionId: row.receptionSessionId,
    modelOverrides: parseModelOverrides(row.modelOverrides),
    channelIds,
    visibleProjectIds,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

async function syncLegacyOrchestratorId(defaultAgent: Selectable<DB['main_agent']>): Promise<Selectable<DB['main_agent']>> {
  if (defaultAgent.orchestratorSessionId)
    return defaultAgent
  const legacyId = await orchestratorId(() => storage.getItem<string>('orchestrator.id')).catch(() => null)
  if (!legacyId)
    return defaultAgent
  await db.mainAgent.setOrchestratorSession(defaultAgent.id, legacyId)
  return (await db.mainAgent.findById(defaultAgent.id)) ?? defaultAgent
}

function extractJson(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim()
  if (!trimmed)
    return null
  const first = trimmed.indexOf('{')
  const last = trimmed.lastIndexOf('}')
  const candidate = first >= 0 && last > first ? trimmed.slice(first, last + 1) : trimmed
  try {
    const parsed: unknown = JSON.parse(candidate)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null
  }
  catch {
    return null
  }
}

export const mainAgent = defineService({
  async ensureDefault(): Promise<Selectable<DB['main_agent']>> {
    const base = await db.mainAgent.ensureDefault()
    return syncLegacyOrchestratorId(base)
  },

  async list(): Promise<MainAgentView[]> {
    await mainAgent.ensureDefault()
    const [rows, channels, projectBindings] = await Promise.all([
      db.mainAgent.listAll(),
      db.channel.listAll(),
      db.mainAgent.listAllVisibleProjectBindings(),
    ])
    const channelsByAgent = new Map<string, string[]>()
    for (const ch of channels) {
      if (!ch.mainAgentId)
        continue
      const list = channelsByAgent.get(ch.mainAgentId) ?? []
      list.push(ch.id)
      channelsByAgent.set(ch.mainAgentId, list)
    }
    const projectsByAgent = new Map<string, string[]>()
    for (const binding of projectBindings) {
      const list = projectsByAgent.get(binding.mainAgentId) ?? []
      list.push(binding.projectId)
      projectsByAgent.set(binding.mainAgentId, list)
    }
    return rows.map(row => toView(row, channelsByAgent.get(row.id) ?? [], projectsByAgent.get(row.id) ?? []))
  },

  async find(id?: string | null): Promise<MainAgentView | null> {
    const targetId = (id ?? '').trim() || DEFAULT_MAIN_AGENT_ID
    if (targetId === DEFAULT_MAIN_AGENT_ID)
      await mainAgent.ensureDefault()
    const row = await db.mainAgent.findById(targetId)
    if (!row)
      return null
    const [channels, visibleProjectIds] = await Promise.all([
      db.channel.listByMainAgent(row.id),
      db.mainAgent.listVisibleProjectIds(row.id),
    ])
    return toView(row, channels.map(item => item.id), visibleProjectIds)
  },

  async create(input: CreateMainAgentInput): Promise<MainAgentView> {
    await mainAgent.ensureDefault()
    const name = input.name.trim()
    if (!name || name.length > MAX_NAME_LENGTH)
      throw new TypeError('invalid_main_agent_name')
    const id = input.id?.trim() ? input.id.trim().toLowerCase() : slugifyId(name)
    if (!MAIN_AGENT_ID_RE.test(id))
      throw new TypeError('invalid_main_agent_id')
    if (await db.mainAgent.findById(id))
      throw new Error('main_agent_already_exists')
    const description = (input.description ?? '').trim().slice(0, MAX_DESCRIPTION_LENGTH)
    const persona = (input.persona ?? '').trim().slice(0, MAX_PERSONA_LENGTH)
    const modelOverrides = serializeModelOverrides(input.modelOverrides)
    const created = await db.mainAgent.createAgent({
      id,
      name,
      description,
      persona,
      enabled: input.enabled === false ? 0 : 1,
      modelOverrides,
    })
    let visibleProjectIds: string[] = []
    if (input.visibleProjectIds?.length)
      visibleProjectIds = await mainAgent.setVisibleProjects(created.id, input.visibleProjectIds)
    return toView(created, [], visibleProjectIds)
  },

  async update(id: string, input: UpdateMainAgentInput): Promise<MainAgentView> {
    if (id === DEFAULT_MAIN_AGENT_ID)
      await mainAgent.ensureDefault()
    const existing = await db.mainAgent.findById(id)
    if (!existing)
      throw new Error('main_agent_not_found')
    if (existing.isDefault && input.enabled === false)
      throw new Error('cannot_disable_default_main_agent')
    const patch: Updateable<DB['main_agent']> = {}
    if (input.name !== undefined) {
      const name = input.name.trim()
      if (!name || name.length > MAX_NAME_LENGTH)
        throw new TypeError('invalid_main_agent_name')
      patch.name = name
    }
    if (input.description !== undefined)
      patch.description = input.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
    if (input.persona !== undefined)
      patch.persona = input.persona.trim().slice(0, MAX_PERSONA_LENGTH)
    if (input.enabled !== undefined)
      patch.enabled = input.enabled ? 1 : 0
    if (input.modelOverrides !== undefined) {
      const current = parseModelOverrides(existing.modelOverrides)
      const merged: MainAgentModelOverrides = { ...current, ...input.modelOverrides }
      patch.modelOverrides = serializeModelOverrides(merged)
    }
    const updated = await db.mainAgent.save(id, patch)
    if (input.visibleProjectIds !== undefined)
      await mainAgent.setVisibleProjects(id, input.visibleProjectIds)
    const [channels, visibleProjectIds] = await Promise.all([
      db.channel.listByMainAgent(id),
      db.mainAgent.listVisibleProjectIds(id),
    ])
    return toView(updated ?? existing, channels.map(item => item.id), visibleProjectIds)
  },

  async listVisibleProjectIds(mainAgentId?: string | null): Promise<string[]> {
    const targetId = (mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID
    if (targetId === DEFAULT_MAIN_AGENT_ID)
      await mainAgent.ensureDefault()
    return db.mainAgent.listVisibleProjectIds(targetId)
  },

  async isProjectVisible(mainAgentId: string | null | undefined, projectId: string): Promise<boolean> {
    const targetId = (mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID
    if (targetId === DEFAULT_MAIN_AGENT_ID)
      await mainAgent.ensureDefault()
    return db.mainAgent.isProjectVisible(targetId, projectId)
  },

  async grantProject(mainAgentId: string | null | undefined, projectId: string): Promise<void> {
    const targetId = (mainAgentId ?? '').trim() || DEFAULT_MAIN_AGENT_ID
    if (targetId === DEFAULT_MAIN_AGENT_ID)
      await mainAgent.ensureDefault()
    const [agent, proj] = await Promise.all([db.mainAgent.findById(targetId), db.project.findById(projectId)])
    if (!agent || !proj || proj.isDefault)
      return
    await db.mainAgent.grantProject(agent.id, proj.id)
  },

  async setVisibleProjects(mainAgentId: string, projectIds: readonly string[]): Promise<string[]> {
    if (mainAgentId === DEFAULT_MAIN_AGENT_ID)
      await mainAgent.ensureDefault()
    const existing = await db.mainAgent.findById(mainAgentId)
    if (!existing)
      throw new Error('main_agent_not_found')
    const validIds: string[] = []
    for (const rawId of new Set(projectIds.map(item => item.trim()).filter(Boolean))) {
      const proj = await db.project.findById(rawId)
      if (proj && !proj.isDefault)
        validIds.push(proj.id)
    }
    return db.mainAgent.setVisibleProjects(mainAgentId, validIds)
  },

  async remove(id: string): Promise<boolean> {
    await mainAgent.ensureDefault()
    const channels = await db.channel.listByMainAgent(id)
    if (channels.length > 0)
      throw new Error('main_agent_has_channels')
    return db.mainAgent.removeAgent(id)
  },

  async resolveEffectiveModel(role: 'reception' | 'orchestrator', mainAgentId?: string | null): Promise<RoleModel | null> {
    return roleModel.resolveEffective(role, { mainAgentId })
  },

  async resolveChannelOwner(channelId: string): Promise<string> {
    const row = await db.channel.findById(channelId)
    if (row?.mainAgentId)
      return row.mainAgentId
    const fallback = await mainAgent.ensureDefault()
    return fallback.id
  },

  /**
   * Git 渠道（GitHub / GitLab）新事件自动归属分类器：
   * 1. 项目显式绑定 defaultMainAgentId → 直通；
   * 2. 仅存在 1 个启用主代理 → 零 LLM 开销直通；
   * 3. 多个主代理并存 → 用轻量无状态 LLM 按主代理职责说明分类，失败回退默认主代理。
   */
  async classifyGitTrigger(input: GitMainAgentClassificationInput): Promise<GitMainAgentClassificationResult> {
    const defaultRow = await mainAgent.ensureDefault()
    if (input.projectId) {
      const proj = await db.project.findById(input.projectId)
      if (proj?.defaultMainAgentId) {
        const bound = await db.mainAgent.findById(proj.defaultMainAgentId)
        if (bound?.enabled) {
          return {
            mainAgentId: bound.id,
            source: 'project_default',
            reason: `项目 ${proj.name} 已绑定默认主代理 ${bound.name}`,
          }
        }
      }
    }

    const candidates = await db.mainAgent.listEnabled()
    if (candidates.length <= 1) {
      return {
        mainAgentId: candidates[0]?.id ?? defaultRow.id,
        source: 'single',
        reason: '仅有一个启用的主代理',
      }
    }

    let ctx: Context
    try {
      ctx = getServerContext<Context>(server)
    }
    catch {
      return {
        mainAgentId: defaultRow.id,
        source: 'fallback',
        reason: '宿主 LLM 上下文不可用，回退默认主代理',
      }
    }

    const llm = ctx.get('llm') as Context['llm'] | undefined
    if (!llm) {
      return {
        mainAgentId: defaultRow.id,
        source: 'fallback',
        reason: 'LLM 服务不可用，回退默认主代理',
      }
    }

    let route: { provider: string, model: string }
    let configure: ConfigureCall
    const pickedModel = await roleModel.resolveEffective('observer').catch(() => null)
    if (pickedModel?.provider && pickedModel.model) {
      route = { provider: pickedModel.provider, model: pickedModel.model }
      const desiredEffort = pickedModel.reasoningEffort
      configure = (controls, modelInfo) => {
        const efforts = modelInfo.reasoning?.efforts
        const explicit = desiredEffort ? ReasoningEffortId(desiredEffort) : undefined
        const selectedEffort = explicit && efforts?.some(item => item.id === explicit)
          ? explicit
          : efforts?.[0]?.id
        return {
          ...controls,
          ...(selectedEffort === undefined ? {} : { reasoningEffort: selectedEffort }),
          maxTokens: CLASSIFIER_MAX_TOKENS,
        }
      }
    }
    else {
      try {
        const selection = await auxiliary.resolve('supermesh-git-classifier', input.signal)
        route = selection.route
        configure = (controls, modelInfo) => ({
          ...selection.configure(controls, modelInfo),
          maxTokens: CLASSIFIER_MAX_TOKENS,
        })
      }
      catch (error) {
        const unavailable = error instanceof AuxiliaryModelError && error.code === 'AUXILIARY_MODEL_UNAVAILABLE'
        return {
          mainAgentId: defaultRow.id,
          source: 'fallback',
          reason: unavailable ? '未配置分类模型，回退默认主代理' : '分类模型解析失败，回退默认主代理',
        }
      }
    }

    const system = [
      '你是 Supermesh 的无状态业务主代理路由器。',
      '根据候选主代理的职责说明与当前 Git 事件内容，选择最匹配的一位主代理负责该话题。',
      '若无法明确区分，返回默认主代理 id。',
      '严格只输出 JSON：{"mainAgentId":"<id>","reason":"简短理由"}',
    ].join('\n')

    const candidateLines = candidates.map(item =>
      `- id=${item.id} | 名称=${item.name}${item.isDefault ? ' (默认)' : ''} | 职责=${item.description || '未填写'}`,
    )
    const user = [
      '[候选主代理]',
      ...candidateLines,
      '',
      '[Git 事件]',
      `仓库: ${input.repository ?? '未知'} | 项目: ${input.projectName ?? '未知'}`,
      `标题: ${input.threadTitle.slice(0, 200)}`,
      `摘要: ${input.body.replace(/\s+/g, ' ').trim().slice(0, 600)}`,
    ].join('\n')

    try {
      const prepared = await llm.prepareCall(
        { provider: route.provider, model: route.model },
        input.signal,
        configure,
      )
      let rawText = ''
      for await (const chunk of prepared.stream({
        ...prepared.config,
        system,
        messages: [{ role: 'user', content: [{ type: 'text', text: user }] }],
        ...(input.signal ? { signal: input.signal } : {}),
      })) {
        if (chunk.type === 'text-delta')
          rawText += chunk.text
        else if (chunk.type === 'finish' && (chunk.reason.kind === 'error' || chunk.reason.kind === 'aborted'))
          throw LlmError.fromFailure(chunk.reason.failure)
      }
      const parsed = extractJson(rawText)
      const chosenId = typeof parsed?.mainAgentId === 'string' ? parsed.mainAgentId.trim() : ''
      const matched = candidates.find(item => item.id === chosenId)
      if (matched) {
        return {
          mainAgentId: matched.id,
          source: 'classifier',
          reason: typeof parsed?.reason === 'string' && parsed.reason.trim() ? parsed.reason.trim() : `自动归属至 ${matched.name}`,
        }
      }
    }
    catch {}

    return {
      mainAgentId: defaultRow.id,
      source: 'fallback',
      reason: '自动分类未命中，回退默认主代理',
    }
  },
})
