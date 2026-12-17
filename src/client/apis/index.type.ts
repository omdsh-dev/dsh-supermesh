export type GetApiSupermeshProjectResponse = { session: { sessionId: null | string; status: "queued" | "running" | "idle" | "background" | "not_created" }; id: string; name: string; enabled: number; createdAt: string; updatedAt: string; workspaceId: string; directory: string; remoteUrl: null | string; orchestratorSessionId: null | string; available?: undefined | false | true; collection: null | { ok: false | true; reasons: string[]; collectedAt: string } }[];
export type PostApiSupermeshProjectResponse = { id: string; name: string; enabled: number; createdAt: string; updatedAt: string; workspaceId: string; directory: string; remoteUrl: null | string; orchestratorSessionId: null | string }[];
export type PatchApiSupermeshProjectidResponse = { id: string; name: string; enabled: number; createdAt: string; updatedAt: string; workspaceId: string; directory: string; remoteUrl: null | string; orchestratorSessionId: null | string };
export type PutApiSupermeshProjectidSessionResponse = { sessionId: string };
export type PostApiSupermeshRepositoryResponse = { project: { id: string; name: string; enabled: number; createdAt: string; updatedAt: string; workspaceId: string; directory: string; remoteUrl: null | string; orchestratorSessionId: null | string }; workspaceId: string };
export type GetApiSupermeshTicketResponse = {
  data: {
    channelName: null | string;
    projectName: null | string;
    activeSessionId: null | string;
    activeSessionStatus: null | string;
    latestWorkerId: null | string;
    latestWorkerEndedAt: null | string;
    stage: "cancelled" | "queued" | "running" | "review" | "ended" | "needs_human";
    latestTriggerRef: null | string;
    latestTriggerKind: null | string;
    latestTriggerActor: null | string;
    latestTriggerUrl: null | string;
    latestThreadRef: null | string;
    latestThreadKind: null | string;
    queuePosition: null | number;
    queuePriority: null | "human" | "background";
    id: string;
    createdAt: string;
    channelId: string;
    updatedAt: string;
    status: "done" | "cancelled" | "queued" | "running" | "idle" | "review" | "completed";
    description: null | string;
    projectId: string;
    title: string;
    startedAt: null | string;
    endedAt: null | string;
    prUrl: null | string;
    prState: null | "closed" | "open" | "merged";
    ciState: null | "pending" | "running" | "passing" | "failing";
    paused: number;
    prepareError: null | string;
  }[];
  total: number;
  page: number;
  pageSize: number;
  queue: { running: number; capacity: number; maxWorkers: number; humanReservedSlots: number; queued: number; position: null | number; priority: null | "human" | "background"; humanRunning: number; backgroundRunning: number };
};
export type GetApiSupermeshTicketQueryPage = undefined | string;
export type GetApiSupermeshTicketQueryPageSize = undefined | string;
export type GetApiSupermeshTicketQueryQuery = undefined | string;
export type GetApiSupermeshTicketQueryChannel = undefined | string;
export type GetApiSupermeshTicketQueryProjectId = undefined | string;
export type GetApiSupermeshTicketQueryStatus = undefined | string;
export type GetApiSupermeshTicketQueryHasPrOnly = undefined | string;
export type GetApiSupermeshTicketCountResponse = { all: number; added: number; inProgress: number; completed: number; blocked: number };
export type GetApiSupermeshTicketCountQueryQuery = undefined | string;
export type GetApiSupermeshTicketCountQueryChannel = undefined | string;
export type GetApiSupermeshTicketCountQueryProjectId = undefined | string;
export type GetApiSupermeshTicketCountQueryHasPrOnly = undefined | string;
export type GetApiSupermeshTicketCurrentResponse = { prepareError: null | string; stage: "cancelled" | "queued" | "running" | "review" | "ended" | "needs_human"; id: string; createdAt: string; channelId: string; updatedAt: string; status: "done" | "cancelled" | "queued" | "running" | "idle" | "review" | "completed"; description: null | string; projectId: string; title: string; startedAt: null | string; endedAt: null | string; prUrl: null | string; prState: null | "closed" | "open" | "merged"; ciState: null | "pending" | "running" | "passing" | "failing"; paused: number }[];
export type GetApiSupermeshTicketidResponse = {
  ticket: { prepareError: null | string; id: string; createdAt: string; channelId: string; updatedAt: string; status: "done" | "cancelled" | "queued" | "running" | "idle" | "review" | "completed"; description: null | string; projectId: string; title: string; startedAt: null | string; endedAt: null | string; prUrl: null | string; prState: null | "closed" | "open" | "merged"; ciState: null | "pending" | "running" | "passing" | "failing"; paused: number };
  stage: "cancelled" | "queued" | "running" | "review" | "ended" | "needs_human";
  project: null | { id: string; name: string; enabled: number; createdAt: string; updatedAt: string; workspaceId: string; directory: string; remoteUrl: null | string; orchestratorSessionId: null | string };
  executions: { id: string; createdAt: string; status: "queued" | "running" | "ended"; title: null | string; ticketId: string; priority: "human" | "background"; startedAt: null | string; endedAt: null | string; endedReason: null | "failed" | "completed" | "stopped" | "restarted"; branch: null | string; worktree: null | string; reportState: null | "failed" | "progress" | "ready" | "dropped"; report: null | string; reportAt: null | string; backgroundUntil: null | string; recoveryNote: null | string }[];
  dependencies: { createdAt: string; kind: "depends" | "relates"; ticketId: string; relatedId: string }[];
  subscriptions: { createdAt: string; threadId: string; ticketId: string; relation: "context" | "source" | "followed" }[];
  topics: { issueState: null | "closed" | "open"; id: string; createdAt: string; channelId: string; updatedAt: string; kind: "issue" | "pull" | "chat" | "ci"; projectId: null | string; title: string; url: null | string; refId: string; triage: "pending" | "claimed" | "ignored"; triagedAt: null | string }[];
  contexts: { thread: { issueState: null | "closed" | "open"; id: string; createdAt: string; channelId: string; updatedAt: string; kind: "issue" | "pull" | "chat" | "ci"; projectId: null | string; title: string; url: null | string; refId: string; triage: "pending" | "claimed" | "ignored"; triagedAt: null | string }; triggers: ({ human: number; id: string; at: string; channelId: string; kind: "ci" | "comment" | "open" | "close" | "push"; ref: null | string; text: string; actorName: null | string; mentioned: number; url: null | string } & { threadId: string })[]; ticketId: string; threadId: string; createdAt: string }[];
  triggers: ({ human: number; id: string; at: string; channelId: string; kind: "ci" | "comment" | "open" | "close" | "push"; ref: null | string; text: string; actorName: null | string; mentioned: number; url: null | string } & { threadId: string })[];
  inbox: ({
    answer: null | string;
    id: string;
    createdAt: string;
    channelId: null | string;
    status: "pending" | "done" | "cancelled";
    kind: "trigger" | "ticket" | "ask" | "notice";
    deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
    seq: number;
    projectId: null | string;
    supervisorId: null | string;
    dedupeKey: null | string;
    targetType: null | "bot" | "group";
    targetId: null | string;
    title: null | string;
    message: string;
    doneAt: null | string;
    closedAt: null | string;
    closedReason: null | string;
    deliveryAttempts: number;
    deliveryError: null | string;
    nextRetryAt: null | string;
    deliveredAt: null | string;
    readAt: null | string;
    claimedAt: null | string;
    releasedAt: null | string;
    releaseReason: null | string;
    releasedTo: null | string;
    escalations: number;
    lastEscalatedAt: null | string;
    answeredAt: null | string;
    answerRelayedAt: null | string;
    triggerId: null | string;
    threadId: null | string;
    ticketId: null | string;
    workerId: null | string;
  } & { type: "user" | "supervisor" | "orchestrator" | "manager"; origin: "supervisor" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "supervisor" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" })[];
  authorizations: { id: string; createdAt: string; channelId: string; triggerId: null | string; threadId: null | string; ticketId: string; actorName: null | string; actorId: null | string; basis: "admin_mention" | "subscribed_follow" | "inferred" | "approval" | "self" | "manual"; scope: string; policyDigest: string; recheckedAt: null | string; recheckResult: null | string; recheckReason: null | string; revokedAt: null | string }[];
  followups: ({
    answer: null | string;
    id: string;
    createdAt: string;
    channelId: null | string;
    status: "pending" | "done" | "cancelled";
    kind: "trigger" | "ticket" | "ask" | "notice";
    deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
    seq: number;
    projectId: null | string;
    supervisorId: null | string;
    dedupeKey: null | string;
    targetType: null | "bot" | "group";
    targetId: null | string;
    title: null | string;
    message: string;
    doneAt: null | string;
    closedAt: null | string;
    closedReason: null | string;
    deliveryAttempts: number;
    deliveryError: null | string;
    nextRetryAt: null | string;
    deliveredAt: null | string;
    readAt: null | string;
    claimedAt: null | string;
    releasedAt: null | string;
    releaseReason: null | string;
    releasedTo: null | string;
    escalations: number;
    lastEscalatedAt: null | string;
    answeredAt: null | string;
    answerRelayedAt: null | string;
    triggerId: null | string;
    threadId: null | string;
    ticketId: null | string;
    workerId: null | string;
  } & { type: "user" | "supervisor" | "orchestrator" | "manager"; origin: "supervisor" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "supervisor" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" } & {
    followup: { relation: null | "context" | "source" | "followed"; state: "claimed" | "context" | "released" | "read" | "delivered" | "resolved" | "handed-back" | "returned"; read: false | true; claimed: false | true; owners: { ticketId: string; role: "manager"; read: false | true; claimed: false | true }[]; owner: null | { role: "orchestrator" | "manager"; ticketId: null | string }; ownerRole: null | "orchestrator" | "manager"; ownerTicketId: null | string; needsAction: false | true };
  })[];
  queue: { waitingForSlot: false | true; running: number; capacity: number; maxWorkers: number; humanReservedSlots: number; queued: number; position: null | number; priority: null | "human" | "background"; humanRunning: number; backgroundRunning: number };
};
export type PostApiSupermeshTicketidAuthorizationResponse = { authorizations: { id: string; createdAt: string; channelId: string; triggerId: null | string; threadId: null | string; ticketId: string; actorName: null | string; actorId: null | string; basis: "admin_mention" | "subscribed_follow" | "inferred" | "approval" | "self" | "manual"; scope: string; policyDigest: string; recheckedAt: null | string; recheckResult: null | string; recheckReason: null | string; revokedAt: null | string }[] };
export type PatchApiSupermeshTicketidResponse = undefined | { id: string; createdAt: string; channelId: string; updatedAt: string; status: "done" | "cancelled" | "queued" | "running" | "idle" | "review" | "completed"; description: null | string; projectId: string; title: string; startedAt: null | string; endedAt: null | string; prUrl: null | string; prState: null | "closed" | "open" | "merged"; ciState: null | "pending" | "running" | "passing" | "failing"; paused: number; prepareError: null | string };
export type GetApiSupermeshAdministratorResponse = { enabled: false | true; id: string; name: string; createdAt: string; channelId: string; identity: string }[];
export type PostApiSupermeshAdministratorMigrateResponse = { imported: string[]; skipped: string[]; channelId: string; legacyCount: number };
export type PostApiSupermeshAskidAnswerResponse = {
  answer: null | string;
  id: string;
  createdAt: string;
  channelId: null | string;
  status: "pending" | "done" | "cancelled";
  kind: "trigger" | "ticket" | "ask" | "notice";
  deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
  seq: number;
  projectId: null | string;
  supervisorId: null | string;
  dedupeKey: null | string;
  targetType: null | "bot" | "group";
  targetId: null | string;
  title: null | string;
  message: string;
  doneAt: null | string;
  closedAt: null | string;
  closedReason: null | string;
  deliveryAttempts: number;
  deliveryError: null | string;
  nextRetryAt: null | string;
  deliveredAt: null | string;
  readAt: null | string;
  claimedAt: null | string;
  releasedAt: null | string;
  releaseReason: null | string;
  releasedTo: null | string;
  escalations: number;
  lastEscalatedAt: null | string;
  answeredAt: null | string;
  answerRelayedAt: null | string;
  triggerId: null | string;
  threadId: null | string;
  ticketId: null | string;
  workerId: null | string;
} & { type: "user" | "supervisor" | "orchestrator" | "manager"; origin: "supervisor" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "supervisor" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" };
export type GetApiSupermeshWorkerResponse = { id: string; createdAt: string; status: "queued" | "running" | "ended"; title: null | string; ticketId: string; priority: "human" | "background"; startedAt: null | string; endedAt: null | string; endedReason: null | "failed" | "completed" | "stopped" | "restarted"; branch: null | string; worktree: null | string; reportState: null | "failed" | "progress" | "ready" | "dropped"; report: null | string; reportAt: null | string; backgroundUntil: null | string; recoveryNote: null | string }[];
export type GetApiSupermeshSupervisorResponse = { id: string; createdAt: string; status: "active" | "closed"; title: string; closedAt: null | string; sessionId: null | string; reason: string }[];
export type GetApiSupermeshScopeResponse = { createdAt: string; supervisorId: string; ticketId: string }[];
export type GetApiSupermeshNodeResponse = ({ id: string; kind: string; label: null | string; status: "queued" | "running" | "ended"; projectId: string; ticketId: string; sessionId: null | string } | { id: string; kind: string; label: string; status: string; projectId: null | string; ticketId: null | string; sessionId: null | string })[];
export type GetApiSupermeshEdgeResponse = { source: string; target: string; kind: string }[];
export type GetApiSupermeshGroupResponse = { id: string; label: string; sessionId: null | string; nodeIds: string[] }[];
export type GetApiSupermeshStatusResponse = { state: string; reason: null | string };
export type GetApiSupermeshMessageResponse = ({
  answer: null | string;
  id: string;
  createdAt: string;
  channelId: null | string;
  status: "pending" | "done" | "cancelled";
  kind: "trigger" | "ticket" | "ask" | "notice";
  deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
  seq: number;
  projectId: null | string;
  supervisorId: null | string;
  dedupeKey: null | string;
  targetType: null | "bot" | "group";
  targetId: null | string;
  title: null | string;
  message: string;
  doneAt: null | string;
  closedAt: null | string;
  closedReason: null | string;
  deliveryAttempts: number;
  deliveryError: null | string;
  nextRetryAt: null | string;
  deliveredAt: null | string;
  readAt: null | string;
  claimedAt: null | string;
  releasedAt: null | string;
  releaseReason: null | string;
  releasedTo: null | string;
  escalations: number;
  lastEscalatedAt: null | string;
  answeredAt: null | string;
  answerRelayedAt: null | string;
  triggerId: null | string;
  threadId: null | string;
  ticketId: null | string;
  workerId: null | string;
} & { type: "user" | "supervisor" | "orchestrator" | "manager"; origin: "supervisor" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "supervisor" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" })[];
export type GetApiSupermeshPendingResponse = {
  approval?: undefined | { askId: string; channelId: "ds-bot" | "feishu" | "qq" | "wechat"; threadId: string; triggerId: string; chatId?: undefined | string; question: string; title?: undefined | string; projectId?: undefined | string; summary?: undefined | string; status: "pending" | "approved" | "rejected"; decidedBy?: undefined | string; decidedOrigin?: undefined | "channel" | "web"; decidedAt?: undefined | string; remoteMessageId?: undefined | string; createdAt: string };
  answer: null | string;
  id: string;
  createdAt: string;
  channelId: null | string;
  status: "pending" | "done" | "cancelled";
  kind: "trigger" | "ticket" | "ask" | "notice";
  deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
  seq: number;
  projectId: null | string;
  supervisorId: null | string;
  dedupeKey: null | string;
  targetType: null | "bot" | "group";
  targetId: null | string;
  title: null | string;
  message: string;
  doneAt: null | string;
  closedAt: null | string;
  closedReason: null | string;
  deliveryAttempts: number;
  deliveryError: null | string;
  nextRetryAt: null | string;
  deliveredAt: null | string;
  readAt: null | string;
  claimedAt: null | string;
  releasedAt: null | string;
  releaseReason: null | string;
  releasedTo: null | string;
  escalations: number;
  lastEscalatedAt: null | string;
  answeredAt: null | string;
  answerRelayedAt: null | string;
  triggerId: null | string;
  threadId: null | string;
  ticketId: null | string;
  workerId: null | string;
  type: "user" | "supervisor" | "orchestrator" | "manager";
  origin: "supervisor" | "channel" | "worker" | "system" | "orchestrator" | "manager";
  answeredBy: null | "user" | "supervisor" | "worker" | "orchestrator" | "manager";
  replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention";
}[];
export type GetApiSupermeshDeliveryResponse = ({
  answer: null | string;
  id: string;
  createdAt: string;
  channelId: null | string;
  status: "pending" | "done" | "cancelled";
  kind: "trigger" | "ticket" | "ask" | "notice";
  deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
  seq: number;
  projectId: null | string;
  supervisorId: null | string;
  dedupeKey: null | string;
  targetType: null | "bot" | "group";
  targetId: null | string;
  title: null | string;
  message: string;
  doneAt: null | string;
  closedAt: null | string;
  closedReason: null | string;
  deliveryAttempts: number;
  deliveryError: null | string;
  nextRetryAt: null | string;
  deliveredAt: null | string;
  readAt: null | string;
  claimedAt: null | string;
  releasedAt: null | string;
  releaseReason: null | string;
  releasedTo: null | string;
  escalations: number;
  lastEscalatedAt: null | string;
  answeredAt: null | string;
  answerRelayedAt: null | string;
  triggerId: null | string;
  threadId: null | string;
  ticketId: null | string;
  workerId: null | string;
} & { type: "user" | "supervisor" | "orchestrator" | "manager"; origin: "supervisor" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "supervisor" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" } & { deliveryAcknowledged: false | true })[];
export type PostApiSupermeshDeliveryAckResponse = { acknowledged: number };
export type GetApiSupermeshThreadResponse = { id: string; createdAt: string; channelId: string; updatedAt: string; kind: "issue" | "pull" | "chat" | "ci"; projectId: null | string; title: string; url: null | string; refId: string; triage: "pending" | "claimed" | "ignored"; triagedAt: null | string }[];
export type GetApiSupermeshTriggerDispositionResponse = { triggerId: string; requeued: false | true; requeuedAt: null | string; fanout: { ticketId: string; role: "follow" | "revive" | "attach"; createdAt: string }[]; handbacks: { ticketId: string; reason: string; at: string }[]; dispositions: { id: string; triggerId: string; stage: string; outcome: string; reason: string; at: string; ticketId: null | string }[] }[];
export type GetApiSupermeshTriggerResponse = { contexts: { triggerId: string; threadId: string; relation: "primary" | "correlation" | "context"; createdAt: string; thread: { id: string; createdAt: string; channelId: string; updatedAt: string; kind: "issue" | "pull" | "chat" | "ci"; projectId: null | string; title: string; url: null | string; refId: string; triage: "pending" | "claimed" | "ignored"; triagedAt: null | string } }[]; human: number; id: string; at: string; channelId: string; kind: "ci" | "comment" | "open" | "close" | "push"; ref: null | string; text: string; actorName: null | string; mentioned: number; url: null | string; threadId: string }[];
export type GetApiSupermeshTopicResponse = {
  data: {
    latest: {
      id: string;
      channel: string;
      kind: "ci" | "comment" | "open" | "close" | "push";
      actor: string;
      human: false | true;
      mentioned: false | true;
      text: string;
      at: string;
      ref?: undefined | string;
      url?: undefined | string;
      thread: { id: string; kind: "issue" | "pull" | "chat" | "ci"; ref: string; title: string; triage: "pending" | "claimed" | "ignored"; project?: undefined | string; url?: undefined | string };
      tickets: string[];
      deliveries: { target: "user" | "supervisor" | "orchestrator" | "manager"; project?: undefined | string; ticketId?: undefined | string; status: "pending" | "done" | "stalled"; read: false | true; attempts?: undefined | number; error?: undefined | string }[];
      dispositions: { id: string; triggerId: string; stage: string; outcome: string; reason: string; at: string; ticketId: null | string }[];
      route: { requeued: false | true; requeuedAt: null | string; fanout: { ticketId: string; role: "follow" | "revive" | "attach"; createdAt: string }[]; handbacks: { ticketId: string; reason: string; at: string }[] };
    };
    events: {
      id: string;
      channel: string;
      kind: "ci" | "comment" | "open" | "close" | "push";
      actor: string;
      human: false | true;
      mentioned: false | true;
      text: string;
      at: string;
      ref?: undefined | string;
      url?: undefined | string;
      thread: { id: string; kind: "issue" | "pull" | "chat" | "ci"; ref: string; title: string; triage: "pending" | "claimed" | "ignored"; project?: undefined | string; url?: undefined | string };
      tickets: string[];
      deliveries: { target: "user" | "supervisor" | "orchestrator" | "manager"; project?: undefined | string; ticketId?: undefined | string; status: "pending" | "done" | "stalled"; read: false | true; attempts?: undefined | number; error?: undefined | string }[];
      dispositions: { id: string; triggerId: string; stage: string; outcome: string; reason: string; at: string; ticketId: null | string }[];
      route: { requeued: false | true; requeuedAt: null | string; fanout: { ticketId: string; role: "follow" | "revive" | "attach"; createdAt: string }[]; handbacks: { ticketId: string; reason: string; at: string }[] };
    }[];
  }[];
  total: number;
  page: number;
  pageSize: number;
};
export type GetApiSupermeshTopicQueryPage = undefined | string;
export type GetApiSupermeshTopicQueryPageSize = undefined | string;
export type GetApiSupermeshTopicQueryQuery = undefined | string;
export type GetApiSupermeshTopicQueryChannel = undefined | string;
export type GetApiSupermeshTopicQueryStatus = undefined | string;
export type GetApiSupermeshTopicQueryKind = undefined | string;
export type GetApiSupermeshTopicQueryMentionedOnly = undefined | string;
export type GetApiSupermeshTopicCountResponse = { all: number; pending: number; done: number; stalled: number; filtered: number };
export type GetApiSupermeshTopicCountQueryQuery = undefined | string;
export type GetApiSupermeshTopicCountQueryChannel = undefined | string;
export type GetApiSupermeshTopicCountQueryKind = undefined | string;
export type GetApiSupermeshTopicCountQueryMentionedOnly = undefined | string;
export type GetApiSupermeshSubscriptionResponse = { createdAt: string; threadId: string; ticketId: string; relation: "context" | "source" | "followed" }[];
export type GetApiSupermeshChannelResponse = {
  id: string;
  kind: "ds-bot" | "github" | "gitlab" | "feishu" | "qq" | "wechat";
  category: "chat" | "forge";
  name: string;
  host: null | string;
  enabled: false | true;
  createdAt: string;
  configured: false | true;
  supported: false | true;
  hasCredential: false | true;
  status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
  commitName: string;
  commitEmail: string;
  commitEmailSuggestion: string;
  providerId: string;
  lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
  accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
  capabilities?: undefined | ("thread" | "text" | "mention" | "quote" | "history" | "interactive_card" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "private_only")[];
  appId?: undefined | string;
  dsBotAvailable?: undefined | false | true;
  meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "workspace" | "override"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "matched" | "ambiguous" | "disabled" | "unregistered" | "unmatched" }[];
  chatConfig?:
    | undefined
    | {
        groupListenMode: "all" | "allowlist";
        groups: { chatId: string; name?: undefined | string; enabled?: undefined | false | true; directEnabled?: undefined | false | true; publicGroupChatEnabled?: undefined | false | true; passiveGroupEnabled?: undefined | false | true; passiveIntervalSeconds?: undefined | number; passiveMessageCount?: undefined | number; passiveTicketPolicy?: undefined | "require_approval" | "auto_create"; defaultProjectId?: undefined | string; observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] } }[];
        access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
        observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] } };
        chatPersona?: undefined | string;
        updatedAt?: undefined | string;
        directEnabled: false | true;
        publicGroupChatEnabled: false | true;
        passiveGroupEnabled: false | true;
        passiveIntervalSeconds: number;
        passiveMessageCount: number;
        passiveTicketPolicy: "require_approval" | "auto_create";
      };
  connectionStatus?: undefined | "error" | "disconnected" | "connecting" | "connected";
  connectionError?: undefined | null | string;
}[];
export type PutApiSupermeshChannelidConfigurationResponse = {
  channel: {
    id: string;
    kind: "ds-bot" | "github" | "gitlab" | "feishu" | "qq" | "wechat";
    category: "chat" | "forge";
    name: string;
    host: null | string;
    enabled: false | true;
    createdAt: string;
    configured: false | true;
    supported: false | true;
    hasCredential: false | true;
    status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
    commitName: string;
    commitEmail: string;
    commitEmailSuggestion: string;
    providerId: string;
    lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
    accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
    capabilities?: undefined | ("thread" | "text" | "mention" | "quote" | "history" | "interactive_card" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "private_only")[];
    appId?: undefined | string;
    dsBotAvailable?: undefined | false | true;
    meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "workspace" | "override"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "matched" | "ambiguous" | "disabled" | "unregistered" | "unmatched" }[];
    chatConfig?:
      | undefined
      | {
          groupListenMode: "all" | "allowlist";
          groups: { chatId: string; name?: undefined | string; enabled?: undefined | false | true; directEnabled?: undefined | false | true; publicGroupChatEnabled?: undefined | false | true; passiveGroupEnabled?: undefined | false | true; passiveIntervalSeconds?: undefined | number; passiveMessageCount?: undefined | number; passiveTicketPolicy?: undefined | "require_approval" | "auto_create"; defaultProjectId?: undefined | string; observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] } }[];
          access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
          observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] } };
          chatPersona?: undefined | string;
          updatedAt?: undefined | string;
          directEnabled: false | true;
          publicGroupChatEnabled: false | true;
          passiveGroupEnabled: false | true;
          passiveIntervalSeconds: number;
          passiveMessageCount: number;
          passiveTicketPolicy: "require_approval" | "auto_create";
        };
    connectionStatus?: undefined | "error" | "disconnected" | "connecting" | "connected";
    connectionError?: undefined | null | string;
  };
};
export type PutApiSupermeshChannelidAdministratorsResponse = { channelId: string; administrators: { enabled: false | true; id: string; name: string; createdAt: string; channelId: string; identity: string }[] };
export type DeleteApiSupermeshChannelidCredentialResponse = {
  channel: {
    id: string;
    kind: "ds-bot" | "github" | "gitlab" | "feishu" | "qq" | "wechat";
    category: "chat" | "forge";
    name: string;
    host: null | string;
    enabled: false | true;
    createdAt: string;
    configured: false | true;
    supported: false | true;
    hasCredential: false | true;
    status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
    commitName: string;
    commitEmail: string;
    commitEmailSuggestion: string;
    providerId: string;
    lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
    accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
    capabilities?: undefined | ("thread" | "text" | "mention" | "quote" | "history" | "interactive_card" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "private_only")[];
    appId?: undefined | string;
    dsBotAvailable?: undefined | false | true;
    meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "workspace" | "override"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "matched" | "ambiguous" | "disabled" | "unregistered" | "unmatched" }[];
    chatConfig?:
      | undefined
      | {
          groupListenMode: "all" | "allowlist";
          groups: { chatId: string; name?: undefined | string; enabled?: undefined | false | true; directEnabled?: undefined | false | true; publicGroupChatEnabled?: undefined | false | true; passiveGroupEnabled?: undefined | false | true; passiveIntervalSeconds?: undefined | number; passiveMessageCount?: undefined | number; passiveTicketPolicy?: undefined | "require_approval" | "auto_create"; defaultProjectId?: undefined | string; observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] } }[];
          access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
          observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] } };
          chatPersona?: undefined | string;
          updatedAt?: undefined | string;
          directEnabled: false | true;
          publicGroupChatEnabled: false | true;
          passiveGroupEnabled: false | true;
          passiveIntervalSeconds: number;
          passiveMessageCount: number;
          passiveTicketPolicy: "require_approval" | "auto_create";
        };
    connectionStatus?: undefined | "error" | "disconnected" | "connecting" | "connected";
    connectionError?: undefined | null | string;
  };
};
export type DeleteApiSupermeshChannelDsBotRolebotIdResponse = {
  channel: {
    id: string;
    kind: "ds-bot" | "github" | "gitlab" | "feishu" | "qq" | "wechat";
    category: "chat" | "forge";
    name: string;
    host: null | string;
    enabled: false | true;
    createdAt: string;
    configured: false | true;
    supported: false | true;
    hasCredential: false | true;
    status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
    commitName: string;
    commitEmail: string;
    commitEmailSuggestion: string;
    providerId: string;
    lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
    accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
    capabilities?: undefined | ("thread" | "text" | "mention" | "quote" | "history" | "interactive_card" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "private_only")[];
    appId?: undefined | string;
    dsBotAvailable?: undefined | false | true;
    meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "workspace" | "override"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "matched" | "ambiguous" | "disabled" | "unregistered" | "unmatched" }[];
    chatConfig?:
      | undefined
      | {
          groupListenMode: "all" | "allowlist";
          groups: { chatId: string; name?: undefined | string; enabled?: undefined | false | true; directEnabled?: undefined | false | true; publicGroupChatEnabled?: undefined | false | true; passiveGroupEnabled?: undefined | false | true; passiveIntervalSeconds?: undefined | number; passiveMessageCount?: undefined | number; passiveTicketPolicy?: undefined | "require_approval" | "auto_create"; defaultProjectId?: undefined | string; observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] } }[];
          access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
          observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] } };
          chatPersona?: undefined | string;
          updatedAt?: undefined | string;
          directEnabled: false | true;
          publicGroupChatEnabled: false | true;
          passiveGroupEnabled: false | true;
          passiveIntervalSeconds: number;
          passiveMessageCount: number;
          passiveTicketPolicy: "require_approval" | "auto_create";
        };
    connectionStatus?: undefined | "error" | "disconnected" | "connecting" | "connected";
    connectionError?: undefined | null | string;
  };
};
export type PostApiSupermeshChannelidAuthenticationResponse = { id: string; channelId: string; status: "pending" | "failed" | "succeeded"; output: string; verificationUri?: undefined | string; userCode?: undefined | string; qrCodeDataUrl?: undefined | string; qrUrl?: undefined | string; qrStatus?: undefined | "wait" | "scanned"; error?: undefined | string; account?: undefined | { login: string } };
export type GetApiSupermeshChannelidAuthenticationauthenticationIdResponse = { id: string; channelId: string; status: "pending" | "failed" | "succeeded"; output: string; verificationUri?: undefined | string; userCode?: undefined | string; qrCodeDataUrl?: undefined | string; qrUrl?: undefined | string; qrStatus?: undefined | "wait" | "scanned"; error?: undefined | string; account?: undefined | { login: string } };
export type GetApiSupermeshChatMemberResponse = { channelId: "ds-bot" | "feishu" | "qq" | "wechat"; members: { boundAccount?: undefined | string; senderId: string; senderName: string; scope: "group" | "direct"; chatId: string; chatTitle?: undefined | string; lastSeenAt: string; lastDroppedReason?: undefined | "user_denied" | "user_not_allowed" }[] };
export type GetApiSupermeshChatMemberQueryChannel = undefined | string;
export type GetApiSupermeshChatRoomResponse = {
  channels: { channelId: "ds-bot" | "feishu" | "qq" | "wechat"; name: string; enabled: false | true; connectionStatus: "error" | "disconnected" | "connecting" | "connected"; observerEnabled: false | true; budget: { used: number; limit: number; remaining: null | number; windowResetAt: null | string }; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] } }[];
  rooms: {
    channelId: "ds-bot" | "feishu" | "qq" | "wechat";
    chatId: string;
    scope: "group" | "direct";
    title: string;
    configured: false | true;
    listened: false | true;
    passiveGroupEnabled: false | true;
    passiveTicketPolicy: "require_approval" | "auto_create";
    defaultProjectId?: undefined | string;
    archivedCount: number;
    lastMessageAt?: undefined | string;
    lastMessagePreview?: undefined | string;
    lastSenderName?: undefined | string;
    live: {
      phase: "idle" | "buffered" | "disabled" | "evaluating" | "cooldown";
      evaluating?: undefined | { startedAt: string; messageCount: number; triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" };
      bufferedCount: number;
      firstBufferedAt?: undefined | string;
      lastBufferedAt?: undefined | string;
      readinessReason: "count" | "interval" | "force_count" | "force_wait" | "empty" | "below_threshold" | "quiet_debounce";
      nextEvaluateAt?: undefined | null | string;
      cooldownUntil?: undefined | null | string;
      lastRun?:
        | undefined
        | {
            id: string;
            channelId: "ds-bot" | "feishu" | "qq" | "wechat";
            chatId: string;
            chatTitle?: undefined | string;
            startedAt: string;
            finishedAt: string;
            durationMs: number;
            triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait";
            messageCount: number;
            fromMessageId?: undefined | string;
            toMessageId?: undefined | string;
            fromAt?: undefined | string;
            toAt?: undefined | string;
            model?: undefined | string;
            outcome: "error" | "ignore" | "notify" | "suppressed";
            verdict?: undefined | "ignore" | "notify";
            urgency?: undefined | "normal" | "urgent";
            suppressionReason?: undefined | string;
            title?: undefined | string;
            summary?: undefined | string;
            keyQuotes?: undefined | string[];
            reason: string;
            triggerId?: undefined | string;
            threadId?: undefined | string;
            error?: undefined | string;
          };
    };
  }[];
};
export type GetApiSupermeshChatRoomQueryChannel = undefined | string;
export type GetApiSupermeshChatRoomQueryScope = undefined | string;
export type GetApiSupermeshChatRoomQueryQuery = undefined | string;
export type GetApiSupermeshChatRoomchannelIdchatIdResponse = {
  room: {
    channelId: "ds-bot" | "feishu" | "qq" | "wechat";
    chatId: string;
    scope: "group" | "direct";
    title: string;
    configured: false | true;
    listened: false | true;
    passiveGroupEnabled: false | true;
    passiveTicketPolicy: "require_approval" | "auto_create";
    defaultProjectId?: undefined | string;
    archivedCount: number;
    lastMessageAt?: undefined | string;
    lastMessagePreview?: undefined | string;
    lastSenderName?: undefined | string;
    live: {
      phase: "idle" | "buffered" | "disabled" | "evaluating" | "cooldown";
      evaluating?: undefined | { startedAt: string; messageCount: number; triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" };
      bufferedCount: number;
      firstBufferedAt?: undefined | string;
      lastBufferedAt?: undefined | string;
      readinessReason: "count" | "interval" | "force_count" | "force_wait" | "empty" | "below_threshold" | "quiet_debounce";
      nextEvaluateAt?: undefined | null | string;
      cooldownUntil?: undefined | null | string;
      lastRun?:
        | undefined
        | {
            id: string;
            channelId: "ds-bot" | "feishu" | "qq" | "wechat";
            chatId: string;
            chatTitle?: undefined | string;
            startedAt: string;
            finishedAt: string;
            durationMs: number;
            triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait";
            messageCount: number;
            fromMessageId?: undefined | string;
            toMessageId?: undefined | string;
            fromAt?: undefined | string;
            toAt?: undefined | string;
            model?: undefined | string;
            outcome: "error" | "ignore" | "notify" | "suppressed";
            verdict?: undefined | "ignore" | "notify";
            urgency?: undefined | "normal" | "urgent";
            suppressionReason?: undefined | string;
            title?: undefined | string;
            summary?: undefined | string;
            keyQuotes?: undefined | string[];
            reason: string;
            triggerId?: undefined | string;
            threadId?: undefined | string;
            error?: undefined | string;
          };
    };
  };
  channel: { channelId: "ds-bot" | "feishu" | "qq" | "wechat"; name: string; enabled: false | true; connectionStatus: "error" | "disconnected" | "connecting" | "connected"; observerEnabled: false | true; budget: { used: number; limit: number; remaining: null | number; windowResetAt: null | string }; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] } };
  policy: { directEnabled: false | true; passiveGroupEnabled: false | true; passiveIntervalSeconds: number; passiveMessageCount: number; passiveTicketPolicy: "require_approval" | "auto_create"; defaultProjectId?: undefined | string; observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number } };
  rules: {
    channelCriteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] };
    groupCriteria: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] };
    effectiveCriteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] };
    inheritedFocusTopics: string[];
    ownFocusTopics: string[];
    inheritedIgnoreTopics: string[];
    ownIgnoreTopics: string[];
    changes: { id: string; channelId: "ds-bot" | "feishu" | "qq" | "wechat"; chatId?: undefined | string; scope: "channel" | "group"; actor: "human" | "orchestrator"; reason: string; at: string; before: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] }; after: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] } }[];
  };
  totalMessages: number;
  dismissedCount: number;
  messages: { messageId: string; senderId: string; senderName: string; isBot: false | true; text: string; createdAt: string; status: "bot" | "followed" | "direct" | "buffered" | "dismissed" | "notified" | "archived"; kind?: undefined | "approval" | "ask" | "notice"; imagePaths?: undefined | string[]; attachments?: undefined | { kind: "file" | "audio" | "video"; fileName?: undefined | string; mimeType?: undefined | string; size?: undefined | number; localPath?: undefined | string; error?: undefined | string }[]; replyToMessageId?: undefined | string; rootId?: undefined | string; dismissedReason?: undefined | string; runId?: undefined | string; runTitle?: undefined | string; triggerId?: undefined | string; threadId?: undefined | string }[];
  runs: {
    id: string;
    channelId: "ds-bot" | "feishu" | "qq" | "wechat";
    chatId: string;
    chatTitle?: undefined | string;
    startedAt: string;
    finishedAt: string;
    durationMs: number;
    triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait";
    messageCount: number;
    fromMessageId?: undefined | string;
    toMessageId?: undefined | string;
    fromAt?: undefined | string;
    toAt?: undefined | string;
    model?: undefined | string;
    outcome: "error" | "ignore" | "notify" | "suppressed";
    verdict?: undefined | "ignore" | "notify";
    urgency?: undefined | "normal" | "urgent";
    suppressionReason?: undefined | string;
    title?: undefined | string;
    summary?: undefined | string;
    keyQuotes?: undefined | string[];
    reason: string;
    triggerId?: undefined | string;
    threadId?: undefined | string;
    error?: undefined | string;
  }[];
};
export type GetApiSupermeshChatRoomchannelIdchatIdQueryQuery = undefined | string;
export type GetApiSupermeshChatRoomchannelIdchatIdQueryStatus = undefined | string;
export type GetApiSupermeshChatRoomchannelIdchatIdQueryIncludeDismissed = undefined | string;
export type PostApiSupermeshChatRoomchannelIdchatIdObserveResponse = {
  status: "ignored" | "error" | "suppressed" | "triggered" | "empty_buffer";
  run?:
    | undefined
    | {
        id: string;
        channelId: "ds-bot" | "feishu" | "qq" | "wechat";
        chatId: string;
        chatTitle?: undefined | string;
        startedAt: string;
        finishedAt: string;
        durationMs: number;
        triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait";
        messageCount: number;
        fromMessageId?: undefined | string;
        toMessageId?: undefined | string;
        fromAt?: undefined | string;
        toAt?: undefined | string;
        model?: undefined | string;
        outcome: "error" | "ignore" | "notify" | "suppressed";
        verdict?: undefined | "ignore" | "notify";
        urgency?: undefined | "normal" | "urgent";
        suppressionReason?: undefined | string;
        title?: undefined | string;
        summary?: undefined | string;
        keyQuotes?: undefined | string[];
        reason: string;
        triggerId?: undefined | string;
        threadId?: undefined | string;
        error?: undefined | string;
      };
  triggerId?: undefined | string;
  threadId?: undefined | string;
  reason?: undefined | string;
};
export type PatchApiSupermeshChatObserverCriteriaResponse = {
  change: { id: string; channelId: "ds-bot" | "feishu" | "qq" | "wechat"; chatId?: undefined | string; scope: "channel" | "group"; actor: "human" | "orchestrator"; reason: string; at: string; before: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] }; after: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] } };
  notes?: undefined | string[];
  channelId: "ds-bot" | "feishu" | "qq" | "wechat";
  name: string;
  channelEnabled: false | true;
  connectionStatus: "error" | "disconnected" | "connecting" | "connected";
  observerEnabled: false | true;
  budget: { used: number; limit: number; remaining: null | number; windowResetAt: null | string };
  criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] };
  groups: {
    chatId: string;
    name?: undefined | string;
    enabled: false | true;
    passiveGroupEnabled: false | true;
    defaultProjectId?: undefined | string;
    observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] };
    effectiveCriteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] };
    live?:
      | undefined
      | {
          phase: "idle" | "buffered" | "disabled" | "evaluating" | "cooldown";
          evaluating?: undefined | { startedAt: string; messageCount: number; triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" };
          bufferedCount: number;
          firstBufferedAt?: undefined | string;
          lastBufferedAt?: undefined | string;
          readinessReason: "count" | "interval" | "force_count" | "force_wait" | "empty" | "below_threshold" | "quiet_debounce";
          nextEvaluateAt?: undefined | null | string;
          cooldownUntil?: undefined | null | string;
          lastRun?:
            | undefined
            | {
                id: string;
                channelId: "ds-bot" | "feishu" | "qq" | "wechat";
                chatId: string;
                chatTitle?: undefined | string;
                startedAt: string;
                finishedAt: string;
                durationMs: number;
                triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait";
                messageCount: number;
                fromMessageId?: undefined | string;
                toMessageId?: undefined | string;
                fromAt?: undefined | string;
                toAt?: undefined | string;
                model?: undefined | string;
                outcome: "error" | "ignore" | "notify" | "suppressed";
                verdict?: undefined | "ignore" | "notify";
                urgency?: undefined | "normal" | "urgent";
                suppressionReason?: undefined | string;
                title?: undefined | string;
                summary?: undefined | string;
                keyQuotes?: undefined | string[];
                reason: string;
                triggerId?: undefined | string;
                threadId?: undefined | string;
                error?: undefined | string;
              };
        };
  }[];
  targetGroup?:
    | undefined
    | null
    | {
        chatId: string;
        name?: undefined | string;
        enabled: false | true;
        passiveGroupEnabled: false | true;
        defaultProjectId?: undefined | string;
        observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] };
        effectiveCriteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[] };
        live?:
          | undefined
          | {
              phase: "idle" | "buffered" | "disabled" | "evaluating" | "cooldown";
              evaluating?: undefined | { startedAt: string; messageCount: number; triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" };
              bufferedCount: number;
              firstBufferedAt?: undefined | string;
              lastBufferedAt?: undefined | string;
              readinessReason: "count" | "interval" | "force_count" | "force_wait" | "empty" | "below_threshold" | "quiet_debounce";
              nextEvaluateAt?: undefined | null | string;
              cooldownUntil?: undefined | null | string;
              lastRun?:
                | undefined
                | {
                    id: string;
                    channelId: "ds-bot" | "feishu" | "qq" | "wechat";
                    chatId: string;
                    chatTitle?: undefined | string;
                    startedAt: string;
                    finishedAt: string;
                    durationMs: number;
                    triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait";
                    messageCount: number;
                    fromMessageId?: undefined | string;
                    toMessageId?: undefined | string;
                    fromAt?: undefined | string;
                    toAt?: undefined | string;
                    model?: undefined | string;
                    outcome: "error" | "ignore" | "notify" | "suppressed";
                    verdict?: undefined | "ignore" | "notify";
                    urgency?: undefined | "normal" | "urgent";
                    suppressionReason?: undefined | string;
                    title?: undefined | string;
                    summary?: undefined | string;
                    keyQuotes?: undefined | string[];
                    reason: string;
                    triggerId?: undefined | string;
                    threadId?: undefined | string;
                    error?: undefined | string;
                  };
            };
      };
  recentRuns?:
    | undefined
    | {
        id: string;
        channelId: "ds-bot" | "feishu" | "qq" | "wechat";
        chatId: string;
        chatTitle?: undefined | string;
        startedAt: string;
        finishedAt: string;
        durationMs: number;
        triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait";
        messageCount: number;
        fromMessageId?: undefined | string;
        toMessageId?: undefined | string;
        fromAt?: undefined | string;
        toAt?: undefined | string;
        model?: undefined | string;
        outcome: "error" | "ignore" | "notify" | "suppressed";
        verdict?: undefined | "ignore" | "notify";
        urgency?: undefined | "normal" | "urgent";
        suppressionReason?: undefined | string;
        title?: undefined | string;
        summary?: undefined | string;
        keyQuotes?: undefined | string[];
        reason: string;
        triggerId?: undefined | string;
        threadId?: undefined | string;
        error?: undefined | string;
      }[];
  recentChanges: { id: string; channelId: "ds-bot" | "feishu" | "qq" | "wechat"; chatId?: undefined | string; scope: "channel" | "group"; actor: "human" | "orchestrator"; reason: string; at: string; before: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] }; after: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] } }[];
};
export type GetApiSupermeshSettingResponse = {
  models: { supervisor: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
  workerPreset: null | string;
  administrators: string[];
  inferred: "off" | "observe" | "auto";
  maxWorkers: number;
  humanReservedSlots: number;
  backgroundLimitMinutes: number;
  autoMerge: false | true;
  autoMergeMaxLines: number;
  autoArchiveWorkers: false | true;
  inboxPush: false | true;
  deliveryMaxAttempts: number;
  deliveryRetryCeilingSeconds: number;
  collectIntervalSeconds: number;
  updatedAt: string;
};
export type PatchApiSupermeshSettingResponse = {
  models: { supervisor: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
  workerPreset: null | string;
  administrators: string[];
  inferred: "off" | "observe" | "auto";
  maxWorkers: number;
  humanReservedSlots: number;
  backgroundLimitMinutes: number;
  autoMerge: false | true;
  autoMergeMaxLines: number;
  autoArchiveWorkers: false | true;
  inboxPush: false | true;
  deliveryMaxAttempts: number;
  deliveryRetryCeilingSeconds: number;
  collectIntervalSeconds: number;
  updatedAt: string;
};
export type GetApiSupermeshAgentModelResponse = { supervisor: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
export type PatchApiSupermeshAgentModelResponse = { supervisor: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
export type GetApiSupermeshAgentModelCatalogResponse = { default: { provider: string; model: string; reasoningEffort?: undefined | (string & { "__@BRAND@9979": "ReasoningEffortId" }) }; routableProviders: string[]; groups: { id: string; name: string; models: { id: string; name: string; description?: undefined | string; reasoning?: undefined | { efforts: { id: string; name: string; description?: undefined | string }[]; defaultEffort?: undefined | string }; badge?: undefined | { text: string | { en: string; [key: string]: string }; tone: "info" | "success" | "warning" | "neutral" } }[] }[]; failures: { id: string; name: string; message: string }[] };
export type GetApiSupermeshAgentPresetResponse = { selected: null | string; defaultId: null | string; presets: { id: string; isDefault: false | true; name?: undefined | string; description?: undefined | string; broken?: undefined | string }[] };
export type PatchApiSupermeshAgentPresetResponse = { selected: null | string };
export type PutApiSupermeshSessionOrchestratorResponse = { sessionId: string };
export type GetApiSupermeshSessionRoleResponse = { sessions: ({ sessionId: string; role: "orchestrator" } | { sessionId: string; role: "manager" } | { sessionId: string; role: "supervisor" } | { sessionId: string; role: "worker" })[] };
export type GetApiSupermeshSessionidContextResponse = { text: string; next_offset: null | number; sessionId: string; role: "supervisor" | "worker" | "orchestrator" | "manager"; pendingCount: number };
export type GetApiSupermeshSessionidMailboxResponse = {
  mailbox: null | {
    sessionId: string;
    role: "supervisor" | "orchestrator" | "manager";
    projects: { id: string; name: string; directory: string; remoteUrl: null | string; repository: null | string }[];
    pendingCount: number;
    messages: {
      followup?: undefined | { relation: null | "context" | "source" | "followed"; state: "claimed" | "context" | "released" | "read" | "delivered" | "resolved" | "handed-back" | "returned"; read: false | true; claimed: false | true; owners: { ticketId: string; role: "manager"; read: false | true; claimed: false | true }[]; owner: null | { role: "orchestrator" | "manager"; ticketId: null | string }; ownerRole: null | "orchestrator" | "manager"; ownerTicketId: null | string; needsAction: false | true };
      projectId: null | string;
      contexts?: undefined | { relation: string; via: "trigger" | "ticket"; thread: { id: string; channelId: string; kind: "issue" | "pull" | "chat" | "ci"; refId: string; title: string; url: null | string; triage: "pending" | "claimed" | "ignored"; projectId: null | string; repository: null | string; project: null | { id: string; name: string; enabled: false | true } } }[];
      thread?: undefined | { id: string; channelId: string; kind: "issue" | "pull" | "chat" | "ci"; refId: string; title: string; url: null | string; triage: "pending" | "claimed" | "ignored"; projectId: null | string; repository: null | string; project: null | { id: string; name: string; enabled: false | true } };
      trigger?:
        | undefined
        | {
            kind: string;
            actorName: null | string;
            human: false | true;
            mentioned: false | true;
            strength: "inferred" | "self" | "explicit";
            senderRole?: undefined | "admin" | "member";
            canDispatch?: undefined | false | true;
            scope?: undefined | "group" | "direct";
            round?: undefined | { mode: "direct" | "ordered"; startSeq: number; seat?: undefined | { index: number; total: number }; order: { id: string; name: string; self?: undefined | false | true; status?: undefined | string }[]; messages: { seq: number; speaker: string; text: string; isBot?: undefined | false | true; self?: undefined | false | true; createdAt?: undefined | string }[]; previousRound?: undefined | { from: number; to: number } };
            dispositions?: undefined | { id: string; triggerId: string; stage: string; outcome: string; reason: string; at: string; ticketId: null | string }[];
            route?: undefined | { requeued: false | true; requeuedAt: null | string; fanout: { ticketId: string; role: "follow" | "revive" | "attach"; createdAt: string }[]; handbacks: { ticketId: string; reason: string; at: string }[] };
          };
      authorization?: undefined | { state: "pending" | "denied" | "allowed"; basis: string; reason: null | string; recheckedAt?: undefined | string; policyDigest: string };
      answer: null | string;
      id: string;
      createdAt: string;
      channelId: null | string;
      status: "pending" | "done" | "cancelled";
      kind: "trigger" | "ticket" | "ask" | "notice";
      deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
      seq: number;
      supervisorId: null | string;
      dedupeKey: null | string;
      targetType: null | "bot" | "group";
      targetId: null | string;
      title: null | string;
      message: string;
      doneAt: null | string;
      closedAt: null | string;
      closedReason: null | string;
      deliveryAttempts: number;
      deliveryError: null | string;
      nextRetryAt: null | string;
      deliveredAt: null | string;
      readAt: null | string;
      claimedAt: null | string;
      releasedAt: null | string;
      releaseReason: null | string;
      releasedTo: null | string;
      escalations: number;
      lastEscalatedAt: null | string;
      answeredAt: null | string;
      answerRelayedAt: null | string;
      triggerId: null | string;
      threadId: null | string;
      ticketId: null | string;
      workerId: null | string;
      type: "user" | "supervisor" | "orchestrator" | "manager";
      origin: "supervisor" | "channel" | "worker" | "system" | "orchestrator" | "manager";
      answeredBy: null | "user" | "supervisor" | "worker" | "orchestrator" | "manager";
      replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention";
    }[];
  };
};
export type PatchApiSupermeshSessionidMailboxmessageIdResponse = { completed: number };

export interface PatchApiSupermeshProjectidBody {
  enabled: false | true;
}
export interface PostApiSupermeshRepositoryBody {
  remoteUrl: string;
  name?: undefined | string;
}
export interface PostApiSupermeshTicketidAuthorizationBody {
  confirm?: undefined | false | true;
}
export interface PatchApiSupermeshTicketidBody {
  paused?: undefined | false | true;
  status?: undefined | "cancelled";
  reason?: undefined | string;
}
export interface PostApiSupermeshAdministratorMigrateBody {
  channelId?: undefined | string;
  confirm?: undefined | false | true;
}
export interface PostApiSupermeshAskidAnswerBody {
  answer?: undefined | string;
  decision?: undefined | "approve" | "reject";
}
export interface PostApiSupermeshDeliveryAckBody {
  ids?: unknown;
}
export interface PutApiSupermeshChannelidConfigurationBody {
  host?: undefined | string;
  enabled?: undefined | false | true;
  commitName?: undefined | string;
  commitEmail?: undefined | string;
  token?: undefined | string;
  appId?: undefined | string;
  appSecret?: undefined | string;
  createMeshBot?: undefined | false | true;
  meshBotName?: undefined | string;
  chatConfig?:
    | undefined
    | ({
        updatedAt?: undefined | string;
        groups?: undefined | { chatId: string; name?: undefined | string; enabled?: undefined | false | true; directEnabled?: undefined | false | true; publicGroupChatEnabled?: undefined | false | true; passiveGroupEnabled?: undefined | false | true; passiveIntervalSeconds?: undefined | number; passiveMessageCount?: undefined | number; passiveTicketPolicy?: undefined | "require_approval" | "auto_create"; defaultProjectId?: undefined | string; observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] } }[];
        passiveIntervalSeconds?: undefined | number;
        passiveMessageCount?: undefined | number;
        directEnabled?: undefined | false | true;
        publicGroupChatEnabled?: undefined | false | true;
        passiveGroupEnabled?: undefined | false | true;
        passiveTicketPolicy?: undefined | "require_approval" | "auto_create";
        chatPersona?: undefined | string;
        groupListenMode?: undefined | "all" | "allowlist";
      } & { access?: undefined | { allowUsers?: undefined | string[]; denyUsers?: undefined | string[]; bindings?: undefined | { account: string; userIds: string[] }[] }; observer?: undefined | ({ enabled?: undefined | false | true; quietSeconds?: undefined | number; forceMessageCount?: undefined | number; forceWaitSeconds?: undefined | number; cooldownSeconds?: undefined | number; hourlyBudget?: undefined | number } & { criteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[] } }) });
}
export interface PutApiSupermeshChannelidAdministratorsBody {
  administrators?: undefined | string[];
}
export interface PostApiSupermeshChannelidAuthenticationBody {
  host?: undefined | string;
}
export interface PatchApiSupermeshChatObserverCriteriaBody {
  channelId?: undefined | "ds-bot" | "feishu" | "qq" | "wechat";
  threadId?: undefined | string;
  reason?: undefined | string;
  scope?: undefined | "channel" | "group";
  chatId?: undefined | string;
  instructions?: undefined | string;
  focusTopics?: undefined | string[];
  ignoreTopics?: undefined | string[];
  addFocusTopics?: undefined | string[];
  removeFocusTopics?: undefined | string[];
  replaceFocusTopics?: undefined | string[];
  addIgnoreTopics?: undefined | string[];
  removeIgnoreTopics?: undefined | string[];
  replaceIgnoreTopics?: undefined | string[];
}
export interface PatchApiSupermeshSettingBody {
  inferred?: undefined | "off" | "observe" | "auto";
  models?: undefined | { supervisor: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
  workerPreset?: undefined | null | string;
  administrators?: undefined | string[];
  maxWorkers?: undefined | number;
  humanReservedSlots?: undefined | number;
  backgroundLimitMinutes?: undefined | number;
  autoMerge?: undefined | false | true;
  autoMergeMaxLines?: undefined | number;
  autoArchiveWorkers?: undefined | false | true;
  inboxPush?: undefined | false | true;
  deliveryMaxAttempts?: undefined | number;
  deliveryRetryCeilingSeconds?: undefined | number;
  collectIntervalSeconds?: undefined | number;
}
export interface PatchApiSupermeshAgentModelBody {
  role: "supervisor" | "worker" | "orchestrator" | "manager" | "observer";
  provider: string;
  model: string;
  reasoningEffort?: undefined | string;
}
export interface PatchApiSupermeshAgentPresetBody {
  preset: null | string;
}
export interface PatchApiSupermeshSessionidMailboxmessageIdBody {
  status: "done";
}
export interface PatchApiSupermeshProjectidPath {
  id: string;
}
export interface PutApiSupermeshProjectidSessionPath {
  id: string;
}
export interface GetApiSupermeshTicketQuery {
  page?: GetApiSupermeshTicketQueryPage;
  pageSize?: GetApiSupermeshTicketQueryPageSize;
  query?: GetApiSupermeshTicketQueryQuery;
  channel?: GetApiSupermeshTicketQueryChannel;
  projectId?: GetApiSupermeshTicketQueryProjectId;
  status?: GetApiSupermeshTicketQueryStatus;
  hasPrOnly?: GetApiSupermeshTicketQueryHasPrOnly;
}
export interface GetApiSupermeshTicketCountQuery {
  query?: GetApiSupermeshTicketCountQueryQuery;
  channel?: GetApiSupermeshTicketCountQueryChannel;
  projectId?: GetApiSupermeshTicketCountQueryProjectId;
  hasPrOnly?: GetApiSupermeshTicketCountQueryHasPrOnly;
}
export interface GetApiSupermeshTicketidPath {
  id: string;
}
export interface PatchApiSupermeshTicketidPath {
  id: string;
}
export interface PostApiSupermeshTicketidAuthorizationPath {
  id: string;
}
export interface PostApiSupermeshAskidAnswerPath {
  id: string;
}
export interface GetApiSupermeshTopicQuery {
  page?: GetApiSupermeshTopicQueryPage;
  pageSize?: GetApiSupermeshTopicQueryPageSize;
  query?: GetApiSupermeshTopicQueryQuery;
  channel?: GetApiSupermeshTopicQueryChannel;
  status?: GetApiSupermeshTopicQueryStatus;
  kind?: GetApiSupermeshTopicQueryKind;
  mentionedOnly?: GetApiSupermeshTopicQueryMentionedOnly;
}
export interface GetApiSupermeshTopicCountQuery {
  query?: GetApiSupermeshTopicCountQueryQuery;
  channel?: GetApiSupermeshTopicCountQueryChannel;
  kind?: GetApiSupermeshTopicCountQueryKind;
  mentionedOnly?: GetApiSupermeshTopicCountQueryMentionedOnly;
}
export interface PutApiSupermeshChannelidConfigurationPath {
  id: string;
}
export interface PutApiSupermeshChannelidAdministratorsPath {
  id: string;
}
export interface DeleteApiSupermeshChannelidCredentialPath {
  id: string;
}
export interface DeleteApiSupermeshChannelDsBotRolebotIdPath {
  botId: string;
}
export interface PostApiSupermeshChannelidAuthenticationPath {
  id: string;
}
export interface GetApiSupermeshChannelidAuthenticationauthenticationIdPath {
  id: string;
  authenticationId: string;
}
export interface GetApiSupermeshChatMemberQuery {
  channel?: GetApiSupermeshChatMemberQueryChannel;
}
export interface GetApiSupermeshChatRoomQuery {
  channel?: GetApiSupermeshChatRoomQueryChannel;
  scope?: GetApiSupermeshChatRoomQueryScope;
  query?: GetApiSupermeshChatRoomQueryQuery;
}
export interface GetApiSupermeshChatRoomchannelIdchatIdPath {
  channelId: string;
  chatId: string;
}
export interface GetApiSupermeshChatRoomchannelIdchatIdQuery {
  query?: GetApiSupermeshChatRoomchannelIdchatIdQueryQuery;
  status?: GetApiSupermeshChatRoomchannelIdchatIdQueryStatus;
  includeDismissed?: GetApiSupermeshChatRoomchannelIdchatIdQueryIncludeDismissed;
}
export interface PostApiSupermeshChatRoomchannelIdchatIdObservePath {
  channelId: string;
  chatId: string;
}
export interface GetApiSupermeshSessionidContextPath {
  id: string;
}
export interface GetApiSupermeshSessionidMailboxPath {
  id: string;
}
export interface PatchApiSupermeshSessionidMailboxmessageIdPath {
  id: string;
  messageId: string;
}
