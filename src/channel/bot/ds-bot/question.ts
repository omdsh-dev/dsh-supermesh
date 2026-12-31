import type { UserQuestion } from '@/channel/_shared/question'
import type { InboxRow } from '@/channel/_shared/types'
import { validateArgs } from '@deepseek-ai/dsh-tools'
import { digest } from '@/channel/_shared/primitives'
import { formatQuestion, questionParameters } from '@/channel/_shared/question'
import { db } from '@/database'
import { Inbox } from '@/database/models/inbox'
import { SourceState } from '@/database/models/source-state'

const prefix = 'ask_question:'

export async function enqueueQuestion(
  target: Pick<InboxRow, 'threadId' | 'triggerId' | 'projectId'> & { origin?: 'orchestrator' | 'reception', mainAgentId?: string | null },
  { question, summary, detail, options, multiSelect, allowCustom }: UserQuestion,
) {
  const origin = target.origin ?? 'orchestrator'
  const prompt = { question, summary, detail, options, multiSelect, allowCustom }
  const message = formatQuestion(prompt)
  const group = target.threadId?.startsWith('ds-bot:group:')
  const dedupeKey = `ask:${digest([origin, target.triggerId, group ? target.projectId : null, message])}`
  try {
    return await db.transaction().execute(async (trx) => {
      const inbox = new Inbox(trx)
      const existing = (await inbox.listPendingAsk()).find(row => row.origin === origin && row.message === message
        && row.triggerId === target.triggerId && (!group || row.projectId === target.projectId))
      if (existing)
        return existing
      const row = await inbox.enqueueAsk({
        threadId: target.threadId,
        triggerId: target.triggerId,
        projectId: target.projectId,
        mainAgentId: target.mainAgentId ?? null,
        type: 'user',
        origin,
        message,
        actionKind: 'question',
        actionPayload: JSON.stringify(prompt),
        dedupeKey,
      })
      if (options?.length && target.threadId?.startsWith('ds-bot:') && !group)
        await new SourceState(trx).set('ds-bot', `${prefix}${row.id}`, JSON.stringify(prompt), row.createdAt)
      return row
    })
  }
  catch (error) {
    const existing = (await db.inbox.listPendingAsk()).find(row => row.dedupeKey === dedupeKey)
    if (existing)
      return existing
    throw error
  }
}

function isQuestion(value: unknown): value is UserQuestion {
  return validateArgs(questionParameters, value).length === 0
}

export async function loadQuestion(askId: string): Promise<UserQuestion | undefined> {
  const row = await db.sourceState.find('ds-bot', `${prefix}${askId}`)
  if (row?.value)
    return parseQuestion(row.value)
  const inbox = await db.inbox.findById(askId)
  return inbox?.actionKind === 'question' ? parseQuestion(inbox.actionPayload) : undefined
}

export function parseQuestion(raw: string | null | undefined): UserQuestion | undefined {
  if (!raw)
    return
  try {
    const value: unknown = JSON.parse(raw)
    if (isQuestion(value))
      return value
  }
  catch {
    return undefined
  }
}
