# T-151 侧栏项目归属真实应用对照证据

本目录记录 PR #275 合并后，在隔离 profile 与隔离测试数据上的真实 DSH 应用对照。Before 为修复前基线 `a4988bf21097e584759846e8265b421bd340a93d`（#275 合并前 main）；After 由 T-174 在最终集成分支重拍，插件运行时代码来自 `7f89cb893a1bce5d129877da15f540a4715600b9`（基于 `origin/main` `2beae142dcb41606c48c3721d052aa3373383b18`，含 #279/#280/#281/#282/#283 与 T-174 对工作区提示的审计集成，运行 `pnpm run build` 重建 dist）。之后的交付提交只更新审计与证据文档，不改变插件运行时代码。

## 环境

- 真实宿主：官方 `@deepseek-ai/dsh` CLI `0.3.0-rc.4`（`lib/bin.js`，`dsh --version` 返回 `0.3.0-rc.4`），`--from-default-profile web` profile `supermesh-evidence`，真实 Chromium 渲染应用侧栏。
- 插件：Before 直接从 `a4988bf` 导出（`#275` 与 T-145 合并前 main，dist 为该提交自带构建）；After 指向本工单最终集成分支 worktree。
- 隔离：After 使用 `.temp/evidence/home-after` 与 `.temp/evidence/fixtures-after/orbit-gateway`；Before 为基线原始采集，使用其独立的 `home-before` 与 `fixtures-before`。每次运行独立 `DSH_HOME` 与独立夹具 git 仓库；未使用或修改真实 `~/.dsh`、真实数据库与真实仓库。
- 宿主权限：隔离宿主设置 `DSH_PERMISSION_MODE=danger-full-access`。默认 `workspace-write` 在本机 `.temp` 夹具上调用官方 `worktrees.create` 时因 Windows ACL 授权失败（`SetNamedSecurityInfoW failed (Win32 5)`）；该进程级环境变量只解除隔离宿主的沙箱写入限制，不影响插件对工作区归属与 worktree 路径的决策。DSH 0.4 与 T-141 不在本次验证范围。
- 截图条件：同一 Chromium、视口 1440×900、`deviceScaleFactor=2`、中文、浅色主题；Before/After 均截取完整应用窗口（2880×1800 PNG）。

## 同一场景

1. 在隔离的 Supermesh 数据库预置同一项目与仓库：`Orbit Gateway` / `orbit-gateway`，本地 git 仓库，仓库绑定缺失（`repository.workspaceId = NULL`，等价于工作区注册丢失后绑定失效）。
2. 启动真实 DSH Web 应用，由真实插件 runtime 的 reconcile 接收排入该工单的 Worker：创建会话、准备 worktree、发送派工提示，并记录工程 `header.cwd` 与实际工作目录。After 在侧栏就绪后向隔离数据库排入一个 Worker（Before 为基线原始采集），两边均等待 Worker 结束与失败结算触发的经理会话出现后截取侧栏。
3. 隔离 profile 未配置模型服务，Worker 进入模型回合后立即报错结束（`endedReason=failed`），因此侧栏行带红色错误点并触发经理会话 `[路由] Orbit Gateway`。After 截图前已等待侧栏渲染稳定并记录 `pageErrors=[]`。

## 实拍结果

| 对照项 | Before（`a4988bf`，修复前） | After（`7f89cb8`，最终运行时代码） |
| --- | --- | --- |
| 截图 | [worker-workspace-before.png](worker-workspace-before.png) | [worker-workspace-after.png](worker-workspace-after.png) |
| 侧栏可见归属 | `代理工作区` → 新会话、`[路由] Orbit Gateway`、`T-901: 订单事件重试 Worker…`（Worker 混在通用代理工作区） | `Orbit Gateway` → `订单事件重试`（Worker）；`代理工作区` 仅剩新会话与 `[路由] Orbit Gateway` |
| Worker 会话标题 | 官方自动生成的 `T-901: 订单事件重试 Worker…` | 沿用既有工单标题 `订单事件重试`（T-145 钉住标题，不发起官方自动标题请求；After 会话日志 `titleLlmRequestCount = 0`） |
| 工作区注册表归属 | Worker 仅在 `代理工作区`（`storages/workspace.json`） | Worker 仅在 `Orbit Gateway` 项目工作区，`代理工作区` 不含 Worker |
| Worker 会话 header.cwd | `$DSH_HOME/.supermesh/workspace` | `$REPO/.temp/evidence/fixtures-after/orbit-gateway`（项目工作区路径） |
| Worker 实际工作目录 | `$DSH_HOME/.supermesh/workspaces/T-901` | `<repo>/.agents/worktrees/dsh/task-d6b560` |
| 仓库工作区绑定 | 仍为 `NULL`，未创建项目工作区 | 自动创建并持久化绑定到 `Orbit Gateway` 工作区 |
| worktree 落盘 | `$DSH_HOME/.supermesh/workspaces/T-901/orbit-gateway` | `<repo>/.agents/worktrees/dsh/task-d6b560`（官方 `.agents/worktrees` 池） |
| 会话日志 | 无 `plugin:worktree/created` | 含 `plugin:worktree/created` 与 `plugin:timeline/import` |

规范化状态快照见 [evidence-before.json](evidence-before.json)、[evidence-after.json](evidence-after.json)；操作日志见 [operation-before.log](operation-before.log)、[operation-after.log](operation-after.log)。

After 采集于 `2026-12-28T15:34:04.798Z`，截图 SHA-256 为 `793ae6a4b531c7e86731dbaf384b88b76c00881e07cf092945ceb0c2a2a2b1b1`，与 `evidence-after.json` 中的 `screenshotSha256` 一致；该文件同时记录最终 `dist/index.js`、`dist/client.cjs` 与 `dist/room-DNE_JDdo.js` 的 SHA-256。Before 截图与 `evidence-before.json`、`operation-before.log` 保留 T-151 基线原始采集，截图 SHA-256 为 `b3fa6b5f995aa299a286597bce3c92137c2df578bf404691c65e65c5bf491126`。

## 已知边界

- 隔离 profile 未配置模型服务，Worker 进入模型回合后立即报错结束（`endedReason=failed`），因此侧栏行带红色错误点，失败结算通知还触发了 `[路由] Orbit Gateway` 经理会话。模型执行与失败结算不属于本对照要验证的侧栏归属；两组都在同一条件、同一模型缺失状态下截图，归属差异来自插件代码版本。
- After 的 `sidebarMembership` 记录通用 `代理工作区` 含界面空白新会话与经理会话，项目 `Orbit Gateway` 只含 Worker；该事实由 `storages/workspace.json` 与会话日志直接核对，不依赖截图文字推断。
- 本次只验证当前 main 可运行的 DSH `0.3.0-rc.4` 宿主（`engines.dsh` 为 `>=0.3.0-rc.1 <0.4.0`）；未声称 DSH 0.4 兼容，也未重做或覆盖已合并的 #275 与 T-145 实现。
