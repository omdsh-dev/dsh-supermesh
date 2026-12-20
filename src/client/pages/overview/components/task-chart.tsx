import type { } from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { ReactNode } from 'react'
import type { OverviewTaskSegment } from '@/client/types'
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import { useTranslation } from '@/client/hooks/use-translation'

export function TaskChart({ segments }: { segments: OverviewTaskSegment[] }): ReactNode {
  const { t } = useTranslation()
  return (
    <figure className="pointer-events-none size-28 shrink-0 [&_*]:outline-none" role="img" aria-label={segments.map(segment => `${t(segment.name)} ${segment.value}`).join(' · ')}>
      {segments.some(segment => segment.value > 0)
        ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <PieChart accessibilityLayer={false}>
                <Pie rootTabIndex={-1} data={segments} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={38} outerRadius={50} startAngle={90} endAngle={-270} paddingAngle={4} cornerRadius={4} stroke="none" isAnimationActive animationDuration={420} animationEasing="ease-out">
                  {segments.map(segment => <Cell key={segment.name} fill={segment.color} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          )
        : <svg width="100%" height="100%" viewBox="0 0 112 112" aria-hidden="true"><circle cx={56} cy={56} r={44} fill="none" stroke="var(--dsw-alias-border-l3)" strokeWidth={12} /></svg>}
    </figure>
  )
}
