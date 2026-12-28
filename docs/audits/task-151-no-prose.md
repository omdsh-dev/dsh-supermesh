# T-151：PR #275 agent-facing 文本 /no-prose 审计记录

- 审计基线：原始清点在 `da1a1d728ec5c2bccef09c2778c73ea9e82f76dd`（PR #275 合并提交）上对比其父基线。T-174 在最新 `origin/main` `2beae142dcb41606c48c3721d052aa3373383b18`（含 #279 / #280 / #281 / #282 / #283：普通非 Git 目录、原子构建与 Worker 恢复、T-154 人工兜底与全局处理控制等）上重新集成并复核全部 9 个对象；下表字节、行数、diff 与分类结论以 T-174 最终运行时代码提交 `7f89cb893a1bce5d129877da15f540a4715600b9` 相对最新 `main` 的最终差异为准，之后的交付提交只更新审计与截图证据文档。
- 审计对象：PR #275 改动中属于 agent-facing 提示词、文档、工具描述或派工提示模板的文件，共 9 个；不扩展到 #275 未触及的 Skills、文档或其他业务代码。
- 规范依据：宿主 `/no-prose` skill（Step 1 清点分类 → Step 2 先机械化/删除死文本 → Step 3 对存活的可删文本做消融）。本仓库既有同类提交（`0bed935`、`fd3fee0`、`cae2349`、`bc40540`、`b376a16`）的处置口径：删实现复述，保留无法由类型、lint 或测试替代的操作、安全与质量护栏。
- 分类记号：**R** = 复述代码/类型/实现细节或已废弃事实；**M** = 可机械化强制（类型、lint、测试或运行时已强制）；**J** = 不可机械替代的操作、权限、安全或判断取舍护栏；**F** = 事实引用，但运行时派工提示已提供的事实不再在常驻提示里重复。
- 字节口径：表中字节数为 Git 对象按 LF 规范化后的字节数（避免 Windows 工作区 CRLF 检出差异），可用 `git cat-file blob <ref>:<path>` 复核。

## 1. 范围与排除

PR #275 共改动 24 个文件，其中与 agent-facing 文本/提示相关的文件如下；`dist/*` 是构建产物，随 `src/*` 重建而不单独手改；`src/service/session.ts`、`worker.ts`、`result.ts`、`worktree.ts` 的改动是运行时逻辑、日志与机器错误码，不是面向代理的文案；`test/*` 为测试夹具与断言，均不在本次 agent-facing 文本改写范围。

T-174 冲突收敛：`origin/main` 的 #280 在同一批 manager/worker 提示与 `dispatch_worker` 工具描述中增加了普通非 Git 目录的直推护栏。合并时保留全部 `worktree: false` 直推、禁止 `git init`/分支/PR 以及“普通目录不支持 worktree、会提示需要 Git”的行为说明与护栏；同时按同一 `/no-prose` 口径，删掉 #280 在常驻提示与工具描述里重新加入的仓库本地 `.agents/worktrees` 布局/官方 worktree 服务复述，路径仍以运行时派工提示的 `path=` 为准。#281 在 `docs/flow.md` 新增的人类跟进复活规则、#282 的运行时与构建改动、#283（T-154）的人工兜底与全局处理控制（含 `dispatch_worker` 暂停校验）属于已合入功能，原样保留；本票不重写其实现。

