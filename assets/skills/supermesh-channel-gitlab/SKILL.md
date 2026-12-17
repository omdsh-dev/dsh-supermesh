---
name: supermesh-channel-gitlab
description: 在 GitLab 查询 Issue、合并请求（MR）和评论，核对所属项目或回复原话题时使用。
---

## 核对来源

用 `read_channel` 读 `trigger/<triggerId>` 核对触发，读 `thread/<threadId>` 查看正文和评论。只有链接时传完整的 GitLab Issue 或 MR 地址，按 `next_offset` 续读。

用来源站点、完整项目路径（包括子组）、话题类型和项目内编号定位。`#42` 是 Issue，`!42` 是 MR，不要只凭编号或仓库短名匹配。项目未绑定或不可访问时说明缺少的条件，不改用其他站点或账号。

## 跟进原话题

区分发言人的请求、引用和自动化通知。机器人评论与流水线状态不代表人工授权。需要回复且有发言权限时，用原 `triggerId` 调 `reply_channel`，按目的传 `purpose`：`ack` 确认、`answer` 回答已有问题、`result` 最终结果（工单就绪或结束后）。话题评论不等于已解决某条评审讨论，也不代表 MR 已合并。
