# 跨代理流程

Supermesh 用主编排、项目编排、Worker 和按需的 Supervisor 协作。状态与字段以 `prisma/schema/` 为准；工具与文档见 [代理与协作](agents.md)。

## 全景

```mermaid
flowchart TB
    CH["渠道：GitHub / GitLab / 聊天"]
    subgraph 编排
        MAIN["主编排 orchestrator"]
        PROJ["项目编排 manager"]
        SUP["Supervisor（跨项目）"]
    end
    W["Worker（独占 worktree）"]
    CH -->|Trigger| TH["话题 Thread"]
    TH -->|未分诊| MAIN
    TH -->|已分诊或订阅票| PROJ
    MAIN -->|create_ticket / dispatch| PROJ
    MAIN -->|跨项目依赖| SUP
    SUP -->|dispatch| PROJ
    PROJ -->|create_worker| W
    W -->|report / ask| PROJ
    PROJ -->|ask| MAIN
    MAIN -->|"send_channel: ack / answer / result / notice"| CH
    MAIN -->|"ask_user: 选项 / 审批 / 面板提问"| CH
    PROJ -->|"send_channel: ack / answer / result / notice"| CH
```

Worker 没有独立收件箱；其他角色通过 `Inbox` 投递。

## 触发与分诊

1. 采集把渠道事件写入 `Trigger` 并落在 `Thread`；同一事件编辑更新原触发（正文、点名、时间），重读后按最新事实判断。
2. 话题已有活票订阅时投给相关项目编排；订阅死票不占话题，只剩已取消票时人的消息回到主编排重评；终态票保留订阅但不阻塞新票。
3. 没有有效订阅时，`Thread.triage=pending` 投主编排，`claimed` 投归属项目；`ignored` 只记录。未 @ 且不符合准入的触发不唤醒角色。
4. 主编排判断项目归属时以仓库和项目事实为准；`attach_thread_to_ticket` 只写订阅，不改分诊和归属。同一话题可以有多张活票，不可与别票混为一谈。
5. `TicketThread` 区分来源订阅、跟进订阅与仅上下文订阅；`TriggerThread` / `TicketContextThread` 仅记录不投递的上下文关联，不参与路由、归属或授权。

## 工单与 Worker

```mermaid
stateDiagram-v2
    [*] --> queued: create_ticket
    queued --> running: 派工
    running --> review: ready + 有 PR/MR
    running --> completed: ready + 无 PR/MR
    running --> idle: 执行回合结束等待新事实
    review --> done: PR/MR 合并或关闭
    queued --> cancelled: 人取消
    running --> cancelled: 人取消
    idle --> queued: 重试或重派
```

- 每票有独立分支与 worktree（直推/发布模式除外）；重派优先复用同一 Worker 会话，已归档或冲突时新建。
- `ready`/`failed`/`dropped` 等汇报只更新事实；`dropped` 不自动对外发言，工单进入终态后回收已结束 Worker 与工作树。
- 恢复重启时，未结单且在途的 Worker 继续原会话；已结单、超时或被停的会话不再唤醒。

## 汇报与求助

- Worker 用 `report` 汇报事实，用 `ask` 向项目编排提问；项目编排用 `send` 续推 Worker，用 `answer` 回答 Worker 的 ask，用 `escalate` 原样上送需要主编排决定的问题。
- 主编排用 `answer` 回答下级，用 `ask_user` 向人提问；`triggerId` 可省略，省略时只留在面板。问题进入 pending ask，回答路由回原提问方，超时升级或人选择不答按收件箱规则处理；未回答的 ask 不能被结束。
- `ask_user` 仅主编排可用，正式支持选项、结构化问题、面板提问、建单审批卡片和群聊确认卡片；普通选项不能替代建单审批。`send_channel` 不承担提问或审批，也不保留指向 `ask_user` 的别名。
- `result` 只在工单已就绪或结束（或最新报告 ready）后发送；`ack` 只确认收到且不占 `result` 位。`notice` 用环境 target 单向送达，不等待回复、不建 ask、不承诺响应。
- 所有对外发送按 `triggerId + purpose` 或目标幂等键去重；首次发送与重试同键，重复调用返回已有消息 id、角色与状态。`queued` 不是送达。

## 聊天环境与当前轮次

- 编排会话获得可见聊天环境：DS Bot 展示 `self`、Admin、Bots、Groups、成员；QQ/飞书只列群名称；GitHub/GitLab 等非聊天渠道、私密和无权限对象不注入；取不到的信息标 `unavailable`。
- 每个可发送目标带稳定 `target` 句柄，名称可重名，工具不按显示名猜地址。首次进入、恢复或 revision 断层注入全量快照，其余只在可见变化时推送含新增/修改/删除的递增 revision Diff；目标删除或移出群返回 `target_gone` 并重新注入全量快照。完整目录不落盘，环境目录也不等于发送授权。
- DS Bot 群消息附带当前轮上下文：全员轮答或单独点名、本轮起点、顺序、自身席位和当前轮前序公开发言；前一轮与其他 Bot 发言只作上下文，不授权也不重复触发派工；私聊没有轮答席位。Worker 的环境通过动态系统上下文提供，不占收件箱边界。

## 收件箱与投递

- `Inbox` 的处理生命周期与投递状态分开：`status` 只有 `pending`、`done`、`cancelled`；`deliveryState` 记录 `none`、`queued`、`sending`、`sent`、`failed`、`cancelled`。同一话题按顺序投递，永久投递失败的行不堵住后续消息。
- 票取消、人工关闭等业务收尾只关闭未完成邮件并记录原因，不写 `deliveryError`；真正投递失败的原因、尝试次数和下一次重试在邮箱中可见，由负责编排处理或确认。历史误标记录按读取规则隐藏。
- `user` 目标的消息才发往渠道；`ask` 问题等待人答复，未答不能 `inbox_kill`；升级只改当前处理者与计数。历史 `replyPurpose=attention` 的 ask 行按兼容读取，新 ask 行由 `ask_user` 创建且 `replyPurpose` 为空。不绕过权限改用其他工具补发。
- 内部 `answer` 回答下级 ask 后进入投递队列，Worker 结束则重新拉起，会话归档才改投项目编排。

## Supervisor 与跨项目

- Supervisor 只在跨项目相互依赖、不能几分钟内完成时创建；只协调，不改代码、不自行关停。
- 工单间的 `depends` 由系统持久记录并影响派工；`relates` 仅记录关联，不产生自动通知。
- 所有关联票终态后 Supervisor 可自动关闭；出现 `cancelled` 票时只投 notice 给主编排决定，不自动关闭。

## PR 与 CI

- 渠道采集 PR/MR、review、评论和 CI 事件为触发；已绑定 PR 的 CI 变化进入对应编排收件箱。
- 项目编排巡检在途 PR，外部新提交和 review 只作上下文；review 分级处理，自动自愈最多 3 轮，无法处理或扩大范围时停下上报。
- 「已合并」和「已解决评审讨论」是不同事实；固定分支名不构成 PR 归属。Worker 用 `report` 绑定真实 PR/MR 后由票状态决定是否进入 review。
- 自动合并只在配置开启、行数严格小于上限、全部必需审批覆盖当前 head 等条件满足时由 Worker 通过 `gh-default pr merge --auto --merge --match-head-commit <sha>` 操作；不满足报告人工合并。
