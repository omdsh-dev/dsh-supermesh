# T-161 结果页代码预览真实应用对照证据

本目录记录 PR #278（DSH 0.4.x / Cordis 4.3 适配）整合到 v0.1.0-alpha.12 之后的真实应用对照。Before 为已发布基线 `9b4e5960af807245b7d8aa8c6ff1a68cb5451d86`（`v0.1.0-alpha.12`，运行于其 `engines.dsh` 支持的 DSH `0.3.0-rc.4`）；After 为整合提交 `7f4f4b5d82fdc973551802902d2d0c4da18f55ce`（第一父提交 `9b4e596`，第二父提交 PR #278 原 head `89a04b1ba1dfc03ce7d8fa4dc21aa7896aef5610`，运行于 DSH `0.4.0-rc.1`）。两边均运行真实官方 DSH CLI 与真实 Chromium，不使用 mock 或独立组件夹具。

## 环境与同场景

- 隔离：各自独立的 `DSH_HOME`、profile、数据库与交付清单；不读取或修改真实用户数据库、凭据与仓库。
- 截图：Playwright Chromium 无头渲染，视口 `1440×1200`、`deviceScaleFactor=1`、`zh-CN`、浅色主题；Before 与 After 使用同一份预置数据库行与交付清单（`T-UI-161`，含一个 JSON 文件产物与一个 Mermaid 源码图）。
- 状态：打开工单结果页并展开 JSON 产物内联阅读；切换到「交付附件」页查看 Mermaid 源码。两边页面均无 console/page error（`pageErrors=[]`）。
- 验证对象：DSH 0.4 的 `renderFactorySlot('code.viewer', …)` 接入在真实结果页的呈现，以及 Mermaid 源码回退进入同一代码预览器；模型调用、真实凭据与外部网络不在本对照范围内。

## 实拍结果

| 对照项 | Before（`9b4e596` + DSH 0.3.0-rc.4） | After（`7f4f4b5` + DSH 0.4.0-rc.1） |
| --- | --- | --- |
| JSON 产物内联预览 | 普通文本换行，无语言标记、行号与工具栏 | DSH 代码查看器：`json` 语言标记、行号、语法高亮、搜索/复制工具 |
| 截图 | [before-artifact-json.png](before-artifact-json.png) | [after-artifact-json.png](after-artifact-json.png) |
| Mermaid 源码 | 普通 `<pre>` 折行文本 | DSH 代码查看器源码视图（行号与代码高亮） |
| 截图 | [before-mermaid-source.png](before-mermaid-source.png) | [after-mermaid-source.png](after-mermaid-source.png) |

机器可读记录见 [evidence-before.json](evidence-before.json) 与 [evidence-after.json](evidence-after.json)，含截图 SHA-256、视口、宿主版本、提交与 `pageErrors` 核对结果。

## 边界说明

- 升级本身包含宿主版本由 0.3 系升至 0.4 系；Before 只能在基线声明的兼容宿主运行，After 运行于目标宿主，因此宿主外壳样式差异随版本而来。两边使用相同场景、视口、主题、预置数据与展开状态，对照聚焦于结果页代码预览。
- 本目录仅记录 UI 证据；类型检查、lint、构建、单测、真实宿主运行时与 E2E（含热重载、写锁恢复、通知投递与角色重载回归）结果见工单交付记录与 PR 描述。