| 文件 | 审计前 | 审计后 | 处置 |
| --- | ---: | ---: | --- |
| `assets/prompts/manager.md` | 10052 B / 60 行 | 9937 B / 60 行 | 需改；整文件覆盖重写 |
| `assets/prompts/shared.md` | 1649 B / 8 行 | 1649 B / 8 行 | 已符合；证据保留，未改 |
| `assets/prompts/worker.md` | 8363 B / 54 行 | 8236 B / 54 行 | 需改；整文件覆盖重写 |
| `docs/agents.md` | 6890 B / 47 行 | 6802 B / 47 行 | 需改；整文件覆盖重写 |
| `docs/flow.md` | 9730 B / 102 行 | 9707 B / 102 行 | 需改；整文件覆盖重写 |
| `src/service/worker.prompt.ts` | 8073 B / 175 行 | 8018 B / 175 行 | 需改；整句替换派工提示模板 |
| `src/ai/manager/index.ts` | 2224 B / 74 行 | 2224 B / 74 行 | 已符合；证据保留，未改 |
| `src/ai/manager/tools/worker.ts` | 18302 B / 372 行 | 18218 B / 372 行 | 需改；整句替换 2 条工具/参数描述 |
| `src/ai/orchestrator/tools/project.ts` | 17887 B / 423 行 | 17884 B / 423 行 | 需改；整句替换 1 条参数描述 |
| **合计** | **83170 B** | **82675 B** | 7 个文件覆盖式改写，净减 495 B；diff `+17/-17`，无追加段落、无重复堆叠 |

说明：`shared.md` 与 `manager/index.ts` 复核后已符合规范，保持原文，未为“凑改写”而动。其余 7 个文件的最终内容均以整文件/整句替换方式写入，但改写过程中与原文一致的行不产生 diff，因此 git 统计只显示实际变化的 17 行；逐项对照覆盖全部 9 个文件的每一段/每条规则。

## 2. 逐文件逐项对照

### 2.1 `assets/prompts/manager.md`（60 行，10052 → 9937 B）

