# T-153：Chief / Orchestrator 路由修复的 agent-facing 文本 /no-prose 审计记录

- 基线：实际 `main` = `64bc651def48de8f9e7d8fd6a798ef8ef7b49379`（PR #284 合入后；先以 HTTP/1.1 拉取，再快进本票 worktree，未覆盖任何他票 worktree）。
- 权威问题来源：`omdsh-dev/dsh-supermesh#260`（T-153 派工）。
- 依据：宿主 `/no-prose` skill（清点分类 → 先机械化/删除死文本 → 仅对无法被类型/测试/运行时代码替代的操作、权限、安全护栏保留文本）。本仓库 T-151（`docs/audits/task-151-no-prose.md`）已覆盖的 9 个文件本次只把新增/修订的句子重新纳入整篇对照，不改写其未触及的规则。
- 分类记号：**R** 复述实现/类型；**M** 已机械化（代码、类型、测试、校验）；**J** 不可机械替代的操作/权限/安全判断；**F** 运行时数据事实。
- 口径：表中字节是 Git LF 规范化后的 UTF-8 字节数；`git show origin/main:<path>` 对比工作树 LF 内容。

## 1. 范围与字节统计

改动涉及的 agent-facing 文件：10 个提示词/技能/文档 + 3 个工具实现文件中的工具描述 + `chat-environment` 的注入文案；`ChatEnvironmentBot.main` 类型字段移除，防止错误标签回流。其余 agent-facing 文件逐项复核后未改（见第 4 节）。

| 文件 | 基线 | 变更后 | 字节变化 | 内容处置 |
| --- | ---: | ---: | ---: | --- |
| `assets/prompts/shared.md` | 1649 B / 8 行 | 1837 B / 10 行 | +188 B | 重写整篇；角色边界一行 + 原有条目保留 |
| `assets/prompts/reception.md` | 5398 B / 36 行 | 6648 B / 40 行 | +1250 B | 整篇覆盖重写；新增边界/内部交接/合法聊天/人类提问规则，其余逐条对照保留 |
| `assets/prompts/channels.md` | 954 B / 10 行 | 1074 B / 10 行 | +120 B | 整篇覆盖重写；DS Bot 条目补 Chief 非主编排 |
| `assets/prompts/replies.md` | 3092 B / 17 行 | 3603 B / 17 行 | +511 B | 整篇复核；只改提问与上下文注入两处句子 |
| `assets/prompts/query.md` | 2975 B / 13 行 | 3338 B / 13 行 | +363 B | 整篇复核；只改 send_channel/ask_user 段落 |
| `assets/prompts/manager.md` | 9937 B / 60 行 | 10169 B / 60 行 | +232 B | T-151 基线复审；仅改 L60 notice/内部请示边界 |
| `assets/prompts/orchestrator.md` | 8068 B / 55 行 | 8267 B / 55 行 | +199 B | 整篇复核；仅改首段后台角色身份 |
| `assets/skills/supermesh-channel-ds-bot/SKILL.md` | 4021 B / 23 行 | 5368 B / 29 行 | +1347 B | 整篇覆盖重写；新增「角色边界与内部交接」，同步回复/注入/提问规则 |
| `docs/agents.md` | 6802 B / 47 行 | 7598 B / 47 行 | +796 B | 整篇复核；只改角色总述、提问、send_channel、聊天环境四处 |
| `docs/flow.md` | 9707 B / 102 行 | 9853 B / 102 行 | +146 B | 整篇复核；只改聊天入站路由与求助提问两句 |
| `src/ai/_shared/tools/channel.ts` | 43621 B / 934 行 | 46297 B / 961 行 | +2676 B | 工具描述整段重写 + 运行时校验/错误文案 |
| `src/ai/orchestrator/tools/communicate.ts` | 11792 B / 248 行 | 12207 B / 250 行 | +415 B | ask_user 描述整句替换 + 机器人触发校验 |
| `src/ai/reception/tools/delegate.ts` | 4878 B / 113 行 | 5343 B / 115 行 | +465 B | delegate_to_orchestrator 描述整句替换 + 机器人触发校验 |
| `src/service/chat-environment.ts` | 33471 B / 852 行 | 34010 B / 865 行 | +539 B | 注入文案/标签重写 + 显式内部角色别名表 |
| `src/service/chat-environment.types.ts` | 1436 B / 67 行 | 1420 B / 66 行 | -16 B | 移除 `ChatEnvironmentBot.main` |
| **合计（仅上列 15 文件）** | **147801 B** | **157032 B** | **+9231 B** | 无新增注释；删除 `main` 标签与旧显示名机制 |

