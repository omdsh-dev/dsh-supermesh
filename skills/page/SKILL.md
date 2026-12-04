---
name: page
description: Scaffold client routing for a DSH plugin panel with react-router-shaped hooks and components — useLocation, useNavigate, useParams, useSearchParams, useMatch, Routes, Route, and Link over the plugin store. Use when the user asks to add a page, route, tab, or navigation entry to the plugin UI. Data fetching, layout, and styling stay user-defined.
license: Apache-2.0
metadata:
  author: dsh-nexus-or
  version: "1.0.0"
---

# 页面路由样板

在插件 Store 上实现一套 react-router 形状的路由 API，不引入 react-router 依赖。`assets/` 按 `src/` 路径镜像，`domain` 是领域占位符，复制后改名即可。

实现规则见 [页面协议](<../../docs/specs/plugin.page.md>)，本文件只描述结构与样板。

## 何时使用

- 用户要求新增页面、路由、标签页或导航入口。
- 需要 URL 形状的路径（`/domain/:id`）与查询参数，但不想引入 react-router。

只改插槽小组件时放 `ui/`，不要新建路由。

## 产出与样板

| 文件（镜像到同名 `src/` 路径） | 方式 |
| --- | --- |
| `src/client/router/context.ts` | 新建 |
| `src/client/router/match.ts` | 新建 |
| `src/client/router/parse.ts` | 新建 |
| `src/client/router/route.tsx` | 新建 |
| `src/client/router/routes.tsx` | 新建 |
| `src/client/router/link.tsx` | 新建 |
| `src/client/hooks/use-location.ts` | 新建 |
| `src/client/hooks/use-navigate.ts` | 新建 |
| `src/client/hooks/use-params.ts` | 新建 |
| `src/client/hooks/use-search-params.ts` | 新建 |
| `src/client/hooks/use-match.ts` | 新建 |
| `src/client/store/index.ts` | 合并 |
| `src/client/panel.tsx` | 合并 |
| `src/client/pages/domain/page.tsx` | 新建 |
| `src/client/pages/domain/detail/page.tsx` | 新建 |
| `src/client/pages/domain/components/row.tsx` | 新建 |

## 步骤

1. 建 `router/`：`matchPath`、`parse`、`ParamsContext` 与 `Route`/`Routes`/`Link`。
2. 建 hook：一个文件一个 hook，`use-location`、`use-navigate`、`use-params`、`use-search-params`、`use-match`。
3. 在 Store 加 `router` 状态与 `navigate`/`back` 动作，路径与查询串都由它持有。
4. 在 `panel.tsx` 用 `<Routes>` + `<Route path element>` 声明路由表，动态段用 `:id`。
5. 页面用 `useParams()` 取参数、`useNavigate()` 或 `<Link>` 导航。
6. 内容、数据请求与布局由用户补，数据按 `query` skill 接入。

## 验证

```bash
pnpm run typecheck
pnpm run lint --fix
```

路由行为用真实 E2E 验证，不写 JSX 快照或样式断言。
