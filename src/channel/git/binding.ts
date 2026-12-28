import type { GitBindingPorts, GitChannelInstance, GitProvider, GitResource } from '@/channel/git/types'
import type { AnswerPort, CollectPort, DeliveryPort, IngestPort } from '@/service/courier.types'
import { record } from '@/channel/_shared/primitives'
import { db } from '@/database'

export function createGitBinding(provider: GitProvider, channel: GitChannelInstance): GitBindingPorts {
  const answerer: AnswerPort = {
    channel: provider.id,
    admin: row => provider.admin(row),
    scope: async thread => provider.source(provider.parse(thread.url!, await channel.site())),
  }
  const ingestor: IngestPort = {
    channel: provider.id,
    bots: async () => (await db.channelAccount.findByChannel(provider.id)).filter(account => account.role === 'bot'),
    actor: row => provider.actor(row),
    human: (row, bots) => provider.human(row, bots),
    body: row => provider.body(row),
    url: (row, sourceKind, thread) => provider.ingestUrl(row, sourceKind, thread),
    ref: row => provider.ref(row),
    at: (row, kind) => provider.at(row, kind),
    createdAt: row => provider.createdAt(row),
    mentioned: (body, bots) => provider.mentioned(body, bots),
    mentionedOthers: (body, bots) => provider.mentionedOthers(body, bots),
    ...(provider.onSubscribedTicket ? { onSubscribedTicket: ticket => provider.onSubscribedTicket!(ticket) } : {}),
  }
  const delivery: DeliveryPort<GitResource> = {
    channel: provider.id,
    detail: provider.detailErrors,
    parse: async value => provider.parse(value, await channel.site()),
    scope: target => provider.source(target),
    projectFor: (target, ticketProjectId) => channel.projectForRepository(provider.source(target), target.site, ticketProjectId),
    probe: (projectId, signal) => channel.probe(projectId, signal),
    comments: async (target, signal) => provider.deliveryComments
      ? provider.deliveryComments(channel, target, signal)
      : (await channel.pages(target.site, provider.commentsPath(target), signal)).rows,
    authorId: row => provider.authorId(row),
    body: row => provider.deliveryBody(row),
    post: async (target, body, signal, reply) => {
      if (reply && provider.postReply)
        return record(await provider.postReply(channel, target, body, reply, signal))
      return record(await channel.request(target.site, provider.commentsPath(target).split('?')[0]!, signal, 'POST', { body }))
    },
    commentUrl: (row, target) => provider.commentUrl(row, target),
    skipReasons: provider.skipReasons,
  }
  const collector: CollectPort = {
    channel: provider.id,
    detail: provider.detailErrors,
    status: true,
    scopes: project => channel.scopesOf(project),
    project: projectId => channel.project(projectId),
    probe: (projectId, scope, signal) => channel.probeRepository(projectId, scope, signal),
    collect: (context, signal) => channel.collectProject(context, signal),
    collectBranch: (projectId, branch, signal) => provider.collectBranchCi(channel, projectId, branch, signal),
    onFailure: (project, reason) => console.error(`[${provider.id}:collect] ${project.name} (${project.id}) -> ${reason}`),
  }
  return { delivery, collector, ingestor, answerer }
}
