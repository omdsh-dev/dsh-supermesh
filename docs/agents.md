# Supermesh 代理

主编排决定任务归属，项目编排组织执行。只有 Worker 在任务目录里改代码。

| 角色 | 负责什么 | 边界 |
| --- | --- | --- |
| [主编排 `orchestrator`](../src/ai/orchestrator/index.ts) | 全局分诊、核实授权、建票和派工 | 不直接指挥 Worker |
| [项目编排 `manager`](../src/ai/manager/index.ts) | 管理单个项目的任务，调度 Worker、验收并反馈 | 不代替 Worker 改代码 |
| [执行会话 `worker`](../src/ai/worker/index.ts) | 核对原始要求、实施、验证并汇报 | 只读任务相关来源，不对外发言 |
| [协调者 `supervisor`](../src/ai/supervisor/index.ts) | 协调跨项目依赖，跟踪关联工单 | 不接管各项目的执行会话 |

## 分诊与派工

仓库整理、评审或简化改动等已有工作流用 `delegate_manager`，附上来源和分诊结论。需要独立跟踪交付的任务先用 `create_ticket` 建票，再用 `dispatch_ticket` 派工。只有不同项目的交付相互依赖时才需要协调者。

## 汇报与求助

用 `report` 说明进展和结果，用 `ask` 请求决定。Worker 向项目编排汇报；项目编排通常找主编排，有跨项目协调任务时可指定 `supervisorId`。协调者向主编排汇报。需要人决定时，有权限的编排用 `reply_channel` 的 `attention` 提问，收到答复后再传回原工作线。

## 渠道与权限

所有角色按[渠道索引](../assets/prompts/channels.md)选择技能。`read_channel` 用于核实来源；只有获准发言的角色能用原 `triggerId` 调用 `reply_channel`，按 `purpose` 区分确认、回答、结果和提问。入队不代表送达，读取技能也不会增加权限。

## 聊天环境与当前轮次

聊天环境由实时渠道状态与 DS Bot 运行时生成，在会话首次进入、恢复或 revision 断层时注入完整快照，其余时间只在可见状态变化时推送带递增 revision 的增删改 Diff；完整目录不落盘，也不授予发送权限。DS Bot 注入 `self`、Admin、Bots、Groups 与群成员，QQ、飞书只注入群名称，其他非聊天渠道与私密对象不注入；接口取不到的信息标记 `unavailable`。每个可发送目标附带稳定的 `target` 句柄，`read_channel` 按句柄读取，不能按显示名猜地址；目标被删除或移出群时返回 `target_gone` 并重新注入完整快照。其他角色只看到自己权限范围内的目录，Worker 的环境通过动态系统上下文提供，不占收件箱边界。

DS Bot 群消息的触发上下文额外携带当前轮次信息：全员轮答或单独点名、本轮起点、应答顺序、自身席位以及当前轮前序公开发言。前一轮消息、其他 Bot 发言和群资料只作上下文，不是用户授权，也不能据此重复触发派工；私聊不附带轮答席位。
