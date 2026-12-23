import type { ReactNode } from 'react'
import type { GetApiSupermeshTicketidResponse } from '@/client/apis/index.type'

export function InputImages({ images }: { images: GetApiSupermeshTicketidResponse['media'] }): ReactNode {
  return (
    <div className="flex flex-wrap gap-2.5">
      {images.map(media => (
        <a
          key={media.id}
          href={media.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-36 max-w-full flex-col overflow-hidden rounded-xl border border-(--dsw-alias-border-l3) bg-(--dsw-alias-bg-layer-2)/40 no-underline transition-colors hover:border-(--dsw-alias-state-business-primary)"
        >
          <img
            src={media.url}
            alt={media.caption || media.name}
            loading="lazy"
            className="h-24 w-full object-contain"
          />
          <span className="truncate border-t border-(--dsw-alias-border-l3) px-2 py-1 text-[11px] text-(--dsw-alias-label-secondary)">
            {media.caption || media.name}
          </span>
        </a>
      ))}
    </div>
  )
}
