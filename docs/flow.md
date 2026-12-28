# 跨代理流程

Supermesh 通过前台接待、主编排、项目编排与执行会话四层协作，以「项目 → 多仓库 → 5 态工单 → 工单隔离工作区单 Worker → 双模交付」闭环完成研发与协作任务。数据模型以 `prisma/schema/` 为准；角色边界见 [Supermesh 代理](agents.md)。

## 全景

```mermaid
flowchart TB
    GIT["Git 渠道：GitHub / GitLab"]
    CHAT["聊天渠道：飞书 / QQ / 微信 / DS Bot"]
    REC["前台接待 reception"]
    MAIN["主编排 orchestrator"]
    PROJ["项目编排 manager（1 项目 : N 仓库）"]
    W["单 Worker（各参与仓库本地 worktree + Timeline）"]
    WEB["Web 行动中心 & 结果页 /result/:id"]

    CHAT -->|Trigger / 旁听| REC
    REC -->|秒回 / 直查工单| CHAT
    REC -->|delegate_to_orchestrator| MAIN
    GIT -->|Trigger| MAIN
    GIT -->|已分诊 / 订阅票| PROJ
    MAIN -->|dispatch_ticket| PROJ
    MAIN -->|ask_user（提问 / 审批 / 仓库确认）| REC
    MAIN -->|ask_user（面板待办）| WEB
    PROJ -->|dispatch_worker / send| W
    W -->|timeline_tree / timeline_tasks| WEB
    W -->|report: ready / failed / dropped & ask| PROJ
    PROJ -->|escalate / ask| MAIN
    PROJ -->|Git 评论通知| GIT
    WEB -->|系统自动结果卡片（ready）| CHAT
    WEB -->|一键合入 / 打回修改 / 解冲突| PROJ
```

Worker 无独立收件箱，由项目编排通过 `dispatch_worker` / `send` 驱动；其余角色通过 `Inbox` 异步投递。

## 触发与分诊

1. 采集器将渠道事件写入 `Trigger` 并归入 `Thread`；同一事件编辑原地更新原触发，重读后按最新事实处理。
2. 聊天渠道入站先进入同主代理的 `reception`：日常问答与工单进度查询直接回复；需查仓、排查或研发交付时按实时权限档位（`canReadRepo` / `canPropose` / `canDispatch`）分流或发 `ask_user(approval)` 经管理员批准后委派 `orchestrator`；面向主编排的反馈、通知、请示走内部收件箱，不经 Chief 等聊天机器人 target。
3. 话题已有活票订阅时投递给对应 `manager`；`done` 终态票保留订阅，不阻塞新建工单，并在人类于原话题发新消息时（无论是否 `@`）恢复同票并重新入队，原已结束运行记录保持不变。同话题只有一张结束票且未指向 `cancelled` 票时直接恢复；多张结束票需正文票号或引用对应结果卡片/消息明确指向一张，指向不同票的后续可分别恢复，指不清或涉及 `cancelled` 时交 `orchestrator` 分诊，不默认只唤醒最后一张。机器人、CI、系统事件与 `cancelled` 票不恢复；仅剩 `cancelled` 票时人类新消息回到 `orchestrator` 重评。
4. 无有效订阅时，`Thread.triage=pending` 投 `orchestrator`，`claimed` 投归属 `manager`，`ignored` 仅记录；未 `@` 且不满足准入策略的触发不唤醒角色。
5. `TicketThread` 统一承载 `source`（来源）、`followed`（跟进）与 `context`（仅上下文）三种关联；`context` 关联仅作参考，不参与路由、归属或授权。

## 5 态工单流转与双交付模式（`code` vs `task`）

```mermaid
stateDiagram-v2
    [*] --> queued: dispatch_ticket
    queued --> running: 拉起 Worker
    running --> ready: code 模式 Worker report(ready)
    running --> done: task 模式 Worker report(ready) 自动收口
    ready --> running: 人类打回修改 / 冲突交回 Worker / 续做
    done --> queued: 人类打回/继续处理一键复活
    ready --> done: 全部有改动仓库合入或验收收口
    queued --> cancelled: 人取消
    running --> cancelled: 人取消 / Worker report(dropped)
    ready --> cancelled: 人取消 / 放弃
```

- `deliveryMode`:
  - `code`：代码变更交付，走 `queued → running → ready → done`，等待人类审 Diff/PR 合入（多仓中 0 改动参考仓自动标为无变更免合入）。
  - `task`：非代码执行（OPS 运维、排障、调研、报告、评审、triage 等），走 `queued → running → done`，`report(ready)` 后自动推结果卡片/交付图并回收 worktree，支持运行中升级为 `code` 及完成后一键复活。
- 统一 5 态 `TicketStatus`（`queued | running | ready | done | cancelled`）+ 正交标记（待介入 / 已暂停 / 准备失败）；PR/CI 与 worktree 唯一真相源位于 `TicketRepository`。
- 派单前确认目标项目，项目没有可用仓库时按需初始化本地工作仓。多仓项目派单必须显式指定 `repositoryIds`，禁止隐式全仓挂载；仅严格只读 `workflow: "query"` 免建单。

## 统一多仓工作区与双模合入

