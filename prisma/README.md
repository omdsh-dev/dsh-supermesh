# Supermesh 数据模型

模型定义在 `prisma/schema/`；协议见 [数据库协议](../docs/specs/plugin.database.md)，流转见 [流程图](../docs/flow.md)。

- 时间戳用 ISO 8601 字符串，SQLite 按字典序比较；列表用子表，跨表引用用真实外键与具名 `@relation`。
- `TriggerDisposition` 只追加不改写；邮件处理状态仍以 `Inbox.status` 为准。项目身份是 DSH Git 工作区 `workspaceId`；`Thread.projectId` 表示分诊归属，`TicketThread` 表示哪些票订阅话题，两者不能互代。
- 收件箱写入串行化并依靠数据库约束保证幂等。只有 `type=user` 会向渠道发送消息；`kind=ask` 回答前不能结单。升级就地改 `type` 并递增 `escalations`，不新建记录；只有从 `user` 升级出去才回渠道补发一句。工单终态由 Worker 汇报、PR 与 CI 事实派生，`cancelled` 只由人决定。
- 对外发送 `replyPurpose` 为 `ack`/`answer`/`result`/`notice`。`ack`/`answer`/`result` 按 `triggerId + purpose` 原子占位并有部分唯一索引，`ack` 不占 `result` 的位；`answer` 只回答已有问题。向人提问只由主编排的 `ask_user` 创建 pending `kind=ask` 行，新行 `replyPurpose` 为空，按 pending ask 幂等键防重；历史 `attention` 记录保留兼容读取。`notice` 不伪造 `triggerId`，保存 `channelId` + `targetType` + `targetId` 与 `dedupeKey`，按目标与幂等键去重；真实投递失败记在 `deliveryState`、`deliveryError`、`nextRetryAt`，由邮箱展示，票取消或人工关闭不写投递错误。
- `result` 需工单就绪或结束支撑。完整聊天环境目录按实时状态生成，不写入数据库或磁盘缓存。
- `Project` 管辖多个 `Repository` 与 `Ticket`；`Ticket` 通过 `TicketRepository` 关联一个或多个目标仓库并跟踪各仓 worktree、分支、PR/CI 与合并状态；一个 `Worker` 对应一个统一工单工作区（可挂载多个仓库 worktree）。
- `TicketThread.relation` 取 `source`、`followed`、`context`（仅上下文订阅，只投递上下文，不参与授权、恢复、唤醒与跟进归属）；`TriggerThread` 仅记录不投递的上下文关联。
