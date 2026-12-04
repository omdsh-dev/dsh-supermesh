/** GitHub 建议的 x-poll-interval 与配置间隔都不低于一分钟；上限与官方轮询设置一致。 */
export const POLL_INTERVAL_MIN = 60
export const POLL_INTERVAL_MAX = 3600

export function clampInterval(seconds: number): number {
  if (!Number.isFinite(seconds))
    return POLL_INTERVAL_MIN
  return Math.min(POLL_INTERVAL_MAX, Math.max(POLL_INTERVAL_MIN, Math.trunc(seconds)))
}

/** 服务端只要求「不早于这个间隔」轮询：比配置短的忽略，长的照办。 */
export function pollInterval(configured: number, requested?: number | null): number {
  return Math.max(clampInterval(configured), clampInterval(requested ?? POLL_INTERVAL_MIN))
}

/** 距离上次采集是否已到点。last 是上次采集开始的毫秒时间戳，0 表示还没采过。 */
export function pollDue(last: number, intervalSeconds: number, now = Date.now()): boolean {
  return now - last >= intervalSeconds * 1000
}
