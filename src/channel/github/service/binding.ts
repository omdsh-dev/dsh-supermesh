import type { GitHubChannel } from '@/channel/github/channel'
import type { Resource } from '@/channel/github/service/resource.types'
import type { AnswerPort, CollectPort, DeliveryPort, IngestPort } from '@/service/courier.types'
import { githubMentioned } from '@/channel/_shared/mention'
import { identity, record, text, timestamp } from '@/channel/_shared/primitives'
import { GhError } from '@/channel/github/runner'
import { ci } from '@/channel/github/service/ci'
import { resource } from '@/channel/github/service/resource'
import { db } from '@/database'
import { administrator } from '@/service/administrator'
import { authorization } from '@/service/authorization'
import { defineService } from '@/utils/service'

export const binding = defineService({
  of(channel: GitHubChannel): { delivery: DeliveryPort<Resource>, collector: CollectPort, ingestor: IngestPort, answerer: AnswerPort } {
    const answerer: AnswerPort = {
      channel: 'github',
      admin: async (row) => {
        const author = record(row.user)
        const login = text(author.login)
        const accounts = await db.channelAccount.findByChannel('github')
        if (author.type !== 'User' || login.endsWith('[bot]') || accounts.some(account => account.role === 'bot' && account.name.toLowerCase() === login.toLowerCase()))
          return false
        return administrator.isAdministrator('github', login)
      },
      scope: async thread => resource.parse(thread.url!).repository,
    }
    const ingestor: IngestPort = {
      channel: 'github',
      bots: async () => (await db.channelAccount.findByChannel('github')).filter(account => account.role === 'bot'),
      actor: row => text(record(row.user).login),
      human: (row, bots) => {
        const author = record(row.user)
        const name = text(author.login)
        return author.type !== 'Bot' && !name.endsWith('[bot]') && !bots.some(bot => bot.name.toLowerCase() === name.toLowerCase())
      },
      body: row => typeof row.body === 'string' ? row.body : typeof row.state === 'string' ? row.state : '',
      url: row => text(row.html_url),
      ref: row => row.head ? text(record(row.head).ref) : null,
      at: (row, kind) => kind === 'close' ? timestamp(row.closed_at ?? row.updated_at ?? row.created_at) : timestamp(row.created_at ?? row.submitted_at),
      createdAt: row => timestamp(row.created_at ?? row.submitted_at),
      mentioned: githubMentioned,
      // 票停在 review（Worker 已报 ready）时，PR 上又来新的真人意见，必须重新派工，
      // 否则意见进了收件箱却没有 Worker 去改，PR 永远停在旧提交（flow.md 8.2）。
      onSubscribedTicket: async (ticket) => {
        if (ticket.status !== 'review' || ticket.paused)
          return
        const decision = await authorization.recheck(ticket.id)
        if (!decision.allowed) {
          await authorization.notifyDenied(ticket.id, decision)
          return
        }
        await db.worker.queue(ticket.id, ticket.projectId, undefined, false, 'human').catch(() => undefined)
      },
    }
    const delivery: DeliveryPort<Resource> = {
      channel: 'github',
      detail: false,
      parse: async value => resource.parse(value),
      scope: target => target.repository,
      projectFor: target => channel.projectForRepository(target.repository),
      probe: (projectId, signal) => channel.probe(projectId, signal),
      comments: (target, signal) => channel.pages(`repos/${target.repository}/issues/${target.number}/comments`, signal),
      authorId: row => record(row.user).id != null ? identity(record(row.user).id) : null,
      body: row => typeof row.body === 'string' ? row.body : '',
      post: async (target, body, signal) => record(await channel.request(`repos/${target.repository}/issues/${target.number}/comments`, signal, 'POST', { body })),
      commentUrl: (row, target) => {
        const url = text(row.html_url)
        const remote = resource.parse(url)
        if (remote.repository !== target.repository || remote.number !== target.number)
          throw new GhError('managed_comment_mismatch')
        return url
      },
      skipReasons: [],
    }
    const collector: CollectPort = {
      channel: 'github',
      detail: false,
      status: true,
      scope: async project => resource.of(project.remoteUrl),
      project: projectId => channel.project(projectId),
      probe: (projectId, signal) => channel.probe(projectId, signal),
      collect: (context, signal) => channel.collectProject(context, signal),
      collectBranch: (projectId, branch, signal) => ci.branch(channel, projectId, branch, signal),
      onFailure: (project, reason) => console.error(`[github:collect] ${project.name} ${project.remoteUrl} -> ${reason}`),
    }
    return { delivery, collector, ingestor, answerer }
  },
})
