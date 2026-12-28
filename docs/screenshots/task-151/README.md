# T-151 侧栏项目归属真实应用对照证据

本目录记录 PR #275 合并后，在隔离 profile 与隔离数据上对合并前基线（`a4988bf`）与最终集成 head（`e40ab8f`，基于 `main` `87b74ff` 的 T-145 标题修复叠加本票审计改动）进行的真实 DSH 应用对照。

## 环境

- 真实宿主：官方 `@deepseek-ai/dsh` CLI `0.3.0-rc.4`（`lib/bin.js`，`dsh --version` 返回 `0.3.0-rc.4`），`--from-default-profile web` profile `supermesh-evidence`，真实 Chromium 渲染应用侧栏。
- 插件：Before 直接从 `a4988bf` 导出（`#275` 与 T-145 合并前 main，dist 为该提交自带构建）；After 指向最终集成 head `e40ab8f` 工作树（dist 已由合并后的源码重建，含 T-144 工作树/归属与 T-145 标题保留）。
- 隔离：每次运行独立 `DSH_HOME=.../.temp/evidence/home-<arm>`、独立夹具仓库 `fixtures-<arm>/orbit-gateway`；未使用或修改真实 `~/.dsh`、真实数据库与真实仓库。
- 宿主权限：隔离宿主设置 `DSH_PERMISSION_MODE=danger-full-access`。默认 `workspace-write` 在本机 `.temp` 夹具上调用官方 `worktrees.create` 时因 Windows ACL 授权失败（`SetNamedSecurityInfoW failed (Win32 5)`）；该进程级环境变量只解除隔离宿主的沙箱写入限制，不影响插件对工作区归属与 worktree 路径的决策。DSH 0.4 与 T-141 不在本次验证范围。
- 截图条件：同一 Chromium、视口 1440×900、`deviceScaleFactor=2`、中文、浅色主题；Before/After 均截取完整应用窗口（2880×1800 PNG）。

## 同一场景

1. 在隔离的 Supermesh 数据库预置同一项目与仓库：`Orbit Gateway` / `orbit-gateway`，本地 git 仓库，仓库绑定缺失（`repository.workspaceId = NULL`，等价于工作区注册丢失后绑定失效）。
2. 预置工单 `T-901 订单事件重试`（`code` 模式）并挂载该仓库，排入一个 Worker；由真实插件 runtime 的下一次 reconcile 正常创建会话、准备 worktree、发送派工提示。
3. 打开真实 DSH Web 应用，等待 Worker 会话出现并展开项目工作区（仅 After 存在），截取侧栏。

## 实拍结果

| 对照项 | Before（`a4988bf`，修复前） | After（`e40ab8f`，修复后） |
| --- | --- | --- |
| 截图 | [worker-workspace-before.png](worker-workspace-before.png) | [worker-workspace-after.png](worker-workspace-after.png) |
| 侧栏可见归属 | `代理工作区` → 新会话、`[路由] Orbit Gateway`、`T-901: 订单事件重试 Worker…`（Worker 混在通用代理工作区） | `Orbit Gateway` → `订单事件重试`（Worker）；`代理工作区` 仅剩新会话与 `[路由] Orbit Gateway` |
| Worker 会话标题 | 官方自动生成的 `T-901: 订单事件重试 Worker…` | 沿用既有工单标题 `订单事件重试`（T-145 钉住标题，不发起官方自动标题请求） |
| 工作区注册表归属 | Worker 仅在 `代理工作区`（`storages/workspace.json`） | Worker 仅在 `Orbit Gateway` 项目工作区，`代理工作区` 不含 Worker |
| Worker 会话 header.cwd | `$DSH_HOME/.supermesh/workspace` | `$REPO/.temp/evidence/fixtures-after/orbit-gateway`（项目工作区路径） |
| Worker 实际工作目录 | `$DSH_HOME/.supermesh/workspaces/T-901` | `<repo>/.agents/worktrees/dsh/task-d6b560` |
| 仓库工作区绑定 | 仍为 `NULL`，未创建项目工作区 | 自动创建并持久化绑定到 `Orbit Gateway` 工作区 |
| worktree 落盘 | `$DSH_HOME/.supermesh/workspaces/T-901/orbit-gateway` | `<repo>/.agents/worktrees/dsh/task-d6b560`（官方 `.agents/worktrees` 池） |
| 会话日志 | 无 `plugin:worktree/created` | 含 `plugin:worktree/created` 与 `plugin:timeline/import` |

规范化状态快照见 [evidence-before.json](evidence-before.json)、[evidence-after.json](evidence-after.json)；操作日志见 [operation-before.log](operation-before.log)、[operation-after.log](operation-after.log)。

## 已知边界

- 隔离 profile 未配置模型服务，Worker 进入模型回合后立即报错结束（`endedReason=failed`），因此侧栏行带红色错误点，失败结算通知还触发了 `[路由] Orbit Gateway` 经理会话。模型执行与失败结算不属于本对照要验证的侧栏归属；两组都在同一条件、同一时机截图，归属差异来自插件代码版本。
- 本次只验证当前 main 可运行的 DSH `0.3.0-rc.4` 宿主（`engines.dsh` 为 `>=0.3.0-rc.1 <0.4.0`）；未声称 DSH 0.4 兼容，也未重做或覆盖已合并的 #275 与 T-145 实现。