| # | 位置 | 原文要点 | 归类 | 对照依据与处置 |
| --- | --- | --- | --- | --- |
| M1 | L1 | Manager 身份、1 项目 : N 个目录或仓库（Git 或普通非 Git 目录）、每票挂所需目录/仓库 | J | 角色模型；#280 已补充普通非 Git 目录，`docs/agents.md` 与 `src/ai/manager/index.ts` 保持一致；保留 |
| M2 | L1 | “共享代理工作区不是项目目录”，先 `inbox_read` 核对项目、绑定清单、各目录路径与远端，读代码用绝对路径 | J | 现 Manager 仍在 `session.workspace()` 的通用代理工作区（`src/service/session.ts` `workspace()`），防误读约束保留 |
| M3 | L3 | 改代码/切分支/解冲突/修 CI/提交推送交 Worker；续推用 `send`、重开用 `retry_ticket` | J | 角色边界与工具选择，保留 |
| M4 | L7 | `dispatch_worker` 用途；人工触发/跟进优先，槽位满自动排队 | J | 调度策略，保留 |
| M5 | L7 | 独立工作树必须传英文短语 `branch`；系统统一加 `dsh/`，不要带前缀或任务号 | M/J | 接口契约；`workerBranch`（`src/utils/branch.ts`）与 `src/ai/manager/tools/worker.ts` 校验前缀/ASCII，短语质量无法机械化，保留 |
| M6 | L7 | “系统按官方协议在仓库根目录 `.agents/worktrees/<branch>` 下建立…”；`<branch>` 与 `dsh/<英文短语>` 双重表述 | R | 复述 `officialWorktreePath`/`createOfficialWorktree`（`src/service/worktree.ts:491-553,646-649`）和官方池路径；删路径机制，改为“系统为本次参与的各仓库分别创建本票独立 worktree”，分支与真实路径由派工提示给出 |
| M7 | L7 | “Worker 工作目录默认指向首个仓库 worktree，其余仓库路径…逐条列出” | F | 已改由运行时数据承载（`worker.prompt.ts:143-149`；`worker.ts:661-664`）；保留压缩后的行为说明，不再重复布局 |
| M8 | L7 | “使单 Worker 可无缝完成单仓或跨仓协同” + “官方归档清理与安全补偿自动回收” | R | 前者是设计动机复述，后者是 `cleanupTicketWorkspace` 实现细节（`worktree.ts:294-348`）；删除，改写为可验证行为与护栏“工单归档时系统自动回收工作树，有未提交改动的工作树保留为证据”（`test/multi-repo-delivery.test.ts:476-530` 与 runtime 用例覆盖） |
| M9 | L8 | 建树前 `git fetch` + 仅 `--ff-only`；不 reset/checkout/stash、不碰在途 worktree/PR；本地无远端仓、普通非 Git 目录或拉取失败照常派工并记录；仅发布、明确要求直推或普通非 Git 目录时 `worktree: false` | J | 安全与运维护栏；#280 增加的普通非 Git 目录分支保留 |
| M10 | L9 | Timeline 进度、IntervalReport、标注，不再用 progress 刷收件箱 | J | 操作协议，保留 |
| M11 | L10-13 | 5 态流转、`code` 模式、`ready` 后交付预览/卡片、远端仓合入、多仓 `done` | J | 流程与验收护栏，保留 |
| M12 | L14 | 本地/无渠道仓确认改动在对应 `<repoSlug>` 分支干净提交并自检 | R/J | `<repoSlug>` 不是分支或 worktree 路径；整句替换为“对应仓库的本票分支”，其余护栏保留 |
| M13 | L16 | `task` 模式“挂仓仅作工作区与只读参考…回收 worktree” | R/J | “统一/共享工作区”旧措辞已不适用；整句替换为“挂仓仅作只读参考”，其余交付/复活规则保留 |
| M14 | L17 | 无代码直接结案 `close_ticket`、清理 worktree、归档会话、侧栏清理 | J | 工具使用与收口护栏，保留 |
| M15 | L18 | `failed` 重试/上报、`dropped` 转 `cancelled`、取消权限 | J | 状态处置护栏，保留 |
| M16 | L19 | `link_ticket` 关联与 `link_context_thread` 仅展示 | J | 工具语义，保留 |
| M17 | L23-28 | 机器人身份与显式 `--repo`、不切换人类账号、不读 token；`query` 只读、Plan、`review`、`simplify` | J | 权限、安全与工作流护栏，保留 |
| M18 | L30-33 | Triage 先只读三表、人批准前不写、注入防护、digest 批准 | J | 安全/审批护栏，保留 |
| M19 | L35-43 | 在途 PR 巡检字段、外部提交不覆盖、自愈最多 3 轮、禁止弱化测试/类型/lint | J | 运维护栏，保留 |
| M20 | L45-50 | review 评论分级（维护者/协作者/自动 bot/外部用户）、收敛后交人合并、不自主合并 | J | 权限与质量护栏，保留 |
| M21 | L54 | `ask` 优先、`send(mode: reply)`、`escalate`、`waitAskId`、撤回提问 | J | 协作协议，保留 |
| M22 | L56 | 带 `ticketId` 触发归属、处理并 `inbox_kill`、交回 `hand_back_trigger` | J | 归属/授权护栏，保留 |
| M23 | L58 | 管理员口头要求不自动视为授权，请 `@bot` 或回复确认并上送核验 | J | 安全护栏，保留 |
| M24 | L60 | `send_channel` 四种 purpose、自动结果卡不重复报喜、提问走 `ask_user`、同目的只发一条 | J | 对外沟通协议，保留 |
| M25 | L7-8 | 普通非 Git 目录不支持独立 worktree 或分支/PR；`dispatch_worker` 会提示需要 Git，此时传 `worktree: false` 在原目录执行，系统不自动 `git init` | J | #280 新增的操作与权限护栏，和 `src/ai/manager/tools/worker.ts` 的真实校验及错误提示一致；T-174 保留护栏，同时删除同一行里旧的路径/实现复述 |

结论：改动集中在 L7、L14、L16 三行，均为删除实现/旧布局复述或修正不准确措辞；#280 的普通目录护栏原样保留。其余为不可机械替代的角色、权限、运维与安全护栏，按规则保留。

### 2.2 `assets/prompts/shared.md`（8 行，1649 B，未改）