## 2. 先机械化的护栏与回归证据

在保留必要策略说明前，先把能由代码/类型/测试承担的部分落地：

| 机制 | 落点 | 验证 |
| --- | --- | --- |
| 渠道机器人不再带 `main`/profile 标签注入，`ChatEnvironmentBot.main` 删除 | `chat-environment.ts`、`chat-environment.types.ts` | 单测注入快照 + 真实运行时 `chiefOrchestratorRouting` 断言不含 `Chief (main`；运行时旧 `chatEnvironment` 通过 |
| 注入快照只声明外部聊天目标；内部角色不列为 target | `chat-environment.ts` `snapshotBody`、`visibleTargets` | 单测/运行时检查全部 target 仅为 `bot`/`group`，稳定句柄 `tgt_bot_…`/`tgt_group_…` |
| 显式内部角色别名解析（仅角色名/中文角色名；Chief/admin/main/Chief of Staff 不映射） | `internalRoleOf`（`chat-environment.ts`） | 单测 `internalRoleOf` + 显示名拒绝；运行时 `orchestrator`/`Chief` target 被拒 |
| `send_channel(notice)` 拒绝内部角色名与非 `tgt_` 显示名，避免 `target_gone` 误权重注入 | `channel.ts` `noticeReply` | 单测 10 个别名全部拒绝；运行时 `orchestrator`/`Chief` 拒绝 |
| `send_channel(notice)` 发往 bot target 必须显式 `chat: true`；默认拒绝内部内容外泄 | `channel.ts` `noticeReply` | 单测/运行时未带 `chat:true` 拒绝且 Chief 无 notice；带 `chat:true` 的合法聊天通过 |
| `read_channel` 拒绝把内部角色名当聊天目标 | `channel.ts` `read_channel` | 由 `internalRoleTargetError` 统一报错（单测覆盖同类解析） |
| `ask_user` 仅允许人类触发（`trigger.human`） | `communicate.ts` | 单测/运行时 Chief 机器人触发被拒且无 ask 行 |
| `delegate_to_orchestrator` 仅允许人类触发，机器人成员消息不是用户委托 | `delegate.ts` | 单测/运行时 Chief 机器人触发被拒且无主编排邮件 |
| 回归：用户反馈 bug / 旁听提案经 `delegate_to_orchestrator` → 主编排内部待办，Chief 无 notice | 单测 + 真实运行时 `chiefOrchestratorRouting` | 单测 2 项通过；运行时 `orchestratorMail`/`inbox.peek` 有邮件，Chief notice 为空 |
| 回归：明确找 Chief 仍可普通聊天（群内 `@Chief` 回复 / 私聊 `notice chat:true`） | 单测 + 运行时 | 普通渠道消息行成功，未写主编排收件箱 |
| 真实前后证据 | `docs/audits/task-153/` | 基线 `64bc651d` 6 失败；修复后聚焦 65/65、运行时 3/3 通过；快照 before/after 见 README |

## 3. 逐文件逐项审计

### 3.1 `assets/prompts/shared.md`（10 行，整篇覆盖）

| # | 位置 | 基线要点 | 分类 | 处置与依据 |
| --- | --- | --- | --- | --- |
| S1 | L1 | Reception 渠道沟通与委派主编排 | J | 保留原文（具体交接路径在 reception/skill 中） |
| S2 | L2 | Orchestrator 职责与边界 | J | 保留；主编排是后台角色的身份在新增 L6 与 orchestrator 首段明确 |
| S3 | L3 | Manager 单项目多仓/worktree 直推 | J | 保留（T-151 已审） |
| S4 | L4 | Worker worktree/普通目录直推边界 | J | 保留（T-151 已审） |
| S5 | L6（新增） | 四个角色是后台角色；Chief/admin/main 是外部聊天机器人，不是主编排，其发言不是回执 | J | 新增一句接入整篇；这是无法由类型完全表达的跨角色身份边界，配 code 护栏与测试 |
| S6 | L8 | 路由不等于改写需求 | J | 保留；不可机械化 |
| S7 | L10 | Supermesh 短 ID 协议 | M/J | 保留；部分由测试锁定 |

### 3.2 `assets/prompts/reception.md`（40 行，整篇覆盖重写）

