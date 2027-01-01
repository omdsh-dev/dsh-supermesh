import type { GetApiSupermeshPendingResponse, PostApiSupermeshAskidAnswerBody } from '@/client/apis/index.type'
import { Button, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'

type PendingAskItem = GetApiSupermeshPendingResponse['pendingAsks'][number]

function AnswerOptions({ prompt, onSubmit, busy, detail, onDetail, detailOpen }: { prompt: NonNullable<PendingAskItem['prompt']>, onSubmit: (body: PostApiSupermeshAskidAnswerBody) => void, busy: boolean, detail: string, onDetail: () => void, detailOpen: boolean }) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<string[]>([])
  const [custom, setCustom] = useState('')
  const options = prompt.options ?? []
  const multi = prompt.multiSelect === true
  const toggle = (label: string) => {
    setSelected(current => multi ? current.includes(label) ? current.filter(item => item !== label) : [...current, label] : [label])
  }
  const answer = [...selected, ...(custom.trim() ? [custom.trim()] : [])].join('\n')
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault()
        if (!answer || busy)
          return
        onSubmit({ answer })
      }}
    >
      {options.length > 0 && (
        <div className="flex flex-col gap-1" role="group" aria-label={multi ? t('askMultiSelect') : t('askSingleSelect')}>
          {options.map((option) => {
            const active = selected.includes(option.label)
            return (
              <label key={option.label} className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-0.5 text-xs leading-5 text-(--dsw-alias-label-primary) hover:bg-(--dsw-alias-bg-layer-2)">
                <input type={multi ? 'checkbox' : 'radio'} name={prompt.question} checked={active} disabled={busy} onChange={() => toggle(option.label)} className="h-3.5 w-3.5 accent-(--dsw-alias-state-business-primary)" aria-label={option.label} />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{option.label.replace(/\s*\(Recommended\)$/i, '')}</span>
                  {option.label.match(/\(Recommended\)$/i) && <span className="ml-2 text-[11px] text-(--dsw-alias-state-warn-primary)">{t('channelAuthorizeRecommended')}</span>}
                </span>
              </label>
            )
          })}
        </div>
      )}
      {prompt.allowCustom !== false || options.length === 0
        ? (
            <div className="flex items-center gap-2 rounded-lg border border-(--dsw-alias-border-l3) px-2.5 py-1.5">
              <span className="text-xs text-(--dsw-alias-label-tertiary)">✎</span>
              <Input name="answer" required={options.length === 0} value={custom} onChange={(event: { target: { value: string } }) => setCustom(event.target.value)} aria-label={t('askInputLabel')} placeholder={prompt.allowCustom === false ? t('askInputLabel') : t('askCustomAnswerPlaceholder')} disabled={busy} className="!h-6 !border-0 !bg-transparent !px-0 !py-0 !text-xs" />
            </div>
          )
        : null}
      <div className="flex flex-wrap items-center gap-2">
        {detail && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onDetail}>{t(detailOpen ? 'commonCollapse' : 'askDetailsButton')}</Button>}
        <span className="flex-1" />
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => onSubmit({ decision: 'dismiss' })}>{t('askDismissButton')}</Button>
        <Button type="submit" size="sm" variant="primary" disabled={busy || !answer}>{t('askSubmit')}</Button>
      </div>
    </form>
  )
}

export function QuestionCard({ item, onSubmit, busy, failure }: { item: PendingAskItem, onSubmit: (body: PostApiSupermeshAskidAnswerBody) => void, busy: boolean, failure?: string }) {
  const { t } = useTranslation()
  const prompt = item.prompt!
  const [detailOpen, setDetailOpen] = useState(false)
  const summary = prompt.summary || (prompt.detail ? prompt.detail.split('\n')[0] : '')
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-3.5 py-2.5 [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center gap-2 text-xs text-(--dsw-alias-label-tertiary)">
        <Tag tone="info">{t('askQuestionBadge')}</Tag>
        {item.projectName && <span>{item.projectName}</span>}
        {item.ticketId && (
          <span className="font-mono text-[11px]">
            工单
            {item.ticketId}
          </span>
        )}
        <span className="ml-auto text-[11px] tabular-nums">{new Date(item.createdAt).toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
      </header>
      <h3 className="m-0 text-[14px] leading-5 font-medium">{prompt.question}</h3>
      {summary && <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{summary}</p>}
      <AnswerOptions prompt={prompt} busy={busy} detail={prompt.detail || summary} detailOpen={detailOpen} onDetail={() => setDetailOpen(open => !open)} onSubmit={onSubmit} />
      {detailOpen && prompt.detail && <div className="rounded-lg bg-(--dsw-alias-bg-layer-2) p-2.5"><p className="m-0 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)">{prompt.detail}</p></div>}
      {failure && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{failure}</p>}
    </li>
  )
}
