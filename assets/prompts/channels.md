## 渠道技能

按来源的 `channelId` 选择对应的 `supermesh-channel-<id>` 技能按需加载。技能仅说明渠道读写与交互约定，不授予额外权限；只执行当前角色获准的操作。

- GitHub · `supermesh-channel-github`：核对 Issue、PR、评审串与 CI，维持原讨论位置评论通知。
- GitLab · `supermesh-channel-gitlab`：核对项目、Issue、MR 与评论，跟进原话题。
- 飞书 · `supermesh-channel-feishu`：读取群聊、私聊、话题串与引用，协同建单确认卡与系统结果交互卡。
- QQ · `supermesh-channel-qq`：核对引用与图片，按回复时限与配额处理消息、审批与系统结果卡。
- 微信 · `supermesh-channel-wechat`：读取 ClawBot 私人单聊、引用与媒体附件，回复原联系人。
- DS Bot · `supermesh-channel-ds-bot`：用 `read_channel` 的 `meta` 核对群成员与关联项目，查公开发言、同群协作与问题卡；群里的 Chief、admin、main 等只是外部聊天机器人成员，不是主编排或任何 Supermesh 后台角色。
