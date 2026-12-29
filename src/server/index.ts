/// <reference types="node" />
import type { PeerAdmission } from '@deepseek-ai/dsh-client-connection'
import type { H3Event } from 'h3'
import { defineWebServer } from 'dsh-h3'
import { getServerOptions } from 'dsh-h3/utils'
import { defineHandler, HTTPError } from 'h3'
import administratorGet from '@/server/routes/administrator.get'
import agentModelCatalogGet from '@/server/routes/agent.model.catalog.get'
import agentModelGet from '@/server/routes/agent.model.get'
import agentModelPatch from '@/server/routes/agent.model.patch'
import agentPresetGet from '@/server/routes/agent.preset.get'
import agentPresetPatch from '@/server/routes/agent.preset.patch'
import askAnswerPost from '@/server/routes/ask.[id].answer.post'
import channelAccountDelete from '@/server/routes/channel.[id].account.[accountId].delete'
import channelAccountImportHostPost from '@/server/routes/channel.[id].account.import-host.post'
import channelAdministratorsPut from '@/server/routes/channel.[id].administrators.put'
import channelAuthenticationGet from '@/server/routes/channel.[id].authentication.[authenticationId].get'
import channelAuthenticationDelete from '@/server/routes/channel.[id].authentication.delete'
import channelAuthenticationPost from '@/server/routes/channel.[id].authentication.post'
import channelConfigurationPut from '@/server/routes/channel.[id].configuration.put'
import channelCredentialDelete from '@/server/routes/channel.[id].credential.delete'
import channelDelete from '@/server/routes/channel.[id].delete'
import channelDiagnosticsGet from '@/server/routes/channel.[id].diagnostics.get'
import channelDsBotRoleDelete from '@/server/routes/channel.ds-bot.role.[botId].delete'
import channelGet from '@/server/routes/channel.get'
import channelPost from '@/server/routes/channel.post'
import chatAdminBindDelete from '@/server/routes/chat.admin-bind.[id].delete'
import chatAdminBindGet from '@/server/routes/chat.admin-bind.get'
import chatAdminBindPost from '@/server/routes/chat.admin-bind.post'
import chatMemberGet from '@/server/routes/chat.member.get'
import chatObserverCriteriaPatch from '@/server/routes/chat.observer.criteria.patch'
import chatRoomDetailGet from '@/server/routes/chat.room.[channelId].[chatId].get'
import chatRoomObservePost from '@/server/routes/chat.room.[channelId].[chatId].observe.post'
import chatRoomGet from '@/server/routes/chat.room.get'
import chatUploadGet from '@/server/routes/chat.upload.[channelId].[name].get'
import deliveryAckPost from '@/server/routes/delivery.ack.post'
import deliveryBlockedGet from '@/server/routes/delivery.blocked.get'
import deliveryGet from '@/server/routes/delivery.get'
import edgeGet from '@/server/routes/edge.get'
import groupGet from '@/server/routes/group.get'
import mainAgentDelete from '@/server/routes/main-agent.[id].delete'
import mainAgentMemoryGet from '@/server/routes/main-agent.[id].memory.get'
import mainAgentMemoryPut from '@/server/routes/main-agent.[id].memory.put'
import mainAgentPatch from '@/server/routes/main-agent.[id].patch'
import mainAgentGet from '@/server/routes/main-agent.get'
import mainAgentPost from '@/server/routes/main-agent.post'
import messageGet from '@/server/routes/message.get'
import nodeGet from '@/server/routes/node.get'
import pendingGet from '@/server/routes/pending.get'
import processingGet from '@/server/routes/processing.get'
import processingPost from '@/server/routes/processing.post'
import projectDelete from '@/server/routes/project.[id].delete'
import projectPatch from '@/server/routes/project.[id].patch'
import projectSessionPut from '@/server/routes/project.[id].session.put'
import projectGet from '@/server/routes/project.get'
import projectPost from '@/server/routes/project.post'
import projectSyncPost from '@/server/routes/project.sync.post'
import repositoryDelete from '@/server/routes/repository.[id].delete'
import repositoryPatch from '@/server/routes/repository.[id].patch'
import repositoryPost from '@/server/routes/repository.post'
import scopeGet from '@/server/routes/scope.get'
import sessionContextGet from '@/server/routes/session.[id].context.get'
import sessionMailboxPatch from '@/server/routes/session.[id].mailbox.[messageId].patch'
import sessionMailboxGet from '@/server/routes/session.[id].mailbox.get'
import sessionOrchestratorPut from '@/server/routes/session.orchestrator.put'
import sessionRoleGet from '@/server/routes/session.role.get'
import settingGet from '@/server/routes/setting.get'
import settingPatch from '@/server/routes/setting.patch'
import statusGet from '@/server/routes/status.get'
import subscriptionGet from '@/server/routes/subscription.get'
import threadGet from '@/server/routes/thread.get'
import threadUnsubscribePost from '@/server/routes/thread.unsubscribe.post'
import ticketAcceptPost from '@/server/routes/ticket.[id].accept.post'
import ticketArtifactGet from '@/server/routes/ticket.[id].artifact.[name].get'
import ticketAuthorizationPost from '@/server/routes/ticket.[id].authorization.post'
import ticketExportPost from '@/server/routes/ticket.[id].export.post'
import ticketGet from '@/server/routes/ticket.[id].get'
import ticketMediaGet from '@/server/routes/ticket.[id].media.[mediaId].get'
import ticketMergePost from '@/server/routes/ticket.[id].merge.post'
import ticketPatch from '@/server/routes/ticket.[id].patch'
import ticketRejectPost from '@/server/routes/ticket.[id].reject.post'
import ticketResultGet from '@/server/routes/ticket.[id].result.get'
import ticketRetryPost from '@/server/routes/ticket.[id].retry.post'
import ticketTimelinePost from '@/server/routes/ticket.[id].timeline.post'
import ticketUnsubscribePost from '@/server/routes/ticket.[id].unsubscribe.post'
import ticketCountGet from '@/server/routes/ticket.count.get'
import ticketCurrentGet from '@/server/routes/ticket.current.get'
import ticketsGet from '@/server/routes/ticket.get'
import topicCountGet from '@/server/routes/topic.count.get'
import topicDetailGet from '@/server/routes/topic.detail.get'
import topicGet from '@/server/routes/topic.get'
import triggerDispositionGet from '@/server/routes/trigger.disposition.get'
import triggerGet from '@/server/routes/trigger.get'
import triggerReevaluatePost from '@/server/routes/trigger.reevaluate.post'
import triggerStatsGet from '@/server/routes/trigger.stats.get'
import workerGet from '@/server/routes/worker.get'

