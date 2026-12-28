import type { Context } from '@deepseek-ai/cordis'
import { CordisError } from '@deepseek-ai/cordis'
import { getServerContext } from 'dsh-h3/utils'
import { syncRunningFeishuProgressCards } from '@/channel/chat/progress-card'
import { scheduler } from '@/runtime/scheduler'
import { server } from '@/server'
import { bot } from '@/service/bot'
import { channel } from '@/service/channel'
import { chat } from '@/service/chat'
import { chatEnvironment } from '@/service/chat-environment'
import { courier } from '@/service/courier'
import { forge } from '@/service/forge'
import { git } from '@/service/git'
import { inbox } from '@/service/inbox'
import { processing } from '@/service/processing'
import { project } from '@/service/project'
import { session } from '@/service/session'
import { setting } from '@/service/setting'
import { shell } from '@/service/shell'
import { triggerRouting } from '@/service/trigger-routing'
import { worker } from '@/service/worker'
import { worktree } from '@/service/worktree'
import { defineService } from '@/utils/service'

let starting: Promise<() => Promise<void>> | null = null
let dispose: (() => Promise<void>) | null = null
let deferredCheckedAt = 0
/** 上一轮刷盘里每条失败回复的原因：只用来去重日志，行不再出现时清掉。 */
const chatFlushFailures = new Map<string, string>()

export const runtime = defineService({
  start(): Promise<() => Promise<void>> {
    if (dispose)
      return Promise.resolve(dispose)
    if (starting)
      return starting
    starting = activate().finally(() => {
      starting = null
    })
    return starting
  },
})

async function activate(): Promise<() => Promise<void>> {
  const ctx = getServerContext<Context>(server)
  const fiber = ctx.fiber
  const controller = new AbortController()
  const signal = fiber?.signal ? AbortSignal.any([controller.signal, fiber.signal]) : controller.signal
  const pending = new Set<Promise<unknown>>()
  const unregister: (() => boolean)[] = []
  const stops: (() => Promise<void>)[] = []
  let restoreShell: (() => Promise<void>) | undefined
  let closing: Promise<void> | null = null
  const close = (): Promise<void> => {
    if (closing)
      return closing
    closing = (async () => {
      controller.abort(new Error('runtime_stopped'))
      for (const remove of unregister)
        remove()
      await Promise.allSettled(stops.map(stop => stop()))
      await Promise.allSettled([...pending])
      await restoreShell?.()
      dispose = null
    })()
    return closing
  }
  function track(action: () => Promise<void>): Promise<void> {
    if (signal.aborted)
      return Promise.resolve()
    let started: Promise<void>
    if (typeof fiber?.task === 'function') {
      try {
        started = fiber.task<void>(action)
      }
      catch (error) {
        if (error instanceof CordisError && error.code === 'INACTIVE_EFFECT')
          return Promise.resolve()
        return Promise.reject(error)
      }
    }
    else {
      started = Promise.resolve().then(action)
    }
    const task = started.finally(() => pending.delete(task))
    pending.add(task)
    return task
  }
  async function stage(name: string, work: () => Promise<unknown>): Promise<void> {
    if (controller.signal.aborted)
      return
    try {
      await work()
    }
    catch (error) {
      getServerContext<Context>(server).logger.warn('supermesh: runtime stage %s failed: %s', name, error instanceof Error ? error.message : String(error))
    }
  }
  try {
    stops.push(() => channel.cleanup())
    stops.push(session.start(), worktree.start(), project.start(), inbox.start(), worker.start())
    await scheduler.ready()
    await setting.load().catch(() => undefined)
    await session.workspace()
    await session.syncWorkers()
    if (await session.findOrchestrator())
      await session.create('orchestrator', {})
    await project.sync()
    restoreShell = await shell.start()
    stops.push(await chat.start(signal))
    await bot.start(signal)
    stops.push(() => bot.stop())
    await worker.recover()
    await triggerRouting.reconcileClosed()
    unregister.push(scheduler.use({ id: 'supermesh:runtime', cron: '* * * * * *' }, () => track(async () => {
      if (!(await processing.isPaused()) && Date.now() - deferredCheckedAt >= 10_000) {
        deferredCheckedAt = Date.now()
        await stage('courier', () => courier.resumeDeferred())
      }
      await stage('rescue', () => worker.rescue())
      await stage('background', () => worker.reconcileBackground())
      await stage('retries', () => worker.reconcileRetries())
      await stage('answers', () => inbox.deliverAnswers())
      await stage('delivery', () => inbox.deliver())
      await stage('reconcile', () => worker.reconcile())
      await stage('recovery', () => worker.recoverDeferred())
      await stage('forge', () => forge.reconcile())
      const active = getServerContext<Context>(server).agents.list()
      await stage('environment', async () => {
        const entries = (await Promise.all(active.map(async (agent) => {
          const identity = await session.resolve(agent.id)
          return identity ? { agent, identity } : undefined
        }))).filter((entry): entry is NonNullable<typeof entry> => entry !== undefined)
        await chatEnvironment.reconcile(entries)
      })
    })))
    unregister.push(scheduler.use({ id: 'supermesh:projects', cron: '*/5 * * * * *' }, () => track(async () => {
      await project.sync()
      await shell.refresh()
    })))
    unregister.push(scheduler.use({ id: 'supermesh:git:collect', cron: '*/10 * * * * *' }, () => track(async () => {
      const configured = (await setting.load()).collectIntervalSeconds
      let synced = false
      const collected = await git.harvestDue(configured, signal, {
        beforeHarvest: async () => {
          if (synced)
            return
          synced = true
          await project.sync()
        },
      })
      const failures = collected.flatMap(entry => entry.outcomes).filter(result => !result.ok)
      if (failures.length)
        throw new Error(failures.map(result => result.reason ?? 'channel_operation_failed').join(', '))
    })))
    // 投递独立于采集：采集要遍历全部历史 PR，耗时可达数分钟；
    // 串在一起会让人的回答和确认排在采集之后，表现为「回复迟迟不出现」。
    unregister.push(scheduler.use({ id: 'supermesh:git:flush', cron: '*/10 * * * * *' }, () => track(async () => {
      const flushed = await git.flushAll(signal)
      const failures = flushed.filter(result => !result.ok)
      if (failures.length)
        throw new Error(failures.map(result => result.reason ?? 'channel_operation_failed').join(', '))
    })))
    unregister.push(scheduler.use({ id: 'supermesh:chat:flush', cron: '*/5 * * * * *' }, () => track(async () => {
      await chat.tickPassiveAll()
      await syncRunningFeishuProgressCards().catch(() => undefined)
      const flushed = [
        ...await chat.flushAll(signal),
        ...await bot.flushAll(signal),
      ]
      // 5 秒一轮的刷盘不能无声空转：同一行同一原因只记一次，转成别的失败或恢复送达时再记。
      const seen = new Set<string>()
      for (const outcome of flushed) {
        const key = `${outcome.channelId}:${outcome.id}`
        seen.add(key)
        if (outcome.ok) {
          chatFlushFailures.delete(key)
          continue
        }
        const reason = outcome.reason ?? 'channel_operation_failed'
        if (chatFlushFailures.get(key) === reason)
          continue
        chatFlushFailures.set(key, reason)
        console.warn(`[supermesh:chat:flush] ${key} -> ${reason}`)
      }
      for (const key of chatFlushFailures.keys()) {
        if (!seen.has(key))
          chatFlushFailures.delete(key)
      }
    })))
    dispose = close
    return close
  }
  catch (error) {
    await close()
    throw error
  }
}
