export type GetApiSupermeshProjectResponse = {
  monitorEnabled: false | true;
  worktreeHooks: null | { mode: "disabled" | "inherit" | "override"; start?: undefined | null | { command: string; timeoutSeconds: number }; end?: undefined | null | { onlyWhenChanged: false | true; onFailure: "keep" | "continue"; command: string; timeoutSeconds: number } };
  repositories: { monitorEnabled: false | true; available: false | true; gitAvailable: false | true; monorepo: null | { tool: "pnpm" | "npm" | "yarn" | "cargo" | "go" | "turbo" | "nx" | "lerna" | "uv" | "git-submodules"; tools: ("pnpm" | "npm" | "yarn" | "cargo" | "go" | "turbo" | "nx" | "lerna" | "uv" | "git-submodules")[]; packages: { path: string; name: null | string }[]; totalPackages: number; truncated: false | true }; id: string; projectId: string; createdAt: string; updatedAt: string; name: string; enabled: number; standaloneProjectId: null | string; slug: string; workspaceId: null | string; directory: string; remoteUrl: null | string; defaultBranch: null | string; sourceKind: "local" | "clone" | "init" }[];
  uiVideoDemo: null | false | true;
  session: { sessionId: null | string; status: "queued" | "running" | "background" | "idle" | "not_created" };
  available: false | true;
  collection: null | { ok: false | true; reasons: string[]; collectedAt: string };
  visibleMainAgentIds: string[];
  monitorEffective: { accountId: null | string; login: null | string; source: "project" | "none" | "group" | "global"; sourceProjectId?: undefined | string; sourceProjectName?: undefined | string } & { enabled: false | true };
  id: string;
  createdAt: string;
  updatedAt: string;
  name: string;
  enabled: number;
  monitorAccountId: null | string;
  isDefault: number;
  isGroup: number;
  orchestratorSessionId: null | string;
  defaultMainAgentId: null | string;
}[];
export type PostApiSupermeshProjectResponse = { id: string; createdAt: string; updatedAt: string; name: string; enabled: number; monitorAccountId: null | string; isDefault: number; isGroup: number; orchestratorSessionId: null | string; defaultMainAgentId: null | string } & { uiVideoDemo: null | false | true; monitorEnabled: false | true; worktreeHooks: null | { mode: "disabled" | "inherit" | "override"; start?: undefined | null | { command: string; timeoutSeconds: number }; end?: undefined | null | { onlyWhenChanged: false | true; onFailure: "keep" | "continue"; command: string; timeoutSeconds: number } } };
export type PostApiSupermeshProjectSyncResponse = { id: string; createdAt: string; updatedAt: string; name: string; enabled: number; monitorEnabled: number; monitorAccountId: null | string; worktreeHooks: null | string; isDefault: number; isGroup: number; uiVideoDemo: null | number; orchestratorSessionId: null | string; defaultMainAgentId: null | string }[];
export type PatchApiSupermeshProjectidResponse = { id: string; createdAt: string; updatedAt: string; name: string; enabled: number; monitorAccountId: null | string; isDefault: number; isGroup: number; orchestratorSessionId: null | string; defaultMainAgentId: null | string } & { uiVideoDemo: null | false | true; monitorEnabled: false | true; worktreeHooks: null | { mode: "disabled" | "inherit" | "override"; start?: undefined | null | { command: string; timeoutSeconds: number }; end?: undefined | null | { onlyWhenChanged: false | true; onFailure: "keep" | "continue"; command: string; timeoutSeconds: number } } };
export type DeleteApiSupermeshProjectidResponse = { ok: true; id: string };
export type PutApiSupermeshProjectidSessionResponse = { sessionId: string };
export type PostApiSupermeshRepositoryResponse = { project: { id: string; createdAt: string; updatedAt: string; name: string; enabled: number; monitorEnabled: number; monitorAccountId: null | string; worktreeHooks: null | string; isDefault: number; isGroup: number; uiVideoDemo: null | number; orchestratorSessionId: null | string; defaultMainAgentId: null | string }; repository: { id: string; projectId: string; createdAt: string; updatedAt: string; name: string; enabled: number; monitorEnabled: number; standaloneProjectId: null | string; slug: string; workspaceId: null | string; directory: string; remoteUrl: null | string; defaultBranch: null | string; sourceKind: "local" | "clone" | "init" }; reused?: undefined | false | true };
export type PatchApiSupermeshRepositoryidResponse = { id: string; projectId: string; createdAt: string; updatedAt: string; name: string; enabled: number; monitorEnabled: number; standaloneProjectId: null | string; slug: string; workspaceId: null | string; directory: string; remoteUrl: null | string; defaultBranch: null | string; sourceKind: "local" | "clone" | "init" };
export type DeleteApiSupermeshRepositoryidResponse = { ok: true; id: string; deletedProjectId: null | string; directoryDeleted: false | true };
export type DeleteApiSupermeshRepositoryidQueryDeleteDirectory = undefined | string;
export type GetApiSupermeshTicketResponse = {
  data: {
    timeline: null | { available: false | true; activeTreeId: null | string; progress: [number, number]; tasks: { id: string; parent: null | string; title: string; status: "pending" | "done" | "active" | "paused" | "blocked" | "retired"; priority: null | "P0" | "P1" | "P2" | "P3"; note: string; done: [number, number] }[]; activeTask: null | { id: string; title: string; status: "pending" | "done" | "active" | "paused" | "blocked" | "retired"; priority: null | "P0" | "P1" | "P2" | "P3" }; latestReport: null | { id: string; end: number; progress: string[]; uncertainties: string[]; userActions: string[] } };
    channelName: null | string;
    projectName: null | string;
    repositories: { repositoryName: string; repositorySlug: string; directory: string; remoteUrl: null | string; defaultBranch: null | string; sourceKind: "local" | "clone" | "init"; status: "pending" | "ready" | "merged" | "closed" | "rejected"; createdAt: string; ticketId: string; updatedAt: string; repositoryId: string; worktreePath: null | string; branch: null | string; baseBranch: null | string; prUrl: null | string; prState: null | "open" | "merged" | "closed"; ciState: null | "pending" | "running" | "passing" | "failing"; mergeMethod: null | string; mergedAt: null | string; mergeError: null | string }[];
    activeSessionId: null | string;
    activeSessionStatus: null | string;
    latestWorkerId: null | string;
    latestWorkerEndedAt: null | string;
    latestWorkerEndedReason: null | string;
    latestWorkerReportState: null | string;
    pendingAsk: false | true;
    needsHuman: false | true;
    latestTriggerRef: null | string;
    latestTriggerKind: null | string;
    latestTriggerActor: null | string;
    latestTriggerUrl: null | string;
    latestThreadRef: null | string;
    latestThreadKind: null | string;
    queuePosition: null | number;
    queuePriority: null | "human" | "background";
    id: string;
    mainAgentId: null | string;
    projectId: string;
    status: "done" | "cancelled" | "queued" | "ready" | "running";
    channelId: string;
    title: string;
    createdAt: string;
    updatedAt: string;
    description: null | string;
    deliveryMode: "code" | "task";
    resultSummary: null | string;
    workspaceDir: null | string;
    startedAt: null | string;
    endedAt: null | string;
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
export type GetApiSupermeshTicketQueryMainAgentId = undefined | string;
export type GetApiSupermeshTicketQueryStatus = undefined | string;
export type GetApiSupermeshTicketQueryHasPrOnly = undefined | string;
export type GetApiSupermeshTicketQueryExcludeCancelled = undefined | string;
export type GetApiSupermeshTicketCountResponse = { queued: number; running: number; ready: number; done: number; cancelled: number; all: number; added: number; inProgress: number; completed: number; blocked: number };
export type GetApiSupermeshTicketCountQueryQuery = undefined | string;
export type GetApiSupermeshTicketCountQueryChannel = undefined | string;
export type GetApiSupermeshTicketCountQueryProjectId = undefined | string;
export type GetApiSupermeshTicketCountQueryMainAgentId = undefined | string;
export type GetApiSupermeshTicketCountQueryHasPrOnly = undefined | string;
export type GetApiSupermeshTicketCurrentResponse = { prepareError: null | string; needsHuman: false | true; pendingAsk: false | true; id: string; mainAgentId: null | string; projectId: string; status: "done" | "cancelled" | "queued" | "ready" | "running"; channelId: string; title: string; createdAt: string; updatedAt: string; description: null | string; deliveryMode: "code" | "task"; resultSummary: null | string; workspaceDir: null | string; startedAt: null | string; endedAt: null | string; paused: number }[];
export type GetApiSupermeshTicketidResponse = {
  ticket: { prepareError: null | string; id: string; mainAgentId: null | string; projectId: string; status: "done" | "cancelled" | "queued" | "ready" | "running"; channelId: string; title: string; createdAt: string; updatedAt: string; description: null | string; deliveryMode: "code" | "task"; resultSummary: null | string; workspaceDir: null | string; startedAt: null | string; endedAt: null | string; paused: number };
  needsHuman: false | true;
  pendingAsk: false | true;
  prSummary: { prUrl: null | string; prState: null | "open" | "merged" | "closed"; ciState: null | "pending" | "running" | "passing" | "failing"; prCount: number };
  project: null | { id: string; createdAt: string; updatedAt: string; name: string; enabled: number; monitorEnabled: number; monitorAccountId: null | string; worktreeHooks: null | string; isDefault: number; isGroup: number; uiVideoDemo: null | number; orchestratorSessionId: null | string; defaultMainAgentId: null | string };
  repositories: { repositoryName: string; repositorySlug: string; directory: string; remoteUrl: null | string; defaultBranch: null | string; sourceKind: "local" | "clone" | "init"; status: "pending" | "ready" | "merged" | "closed" | "rejected"; createdAt: string; ticketId: string; updatedAt: string; repositoryId: string; worktreePath: null | string; branch: null | string; baseBranch: null | string; prUrl: null | string; prState: null | "open" | "merged" | "closed"; ciState: null | "pending" | "running" | "passing" | "failing"; mergeMethod: null | string; mergedAt: null | string; mergeError: null | string }[];
  media: { id: string; role: "input" | "output"; kind: "image" | "file"; name: string; mimeType: null | string; caption: null | string; url: string; createdAt: string }[];
  timeline: null | {
    available: false | true;
    activeTreeId: null | string;
    progress: [number, number];
    trees: { id: string; title: string; description: string; createdAt: number; lastTaskUpdate?: undefined | number; tasks: { id: string; parent: null | string; title: string; description: string; status: "pending" | "done" | "active" | "paused" | "blocked" | "retired"; done: [number, number]; timeShare: number; remaining: null | number; mode: "serial" | "parallel"; note: string; details: string; priority: null | "P0" | "P1" | "P2" | "P3" }[] }[];
    tasks: { id: string; parent: null | string; title: string; description: string; status: "pending" | "done" | "active" | "paused" | "blocked" | "retired"; done: [number, number]; timeShare: number; remaining: null | number; mode: "serial" | "parallel"; note: string; details: string; priority: null | "P0" | "P1" | "P2" | "P3" }[];
    reports: { id: string; level: number; start: number; end: number; createdAt?: undefined | number; source: "model" | "no-activity"; toolCount: number; summary: { progress: string[]; uncertainties: string[]; userActions: string[] } }[];
    annotations: { id: string; target: { kind: "tree"; tree: string } | { kind: "task"; tree: string; task: string } | { kind: "report"; report: string }; text: string; createdAt: number; reply: null | { text: string; createdAt: number }; control?: undefined | { action: "pause" | "resume"; delivery: "sending" | "unknown" | "accepted"; outcome: null | { status: "completed" | "answered" | "applied" | "unavailable" | "superseded"; at: number } } }[];
    error: null | string;
  };
  resultUrl: string;
  executions: { id: string; status: "queued" | "running" | "ended"; title: null | string; createdAt: string; ticketId: string; workspaceDir: null | string; startedAt: null | string; endedAt: null | string; report: null | string; priority: "human" | "background"; endedReason: null | "failed" | "completed" | "idle" | "stopped" | "restarted"; directCheckout: number; reportState: null | "failed" | "ready" | "dropped"; reportAt: null | string; backgroundUntil: null | string; recoveryNote: null | string; retryAttempts: number; retryAt: null | string }[];
  dependencies: { kind: "depends" | "relates"; createdAt: string; ticketId: string; relatedId: string }[];
  subscriptions: { createdAt: string; threadId: string; ticketId: string; relation: "context" | "source" | "followed"; ownsPullRequest: number }[];
  topics: { issueState: null | "open" | "closed"; id: string; mainAgentId: null | string; projectId: null | string; kind: "issue" | "pull" | "chat" | "ci"; channelId: string; title: string; createdAt: string; refId: string; url: null | string; updatedAt: string; triage: "pending" | "claimed" | "ignored"; triagedAt: null | string }[];
  contexts: { thread: { issueState: null | "open" | "closed"; id: string; mainAgentId: null | string; projectId: null | string; kind: "issue" | "pull" | "chat" | "ci"; channelId: string; title: string; createdAt: string; refId: string; url: null | string; updatedAt: string; triage: "pending" | "claimed" | "ignored"; triagedAt: null | string }; triggers: ({ human: number; text: string; id: string; kind: "ci" | "comment" | "open" | "close" | "push"; channelId: string; url: null | string; actorName: null | string; mentioned: number; at: string; ref: null | string } & { threadId: string })[]; createdAt: string; threadId: string; ticketId: string; relation: "context" | "source" | "followed"; ownsPullRequest: number }[];
  triggers: ({ human: number; text: string; id: string; kind: "ci" | "comment" | "open" | "close" | "push"; channelId: string; url: null | string; actorName: null | string; mentioned: number; at: string; ref: null | string } & { threadId: string })[];
  inbox: ({
    answer: null | string;
    id: string;
    seq: number;
    mainAgentId: null | string;
    projectId: null | string;
    status: "pending" | "done" | "cancelled";
    deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
    kind: "trigger" | "ticket" | "ask" | "notice";
    dedupeKey: null | string;
    channelId: null | string;
    targetType: null | "bot" | "group";
    targetId: null | string;
    externalMessageId: null | string;
    actionKind: null | string;
    actionPayload: null | string;
    title: null | string;
    message: string;
    createdAt: string;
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
  } & { type: "user" | "reception" | "orchestrator" | "manager"; origin: "reception" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "reception" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" })[];
  authorizations: { id: string; channelId: string; createdAt: string; triggerId: null | string; threadId: null | string; ticketId: string; actorName: null | string; actorId: null | string; basis: "admin_mention" | "subscribed_follow" | "inferred" | "approval" | "self" | "manual"; scope: string; policyDigest: string; recheckedAt: null | string; recheckResult: null | string; recheckReason: null | string; revokedAt: null | string }[];
  followups: ({
    answer: null | string;
    id: string;
    seq: number;
    mainAgentId: null | string;
    projectId: null | string;
    status: "pending" | "done" | "cancelled";
    deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
    kind: "trigger" | "ticket" | "ask" | "notice";
    dedupeKey: null | string;
    channelId: null | string;
    targetType: null | "bot" | "group";
    targetId: null | string;
    externalMessageId: null | string;
    actionKind: null | string;
    actionPayload: null | string;
    title: null | string;
    message: string;
    createdAt: string;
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
  } & { type: "user" | "reception" | "orchestrator" | "manager"; origin: "reception" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "reception" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" } & {
    followup: { relation: null | "context" | "source" | "followed"; state: "claimed" | "context" | "delivered" | "released" | "read" | "handed-back" | "returned" | "resolved"; read: false | true; claimed: false | true; owners: { ticketId: string; role: "manager"; read: false | true; claimed: false | true }[]; owner: null | { role: "orchestrator" | "manager"; ticketId: null | string }; ownerRole: null | "orchestrator" | "manager"; ownerTicketId: null | string; needsAction: false | true };
  })[];
  queue: { waitingForSlot: false | true; running: number; capacity: number; maxWorkers: number; humanReservedSlots: number; queued: number; position: null | number; priority: null | "human" | "background"; humanRunning: number; backgroundRunning: number };
  canRetry: false | true;
};
export type GetApiSupermeshTicketidResultResponse = {
  ticketId: string;
  projectId: string;
  projectName: string;
  channelId: string;
  title: string;
  description: null | string;
  status: "done" | "cancelled" | "queued" | "ready" | "running";
  deliveryMode: "code" | "task";
  resultSummary: null | string;
  workspaceDir: null | string;
  prUrl: null | string;
  prState: null | "open" | "merged" | "closed";
  ciState: null | "pending" | "running" | "passing" | "failing";
  createdAt: string;
  updatedAt: string;
  startedAt: null | string;
  endedAt: null | string;
  resultUrl: string;
  latestWorkerId: null | string;
  latestWorkerReport: null | string;
  repositories: {
    repositoryId: string;
    repositoryName: string;
    repositorySlug: string;
    directory: string;
    remoteUrl: null | string;
    sourceKind: "local" | "clone" | "init";
    gitAvailable: false | true;
    worktreePath: null | string;
    branch: null | string;
    baseBranch: null | string;
    status: "pending" | "ready" | "merged" | "closed" | "rejected";
    prUrl: null | string;
    prState: null | "open" | "merged" | "closed";
    ciState: null | "pending" | "running" | "passing" | "failing";
    mergeMethod: null | string;
    mergedAt: null | string;
    mergeError: null | string;
    availableMergeMethods: ("merge" | "squash" | "pr")[];
    diff: { baseBranch: null | string; headBranch: null | string; aheadCommits: number; filesChanged: number; additions: number; deletions: number; truncated: false | true; uncommittedChanges: false | true; files: { path: string; previousPath?: undefined | null | string; status: "added" | "modified" | "deleted" | "renamed" | "copied" | "untracked"; additions: number; deletions: number; binary: false | true; truncated: false | true; patch: string }[]; error: null | string };
  }[];
  totals: { filesChanged: number; additions: number; deletions: number };
  timeline: null | {
    available: false | true;
    activeTreeId: null | string;
    progress: [number, number];
    trees: { id: string; title: string; description: string; createdAt: number; lastTaskUpdate?: undefined | number; tasks: { id: string; parent: null | string; title: string; description: string; status: "pending" | "done" | "active" | "paused" | "blocked" | "retired"; done: [number, number]; timeShare: number; remaining: null | number; mode: "serial" | "parallel"; note: string; details: string; priority: null | "P0" | "P1" | "P2" | "P3" }[] }[];
    tasks: { id: string; parent: null | string; title: string; description: string; status: "pending" | "done" | "active" | "paused" | "blocked" | "retired"; done: [number, number]; timeShare: number; remaining: null | number; mode: "serial" | "parallel"; note: string; details: string; priority: null | "P0" | "P1" | "P2" | "P3" }[];
    reports: { id: string; level: number; start: number; end: number; createdAt?: undefined | number; source: "model" | "no-activity"; toolCount: number; summary: { progress: string[]; uncertainties: string[]; userActions: string[] } }[];
    annotations: { id: string; target: { kind: "tree"; tree: string } | { kind: "task"; tree: string; task: string } | { kind: "report"; report: string }; text: string; createdAt: number; reply: null | { text: string; createdAt: number }; control?: undefined | { action: "pause" | "resume"; delivery: "sending" | "unknown" | "accepted"; outcome: null | { status: "completed" | "answered" | "applied" | "unavailable" | "superseded"; at: number } } }[];
    error: null | string;
  };
  deliverables: null | {
    version: 1;
    ticketId: string;
    headline: string;
    highlights: string[];
    metrics: { label: string; value: string; before?: undefined | string; delta?: undefined | string; tone?: undefined | "good" | "warn" | "neutral" }[];
    steps?: undefined | { title: string; detail?: undefined | string; status?: undefined | "pending" | "done" | "active" | "risk" }[];
    changeOverview?: undefined | { dimensions: { key: "framework" | "dependencies" | "schema" | "api" | "config" | "ui" | "tests" | "breaking"; label: string; status: "changed" | "unchanged" | "risk"; detail: string }[]; modules: { area: string; action: "fixed" | "added" | "modified" | "refactored" | "removed"; summary: string }[]; verifications: { name: string; status: "failed" | "passed" | "skipped"; detail?: undefined | string }[]; autoGenerated?: undefined | false | true };
    visuals: ({ id: string; kind: "image"; title: string; caption?: undefined | string; fileName: string; mimeType: string; url: string } | { id: string; kind: "compare"; title: string; caption?: undefined | string; beforeLabel: string; afterLabel: string; beforeFileName: string; afterFileName: string; beforeMimeType: string; afterMimeType: string; beforeUrl: string; afterUrl: string } | { id: string; kind: "mermaid"; title: string; caption?: undefined | string; diagram: string; renderedFileName?: undefined | string; renderedUrl?: undefined | string })[];
    artifacts: { id: string; title: string; kind: "file" | "url" | "pdf" | "report" | "html" | "video"; fileName?: undefined | string; mimeType?: undefined | string; url: string; previewText?: undefined | string }[];
    exportedImage?: undefined | { fileName: string; mimeType: string; url: string };
    exportedPdf?: undefined | { fileName: string; mimeType: string; url: string };
    createdAt: string;
  };
  media: { id: string; role: "input" | "output"; kind: "image" | "file"; name: string; mimeType: null | string; caption: null | string; url: string; createdAt: string }[];
};
export type PostApiSupermeshTicketidExportResponse = {
  deliverables: null | {
    version: 1;
    ticketId: string;
    headline: string;
    highlights: string[];
    metrics: { label: string; value: string; before?: undefined | string; delta?: undefined | string; tone?: undefined | "good" | "warn" | "neutral" }[];
    steps?: undefined | { title: string; detail?: undefined | string; status?: undefined | "pending" | "done" | "active" | "risk" }[];
    changeOverview?: undefined | { dimensions: { key: "framework" | "dependencies" | "schema" | "api" | "config" | "ui" | "tests" | "breaking"; label: string; status: "changed" | "unchanged" | "risk"; detail: string }[]; modules: { area: string; action: "fixed" | "added" | "modified" | "refactored" | "removed"; summary: string }[]; verifications: { name: string; status: "failed" | "passed" | "skipped"; detail?: undefined | string }[]; autoGenerated?: undefined | false | true };
    visuals: ({ id: string; kind: "image"; title: string; caption?: undefined | string; fileName: string; mimeType: string; url: string } | { id: string; kind: "compare"; title: string; caption?: undefined | string; beforeLabel: string; afterLabel: string; beforeFileName: string; afterFileName: string; beforeMimeType: string; afterMimeType: string; beforeUrl: string; afterUrl: string } | { id: string; kind: "mermaid"; title: string; caption?: undefined | string; diagram: string; renderedFileName?: undefined | string; renderedUrl?: undefined | string })[];
    artifacts: { id: string; title: string; kind: "file" | "url" | "pdf" | "report" | "html" | "video"; fileName?: undefined | string; mimeType?: undefined | string; url: string; previewText?: undefined | string }[];
    exportedImage?: undefined | { fileName: string; mimeType: string; url: string };
    exportedPdf?: undefined | { fileName: string; mimeType: string; url: string };
    createdAt: string;
  };
};
export type PostApiSupermeshTicketidMergeResponse = { ok: false | true; results: { ok: false | true; repositoryId: string; repositoryName: string; method: "merge" | "squash" | "pr"; conflict: false | true; conflictFiles: string[]; error: null | string; mergedAt: null | string; ticketDone: false | true }[]; ticketDone: false | true };
export type PostApiSupermeshTicketidRejectResponse = { ok: true; ticket: { id: string; mainAgentId: null | string; projectId: string; status: "done" | "cancelled" | "queued" | "ready" | "running"; channelId: string; title: string; createdAt: string; updatedAt: string; description: null | string; deliveryMode: "code" | "task"; resultSummary: null | string; workspaceDir: null | string; startedAt: null | string; endedAt: null | string; paused: number; prepareError: null | string } };
export type PostApiSupermeshTicketidAcceptResponse = { ok: true; ticket: { id: string; mainAgentId: null | string; projectId: string; status: "done" | "cancelled" | "queued" | "ready" | "running"; channelId: string; title: string; createdAt: string; updatedAt: string; description: null | string; deliveryMode: "code" | "task"; resultSummary: null | string; workspaceDir: null | string; startedAt: null | string; endedAt: null | string; paused: number; prepareError: null | string } };
export type PostApiSupermeshTicketidTimelineResponse = {
  ok: true;
  timeline: null | {
    available: false | true;
    activeTreeId: null | string;
    progress: [number, number];
    trees: { id: string; title: string; description: string; createdAt: number; lastTaskUpdate?: undefined | number; tasks: { id: string; parent: null | string; title: string; description: string; status: "pending" | "done" | "active" | "paused" | "blocked" | "retired"; done: [number, number]; timeShare: number; remaining: null | number; mode: "serial" | "parallel"; note: string; details: string; priority: null | "P0" | "P1" | "P2" | "P3" }[] }[];
    tasks: { id: string; parent: null | string; title: string; description: string; status: "pending" | "done" | "active" | "paused" | "blocked" | "retired"; done: [number, number]; timeShare: number; remaining: null | number; mode: "serial" | "parallel"; note: string; details: string; priority: null | "P0" | "P1" | "P2" | "P3" }[];
    reports: { id: string; level: number; start: number; end: number; createdAt?: undefined | number; source: "model" | "no-activity"; toolCount: number; summary: { progress: string[]; uncertainties: string[]; userActions: string[] } }[];
    annotations: { id: string; target: { kind: "tree"; tree: string } | { kind: "task"; tree: string; task: string } | { kind: "report"; report: string }; text: string; createdAt: number; reply: null | { text: string; createdAt: number }; control?: undefined | { action: "pause" | "resume"; delivery: "sending" | "unknown" | "accepted"; outcome: null | { status: "completed" | "answered" | "applied" | "unavailable" | "superseded"; at: number } } }[];
    error: null | string;
  };
};
export type PostApiSupermeshTicketidAuthorizationResponse = { authorizations: { id: string; channelId: string; createdAt: string; triggerId: null | string; threadId: null | string; ticketId: string; actorName: null | string; actorId: null | string; basis: "admin_mention" | "subscribed_follow" | "inferred" | "approval" | "self" | "manual"; scope: string; policyDigest: string; recheckedAt: null | string; recheckResult: null | string; recheckReason: null | string; revokedAt: null | string }[] };
export type PostApiSupermeshTicketidRetryResponse = { ticketId: string; workerId: string; status: string; retried: false | true; already: false | true };
export type PostApiSupermeshTicketidUnsubscribeResponse = { ticketId: string; threadId: string; relation: null; removed: false | true; already: false | true; closedDeliveries: number } | { ticketId: string; threadId: string; relation: "context" | "source" | "followed"; removed: false | true; already: false | true; closedDeliveries: number };
export type PatchApiSupermeshTicketidResponse = undefined | { id: string; mainAgentId: null | string; projectId: string; status: "done" | "cancelled" | "queued" | "ready" | "running"; channelId: string; title: string; createdAt: string; updatedAt: string; description: null | string; deliveryMode: "code" | "task"; resultSummary: null | string; workspaceDir: null | string; startedAt: null | string; endedAt: null | string; paused: number; prepareError: null | string };
export type GetApiSupermeshAdministratorResponse = { enabled: false | true; id: string; channelId: string; createdAt: string; name: string; identity: string }[];
export type PostApiSupermeshAskidAnswerResponse = {
  answer: null | string;
  id: string;
  seq: number;
  mainAgentId: null | string;
  projectId: null | string;
  status: "pending" | "done" | "cancelled";
  deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
  kind: "trigger" | "ticket" | "ask" | "notice";
  dedupeKey: null | string;
  channelId: null | string;
  targetType: null | "bot" | "group";
  targetId: null | string;
  externalMessageId: null | string;
  actionKind: null | string;
  actionPayload: null | string;
  title: null | string;
  message: string;
  createdAt: string;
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
} & { type: "user" | "reception" | "orchestrator" | "manager"; origin: "reception" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "reception" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" } & { repoAction?: undefined | { ok: false | true; projectId?: undefined | string; projectName?: undefined | string; repositoryId?: undefined | string; repositoryName?: undefined | string; directory?: undefined | string; error?: undefined | string } };
export type GetApiSupermeshWorkerResponse = { id: string; status: "queued" | "running" | "ended"; title: null | string; createdAt: string; ticketId: string; workspaceDir: null | string; startedAt: null | string; endedAt: null | string; report: null | string; priority: "human" | "background"; endedReason: null | "failed" | "completed" | "idle" | "stopped" | "restarted"; directCheckout: number; reportState: null | "failed" | "ready" | "dropped"; reportAt: null | string; backgroundUntil: null | string; recoveryNote: null | string; retryAttempts: number; retryAt: null | string }[];
export type GetApiSupermeshScopeResponse = { ticketId: string }[];
export type GetApiSupermeshNodeResponse = ({ id: string; kind: string; label: null | string; status: "queued" | "running" | "ended"; projectId: string; ticketId: string; sessionId: null | string } | { id: string; kind: string; label: string; status: string; projectId: null | string; ticketId: null | string; sessionId: null | string })[];
export type GetApiSupermeshEdgeResponse = { source: string; target: string; kind: string }[];
export type GetApiSupermeshGroupResponse = { id: string; label: string; sessionId: null | string; nodeIds: string[] }[];
export type GetApiSupermeshStatusResponse = { state: string; reason: null | string };
export type GetApiSupermeshMessageResponse = ({
  answer: null | string;
  id: string;
  seq: number;
  mainAgentId: null | string;
  projectId: null | string;
  status: "pending" | "done" | "cancelled";
  deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
  kind: "trigger" | "ticket" | "ask" | "notice";
  dedupeKey: null | string;
  channelId: null | string;
  targetType: null | "bot" | "group";
  targetId: null | string;
  externalMessageId: null | string;
  actionKind: null | string;
  actionPayload: null | string;
  title: null | string;
  message: string;
  createdAt: string;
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
} & { type: "user" | "reception" | "orchestrator" | "manager"; origin: "reception" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "reception" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" })[];
export type GetApiSupermeshPendingResponse = {
  pendingAsks: {
    approval?:
      | undefined
      | {
          askId: string;
          kind?: undefined | "ticket" | "group_preset";
          channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
          threadId: string;
          triggerId: string;
          scope?: undefined | "group" | "direct";
          chatId?: undefined | string;
          chatName?: undefined | string;
          requesterId?: undefined | string;
          requesterName?: undefined | string;
          targetPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
          question: string;
          title?: undefined | string;
          projectId?: undefined | string;
          summary?: undefined | string;
          status: "pending" | "rejected" | "approved";
          decidedBy?: undefined | string;
          decidedOrigin?: undefined | "channel" | "web";
          decidedAt?: undefined | string;
          remoteMessageId?: undefined | string;
          adminNotices?: undefined | { userId: string; remoteMessageId: string }[];
          createdAt: string;
        };
    repoAction?: undefined | null | { sourceKind: "local" | "clone" | "init"; projectId?: undefined | string; projectName?: undefined | string; directory?: undefined | string; url?: undefined | string; name?: undefined | string; slug?: undefined | string; defaultBranch?: undefined | string; mainAgentId?: undefined | null | string };
    ticketTitle?: undefined | null | string;
    projectName?: undefined | null | string;
    answer: null | string;
    id: string;
    seq: number;
    mainAgentId: null | string;
    projectId: null | string;
    status: "pending" | "done" | "cancelled";
    deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
    kind: "trigger" | "ticket" | "ask" | "notice";
    dedupeKey: null | string;
    channelId: null | string;
    targetType: null | "bot" | "group";
    targetId: null | string;
    externalMessageId: null | string;
    actionKind: null | string;
    actionPayload: null | string;
    title: null | string;
    message: string;
    createdAt: string;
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
    type: "user" | "reception" | "orchestrator" | "manager";
    origin: "reception" | "channel" | "worker" | "system" | "orchestrator" | "manager";
    answeredBy: null | "user" | "reception" | "worker" | "orchestrator" | "manager";
    replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention";
  }[];
  readyResults: {
    ticketId: string;
    projectId: string;
    projectName: string;
    channelId: string;
    title: string;
    deliveryMode: "code" | "task";
    resultSummary: null | string;
    resultUrl: string;
    prUrl: null | string;
    prState: null | "open" | "merged" | "closed";
    ciState: null | "pending" | "running" | "passing" | "failing";
    updatedAt: string;
    repositories: { repositoryName: string; repositorySlug: string; directory: string; remoteUrl: null | string; defaultBranch: null | string; sourceKind: "local" | "clone" | "init"; status: "pending" | "ready" | "merged" | "closed" | "rejected"; createdAt: string; ticketId: string; updatedAt: string; repositoryId: string; worktreePath: null | string; branch: null | string; baseBranch: null | string; prUrl: null | string; prState: null | "open" | "merged" | "closed"; ciState: null | "pending" | "running" | "passing" | "failing"; mergeMethod: null | string; mergedAt: null | string; mergeError: null | string }[];
    hasMergeError: false | true;
    deliverables: null | {
      headline: string;
      highlights: string[];
      metrics: { label: string; value: string; before?: undefined | string; delta?: undefined | string; tone?: undefined | "good" | "warn" | "neutral" }[];
      changeOverview?: undefined | { dimensions: { key: "framework" | "dependencies" | "schema" | "api" | "config" | "ui" | "tests" | "breaking"; label: string; status: "changed" | "unchanged" | "risk"; detail: string }[]; modules: { area: string; action: "fixed" | "added" | "modified" | "refactored" | "removed"; summary: string }[]; verifications: { name: string; status: "failed" | "passed" | "skipped"; detail?: undefined | string }[]; autoGenerated?: undefined | false | true };
      thumbnails: { title: string; url: string }[];
      visualCount: number;
      artifactCount: number;
      exportedImageUrl?: undefined | string;
      exportedPdfUrl?: undefined | string;
    };
  }[];
};
export type GetApiSupermeshDeliveryResponse = ({
  answer: null | string;
  id: string;
  seq: number;
  mainAgentId: null | string;
  projectId: null | string;
  status: "pending" | "done" | "cancelled";
  deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
  kind: "trigger" | "ticket" | "ask" | "notice";
  dedupeKey: null | string;
  channelId: null | string;
  targetType: null | "bot" | "group";
  targetId: null | string;
  externalMessageId: null | string;
  actionKind: null | string;
  actionPayload: null | string;
  title: null | string;
  message: string;
  createdAt: string;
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
} & { type: "user" | "reception" | "orchestrator" | "manager"; origin: "reception" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "reception" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" } & { deliveryAcknowledged: false | true })[];
export type GetApiSupermeshDeliveryBlockedResponse = ({
  answer: null | string;
  id: string;
  seq: number;
  mainAgentId: null | string;
  projectId: null | string;
  status: "pending" | "done" | "cancelled";
  deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
  kind: "trigger" | "ticket" | "ask" | "notice";
  dedupeKey: null | string;
  channelId: null | string;
  targetType: null | "bot" | "group";
  targetId: null | string;
  externalMessageId: null | string;
  actionKind: null | string;
  actionPayload: null | string;
  title: null | string;
  message: string;
  createdAt: string;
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
} & { type: "user" | "reception" | "orchestrator" | "manager"; origin: "reception" | "channel" | "worker" | "system" | "orchestrator" | "manager"; answeredBy: null | "user" | "reception" | "worker" | "orchestrator" | "manager"; replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention" } & { deliveryAcknowledged: false | true } & { thread: null | { id: string; mainAgentId: null | string; projectId: null | string; kind: "issue" | "pull" | "chat" | "ci"; channelId: string; title: string; createdAt: string; refId: string; url: null | string; updatedAt: string; triage: "pending" | "claimed" | "ignored"; triagedAt: null | string } })[];
export type PostApiSupermeshDeliveryAckResponse = { acknowledged: number };
export type GetApiSupermeshThreadResponse = { id: string; mainAgentId: null | string; projectId: null | string; kind: "issue" | "pull" | "chat" | "ci"; channelId: string; title: string; createdAt: string; refId: string; url: null | string; updatedAt: string; triage: "pending" | "claimed" | "ignored"; triagedAt: null | string }[];
export type PostApiSupermeshThreadUnsubscribeResponse = { threadId: string; ticketIds: string[]; removed: number; already: false | true; closedDeliveries: number };
export type GetApiSupermeshTriggerDispositionResponse = { triggerId: string; requeued: false | true; requeuedAt: null | string; fanout: { ticketId: string; role: "follow" | "revive" | "attach"; createdAt: string }[]; handbacks: { ticketId: string; reason: string; at: string }[]; dispositions: { id: string; triggerId: string; stage: string; outcome: string; reason: string; at: string; ticketId: null | string }[] }[];
export type GetApiSupermeshTriggerStatsResponse = { received: number; rate: number; filtered: number; filterReasons: { outcome: string; reason: string; count: number }[]; buckets: { start: string; end: string; count: number }[] };
export type GetApiSupermeshTriggerResponse = { contexts: { triggerId: string; threadId: string; relation: "correlation" | "context"; createdAt: string; thread: { id: string; mainAgentId: null | string; projectId: null | string; kind: "issue" | "pull" | "chat" | "ci"; channelId: string; title: string; createdAt: string; refId: string; url: null | string; updatedAt: string; triage: "pending" | "claimed" | "ignored"; triagedAt: null | string } }[]; human: number; text: string; id: string; kind: "ci" | "comment" | "open" | "close" | "push"; channelId: string; url: null | string; actorName: null | string; mentioned: number; at: string; ref: null | string; threadId: string }[];
export type PostApiSupermeshTriggerReevaluateResponse = { triggerId: string; queued: false | true; already: false | true; outcome: "queued" | "rejected" | "skipped" | "already" | "deferred"; reason?: undefined | string; deliveries?: undefined | number };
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
      deliveries: { target: "user" | "reception" | "orchestrator" | "manager"; project?: undefined | string; ticketId?: undefined | string; status: "pending" | "done" | "stalled"; read: false | true; attempts?: undefined | number; error?: undefined | string }[];
      dispositions: { id: string; triggerId: string; stage: string; outcome: string; reason: string; at: string; ticketId: null | string }[];
      route: { requeued: false | true; requeuedAt: null | string; fanout: { ticketId: string; role: "follow" | "revive" | "attach"; createdAt: string }[]; handbacks: { ticketId: string; reason: string; at: string }[] };
      contexts: { relation: "correlation" | "context"; createdAt: string; thread: { id: string; kind: "issue" | "pull" | "chat" | "ci"; ref: string; title: string; triage: "pending" | "claimed" | "ignored"; project?: undefined | string; url?: undefined | string } & { channel: string } }[];
      canReevaluate: false | true;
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
      deliveries: { target: "user" | "reception" | "orchestrator" | "manager"; project?: undefined | string; ticketId?: undefined | string; status: "pending" | "done" | "stalled"; read: false | true; attempts?: undefined | number; error?: undefined | string }[];
      dispositions: { id: string; triggerId: string; stage: string; outcome: string; reason: string; at: string; ticketId: null | string }[];
      route: { requeued: false | true; requeuedAt: null | string; fanout: { ticketId: string; role: "follow" | "revive" | "attach"; createdAt: string }[]; handbacks: { ticketId: string; reason: string; at: string }[] };
      contexts: { relation: "correlation" | "context"; createdAt: string; thread: { id: string; kind: "issue" | "pull" | "chat" | "ci"; ref: string; title: string; triage: "pending" | "claimed" | "ignored"; project?: undefined | string; url?: undefined | string } & { channel: string } }[];
      canReevaluate: false | true;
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
export type GetApiSupermeshTopicDetailResponse = {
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
  deliveries: { target: "user" | "reception" | "orchestrator" | "manager"; project?: undefined | string; ticketId?: undefined | string; status: "pending" | "done" | "stalled"; read: false | true; attempts?: undefined | number; error?: undefined | string }[];
  dispositions: { id: string; triggerId: string; stage: string; outcome: string; reason: string; at: string; ticketId: null | string }[];
  route: { requeued: false | true; requeuedAt: null | string; fanout: { ticketId: string; role: "follow" | "revive" | "attach"; createdAt: string }[]; handbacks: { ticketId: string; reason: string; at: string }[] };
  contexts: { relation: "correlation" | "context"; createdAt: string; thread: { id: string; kind: "issue" | "pull" | "chat" | "ci"; ref: string; title: string; triage: "pending" | "claimed" | "ignored"; project?: undefined | string; url?: undefined | string } & { channel: string } }[];
  canReevaluate: false | true;
}[];
export type GetApiSupermeshTopicDetailQueryId = undefined | string;
export type GetApiSupermeshSubscriptionResponse = { createdAt: string; threadId: string; ticketId: string; relation: "context" | "source" | "followed"; ownsPullRequest: number }[];
export type GetApiSupermeshProcessingResponse = { paused: false | true; updatedAt: string };
export type PostApiSupermeshProcessingResponse = { paused: false | true; updatedAt: string; changed: false | true; resumedTriggers: number };
export type GetApiSupermeshChannelResponse = {
  id: string;
  kind: "ds-bot" | "feishu" | "qq" | "wechat" | "github" | "gitlab";
  category: "bot" | "chat" | "git";
  mainAgentId?: undefined | null | string;
  name: string;
  host: null | string;
  enabled: false | true;
  createdAt: string;
  configured: false | true;
  supported: false | true;
  hasCredential: false | true;
  credentialLocations?: undefined | { ref: string; source: "file" | "env" | "project-env" | "user-env" | "other" | "unset"; path?: undefined | string }[];
  status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
  commitName: string;
  commitEmail: string;
  commitEmailSuggestion: string;
  providerId: string;
  lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
  accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
  capabilities?: undefined | ("group" | "text" | "mention" | "history" | "native_question" | "room_workspace" | "bot_delegation" | "quote" | "thread" | "interactive_card" | "card_update" | "reaction" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "proactive" | "private_only")[];
  authMethods?: undefined | ("device" | "token" | "qr" | "app_secret" | "native")[];
  defaultHost?: undefined | null | string;
  supportsMultiInstance?: undefined | false | true;
  gitCapabilities?: undefined | { customHost: false | true; allowHttp?: undefined | false | true; deviceAuth: false | true; tokenAuth: false | true; pollInterval?: undefined | false | true };
  githubPool?:
    | undefined
    | {
        accounts: { id: string; login: string; providerId: string; source: "device" | "token" | "host_gh"; tokenKind: "oauth" | "classic_pat" | "fine_grained_pat" | "unknown"; oauthScopes: null | string; missingScopes: string[]; commitName: string; commitEmail: string; commitEmailSuggestion: string; credentialRef: string; hasCredential: false | true; createdAt: string; updatedAt: string }[];
        botAccountId: null | string;
        monitorAccountId: null | string;
        mergeMode: "bot" | "account" | "host_default";
        mergeAccountId: null | string;
        hostDefault: null | { cliInstalled: false | true; cliVersion: null | string; authenticated: false | true; login: null | string; error: null | string };
        rateLimit: null | { limit: null | number; remaining: null | number; resetAt: null | string; backoffUntil: null | string; effectiveIntervalSeconds: number; baseIntervalSeconds: number; throttled: false | true; updatedAt: null | string };
      };
  collectIntervalSeconds?: undefined | number;
  missingScopes?: undefined | string[];
  proactiveNote?: undefined | null | string;
  appId?: undefined | string;
  dsBotAvailable?: undefined | false | true;
  meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "override" | "workspace"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "disabled" | "matched" | "ambiguous" | "unregistered" | "unmatched" }[];
  knownRooms?: undefined | { chatId: string; name: string; chatMode?: undefined | "group" | "topic" }[];
  chatConfig?:
    | undefined
    | {
        scenarioPreset?: undefined | "quiet" | "smart" | "active" | "custom";
        groupListenMode: "all" | "allowlist";
        groups: {
          chatId: string;
          name?: undefined | string;
          enabled?: undefined | false | true;
          scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
          directEnabled?: undefined | false | true;
          publicGroupChatEnabled?: undefined | false | true;
          memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose" | "inherit";
          passiveGroupEnabled?: undefined | false | true;
          passiveIntervalSeconds?: undefined | number;
          passiveMessageCount?: undefined | number;
          passiveTicketPolicy?: undefined | "require_approval" | "auto_create";
          defaultProjectId?: undefined | string;
          chatPersonaMode?: undefined | "inherit" | "append" | "override";
          chatPersona?: undefined | string;
          quietHours?: undefined | { enabled: false | true; start: string; end: string };
          observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
        }[];
        access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
        observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; keywordCoalesceSeconds?: undefined | number; keywordBypassCooldown?: undefined | false | true; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] } };
        chatPersonaMode?: undefined | "inherit" | "append" | "override";
        chatPersona?: undefined | string;
        inboundDebounceSeconds?: undefined | number;
        quietHours?: undefined | { enabled: false | true; start: string; end: string };
        updatedAt?: undefined | string;
        directEnabled: false | true;
        publicGroupChatEnabled: false | true;
        memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose";
        passiveGroupEnabled: false | true;
        passiveIntervalSeconds: number;
        passiveMessageCount: number;
        passiveTicketPolicy: "require_approval" | "auto_create";
      };
  connectionStatus?: undefined | "disconnected" | "connecting" | "connected" | "error";
  connectionError?: undefined | null | string;
}[];
export type PostApiSupermeshChannelResponse = {
  channel: {
    id: string;
    kind: "ds-bot" | "feishu" | "qq" | "wechat" | "github" | "gitlab";
    category: "bot" | "chat" | "git";
    mainAgentId?: undefined | null | string;
    name: string;
    host: null | string;
    enabled: false | true;
    createdAt: string;
    configured: false | true;
    supported: false | true;
    hasCredential: false | true;
    credentialLocations?: undefined | { ref: string; source: "file" | "env" | "project-env" | "user-env" | "other" | "unset"; path?: undefined | string }[];
    status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
    commitName: string;
    commitEmail: string;
    commitEmailSuggestion: string;
    providerId: string;
    lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
    accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
    capabilities?: undefined | ("group" | "text" | "mention" | "history" | "native_question" | "room_workspace" | "bot_delegation" | "quote" | "thread" | "interactive_card" | "card_update" | "reaction" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "proactive" | "private_only")[];
    authMethods?: undefined | ("device" | "token" | "qr" | "app_secret" | "native")[];
    defaultHost?: undefined | null | string;
    supportsMultiInstance?: undefined | false | true;
    gitCapabilities?: undefined | { customHost: false | true; allowHttp?: undefined | false | true; deviceAuth: false | true; tokenAuth: false | true; pollInterval?: undefined | false | true };
    githubPool?:
      | undefined
      | {
          accounts: { id: string; login: string; providerId: string; source: "device" | "token" | "host_gh"; tokenKind: "oauth" | "classic_pat" | "fine_grained_pat" | "unknown"; oauthScopes: null | string; missingScopes: string[]; commitName: string; commitEmail: string; commitEmailSuggestion: string; credentialRef: string; hasCredential: false | true; createdAt: string; updatedAt: string }[];
          botAccountId: null | string;
          monitorAccountId: null | string;
          mergeMode: "bot" | "account" | "host_default";
          mergeAccountId: null | string;
          hostDefault: null | { cliInstalled: false | true; cliVersion: null | string; authenticated: false | true; login: null | string; error: null | string };
          rateLimit: null | { limit: null | number; remaining: null | number; resetAt: null | string; backoffUntil: null | string; effectiveIntervalSeconds: number; baseIntervalSeconds: number; throttled: false | true; updatedAt: null | string };
        };
    collectIntervalSeconds?: undefined | number;
    missingScopes?: undefined | string[];
    proactiveNote?: undefined | null | string;
    appId?: undefined | string;
    dsBotAvailable?: undefined | false | true;
    meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "override" | "workspace"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "disabled" | "matched" | "ambiguous" | "unregistered" | "unmatched" }[];
    knownRooms?: undefined | { chatId: string; name: string; chatMode?: undefined | "group" | "topic" }[];
    chatConfig?:
      | undefined
      | {
          scenarioPreset?: undefined | "quiet" | "smart" | "active" | "custom";
          groupListenMode: "all" | "allowlist";
          groups: {
            chatId: string;
            name?: undefined | string;
            enabled?: undefined | false | true;
            scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
            directEnabled?: undefined | false | true;
            publicGroupChatEnabled?: undefined | false | true;
            memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose" | "inherit";
            passiveGroupEnabled?: undefined | false | true;
            passiveIntervalSeconds?: undefined | number;
            passiveMessageCount?: undefined | number;
            passiveTicketPolicy?: undefined | "require_approval" | "auto_create";
            defaultProjectId?: undefined | string;
            chatPersonaMode?: undefined | "inherit" | "append" | "override";
            chatPersona?: undefined | string;
            quietHours?: undefined | { enabled: false | true; start: string; end: string };
            observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
          }[];
          access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
          observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; keywordCoalesceSeconds?: undefined | number; keywordBypassCooldown?: undefined | false | true; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] } };
          chatPersonaMode?: undefined | "inherit" | "append" | "override";
          chatPersona?: undefined | string;
          inboundDebounceSeconds?: undefined | number;
          quietHours?: undefined | { enabled: false | true; start: string; end: string };
          updatedAt?: undefined | string;
          directEnabled: false | true;
          publicGroupChatEnabled: false | true;
          memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose";
          passiveGroupEnabled: false | true;
          passiveIntervalSeconds: number;
          passiveMessageCount: number;
          passiveTicketPolicy: "require_approval" | "auto_create";
        };
    connectionStatus?: undefined | "disconnected" | "connecting" | "connected" | "error";
    connectionError?: undefined | null | string;
  };
};
export type DeleteApiSupermeshChannelidResponse = { removed: false | true };
export type PutApiSupermeshChannelidConfigurationResponse = {
  channel: {
    id: string;
    kind: "ds-bot" | "feishu" | "qq" | "wechat" | "github" | "gitlab";
    category: "bot" | "chat" | "git";
    mainAgentId?: undefined | null | string;
    name: string;
    host: null | string;
    enabled: false | true;
    createdAt: string;
    configured: false | true;
    supported: false | true;
    hasCredential: false | true;
    credentialLocations?: undefined | { ref: string; source: "file" | "env" | "project-env" | "user-env" | "other" | "unset"; path?: undefined | string }[];
    status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
    commitName: string;
    commitEmail: string;
    commitEmailSuggestion: string;
    providerId: string;
    lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
    accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
    capabilities?: undefined | ("group" | "text" | "mention" | "history" | "native_question" | "room_workspace" | "bot_delegation" | "quote" | "thread" | "interactive_card" | "card_update" | "reaction" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "proactive" | "private_only")[];
    authMethods?: undefined | ("device" | "token" | "qr" | "app_secret" | "native")[];
    defaultHost?: undefined | null | string;
    supportsMultiInstance?: undefined | false | true;
    gitCapabilities?: undefined | { customHost: false | true; allowHttp?: undefined | false | true; deviceAuth: false | true; tokenAuth: false | true; pollInterval?: undefined | false | true };
    githubPool?:
      | undefined
      | {
          accounts: { id: string; login: string; providerId: string; source: "device" | "token" | "host_gh"; tokenKind: "oauth" | "classic_pat" | "fine_grained_pat" | "unknown"; oauthScopes: null | string; missingScopes: string[]; commitName: string; commitEmail: string; commitEmailSuggestion: string; credentialRef: string; hasCredential: false | true; createdAt: string; updatedAt: string }[];
          botAccountId: null | string;
          monitorAccountId: null | string;
          mergeMode: "bot" | "account" | "host_default";
          mergeAccountId: null | string;
          hostDefault: null | { cliInstalled: false | true; cliVersion: null | string; authenticated: false | true; login: null | string; error: null | string };
          rateLimit: null | { limit: null | number; remaining: null | number; resetAt: null | string; backoffUntil: null | string; effectiveIntervalSeconds: number; baseIntervalSeconds: number; throttled: false | true; updatedAt: null | string };
        };
    collectIntervalSeconds?: undefined | number;
    missingScopes?: undefined | string[];
    proactiveNote?: undefined | null | string;
    appId?: undefined | string;
    dsBotAvailable?: undefined | false | true;
    meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "override" | "workspace"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "disabled" | "matched" | "ambiguous" | "unregistered" | "unmatched" }[];
    knownRooms?: undefined | { chatId: string; name: string; chatMode?: undefined | "group" | "topic" }[];
    chatConfig?:
      | undefined
      | {
          scenarioPreset?: undefined | "quiet" | "smart" | "active" | "custom";
          groupListenMode: "all" | "allowlist";
          groups: {
            chatId: string;
            name?: undefined | string;
            enabled?: undefined | false | true;
            scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
            directEnabled?: undefined | false | true;
            publicGroupChatEnabled?: undefined | false | true;
            memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose" | "inherit";
            passiveGroupEnabled?: undefined | false | true;
            passiveIntervalSeconds?: undefined | number;
            passiveMessageCount?: undefined | number;
            passiveTicketPolicy?: undefined | "require_approval" | "auto_create";
            defaultProjectId?: undefined | string;
            chatPersonaMode?: undefined | "inherit" | "append" | "override";
            chatPersona?: undefined | string;
            quietHours?: undefined | { enabled: false | true; start: string; end: string };
            observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
          }[];
          access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
          observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; keywordCoalesceSeconds?: undefined | number; keywordBypassCooldown?: undefined | false | true; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] } };
          chatPersonaMode?: undefined | "inherit" | "append" | "override";
          chatPersona?: undefined | string;
          inboundDebounceSeconds?: undefined | number;
          quietHours?: undefined | { enabled: false | true; start: string; end: string };
          updatedAt?: undefined | string;
          directEnabled: false | true;
          publicGroupChatEnabled: false | true;
          memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose";
          passiveGroupEnabled: false | true;
          passiveIntervalSeconds: number;
          passiveMessageCount: number;
          passiveTicketPolicy: "require_approval" | "auto_create";
        };
    connectionStatus?: undefined | "disconnected" | "connecting" | "connected" | "error";
    connectionError?: undefined | null | string;
  };
};
export type PutApiSupermeshChannelidAdministratorsResponse = { channelId: string; administrators: { enabled: false | true; id: string; channelId: string; createdAt: string; name: string; identity: string }[] };
export type DeleteApiSupermeshChannelidCredentialResponse = {
  channel: {
    id: string;
    kind: "ds-bot" | "feishu" | "qq" | "wechat" | "github" | "gitlab";
    category: "bot" | "chat" | "git";
    mainAgentId?: undefined | null | string;
    name: string;
    host: null | string;
    enabled: false | true;
    createdAt: string;
    configured: false | true;
    supported: false | true;
    hasCredential: false | true;
    credentialLocations?: undefined | { ref: string; source: "file" | "env" | "project-env" | "user-env" | "other" | "unset"; path?: undefined | string }[];
    status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
    commitName: string;
    commitEmail: string;
    commitEmailSuggestion: string;
    providerId: string;
    lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
    accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
    capabilities?: undefined | ("group" | "text" | "mention" | "history" | "native_question" | "room_workspace" | "bot_delegation" | "quote" | "thread" | "interactive_card" | "card_update" | "reaction" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "proactive" | "private_only")[];
    authMethods?: undefined | ("device" | "token" | "qr" | "app_secret" | "native")[];
    defaultHost?: undefined | null | string;
    supportsMultiInstance?: undefined | false | true;
    gitCapabilities?: undefined | { customHost: false | true; allowHttp?: undefined | false | true; deviceAuth: false | true; tokenAuth: false | true; pollInterval?: undefined | false | true };
    githubPool?:
      | undefined
      | {
          accounts: { id: string; login: string; providerId: string; source: "device" | "token" | "host_gh"; tokenKind: "oauth" | "classic_pat" | "fine_grained_pat" | "unknown"; oauthScopes: null | string; missingScopes: string[]; commitName: string; commitEmail: string; commitEmailSuggestion: string; credentialRef: string; hasCredential: false | true; createdAt: string; updatedAt: string }[];
          botAccountId: null | string;
          monitorAccountId: null | string;
          mergeMode: "bot" | "account" | "host_default";
          mergeAccountId: null | string;
          hostDefault: null | { cliInstalled: false | true; cliVersion: null | string; authenticated: false | true; login: null | string; error: null | string };
          rateLimit: null | { limit: null | number; remaining: null | number; resetAt: null | string; backoffUntil: null | string; effectiveIntervalSeconds: number; baseIntervalSeconds: number; throttled: false | true; updatedAt: null | string };
        };
    collectIntervalSeconds?: undefined | number;
    missingScopes?: undefined | string[];
    proactiveNote?: undefined | null | string;
    appId?: undefined | string;
    dsBotAvailable?: undefined | false | true;
    meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "override" | "workspace"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "disabled" | "matched" | "ambiguous" | "unregistered" | "unmatched" }[];
    knownRooms?: undefined | { chatId: string; name: string; chatMode?: undefined | "group" | "topic" }[];
    chatConfig?:
      | undefined
      | {
          scenarioPreset?: undefined | "quiet" | "smart" | "active" | "custom";
          groupListenMode: "all" | "allowlist";
          groups: {
            chatId: string;
            name?: undefined | string;
            enabled?: undefined | false | true;
            scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
            directEnabled?: undefined | false | true;
            publicGroupChatEnabled?: undefined | false | true;
            memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose" | "inherit";
            passiveGroupEnabled?: undefined | false | true;
            passiveIntervalSeconds?: undefined | number;
            passiveMessageCount?: undefined | number;
            passiveTicketPolicy?: undefined | "require_approval" | "auto_create";
            defaultProjectId?: undefined | string;
            chatPersonaMode?: undefined | "inherit" | "append" | "override";
            chatPersona?: undefined | string;
            quietHours?: undefined | { enabled: false | true; start: string; end: string };
            observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
          }[];
          access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
          observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; keywordCoalesceSeconds?: undefined | number; keywordBypassCooldown?: undefined | false | true; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] } };
          chatPersonaMode?: undefined | "inherit" | "append" | "override";
          chatPersona?: undefined | string;
          inboundDebounceSeconds?: undefined | number;
          quietHours?: undefined | { enabled: false | true; start: string; end: string };
          updatedAt?: undefined | string;
          directEnabled: false | true;
          publicGroupChatEnabled: false | true;
          memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose";
          passiveGroupEnabled: false | true;
          passiveIntervalSeconds: number;
          passiveMessageCount: number;
          passiveTicketPolicy: "require_approval" | "auto_create";
        };
    connectionStatus?: undefined | "disconnected" | "connecting" | "connected" | "error";
    connectionError?: undefined | null | string;
  };
};
export type DeleteApiSupermeshChannelDsBotRolebotIdResponse = {
  channel: {
    id: string;
    kind: "ds-bot" | "feishu" | "qq" | "wechat" | "github" | "gitlab";
    category: "bot" | "chat" | "git";
    mainAgentId?: undefined | null | string;
    name: string;
    host: null | string;
    enabled: false | true;
    createdAt: string;
    configured: false | true;
    supported: false | true;
    hasCredential: false | true;
    credentialLocations?: undefined | { ref: string; source: "file" | "env" | "project-env" | "user-env" | "other" | "unset"; path?: undefined | string }[];
    status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
    commitName: string;
    commitEmail: string;
    commitEmailSuggestion: string;
    providerId: string;
    lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
    accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
    capabilities?: undefined | ("group" | "text" | "mention" | "history" | "native_question" | "room_workspace" | "bot_delegation" | "quote" | "thread" | "interactive_card" | "card_update" | "reaction" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "proactive" | "private_only")[];
    authMethods?: undefined | ("device" | "token" | "qr" | "app_secret" | "native")[];
    defaultHost?: undefined | null | string;
    supportsMultiInstance?: undefined | false | true;
    gitCapabilities?: undefined | { customHost: false | true; allowHttp?: undefined | false | true; deviceAuth: false | true; tokenAuth: false | true; pollInterval?: undefined | false | true };
    githubPool?:
      | undefined
      | {
          accounts: { id: string; login: string; providerId: string; source: "device" | "token" | "host_gh"; tokenKind: "oauth" | "classic_pat" | "fine_grained_pat" | "unknown"; oauthScopes: null | string; missingScopes: string[]; commitName: string; commitEmail: string; commitEmailSuggestion: string; credentialRef: string; hasCredential: false | true; createdAt: string; updatedAt: string }[];
          botAccountId: null | string;
          monitorAccountId: null | string;
          mergeMode: "bot" | "account" | "host_default";
          mergeAccountId: null | string;
          hostDefault: null | { cliInstalled: false | true; cliVersion: null | string; authenticated: false | true; login: null | string; error: null | string };
          rateLimit: null | { limit: null | number; remaining: null | number; resetAt: null | string; backoffUntil: null | string; effectiveIntervalSeconds: number; baseIntervalSeconds: number; throttled: false | true; updatedAt: null | string };
        };
    collectIntervalSeconds?: undefined | number;
    missingScopes?: undefined | string[];
    proactiveNote?: undefined | null | string;
    appId?: undefined | string;
    dsBotAvailable?: undefined | false | true;
    meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "override" | "workspace"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "disabled" | "matched" | "ambiguous" | "unregistered" | "unmatched" }[];
    knownRooms?: undefined | { chatId: string; name: string; chatMode?: undefined | "group" | "topic" }[];
    chatConfig?:
      | undefined
      | {
          scenarioPreset?: undefined | "quiet" | "smart" | "active" | "custom";
          groupListenMode: "all" | "allowlist";
          groups: {
            chatId: string;
            name?: undefined | string;
            enabled?: undefined | false | true;
            scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
            directEnabled?: undefined | false | true;
            publicGroupChatEnabled?: undefined | false | true;
            memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose" | "inherit";
            passiveGroupEnabled?: undefined | false | true;
            passiveIntervalSeconds?: undefined | number;
            passiveMessageCount?: undefined | number;
            passiveTicketPolicy?: undefined | "require_approval" | "auto_create";
            defaultProjectId?: undefined | string;
            chatPersonaMode?: undefined | "inherit" | "append" | "override";
            chatPersona?: undefined | string;
            quietHours?: undefined | { enabled: false | true; start: string; end: string };
            observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
          }[];
          access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
          observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; keywordCoalesceSeconds?: undefined | number; keywordBypassCooldown?: undefined | false | true; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] } };
          chatPersonaMode?: undefined | "inherit" | "append" | "override";
          chatPersona?: undefined | string;
          inboundDebounceSeconds?: undefined | number;
          quietHours?: undefined | { enabled: false | true; start: string; end: string };
          updatedAt?: undefined | string;
          directEnabled: false | true;
          publicGroupChatEnabled: false | true;
          memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose";
          passiveGroupEnabled: false | true;
          passiveIntervalSeconds: number;
          passiveMessageCount: number;
          passiveTicketPolicy: "require_approval" | "auto_create";
        };
    connectionStatus?: undefined | "disconnected" | "connecting" | "connected" | "error";
    connectionError?: undefined | null | string;
  };
};
export type PostApiSupermeshChannelidAuthenticationResponse = { id: string; channelId: string; status: "pending" | "failed" | "succeeded"; output: string; verificationUri?: undefined | string; userCode?: undefined | string; qrCodeDataUrl?: undefined | string; qrUrl?: undefined | string; qrStatus?: undefined | "wait" | "scanned"; error?: undefined | string; account?: undefined | { login: string } };
export type DeleteApiSupermeshChannelidAuthenticationResponse = { cancelled: true };
export type GetApiSupermeshChannelidAuthenticationauthenticationIdResponse = { id: string; channelId: string; status: "pending" | "failed" | "succeeded"; output: string; verificationUri?: undefined | string; userCode?: undefined | string; qrCodeDataUrl?: undefined | string; qrUrl?: undefined | string; qrStatus?: undefined | "wait" | "scanned"; error?: undefined | string; account?: undefined | { login: string } };
export type PostApiSupermeshChannelidAccountImportHostResponse = {
  channel: {
    id: string;
    kind: "ds-bot" | "feishu" | "qq" | "wechat" | "github" | "gitlab";
    category: "bot" | "chat" | "git";
    mainAgentId?: undefined | null | string;
    name: string;
    host: null | string;
    enabled: false | true;
    createdAt: string;
    configured: false | true;
    supported: false | true;
    hasCredential: false | true;
    credentialLocations?: undefined | { ref: string; source: "file" | "env" | "project-env" | "user-env" | "other" | "unset"; path?: undefined | string }[];
    status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
    commitName: string;
    commitEmail: string;
    commitEmailSuggestion: string;
    providerId: string;
    lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
    accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
    capabilities?: undefined | ("group" | "text" | "mention" | "history" | "native_question" | "room_workspace" | "bot_delegation" | "quote" | "thread" | "interactive_card" | "card_update" | "reaction" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "proactive" | "private_only")[];
    authMethods?: undefined | ("device" | "token" | "qr" | "app_secret" | "native")[];
    defaultHost?: undefined | null | string;
    supportsMultiInstance?: undefined | false | true;
    gitCapabilities?: undefined | { customHost: false | true; allowHttp?: undefined | false | true; deviceAuth: false | true; tokenAuth: false | true; pollInterval?: undefined | false | true };
    githubPool?:
      | undefined
      | {
          accounts: { id: string; login: string; providerId: string; source: "device" | "token" | "host_gh"; tokenKind: "oauth" | "classic_pat" | "fine_grained_pat" | "unknown"; oauthScopes: null | string; missingScopes: string[]; commitName: string; commitEmail: string; commitEmailSuggestion: string; credentialRef: string; hasCredential: false | true; createdAt: string; updatedAt: string }[];
          botAccountId: null | string;
          monitorAccountId: null | string;
          mergeMode: "bot" | "account" | "host_default";
          mergeAccountId: null | string;
          hostDefault: null | { cliInstalled: false | true; cliVersion: null | string; authenticated: false | true; login: null | string; error: null | string };
          rateLimit: null | { limit: null | number; remaining: null | number; resetAt: null | string; backoffUntil: null | string; effectiveIntervalSeconds: number; baseIntervalSeconds: number; throttled: false | true; updatedAt: null | string };
        };
    collectIntervalSeconds?: undefined | number;
    missingScopes?: undefined | string[];
    proactiveNote?: undefined | null | string;
    appId?: undefined | string;
    dsBotAvailable?: undefined | false | true;
    meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "override" | "workspace"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "disabled" | "matched" | "ambiguous" | "unregistered" | "unmatched" }[];
    knownRooms?: undefined | { chatId: string; name: string; chatMode?: undefined | "group" | "topic" }[];
    chatConfig?:
      | undefined
      | {
          scenarioPreset?: undefined | "quiet" | "smart" | "active" | "custom";
          groupListenMode: "all" | "allowlist";
          groups: {
            chatId: string;
            name?: undefined | string;
            enabled?: undefined | false | true;
            scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
            directEnabled?: undefined | false | true;
            publicGroupChatEnabled?: undefined | false | true;
            memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose" | "inherit";
            passiveGroupEnabled?: undefined | false | true;
            passiveIntervalSeconds?: undefined | number;
            passiveMessageCount?: undefined | number;
            passiveTicketPolicy?: undefined | "require_approval" | "auto_create";
            defaultProjectId?: undefined | string;
            chatPersonaMode?: undefined | "inherit" | "append" | "override";
            chatPersona?: undefined | string;
            quietHours?: undefined | { enabled: false | true; start: string; end: string };
            observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
          }[];
          access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
          observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; keywordCoalesceSeconds?: undefined | number; keywordBypassCooldown?: undefined | false | true; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] } };
          chatPersonaMode?: undefined | "inherit" | "append" | "override";
          chatPersona?: undefined | string;
          inboundDebounceSeconds?: undefined | number;
          quietHours?: undefined | { enabled: false | true; start: string; end: string };
          updatedAt?: undefined | string;
          directEnabled: false | true;
          publicGroupChatEnabled: false | true;
          memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose";
          passiveGroupEnabled: false | true;
          passiveIntervalSeconds: number;
          passiveMessageCount: number;
          passiveTicketPolicy: "require_approval" | "auto_create";
        };
    connectionStatus?: undefined | "disconnected" | "connecting" | "connected" | "error";
    connectionError?: undefined | null | string;
  };
  account: { id: string; login: string };
};
export type DeleteApiSupermeshChannelidAccountaccountIdResponse = {
  channel: {
    id: string;
    kind: "ds-bot" | "feishu" | "qq" | "wechat" | "github" | "gitlab";
    category: "bot" | "chat" | "git";
    mainAgentId?: undefined | null | string;
    name: string;
    host: null | string;
    enabled: false | true;
    createdAt: string;
    configured: false | true;
    supported: false | true;
    hasCredential: false | true;
    credentialLocations?: undefined | { ref: string; source: "file" | "env" | "project-env" | "user-env" | "other" | "unset"; path?: undefined | string }[];
    status: "online" | "offline" | "disabled" | "unsupported" | "unconfigured";
    commitName: string;
    commitEmail: string;
    commitEmailSuggestion: string;
    providerId: string;
    lastDrop: null | { reason: string; actor: string; senderId?: undefined | string; at: string };
    accounts: { id: string; channelId: string; role: "bot" | "admin"; name: string; avatar: null | string; status: "online" | "offline"; createdAt: string }[];
    capabilities?: undefined | ("group" | "text" | "mention" | "history" | "native_question" | "room_workspace" | "bot_delegation" | "quote" | "thread" | "interactive_card" | "card_update" | "reaction" | "inline_keyboard" | "image_attachment" | "file_attachment" | "qr_bind" | "streaming" | "proactive" | "private_only")[];
    authMethods?: undefined | ("device" | "token" | "qr" | "app_secret" | "native")[];
    defaultHost?: undefined | null | string;
    supportsMultiInstance?: undefined | false | true;
    gitCapabilities?: undefined | { customHost: false | true; allowHttp?: undefined | false | true; deviceAuth: false | true; tokenAuth: false | true; pollInterval?: undefined | false | true };
    githubPool?:
      | undefined
      | {
          accounts: { id: string; login: string; providerId: string; source: "device" | "token" | "host_gh"; tokenKind: "oauth" | "classic_pat" | "fine_grained_pat" | "unknown"; oauthScopes: null | string; missingScopes: string[]; commitName: string; commitEmail: string; commitEmailSuggestion: string; credentialRef: string; hasCredential: false | true; createdAt: string; updatedAt: string }[];
          botAccountId: null | string;
          monitorAccountId: null | string;
          mergeMode: "bot" | "account" | "host_default";
          mergeAccountId: null | string;
          hostDefault: null | { cliInstalled: false | true; cliVersion: null | string; authenticated: false | true; login: null | string; error: null | string };
          rateLimit: null | { limit: null | number; remaining: null | number; resetAt: null | string; backoffUntil: null | string; effectiveIntervalSeconds: number; baseIntervalSeconds: number; throttled: false | true; updatedAt: null | string };
        };
    collectIntervalSeconds?: undefined | number;
    missingScopes?: undefined | string[];
    proactiveNote?: undefined | null | string;
    appId?: undefined | string;
    dsBotAvailable?: undefined | false | true;
    meshRooms?: undefined | { chatId: string; name: string; directories: string[]; projectSource: "none" | "override" | "workspace"; projects: { id: string; name: string }[]; defaultProjectId?: undefined | string; projectStatus: "none" | "disabled" | "matched" | "ambiguous" | "unregistered" | "unmatched" }[];
    knownRooms?: undefined | { chatId: string; name: string; chatMode?: undefined | "group" | "topic" }[];
    chatConfig?:
      | undefined
      | {
          scenarioPreset?: undefined | "quiet" | "smart" | "active" | "custom";
          groupListenMode: "all" | "allowlist";
          groups: {
            chatId: string;
            name?: undefined | string;
            enabled?: undefined | false | true;
            scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
            directEnabled?: undefined | false | true;
            publicGroupChatEnabled?: undefined | false | true;
            memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose" | "inherit";
            passiveGroupEnabled?: undefined | false | true;
            passiveIntervalSeconds?: undefined | number;
            passiveMessageCount?: undefined | number;
            passiveTicketPolicy?: undefined | "require_approval" | "auto_create";
            defaultProjectId?: undefined | string;
            chatPersonaMode?: undefined | "inherit" | "append" | "override";
            chatPersona?: undefined | string;
            quietHours?: undefined | { enabled: false | true; start: string; end: string };
            observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
          }[];
          access: { allowUsers: string[]; denyUsers: string[]; bindings?: undefined | { account: string; userIds: string[] }[] };
          observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; keywordCoalesceSeconds?: undefined | number; keywordBypassCooldown?: undefined | false | true; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] } };
          chatPersonaMode?: undefined | "inherit" | "append" | "override";
          chatPersona?: undefined | string;
          inboundDebounceSeconds?: undefined | number;
          quietHours?: undefined | { enabled: false | true; start: string; end: string };
          updatedAt?: undefined | string;
          directEnabled: false | true;
          publicGroupChatEnabled: false | true;
          memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose";
          passiveGroupEnabled: false | true;
          passiveIntervalSeconds: number;
          passiveMessageCount: number;
          passiveTicketPolicy: "require_approval" | "auto_create";
        };
    connectionStatus?: undefined | "disconnected" | "connecting" | "connected" | "error";
    connectionError?: undefined | null | string;
  };
};
export type GetApiSupermeshChannelidDiagnosticsResponse = { cliInstalled: false | true; cliVersion: null | string; proxyConfigured: false | true; proxyReachable: false | true; proxyError: null | string; hostDefault: { cliInstalled: false | true; cliVersion: null | string; authenticated: false | true; login: null | string; error: null | string } };
export type GetApiSupermeshChatAdminBindResponse = { tokens: { id: string; codeHint: string; channelId?: undefined | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; account?: undefined | string; status: "pending" | "used" | "expired" | "revoked"; createdAt: string; expiresAt: string; usedAt?: undefined | string; boundChannelId?: undefined | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; boundSenderId?: undefined | string; boundSenderName?: undefined | string }[] };
export type GetApiSupermeshChatAdminBindQueryChannel = undefined | string;
export type PostApiSupermeshChatAdminBindResponse = { token: { id: string; codeHint: string; channelId?: undefined | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; account?: undefined | string; status: "pending" | "used" | "expired" | "revoked"; createdAt: string; expiresAt: string; usedAt?: undefined | string; boundChannelId?: undefined | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; boundSenderId?: undefined | string; boundSenderName?: undefined | string }; code: string };
export type DeleteApiSupermeshChatAdminBindidResponse = { ok: false | true };
export type GetApiSupermeshChatMemberResponse = { channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; members: { boundAccount?: undefined | string; senderId: string; senderName: string; scope: "group" | "direct"; chatId: string; chatTitle?: undefined | string; lastSeenAt: string; lastDroppedReason?: undefined | "user_denied" | "user_not_allowed" }[] };
export type GetApiSupermeshChatMemberQueryChannel = undefined | string;
export type GetApiSupermeshChatRoomResponse = {
  channels: { channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; name: string; enabled: false | true; connectionStatus: "disconnected" | "connecting" | "connected" | "error"; observerEnabled: false | true; budget: { used: number; limit: number; remaining: null | number; windowResetAt: null | string }; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] } }[];
  rooms: {
    channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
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
      phase: "idle" | "disabled" | "buffered" | "evaluating" | "cooldown";
      evaluating?: undefined | { startedAt: string; messageCount: number; triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword" };
      bufferedCount: number;
      firstBufferedAt?: undefined | string;
      lastBufferedAt?: undefined | string;
      readinessReason: "count" | "interval" | "force_count" | "force_wait" | "keyword" | "empty" | "below_threshold" | "quiet_debounce" | "keyword_coalesce";
      nextEvaluateAt?: undefined | null | string;
      cooldownUntil?: undefined | null | string;
      lastRun?:
        | undefined
        | {
            id: string;
            channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
            chatId: string;
            chatTitle?: undefined | string;
            startedAt: string;
            finishedAt: string;
            durationMs: number;
            triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword";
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
    channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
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
      phase: "idle" | "disabled" | "buffered" | "evaluating" | "cooldown";
      evaluating?: undefined | { startedAt: string; messageCount: number; triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword" };
      bufferedCount: number;
      firstBufferedAt?: undefined | string;
      lastBufferedAt?: undefined | string;
      readinessReason: "count" | "interval" | "force_count" | "force_wait" | "keyword" | "empty" | "below_threshold" | "quiet_debounce" | "keyword_coalesce";
      nextEvaluateAt?: undefined | null | string;
      cooldownUntil?: undefined | null | string;
      lastRun?:
        | undefined
        | {
            id: string;
            channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
            chatId: string;
            chatTitle?: undefined | string;
            startedAt: string;
            finishedAt: string;
            durationMs: number;
            triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword";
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
  channel: { channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; name: string; enabled: false | true; connectionStatus: "disconnected" | "connecting" | "connected" | "error"; observerEnabled: false | true; budget: { used: number; limit: number; remaining: null | number; windowResetAt: null | string }; criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] } };
  policy: { directEnabled: false | true; passiveGroupEnabled: false | true; passiveIntervalSeconds: number; passiveMessageCount: number; passiveTicketPolicy: "require_approval" | "auto_create"; defaultProjectId?: undefined | string; observer: { enabled: false | true; quietSeconds: number; forceMessageCount: number; forceWaitSeconds: number; cooldownSeconds: number; hourlyBudget: number; keywordCoalesceSeconds?: undefined | number; keywordBypassCooldown?: undefined | false | true } };
  rules: {
    channelCriteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] };
    groupCriteria: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
    effectiveCriteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] };
    inheritedFocusTopics: string[];
    ownFocusTopics: string[];
    inheritedIgnoreTopics: string[];
    ownIgnoreTopics: string[];
    inheritedTriggerKeywords?: undefined | string[];
    ownTriggerKeywords?: undefined | string[];
    changes: { id: string; channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; chatId?: undefined | string; scope: "channel" | "group"; actor: "reception" | "human" | "orchestrator"; reason: string; at: string; before: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] }; after: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] } }[];
  };
  totalMessages: number;
  dismissedCount: number;
  messages: { messageId: string; senderId: string; senderName: string; isBot: false | true; text: string; createdAt: string; status: "bot" | "followed" | "direct" | "buffered" | "dismissed" | "notified" | "archived"; kind?: undefined | "approval" | "ask" | "notice"; imagePaths?: undefined | string[]; imageUrls?: undefined | string[]; attachments?: undefined | { kind: "file" | "video" | "audio"; fileName?: undefined | string; mimeType?: undefined | string; size?: undefined | number; localPath?: undefined | string; error?: undefined | string }[]; replyToMessageId?: undefined | string; rootId?: undefined | string; dismissedReason?: undefined | string; runId?: undefined | string; runTitle?: undefined | string; triggerId?: undefined | string; threadId?: undefined | string }[];
  runs: {
    id: string;
    channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
    chatId: string;
    chatTitle?: undefined | string;
    startedAt: string;
    finishedAt: string;
    durationMs: number;
    triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword";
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
        channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
        chatId: string;
        chatTitle?: undefined | string;
        startedAt: string;
        finishedAt: string;
        durationMs: number;
        triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword";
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
  change: { id: string; channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; chatId?: undefined | string; scope: "channel" | "group"; actor: "reception" | "human" | "orchestrator"; reason: string; at: string; before: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] }; after: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] } };
  notes?: undefined | string[];
  channelId: "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
  name: string;
  channelEnabled: false | true;
  connectionStatus: "disconnected" | "connecting" | "connected" | "error";
  observerEnabled: false | true;
  passiveGroupEnabled?: undefined | false | true;
  passiveIntervalSeconds?: undefined | number;
  passiveMessageCount?: undefined | number;
  quietSeconds?: undefined | number;
  cooldownSeconds?: undefined | number;
  hourlyBudget?: undefined | number;
  budget: { used: number; limit: number; remaining: null | number; windowResetAt: null | string };
  criteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] };
  groups: {
    chatId: string;
    name?: undefined | string;
    enabled: false | true;
    passiveGroupEnabled: false | true;
    scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
    passiveIntervalSeconds?: undefined | number;
    passiveMessageCount?: undefined | number;
    defaultProjectId?: undefined | string;
    observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
    effectiveCriteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] };
    live?:
      | undefined
      | {
          phase: "idle" | "disabled" | "buffered" | "evaluating" | "cooldown";
          evaluating?: undefined | { startedAt: string; messageCount: number; triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword" };
          bufferedCount: number;
          firstBufferedAt?: undefined | string;
          lastBufferedAt?: undefined | string;
          readinessReason: "count" | "interval" | "force_count" | "force_wait" | "keyword" | "empty" | "below_threshold" | "quiet_debounce" | "keyword_coalesce";
          nextEvaluateAt?: undefined | null | string;
          cooldownUntil?: undefined | null | string;
          lastRun?:
            | undefined
            | {
                id: string;
                channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
                chatId: string;
                chatTitle?: undefined | string;
                startedAt: string;
                finishedAt: string;
                durationMs: number;
                triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword";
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
        scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
        passiveIntervalSeconds?: undefined | number;
        passiveMessageCount?: undefined | number;
        defaultProjectId?: undefined | string;
        observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
        effectiveCriteria: { instructions: string; focusTopics: string[]; ignoreTopics: string[]; triggerKeywords?: undefined | string[] };
        live?:
          | undefined
          | {
              phase: "idle" | "disabled" | "buffered" | "evaluating" | "cooldown";
              evaluating?: undefined | { startedAt: string; messageCount: number; triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword" };
              bufferedCount: number;
              firstBufferedAt?: undefined | string;
              lastBufferedAt?: undefined | string;
              readinessReason: "count" | "interval" | "force_count" | "force_wait" | "keyword" | "empty" | "below_threshold" | "quiet_debounce" | "keyword_coalesce";
              nextEvaluateAt?: undefined | null | string;
              cooldownUntil?: undefined | null | string;
              lastRun?:
                | undefined
                | {
                    id: string;
                    channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
                    chatId: string;
                    chatTitle?: undefined | string;
                    startedAt: string;
                    finishedAt: string;
                    durationMs: number;
                    triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword";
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
        channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
        chatId: string;
        chatTitle?: undefined | string;
        startedAt: string;
        finishedAt: string;
        durationMs: number;
        triggerReason: "manual" | "count" | "interval" | "force_count" | "force_wait" | "keyword";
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
  recentChanges: { id: string; channelId: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; chatId?: undefined | string; scope: "channel" | "group"; actor: "reception" | "human" | "orchestrator"; reason: string; at: string; before: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] }; after: { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] } }[];
};
export type GetApiSupermeshSettingResponse = {
  defaultReposBaseDir: string;
  defaultModel: null | { provider: string; model: string; reasoningEffort?: undefined | string };
  models: { reception: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
  memoryLimits: { maxEntries: number; maxEntryChars: number; maxTotalChars: number };
  workerPreset: null | string;
  publicBaseUrl: null | string;
  reposBaseDir: null | string;
  administrators: string[];
  inferred: "auto" | "observe" | "off";
  maxWorkers: number;
  humanReservedSlots: number;
  backgroundLimitMinutes: number;
  autoMerge: false | true;
  autoMergeMaxLines: number;
  autoArchiveWorkers: false | true;
  inboxPush: false | true;
  uiVideoDemo: false | true;
  deliveryMaxAttempts: number;
  deliveryRetryCeilingSeconds: number;
  collectIntervalSeconds: number;
  worktreeHooks: { start: null | { command: string; timeoutSeconds: number }; end: null | { onlyWhenChanged: false | true; onFailure: "keep" | "continue"; command: string; timeoutSeconds: number } };
  updatedAt: string;
};
export type PatchApiSupermeshSettingResponse = {
  defaultModel: null | { provider: string; model: string; reasoningEffort?: undefined | string };
  models: { reception: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
  memoryLimits: { maxEntries: number; maxEntryChars: number; maxTotalChars: number };
  workerPreset: null | string;
  publicBaseUrl: null | string;
  reposBaseDir: null | string;
  administrators: string[];
  inferred: "auto" | "observe" | "off";
  maxWorkers: number;
  humanReservedSlots: number;
  backgroundLimitMinutes: number;
  autoMerge: false | true;
  autoMergeMaxLines: number;
  autoArchiveWorkers: false | true;
  inboxPush: false | true;
  uiVideoDemo: false | true;
  deliveryMaxAttempts: number;
  deliveryRetryCeilingSeconds: number;
  collectIntervalSeconds: number;
  worktreeHooks: { start: null | { command: string; timeoutSeconds: number }; end: null | { onlyWhenChanged: false | true; onFailure: "keep" | "continue"; command: string; timeoutSeconds: number } };
  updatedAt: string;
};
export type GetApiSupermeshMainAgentResponse = { id: string; name: string; description: string; isDefault: false | true; enabled: false | true; persona: string; orchestratorSessionId: null | string; receptionSessionId: null | string; modelOverrides: { reception?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string } }; channelIds: string[]; visibleProjectIds: string[]; createdAt: string; updatedAt: string }[];
export type PostApiSupermeshMainAgentResponse = { id: string; name: string; description: string; isDefault: false | true; enabled: false | true; persona: string; orchestratorSessionId: null | string; receptionSessionId: null | string; modelOverrides: { reception?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string } }; channelIds: string[]; visibleProjectIds: string[]; createdAt: string; updatedAt: string };
export type PatchApiSupermeshMainAgentidResponse = { id: string; name: string; description: string; isDefault: false | true; enabled: false | true; persona: string; orchestratorSessionId: null | string; receptionSessionId: null | string; modelOverrides: { reception?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string } }; channelIds: string[]; visibleProjectIds: string[]; createdAt: string; updatedAt: string };
export type DeleteApiSupermeshMainAgentidResponse = { removed: false | true };
export type GetApiSupermeshMainAgentidMemoryResponse = { mainAgentId: string; filePath: string; markdown: string; entries: { id: string; section: "groups" | "facts" | "people" | "decisions"; content: string; updatedAt: string }[]; quota: { entries: number; maxEntries: number; totalChars: number; maxTotalChars: number; maxEntryChars: number }; limitsSource: "override" | "global" };
export type PutApiSupermeshMainAgentidMemoryResponse = { mainAgentId: string; filePath: string; markdown: string; entries: { id: string; section: "groups" | "facts" | "people" | "decisions"; content: string; updatedAt: string }[]; quota: { entries: number; maxEntries: number; totalChars: number; maxTotalChars: number; maxEntryChars: number }; limitsSource: "override" | "global" };
export type GetApiSupermeshAgentModelResponse = {
  defaultModel: null | { provider: string; model: string; reasoningEffort?: undefined | string };
  resolvedDefault: null | { provider: string; model: string; reasoningEffort?: undefined | string };
  defaultSource: "none" | "configured" | "auto_deepseek_flash" | "dsh_default";
  models: { reception: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
  effectiveModels: { reception: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
};
export type PatchApiSupermeshAgentModelResponse = {
  defaultModel: null | { provider: string; model: string; reasoningEffort?: undefined | string };
  resolvedDefault: null | { provider: string; model: string; reasoningEffort?: undefined | string };
  defaultSource: "none" | "configured" | "auto_deepseek_flash" | "dsh_default";
  models: { reception: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
  effectiveModels: { reception: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
};
export type GetApiSupermeshAgentModelCatalogResponse = { default: { provider: string; model: string; reasoningEffort?: undefined | (string & { "__@BRAND@15432": "ReasoningEffortId" }) }; routableProviders: string[]; groups: { id: string; name: string; models: { id: string; name: string; description?: undefined | string; reasoning?: undefined | { efforts: { id: string; name: string; description?: undefined | string }[]; defaultEffort?: undefined | string }; badge?: undefined | { text: string | { en: string; [key: string]: string }; tone: "neutral" | "info" | "success" | "warning" } }[] }[]; failures: { id: string; name: string; message: string }[] };
export type GetApiSupermeshAgentPresetResponse = { selected: null | string; defaultId: null | string; presets: { id: string; isDefault: false | true; name?: undefined | string; description?: undefined | string; broken?: undefined | string }[] };
export type PatchApiSupermeshAgentPresetResponse = { selected: null | string };
export type PutApiSupermeshSessionOrchestratorResponse = { sessionId: string };
export type GetApiSupermeshSessionRoleResponse = { sessions: ({ sessionId: string; role: "reception"; mainAgentId?: undefined | string } | { sessionId: string; role: "orchestrator"; mainAgentId?: undefined | string } | { sessionId: string; role: "manager" } | { sessionId: string; role: "worker" })[] };
export type GetApiSupermeshSessionidContextResponse = { text: string; next_offset: null | number; sessionId: string; role: "reception" | "worker" | "orchestrator" | "manager"; pendingCount: number };
export type GetApiSupermeshSessionidMailboxResponse = {
  mailbox: null | {
    sessionId: string;
    role: "reception" | "orchestrator" | "manager";
    projects: { id: string; name: string; directory: string; remoteUrl: null | string; repository: null | string; repositories: { monorepo?: undefined | string; id: string; name: string; slug: string; directory: string; remoteUrl: null | string; defaultBranch: null | string; sourceKind: "local" | "clone" | "init"; repository: null | string }[] }[];
    pendingCount: number;
    messages: {
      followup?: undefined | { relation: null | "context" | "source" | "followed"; state: "claimed" | "context" | "delivered" | "released" | "read" | "handed-back" | "returned" | "resolved"; read: false | true; claimed: false | true; owners: { ticketId: string; role: "manager"; read: false | true; claimed: false | true }[]; owner: null | { role: "orchestrator" | "manager"; ticketId: null | string }; ownerRole: null | "orchestrator" | "manager"; ownerTicketId: null | string; needsAction: false | true };
      projectId: null | string;
      contexts?: undefined | { relation: string; via: "trigger" | "ticket"; thread: { id: string; channelId: string; kind: "issue" | "pull" | "chat" | "ci"; refId: string; title: string; url: null | string; triage: "pending" | "claimed" | "ignored"; projectId: null | string; repository: null | string; project: null | { id: string; name: string; enabled: false | true } } }[];
      chatContext?: undefined | { channel: "ds-bot" | `ds-bot:${string}` | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`; scope: "group" | "direct"; chatId: string; recentMessages: { senderName: string; isBot: false | true; text: string; createdAt: string }[]; persona?: undefined | string; replyBudgetHint?: undefined | string };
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
            permission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose";
            canReadRepo?: undefined | false | true;
            canPropose?: undefined | false | true;
            canDispatch?: undefined | false | true;
            scope?: undefined | "group" | "direct";
            round?: undefined | { mode: "direct" | "ordered"; startSeq: number; seat?: undefined | { index: number; total: number }; order: { id: string; name: string; self?: undefined | false | true; status?: undefined | string }[]; messages: { seq: number; speaker: string; text: string; isBot?: undefined | false | true; self?: undefined | false | true; createdAt?: undefined | string }[]; previousRound?: undefined | { from: number; to: number } };
            dispositions?: undefined | { id: string; triggerId: string; stage: string; outcome: string; reason: string; at: string; ticketId: null | string }[];
            route?: undefined | { requeued: false | true; requeuedAt: null | string; fanout: { ticketId: string; role: "follow" | "revive" | "attach"; createdAt: string }[]; handbacks: { ticketId: string; reason: string; at: string }[] };
          };
      authorization?: undefined | { state: "pending" | "denied" | "allowed"; basis: string; reason: null | string; recheckedAt?: undefined | string; policyDigest: string };
      answer: null | string;
      id: string;
      seq: number;
      mainAgentId: null | string;
      status: "pending" | "done" | "cancelled";
      deliveryState: "cancelled" | "none" | "queued" | "sending" | "sent" | "failed";
      kind: "trigger" | "ticket" | "ask" | "notice";
      dedupeKey: null | string;
      channelId: null | string;
      targetType: null | "bot" | "group";
      targetId: null | string;
      externalMessageId: null | string;
      actionKind: null | string;
      actionPayload: null | string;
      title: null | string;
      message: string;
      createdAt: string;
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
      type: "user" | "reception" | "orchestrator" | "manager";
      origin: "reception" | "channel" | "worker" | "system" | "orchestrator" | "manager";
      answeredBy: null | "user" | "reception" | "worker" | "orchestrator" | "manager";
      replyPurpose: null | "notice" | "ack" | "answer" | "result" | "attention";
    }[];
  };
};
export type PatchApiSupermeshSessionidMailboxmessageIdResponse = { completed: number };

export interface PostApiSupermeshProjectBody {
  name: string;
  defaultMainAgentId?: undefined | null | string;
  enabled?: undefined | false | true;
  monitorEnabled?: undefined | false | true;
  monitorAccountId?: undefined | null | string;
  worktreeHooks?: undefined | null | { mode: "disabled" | "inherit" | "override"; start?: undefined | null | { command: string; timeoutSeconds: number }; end?: undefined | null | { onlyWhenChanged: false | true; onFailure: "keep" | "continue"; command: string; timeoutSeconds: number } };
  uiVideoDemo?: undefined | null | false | true;
  visibleMainAgentIds?: undefined | string[];
}
export interface PatchApiSupermeshProjectidBody {
  name?: undefined | string;
  enabled?: undefined | false | true;
  monitorEnabled?: undefined | false | true;
  monitorAccountId?: undefined | null | string;
  worktreeHooks?: undefined | null | { mode: "disabled" | "inherit" | "override"; start?: undefined | null | { command: string; timeoutSeconds: number }; end?: undefined | null | { onlyWhenChanged: false | true; onFailure: "keep" | "continue"; command: string; timeoutSeconds: number } };
  defaultMainAgentId?: undefined | null | string;
  uiVideoDemo?: undefined | null | false | true;
  visibleMainAgentIds?: undefined | string[];
}
export interface PostApiSupermeshRepositoryBody {
  sourceKind?: undefined | "local" | "clone" | "init";
  projectId?: undefined | string;
  projectName?: undefined | string;
  directory?: undefined | string;
  url?: undefined | string;
  remoteUrl?: undefined | string;
  name?: undefined | string;
  slug?: undefined | string;
  defaultBranch?: undefined | string;
}
export interface PatchApiSupermeshRepositoryidBody {
  name?: undefined | string;
  enabled?: undefined | false | true;
  monitorEnabled?: undefined | false | true;
  projectId?: undefined | null | string;
  addProjectId?: undefined | string;
  removeProjectId?: undefined | string;
  defaultBranch?: undefined | null | string;
}
export interface PostApiSupermeshTicketidMergeBody {
  repositoryId?: undefined | string;
  method?: undefined | "merge" | "squash" | "pr";
}
export interface PostApiSupermeshTicketidRejectBody {
  feedback: string;
  repositoryIds?: undefined | string[];
  resolveConflict?: undefined | false | true;
}
export interface PostApiSupermeshTicketidTimelineBody {
  action: "priority" | "annotate" | "control";
  target?: undefined | { kind: "task" | "report" | "tree"; treeId?: undefined | string; taskId?: undefined | string; reportId?: undefined | string };
  text?: undefined | string;
  intent?: undefined | "pause" | "resume";
  treeId?: undefined | string;
  taskId?: undefined | string;
  priority?: undefined | null | "P0" | "P1" | "P2" | "P3";
}
export interface PostApiSupermeshTicketidAuthorizationBody {
  confirm?: undefined | false | true;
}
export interface PostApiSupermeshTicketidUnsubscribeBody {
  threadId?: undefined | string;
}
export interface PatchApiSupermeshTicketidBody {
  paused?: undefined | false | true;
  status?: undefined | "cancelled";
  deliveryMode?: undefined | "code" | "task";
  reason?: undefined | string;
}
export interface PostApiSupermeshAskidAnswerBody {
  answer?: undefined | string;
  decision?: undefined | "approve" | "reject" | "dismiss";
}
export interface PostApiSupermeshDeliveryAckBody {
  ids?: unknown;
}
export interface PostApiSupermeshThreadUnsubscribeBody {
  threadId?: undefined | string;
}
export interface PostApiSupermeshTriggerReevaluateBody {
  triggerId?: undefined | string;
}
export interface PostApiSupermeshProcessingBody {
  paused?: undefined | false | true;
}
export interface PostApiSupermeshChannelBody {
  platform: "feishu" | "qq" | "wechat";
  name?: undefined | string;
  mainAgentId: string;
}
export interface PutApiSupermeshChannelidConfigurationBody {
  host?: undefined | string;
  enabled?: undefined | false | true;
  commitName?: undefined | string;
  commitEmail?: undefined | string;
  token?: undefined | string;
  accountId?: undefined | string;
  botAccountId?: undefined | null | string;
  monitorAccountId?: undefined | null | string;
  mergeMode?: undefined | "bot" | "account" | "host_default";
  mergeAccountId?: undefined | null | string;
  collectIntervalSeconds?: undefined | number;
  appId?: undefined | string;
  appSecret?: undefined | string;
  createMeshBot?: undefined | false | true;
  meshBotName?: undefined | string;
  chatConfig?:
    | undefined
    | ({
        updatedAt?: undefined | string;
        scenarioPreset?: undefined | "quiet" | "smart" | "active" | "custom";
        groupListenMode?: undefined | "all" | "allowlist";
        groups?:
          | undefined
          | {
              chatId: string;
              name?: undefined | string;
              enabled?: undefined | false | true;
              scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active" | "custom";
              directEnabled?: undefined | false | true;
              publicGroupChatEnabled?: undefined | false | true;
              memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose" | "inherit";
              passiveGroupEnabled?: undefined | false | true;
              passiveIntervalSeconds?: undefined | number;
              passiveMessageCount?: undefined | number;
              passiveTicketPolicy?: undefined | "require_approval" | "auto_create";
              defaultProjectId?: undefined | string;
              chatPersonaMode?: undefined | "inherit" | "append" | "override";
              chatPersona?: undefined | string;
              quietHours?: undefined | { enabled: false | true; start: string; end: string };
              observerCriteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] };
            }[];
        chatPersonaMode?: undefined | "inherit" | "append" | "override";
        chatPersona?: undefined | string;
        inboundDebounceSeconds?: undefined | number;
        quietHours?: undefined | { enabled: false | true; start: string; end: string };
        directEnabled?: undefined | false | true;
        publicGroupChatEnabled?: undefined | false | true;
        memberPermission?: undefined | "admin" | "disabled" | "chat_only" | "readonly" | "propose";
        passiveGroupEnabled?: undefined | false | true;
        passiveIntervalSeconds?: undefined | number;
        passiveMessageCount?: undefined | number;
        passiveTicketPolicy?: undefined | "require_approval" | "auto_create";
      } & { access?: undefined | { allowUsers?: undefined | string[]; denyUsers?: undefined | string[]; bindings?: undefined | { account: string; userIds: string[] }[] }; observer?: undefined | ({ enabled?: undefined | false | true; quietSeconds?: undefined | number; forceMessageCount?: undefined | number; forceWaitSeconds?: undefined | number; cooldownSeconds?: undefined | number; hourlyBudget?: undefined | number; keywordCoalesceSeconds?: undefined | number; keywordBypassCooldown?: undefined | false | true } & { criteria?: undefined | { instructions?: undefined | string; focusTopics?: undefined | string[]; ignoreTopics?: undefined | string[]; triggerKeywords?: undefined | string[] } }) });
}
export interface PutApiSupermeshChannelidAdministratorsBody {
  administrators?: undefined | string[];
}
export interface PostApiSupermeshChannelidAuthenticationBody {
  host?: undefined | string;
}
export interface PostApiSupermeshChatAdminBindBody {
  channelId?: undefined | string;
  account?: undefined | string;
  ttlSeconds?: undefined | number;
}
export interface PatchApiSupermeshChatObserverCriteriaBody {
  channelId?: undefined | "feishu" | "qq" | "wechat" | `feishu:${string}` | `qq:${string}` | `wechat:${string}`;
  threadId?: undefined | string;
  scenarioPreset?: undefined | "inherit" | "quiet" | "smart" | "active";
  passiveGroupEnabled?: undefined | false | true;
  passiveIntervalSeconds?: undefined | number;
  passiveMessageCount?: undefined | number;
  quietSeconds?: undefined | number;
  cooldownSeconds?: undefined | number;
  hourlyBudget?: undefined | number;
  triggerKeywords?: undefined | string[];
  instructions?: undefined | string;
  focusTopics?: undefined | string[];
  ignoreTopics?: undefined | string[];
  chatId?: undefined | string;
  scope?: undefined | "channel" | "group";
  reason?: undefined | string;
  addFocusTopics?: undefined | string[];
  removeFocusTopics?: undefined | string[];
  replaceFocusTopics?: undefined | string[];
  addIgnoreTopics?: undefined | string[];
  removeIgnoreTopics?: undefined | string[];
  replaceIgnoreTopics?: undefined | string[];
  addTriggerKeywords?: undefined | string[];
  removeTriggerKeywords?: undefined | string[];
  replaceTriggerKeywords?: undefined | string[];
}
export interface PatchApiSupermeshSettingBody {
  defaultModel?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string };
  models?: undefined | { reception: null | { provider: string; model: string; reasoningEffort?: undefined | string }; worker: null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator: null | { provider: string; model: string; reasoningEffort?: undefined | string }; manager: null | { provider: string; model: string; reasoningEffort?: undefined | string }; observer: null | { provider: string; model: string; reasoningEffort?: undefined | string } };
  memoryLimits?: undefined | { maxEntries?: undefined | number; maxEntryChars?: undefined | number; maxTotalChars?: undefined | number };
  workerPreset?: undefined | null | string;
  publicBaseUrl?: undefined | null | string;
  reposBaseDir?: undefined | null | string;
  administrators?: undefined | string[];
  inferred?: undefined | "auto" | "observe" | "off";
  maxWorkers?: undefined | number;
  humanReservedSlots?: undefined | number;
  backgroundLimitMinutes?: undefined | number;
  autoMerge?: undefined | false | true;
  autoMergeMaxLines?: undefined | number;
  autoArchiveWorkers?: undefined | false | true;
  inboxPush?: undefined | false | true;
  uiVideoDemo?: undefined | false | true;
  deliveryMaxAttempts?: undefined | number;
  deliveryRetryCeilingSeconds?: undefined | number;
  collectIntervalSeconds?: undefined | number;
  worktreeHooks?: undefined | { start?: undefined | null | { command: string; timeoutSeconds: number }; end?: undefined | null | { onlyWhenChanged: false | true; onFailure: "keep" | "continue"; command: string; timeoutSeconds: number } };
}
export interface PostApiSupermeshMainAgentBody {
  id?: undefined | string;
  name: string;
  description?: undefined | string;
  persona?: undefined | string;
  enabled?: undefined | false | true;
  modelOverrides?: undefined | { reception?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string } };
  visibleProjectIds?: undefined | string[];
}
export interface PatchApiSupermeshMainAgentidBody {
  name?: undefined | string;
  description?: undefined | string;
  persona?: undefined | string;
  enabled?: undefined | false | true;
  modelOverrides?: undefined | { reception?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string }; orchestrator?: undefined | null | { provider: string; model: string; reasoningEffort?: undefined | string } };
  visibleProjectIds?: undefined | string[];
}
export interface PutApiSupermeshMainAgentidMemoryBody {
  markdown?: undefined | string;
  upsert?: undefined | { id?: undefined | string; section: "groups" | "facts" | "people" | "decisions"; content: string };
  deleteId?: undefined | string;
  limits?: undefined | null | { maxEntries?: undefined | number; maxEntryChars?: undefined | number; maxTotalChars?: undefined | number };
}
export interface PatchApiSupermeshAgentModelBody {
  role: "reception" | "worker" | "orchestrator" | "manager" | "observer" | "default";
  provider: string;
  model: string;
  reasoningEffort?: undefined | string;
}
export interface PatchApiSupermeshAgentPresetBody {
  preset: null | string;
}
export interface PutApiSupermeshSessionOrchestratorBody {
  mainAgentId?: undefined | string;
  role?: undefined | "reception" | "orchestrator";
}
export interface PatchApiSupermeshSessionidMailboxmessageIdBody {
  status: "done";
}
export interface DeleteApiSupermeshProjectidPath {
  id: string;
}
export interface PatchApiSupermeshProjectidPath {
  id: string;
}
export interface PutApiSupermeshProjectidSessionPath {
  id: string;
}
export interface DeleteApiSupermeshRepositoryidPath {
  id: string;
}
export interface DeleteApiSupermeshRepositoryidQuery {
  deleteDirectory?: DeleteApiSupermeshRepositoryidQueryDeleteDirectory;
}
export interface PatchApiSupermeshRepositoryidPath {
  id: string;
}
export interface GetApiSupermeshTicketQuery {
  page?: GetApiSupermeshTicketQueryPage;
  pageSize?: GetApiSupermeshTicketQueryPageSize;
  query?: GetApiSupermeshTicketQueryQuery;
  channel?: GetApiSupermeshTicketQueryChannel;
  projectId?: GetApiSupermeshTicketQueryProjectId;
  mainAgentId?: GetApiSupermeshTicketQueryMainAgentId;
  status?: GetApiSupermeshTicketQueryStatus;
  hasPrOnly?: GetApiSupermeshTicketQueryHasPrOnly;
  excludeCancelled?: GetApiSupermeshTicketQueryExcludeCancelled;
}
export interface GetApiSupermeshTicketCountQuery {
  query?: GetApiSupermeshTicketCountQueryQuery;
  channel?: GetApiSupermeshTicketCountQueryChannel;
  projectId?: GetApiSupermeshTicketCountQueryProjectId;
  mainAgentId?: GetApiSupermeshTicketCountQueryMainAgentId;
  hasPrOnly?: GetApiSupermeshTicketCountQueryHasPrOnly;
}
export interface GetApiSupermeshTicketidPath {
  id: string;
}
export interface PatchApiSupermeshTicketidPath {
  id: string;
}
export interface GetApiSupermeshTicketidResultPath {
  id: string;
}
export interface PostApiSupermeshTicketidExportPath {
  id: string;
}
export interface PostApiSupermeshTicketidMergePath {
  id: string;
}
export interface PostApiSupermeshTicketidRejectPath {
  id: string;
}
export interface PostApiSupermeshTicketidAcceptPath {
  id: string;
}
export interface PostApiSupermeshTicketidTimelinePath {
  id: string;
}
export interface PostApiSupermeshTicketidAuthorizationPath {
  id: string;
}
export interface PostApiSupermeshTicketidRetryPath {
  id: string;
}
export interface PostApiSupermeshTicketidUnsubscribePath {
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
export interface GetApiSupermeshTopicDetailQuery {
  id?: GetApiSupermeshTopicDetailQueryId;
}
export interface DeleteApiSupermeshChannelidPath {
  id: string;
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
export interface DeleteApiSupermeshChannelidAuthenticationPath {
  id: string;
}
export interface GetApiSupermeshChannelidAuthenticationauthenticationIdPath {
  id: string;
  authenticationId: string;
}
export interface PostApiSupermeshChannelidAccountImportHostPath {
  id: string;
}
export interface DeleteApiSupermeshChannelidAccountaccountIdPath {
  id: string;
  accountId: string;
}
export interface GetApiSupermeshChannelidDiagnosticsPath {
  id: string;
}
export interface GetApiSupermeshChatAdminBindQuery {
  channel?: GetApiSupermeshChatAdminBindQueryChannel;
}
export interface DeleteApiSupermeshChatAdminBindidPath {
  id: string;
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
export interface DeleteApiSupermeshMainAgentidPath {
  id: string;
}
export interface PatchApiSupermeshMainAgentidPath {
  id: string;
}
export interface GetApiSupermeshMainAgentidMemoryPath {
  id: string;
}
export interface PutApiSupermeshMainAgentidMemoryPath {
  id: string;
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
