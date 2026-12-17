# Supermesh 数据模型

SQLite + Prisma，模型按领域拆在 `prisma/schema/`；`prisma/schema/*.prisma` 是表结构与枚举的唯一权威，`src/database/types.ts` 与 `src/database/migrations.ts` 由脚本生成，不手改。

## 项目与话题

- 项目身份是 DSH Git 工作区的 `workspaceId`，不是渠道加仓库名；`Project.name` 可重名，`remoteUrl` 可为空。托管平台与路径从 remote 识别，不另存渠道字段。禁用项目保留历史与订阅，只停止新的自动分诊、建票、派工、投递和出口。
- `Thread.channelId` 记录消息来源，与项目 Git 身份分开；`Thread.projectId` 表示分诊归属，`TicketThread` 表示哪些票订阅话题，两者不能互代。
- 话题可以同时属于多个项目或被多张票订阅。新票接入不会复活终态票；人叫停的票既不投递也不借订阅唤醒，只剩它跟随时人的新消息回到主编排重新分诊。

## 收件箱与路由

一张 `Inbox` 承载投递、未读、消费与等待回答。`Inbox.type` 表示此刻的处理者（`user` 也算收件人），`origin` 表示发起角色，`status` 表示 pending/done/stalled。收件箱写入串行化并依靠数据库约束保证幂等。

- 只有 `type=user` 会向渠道发送消息；`kind=ask` 表示向人提出的问题，回答前不能结单，升级就地改 `type` 并递增 `escalations`，不新建记录；只有从 `user` 升级出去才回渠道补发一句。
- 工单 `review`/`completed`/终态由 Worker 汇报、PR 与 CI 事实派生；`cancelled` 只由人决定，禁用或终态不自动改写历史。
- 对外发送统一记录 `replyPurpose`：`ack`/`answer`/`result`/`notice`。`ack`/`answer`/`result` 按 `triggerId + purpose` 原子占位并有部分唯一索引，`ack` 不占 `result` 的位；同目的重复返回已有消息与角色状态。`answer` 只回答已有问题，不创建 ask；向人提问只由主编排的 `ask_user` 创建 pending `kind=ask` 行，新行 `replyPurpose` 为空，按 pending ask 幂等键防重；历史 `replyPurpose=attention` 记录按兼容读取，不要求清理真实数据。`notice` 不绑定 trigger，记录目标字段与幂等键。
- `result` 发送前必须由工单就绪/结束或最新报告 ready 支撑。`notice` 不伪造 `triggerId`，保存 `channelId` + `targetType` + `targetId` 和 `dedupeKey`，按目标与幂等键去重；投递失败进入 stalled 并通过邮箱可见。`queued` 不代表已送达。
- 对外回复的目的、角色权限与前置条件由工具和测试约束；完整环境目录只按实时渠道状态生成，不写入数据库或磁盘缓存，仅按需注入会话。

## 生成与验证

```sh
pnpm run prisma:generate
pnpm run prisma:migrate -- <迁移名>
pnpm exec prisma validate
```

迁移只做一个领域内的结构变化，生成后检查 SQL、生成类型与迁移文件。测试库使用独立文件并执行真实迁移，不访问用户数据。
