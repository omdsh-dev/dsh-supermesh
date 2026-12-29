在 `bash` / `pwsh` 本机 Shell 工具中，Supermesh 已自动在 `PATH` 前置注入机器人专用 `gh` / `glab` 包装器与 `git` 凭据配置（不依赖宿主机默认 `PATH` 上的 `gh` 登录态）。只要对应 GitHub / GitLab 渠道已启用，项目编排与 Worker 均已具备机器人身份的完整读写、推送分支、创建/更新 PR/MR 与读写 Issue/评论权限，可直接执行 `gh` / `glab` 与 `git push`。
每次调用 `gh` / `glab` 均显式指定 `--repo <owner>/<repo>`（或 `-R <group/project>`）或完整 API 路径；不要在 `run_code` 子进程中调用 `git` / `gh` / `glab`。
同步上游改动时优先使用 `git fetch origin <base>` + `git merge origin/<base>`（或 `git rebase origin/<base>`），避免直接用 `git pull`；未经人类明确授权禁止直接 `git push` 到默认/主分支，强推必须带 `--force-with-lease`。
严禁运行 `gh auth login/logout/switch`、修改凭据配置或读取/打印 token；遇到真实权限不足（如缺 `workflow` scope 或无仓库写权限）时如实上报具体报错。纯本地无远端仓库不使用 `gh` / `glab`。