| # | 位置 | 原文要点 | 归类 | 对照依据与处置 |
| --- | --- | --- | --- | --- |
| S1 | L1 | Reception 渠道统一沟通、直查票摘要、研发/排查/写操作委派主编排 | J | 角色边界；`test/prompt-contracts.test.ts` 校验提示引用工具与授权一致，保留 |
| S2 | L2 | Orchestrator 分诊、准入、项目/仓库接入、派单与提问；不写代码、不建分支、不越级指挥 | J | 角色边界，保留 |
| S3 | L3 | Manager 管理 1..N 仓库或普通非 Git 目录、拉起单 Worker 在本地 worktree（普通目录原目录直推）协同、验收与在途 PR/CI 运维 | J/F | #275 已改为仓库本地 worktree 事实；#280 补充普通目录直推，仍为角色摘要必需，保留 |
| S4 | L4 | Worker 在 `.agents/worktrees` 独立 worktree（普通目录原目录直推，不自动 `git init`）调查/编码/验证、只向 Manager 汇报、不对外发言 | J/F | #275 与 #280 已更新为当前事实；保留 |
| S5 | L6 | “路由不等于改写需求”：只传目标、约束、来源、确认取舍；不添加实现/验收标准 | J | 路由质量护栏，无法机械化，保留 |
| S6 | L8 | Supermesh 短 ID 规范：`th/tr/m/r/p/s/i` 前缀原样传递，来源已有字段不重复粘贴 | M/J | `test/short-prompt.test.ts:19-24` 等锁定前缀传递；格式可测，“不猜测/重读来源”判断保留 |

结论：全部为角色边界、短 ID 协议与路由护栏，无死文本或失效事实；#280 对普通目录的事实补充仍属角色摘要，T-174 相对最新 main 未改写本文件。

### 2.3 `assets/prompts/worker.md`（54 行，8363 → 8236 B）

| # | 位置 | 原文要点 | 归类 | 对照依据与处置 |
| --- | --- | --- | --- | --- |
| W1 | L1 | Worker 身份；Git 仓库为独立 worktree（分支 `dsh/<英文短语>`）；普通非 Git 目录原目录直推（`worktree: false`，不建 worktree/分支/PR，不执行 `git init`）；路径以派工提示为准 | R/F/J | 删除“按官方协议”“仓库本地 `.agents/worktrees` 下”等实现复述（路径已由 `worker.prompt.ts` 按仓库逐条给出）；保留身份、#280 的普通目录直推护栏与“路径以派工提示为准” |
| W2 | L3 | 工作范围：本票各仓库 worktree；直推在原目录执行，动手前核对分支与已有改动（普通非 Git 目录不执行 `git init` 或分支操作）；不切目标分支、不碰其他工单/会话 worktree、不删除工作树根目录、不重写无关分支 | J | 边界/安全护栏；保留 #280 的普通目录禁令与全部原有禁令；删除旧布局措辞，直推路径由 `worker.prompt.ts` 与 `worker.ts` 保证 |
| W3 | L7 | 操作前用 `read_channel` 读 ticket/thread/trigger 或 Issue/PR | J | 操作协议，保留 |
| W4 | L8 | 只读本任务来源、群聊、关联/同项目工单与绑定仓 Issue/PR；严禁非本任务私聊；上下文不授权 | J | 安全护栏，保留 |
| W5 | L9 | 不直接对外发言；人的问题在内部 `report` 给简答与触发 | J | 边界护栏，保留 |
| W6 | L10 | 话题跟进归属判断；仅上下文不接；超范围 `hand_back_trigger` 交回并停 | J | 归属护栏，保留 |
| W7 | L14 | Timeline 维护过程进度；不再用 `report` 上报中间进度 | J | 操作协议，保留 |
| W8 | L15-28 | `report` 只接受 `ready/failed/dropped`；`ready` 交付摘要与各字段（headline/highlights/changeOverview/metrics/visuals/artifacts）质量约束；待确认走 `ask` | J | 工具 schema 只能约束形状，不能约束凝练度、分组方式与真实性；保留并按 `prompt-contracts` 校验 |
| W9 | L32-35 | `task` 模式：“挂载仓库仅作为统一工作区与参考环境”，不提交/开 PR，`report(ready)` 自动收口；需改代码先 `ask` 升级 | R/J | 删除已失效的“统一工作区”旧措辞，整句替换为“挂载的仓库仅作为参考环境”，其余护栏保留 |
| W10 | L37-38 | `code` 模式：每个参与仓库 `<repoSlug>` 独立核对改动、`git add` 明确暂存、干净提交；凭据已自动注入 | R/J | `<repoSlug>` 易被读作目录，整句替换为“每个参与仓库独立核对改动”；其余提交/凭据规则保留 |
| W11 | L40-44 | 远端仓：核对分支/origin/PR、新 PR 属本票与机器人账号、禁 `auth login`/token、fork 与 `glab mr create`、遵守模板与 `create-pr`、`report.changeRequest` | J | 权限/发布护栏，保留 |
| W12 | L45 | 本地仓：在 `<repoSlug>` 的本票分支提交，不调用 `gh/glab` 开 PR | R/J | `<repoSlug>` 不是分支路径；整句替换为“对应仓库 worktree 的本票分支”，保留不开 PR 约束 |
| W13 | L47-48 | 本地仓干净提交后 `report(ready)` 等人类 Web 合入，打回继续 | J | 交付流程，保留 |
| W14 | L50-53 | 推已有 PR 前查 open；已合并/关闭即撤权；真人解决同问题则关本票 PR 并指向；`recoveryNote` 检查 | J | 撤权与恢复护栏，保留 |
| W15 | L54 | `recoveryNote` 先检查各仓库 `<repoSlug>` 目录、Git 历史与远端 | R/J | `<repoSlug>` 目录是旧共享布局遗留；整句替换为“各仓库 worktree 目录”，其余恢复规则保留 |

