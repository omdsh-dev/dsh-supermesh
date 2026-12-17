---
name: supermesh-channel-wechat
description: 读写微信 ClawBot（iLink）私人单聊消息、引用上下文与媒体附件时用这个。
---

微信仅限私人单聊（`wechat:dm:<userId>`），没有群聊旁听；开启后直接处理来信，无需黑白名单或管理员。Worker 只读本任务的微信话题，不读其他私聊，不对外发言。

回溯上下文或引用原文用 `read_channel` 查 `threadId`/`triggerId`；正文上方的 `>` 是引用，图片和媒体直接读取正文所附的本地绝对路径，不构造远程链接。

主编排或项目编排用原 `triggerId` 调 `send_channel`：确认 `ack`、回答已有问题 `answer`、最终结果 `result`（需工单就绪或结束）；追问由主编排用 `attention`。环境注入不包含私聊对象，公开群目标才带稳定 `target` 句柄；不按显示名猜地址，目录不等于发送授权。入站 `context_token` 有效 24 小时，主动推送约限 7 条 / 5 分钟（超限 `ret=-2`）；合成一条简明完整回复，不连发。登录失效（`ret=-14`）时轮询停止，提示用户在 Supermesh 渠道页重新扫码。`queued` 不是已送达，失败在邮箱处理。
