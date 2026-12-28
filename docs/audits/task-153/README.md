# T-153 / #260 真实前后证据

- 基线：`64bc651def48de8f9e7d8fd6a798ef8ef7b49379`（实际 `origin/main`，`git -c http.version=HTTP/1.1 fetch origin main` 取得）。
- 候选：本票分支最终提交（见对应 PR head；`after-unit.log`、`after-runtime.log` 与 `after-snapshot.txt` 均在最终源码与构建产物上重新运行取得）。
- 场景：DS Bot「DSH Supermesh」群的 API 目录含 Mesh（self）、Chief（main=true、role=Chief of Staff、群管理员）、admin（role=main）。没有真实凭据或用户数据；目录为单元/运行时测试夹具。

## 1. 注入聊天快照前后对照

`probe-snapshot.ts` 使用与回归测试相同的隔离目录和夹具，调用真实 `chatEnvironment.attach` 取得 reception 会话的 `[上下文注入 rev=1]`。

基线 `before-snapshot.txt`（节选）：

```text
DS Bot
  self: Mesh
  Admin: Chief
  Bots:
    - Mesh (self, Engineering delivery) target: tgt_bot_e815b7a0fc79
    - Chief (main, Chief of Staff) target: tgt_bot_942a88402ea8
    - admin target: tgt_bot_6b030cfb1f6e
  Groups:
    - DSH Supermesh target: tgt_group_992378649e43
      Members: Mesh, Chief (admin)
```

变更后 `after-snapshot.txt`（节选）：

```text
Internal roles (reception, orchestrator, manager, worker) are not chat targets; targets below are external chat channels and chat bots only.

DS Bot
  self: Mesh
  Admin (chat bot): Chief
  Bots (external chat bots, not Supermesh roles):
    - Mesh (self) target: tgt_bot_e815b7a0fc79
    - Chief target: tgt_bot_942a88402ea8
    - admin target: tgt_bot_6b030cfb1f6e
  Groups:
    - DSH Supermesh target: tgt_group_992378649e43
      Members: Mesh, Chief (group admin)
```

Chief 的稳定 target 句柄只作为外部聊天机器人 target 出现；不再渲染 `(main)`、`(Chief of Staff)` 或裸 `Admin` 标签。

## 2. 回归测试在基线失败、修复后通过

新增 `test/chief-orchestrator-routing.test.ts` 并原样放入基线 `64bc651d` 的干净源码副本运行（未带任何实现改动）：

- `before-unit.log`：11 项中 **6 失败 / 5 通过**；失败项是真实缺陷或缺失的护栏：
  - 注入快照仍为 `Chief (main, Chief of Staff)` 与 `Admin: Chief`，缺少内部角色/外部聊天机器人边界；
  - `internalRoleOf` 不存在（显示名/角色名没有显式解析）；
  - `send_channel(notice)` 传 `orchestrator` / `Chief` 只报泛化 `target_gone`，没有拒绝说明；
  - `send_channel(notice)` 发往 Chief 的 bot target **未拒绝**，真实创建了一条 `replyPurpose=notice` 的入队记录（即 #260 的误路由路径）；
  - `ask_user` 接受 Chief 的机器人触发并创建提问；
  - `delegate_to_orchestrator` 对 Chief 触发仅报权限档位 `仅聊天`，没有机器人触发边界。
- `after-unit.log`：新回归 11/11 通过，连同提示词契约、技能契约、工具输出、DS Bot 入站/提问、既有委派测试共 **8 文件 65/65 通过**。
- `after-runtime.log`：在官方运行时（真实 `dsh-*` 服务、真实工具注册表与会话）中新增 `chiefOrchestratorRouting` 场景，连同既有 `chatEnvironment` 与 `replyPurposeDedupe` 共 **3/3 通过**。新场景验证：
  - 真实注入快照不含 `Chief (main…)`，列出外部机器人 target 与内部角色边界；
  - `send_channel(notice)` 传内部角色姓名/显示名/Chief bot target（未传 `chat:true`）全部被拒，Chief 无 notice；
  - 用户向接待反馈 bug、旁听提案经 `delegate_to_orchestrator` 写入主编排内部收件箱，主编排会话存在且 `inbox.peek` 能看到委派邮件，同时 Chief target 无 notice；
  - `ask_user` 与 `delegate_to_orchestrator` 拒绝 Chief 的机器人触发，不生成提问或主编排邮件；
  - 用户明确找 Chief 聊天：`send_channel(notice, target=Chief target, chat:true)` 与群内 `@Chief` 的普通回复均正常创建渠道消息，且不写入主编排收件箱。

## 3. 完整单元测试与预存环境限制

本工作树 `vitest run --project unit` 共 130 个测试文件、976 项：**966 通过 / 10 失败**。失败均已核对与本票改动无关：

- 9 项为官方运行时用例环境预存失败：`projectSync`、`meshWorkspaceRegistration`、`plainDirectoryProject`、`plainDirectoryPromotion`、`workerRoleReload` 的 `projects.sync()` 未登记工作区；`shell`、`niubWorkerShell`、`runCodeWorkerShell` 的隔离凭据准备同样受此影响；`roleImageOffload` 缺 `sharp` win32 原生模块。将 `64bc651d` 基线源码副本按同口径复跑，`projectSync` 等 5 项与 `shell`/`roleImageOffload` 均同样失败（`baseline-runtime-fails.log`、`baseline-runtime-env.log` 保存在本次 `.temp/task153/` 工作日志，不入库）。
- 1 项 `test/multi-repo-delivery.test.ts` 并行满载时 5s 超时；单独复跑 6/6 通过。
- 新增/相关聚焦测试与官方运行时新场景见上，全部通过；仓库 `eslint .` 与 `tsc` 均通过。

## 4. 复现命令

```bash
# 基线副本（任意位于 .temp 下的 64bc651d 独立检出，挂载本工作树依赖）
node node_modules/vitest/vitest.mjs run --project unit test/chief-orchestrator-routing.test.ts

# 修复后（本工作树）
node node_modules/vitest/vitest.mjs run --project unit test/chief-orchestrator-routing.test.ts \
  test/prompt-contracts.test.ts test/skill-contracts.test.ts test/skill-roots.test.ts \
  test/reception-delegate.test.ts test/tool-output.test.ts test/chat-ds-bot-inbound.test.ts \
  test/chat-ds-bot-questions.test.ts
node node_modules/vitest/vitest.mjs run --project unit test/supermesh-runtime.test.ts \
  -t "chiefOrchestratorRouting|chatEnvironment|replyPurposeDedupe"

# 快照探测（隔离 DSH_HOME；before 版本需在 64bc651d 源码副本中运行）
node --import tsx probe-snapshot.ts
```