结论：改动 6 处（L1、L3、L34、L38、L47、L54），去掉布局复述、重复直推描述与 `<repoSlug>` 目录遗留；#280 的普通目录直推与禁止 `git init` 护栏保留。其余操作/安全护栏保留，新派工提示测试锁定真实路径输出。

### 2.4 `docs/agents.md`（47 行，6890 → 6802 B）

| # | 位置 | 原文要点 | 归类 | 对照依据与处置 |
| --- | --- | --- | --- | --- |
| A1 | L3 | 四角色协作综述：Worker 在工单各仓库本地 worktree 编码验证 | J | 总述与实现一致，保留 |
| A2 | L7-10 | 四角色职责/边界表；Worker 行含 `.agents/worktrees` 独立 worktree | J/F/M | 角色边界；`test/prompt-contracts.test.ts` 证明工具授权与提示一致；`worktree.ts` 路径一致；保留 |
| A3 | L14-19 | 提示词分层与 `composePrompt` 装载表（哪些 md 供给哪些角色） | M/J | 装载关系已由 `src/ai/_shared/compose-prompt.ts:5-13` 实现并被 `prompt-contracts.test.ts:34-46` 强制；该段是架构文档的导航说明，非重复指令；保留（未新增重复） |
| A4 | L23 | 一步派单 `dispatch_ticket` 与只读/triage/review/simplify 路由 | J | 流程说明，保留 |
| A5 | L24 | 1 项目 : N 仓库、local/clone/init、敏感路径护栏、新增仓库须 `ask_user` 批准 | J | 权限/安全护栏，保留 |
| A6 | L25 | `TicketThread` source/followed/context 与 attach/unlink | J | 数据关系/工具语义，保留 |
| A7 | L29 | “系统按官方协议…根目录 `.agents/worktrees/<branch>`…未覆盖的复用/多仓/历史目录由插件做幂等安全补偿” | R/J | 删路径与补偿实现复述（`worktree.ts:233-256,294-348`），保留行为“通过宿主 worktree 服务为参与仓库创建本票独立 worktree 并记入 Worker 会话日志；工作目录指向首个 worktree，其余路径写入派工提示；有未提交改动或仍被引用的工作树保留为证据”；证据为 runtime 用例与 `multi-repo-delivery.test.ts:476-530` |
| A8 | L30 | Timeline 初始任务树、`[done/total]`、IntervalReport、人工标注/优先级/暂停 | J | 功能规则，保留 |
| A9 | L31 | `report` 三态、`resultSummary`、结果页/卡片、PR 绑定与本地合入 | J | 交付护栏，保留 |
| A10 | L32 | Worker `ask`、Manager `send`/`escalate`、`ask_user` 确认 | J | 协议，保留 |
| A11 | L36-41 | 渠道 skill、`read_channel`、`inbox_*`；聊天单口发声；结果卡片双通道；`send_channel` purpose 与幂等 | J | 渠道/权限护栏，保留 |
| A12 | L45-47 | 聊天环境快照/Diff、DS Bot 轮次上下文与授权边界 | J | 运行时上下文规则，保留 |

