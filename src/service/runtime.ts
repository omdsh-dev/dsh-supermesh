import type { Context } from '@deepseek-ai/cordis'
import { getServerContext } from 'dsh-h3/utils'
import { pollDue, pollInterval } from '@/channel/_shared/poll'
import { github } from '@/channel/github/channel'
import { gitlab } from '@/channel/gitlab/channel'
import { db } from '@/database'
import { scheduler } from '@/runtime/scheduler'
import { server } from '@/server'
import { archive } from '@/service/archive'
import { chat } from '@/service/chat'
import { chatEnvironment } from '@/service/chat-environment'
import { devops } from '@/service/devops'
import { forge } from '@/service/forge'
import { inbox } from '@/service/inbox'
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

async function closeFinishedSupervisors(): Promise<void> {
  for (const supervisor of await db.supervisor.listActive()) {
    const tickets = await Promise.all((await db.supervisorTicket.listBySupervisor(supervisor.id)).map(link => db.ticket.findById(link.ticketId)))
    if (!tickets.length || tickets.some(ticket => !ticket || !['done', 'completed', 'cancelled'].includes(ticket.status)))
      continue
    // 手上还有没处理完的消息就先不收：那可能是等待中的协调任务，
    // 直接关掉会让整条跨项目链路静默停在这里。
    const pending = await db.inbox.listPending('supervisor', null)
    if (pending.some(message => message.supervisorId === supervisor.id))
      continue
    await db.supervisor.close(supervisor.id, new Date().toISOString())
    if (supervisor.sessionId) {
      await session.stop(supervisor.sessionId).catch(() => undefined)
      await archive.session(supervisor.sessionId)
    }
  }
}

async function activate(): Promise<() => Promise<void>> {
  const controller = new AbortController()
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
    if (controller.signal.aborted)
      return Promise.resolve()
    const task = Promise.resolve().then(action).finally(() => pending.delete(task))
    pending.add(task)
    return task
  }
  try {
    stops.push(() => devops.cleanup())
    stops.push(session.start(), worktree.start(), project.start(), inbox.start(), worker.start())
    await scheduler.ready()
    await session.workspace()
    if (await session.findOrchestrator())
      await session.create('orchestrator', {})
    await project.sync()
    restoreShell = await shell.start()
    stops.push(await chat.start(controller.signal))
    await worker.recover()
    await triggerRouting.reconcileClosed()
    unregister.push(scheduler.use({ id: 'supermesh:runtime', cron: '* * * * * *' }, () => track(async () => {
      await worker.rescue()
      await worker.reconcileBackground()
      await inbox.deliverAnswers()
      await inbox.deliver()
      await worker.reconcile()
      await forge.reconcile()
      await closeFinishedSupervisors()
      const active = getServerContext<Context>(server).agents.list()
      const entries = []
      for (const agent of active) {
        const identity = await session.resolve(agent.id)
        if (identity)
          entries.push({ agent, identity })
      }
      await chatEnvironment.reconcile(entries)
    })))
    unregister.push(scheduler.use({ id: 'supermesh:projects', cron: '*/5 * * * * *' }, () => track(async () => {
      await project.sync()
      await shell.refresh()
    })))
    // 采集间隔由设置（默认 60 秒）与 GitHub 的 x-poll-interval 共同决定；每次 tick 只做时间比较。
    let collectedGithubAt = 0
    let collectedGitlabAt = 0
    unregister.push(scheduler.use({ id: 'supermesh:github', cron: '*/10 * * * * *' }, () => track(async () => {
      const configured = (await setting.load()).collectIntervalSeconds
      if (!pollDue(collectedGithubAt, Math.max(configured, github.pollIntervalSeconds())))
        return
      const interval = pollInterval(configured, await github.pollInterval(controller.signal))
      if (!pollDue(collectedGithubAt, interval))
        return
      try {
        await project.sync()
        const collected = await github.harvest?.(controller.signal) ?? []
        const failures = collected.filter(result => !result.ok)
        if (failures.length)
          throw new Error(failures.map(result => result.reason ?? 'channel_operation_failed').join(', '))
      }
      finally {
        // 从这一轮结束算下一次到点：采集本身可能超过间隔，不能在结束后立刻再来一轮。
        collectedGithubAt = Date.now()
      }
    })))
    // 投递独立于采集：采集要遍历全部历史 PR，耗时可达数分钟；
    // 串在一起会让人的回答和确认排在采集之后，表现为「回复迟迟不出现」。
    unregister.push(scheduler.use({ id: 'supermesh:github:flush', cron: '*/10 * * * * *' }, () => track(async () => {
      const flushed = await github.flush(controller.signal)
      const failures = flushed.filter(result => !result.ok)
      if (failures.length)
        throw new Error(failures.map(result => result.reason ?? 'channel_operation_failed').join(', '))
    })))
    unregister.push(scheduler.use({ id: 'supermesh:gitlab', cron: '*/10 * * * * *' }, () => track(async () => {
      if (!pollDue(collectedGitlabAt, (await setting.load()).collectIntervalSeconds))
        return
      try {
        const collected = await gitlab.harvest?.(controller.signal) ?? []
        const failures = collected.filter(result => !result.ok)
        if (failures.length)
          throw new Error(failures.map(result => result.reason ?? 'channel_operation_failed').join(', '))
      }
      finally {
        collectedGitlabAt = Date.now()
      }
    })))
    unregister.push(scheduler.use({ id: 'supermesh:gitlab:flush', cron: '*/10 * * * * *' }, () => track(async () => {
      const flushed = await gitlab.flush(controller.signal)
      const failures = flushed.filter(result => !result.ok)
      if (failures.length)
        throw new Error(failures.map(result => result.reason ?? 'channel_operation_failed').join(', '))
    })))
    unregister.push(scheduler.use({ id: 'supermesh:chat:flush', cron: '*/5 * * * * *' }, () => track(async () => {
      await chat.tickPassiveAll()
      const flushed = await chat.flushAll(controller.signal)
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
