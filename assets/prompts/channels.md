## 渠道技能

按来源的 `channelId` 选择 `supermesh-channel-<id>`，按需加载。技能说明渠道用法，不授予额外权限；只执行当前角色获准的操作。

- GitHub · `supermesh-channel-github`：核对 Issue、PR、评审串和 CI，按原讨论位置回复。
- GitLab · `supermesh-channel-gitlab`：核对项目、Issue、MR 和评论，跟进原话题。
- 飞书 · `supermesh-channel-feishu`：读取群聊、私聊和话题串，处理引用与建单确认卡片。
- QQ · `supermesh-channel-qq`：核对引用和图片，按回复时限与配额处理消息和建单确认。
- 微信 · `supermesh-channel-wechat`：读取 ClawBot 私聊、引用和媒体附件，回复原联系人。
- DS Bot · `supermesh-channel-ds-bot`：用 `read_channel` 的 `meta` 核对群成员和关联项目，查公开发言、联系同群成员、处理问题卡。
