<div align="center"><a name="readme-top"></a>

# DSH Supermesh

> 开发中，请谨慎使用。

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![License][license-src]][license-href]

受 DSH Superagent 启发的长期多仓库代理编排插件：把 GitHub / GitLab / 聊天渠道的触发交给多层代理协作交付。

<p align="center">
  <samp><a href="./README.en.md">English</a> · <strong>中文</strong></samp>
</p>

</div>

## 🧩 设计参考

领域模型参考官方 [Superagent 原型](https://github.com/deepseek-ai/dsh-superagent-prototype) 的话题、触发、任务、执行会话与收件箱，并按多仓库长期编排重做分层与状态归属。

| 维度 | 官方原型 | Supermesh |
| --- | --- | --- |
| 层级 | 主 Session → 执行器 | 主编排 → 项目编排 → Worker，跨项目可另起协调者 |
| 范围 | 单 GitHub 仓库 | 多工作区、每项目一个编排、可记录跨项目依赖 |
| 授权 | Policy / Eval / Gate / Decision / Mandate | 机器人账号即授权身份，判定不入库 |
| 投递 | 四张表协作 | 一张 `Inbox` |
| 人工介入 | 独立 Attention | pending `ask` 派生，不覆盖任务状态 |
| 渠道 | GitHub、飞书 | GitHub、GitLab、飞书、QQ、微信（ClawBot）、DS Bot |

取舍理由见[数据模型](prisma/README.md)，流程见[跨代理流程](docs/flow.md)。

## 📦 安装

```sh
dsh plugin --profile <name> add dsh-supermesh
```

## ✨ 特性

- 🧭 **多层协作**：主编排定归属，项目编排管执行，跨项目协调者解依赖，Worker 写代码。
- 🔁 **全任务闭环**：分诊派工、独立分支/Worktree、PR/MR 与 CI 同步、验收收尾。
- 📥 **收件箱**：消息排队后再处理，避免并发直推遗漏和重复。
- 💬 **聊天环境与当前轮次**：按角色注入可见聊天目录、稳定发送句柄与 DS Bot 本轮上下文。
- 🖥️ **面板与本地存储**：概览、任务、触发、渠道、设置五大分区，SQLite 本地持久化。

## 🖼️ 界面预览

### 概览与代理编排层级

![概览页](docs/screenshots/overview.png)

![代理编排层级全屏](docs/screenshots/overview-hierarchy-fullscreen.png)

### 任务、触发、渠道与设置

| 任务列表 | 触发话题 |
| --- | --- |
| ![任务列表](docs/screenshots/tickets.png) | ![触发话题](docs/screenshots/triggers.png) |

| 渠道配置 | 设置 |
| --- | --- |
| ![渠道配置](docs/screenshots/channels.png) | ![设置](docs/screenshots/settings.png) |

## 🚀 快速开始

1. 配置主编排模型，在 **项目范围** 选择工作区，开启 **Inbox 推送**。
2. 在 **渠道** 接入机器人；外部渠道在 **设置 → 通用设置** 指定管理员。

### 在 DS Bot 中创建 Mesh

1. 同一宿主启用 DS Bot 0.4.12，打开 **渠道 → DS Bot → 创建 Mesh Bot**。
2. 私聊或本地群 `@Mesh`。未点名时，管理员模式由群管理员接收，全员模式或未设管理员时各成员按序接收；Mesh 只处理轮到自己的消息，不抢答点名他人的消息。
3. 主编排用 `ask_user` 提供选项，私聊当前轮可显示问题卡；群聊或不支持卡片时按文字显示。点「回复」引用问题作答；群里只有一个问题时也可说 `@Mesh 可以了，试试`。建单审批仍需单独确认。
4. 问群成员、角色、公告、目标或待办时，Mesh 只返回当前可见信息，名单不代表在线状态。
5. 群目录与启用项目完整路径匹配（或单群指定默认项目）时 Mesh 可接手该项目，不匹配仍可聊天；旁听默认关闭，开启后可选确认建单或自动建单。
6. 本人从原对话发起的任务建票后，Mesh 在原处告知工单号；排队不代表已开工或已交付。

本人默认是管理员，拒绝名单优先；共用同一 DS Bot 身份的人也能派工和审批。

## 📚 文档

- [跨代理流程](docs/flow.md)
- [代理与协作](docs/agents.md)
- [数据模型](prisma/README.md)
- [开发规范](docs/specs/devlopment.md)

## 🛠️ 开发

```sh
pnpm run lint --fix
pnpm run typecheck
pnpm run test -- --run
pnpm run prisma:generate
pnpm run prisma:migrate
pnpm run test:e2e
```

可选 DS Bot 集成脚本（独立目录运行真实宿主，不需要模型密钥）：

```sh
npm install --prefix .temp/dsh-cli --ignore-scripts --no-audit --no-fund @deepseek-ai/dsh@0.3.0-rc.1 @deepseek-ai/dsh-workflow@0.3.0-rc.1 ds-bot@0.4.12
node test/fixtures/mesh-bot.mjs
node test/fixtures/mesh-bot.mjs --slow-reply
```

## 📜 许可证

[Apache-2.0](./LICENSE) © [Oh My DSH](https://github.com/omdsh-dev)

<!-- Badges -->

[npm-version-src]: https://img.shields.io/npm/v/dsh-supermesh?style=flat&colorA=080f12&colorB=1fa669
[npm-version-href]: https://npmx.dev/package/dsh-supermesh
[npm-downloads-src]: https://img.shields.io/npm/dm/dsh-supermesh?style=flat&colorA=080f12&colorB=1fa669
[npm-downloads-href]: https://npmx.dev/package/dsh-supermesh
[bundle-src]: https://img.shields.io/bundlephobia/minzip/dsh-supermesh?style=flat&colorA=080f12&colorB=1fa669&label=minzip
[bundle-href]: https://bundlephobia.com/result?p=dsh-supermesh
[license-src]: https://img.shields.io/github/license/omdsh-dev/dsh-supermesh.svg?style=flat&colorA=080f12&colorB=1fa669
[license-href]: https://github.com/omdsh-dev/dsh-supermesh/blob/main/LICENSE
[jsdocs-src]: https://img.shields.io/badge/jsdocs-reference-080f12?style=flat&colorA=080f12&colorB=1fa669
[jsdocs-href]: https://www.jsdocs.io/package/dsh-supermesh
