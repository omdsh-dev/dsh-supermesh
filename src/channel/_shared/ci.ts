import type { ChannelId } from '@/channel/_shared/types'
import type { TriggerDeliveryEntry } from '@/service/trigger-routing'
import { now } from '@/channel/_shared/primitives'
import { db } from '@/database'
import { processing } from '@/service/processing'
import { ticketTarget, triggerRouting } from '@/service/trigger-routing'

/** 分支 CI 变更落成 ciWatch、ci 话题与触发；只有订阅了这条话题的票才收到通知。 */
export async function notifyBranchCi(input: { channel: ChannelId, projectId: string, ref: string, fingerprint: string, head: string, title: string, message: string, url: string, silent: boolean }): Promise<void> {
  const { row: watch } = await db.ciWatch.recordRevision({ id: `${input.channel}:${input.ref}`, channelId: input.channel, kind: 'branch', ref: input.ref, fingerprint: input.fingerprint, head: input.head, updatedAt: now() })
  if (input.silent && watch.revision === 0)
    return
  const threadId = `${input.channel}:${input.ref}`
  await db.thread.record({ id: threadId, channelId: input.channel, refId: input.ref, kind: 'ci', title: input.title, url: null, projectId: input.projectId, triage: 'claimed', triagedAt: now(), createdAt: now(), updatedAt: now() })
  const triggerId = `${watch.id}:revision:${watch.revision}`
  const at = now()
  await db.trigger.ingest({ id: triggerId, channelId: input.channel, threadId, kind: 'ci', actorName: null, human: 0, mentioned: 0, text: input.message, url: input.url, at, ref: input.head })
  if (await processing.isPaused()) {
    await triggerRouting.recordDeferred(triggerId, undefined, at)
    return
  }
  await triggerRouting.recordAdmitted(triggerId, '分支 CI 检查结果变化，进入关联工单评估', at)
  // CI 不是任务来源：没人订阅这条话题时只落库，不进收件箱、不叫醒任何会话。
  const deliveries: TriggerDeliveryEntry[] = []
  for (const ticketId of await db.ticketThread.listTicketIds(threadId)) {
    const ticket = await db.ticket.findById(ticketId)
    if (!ticket || ['done', 'cancelled'].includes(ticket.status))
      continue
    deliveries.push({
      target: ticketTarget(ticket),
      inboxId: `${triggerId}:ticket:${ticketId}`,
      origin: 'system' as const,
      kind: 'notice' as const,
      title: input.message,
      message: input.message,
      threadId,
      reason: `发给工单 ${ticketId} 的项目编排`,
    })
  }
  if (deliveries.length)
    await triggerRouting.deliver(triggerId, deliveries, undefined, at)
  else
    await triggerRouting.recordEvaluationSkipped(triggerId, '没有订阅该话题的活工单，仅记录 CI 变化', at)
}