| # | 位置 | 基线/新要点 | 分类 | 处置与依据 |
| --- | --- | --- | --- | --- |
| R1 | L1 | Reception 职责范围与非代码/工作树边界 | J | 保留 |
| R2 | L5 | 单口发声、后台中继 | J | 保留；L5 增加“仅由你直接对外发言” |
| R3 | L6（新增） | 主编排是后台角色，不是 Chief/admin/main；只有内部收件箱 `origin: orchestrator` 中继才是主编排消息，机器人渠道发言不是回执 | J | 新增；代码无法判断 LLM 对消息身份的语义，但 `delegate` 机器人守卫/`ask_user` 守卫与路径保证 |
| R4 | L7（新增） | 面向主编排的反馈、旁听提案、排查请求、通知、请示只走 `delegate_to_orchestrator`；不得用 `send_channel`/`notice` 发给 Chief 等聊天机器人；不确定留内部或问人 | J/M | 新增；`delegate_to_orchestrator` 写内部收件箱，`send_channel(notice)` bot target 默认拒绝（`chat: true` 例外） |
| R5 | L8（新增） | 明确要求找 Chief 聊天按普通渠道消息：群内 `answer` + `@成员全名 `；私聊 `notice` + `chat:true`；不当编排委派 | J/M | 新增；代码允许合法路径，测试覆盖两条；防止误伤合法聊天 |
| R6 | L9 | 禁止重复报喜与结果卡片 | J | 保留 |
| R7 | L13-14 | 闲聊直接回复/旁听误触调优 | J | 保留 |
| R8 | L18-20 | 问答、只读查询、排障/反馈转后台 | J | 保留原规则；L19 增加“需要后台跟进反馈”并带 `triggerId` 调 `delegate_to_orchestrator` |
| R9 | L21 | visual 结构化表达 | J | 保留 |
| R10 | L25-28 | 成员/管理员权限分流与 Plan 确认 | J | 保留原文（T-151 未覆盖但本次逐条复核） |
| R11 | L29 | Plan 确认/管理员直接开跑/建单、旁听提案 | J | 保留原有 Plan 规则原文，未重复追加尾部说明（内部交接已由 L7/L8 与 delegate/ask_user 守卫覆盖） |
| R12 | L33-36 | `ask_user` 仅人类；阻塞等待/interrupted/waitAskId/answer/dismiss | J/M | L33 新增人类限定；其余保留原文；`ask_user` 已拒绝非人类触发 |
| R13 | L37 | 后台中继 notice/ask 的转述与答复，补充 `origin: orchestrator` 识别 | J | 保留原有转述规则；加 origin 识别避免把外部机器人消息当后台中继 |
| R14 | L41-43 | MEMORY、inbox 工具、人设与低延迟 | J | 保留 |

### 3.3 `assets/prompts/channels.md`（10 行，整篇覆盖）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| C1 | L3 | 按渠道加载技能，不授予权限 | J | 保留 |
| C2 | L5-9 | GitHub/GitLab/飞书/QQ/微信技能索引 | J | 保留 |
| C3 | L10 | DS Bot 技能索引；补充 Chief/admin/main 是外部聊天机器人，不是主编排/后台角色 | J | 整句替换补齐角色边界；详细规则在 DS Bot skill |

### 3.4 `assets/prompts/replies.md`（17 行，整篇复核）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| P1 | L3 | 回到来源对话、不猜收件人、不抄私聊 | J | 保留 |
| P2 | L5 | 确认/答复/提问协议；补充 `ask_user` 仅真正向人类时用，机器人成员触发不能调用 | J/M | 整句保留 + 限定；由 communicate 守卫与测试核验 |
| P3 | L7 | 幂等、queued、ack 规则 | J/M | 保留 |
| P4 | L9 | 上下文注入与 target 定位；补充：只列外部聊天目标，内部角色非 target，主编排不是 Chief/admin/main；内部走 delegate/ask/escalate，notice 仅外部（bot target 需 `chat:true`） | J/M | 整段替换，去除“只按显示名定位”以外的歧义；与 chat-environment 注入、send_channel 守卫一致 |
| P5 | L11 | 结果卡片与渠道表达规范 | J | 保留 |

