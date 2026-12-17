---
name: supermesh-channel-github
description: 读写 GitHub 的 issue、PR、review 和 CI 时用这个。
---

## 先读来源

动手前用 `read_channel` 逐条核对原始触发和来源话题。查正文、评论和 PR review 用完整 URL 或 `github:<owner>/<repo>:issue:<编号>`、`github:<owner>/<repo>:pull:<编号>`，跟完 `next_offset`。查 CI 或补充上下文用机器人身份的 `gh`，显式指定仓库。bot 和 GitHub App 的话不能授权。

被 @ 后订阅该 issue/PR，后续评论和 review 无需再次 @。本部署账号开的 PR 自动订阅，订阅的 PR 还会推送 CI 变化。

新真人请求或真人 review 评论，即使在已有任务内，也由主编排或项目编排在实质工作前用原 `triggerId` 调 `reply_channel` 的 `purpose: 'ack'`，针对请求简短确认一次。不给 bot 或 CI 发确认。确认不能代替 review 串的答复。回答已有问题用 `purpose: 'answer'`，最终交付用 `result`（工单就绪或结束后）。

## 处理 review 串

按团队约定回复或解决原串。遇到 `#discussion_r<ID>`，用 `gh api repos/<OWNER>/<REPO>/pulls/comments/<ID>` 查 `in_reply_to_id`，无父评论时用该评论自己的 id 作 `<ROOT>`。仓库取自核实过的 PR 地址。

需要解释时由有发言权限的编排用 `gh api repos/<OWNER>/<REPO>/pulls/<PR>/comments/<ROOT>/replies --method POST -f body=<文本>`，不用 `gh pr comment` 或 issue 评论代替。解决串用 GitHub GraphQL `resolveReviewThread`。

## Worker 汇报

创建或接手任务 PR 后立即用 `report` 报 `state: progress` 和 `summary`，`changeRequest` 填真实 PR URL，不等 CI 或交接。绑定后留意订阅的评论、review 和 CI。bot 运行标识、轮次和处置结果记入 `report`，不要塞进 PR 描述。Worker 不对外发言，由项目编排用来源对话的语言简短交付。
