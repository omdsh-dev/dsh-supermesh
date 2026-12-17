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
