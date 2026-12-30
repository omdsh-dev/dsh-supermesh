import type { ColumnType } from "kysely";
export type Generated<T> = T extends ColumnType<infer S, infer I, infer U>
  ? ColumnType<S, I | undefined, U>
  : ColumnType<T, T | undefined, T>;
export type Timestamp = ColumnType<Date, Date | string, Date | string>;

export const TicketAuthorizationBasis = {
    admin_mention: "admin_mention",
    subscribed_follow: "subscribed_follow",
    inferred: "inferred",
    approval: "approval",
    self: "self",
    manual: "manual"
} as const;
export type TicketAuthorizationBasis = (typeof TicketAuthorizationBasis)[keyof typeof TicketAuthorizationBasis];
export const AccountRole = {
    bot: "bot",
    admin: "admin"
} as const;
export type AccountRole = (typeof AccountRole)[keyof typeof AccountRole];
export const AccountStatus = {
    online: "online",
    offline: "offline"
} as const;
export type AccountStatus = (typeof AccountStatus)[keyof typeof AccountStatus];
export const InboxTarget = {
    user: "user",
    reception: "reception",
    main: "main",
    project: "project"
} as const;
export type InboxTarget = (typeof InboxTarget)[keyof typeof InboxTarget];
export const InboxOrigin = {
    channel: "channel",
    reception: "reception",
    main: "main",
    project: "project",
    worker: "worker",
    system: "system"
} as const;
export type InboxOrigin = (typeof InboxOrigin)[keyof typeof InboxOrigin];
export const InboxStatus = {
    pending: "pending",
    done: "done",
    cancelled: "cancelled"
} as const;
export type InboxStatus = (typeof InboxStatus)[keyof typeof InboxStatus];
export const InboxDeliveryState = {
    none: "none",
    queued: "queued",
    sending: "sending",
    sent: "sent",
    failed: "failed",
    cancelled: "cancelled"
} as const;
export type InboxDeliveryState = (typeof InboxDeliveryState)[keyof typeof InboxDeliveryState];
export const InboxKind = {
    trigger: "trigger",
    ticket: "ticket",
    ask: "ask",
    notice: "notice"
} as const;
export type InboxKind = (typeof InboxKind)[keyof typeof InboxKind];
export const InboxAnsweredBy = {
    user: "user",
    reception: "reception",
    main: "main",
    project: "project",
    worker: "worker"
} as const;
export type InboxAnsweredBy = (typeof InboxAnsweredBy)[keyof typeof InboxAnsweredBy];
export const InboxReplyPurpose = {
    ack: "ack",
    answer: "answer",
    result: "result",
    notice: "notice"
} as const;
export type InboxReplyPurpose = (typeof InboxReplyPurpose)[keyof typeof InboxReplyPurpose];
export const InboxReplyTarget = {
    bot: "bot",
    group: "group"
} as const;
export type InboxReplyTarget = (typeof InboxReplyTarget)[keyof typeof InboxReplyTarget];
export const RepositorySourceKind = {
    local: "local",
    clone: "clone",
    init: "init"
} as const;
export type RepositorySourceKind = (typeof RepositorySourceKind)[keyof typeof RepositorySourceKind];
export const ThreadKind = {
    issue: "issue",
    pull: "pull",
    chat: "chat",
    ci: "ci"
} as const;
export type ThreadKind = (typeof ThreadKind)[keyof typeof ThreadKind];
export const ThreadTriage = {
    pending: "pending",
    claimed: "claimed",
    ignored: "ignored"
} as const;
export type ThreadTriage = (typeof ThreadTriage)[keyof typeof ThreadTriage];
export const TriggerKind = {
    comment: "comment",
    open: "open",
    close: "close",
    ci: "ci",
    push: "push"
} as const;
export type TriggerKind = (typeof TriggerKind)[keyof typeof TriggerKind];
export const TriggerThreadRelation = {
    primary: "primary",
    correlation: "correlation",
    context: "context"
} as const;
export type TriggerThreadRelation = (typeof TriggerThreadRelation)[keyof typeof TriggerThreadRelation];
export const TriggerFanoutRole = {
    follow: "follow",
    revive: "revive",
    attach: "attach"
} as const;
export type TriggerFanoutRole = (typeof TriggerFanoutRole)[keyof typeof TriggerFanoutRole];
export const TicketLinkKind = {
    depends: "depends",
    relates: "relates"
} as const;
export type TicketLinkKind = (typeof TicketLinkKind)[keyof typeof TicketLinkKind];
export const TicketThreadRelation = {
    source: "source",
    followed: "followed",
    context: "context"
} as const;
export type TicketThreadRelation = (typeof TicketThreadRelation)[keyof typeof TicketThreadRelation];
export const TicketRepositoryStatus = {
    pending: "pending",
    ready: "ready",
    merged: "merged",
    closed: "closed",
    rejected: "rejected"
} as const;
export type TicketRepositoryStatus = (typeof TicketRepositoryStatus)[keyof typeof TicketRepositoryStatus];
export const TicketDeliveryMode = {
    code: "code",
    task: "task"
} as const;
export type TicketDeliveryMode = (typeof TicketDeliveryMode)[keyof typeof TicketDeliveryMode];
export const TicketMediaRole = {
    input: "input",
    output: "output"
} as const;
export type TicketMediaRole = (typeof TicketMediaRole)[keyof typeof TicketMediaRole];
export const TicketMediaKind = {
    image: "image",
    file: "file"
} as const;
export type TicketMediaKind = (typeof TicketMediaKind)[keyof typeof TicketMediaKind];
export const TicketStatus = {
    queued: "queued",
    running: "running",
    ready: "ready",
    done: "done",
    cancelled: "cancelled"
} as const;
export type TicketStatus = (typeof TicketStatus)[keyof typeof TicketStatus];
export const PullRequestState = {
    open: "open",
    merged: "merged",
    closed: "closed"
} as const;
export type PullRequestState = (typeof PullRequestState)[keyof typeof PullRequestState];
export const CiState = {
    pending: "pending",
    running: "running",
    passing: "passing",
    failing: "failing"
} as const;
export type CiState = (typeof CiState)[keyof typeof CiState];
export const WorkerPriority = {
    human: "human",
    background: "background"
} as const;
export type WorkerPriority = (typeof WorkerPriority)[keyof typeof WorkerPriority];
export const WorkerStatus = {
    queued: "queued",
    running: "running",
    ended: "ended"
} as const;
export type WorkerStatus = (typeof WorkerStatus)[keyof typeof WorkerStatus];
export const WorkerEndReason = {
    completed: "completed",
    idle: "idle",
    stopped: "stopped",
    failed: "failed",
    restarted: "restarted"
} as const;
export type WorkerEndReason = (typeof WorkerEndReason)[keyof typeof WorkerEndReason];
export const ReportState = {
    ready: "ready",
    failed: "failed",
    dropped: "dropped"
} as const;
export type ReportState = (typeof ReportState)[keyof typeof ReportState];
export type Channel = {
    /**
     * 'github' | 'gitlab' | 'feishu' | 'qq' | 'wechat'
     * 故意保持 String：这是身份而非状态，新增渠道只要插一行，不该逼一次迁移。
     *
     * **它同时决定用哪份 skill**：`supermesh-channel-<id>`，
     * 例如 `github` → `assets/skills/supermesh-channel-github/SKILL.md`。
     * 一个渠道一份 skill，不搞别名。
     */
    id: string;
    /**
     * 平台类型：'github' | 'gitlab' | 'feishu' | 'qq' | 'wechat' | 'ds-bot'；缺省时按 id 推断
     */
    kind: string | null;
    /**
     * 展示名
     */
    name: string;
    /**
     * 是否开启监听；关掉的渠道不会再产生触发
     */
    enabled: Generated<number>;
    /**
     * 自建 GitLab 的站点地址。仅 gitlab 使用，SaaS 留空即 `gitlab.com`。
     */
    host: string | null;
    /**
     * 归属主代理 ID；聊天渠道按主代理多实例隔离，GitHub/GitLab 留空表示全局共享
     */
    mainAgentId: string | null;
    createdAt: string;
};
export type ChannelAccount = {
    id: string;
    channelId: string;
    role: AccountRole;
    /**
     * 渠道侧的显示名，例如 GitHub 登录名、飞书用户名
     */
    name: string;
    avatar: string | null;
    status: Generated<AccountStatus>;
    createdAt: string;
};
export type CiWatch = {
    id: string;
    /**
     * 观察点在哪条渠道
     */
    channelId: string;
    /**
     * 观察目标：
     * 'branch' 默认分支。ref 是分支名，例如 `main`
     * 'pull'   某张 PR 的 head。ref 是 PR 号
     */
    kind: string;
    /**
     * 'branch' 时是分支名，'pull' 时是 PR 号
     */
    ref: string;
    /**
     * 观察目标的当前指纹。
     * 'branch'：失败 check 名的排序 JSON，例如 `["lint","test"]`
     * 'pull'  ：整份快照的哈希
     * 和它相等就说明没变，不发触发
     */
    fingerprint: string;
    /**
     * 发过几次触发。每次变化 +1，进触发 id 保证重复轮询得到同一个 id
     */
    revision: Generated<number>;
    /**
     * 'branch' 专用：上一次看到的 head sha。
     * 分支换了提交但 CI 结果恰好一样时，靠它区分「仍是旧结论」还是「新一轮」
     */
    head: string | null;
    updatedAt: string;
};
export type Inbox = {
    id: string;
    /**
     * 入队顺序。**同一票对同一地址按它顺序发**：前一条没成功，后一条等着，
     * 避免「结果」比「确认」先到。不同票之间不互相等
     */
    seq: number;
    /**
     * 此刻轮到谁处理。
     */
    type: InboxTarget;
    /**
     * 归属主代理（type = main | reception 时按此分流；为空表示默认主代理）
     */
    mainAgentId: string | null;
    /**
     * 关于哪个项目。type = project 时必填；type = main 时为空表示全局事务，
     * 有值表示这条是某个项目升上来的（主编排据此知道该翻哪个项目的上下文）
     */
    projectId: string | null;
    origin: InboxOrigin;
    status: Generated<InboxStatus>;
    deliveryState: Generated<InboxDeliveryState>;
    kind: InboxKind;
    /**
     * 对外回复的目的。历史 notice 留空，不靠正文猜测；新对外回复必填。
     */
    replyPurpose: InboxReplyPurpose | null;
    /**
     * 首次发送与重试共用的幂等键，按回复目的隔离。
     */
    dedupeKey: string | null;
    /**
     * 单向发送目标；不伪造 triggerId。
     */
    channelId: string | null;
    targetType: InboxReplyTarget | null;
    targetId: string | null;
    /**
     * 渠道侧消息 ID（如飞书结果卡片 message_id，用于原地刷新）
     */
    externalMessageId: string | null;
    /**
     * 结构化确认动作类型与载荷（如主编排新增/克隆/初始化仓库的人类确认）
     */
    actionKind: string | null;
    actionPayload: string | null;
    /**
     * 一行摘要，列表展示用
     */
    title: string | null;
    /**
     * 正文，代理读到的内容；ask 时就是那个问题本身
     */
    message: string;
    createdAt: string;
    /**
     * 被标记为已处理的时间
     */
    doneAt: string | null;
    closedAt: string | null;
    closedReason: string | null;
    /**
     * 投递尝试次数。成功一次就清零
     */
    deliveryAttempts: Generated<number>;
    /**
     * 最近一次投递失败的原因；成功后清空
     */
    deliveryError: string | null;
    nextRetryAt: string | null;
    deliveredAt: string | null;
    /**
     * 会话把它取进上下文的时刻。
     * 判定：取进某一步、且之后报了 report 或结束回合，才算数。
     * 为空 = 还在队列；有值 = 看到了但没处理完
     */
    readAt: string | null;
    /**
     * 某张票接手这条跟进的时间；只表示当前归属已确认，不等于已处理完。
     */
    claimedAt: string | null;
    /**
     * 这条投递被释放的时间。上方票结束时未处理的消息会带释放信息归还主编排，
     * 不能再靠 status=done 推断「已处理」还是「已释放」。
     */
    releasedAt: string | null;
    releaseReason: string | null;
    releasedTo: string | null;
    /**
     * 升过几次级；0 表示一次没升过。面板可以显示「已升级 2 次」
     *
     * **ask 没有超时。** 它只往上问，问到谁谁就得答 —— 提问方那条工作线停着，
     * 这是设计要的阻塞，不是待修复的等待。往上递只有人做得决定：
     * `escalate` 明确调用一次，`escalations` 就加一。
     */
    escalations: Generated<number>;
    lastEscalatedAt: string | null;
    /**
     * 回答。填上它就把 status 置为 done，同时把答案顺着 workerId 送回发起方
     */
    answer: string | null;
    answeredBy: InboxAnsweredBy | null;
    answeredAt: string | null;
    /**
     * 答案真正交出去的时刻：送进 Worker 会话，或改投给项目编排。
     *
     * 为空表示这条答案还没交出去。投递队列只扫这一列 —— 没有它，每次重启或每次调整
     * 改投判据都会把已经消费过的历史答案重新播报一遍。
     */
    answerRelayedAt: string | null;
    /**
     * 这条消息是由哪条触发 / 哪个话题 / 哪个任务 / 哪个 Worker 冒出来的，都可能为空。
     * 代理靠它决定「要不要去看那条触发 / 那个任务的上下文」，而不是靠猜正文。
     *
     * 对 ask 来说 triggerId 还有第二个用处：它是「这个问题往哪个渠道发」的锚点。
     * 一条任务可以有好几个消息源，但一个问题只会锚在一条触发上 ——
     * 这就是官方 attentionTriggerId 的做法，也是多消息源下唯一不歧义的答案。
     */
    triggerId: string | null;
    threadId: string | null;
    ticketId: string | null;
    workerId: string | null;
};
export type MainAgent = {
    id: string;
    /**
     * 展示名，例如「默认主代理」「AA 业务」「BB 业务」
     */
    name: string;
    /**
     * 业务职责描述，供 Git 渠道自动归属分类器判断
     */
    description: Generated<string>;
    /**
     * 默认主代理标记（全局有且仅有一条，承接旧单实例数据与兜底路由）
     */
    isDefault: Generated<number>;
    /**
     * 是否启用
     */
    enabled: Generated<number>;
    /**
     * 主代理级默认聊天人设（可被渠道或单群覆盖）
     */
    persona: Generated<string>;
    /**
     * 后台主编排会话 ID
     */
    orchestratorSessionId: string | null;
    /**
     * 前台接待会话 ID（非思考快速响应）
     */
    receptionSessionId: string | null;
    /**
     * 可选专属模型覆盖 JSON（{ reception?: RoleModel | null, main?: RoleModel | null }）
     */
    modelOverrides: string | null;
    createdAt: string;
    updatedAt: string;
};
export type MainAgentProject = {
    mainAgentId: string;
    projectId: string;
    createdAt: string;
};
export type Project = {
    id: string;
    name: string;
    enabled: Generated<number>;
    monitorEnabled: Generated<number>;
    monitorAccountId: string | null;
    worktreeHooks: string | null;
    isDefault: Generated<number>;
    isGroup: Generated<number>;
    uiVideoDemo: number | null;
    orchestratorSessionId: string | null;
    defaultMainAgentId: string | null;
    createdAt: string;
    updatedAt: string;
};
export type ProjectRepository = {
    projectId: string;
    repositoryId: string;
    slug: string;
    createdAt: string;
};
export type Repository = {
    id: string;
    projectId: string;
    standaloneProjectId: string | null;
    name: string;
    slug: string;
    workspaceId: string | null;
    directory: string;
    remoteUrl: string | null;
    defaultBranch: string | null;
    sourceKind: Generated<RepositorySourceKind>;
    enabled: Generated<number>;
    monitorEnabled: Generated<number>;
    createdAt: string;
    updatedAt: string;
};
export type SourceAdmin = {
    id: string;
    channelId: string;
    identity: string;
    name: string;
    enabled: Generated<number>;
    createdAt: string;
};
export type SourceState = {
    /**
     * 渠道 id，见 `Channel.id`
     */
    channelId: string;
    /**
     * 游标名。各渠道自己定，例如：
     * `notifications`  通知列表的 since
     * `thread:42`      issue / MR 42 的评论游标
     * `thread:ci:main` 分支 CI 的观察位置
     * `feishu:oc_xxx`  飞书某个会话的读取位置
     */
    name: string;
    /**
     * 游标值。JSON 字符串，形状归各渠道自己解释
     */
    value: string;
    /**
     * 最后一次推进的时间，用来发现「这个游标停了多久」
     */
    updatedAt: string;
};
export type Thread = {
    /**
     * `${channelId}:${refId}`，由来源事实派生，重复事件得到同一个 key。
     * PR 的 CI 和 PR 本身共用一条话题；分支 CI 是独立话题（`github:ci:main`）
     */
    id: string;
    channelId: string;
    /**
     * 归属主代理；聊天话题由来源渠道决定，Git 话题由自动分流器写入
     */
    mainAgentId: string | null;
    /**
     * 归哪个项目；triage = claimed 时必填
     */
    projectId: string | null;
    /**
     * 渠道里的原始标识：issue 号、PR 号、飞书话题 id、或 `ci:<分支>`
     */
    refId: string;
    kind: ThreadKind;
    title: string;
    url: string | null;
    createdAt: string;
    /**
     * 本话题最新一条触发的时间；列表按它倒序
     */
    updatedAt: string;
    /**
     * 主编排的分诊结论。它既是「已经认领过这件事」的凭据，
     * 也是不让主编排被同一条话题反复叫醒的东西
     */
    triage: Generated<ThreadTriage>;
    /**
     * 分诊时间；还是 pending 时为空
     */
    triagedAt: string | null;
};
export type Ticket = {
    /**
     * 任务编号，也是人类和代理互相指代的短 id，例如 `T-105`
     */
    id: string;
    projectId: string;
    /**
     * 触发它的渠道，对应详情页的「触发渠道」。可以和项目的渠道不同（飞书上报，GitHub 干活）
     */
    channelId: string;
    /**
     * 归属主代理；升级提问与状态回推按此回到对应主代理
     */
    mainAgentId: string | null;
    title: string;
    /**
     * 需求正文
     */
    description: string | null;
    status: TicketStatus;
    deliveryMode: Generated<TicketDeliveryMode>;
    resultSummary: string | null;
    workspaceDir: string | null;
    createdAt: string;
    updatedAt: string;
    /**
     * 第一次真正开跑的时间；为空表示还没跑过
     */
    startedAt: string | null;
    /**
     * 结束（完成 / 取消）的时间；为空表示还没结束
     */
    endedAt: string | null;
    /**
     * 暂停这个任务。**在任务详情里按，不是全局开关**。
     *
     * 暂停时：不派发、不建 Worker、不投递、不出口。源继续记录触发，
     * 正在跑的回合不打断（打断会留下半成品）。
     */
    paused: Generated<number>;
    /**
     * 建 worktree 失败的原因。非空表示准备阶段挂了，`retry` 或人发消息可以再来一次
     */
    prepareError: string | null;
};
export type TicketAuthorization = {
    id: string;
    ticketId: string;
    channelId: string;
    triggerId: string | null;
    threadId: string | null;
    actorName: string | null;
    actorId: string | null;
    basis: TicketAuthorizationBasis;
    scope: string;
    policyDigest: string;
    createdAt: string;
    recheckedAt: string | null;
    recheckResult: string | null;
    recheckReason: string | null;
    revokedAt: string | null;
};
export type TicketLink = {
    ticketId: string;
    relatedId: string;
    kind: TicketLinkKind;
    createdAt: string;
};
export type TicketMedia = {
    id: string;
    ticketId: string;
    role: TicketMediaRole;
    kind: Generated<TicketMediaKind>;
    name: string;
    mimeType: string | null;
    path: string;
    caption: string | null;
    sourceTriggerId: string | null;
    createdAt: string;
};
export type TicketRepository = {
    ticketId: string;
    repositoryId: string;
    worktreePath: string | null;
    branch: string | null;
    baseBranch: string | null;
    status: Generated<TicketRepositoryStatus>;
    prUrl: string | null;
    prState: PullRequestState | null;
    ciState: CiState | null;
    mergeMethod: string | null;
    mergedAt: string | null;
    mergeError: string | null;
    createdAt: string;
    updatedAt: string;
};
export type TicketThread = {
    ticketId: string;
    threadId: string;
    relation: Generated<TicketThreadRelation>;
    ownsPullRequest: Generated<number>;
    /**
     * 关联建立时间；最早的那条就是该任务的「触发来源」
     */
    createdAt: string;
};
export type Trigger = {
    id: string;
    channelId: string;
    kind: TriggerKind;
    /**
     * 谁发的，用渠道侧的身份，例如 GitHub 登录名。跨渠道从不做身份映射
     */
    actorName: string | null;
    /**
     * 是人发的，而不是 bot / CI / 我们自己
     */
    human: Generated<number>;
    /**
     * 有没有 @ 我们（GitHub 是 @提及，飞书是直接 si/at）。没 @ 的触发不会叫醒代理
     */
    mentioned: Generated<number>;
    /**
     * 触发正文，来自外部，不可信
     */
    text: string;
    url: string | null;
    /**
     * 发生时间
     */
    at: string;
    /**
     * 来源侧的引用，各渠道含义不同，统一放在这一列：
     * PR 的 `open` / `merge` / `close`：head 分支名，例如 `dsh/T-105`
     * CI 的 `ci`：被检查的 commit sha
     * 推送的 `push`：分支名
     * 其余为空
     *
     * **PR 归哪张工单，就靠它判断。** 分支名最后一段和 `Worker.branch` 对得上，
     * 就是同一张工单的活。这是确定性的字符串比较，不需要模型猜。
     */
    ref: string | null;
};
export type TriggerDisposition = {
    id: string;
    triggerId: string;
    stage: string;
    outcome: string;
    reason: string;
    at: string;
    ticketId: string | null;
};
export type TriggerFanout = {
    triggerId: string;
    ticketId: string;
    role: TriggerFanoutRole;
    relation: TicketThreadRelation;
    createdAt: string;
};
export type TriggerHandback = {
    triggerId: string;
    ticketId: string;
    reason: string;
    at: string;
};
export type TriggerRoute = {
    triggerId: string;
    requeuedAt: string | null;
    createdAt: string;
};
export type TriggerThread = {
    triggerId: string;
    threadId: string;
    relation: TriggerThreadRelation;
    createdAt: string;
};
export type Worker = {
    /**
     * DSH 会话 id，直接就是主键
     */
    id: string;
    ticketId: string;
    status: WorkerStatus;
    priority: Generated<WorkerPriority>;
    createdAt: string;
    /**
     * 会话真正开始跑的时间
     */
    startedAt: string | null;
    endedAt: string | null;
    /**
     * 会话标题。面板上显示的名字，编排可以用 rename 改，方便人一眼看懂它在干嘛
     */
    title: string | null;
    endedReason: WorkerEndReason | null;
    workspaceDir: string | null;
    directCheckout: Generated<number>;
    /**
     * 最近一次汇报：状态 + 一句话摘要，详情页直接显示。
     * 和会话正文是两条通道 —— 这里只有状态，正文靠 view 读
     */
    reportState: ReportState | null;
    report: string | null;
    reportAt: string | null;
    /**
     * 后台工作还能跑到什么时候。
     *
     * 回合结束时如果还有 shell job 或 subagent 在跑，**票继续占着槽位、继续算
     * working**，不报 idle —— 否则槽位被别的票占了，任务起了服务器却没人接。
     * 上限 30 分钟；到点杀掉后台并把票报成 idle。
     * 为空表示没有后台工作，正常释放槽位。
     */
    backgroundUntil: string | null;
    /**
     * 被重启打断后重开时写的一句话：
     * 「先查目录、git 历史和 GitHub，再决定要不要重做外部动作」。
     *
     * 没有它，重启后的 Worker 不知道自己在哪，会重复开 PR、重复发评论。
     */
    recoveryNote: string | null;
    /**
     * 连续瞬时失败已经消耗的自动重试次数；回合成功后归零。
     */
    retryAttempts: Generated<number>;
    /**
     * 下一次自动重试的 ISO 时间；为空表示没有待执行重试。
     */
    retryAt: string | null;
};
export type DB = {
    channel: Channel;
    channel_account: ChannelAccount;
    ci_watch: CiWatch;
    inbox: Inbox;
    main_agent: MainAgent;
    main_agent_project: MainAgentProject;
    project: Project;
    project_repository: ProjectRepository;
    repository: Repository;
    source_admin: SourceAdmin;
    source_state: SourceState;
    thread: Thread;
    ticket: Ticket;
    ticket_authorization: TicketAuthorization;
    ticket_link: TicketLink;
    ticket_media: TicketMedia;
    ticket_repository: TicketRepository;
    ticket_thread: TicketThread;
    trigger: Trigger;
    trigger_disposition: TriggerDisposition;
    trigger_fanout: TriggerFanout;
    trigger_handback: TriggerHandback;
    trigger_route: TriggerRoute;
    trigger_thread: TriggerThread;
    worker: Worker;
};
