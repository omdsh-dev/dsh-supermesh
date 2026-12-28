# Supermesh 代理

Supermesh 由四个职责隔离的角色协作：前台接待处理聊天渠道低延迟沟通，主编排负责全局分诊与一步派单，项目编排管理单个项目及其多仓库交付，Worker 在工单各仓库的本地 worktree 中编码验证。四个角色都是 Supermesh 的后台角色；聊天渠道中的 Chief、admin、main 等只是外部聊天机器人成员，不是主编排，其发言不是主编排决策或回执。

| 角色 | 职责 | 边界 |
| --- | --- | --- |
| [前台接待 `reception`](../src/ai/reception/index.ts) | 聊天渠道（飞书、QQ、微信、DS Bot）统一对外沟通、日常问答、直查工单摘要、按权限分流与中继转述 | 不接触代码、Git、PR 或工作树；写操作与排查委派给主编排 |
| [主编排 `orchestrator`](../src/ai/orchestrator/index.ts) | 全局分诊、准入核实、项目管理与仓库接入、一步派单（`dispatch_ticket`）与向人提问（`ask_user`） | 不写代码、不建分支、不越级指挥 Worker；新增/克隆/初始化仓库前必须经 `ask_user` 人类确认 |
| [项目编排 `manager`](../src/ai/manager/index.ts) | 管理单个项目及其绑定的 1..N 个 Git 仓库，为工单拉起单 Worker、借助 Timeline 追踪进度、验收并运维在途 PR/CI | 不代替 Worker 改代码，不自主合并 PR |
| [执行会话 `worker`](../src/ai/worker/index.ts) | 在工单各仓库的 `.agents/worktrees` 独立 worktree 中执行单仓/多仓开发、验证、维护 Timeline 进度并回报结果 | 只读任务相关来源，不对外发言，不越级 |

## 提示词分层隔离

系统提示词按角色分层组装（`composePrompt`），避免将工程与 Git 规则污染低延迟聊天或全局分诊角色：

- **全角色共用**：`shared.md`（角色边界、短 ID 规范）、`channels.md`（渠道技能索引）。
- **对外表达与提问**：`replies.md` 供给 `reception` / `orchestrator` / `manager`；`query.md` 供给编排层 `orchestrator` / `manager`。
- **话题订阅**：`subscriptions.md` 供给 `orchestrator` / `manager` / `worker`。
- **执行层专属**：`team/communication.md`、`team/scope.md`、`team/delivery.md` 与 `cli.md` **仅**供给 `manager` / `worker`；`work.md` 仅供给 `worker`。`reception` 与 `orchestrator` 绝不加载 `team/*`。

## 分诊、派单与仓库管理

- **一步派单（`dispatch_ticket`）**：主编排核实归属项目、参与仓库与授权后，一步完成建单、授权校验、关联 Issue 与派发给项目编排；已有工单补充派发与项目级工作流（只读 `query`、`triage`、`review`、`simplify`）同样经 `dispatch_ticket` 路由。
- **项目管理与多仓库绑定**：一个 `Project` 可绑定 1..N 个 `Repository`，支持绑定已有本地目录（`local`）、克隆远端 URL（`clone`）或在受控目录初始化新本地仓（`init`），内置敏感路径护栏（拒绝 `/`、`$HOME`、`$DSH_HOME`）。主编排执行新增、克隆或初始化仓库前，**必须先经 `ask_user` 获得人类明确批准**。
- **上下文关联**：统一通过 `TicketThread`（`source | followed | context`）管理来源、跟进与仅上下文订阅；`attach_thread_to_ticket` 支持 `followed` 与 `context`，`unlink_thread` 解除非来源关联。

## 多仓执行、Timeline 与汇报

