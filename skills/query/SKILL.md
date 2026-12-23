---
name: query
description: Wire TanStack Query into DSH client pages and slots. Use for data fetching, polling, useMutation and cache invalidation, or when an action succeeds but cards, counts, lists, details or other views still show stale state (操作后不刷新、待办未消失、跨页状态不同步).
license: Apache-2.0
metadata:
  author: dsh-nexus-or
  version: "1.0.0"
---

# 查询样板

接入 TanStack Query 的客户端数据层。`assets/` 按 `src/` 路径镜像，只提供单例、key 与 Provider；查询与变更直接写在消费组件里。

实现规则见 [查询协议](<../../docs/specs/plugin.query.md>)，本文件只描述结构与样板。

## 何时使用

- 用户要求接入 react-query / TanStack Query，或给页面加请求、缓存、轮询、刷新。
- 已有查询层，需要新增资源查询或变更。
- 用户从一个入口写入，另一个入口直到手动刷新才变化；或轮询、切页、批量保存后旧值重新出现。

宿主侧的请求与持久化走服务与模型，不用本样板。

## 产出与样板

| 文件（镜像到同名 `src/` 路径） | 方式 |
| --- | --- |
| `src/client/client.ts` | 新建 |
| `src/client/config/query-keys.ts` | 合并 |
| `src/client/index.tsx` | 合并 |

## 用法

组件里直接调用，不包一层 hook：

```tsx
const query = useQuery({
  queryKey: keys.domainPage(page, PAGE_SIZE),
  queryFn: ({ signal }) => getApiDomain({ page: String(page), pageSize: String(PAGE_SIZE) }, { signal }),
  refetchInterval: 30_000,
})
```

```tsx
const client = useQueryClient()
const update = useMutation({
  mutationFn: (patch: { status: string }) => patchApiDomainId({ id }, patch),
  onSettled: () => client.invalidateQueries({ queryKey: keys.domain }),
})
```

## 步骤

1. 建单例：`staleTime` 30 秒、`retry: false`、`refetchOnWindowFocus: false`。
2. 建 key：按资源命名，带参数的用函数生成。
3. 入口包 `QueryClientProvider`；面板外渲染的插槽组件各自补 Provider。
4. 在消费组件里直接写 `useQuery` / `useMutation`，`queryFn` 直接调 GenAPI 生成的函数。
5. 写操作在 `onSettled` 调 `invalidateQueries`。
6. 实时数据加 `refetchInterval`；详情查询加 `enabled`。

## 操作完成后视图没变，按什么顺序排查

1. 从用户触发的动作追到实际组件，再按写接口查其他入口。看似「打开」的动作如果也会创建或绑定资源，就是写入；只导航到已有对象不必加 mutation。
2. 对照接口返回、领域终态和读侧筛选条件。区分受理、单项完成、部分成功和整体完成。只移除不再满足条件的项；不要把 HTTP 200 直接翻译成成功提示。
3. 从读侧列出受影响的 queryKey：同一对象可能同时影响多个列表、筛选计数、分页、详情和独立聚合。找出它们各自的根键，不以当前可见页面为界。共享的是刷新范围，不是把每次请求再包成通用 hook。
4. `onSettled` 返回刷新 Promise。前缀已覆盖的子查询不要再逐一失效；如果前缀还包含登录轮询、编辑器或其他独立流程，按实际边界使用 `exact: true`。默认立即重取活跃查询，未挂载查询通常只标记为过期。若界面依赖后台轮询、独立 Store 或本地副本，先确认它确实订阅了这个缓存。
5. 分离服务器数据、临时表单和反馈。不要让后台刷新覆盖未提交草稿。避免双击重复写入；若允许不同条目并发，不能用一个「最后点击的 ID」代表所有请求。需要在行消失后保留的结果交给稳定的父级展示，成功只提示一次，失败保留原因和处理入口。

```tsx
// 两个独立的查询根。不要再同时刷新 domain 下的 page/count/detail。
const finish = useMutation({
  mutationFn: (id: string) => postApiDomainIdFinish({ id }),
  onSettled: async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: keys.domain }),
      client.invalidateQueries({ queryKey: keys.pending }),
    ])
  },
})
```

## 验证

用隔离数据实际操作一次，在轮询前看当前条目和总数，切页返回再看其他入口；覆盖部分成功、失败重试和操作时已有读取在途的情况。区分「写入失败」与「写入已成功但刷新失败」，后者不能引导用户盲目重放操作。静态截图和接口成功日志各自都不能证明交互闭环。

```bash
pnpm run typecheck
pnpm run lint --fix
```
