/*
 * @title index
 * @swagger 2.0
 * @version 0.0.0
 */

import type * as Types from "./index.type";

/** @method get */
export async function getApiSupermeshProject(config?: RequestInit) {
  const response = await fetch("/api/supermesh/project", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshProjectResponse>;
}

/** @method post */
export async function postApiSupermeshProject(body: Types.PostApiSupermeshProjectBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/project", {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshProjectResponse>;
}

/** @method post */
export async function postApiSupermeshProjectSync(config?: RequestInit) {
  const response = await fetch("/api/supermesh/project/sync", {
    method: "POST",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshProjectSyncResponse>;
}

/** @method delete */
export async function deleteApiSupermeshProjectId(paths: Types.DeleteApiSupermeshProjectidPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/project/${paths.id}`, {
    method: "DELETE",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.DeleteApiSupermeshProjectidResponse>;
}

/** @method patch */
export async function patchApiSupermeshProjectId(paths: Types.PatchApiSupermeshProjectidPath, body: Types.PatchApiSupermeshProjectidBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/project/${paths.id}`, {
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PatchApiSupermeshProjectidResponse>;
}

/** @method put */
export async function putApiSupermeshProjectIdSession(paths: Types.PutApiSupermeshProjectidSessionPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/project/${paths.id}/session`, {
    method: "PUT",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PutApiSupermeshProjectidSessionResponse>;
}

/** @method post */
export async function postApiSupermeshRepository(body: Types.PostApiSupermeshRepositoryBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/repository", {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshRepositoryResponse>;
}

/** @method delete */
export async function deleteApiSupermeshRepositoryId(paths: Types.DeleteApiSupermeshRepositoryidPath, query?: Types.DeleteApiSupermeshRepositoryidQuery, config?: RequestInit) {
  const querystr = new URLSearchParams(Object.entries(query || {}));
  const response = await fetch(`/api/supermesh/repository/${paths.id}?${querystr}`, {
    method: "DELETE",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.DeleteApiSupermeshRepositoryidResponse>;
}

/** @method patch */
export async function patchApiSupermeshRepositoryId(paths: Types.PatchApiSupermeshRepositoryidPath, body: Types.PatchApiSupermeshRepositoryidBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/repository/${paths.id}`, {
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PatchApiSupermeshRepositoryidResponse>;
}

/** @method get */
export async function getApiSupermeshTicket(query?: Types.GetApiSupermeshTicketQuery, config?: RequestInit) {
  const querystr = new URLSearchParams(Object.entries(query || {}));
  const response = await fetch(`/api/supermesh/ticket?${querystr}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTicketResponse>;
}

/** @method get */
export async function getApiSupermeshTicketCount(query?: Types.GetApiSupermeshTicketCountQuery, config?: RequestInit) {
  const querystr = new URLSearchParams(Object.entries(query || {}));
  const response = await fetch(`/api/supermesh/ticket/count?${querystr}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTicketCountResponse>;
}

/** @method get */
export async function getApiSupermeshTicketCurrent(config?: RequestInit) {
  const response = await fetch("/api/supermesh/ticket/current", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTicketCurrentResponse>;
}

/** @method get */
export async function getApiSupermeshTicketId(paths: Types.GetApiSupermeshTicketidPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTicketidResponse>;
}

/** @method patch */
export async function patchApiSupermeshTicketId(paths: Types.PatchApiSupermeshTicketidPath, body: Types.PatchApiSupermeshTicketidBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}`, {
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PatchApiSupermeshTicketidResponse>;
}

/** @method get */
export async function getApiSupermeshTicketIdResult(paths: Types.GetApiSupermeshTicketidResultPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}/result`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTicketidResultResponse>;
}

/** @method post */
export async function postApiSupermeshTicketIdExport(paths: Types.PostApiSupermeshTicketidExportPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}/export`, {
    method: "POST",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshTicketidExportResponse>;
}

/** @method post */
export async function postApiSupermeshTicketIdMerge(paths: Types.PostApiSupermeshTicketidMergePath, body: Types.PostApiSupermeshTicketidMergeBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}/merge`, {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshTicketidMergeResponse>;
}

/** @method post */
export async function postApiSupermeshTicketIdReject(paths: Types.PostApiSupermeshTicketidRejectPath, body: Types.PostApiSupermeshTicketidRejectBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}/reject`, {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshTicketidRejectResponse>;
}

/** @method post */
export async function postApiSupermeshTicketIdAccept(paths: Types.PostApiSupermeshTicketidAcceptPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}/accept`, {
    method: "POST",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshTicketidAcceptResponse>;
}

/** @method post */
export async function postApiSupermeshTicketIdTimeline(paths: Types.PostApiSupermeshTicketidTimelinePath, body: Types.PostApiSupermeshTicketidTimelineBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}/timeline`, {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshTicketidTimelineResponse>;
}

/** @method post */
export async function postApiSupermeshTicketIdAuthorization(paths: Types.PostApiSupermeshTicketidAuthorizationPath, body: Types.PostApiSupermeshTicketidAuthorizationBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}/authorization`, {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshTicketidAuthorizationResponse>;
}

/** @method post */
export async function postApiSupermeshTicketIdRetry(paths: Types.PostApiSupermeshTicketidRetryPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}/retry`, {
    method: "POST",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshTicketidRetryResponse>;
}

/** @method post */
export async function postApiSupermeshTicketIdUnsubscribe(paths: Types.PostApiSupermeshTicketidUnsubscribePath, body: Types.PostApiSupermeshTicketidUnsubscribeBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ticket/${paths.id}/unsubscribe`, {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshTicketidUnsubscribeResponse>;
}

/** @method get */
export async function getApiSupermeshAdministrator(config?: RequestInit) {
  const response = await fetch("/api/supermesh/administrator", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshAdministratorResponse>;
}

/** @method post */
export async function postApiSupermeshAskIdAnswer(paths: Types.PostApiSupermeshAskidAnswerPath, body: Types.PostApiSupermeshAskidAnswerBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/ask/${paths.id}/answer`, {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshAskidAnswerResponse>;
}

/** @method get */
export async function getApiSupermeshWorker(config?: RequestInit) {
  const response = await fetch("/api/supermesh/worker", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshWorkerResponse>;
}

/** @method get */
export async function getApiSupermeshScope(config?: RequestInit) {
  const response = await fetch("/api/supermesh/scope", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshScopeResponse>;
}

/** @method get */
export async function getApiSupermeshNode(config?: RequestInit) {
  const response = await fetch("/api/supermesh/node", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshNodeResponse>;
}

/** @method get */
export async function getApiSupermeshEdge(config?: RequestInit) {
  const response = await fetch("/api/supermesh/edge", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshEdgeResponse>;
}

/** @method get */
export async function getApiSupermeshGroup(config?: RequestInit) {
  const response = await fetch("/api/supermesh/group", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshGroupResponse>;
}

/** @method get */
export async function getApiSupermeshStatus(config?: RequestInit) {
  const response = await fetch("/api/supermesh/status", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshStatusResponse>;
}

/** @method get */
export async function getApiSupermeshMessage(config?: RequestInit) {
  const response = await fetch("/api/supermesh/message", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshMessageResponse>;
}

/** @method get */
export async function getApiSupermeshPending(config?: RequestInit) {
  const response = await fetch("/api/supermesh/pending", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshPendingResponse>;
}

/** @method get */
export async function getApiSupermeshDelivery(config?: RequestInit) {
  const response = await fetch("/api/supermesh/delivery", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshDeliveryResponse>;
}

/** @method get */
export async function getApiSupermeshDeliveryBlocked(config?: RequestInit) {
  const response = await fetch("/api/supermesh/delivery/blocked", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshDeliveryBlockedResponse>;
}

/** @method post */
export async function postApiSupermeshDeliveryAck(body: Types.PostApiSupermeshDeliveryAckBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/delivery/ack", {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshDeliveryAckResponse>;
}

/** @method get */
export async function getApiSupermeshThread(config?: RequestInit) {
  const response = await fetch("/api/supermesh/thread", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshThreadResponse>;
}

/** @method post */
export async function postApiSupermeshThreadUnsubscribe(body: Types.PostApiSupermeshThreadUnsubscribeBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/thread/unsubscribe", {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshThreadUnsubscribeResponse>;
}

/** @method get */
export async function getApiSupermeshTriggerDisposition(config?: RequestInit) {
  const response = await fetch("/api/supermesh/trigger/disposition", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTriggerDispositionResponse>;
}

/** @method get */
export async function getApiSupermeshTriggerStats(config?: RequestInit) {
  const response = await fetch("/api/supermesh/trigger/stats", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTriggerStatsResponse>;
}

/** @method get */
export async function getApiSupermeshTrigger(config?: RequestInit) {
  const response = await fetch("/api/supermesh/trigger", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTriggerResponse>;
}

/** @method post */
export async function postApiSupermeshTriggerReevaluate(body: Types.PostApiSupermeshTriggerReevaluateBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/trigger/reevaluate", {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshTriggerReevaluateResponse>;
}

/** @method get */
export async function getApiSupermeshTopic(query?: Types.GetApiSupermeshTopicQuery, config?: RequestInit) {
  const querystr = new URLSearchParams(Object.entries(query || {}));
  const response = await fetch(`/api/supermesh/topic?${querystr}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTopicResponse>;
}

/** @method get */
export async function getApiSupermeshTopicCount(query?: Types.GetApiSupermeshTopicCountQuery, config?: RequestInit) {
  const querystr = new URLSearchParams(Object.entries(query || {}));
  const response = await fetch(`/api/supermesh/topic/count?${querystr}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTopicCountResponse>;
}

/** @method get */
export async function getApiSupermeshTopicDetail(query?: Types.GetApiSupermeshTopicDetailQuery, config?: RequestInit) {
  const querystr = new URLSearchParams(Object.entries(query || {}));
  const response = await fetch(`/api/supermesh/topic/detail?${querystr}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshTopicDetailResponse>;
}

/** @method get */
export async function getApiSupermeshSubscription(config?: RequestInit) {
  const response = await fetch("/api/supermesh/subscription", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshSubscriptionResponse>;
}

/** @method get */
export async function getApiSupermeshProcessing(config?: RequestInit) {
  const response = await fetch("/api/supermesh/processing", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshProcessingResponse>;
}

/** @method post */
export async function postApiSupermeshProcessing(body: Types.PostApiSupermeshProcessingBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/processing", {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshProcessingResponse>;
}

/** @method get */
export async function getApiSupermeshChannel(config?: RequestInit) {
  const response = await fetch("/api/supermesh/channel", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshChannelResponse>;
}

/** @method post */
export async function postApiSupermeshChannel(body: Types.PostApiSupermeshChannelBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/channel", {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshChannelResponse>;
}

/** @method delete */
export async function deleteApiSupermeshChannelId(paths: Types.DeleteApiSupermeshChannelidPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/${paths.id}`, {
    method: "DELETE",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.DeleteApiSupermeshChannelidResponse>;
}

/** @method put */
export async function putApiSupermeshChannelIdConfiguration(paths: Types.PutApiSupermeshChannelidConfigurationPath, body: Types.PutApiSupermeshChannelidConfigurationBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/${paths.id}/configuration`, {
    headers: { "Content-Type": "application/json" },
    method: "PUT",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PutApiSupermeshChannelidConfigurationResponse>;
}

/** @method put */
export async function putApiSupermeshChannelIdAdministrators(paths: Types.PutApiSupermeshChannelidAdministratorsPath, body: Types.PutApiSupermeshChannelidAdministratorsBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/${paths.id}/administrators`, {
    headers: { "Content-Type": "application/json" },
    method: "PUT",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PutApiSupermeshChannelidAdministratorsResponse>;
}

/** @method delete */
export async function deleteApiSupermeshChannelIdCredential(paths: Types.DeleteApiSupermeshChannelidCredentialPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/${paths.id}/credential`, {
    method: "DELETE",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.DeleteApiSupermeshChannelidCredentialResponse>;
}

/** @method delete */
export async function deleteApiSupermeshChannelDsBotRoleBotId(paths: Types.DeleteApiSupermeshChannelDsBotRolebotIdPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/ds-bot/role/${paths.botId}`, {
    method: "DELETE",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.DeleteApiSupermeshChannelDsBotRolebotIdResponse>;
}

/** @method post */
export async function postApiSupermeshChannelIdAuthentication(paths: Types.PostApiSupermeshChannelidAuthenticationPath, body: Types.PostApiSupermeshChannelidAuthenticationBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/${paths.id}/authentication`, {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshChannelidAuthenticationResponse>;
}

/** @method delete */
export async function deleteApiSupermeshChannelIdAuthentication(paths: Types.DeleteApiSupermeshChannelidAuthenticationPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/${paths.id}/authentication`, {
    method: "DELETE",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.DeleteApiSupermeshChannelidAuthenticationResponse>;
}

/** @method get */
export async function getApiSupermeshChannelIdAuthenticationAuthenticationId(paths: Types.GetApiSupermeshChannelidAuthenticationauthenticationIdPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/${paths.id}/authentication/${paths.authenticationId}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshChannelidAuthenticationauthenticationIdResponse>;
}

/** @method post */
export async function postApiSupermeshChannelIdAccountImportHost(paths: Types.PostApiSupermeshChannelidAccountImportHostPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/${paths.id}/account/import-host`, {
    method: "POST",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshChannelidAccountImportHostResponse>;
}

/** @method delete */
export async function deleteApiSupermeshChannelIdAccountAccountId(paths: Types.DeleteApiSupermeshChannelidAccountaccountIdPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/${paths.id}/account/${paths.accountId}`, {
    method: "DELETE",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.DeleteApiSupermeshChannelidAccountaccountIdResponse>;
}

/** @method get */
export async function getApiSupermeshChannelIdDiagnostics(paths: Types.GetApiSupermeshChannelidDiagnosticsPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/channel/${paths.id}/diagnostics`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshChannelidDiagnosticsResponse>;
}

/** @method get */
export async function getApiSupermeshChatAdminBind(query?: Types.GetApiSupermeshChatAdminBindQuery, config?: RequestInit) {
  const querystr = new URLSearchParams(Object.entries(query || {}));
  const response = await fetch(`/api/supermesh/chat/admin-bind?${querystr}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshChatAdminBindResponse>;
}

/** @method post */
export async function postApiSupermeshChatAdminBind(body: Types.PostApiSupermeshChatAdminBindBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/chat/admin-bind", {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshChatAdminBindResponse>;
}

/** @method delete */
export async function deleteApiSupermeshChatAdminBindId(paths: Types.DeleteApiSupermeshChatAdminBindidPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/chat/admin-bind/${paths.id}`, {
    method: "DELETE",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.DeleteApiSupermeshChatAdminBindidResponse>;
}

/** @method get */
export async function getApiSupermeshChatMember(query?: Types.GetApiSupermeshChatMemberQuery, config?: RequestInit) {
  const querystr = new URLSearchParams(Object.entries(query || {}));
  const response = await fetch(`/api/supermesh/chat/member?${querystr}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshChatMemberResponse>;
}

/** @method get */
export async function getApiSupermeshChatRoom(query?: Types.GetApiSupermeshChatRoomQuery, config?: RequestInit) {
  const querystr = new URLSearchParams(Object.entries(query || {}));
  const response = await fetch(`/api/supermesh/chat/room?${querystr}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshChatRoomResponse>;
}

/** @method get */
export async function getApiSupermeshChatRoomChannelIdChatId(paths: Types.GetApiSupermeshChatRoomchannelIdchatIdPath, query?: Types.GetApiSupermeshChatRoomchannelIdchatIdQuery, config?: RequestInit) {
  const querystr = new URLSearchParams(Object.entries(query || {}));
  const response = await fetch(`/api/supermesh/chat/room/${paths.channelId}/${paths.chatId}?${querystr}`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshChatRoomchannelIdchatIdResponse>;
}

/** @method post */
export async function postApiSupermeshChatRoomChannelIdChatIdObserve(paths: Types.PostApiSupermeshChatRoomchannelIdchatIdObservePath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/chat/room/${paths.channelId}/${paths.chatId}/observe`, {
    method: "POST",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshChatRoomchannelIdchatIdObserveResponse>;
}

/** @method patch */
export async function patchApiSupermeshChatObserverCriteria(body: Types.PatchApiSupermeshChatObserverCriteriaBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/chat/observer/criteria", {
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PatchApiSupermeshChatObserverCriteriaResponse>;
}

/** @method get */
export async function getApiSupermeshSetting(config?: RequestInit) {
  const response = await fetch("/api/supermesh/setting", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshSettingResponse>;
}

/** @method patch */
export async function patchApiSupermeshSetting(body: Types.PatchApiSupermeshSettingBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/setting", {
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PatchApiSupermeshSettingResponse>;
}

/** @method get */
export async function getApiSupermeshMainAgent(config?: RequestInit) {
  const response = await fetch("/api/supermesh/main-agent", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshMainAgentResponse>;
}

/** @method post */
export async function postApiSupermeshMainAgent(body: Types.PostApiSupermeshMainAgentBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/main-agent", {
    headers: { "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PostApiSupermeshMainAgentResponse>;
}

/** @method delete */
export async function deleteApiSupermeshMainAgentId(paths: Types.DeleteApiSupermeshMainAgentidPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/main-agent/${paths.id}`, {
    method: "DELETE",
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.DeleteApiSupermeshMainAgentidResponse>;
}

/** @method patch */
export async function patchApiSupermeshMainAgentId(paths: Types.PatchApiSupermeshMainAgentidPath, body: Types.PatchApiSupermeshMainAgentidBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/main-agent/${paths.id}`, {
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PatchApiSupermeshMainAgentidResponse>;
}

/** @method get */
export async function getApiSupermeshMainAgentIdMemory(paths: Types.GetApiSupermeshMainAgentidMemoryPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/main-agent/${paths.id}/memory`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshMainAgentidMemoryResponse>;
}

/** @method put */
export async function putApiSupermeshMainAgentIdMemory(paths: Types.PutApiSupermeshMainAgentidMemoryPath, body: Types.PutApiSupermeshMainAgentidMemoryBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/main-agent/${paths.id}/memory`, {
    headers: { "Content-Type": "application/json" },
    method: "PUT",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PutApiSupermeshMainAgentidMemoryResponse>;
}

/** @method get */
export async function getApiSupermeshAgentModel(config?: RequestInit) {
  const response = await fetch("/api/supermesh/agent/model", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshAgentModelResponse>;
}

/** @method patch */
export async function patchApiSupermeshAgentModel(body: Types.PatchApiSupermeshAgentModelBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/agent/model", {
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PatchApiSupermeshAgentModelResponse>;
}

/** @method get */
export async function getApiSupermeshAgentModelCatalog(config?: RequestInit) {
  const response = await fetch("/api/supermesh/agent/model/catalog", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshAgentModelCatalogResponse>;
}

/** @method get */
export async function getApiSupermeshAgentPreset(config?: RequestInit) {
  const response = await fetch("/api/supermesh/agent/preset", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshAgentPresetResponse>;
}

/** @method patch */
export async function patchApiSupermeshAgentPreset(body: Types.PatchApiSupermeshAgentPresetBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/agent/preset", {
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PatchApiSupermeshAgentPresetResponse>;
}

/** @method put */
export async function putApiSupermeshSessionOrchestrator(body: Types.PutApiSupermeshSessionOrchestratorBody, config?: RequestInit) {
  const response = await fetch("/api/supermesh/session/orchestrator", {
    headers: { "Content-Type": "application/json" },
    method: "PUT",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PutApiSupermeshSessionOrchestratorResponse>;
}

/** @method get */
export async function getApiSupermeshSessionRole(config?: RequestInit) {
  const response = await fetch("/api/supermesh/session/role", {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshSessionRoleResponse>;
}

/** @method get */
export async function getApiSupermeshSessionIdContext(paths: Types.GetApiSupermeshSessionidContextPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/session/${paths.id}/context`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshSessionidContextResponse>;
}

/** @method get */
export async function getApiSupermeshSessionIdMailbox(paths: Types.GetApiSupermeshSessionidMailboxPath, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/session/${paths.id}/mailbox`, {
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.GetApiSupermeshSessionidMailboxResponse>;
}

/** @method patch */
export async function patchApiSupermeshSessionIdMailboxMessageId(paths: Types.PatchApiSupermeshSessionidMailboxmessageIdPath, body: Types.PatchApiSupermeshSessionidMailboxmessageIdBody, config?: RequestInit) {
  const response = await fetch(`/api/supermesh/session/${paths.id}/mailbox/${paths.messageId}`, {
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
    body: JSON.stringify(body),
    ...config,
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 200) || response.statusText}`);
  return response.json() as Promise<Types.PatchApiSupermeshSessionidMailboxmessageIdResponse>;
}