结论：仅 L29 一条需改写；其余为架构导航、角色边界、权限与渠道护栏，保留。

### 2.5 `docs/flow.md`（102 行，9730 → 9707 B）

| # | 位置 | 原文要点 | 归类 | 对照依据与处置 |
| --- | --- | --- | --- | --- |
| F1 | L3 | 流程总述：“项目 → 多仓库 → 5 态工单 → 共享工作区单 Worker → 双模交付” | R | 与同文件 L14/L69 及实现不一致的旧布局词；整句替换为“工单隔离工作区单 Worker” |
| F2 | L7-32 | 全景 mermaid：角色、渠道、派工、Timeline、合入/打回、结果卡 | J/F | #275 已更新 Worker 节点；图示与当前流程一致，保留 |
| F3 | L34 | Worker 无收件箱，由 `dispatch_worker`/`send` 驱动；其余走 Inbox | J | 流程规则，保留 |
| F4 | L38-42 | 采集入 Thread/Trigger；聊天准入与权限档、`ask_user(approval)`；订阅投递与 `triage`；TicketThread 三关联 | J | 路由/权限规则；#281 新增人类跟进复活 `done` 票的规则，T-174 原样保留 |
| F5 | L46-58 | 5 态 stateDiagram | J/F | 状态机示意，与 `TicketStatus` 实现一致，保留 |
| F6 | L60-64 | `code`/`task` 交付、5 态与正交标记、每仓 `repositoryIds` 显式挂载 | J | 交付/流程护栏，保留 |
| F7 | L68 | 项目与仓库模型、唯一 slug、目录、远端、来源类型、`ask_user` 确认与敏感路径护栏 | J | 领域模型与安全护栏，保留 |
| F8 | L69 | 工作区 bullet 中“（按工单标题生成，无可用 ASCII 时用任务号摘要兜底）”及完整实现复述 | R | 分支生成规则是 `worktreeBranch`（`src/utils/branch.ts`）实现细节；删除该括号，保留当前路径/分支事实、会话日志、工作目录、路径进派工提示与保留证据策略；与 L73 旧 `<repo.slug>` 表述一并修正 |
| F9 | L70 | `TicketRepository.status` 枚举 | F | 领域状态参考，未涉及 #275 变更且可与 prisma schema 对照；保留，不改业务语义 |
| F10 | L73 | 本地仓：Worker 在 `<repo.slug>` 的工单分支上提交 | R/J | `<repo.slug>` 是旧共享目录路径；整句替换为“对应仓库 worktree 的本票分支”，其余 Diff/合入/冲突/清理行为保留 |
| F11 | L78-80 | Timeline 导入、Worker 维护、服务端聚合字段与人工介入 | J | 功能协作规则，保留 |
| F12 | L84-89 | 结果卡片与渠道通知（publicBaseUrl、飞书/QQ/DS Bot 微信、Git 评论） | J | 产品行为规则，保留 |
| F13 | L93-95 | 汇报/提问、Inbox 处理/投递状态、去重与单口转述 | J | 协议规则，保留 |
| F14 | L99-102 | 在途 PR/CI 巡检、注入防护、合并归属、review 分级、自动合并命令约束 | J | 运维/安全护栏，保留 |

结论：改动 3 处（L3、L69、L73），清除旧共享目录残留与分支生成实现复述；#281 的复活流程规则保留。其余为流程与安全护栏，保留。

### 2.6 `src/service/worker.prompt.ts`（175 行，8073 → 8018 B）

