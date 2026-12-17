export interface RefreshScheduler {
  refresh: () => void
  schedule: () => void
  dispose: () => void
}

export function createRefreshScheduler(refresh: () => Promise<unknown>, delayMs: number): RefreshScheduler {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let queued = false
  let disposed = false

  function run(): void {
    if (disposed)
      return
    if (running) {
      queued = true
      return
    }
    running = true
    void refresh().catch(() => undefined).finally(() => {
      running = false
      if (queued && !disposed) {
        queued = false
        schedule()
      }
    })
  }

  function schedule(): void {
    if (disposed)
      return
    timer ??= setTimeout(() => {
      timer = undefined
      run()
    }, delayMs)
  }

  function dispose(): void {
    disposed = true
    queued = false
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  return { refresh: run, schedule, dispose }
}
