import type { ReactNode } from 'react'

export function Section({ title, description, children }: { title: string, description?: string, children: ReactNode }): ReactNode {
  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-1)">
      <header className="flex flex-none items-center justify-between gap-3 border-b border-(--dsw-alias-border-l3) px-5 py-2">
        <div className="min-w-0">
          <h3 className="mb-0 mt-1 text-[13px] font-medium">{title}</h3>
          {description && <p className="mb-0 mt-1 text-xs leading-5 text-(--dsw-alias-label-tertiary)">{description}</p>}
        </div>
      </header>
      <div className="flex min-w-0 flex-col gap-4 p-5">{children}</div>
    </section>
  )
}
