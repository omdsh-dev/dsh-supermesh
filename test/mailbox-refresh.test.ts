import { describe, expect, it } from 'vitest'
import { createRefreshScheduler } from '@/client/ui/mailbox/refresh-scheduler'

const DELAY_MS = 10

function wait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

describe('邮箱面板刷新调度', () => {
  it('定时器触发后再次收到事件仍会重新调度刷新', async () => {
    let calls = 0
    const scheduler = createRefreshScheduler(async () => {
      calls += 1
    }, DELAY_MS)
    scheduler.schedule()
    await wait(50)
    expect(calls).toBe(1)
    scheduler.schedule()
    await wait(50)
    expect(calls).toBe(2)
    scheduler.dispose()
  })

  it('短时间内的多个事件合并为一次刷新', async () => {
    let calls = 0
    const scheduler = createRefreshScheduler(async () => {
      calls += 1
    }, DELAY_MS)
    scheduler.schedule()
    scheduler.schedule()
    scheduler.schedule()
    await wait(50)
    expect(calls).toBe(1)
    scheduler.dispose()
  })

  it('刷新进行中收到事件会在完成后再补一次刷新且不重复请求', async () => {
    let calls = 0
    let release!: () => void
    const scheduler = createRefreshScheduler(() => {
      calls += 1
      if (calls > 1)
        return Promise.resolve()
      return new Promise<void>((resolve) => {
        release = resolve
      })
    }, DELAY_MS)
    scheduler.schedule()
    await wait(50)
    expect(calls).toBe(1)
    scheduler.schedule()
    scheduler.schedule()
    expect(calls).toBe(1)
    release()
    await wait(50)
    expect(calls).toBe(2)
    await wait(30)
    expect(calls).toBe(2)
    scheduler.dispose()
  })

  it('dispose 会清除待执行的定时器且不再接受后续调度', async () => {
    let calls = 0
    const scheduler = createRefreshScheduler(async () => {
      calls += 1
    }, DELAY_MS)
    scheduler.schedule()
    scheduler.dispose()
    await wait(50)
    expect(calls).toBe(0)
    scheduler.schedule()
    scheduler.refresh()
    await wait(50)
    expect(calls).toBe(0)
  })

  it('刷新进行中 dispose 后不会因排队事件再发请求', async () => {
    let calls = 0
    let release!: () => void
    const scheduler = createRefreshScheduler(() => {
      calls += 1
      return new Promise<void>((resolve) => {
        release = resolve
      })
    }, DELAY_MS)
    scheduler.schedule()
    await wait(50)
    expect(calls).toBe(1)
    scheduler.schedule()
    scheduler.dispose()
    release()
    await wait(50)
    expect(calls).toBe(1)
  })
})
