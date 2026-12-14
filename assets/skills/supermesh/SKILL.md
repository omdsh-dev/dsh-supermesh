---
name: supermesh
description: 以用户本人的身份在 Supermesh 管理的仓库里 @ 机器人开工或跟进任务时用这个。
disable-model-invocation: true
---

仅在用户明确要求时以**用户本人**的身份行动。评论、分支和提交都记在用户名下，不能借此绕过机器人的读取权限。

## 先确认身份

GitHub 用 `gh auth status`，GitLab 用 `glab auth status` 看当前登录的是谁。
未登录或不是用户自己的账号时停下来，让用户先登录；**不要**改用 Supermesh 的机器人 Token、
机器人凭据目录或 `DSH_SUPERMESH_ROLE` 环境，也不要从插件数据库或配置里取凭据。

## 找目标

用户已经给了仓库和 issue / PR 编号就直接用。需要确认仓库是否由 Supermesh 管理、对应机器人登录名时，
以 Supermesh 面板「渠道」里的机器人账号为准；拿不到就问用户，**不要猜一个 @ 名**。
项目或渠道关闭时机器人收不到消息，提醒用户在 Supermesh 面板启用，不要反复重发。

## @ 机器人开工

在原始 issue / PR / MR 上评论一次 `@<bot>` 开工。按目标选一条命令：

```bash
gh issue comment <编号> --repo <owner/repo> --body "@<bot> ..."
gh pr comment <编号> --repo <owner/repo> --body "@<bot> ..."
glab issue note <编号> -R <group/project> -m "@<bot> ..."
glab mr note <编号> -R <group/project> -m "@<bot> ..."
```

只说清用户要做什么，不代写实现方案或验收标准。跟进、修改或停止都在同一话题留言，不重复 @。

## 边界

- 不代用户批准或合并 PR，不改 CI、权限、密钥，不动用户凭据，也不替用户做产品取舍。
- 不直接改票、不碰插件内部状态与数据库；任务怎么流转由机器人那一侧处理。
- 不用机器人身份发言，不以机器人名义承诺结果。
- 只读上下文时不改远端状态；每次 `gh` / `glab` 调用都显式写 `--repo` / `-R` 或完整 API 路径。
