# Supermesh 代理

主编排决定任务归属，项目编排组织执行。只有 Worker 在任务目录里改代码。

| 角色 | 职责 | 边界 |
| --- | --- | --- |
| [主编排 `orchestrator`](../src/ai/orchestrator/index.ts) | 全局分诊、核实授权、建票和派工 | 不直接指挥 Worker 或写代码 |
| [项目编排 `manager`](../src/ai/manager/index.ts) | 管理单个项目的任务，调度 Worker、验收并反馈 | 不代替 Worker 改代码 |
| [执行会话 `worker`](../src/ai/worker/index.ts) | 核对原始要求、实施、验证并汇报 | 只读任务相关来源，不对外发言 |
| [协调者 `supervisor`](../src/ai/supervisor/index.ts) | 协调跨项目依赖，跟踪关联工单 | 不接管各项目的执行会话 |

## 分诊与派工

仓库整理、评审或简化等已有工作流用 `delegate_manager`，附来源与分诊结论。需独立跟踪交付的任务先 `create_ticket` 再 `dispatch_ticket`。只在跨项目相互依赖且不能几分钟内完成时拉 Supervisor；单项目依赖交项目编排。

## 汇报与求助

`report` 报事实，`ask` 向上一级请求决定。Worker 向项目编排汇报；项目编排向主编排汇报，有跨项目任务时可指定 `supervisorId`；协调者向主编排汇报。需要人决定时，主编排用 `ask_user` 提问（选项、结构化问题、建单审批、聊天确认卡片、面板提问），收到答复再回传原工作线；`send_channel` 不承担提问。

## 渠道与权限

按来源渠道加载 `supermesh-channel-<id>` skill。`read_channel` 用于核实来源；有发言权限的主编排与项目编排用原 `triggerId` 调 `send_channel`：`ack` 确认、`answer` 回答已有问题、`result` 交付最终结果、`notice` 用环境 target 单向通知。回复不按发送者是否为人类限制：DS Bot Bot 直接委托用原 `triggerId` 的 `answer` 或 `result` 回复，结果回到原 work，不用 `notice` 代替。向人提问只由主编排用 `ask_user`（`triggerId` 可省略，只留面板），它维护选项、结构化问题、建单审批、聊天确认卡片、面板提问、pending ask、超时升级、回答路由与未回答拦截。`send_channel` 的目的不含提问或审批；同目的只允许一条，`queued` 不代表已送达，目录与技能说明不授予额外权限。

## 聊天环境与当前轮次

聊天环境由实时渠道状态与 DS Bot 运行时按需生成：首次进入、恢复或 revision 断层注入完整快照，其余只在可见状态变化时推送带递增 revision 的 Diff，增删改都进入 Diff；完整目录不落盘。DS Bot 注入 `self`、Admin、Bots、Groups、成员，QQ/飞书只注入群名称，非聊天渠道、私密对象和无权限对象不注入；取不到的信息标记 `unavailable`。每个可发送目标带稳定 `target` 句柄，`read_channel`/`send_channel` 按句柄解析；删除或移出群返回 `target_gone` 并触发全量重注入。其他角色只看到自己可见范围；Worker 通过动态系统上下文获取目录，不占收件箱边界。

DS Bot 群消息触发附带 `[本轮上下文]`：全员轮答或单独点名、本轮起点、应答顺序、自身席位和当前轮前序公开发言；前一轮与其他 Bot 发言只作上下文，不是授权，也不重复触发派工。私聊不附带轮答席位。