| # | 位置 | 原文要点 | 归类 | 对照依据与处置 |
| --- | --- | --- | --- | --- |
| P1 | L140-149 | 直推模式文案：普通 Git 目录为 `工作目录：项目原目录（worktree: false）…`；#280 为普通非 Git 目录增加 `plainDirectory` 分支（不执行 `git init`、分支、提交或 PR/MR）；非直推且首次派工且有仓库时输出工作目录、仓库清单与配置 | J/M | 运行时按实际模式选择输出；`worker.ts` 传入真实 `workspaceDir`/`worktreePath`/`plainDirectory`；直推行与 #280 普通目录文案保留，新增测试锁定不输出 worktree 清单 |
| P2 | L145-147 | 仓库清单头 `参与仓库（各自为独立的 Git worktree，位于仓库根目录 .agents/worktrees 下；多仓时按下列路径访问）：` | R | “位于仓库根目录 `.agents/worktrees` 下”是重复且会随布局漂移的实现复述；紧随其后的 `path=` 已给出真实路径，整句替换为“参与仓库（各自为独立的 Git worktree，按下列路径访问）：” |
| P3 | L147 | 每仓一行 `slug (name) \| path=… \| branch=… \| base=… \| mode=remote/local` | F | 运行时事实输出，由 `worker.ts:661-711` 真实数据填充；保留并由新测试锁定格式与值 |
| P4 | L150-152 | `task` 模式提示；L153-158 输入图片；L159-168 上下文/来源；L170-171 来源话题与注意 | J | 运行时拼接规则与提示数据，保留 |

结论：改动 1 句（L146），避免常驻模板复述路径布局；补 2 条真实格式/直推模式测试。

### 2.7 `src/ai/manager/index.ts`（74 行，2224 B，未改）

| # | 位置 | 原文要点 | 归类 | 对照依据与处置 |
| --- | --- | --- | --- | --- |
| I1 | L14-19 | Manager preset 描述：1 项目 : N 仓库，派单 Worker 在参与仓库本地 worktree 执行，追踪 Timeline、验收交付、不写代码 | J/F | #275 已将旧“共享工单工作区”改为仓库本地 worktree；描述准确且只保留用途与边界，无实现路径或枚举复述；保留 |

### 2.8 `src/ai/manager/tools/worker.ts`（372 行，18302 → 18218 B）

| # | 位置 | 原文要点 | 归类 | 对照依据与处置 |
| --- | --- | --- | --- | --- |
| T1 | L73 | `dispatch_worker` 描述：“在参与仓库本地 .agents/worktrees 的独立 worktree 中协同执行…”；#280 增加普通非 Git 目录提示、`worktree: false` 与不自动 `git init` | R/J | 工具描述只需用途与约束，具体路径由运行时派工提示给出；删除旧路径复述，保留 #280 的普通目录护栏、多仓显式 `repositoryIds`、优先派工/排队策略 |
| T2 | L87 | `worktree` 参数：“通过官方 worktree 服务在参与仓库根目录 .agents/worktrees/<branch> 创建独立 worktree…”；#280 补充 Git 仓库前提与普通目录直推说明 | R/J | 复述 `ctx.worktrees.create` 与路径实现；删除旧路径复述，保留 `worktree: false` 的发布/明确直推/普通非 Git 目录条件与原目录执行、不创建分支/PR 护栏 |
| T3 | L72-95 其他参数/回执（ticketId、repositoryIds、branch、output） | J/M | 工具入参与回执约束；`branch` 前缀、ASCII、多仓规则已由执行代码与错误校验承担，保留必要调用契约 |

### 2.9 `src/ai/orchestrator/tools/project.ts`（423 行，17887 → 17884 B）

