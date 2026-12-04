# 插件页面协议（可选）

除非既有页面已经是 `src/client/pages/` 这套目录形态，或用户明确要求，否则不读本协议。默认按 [客户端协议](<plugin.client.md>) 工作；现有页面结构不构成必须沿用的架构。

## 路由

- 路由 API 与 react-router 对齐：`useLocation`、`useNavigate`、`useParams`、`useSearchParams`、`useMatch`、`Routes`、`Route`、`Link`；不引入 react-router 依赖，路由状态落在客户端 Store。
- 路径使用 URL 形状：`/domain`、`/domain/:id`；查询参数走 `useSearchParams()`，不为筛选另建 Store 字段。
- `panel.tsx` 用 `<Routes>` + `<Route path element>` 声明路由表；页面不自行注册路由。
- 页面只依赖路由 hook 与组件，不直接读改 Store 字段。
- 路由实现放 `src/client/router/`，路由 hook 放 `src/client/hooks/`；一个文件一个 hook，不建 hook 桶或 barrel 转发。
- 切换路由对象时以 `key` 重建页面，避免旧数据串到新对象。

## 目录

- 页面入口 `pages/<领域>/page.tsx`，详情页 `pages/<领域>/detail/page.tsx`，页面子组件放同级 `components/`。
- 页面专属筛选器与类型放 `pages/<领域>/model.ts` 或同目录 `<module>.types.ts`。

## 数据与展示

- 页面承担取数与展示；加载用 `role="status"`、失败用 `role="alert"` 表达，不能用空状态掩盖错误。
- 页面子组件按图表、筛选器、行、区块、指标卡等职责分文件；单一消费者不是合并页面的理由。
- 空内容用 `components/empty.tsx`，分页用 `components/pagination.tsx` 与页面级 `PAGE_SIZE` 常量。
- 文案走 `src/client/locale` 字典与 `useTranslation()`，不新增硬编码界面文字。
