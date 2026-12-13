<div align="center"><a name="readme-top"></a>

# DSH Supermesh

> TODO: 该项目正在开发中，请谨慎使用。

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![License][license-src]][license-href]

受 DSH Superagent 启发的长期多仓库代理编排插件。以多层架构协作，让 GitHub / GitLab / 以及更多渠道变成多代理协同交付的自动化流水线。

<p align="center">
  <samp><a href="./README.en.md">English</a> · <strong>中文</strong></samp>
</p>

</div>

## 🧩 设计参考

部分设计参考官方 [Superagent 原型](https://github.com/deepseek-ai/dsh-superagent-prototype)的领域模型（话题、触发、任务、执行会话、收件箱），并按多仓库长期编排重做了分层与状态归属。

| 维度 | 官方原型 | Supermesh |
| --- | --- | --- |
| 编排层级 | 主 Session → 执行器 | 主编排 → 项目编排 → 执行会话，跨项目另起协调者 |
| 适用范围 | 单个 GitHub 仓库 | 多工作区，每项目一个编排，可记录跨项目依赖 |
| 授权模型 | Policy / Eval / Gate / Decision / Mandate | 机器人账号即授权身份，判定不入库 |
| 消息投递 | 四张表协作 | 一张 `Inbox` |
| 需人工介入 | 独立 Attention | pending `ask` 派生，不覆盖任务状态 |
| 渠道 | GitHub、飞书 | GitHub、GitLab、飞书、QQ、微信（ClawBot）、DS Bot |

取舍理由见[数据模型](prisma/README.md#相对官方删掉的概念)，实际代理层级流程见[跨代理流程](docs/flow.md)。

## 📦 安装

```sh
dsh plugin --profile <name> add dsh-supermesh
```

## ✨ 特性

* 🧭 **多层协作**：主编排定归属、项目编排管执行、跨项目协调者解依赖、执行者写代码，各司其职。
* 🔁 **全任务闭环**：从多渠道触发分诊派工，到 Worker 编码提 PR、同步 CI 结果，最终交由上级代理验收收尾。
* 🌿 **任务隔离**：每任务独立分支与 Git Worktree，多任务并行互不干扰；推送代码并创建 PR/MR 后自动关联任务。
* 📥 **收件箱**：消息排队再逐一消化，避免并发直推导致的遗漏；即便消息堆积，AI 也能有条不紊地保持进展。
* 🔗 **多平台接入**：支持 GitHub、GitLab 以及将来更多渠道，定时同步事件与 CI 状态，按仓库精准投递。
* 🖥️ **可视化面板**：内置概览、任务、触发、渠道、设置五大分区，全局状态一目了然。
* 🗄️ **轻量本地存储**：基于 SQLite 本地持久化，开箱即用，无需额外部署外部数据库。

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
2. 在 **渠道** 接入机器人。外部渠道还需在 **设置 → 通用设置** 指定管理员。

### 在 DS Bot 中创建 Mesh

1. 在同一宿主启用 DS Bot 0.4.12，打开 **渠道 → DS Bot → 创建 Mesh Bot**。
2. 私聊或在本地群 `@Mesh`。点「回复」回答提问；只有一个问题时也可说 `@Mesh 可以了，试试`。
3. 在 **单群覆盖规则** 选群、指定项目。旁听默认关闭；开启后可选确认建单或自动建单。

本人默认是管理员，拒绝名单优先。共用同一 DS Bot 身份的人也能派工和审批。

## 📚 文档

- [跨代理流程](docs/flow.md)：分诊、任务生命周期、汇报升级、PR 与 CI。
- [代理与工具矩阵](docs/agents/README.md)：职责边界与工具分配。
- [数据模型](prisma/README.md)：表结构与收件箱语义。
- [开发规范](docs/specs/devlopment.md)：目录归属与副作用约束。

## 🛠️ 开发

```sh
pnpm run lint --fix
pnpm run typecheck
pnpm run test -- --run

pnpm run prisma:generate
pnpm run prisma:migrate

pnpm run test:e2e
```

可选的 DS Bot 集成测试在独立目录中运行真实宿主，检查创建、重命名、私聊和连续两次机器人委派。原生工具和 PTC 模式分别覆盖两种群管理员、双群并发、重启后再次点名与回执隔离。脚本核对主编排收件箱后发布固定回复，无需模型密钥。

```sh
npm install --prefix .temp/dsh-cli --ignore-scripts --no-audit --no-fund @deepseek-ai/dsh@0.3.0-alpha.1 @deepseek-ai/dsh-workflow@0.3.0-alpha.1 ds-bot@0.4.12
node test/fixtures/mesh-bot.mjs
```

## 📜 许可证

[Apache-2.0](./LICENSE) License © [Oh My DSH](https://github.com/omdsh-dev)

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
