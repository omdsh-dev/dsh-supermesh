import type { } from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { ReactNode } from 'react'
import type { GetApiSupermeshTriggerStatsResponse } from '@/client/apis/index.type'
import { useId } from 'react'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'

export function ActivityChart({ buckets }: { buckets: GetApiSupermeshTriggerStatsResponse['buckets'] }): ReactNode {
  const id = useId().replaceAll(':', '')
  const activity = buckets.map(bucket => ({ time: bucket.end, messages: bucket.count }))
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-42 opacity-65" aria-hidden="true" style={{ maskImage: 'linear-gradient(to right, transparent 5%, black 70%)' }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart data={activity} margin={{ top: 10, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--dsw-alias-state-business-primary)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--dsw-alias-state-business-primary)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="messages" stroke="var(--dsw-alias-state-business-primary)" strokeWidth={1.8} fill={`url(#${id})`} isAnimationActive animationDuration={420} animationEasing="ease-out" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