### 3.5 `assets/prompts/query.md`（13 行，整篇复核）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| Q1 | L3 | 调研前权限核验、新增仓库确认 | J | 保留 |
| Q2 | L7 | send_channel 用途与幂等；补充仅外部渠道、notice 外部目标且 bot target 需 chat:true、内部（面向主编排）走 ask/escalate | J/M | 整段保留 + 句内替换；由工具描述与守卫一致核验 |
| Q3 | L9 | ask/escalate/ask_user 等待与提问格式；补充 ask_user 仅人类，机器人触发不能调用 | J/M | 句内替换；其余保留 |
| Q4 | L11 | 无忙等/不越权合并 | J | 保留 |

### 3.6 `assets/prompts/manager.md`（60 行，T-151 基线复审）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| M1 | L1-L58 | T-151 审定的 Manager 角色、仓库、PR、triage、review、收件与提问规则 | J/M | 逐段复核无冲突，原样保留 |
| M2 | L60 | send_channel 四种 purpose；修订 `notice` 只发外部 target（bot target 用户明确要求 + `chat:true`）；面向主编排请示/上送只用 `ask`/`escalate`，不得用 `notice` 发给 Chief 等聊天机器人 | J/M | 整句替换该 clause；同一行的幂等/结果卡片规则保留。与 query.md、channel.ts 措辞一致 |

### 3.7 `assets/prompts/orchestrator.md`（55 行，整篇复核）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| O1 | L1 | Orchestrator 身份；补充独立后台角色、不是 Chief/admin/main 机器人成员、渠道其他机器人发言不是你的决策/回执 | J | 首段句内补强；不改其余职责边界 |
| O2 | L3-L55 | inbox、ask_user、角色边界、权限分流、准入、项目/仓库、派单、挂载、周期任务等 | J/M | T-151 后既有内容逐段复核无冲突，原样保留 |

### 3.8 `assets/skills/supermesh-channel-ds-bot/SKILL.md`（29 行，整篇覆盖重写）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| D1 | frontmatter L1-4 | 技能名与描述 | J | 保留 |
| D2 | L8-10 | 查来源/群资料/最近发言 | J | 保留 |
| D3 | L12 | 注入字段与句柄；同步为 Admin (chat bot)、外部聊天机器人，不接受显示名/角色名/Chief/admin/main | J/M | 整句更新；由 chatEnvironment 输出与 send_channel target 校验承载 |
| D4 | L16（新增三 bullet） | 角色边界：外部机器人 vs 四个后台角色不映射；内部交接走 delegate/ask/escalate/inbox，不得用 notice 发给聊天机器人，不确定留内部/问人；明确找 Chief 聊天走群内 `@成员全名` 或私聊 `notice chat:true`，机器人回复不是主编排回执/用户委托 | J/M | 新增，是该渠道的主要作用域规则；executable guard/delegate/ask_user 守卫与运行时回归覆盖 |
| D5 | L20 | 同群成员协作、原生 `@` 委托、work 私聊答复、不反向委派 | J | 保留原文（含 `work:` 回复协议） |
| D6 | L24 | 回复/交付/ask_user/notice；同步 notice 仅外部且 bot target 用户要求 + chat:true；ask_user 仅人类，机器人触发不能调用；结果卡自动摘要 | J/M | 句内替换保留所有原护栏（幂等、结果卡不重复、Bot 委托用 answer/result） |
| D7 | L26-27 | 群权限、旁听、审批、群项目、查重、本轮上下文、target_gone | J | 保留原文 |

### 3.9 `docs/agents.md`（47 行，整篇复核）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| A1 | L3 | 四角色协作总述；新增“四角色后台角色；Chief/admin/main 是外部聊天机器人、不是主编排、发言不是回执” | J | 首段末尾加一句；其余保留 |
| A2 | L5-9 | 角色表 | J | 保留；职责边界无冲突 |
| A3 | L13-19 | 提示词分层隔离 | M/J | 保留；与 compose-prompt 实现一致，未新增条目 |
| A4 | L21-25 | 派单、项目多仓、上下文关联 | J | 保留 |
| A5 | L31 | 求助与提问；ask_user 增加“机器人成员触发不能发问” | J/M | 括号内补充；由 communicate 校验 |
| A6 | L33-39 | Timeline/结果/工作区/收口 | J | 保留 |
| A7 | L43-45 | 渠道单口/结果双通道 | J | 保留 |
| A8 | L47 | send_channel 四种 purpose；新增 notice 外部目标、bot target chat:true、内部走 delegate/ask/escalate、不得用 notice 发 Chief 等 | J/M | 句内补强；与工具描述、守卫与测试一致 |
| A9 | L51 | 聊天环境快照/Diff/注入字段；新增外部聊天机器人标识、内部角色不入 target、不接受显示名/角色名/Chief/admin/main | J/M | 句内更新；与 chat-environment 实现一致 |
| A10 | L53 | DS Bot 本轮上下文与授权边界 | J | 保留 |

