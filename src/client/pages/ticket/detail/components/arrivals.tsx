import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { Empty } from '@/client/components/empty'
import { FollowupStateText } from '@/client/components/followup'
import { More } from '@/client/components/more'
import { Pagination } from '@/client/components/pagination'
import { useActions } from '@/client/hooks/use-store'
import { useTranslation } from '@/client/hooks/use-translation'
import { Section } from '@/client/pages/ticket/detail/components/section'
import { isOpaqueIdentifier, sanitizeChatText } from '@/utils/display'

const PAGE_SIZE = 3
const PR_STATES = { open: 'ticketPrOpen', merged: 'ticketPrMerged', closed: 'ticketPrClosed' } as const
const CI_STATES = { passing: 'resultPageVerifyStatusPassed', failing: 'resultPageVerifyStatusFailed', running: 'ticketStatusRunning', pending: 'resultPageStepStatusPending' } as const

type Records = Pick<GetApiSupermeshTicketidResponse, 'triggers' | 'inbox' | 'followups'>

interface Arrival {
  id: string
  threadId: string | null
  message: string
  at: string
  actor?: string | null
  kind?: Records['triggers'][number]['kind']
  messages: Records['inbox']
}

function collectRecords({ triggers, inbox, followups }: Records): Arrival[] {
  const rows = new Map<string, Arrival>()
  for (const trigger of triggers) {
    rows.set(`trigger:${trigger.id}`, { id: `trigger:${trigger.id}`, threadId: trigger.threadId, message: trigger.text, at: trigger.at, actor: trigger.actorName, kind: trigger.kind, messages: [] })
  }
  const messages = new Map(inbox.map(item => [item.id, item]))
  for (const item of followups)
    messages.set(item.id, item)
  for (const item of messages.values()) {
    const id = item.triggerId ? `trigger:${item.triggerId}` : `inbox:${item.id}`
    const row = rows.get(id)
    if (row) {
      row.threadId ??= item.threadId
      row.messages.push(item)
      if (!row.message.trim())
        row.message = item.message
    }
    else {
      rows.set(id, { id, threadId: item.threadId, message: item.message, at: item.createdAt, messages: [item] })
    }
  }
  return [...rows.values()].sort((a, b) => b.at.localeCompare(a.at))
}

function reviewMarkdown(text: string): string {
  return sanitizeChatText(text)
    .split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)/g)
    .map((part, index) => index % 2
      ? part
      : part
          .replace(/<!--[\s\S]*?-->/g, '')
          .replace(/<picture\b[^>]*>[\s\S]*?<\/picture>/gi, '')
          .replace(/<\/?(?:summary|details|br|hr|dl|dt|dd)\b[^>]*>/gi, '\n\n')
          .replace(/<\/?(?:img|source|sub|sup|a|div|span|p)\b[^>]*>/gi, '')
          .replace(/&nbsp;/gi, ' '))
    .join('')
    .trim()
}

export function Arrivals({ labels, ...records }: Records & { labels: MarkdownLabels }): ReactNode {
  const { t } = useTranslation()
  const { openThread } = useActions()
  const renderMessage = (message: string): string => {
    const text = reviewMarkdown(message)
    const pr = /^(PR #\d+): (open|merged|closed), CI (passing|failing|running|pending)$/.exec(text)
    if (pr) {
      const state = PR_STATES[pr[2] as keyof typeof PR_STATES]
      const ci = CI_STATES[pr[3] as keyof typeof CI_STATES]
      return `${pr[1]} ${t(state)} · CI ${t(ci)}`
    }
    const match = /^Worker (.+?) (paused waiting for an answer\. It will automatically resume once answered\.|ended its turn without reporting\. The ticket is still open and the worker can receive follow-up messages\.|finished\. It cannot receive follow-up messages\.|was stopped before it finished\.|failed before it finished\.)(?:\s+Its closing message:|\s+It left no closing message\.|$)/.exec(text)
    if (!match)
      return text
    const name = match[1]!
    const action = match[2]!.split(' ')[0]
    const label = action === 'paused' ? 'ticketWorkerWaiting' : action === 'ended' ? 'ticketWorkerUnreported' : action === 'finished.' ? 'ticketWorkerFinished' : action === 'was' ? 'ticketWorkerStopped' : 'ticketWorkerFailed'
    const messageBody = text.slice(match[0].length).trim()
    const status = t(label, { name: isOpaqueIdentifier(name) ? '' : name })
    return messageBody ? `${status}\n\n${messageBody}` : status
  }
  const [current, setCurrent] = useState(1)
  const arrivals = collectRecords(records)
  const followups = new Map(records.followups.map(item => [item.id, item.followup]))
  const count = Math.ceil(arrivals.length / PAGE_SIZE)
  const page = Math.min(current, Math.max(count, 1))
  return (
    <Section title={t('ticketArrivals')} meta={arrivals.length > 0 && <span className="text-xs font-normal text-(--dsw-alias-label-secondary)">{arrivals.length}</span>}>
      {!arrivals.length && <Empty inline title={t('ticketArrivalsEmpty')} />}
      {arrivals.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => {
        const original = [...new Set([row.message, ...row.messages.flatMap(item => [item.message, item.answer])].filter((text): text is string => Boolean(text)))]
        const body = [...new Set(original.map(renderMessage).filter(Boolean))]
        const date = new Date(row.at)
        const { threadId } = row
        const source = row.actor?.trim() || t(row.kind === 'ci' ? 'triggerKindCi' : row.kind ? 'triggerAutomated' : 'ticketOtherMessages')
        const states = row.messages.map(item => followups.get(item.id))
        const followup = states.find(item => item?.needsAction) ?? states.find(Boolean)
        return (
          <article key={row.id} className="min-w-0 border-b border-(--dsw-alias-border-l3) pb-3 last:border-0 last:pb-0 [overflow-wrap:anywhere]">
            <header className="flex min-w-0 items-center gap-2 text-xs leading-5 text-(--dsw-alias-label-secondary)">
              <span className="min-w-0 truncate font-medium" title={source}>{source}</span>
              {followup && <FollowupStateText followup={followup} />}
              <time dateTime={row.at} title={date.toLocaleString()} className="ml-auto shrink-0 tabular-nums">{date.toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}</time>
              {threadId && <button type="button" className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-xs text-(--dsw-alias-state-business-primary) underline-offset-4 hover:underline" onClick={() => openThread(threadId)}>{t('triggerOpenTopic')}</button>}
            </header>
            <div className="mt-1 flex min-w-0 flex-col gap-2">
              <More>
                <div className="flex min-w-0 flex-col gap-2 overflow-x-auto text-[13px] leading-6 [&_h1]:text-sm! [&_h2]:text-sm! [&_h3]:text-sm!">
                  {body.map((text, index) => <MarkdownText key={index} text={text} labels={labels} />)}
                </div>
              </More>
            </div>
          </article>
        )
      })}
      <Pagination page={page} pageCount={count} onChange={setCurrent} />
    </Section>
  )
}