export interface ServerOptions {
  admit: (event: H3Event) => PeerAdmission | Promise<PeerAdmission>
}

export const authorize = defineHandler(async (event) => {
  const options = getServerOptions<ServerOptions>(event)
  event.res.headers.set('cache-control', 'no-store')
  const admission = await options.admit(event)
  if ('rejection' in admission) {
    if (admission.rejection === 403)
      throw new HTTPError({ status: 403, message: 'origin_denied' })
    throw new HTTPError({ status: 401, message: 'owner_required' })
  }
  if (admission.peer.principal.kind !== 'owner')
    throw new HTTPError({ status: 401, message: 'owner_required' })
})

export const server = defineWebServer<ServerOptions>((app) => {
  app.use(authorize)
  app.use(ticketArtifactGet)
  app.use(ticketMediaGet)
  app.use(chatUploadGet)

  app.get('/api/supermesh/project', projectGet)
  app.post('/api/supermesh/project', projectPost)
  app.post('/api/supermesh/project/sync', projectSyncPost)
  app.patch('/api/supermesh/project/:id', projectPatch)
  app.delete('/api/supermesh/project/:id', projectDelete)
  app.put('/api/supermesh/project/:id/session', projectSessionPut)

  app.post('/api/supermesh/repository', repositoryPost)
  app.patch('/api/supermesh/repository/:id', repositoryPatch)
  app.delete('/api/supermesh/repository/:id', repositoryDelete)

  app.get('/api/supermesh/ticket', ticketsGet)
  app.get('/api/supermesh/ticket/count', ticketCountGet)
  app.get('/api/supermesh/ticket/current', ticketCurrentGet)
  app.get('/api/supermesh/ticket/:id', ticketGet)
  app.get('/api/supermesh/ticket/:id/result', ticketResultGet)
  app.post('/api/supermesh/ticket/:id/export', ticketExportPost)
  app.post('/api/supermesh/ticket/:id/merge', ticketMergePost)
  app.post('/api/supermesh/ticket/:id/reject', ticketRejectPost)
  app.post('/api/supermesh/ticket/:id/accept', ticketAcceptPost)
  app.post('/api/supermesh/ticket/:id/timeline', ticketTimelinePost)
  app.post('/api/supermesh/ticket/:id/authorization', ticketAuthorizationPost)
  app.post('/api/supermesh/ticket/:id/retry', ticketRetryPost)
  app.post('/api/supermesh/ticket/:id/unsubscribe', ticketUnsubscribePost)
  app.patch('/api/supermesh/ticket/:id', ticketPatch)

  app.get('/api/supermesh/administrator', administratorGet)
  app.post('/api/supermesh/ask/:id/answer', askAnswerPost)

  app.get('/api/supermesh/worker', workerGet)
  app.get('/api/supermesh/scope', scopeGet)
  app.get('/api/supermesh/node', nodeGet)
  app.get('/api/supermesh/edge', edgeGet)
  app.get('/api/supermesh/group', groupGet)
  app.get('/api/supermesh/status', statusGet)
  app.get('/api/supermesh/message', messageGet)
  app.get('/api/supermesh/pending', pendingGet)
  app.get('/api/supermesh/delivery', deliveryGet)
  app.get('/api/supermesh/delivery/blocked', deliveryBlockedGet)
  app.post('/api/supermesh/delivery/ack', deliveryAckPost)
  app.get('/api/supermesh/thread', threadGet)
  app.post('/api/supermesh/thread/unsubscribe', threadUnsubscribePost)
  app.get('/api/supermesh/trigger/disposition', triggerDispositionGet)
  app.get('/api/supermesh/trigger/stats', triggerStatsGet)
  app.get('/api/supermesh/trigger', triggerGet)
  app.post('/api/supermesh/trigger/reevaluate', triggerReevaluatePost)
  app.get('/api/supermesh/topic', topicGet)
  app.get('/api/supermesh/topic/count', topicCountGet)
  app.get('/api/supermesh/topic/detail', topicDetailGet)
  app.get('/api/supermesh/subscription', subscriptionGet)
  app.get('/api/supermesh/processing', processingGet)
  app.post('/api/supermesh/processing', processingPost)

  app.get('/api/supermesh/channel', channelGet)
  app.post('/api/supermesh/channel', channelPost)
  app.delete('/api/supermesh/channel/:id', channelDelete)
  app.put('/api/supermesh/channel/:id/configuration', channelConfigurationPut)
  app.put('/api/supermesh/channel/:id/administrators', channelAdministratorsPut)
  app.delete('/api/supermesh/channel/:id/credential', channelCredentialDelete)
  app.delete('/api/supermesh/channel/ds-bot/role/:botId', channelDsBotRoleDelete)
  app.post('/api/supermesh/channel/:id/authentication', channelAuthenticationPost)
  app.delete('/api/supermesh/channel/:id/authentication', channelAuthenticationDelete)
  app.get('/api/supermesh/channel/:id/authentication/:authenticationId', channelAuthenticationGet)
  app.post('/api/supermesh/channel/:id/account/import-host', channelAccountImportHostPost)
  app.delete('/api/supermesh/channel/:id/account/:accountId', channelAccountDelete)
  app.get('/api/supermesh/channel/:id/diagnostics', channelDiagnosticsGet)

  app.get('/api/supermesh/chat/admin-bind', chatAdminBindGet)
  app.post('/api/supermesh/chat/admin-bind', chatAdminBindPost)
  app.delete('/api/supermesh/chat/admin-bind/:id', chatAdminBindDelete)
  app.get('/api/supermesh/chat/member', chatMemberGet)
  app.get('/api/supermesh/chat/room', chatRoomGet)
  app.get('/api/supermesh/chat/room/:channelId/:chatId', chatRoomDetailGet)
  app.post('/api/supermesh/chat/room/:channelId/:chatId/observe', chatRoomObservePost)
  app.patch('/api/supermesh/chat/observer/criteria', chatObserverCriteriaPatch)

  app.get('/api/supermesh/setting', settingGet)
  app.patch('/api/supermesh/setting', settingPatch)
  app.get('/api/supermesh/main-agent', mainAgentGet)
  app.post('/api/supermesh/main-agent', mainAgentPost)
  app.patch('/api/supermesh/main-agent/:id', mainAgentPatch)
  app.delete('/api/supermesh/main-agent/:id', mainAgentDelete)
  app.get('/api/supermesh/main-agent/:id/memory', mainAgentMemoryGet)
  app.put('/api/supermesh/main-agent/:id/memory', mainAgentMemoryPut)
  app.get('/api/supermesh/agent/model', agentModelGet)
  app.patch('/api/supermesh/agent/model', agentModelPatch)
  app.get('/api/supermesh/agent/model/catalog', agentModelCatalogGet)
  app.get('/api/supermesh/agent/preset', agentPresetGet)
  app.patch('/api/supermesh/agent/preset', agentPresetPatch)

  app.put('/api/supermesh/session/orchestrator', sessionOrchestratorPut)
  app.get('/api/supermesh/session/role', sessionRoleGet)
  app.get('/api/supermesh/session/:id/context', sessionContextGet)
  app.get('/api/supermesh/session/:id/mailbox', sessionMailboxGet)
  app.patch('/api/supermesh/session/:id/mailbox/:messageId', sessionMailboxPatch)
})
