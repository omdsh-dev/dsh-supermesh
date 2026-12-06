<div align="center"><a name="readme-top"></a>

# DSH Supermesh

> TODO: This project is under development. Please use it with caution.

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![License][license-src]][license-href]

A long-running multi-repository agent orchestration plugin inspired by DSH Superagent. It works in a three- or four-layer hierarchy, turning GitHub / GitLab / and more channels into an automated pipeline for collaborative multi-agent delivery.

<p align="center">
  <samp><strong>English</strong> · <a href="./README.md">中文</a></samp>
</p>

</div>

## 🧩 Design reference

Parts of the design follow the domain model of the official [Superagent prototype](https://github.com/deepseek-ai/dsh-superagent-prototype) — topics, triggers, tickets, execution sessions and the inbox — with the layering and state ownership reworked for long-running multi-repository orchestration.

| Dimension | Official prototype | Supermesh |
| --- | --- | --- |
| Orchestration layers | Main session → executor | Main orchestrator → project orchestrator → execution session, plus a separate coordinator for cross-project work |
| Scope | A single GitHub repository | Multiple workspaces, one orchestrator per project, cross-project dependencies recorded |
| Authorization model | Policy / Eval / Gate / Decision / Mandate | The bot account is the authorization identity; rulings are not persisted |
| Message delivery | Four cooperating tables | A single `Inbox` |
| Human intervention | Standalone Attention | Derived from a pending `ask`, without overriding the ticket state |
| Channels | GitHub, Feishu | GitHub, GitLab; Feishu, QQ and WeChat still to come |

See [the data model](prisma/README.md#相对官方删掉的概念) for the reasoning behind these trade-offs.

## 📦 Installation

```sh
dsh plugin --profile <name> add github:omdsh-dev/dsh-supermesh
```

Requires DSH `0.2.3-alpha.4`. For local development run `pnpm run dev:dsh`; it defaults to the `supermesh-dev` profile and the `3091` port.

## ✨ Features

* 🧭 **Four-layer agent collaboration**: the main orchestrator decides ownership, project orchestrators manage execution, a cross-project coordinator resolves dependencies, and workers write the code — each playing its part like a real engineering team.
* 🔁 **Fully automated ticket loop**: from triage and dispatch triggered on any channel, to workers coding and opening PRs, to synced CI results, and finally acceptance and wrap-up by the supervising agent.
* 🌿 **One ticket, one worktree**: each ticket gets its own branch and Git worktree, so parallel tickets never interfere; pushing code and opening a PR/MR links back to the ticket automatically.
* 📥 **Unified inbox**: messages queue up in the inbox and are consumed by agents one at a time, avoiding the lost deliveries that concurrent pushes cause; even with a backlog, the AI keeps making steady progress.
* 🔗 **Multi-platform access**: supports GitHub, GitLab and more channels in the future, syncing events and CI status on a timer and delivering precisely by repository.
* 🖥️ **Visual panel**: five built-in sections — Overview, Tickets, Triggers, Channels and Settings — show global status at a glance, with one-click access to the main orchestrator.
* 🗄️ **Lightweight local storage**: SQLite persistence out of the box, with no external database to deploy.

## 🖼️ UI preview

### Overview and orchestration hierarchy

![Overview page](docs/screenshots/overview.png)

![Orchestration hierarchy, full screen](docs/screenshots/overview-hierarchy-fullscreen.png)

### Tickets, triggers, channels and settings

| Ticket list | Trigger topics |
| --- | --- |
| ![Ticket list](docs/screenshots/tickets.png) | ![Trigger topics](docs/screenshots/triggers.png) |

| Channel configuration | Settings |
| --- | --- |
| ![Channel configuration](docs/screenshots/channels.png) | ![Settings](docs/screenshots/settings.png) |

## 🚀 Quick start

1. Open **Supermesh sidebar → Settings → General** and fill in the administrator login allowlist shared by all channels. An empty allowlist accepts no first-time dispatch.
2. In **Project scope**, pick the workspaces that should take effect (remote workspaces are included and enabled by default).
3. On the Channels page, configure the channel bot account, token and commit identity, then @ the bot from an administrator account on any channel to start triage or open a PR.

## 📚 Documentation

- [Cross-agent flow](docs/flow.md): triage, ticket lifecycle, reporting and escalation, PRs and CI.
- [Agents and tool matrix](docs/agents/README.md): responsibility boundaries and tool allocation.
- [Data model](prisma/README.md): table structures and inbox semantics.
- [Development conventions](docs/specs/devlopment.md): directory ownership and side-effect constraints.

## 🛠️ Development

```sh
pnpm run lint --fix
pnpm run typecheck
pnpm run test -- --run

pnpm run prisma:generate
pnpm run prisma:migrate

pnpm run test:e2e
```

## 📜 License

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
