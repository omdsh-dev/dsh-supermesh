import { describe, expect, it } from 'vitest'
import { clampInterval, POLL_INTERVAL_MAX, POLL_INTERVAL_MIN, pollDue, pollInterval } from '@/channel/_shared/poll'

describe('采集间隔', () => {
  it('配置间隔只在 60–3600 秒内取值', () => {
    expect(clampInterval(30)).toBe(POLL_INTERVAL_MIN)
    expect(clampInterval(120)).toBe(120)
    expect(clampInterval(7200)).toBe(POLL_INTERVAL_MAX)
    expect(clampInterval(Number.NaN)).toBe(POLL_INTERVAL_MIN)
  })

  it('服务端只要求更长的间隔，比配置短的忽略', () => {
    expect(pollInterval(60, null)).toBe(60)
    expect(pollInterval(60, 30)).toBe(60)
    expect(pollInterval(60, 120)).toBe(120)
    expect(pollInterval(600, 120)).toBe(600)
    expect(pollInterval(60, 7200)).toBe(POLL_INTERVAL_MAX)
  })

  it('按上次采集时间判断是否到点', () => {
    const now = 1_000_000_000
    expect(pollDue(0, 60, now)).toBe(true)
    expect(pollDue(now - 59_000, 60, now)).toBe(false)
    expect(pollDue(now - 60_000, 60, now)).toBe(true)
  })
})
