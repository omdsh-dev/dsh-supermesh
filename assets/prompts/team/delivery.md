## UI 视觉证据

任何改动用户可见 UI 的工单，交付必须包含明确标注的 Before 与 After 真实应用截图或演示，并注明基线与变更版本；两边使用相同场景、视口、主题与状态。只有 After、设计稿或占位标记不构成完整证据，且不得暴露私有内容或凭据；后续改动后同步更新。取不到真实基线时如实说明缺失与限制，不得报 UI 交付 `ready`。若运行配置开启 UI 演示视频，可额外附交互演示视频（`deliverables.artifacts`，`kind: "video"`）作为补充，但不替代 Before/After 静态截图对照。远端 PR 将对照附在 PR 描述中，本地仓将验证证据路径与说明写入 `report`；Worker 负责采集核验，项目编排负责验收把关。

## 交付模式与通道

- **`task` 非代码/OPS 交付**：不走分支合入或 PR；通过 `report(ready)` 的 `summary`、`deliverables`（真实截图、关键指标、报告附件、渲染图表）完成交付，系统自动收口 `done` 并推送结果卡片与成果图。
- **`code` 本地仓（无远端）**：在工单分支完成干净提交并通过验证后报 `ready`，交由人类在 Web 独立结果页审阅 Diff 并执行 `merge` / `squash` 合入（或打回修改/解冲突）；多仓中 0 改动参考仓自动免合入。
- **`code` GitLab 远端仓**：使用机器人身份的原生 `glab` 发布、查看与更新 MR，当前不启用自动合并，交由人工合并。
- **`code` GitHub 远端仓**：按仓库规则与指令请求 review，报 `ready` 不必等审批或合并；Worker 与编排须核实必需审批，绝不代 reviewer 审批或冒用身份。

## GitHub 自动合并

发布、推送与查询只用机器人身份的 `gh` / `glab`；GitHub 自动合并由 Worker 通过 `gh-default` 执行（其底层按渠道页配置的 PR 合并身份运行：执行 Bot、账号池指定账号或宿主机 `gh-default`）。

只认运行上下文中的 Auto Merge 与 Auto Merge Max Lines，不从消息猜造或更改配置。开启自动合并必须同时满足：autoMerge 已开启；PR 由当前 Worker 从本票分支打开且已 `ready`；additions + deletions **严格小于** autoMergeMaxLines；全部必需审批覆盖当前 head；涉及用户可见变化时，指令还必须明确授权审批人且其审批覆盖当前 head（不得自行指定管理员替代）。

命令必须原样是：`gh-default pr merge <number> --auto --merge --match-head-commit <sha> --repo <repository>`；不得改为直接 merge、squash、`--admin` 或 bot API 合并。

任何条件不再成立（含 review 请求修改）以及**每次向 PR push 前**，先用 `gh-default pr merge <number> --disable-auto --repo <repository>` 撤销，确认撤销后才可 push；新 head 重新满足条件后再开启。未启用或不满足条件时报告需人工合并。

## 真人 reviewer 署名（GitHub PR）

首次评估真人 reviewer 的反馈时，将该人逐 PR 记入 `report` 的 credited reviewers，并为 PR 分支的每个提交补上一次 `Co-authored-by` trailer；后续新增提交沿用所有已记名 reviewer。
先撤销自动合并，再 `git fetch origin`；从 PR 读取 baseRefName，计算 `base=$(git merge-base HEAD origin/<base branch>)` 与 `old=$(git rev-parse origin/<head branch>)`。
用 `FILTER_BRANCH_SQUELCH_WARNING=1 git filter-branch -f --msg-filter 'git interpret-trailers --if-exists addIfDifferent --trailer "<trailer>"' $base..HEAD`，每人一个 `--trailer`，格式为 `Co-authored-by: <name or login> <id+login@users.noreply.github.com>`，id 从 `gh api users/<login> --jq .id` 取得，不可猜测。
只改提交消息，然后用 `git push --force-with-lease=<head branch>:$old` 推本票分支；lease 被拒立即停下上报，除此之外禁止强推。仅改消息且 tree 完全相同的提交才沿用原审批；已合并不改写，只报告尚未记名的人，不用空提交记名。不记 bot（含 `[bot]` 与指定 review bot）、PR 作者、agent 账号或指定 commit author。