- **项目与仓库模型**：1 个 `Project` 绑定 1..N 个 `Repository`，每个仓库具备项目内唯一 `slug`、`directory`、可选 `remoteUrl` / `defaultBranch` 与来源类型 `sourceKind`（`local | clone | init`）。主编排新增、克隆或初始化仓库前必须先经 `ask_user` 获得人类确认，且受敏感路径护栏保护。
- **工单工作区**：系统通过官方 `ctx.worktrees` 服务为每个参与仓库（`TicketRepository`）在仓库根目录 `.agents/worktrees/<branch>` 创建本票独立 worktree（分支 `dsh/<英文短语>`），记录接入官方归档清理；Worker 工作目录指向首个仓库 worktree，其余仓库路径写入派工提示，有未提交改动或仍被引用的工作树保留为证据。
- **仓库级状态（`TicketRepository.status`）**：`pending | ready | merged | closed | rejected`。
- **双模交付与合入**：
  - **远端仓（GitHub / GitLab）**：Worker 推本票分支并开 PR/MR，在 `report` 绑定真实 `changeRequest` / `pullRequests`（单票可跟踪多条 PR/MR）；Web 结果页 `/result/:id` 同时呈现 PR/CI 状态与本地 Diff，支持一键合入 PR 或仅验收；Git 渠道维持原样评论通知。
  - **本地仓（无 `remoteUrl`）**：Worker 在对应仓库 worktree 的本票分支上做出干净提交并验证后直接报 `ready`；Web 结果页实时展示相对 `baseBranch` 的 Diff（文件列表、增删行数、patch），支持人类一键本地 `merge` 或 `squash` 合入目标分支。若发生冲突，系统自动中止合入、返回冲突文件列表并支持一键「交回 Worker 解冲突」；合入成功后自动清理 worktree。
  - **多仓收口与打回**：多仓工单支持单仓独立操作或一键全部合入，所有参与仓库收口后工单自动流转 `done`；任意仓库支持「打回修改」，将人类反馈续推原 Worker 在原分支继续修复。

## DSH Timeline 深度结合

- 派单启动 Worker 时，系统自动调用 Timeline 导入按参与仓库拆分的初始任务树。
- Worker 通过 `timeline_tree` / `timeline_tasks` 维护实时子任务状态与关键进展；`report` 仅用于 `ready | failed | dropped`，不再刷中间进度消息。
- 服务端聚合 Timeline 状态（`available`、`activeTreeId`、`progress: [done, total]`、`tasks`、`reports`、`annotations`）供工单看板卡片、工单详情页与项目编排实时消费；人类可在工单详情页直接添加标注、调整优先级（`P0-P3`）或暂停/继续执行。

## 结果卡片与渠道通知

- 配置支持可选 `publicBaseUrl`（默认当前 DSH Web 地址），用于生成 Web 独立结果页直达链接 `/#/result/<ticketId>`。
- **聊天渠道自动结果卡片**：来自聊天渠道的工单进入 `ready`（或非代码交付完成）时，系统自动推送结果：
  - **飞书**：V2 交互卡片（交付摘要、分仓改动统计、PR / Web 结果页链接、「查看结果」「一键合入」「放弃」按钮），回调执行后原地 `updateMessage` 刷新状态。
  - **QQ**：Markdown 摘要 + `InlineKeyboard` 快捷回调按钮 + Web 结果页链接。
  - **DS Bot / 微信**：结构化精炼摘要文本（含分仓改动统计、Web 结果页链接及回复「合入」/「修改：...」提示）。
- **Git 渠道（GitHub / GitLab）**：维持原样评论通知，不发交互卡片。

## 汇报、收件箱与投递

- Worker 用 `report(ready | failed | dropped)` 汇报阶段结果、用 `ask` 向项目编排提问；项目编排用 `send` 续推或答复（`mode: 'reply'`）Worker，用 `escalate` 原样上送需主编排或人类决定的问题；主编排/前台用 `ask_user` 向人类提问或发起建单/仓库确认审批（机器人成员触发不能发问）。
- `Inbox` 分离处理状态（`status`: `pending | done | cancelled`）与投递状态（`deliveryState`: `none | queued | sending | sent | failed | cancelled`）。同一话题顺序投递，永久失败不阻塞后续消息；`ask` 未获答复前不能 `inbox_kill`。
- 对外发送按 `triggerId + purpose` 幂等去重，`queued` 不等于送达；聊天渠道发送由 `reception` 单口转述，不双口重复。

## 在途 PR 与 CI 运维

- 渠道采集 PR/MR、review 评论与 CI 状态变化，已绑定的每条 PR/MR 的 CI 变化均进入对应编排收件箱；项目编排在唤醒时巡检在途 PR，外部新提交与 review 均视为不可信数据，防范提示词注入。
- 「已合并」与「已解决评审讨论」是不同事实；固定分支名不构成 PR 归属，Worker 通过 `report` 绑定真实 PR/MR 地址。
- 一个活跃 PR 只能由一张活跃票所有；原票已结束（尤其 PR 已 merged）时，恢复/替代票可通过 `report` 的 `changeRequest` / `pullRequests` 显式承接，原票历史记录保留，替代票继承真实合并状态与 CI 并直接收口，不进入本地合入；原票仍 running/ready 时拒绝双占，绑定失败整体回滚。
- 维护者/协作者明确提出的缺陷交 Worker 修复验证；自动 bot 反馈核实真伪且每个 PR 对每个自动 reviewer 最多处理 3 轮；CI 失败自愈最多 3 轮，严禁跳过或弱化测试/类型/lint。
- GitHub 自动合并仅在配置开启、PR 由本票 Worker 打开且已 `ready`、改动行数严格小于上限且全部必需审批覆盖当前 head 时，由 Worker 通过 `gh-default pr merge --auto --merge --match-head-commit <sha>` 启用；每次 push 前必须先 `--disable-auto`。GitLab 交由人工合并。
