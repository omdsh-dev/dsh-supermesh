# Supermesh 数据模型

模型定义在 `prisma/schema/`；协议见 [数据库协议](../docs/specs/plugin.database.md)，流转见 [流程图](../docs/flow.md)。

- 时间戳用 ISO 8601 字符串，SQLite 按字典序比较。
- 跨表引用用真实外键与具名 `@relation`；列表用子表。
- `TriggerDisposition` 只追加不改写；邮件处理状态仍以 `Inbox.status` 为准。
