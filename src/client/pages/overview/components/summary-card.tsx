import type { ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useTranslation } from '@/client/hooks/use-translation'

export function SummaryCard({ title, meta, icon, actionLabel, onMore, children, background }: { title: string, meta?: string, icon: ReactNode, actionLabel: string, onMore: () => void, children: ReactNode, background?: ReactNode }): ReactNode {
  const { t } = useTranslation()
  return (
    <section className="relative isolate flex min-w-0 flex-col overflow-hidden rounded-[20px] border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1) px-5 py-4 shadow-[0_1px_2px_#00000004] transition-colors duration-200 hover:border-(--dsw-alias-border-l2) @min-[800px]:min-h-[192px]">
      {background}
      <header className="relative z-10 flex items-center justify-between gap-2">
        <h2 className="m-0 flex min-w-0 items-center gap-2 text-[13px] leading-5 font-medium">
          {icon}
          <span>{title}</span>
          {meta && <span className="shrink-0 text-xs font-normal text-(--dsw-alias-label-tertiary)">{meta}</span>}
        </h2>
        <Button size="sm" variant="ghost" aria-label={actionLabel} onClick={onMore} className="shrink-0 text-xs! text-(--dsw-alias-label-tertiary)!">{t('overviewMore')}</Button>
      </header>
      <div className="relative z-10 mt-2 flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  )
}
