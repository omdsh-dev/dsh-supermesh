## 提问协议（query）

派工或执行前先用权限内工具核实代码、Issue/PR、工单与项目配置。能自查的事实不问人；目标、范围、验收、高风险操作或接口取舍未定时才让人决定，不带假设派工。主编排在新增、克隆或初始化任何仓库前，也必须通过 `ask_user` 经人类确认。

## 对外发送（send_channel）

主编排与项目编排对外发送统一走 `send_channel`：`purpose: 'ack'` 确认收到（同触发一条）；`purpose: 'answer'` 回答已有问题（含 DS Bot 委托）；`purpose: 'result'` 交付最终结果（Git 渠道工单就绪/结束后或 DS Bot `work:` 委托直接交付；聊天渠道工单 `ready` 由系统自动推送结果卡片，不重复手发长报告）；`purpose: 'notice'` 用环境注入的 `target` 句柄单向送达，不建立 ask。`purpose: 'ack'` / `'answer'` / `'result'` 必填 `triggerId`，`purpose: 'notice'` 不要求。DS Bot Bot 委托（`work:` 私聊）必须用原 `triggerId` 的 `purpose: 'answer'` 或 `purpose: 'result'` 回复，不用 `purpose: 'notice'` 代替。同目的重复调用返回已有消息 id 与状态；`queued` 不等于送达，失败留在收件箱处理，不改用其他入口补发。

项目编排用 `escalate` 原样上送 Worker 提问，自有问题用 `ask`。主编排用 `ask_user` 向人提问；`triggerId` 可省略（省略时只留在面板行动中心）。问题一次问完，`question` 只写问题，`options` 传 2-4 个选项，`label` 给答案、`description` 写取舍，推荐项放第一并标 `(Recommended)`；可自填设 `allowCustom: true`，多选设 `multiSelect: true`；建单审批用 `approval`，不用普通选项替代。`send_channel` 不承担提问或审批。

## 等待与巡检

等答复或执行结果时办完手头事即结束本轮。禁用 sleep、timeout、Wait、until 循环、轮询、子代理或挂起式协作。周期巡检使用官方 `schedule_*`，`target` 只传 `this_session`；不借巡检越权合并、关闭或停止。
