import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import type { AuxiliarySelection, AuxiliarySlot } from '@deepseek-ai/dsh-auxiliary-model'
import { AuxiliaryModel, AuxiliaryModelError } from '@deepseek-ai/dsh-auxiliary-model'
import { getServerContext } from 'dsh-h3/utils'
import { server } from '@/server'
import { defineService } from '@/utils/service'

type AuxiliaryTaskId = 'supermesh-observer' | 'supermesh-git-classifier'

const slots = new WeakMap<Context, Record<AuxiliaryTaskId, AuxiliarySlot>>()

function readPrimaryModel(ctx: Context): { provider: string, model: string } | undefined {
  const selection = (ctx.get('agentDefaultModel') as Context['agentDefaultModel'] | undefined)?.currentSelection()
  return selection?.provider && selection.model
    ? { provider: selection.provider, model: selection.model }
    : undefined
}

export const auxiliary = defineService({
  install(ctx: Context): () => void {
    const bound: Record<AuxiliaryTaskId, AuxiliarySlot> = {
      'supermesh-observer': AuxiliaryModel.bindSlot(ctx, {
        id: 'supermesh-observer',
        label: { en: 'Chat observer', zh: '群聊旁听过滤' },
        defaultModel: 'auxiliary',
        defaultEffort: 'lowest',
      }, 'bundle'),
      'supermesh-git-classifier': AuxiliaryModel.bindSlot(ctx, {
        id: 'supermesh-git-classifier',
        label: { en: 'Git trigger classifier', zh: 'Git 触发器路由分类' },
        defaultModel: 'auxiliary',
        defaultEffort: 'lowest',
      }, 'bundle'),
    }
    slots.set(ctx, bound)
    return () => {
      if (slots.get(ctx) === bound)
        slots.delete(ctx)
    }
  },
  async resolve(taskId: AuxiliaryTaskId, signal?: AbortSignal): Promise<AuxiliarySelection> {
    signal?.throwIfAborted()
    const ctx = getServerContext<Context>(server)
    const primaryReader = async () => readPrimaryModel(ctx)
    const slot = slots.get(ctx)?.[taskId]
    if (slot)
      return slot.resolve(primaryReader, signal)
    const primary = await primaryReader()
    if (!primary)
      throw new AuxiliaryModelError('Select a primary model or set an auxiliary model.', 'AUXILIARY_MODEL_UNAVAILABLE')
    return {
      route: primary,
      configure(controls, info) {
        const lowest = info.reasoning?.efforts?.[0]
        return lowest ? { ...controls, reasoningEffort: lowest.id } : controls
      },
    }
  },
})