### 3.10 `docs/flow.md`（102 行，整篇复核）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| F1 | L3-L37 | 流程总述、mermaid 全景、工作区与收件箱说明 | J | 保留 |
| F2 | L39 | 聊天入站路由；补充面向主编排的反馈/通知/请示走内部收件箱，不经 Chief 等聊天机器人 target | J | 句内补充；与 reception 规则一致 |
| F3 | L40-L95 | 准入、订阅、工单状态、项目/仓库、Timeline、结果卡 | J | 保留 |
| F4 | L97 | 求助提问；ask_user 补“机器人成员触发不能发问” | J/M | 括号内补充；与 communicate 校验一致 |
| F5 | L99-L102 | PR/CI 运维与合并护栏 | J | 保留 |

### 3.11 `src/ai/_shared/tools/channel.ts`（961 行；工具描述/参数重写 + 校验）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| T1 | `read_channel` execute | resource 直接传内部角色名时明确报错并指向正确链路 | M/J | 新增 `internalRoleOf(handle)` 校验；防止把 `orchestrator` 当 target 做 target_gone 全量重注 |
| T2 | `internalRoleTargetError` | 统一错误：仅支持外部聊天目标；内部角色不是 target；按调用角色指引 delegate/ask/escalate；主编排不是 Chief/admin/main/聊天机器人 | M/J | 新函数；由单测/运行时断言错误包含关键指引 |
| T3 | `noticeReply` | 非 `tgt_` 显示名/角色名/Chief/admin/main 一律拒绝 | M/J | 新增校验；稳定句柄解析仍是唯一入口 |
| T4 | `noticeReply` | bot target 的 notice 仅 `chat:true` 允许；默认拒绝内部内容发给机器人，并给 delegate/ask/escalate 指引 | M/J | 新增校验；单测/运行时覆盖未带/带 chat:true |
| T5 | `send_channel` description | 整段重写：purpose 语义、仅外部渠道、内部角色不是 target、正确内部路径、bot target 需 chat:true、queued 语义 | J/M | 原包含过长且无内部/外部边界；去掉重复“提问、选项”等与 purpose 重复的说明 |
| T6 | purpose/target/chat 参数描述 | 整句替换：purpose 说明外部与内部区别；target 只收外部稳定句柄不接受显示名/角色名；新增 chat 布尔仅用于用户明确要求与机器人成员聊天 | M/J | 新 schema 字段；与运行时校验一致；无 DB schema 变更 |
| T7 | 其余工具实现 | reply 发送、幂等、relay、`assertResultReady`、react_channel | M/J | 未改，复核无冲突 |

### 3.12 `src/ai/orchestrator/tools/communicate.ts`（250 行；ask_user）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| U1 | `ask_user` description | 整句重写：向人类提问；仅支持人类触发；机器人成员不是人类/主编排；不能对机器人发问；省略 triggerId 留行动中心 | J/M | 原描述只写“向用户提问”；补角色边界 |
| U2 | `ask_user` execute | `trigger && !trigger.human` 时拒绝并指引 send_channel answer/result、delegate_to_orchestrator、内部 ask/escalate | M/J | 新增守卫；单测/运行时覆盖，无 ask 行落库 |
| U3 | 其余 ask_user 流程 | 审批/Plan/中继/阻塞等待/提问格式 | M/J | 未改，复核无冲突 |

### 3.13 `src/ai/reception/tools/delegate.ts`（115 行；delegate_to_orchestrator）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| D1 | `delegate_to_orchestrator` description | 整句重写：后台主编排内部收件箱；覆盖用户反馈、旁听提案、排查请求、通知、请示；不是 Chief/admin/main 或渠道 target；禁止用 send_channel(notice) 发聊天机器人；普通聊天不转交 | J/M | 原描述只覆盖深度思考/查仓/建单；补齐 #260 语义 |
| D2 | execute | `trigger && !trigger.human` 拒绝：Chief 等机器人成员不是用户委托/主编排回执，按普通聊天 | M/J | 新增守卫；单测/运行时覆盖，无内部邮件落库 |
| D3 | 其余 execute | 权限档校验、幂等/去重、入队、触发投递 | M/J | 未改，复核无冲突 |