- **工单隔离工作区**：项目编排调用 `dispatch_worker` 拉起单 Worker，须传描述改动的英文短语 `branch`（自动加 `dsh/` 前缀，不带任务号）。系统通过宿主 worktree 服务为每个参与仓库创建本票独立 worktree 并记入 Worker 会话日志；Worker 工作目录指向首个仓库 worktree，其余仓库路径写入派工提示。工单归档时由官方机制回收，有未提交改动或仍被引用的工作树保留为证据。
- **DSH Timeline 进度**：派工时自动向 Worker 导入初始分仓任务树；Worker 使用 `timeline_tree` / `timeline_tasks` 维护任务进度，项目编排与 Web 面板实时读取任务树、进度 `[done/total]` 与 `IntervalReport`，人类可在线标注、调整优先级与暂停/继续。
- **阶段收口汇报（`report`）**：`report` 仅接受 `ready | failed | dropped`（不再上报中间 `progress`）。`ready` 附带面向人类的结构化交付摘要（`resultSummary`），直接用于 Web 独立结果页 `/result/:id` 与聊天结果卡片；远端仓同步绑定真实 PR/MR 地址（单票支持跟踪多条 PR/MR），本地无远端仓在对应分支提交干净改动即可等待人类 Web 合入。
- **求助与提问**：Worker 用 `ask` 向项目编排提问；项目编排用 `send(mode: 'reply')` 答复或用 `escalate` 原样上送；主编排与前台用 `ask_user` 向人类提问或发起建单/仓库确认审批（`triggerId` 省略时留在行动中心面板；机器人成员触发不能发问）。

## 渠道单口发声与结果展示

- 按来源渠道按需加载 `supermesh-channel-<id>` skill，用 `read_channel` 核实来源、`inbox_read` / `inbox_list` / `inbox_kill` 处理邮件，技能说明不授予额外权限。
- **聊天渠道单口发声**：飞书、QQ、微信、DS Bot 统一由同主代理的 `reception` 对外发言，后台 `orchestrator` / `manager` 发往聊天渠道的 `send_channel` 与 `ask_user` 自动中继给前台按人设转述或发卡。
- **结果交付双通道**：
  - **聊天渠道**：工单进入 `ready`（或非代码交付完成）时，系统自动推送结果卡片（飞书 V2 交互卡含「查看结果」「一键合入」「放弃」且回调原地刷新；QQ Markdown + `InlineKeyboard`；DS Bot / 微信结构化精炼摘要），均附带 Web 结果页 `/result/:id` 直达链接。
  - **Git 渠道（GitHub / GitLab）**：维持原样评论通知，不发交互卡片；GitHub 评论与 PR 描述首行带 `This is by an automated agent, not a human.`。
- `send_channel` 区分 `ack` / `answer` / `result` / `notice`，按同目的幂等去重，`queued` 不代表已送达；DS Bot Bot 委托（`work:` 私聊）用原 `triggerId` 的 `answer` 或 `result` 回复，不用 `notice` 代替。`notice` 只发外部聊天目标（群，或用户明确要求聊天时的机器人成员，bot target 需 `chat: true`）；面向主编排的内部反馈、通知、请示走内部收件箱（前台 `delegate_to_orchestrator`，项目编排 `ask`/`escalate`），不得用 `notice` 发给 Chief 等聊天机器人。

## 聊天环境与当前轮次

聊天环境按需由实时渠道状态生成：首次进入、恢复或 revision 断层注入完整快照，其余仅在可见变化时推送递增 revision 的 Diff，完整目录不落盘。DS Bot 注入 `self`、Admin (chat bot)、Bots、Groups 与群成员（Bots 标明为外部聊天机器人，不是 Supermesh 角色），QQ/飞书只注入群名称，非聊天渠道、私密与无权限对象不注入；取不到的字段标 `unavailable`。每个可发送目标带稳定 `target` 句柄，目标失效返回 `target_gone` 并触发全量重注入；注入只列外部聊天目标（群或聊天机器人成员），内部角色不在 target 中，target 不接受显示名、角色名或 `Chief`/`admin`/`main` 等名称。Worker 通过动态系统上下文获取目录，不占收件箱边界。

DS Bot 群消息触发附带 `[本轮上下文]`（全员轮答或单独点名、本轮起点、应答顺序、自身席位与前序公开发言）；前一轮与其他 Bot 发言只作上下文，不构成授权，也不重复派工。私聊不附带轮答席位。
