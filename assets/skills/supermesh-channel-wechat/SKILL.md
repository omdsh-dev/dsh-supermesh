---
name: supermesh-channel-wechat
description: 读写微信 ClawBot（iLink）私人单聊消息、引用上下文与媒体附件时用这个。
---

微信仅限私人单聊（`wechat:dm:<userId>`），没有群聊旁听。开启后直接处理来信，无需配置黑白名单或管理员。Worker 只读本任务的微信话题，不得读其他私聊或对外发言。

回溯上下文或引用原文用 `read_channel` 查 `threadId` 或 `triggerId`。正文上方的 `>` 是引用，图片和其他媒体直接读取正文所附的本地绝对路径。

主编排或项目编排用原 `triggerId` 调 `reply_channel`（按目的传 `purpose`：`ack` 确认、`answer` 回答已有问题、`result` 最终结果），追问由主编排用 `purpose: 'attention'`。入站 `context_token` 有效期 24 小时；主动推送约限 7 条 / 5 分钟（超限 `ret=-2`），合成一条简明完整的回复，不要连发。登录失效（`ret=-14`）时轮询停止，提示用户在 Supermesh 渠道页重新扫码。