### 3.14 `src/service/chat-environment.ts`（865 行；注入文案与显式角色表）

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| E1 | `InternalRole` / `INTERNAL_ROLE_ALIASES` / `internalRoleOf` | 显式内部角色（reception/orchestrator/manager/worker + 中文角色名）；不含 Chief/admin/main/展示标题 | M/J | 新增；给工具校验和测试用；避免名字猜角色 |
| E2 | `botLabel` | 删除 `main`/`role` 标签，只保留 name 与 `(self)` | M/J | 删除会与后台角色混淆的显示标签；运行时 diff 同步 |
| E3 | `snapshotBody` 顶部 | 新增一行声明：内部角色不是聊天 target；下方 target 仅外部聊天渠道/机器人 | J | 新增；仅注入给会话，与工具错误、提示词呼应 |
| E4 | DS Bot 区块标签 | `Admin (chat bot):`；`Bots (external chat bots, not Supermesh roles):`；群成员 `(group admin)` | J/M | 整段标签重写；结构/句柄不变；测试锁定 |
| E5 | `buildFullEnvironment`/`visibleEnvironment`/`fullSignatureOf` | 不再复制/比较 `ChatEnvironmentBot.main`；角色 title 不进入快照标签 | R/M | 删除被移除字段的引用；保持内部角色/群可见性逻辑不变 |
| E6 | `diffDsBot` | admin/member 标签同步为 `(chat bot)`/`(group admin)`，`botLabel` 简化为名字 | R/J | 与快照一致，避免 Diff 又带回 `main` 语义 |
| E7 | 其余逻辑 | 目标句柄生成、可见范围、revision/Diff、resolveTarget/visibleTargets/attach | M/J | 未改，复核无冲突 |

### 3.15 `src/service/chat-environment.types.ts`

| # | 位置 | 要点 | 分类 | 处置 |
| --- | --- | --- | --- | --- |
| Y1 | `ChatEnvironmentBot` | 删除 `main: boolean` | R | 从类型上移除错误的“main”语义，防止回流 |

## 4. 复核后未改动或无需改写的 agent-facing 文本

- `assets/prompts/subscriptions.md`、`work.md`、`worker.md`、`cli.md`、`team/*`、`src/service/worker.prompt.ts`、`assets/prompts/manager.md` 其余段落：不属于 send_channel/target/ask 路由或已由 T-151 审计；`shared.md` 与新增工具守卫覆盖角色边界；无 Chief/主编排映射表述。
- 其余渠道技能（Feishu / QQ / WeChat / GitHub / GitLab）：只面向群或外部仓库目标，不列出聊天机器人 target；不产生 `Chief -> Orchestrator` 映射，本次不改。`send_channel` 的统一 bot target 护栏对它们同样生效。
- `src/ai/_shared/tools/channel.output.ts`：`renderTargetMeta` 只输出 `type=bot|group` 与稳定句柄；`renderChatContext` 的 `members` 是 `chatContext.room` 下的外部群成员字段（`role` 是 DS Bot 资料里的岗位简介、`admin` 是群管理员标记），不是后台角色映射；写路径不读取它作为收件人。本次不改其输出键，避免无意义接口变更。
- 其他提示词文件已由 `test/prompt-contracts.test.ts`、`test/skill-contracts.test.ts`、`test/skill-roots.test.ts` 复核通过。

## 5. 未执行项与限制

- `/no-prose` Step 3 的盲评消融未执行：当前环境没有独立的多厂商评审模型与隔离多跑条件；按 T-151 相同口径不编造评分。存活的文本均为角色边界、权限、安全、运维或质量判断护栏，其中可在本仓库机械化/验证的部分已用代码、类型、单测及官方运行时场景承担；其余为跨模型语义边界说明，需真实盲评才能删减。
- 本票无用户可见 UI 变化，因此没有 UI 前后截图；真实前后证据为注入快照、基线失败日志、修复后单测与官方运行时通过日志（`docs/audits/task-153/`）。
- 构建产物已在本票 worktree 由 `pnpm --config.verify-deps-before-run=false run build` 生成；`dist/client.cjs*` 与本次服务端改动无关的依赖路径注释变动未纳入提交，旧 chunk 已按引用替换。未触碰实时主工作树构建、未发布版本。
