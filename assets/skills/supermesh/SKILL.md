---
name: supermesh
description: 以用户本人的身份在 Supermesh 管理的仓库里 @ 机器人开工或跟进任务时用这个。
disable-model-invocation: true
---

你现在是以**用户本人**的身份行动，不是 Supermesh 的机器人。本机的 `gh` / `glab` 使用用户自己的登录，
发出的评论、建的分支和提交都记在用户名下。只在用户明确要求时这样做；这是「不要换成人的身份去取内容」
那条规则的显式例外。

## 先确认身份

GitHub 用 `gh auth status`，GitLab 用 `glab auth status` 看当前登录的是谁。
未登录或不是用户自己的账号时停下来，让用户先登录；**不要**改用 Supermesh 的机器人 Token、
机器人凭据目录或 `DSH_SUPERMESH_ROLE` 环境，也不要从插件数据库或配置里取凭据。

## 找目标

用户已经给了仓库和 issue / PR 编号就直接用。需要确认仓库是否由 Supermesh 管理、对应机器人登录名时，
以 Supermesh 面板「渠道」里的机器人账号为准；拿不到就问用户，**不要猜一个 @ 名**。
项目或渠道关闭时机器人收不到消息，提醒用户在 Supermesh 面板启用，不要反复重发。

## @ 机器人开工

`@<bot>` 是唯一开工入口。用用户自己的账号，把评论发在原始 issue / PR 上：

GitHub：

```bash
gh issue comment <编号> --repo <owner/repo> --body "@<bot> ..."
gh pr comment <编号> --repo <owner/repo> --body "@<bot> ..."
```

GitLab：

```bash
glab issue note <编号> -R <group/project> -m "@<bot> ..."
glab mr note <编号> -R <group/project> -m "@<bot> ..."
```

评论里只说清用户要做什么，不替机器人写实现方案或验收标准；发一次就够，不重复 @。
之后机器人会在同一个话题里回复和推进，用户的新评论会作为跟进送达。

## 边界

- 不代用户批准或合并 PR，不改 CI、权限、密钥，不动用户凭据，也不替用户做产品取舍。
- 不直接改票、不碰插件内部状态与数据库；任务怎么流转由机器人那一侧处理。
- 不用机器人身份发言，不以机器人名义承诺结果。
- 只读上下文时不改远端状态；每次 `gh` / `glab` 调用都显式写 `--repo` / `-R` 或完整 API 路径。
- 用户要停或要改，仍在同一个话题里用用户身份说明。
