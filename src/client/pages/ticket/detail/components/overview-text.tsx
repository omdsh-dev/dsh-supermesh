import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import { More } from '@/client/components/more'
import { Section } from './section'

export function OverviewText({ title, text, labels }: { title: string, text: string, labels: MarkdownLabels }): ReactNode {
  return (
    <Section title={title}>
      <More height={168}>
        <div className="min-w-0 overflow-x-auto text-[13px] leading-6 [overflow-wrap:anywhere] [&_h1]:text-sm! [&_h2]:text-sm! [&_h3]:text-sm!">
          <MarkdownText text={text} labels={labels} />
        </div>
      </More>
    </Section>
  )
}
