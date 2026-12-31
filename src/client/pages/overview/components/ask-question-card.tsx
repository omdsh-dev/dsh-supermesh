import type { GetApiSupermeshPendingResponse, PostApiSupermeshAskidAnswerBody } from '@/client/apis/index.type'
import { Button, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'
import { useTranslation } from '@/client/hooks/use-translation'

type PendingAskItem = GetApiSupermeshPendingResponse['pendingAsks'][number]

function AnswerOptions({ prompt, onSubmit, busy }: { prompt: NonNullable<PendingAskItem['prompt']>, onSubmit: (answer: string) => void, busy: boolean }) {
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
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (!answer || busy)
          return
        onSubmit(answer)
      }}
    >
      {options.length > 0 && (
        <div className="flex flex-col gap-1.5" role="group" aria-label={multi ? t('askMultiSelect') : t('askSingleSelect')}>
          {options.map((option) => {
            const active = selected.includes(option.label)
            return (
              <label key={option.label} className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-2.5 py-2 text-xs leading-5 ${active ? 'border-(--dsw-alias-state-business-primary) bg-(--dsw-alias-state-business-secondary)' : 'border-(--dsw-alias-border-l3) hover:bg-(--dsw-alias-bg-layer-2)'}`}>
                <input type={multi ? 'checkbox' : 'radio'} name={option.label} checked={active} disabled={busy} onChange={() => toggle(option.label)} className="mt-1 accent-(--dsw-alias-state-business-primary)" />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-(--dsw-alias-label-primary)">{option.label.replace(/\s*\(Recommended\)$/i, '')}</span>
                  {option.label.match(/\(Recommended\)$/i) && <span className="ml-2 text-[11px] text-(--dsw-alias-state-warn-primary)">{t('channelAuthorizeRecommended')}</span>}
                  {option.description && <span className="block text-(--dsw-alias-label-tertiary)">{option.description}</span>}
                </span>
              </label>
            )
          })}
        </div>
      )}
      {prompt.allowCustom !== false || options.length === 0 ? <Input name="answer" required={options.length === 0} value={custom} onChange={(event: { target: { value: string } }) => setCustom(event.target.value)} aria-label={t('askInputLabel')} placeholder={prompt.allowCustom === false ? t('askInputLabel') : t('askCustomAnswerPlaceholder')} disabled={busy} className="!text-xs" /> : null}
      <div className="flex justify-end"><Button type="submit" size="sm" variant="primary" disabled={busy || !answer}>{t('askSubmit')}</Button></div>
    </form>
  )
}

export function QuestionCard({ item, onSubmit, busy, failure }: { item: PendingAskItem, onSubmit: (body: PostApiSupermeshAskidAnswerBody) => void, busy: boolean, failure?: string }) {
  const { t } = useTranslation()
  const prompt = item.prompt!
  const [detailOpen, setDetailOpen] = useState(false)
  const summary = prompt.summary || (prompt.detail ? prompt.detail.split('\n')[0] : '')
  return (
    <li className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) p-4 [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-center gap-2 text-xs text-(--dsw-alias-label-tertiary)">
        <Tag tone="info">{t('askQuestionBadge')}</Tag>
        {item.projectName && <span>{item.projectName}</span>}
        <span className="ml-auto text-[11px] tabular-nums">{new Date(item.createdAt).toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
      </header>
      <h3 className="m-0 text-[14px] leading-5 font-medium">{prompt.question}</h3>
      {summary && <p className="m-0 text-xs leading-5 text-(--dsw-alias-label-secondary)">{summary}</p>}
      <AnswerOptions prompt={prompt} busy={busy} onSubmit={answer => onSubmit({ answer })} />
      <div className="flex flex-wrap items-center gap-2">
        {(prompt.detail || summary) && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setDetailOpen(open => !open)}>{t(detailOpen ? 'commonCollapse' : 'askDetailsButton')}</Button>}
        <span className="flex-1" />
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => onSubmit({ decision: 'dismiss' })}>{t('askDismissButton')}</Button>
      </div>
      {detailOpen && prompt.detail && <div className="rounded-lg bg-(--dsw-alias-bg-layer-2) p-3"><p className="m-0 whitespace-pre-wrap text-xs leading-5 text-(--dsw-alias-label-secondary)">{prompt.detail}</p></div>}
      {failure && <p role="alert" className="m-0 text-xs text-(--dsw-alias-state-error-primary)">{failure}</p>}
    </li>
  )
}