| # | 位置 | 原文要点 | 归类 | 对照依据与处置 |
| --- | --- | --- | --- | --- |
| R1 | L197-200 | `slug` 描述：“可选同项目内唯一目录 slug（用于工单提示与仓库工作树记录）。” | R | #275 后 slug 不再是共享工作区目录名，只是项目内唯一仓库标识，用于派工提示与 `ticket_repository` 等记录（`worker.prompt.ts:147`、`worker.ts:624-631`、`repository.ts` normalizeRepositorySlug）；整句替换为“可选同项目内唯一的仓库 slug（用于派工提示与工作树记录）。” |
| R2 | L202-423 其他参数与执行 | J/M | 含 #280 的普通目录识别/文档提示等已合入实现；审计确认与 slug 新语义不冲突，保留 |

## 3. 机械化与回归测试

- 新增 `test/workspace-guidance.test.ts`（4 条）：
  1. 派工提示以首个仓库 worktree 为 `工作目录`，逐仓输出真实 `path/branch/base/mode`；
  2. 直推模式输出项目原目录且不输出 worktree 清单；
  3. `composePrompt('manager'/'worker')` 不再包含旧共享工单目录/工作区措辞；
  4. `docs/agents.md`、`docs/flow.md` 引用项目本地 worktree，不回写旧共享目录、`<repo.slug>` 或分支生成细节。
- 负向验证（T-151 原始快照记录）：把同一新测试复制到 `a4988bf`（#275 前）构建快照运行，结果 `3 failed | 1 passed`（直推模式守护项在旧版也通过），证明新断言能捕获实际文本违例。
- T-174 在最终运行时代码 `7f89cb8` 上重跑：`vitest run --project unit test/workspace-guidance.test.ts test/prompt-contracts.test.ts test/short-prompt.test.ts test/display-and-prompt.test.ts test/multi-repo-delivery.test.ts test/panel-recovery.test.ts test/atomic-build.test.ts test/plain-directory-project.test.ts test/followup-revival.test.ts` 共 9 个文件 57/57 通过，其中 `workspace-guidance.test.ts` 4/4；真实运行时 `test/supermesh-runtime.test.ts` 的 `workerSessionTitle|workerTitleWorktree|workerOfficialWorktreeLifecycle|workerWorkspaceGrouping|workerDispatchWorktree` 5/5 通过，覆盖 T-145 标题钉住、T-144 官方 worktree 生命周期、项目工作区分组及 #283 合入后的派工链路；完整 E2E（官方 DSH CLI 0.3.0-rc.4）6 个文件 17/17 通过。本地环境限制与最终 head 三平台 CI 结果见本 PR 的 Verification。
- 既有相关测试：`test/prompt-contracts.test.ts` 校验提示引用工具与实际授权一致、分层隔离与命令唯一性；`test/multi-repo-delivery.test.ts` 与 `test/supermesh-runtime.test.ts` 的真实运行时用例校验 `.agents/worktrees` 路径、安全名称、清理保留与项目工作区分组。本次未改动这些逻辑，仅修正面向代理的措辞并加契约测试。

## 4. 合规结论与未做项

- 9 个文件全量清点完成；相对最新 `main`，7 个不合规文件按整篇覆盖式改写（4 个 Markdown 整文件重写、3 个 TS 文件整句替换），无追加式补丁、无重复堆叠；2 个已合规文件保留原文并给出依据。LF 规范化后合计净减 495 B（83170 → 82675 B），diff `+17/-17`；#280/#281/#283 已合入的普通非 Git 目录护栏、人类跟进复活规则、人工兜底与全局处理控制保留，所有操作、权限、安全与审批护栏均保留。
- `/no-prose` Step 3 的盲评消融未执行：本次没有删除任何仅凭判断留存的不可机械推导护栏；存活的都是经 Step 2 明确要求先保留的操作/安全规则，要证明其可删需要真实代理多条件盲评（本环境无可用的他方评审模型与隔离多跑条件）。因此不编造评分或字节仪式，如实记录为未验证限制；若后续要删减这些护栏，应按 `/no-prose` Step 3 的预注册规则另行评估。
- 本票仅补齐验收证据；不改动已合并 #275 的核心实现，不重开 T-144，不包含 T-141 的 DSH 0.4 兼容改动，不夹带 T-155 的写句柄修复，不合入 PR #278，不发布版本。
