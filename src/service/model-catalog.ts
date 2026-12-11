import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import type { ModelCatalog, ModelCatalogFailure, ModelCatalogGroup, ModelCatalogModel, ModelCatalogReasoning } from '@/service/model-catalog.types'
import { getServerContext } from 'dsh-h3/utils'
import { server } from '@/server'
import { defineService } from '@/utils/service'

export const modelCatalog = defineService({
  async list(): Promise<ModelCatalog> {
    const ctx = getServerContext<Context>(server)
    const llm = ctx.get('llm') as Context['llm'] | undefined
    const defaultModel = ctx.get('agentDefaultModel') as Context['agentDefaultModel'] | undefined
    if (!llm || !defaultModel)
      throw new Error('llm_unavailable')
    const entries = await Promise.all(llm.listProviders().map(async (provider): Promise<{ group: ModelCatalogGroup } | { failure: ModelCatalogFailure }> => {
      try {
        const models = await llm.listModels(provider.id)
        const group: ModelCatalogGroup = {
          id: provider.id,
          name: provider.name,
          models: await Promise.all(models.map(async (model): Promise<ModelCatalogModel> => {
            const resolved = await llm.resolveModelInfo(provider.id, model.id)
            const reasoning: ModelCatalogReasoning | undefined = resolved.reasoning === undefined
              ? undefined
              : {
                  efforts: resolved.reasoning.efforts.map(effort => ({
                    id: effort.id,
                    name: effort.name,
                    ...(effort.description === undefined ? {} : { description: effort.description }),
                  })),
                  ...(resolved.reasoning.defaultEffort === undefined ? {} : { defaultEffort: resolved.reasoning.defaultEffort }),
                }
            return {
              id: model.id,
              name: model.name,
              ...(model.description === undefined ? {} : { description: model.description }),
              ...(reasoning === undefined ? {} : { reasoning }),
              ...(model.badge === undefined ? {} : { badge: model.badge }),
            }
          })),
        }
        return { group }
      }
      catch (error) {
        return { failure: { id: provider.id, name: provider.name, message: error instanceof Error ? error.message : String(error) } }
      }
    }))
    const groups = entries.flatMap(entry => 'group' in entry ? (entry.group.models.length > 0 ? [entry.group] : []) : [])
    return {
      default: { ...defaultModel.currentSelection() },
      routableProviders: groups.map(group => group.id),
      groups,
      failures: entries.flatMap(entry => 'failure' in entry ? [entry.failure] : []),
    }
  },
})
