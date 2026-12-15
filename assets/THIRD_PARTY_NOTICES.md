# 第三方技能声明

## Anthony Fu's Skills

以下四个技能来自 [antfu/skills](https://github.com/antfu/skills/tree/816b8d1a39fb785ebfc3a4f37fa0f3eab759e2eb/skills)，固定提交 [816b8d1a39fb785ebfc3a4f37fa0f3eab759e2eb](https://github.com/antfu/skills/commit/816b8d1a39fb785ebfc3a4f37fa0f3eab759e2eb)。作者：Anthony Fu。技能和脚本采用 [MIT 许可证](https://github.com/antfu/skills/blob/816b8d1a39fb785ebfc3a4f37fa0f3eab759e2eb/LICENSE.md)。

本地路径相对 `assets/`。保留 Supermesh 原有目录名和技能名，以便角色提示、工作流和技能查找继续使用相同标识。每个上游目录均完整复制，文件内容仅有下表所列的五处名称替换和下文所列的两处图片替代文本补充。

| 本地目录 | 上游目录 | 逐文件修改 |
| --- | --- | --- |
| [skills-manager/triage](skills-manager/triage/) | [skills/antfu-issue-triage](https://github.com/antfu/skills/tree/816b8d1a39fb785ebfc3a4f37fa0f3eab759e2eb/skills/antfu-issue-triage) | [SKILL.md](skills-manager/triage/SKILL.md)：`name` 从 `antfu-issue-triage` 改为 `triage`。 |
| [skills-manager/review](skills-manager/review/) | [skills/antfu-review](https://github.com/antfu/skills/tree/816b8d1a39fb785ebfc3a4f37fa0f3eab759e2eb/skills/antfu-review) | [SKILL.md](skills-manager/review/SKILL.md)：`name` 从 `antfu-review` 改为 `review`；正文引用 `antfu-simplify` 改为 `simplify`，指向同一角色实际加载的技能。 |
| [skills-manager/simplify](skills-manager/simplify/) | [skills/antfu-simplify](https://github.com/antfu/skills/tree/816b8d1a39fb785ebfc3a4f37fa0f3eab759e2eb/skills/antfu-simplify) | [SKILL.md](skills-manager/simplify/SKILL.md)：`name` 从 `antfu-simplify` 改为 `simplify`。 |
| [skills-worker/create-pr](skills-worker/create-pr/) | [skills/antfu-create-pr](https://github.com/antfu/skills/tree/816b8d1a39fb785ebfc3a4f37fa0f3eab759e2eb/skills/antfu-create-pr) | [SKILL.md](skills-worker/create-pr/SKILL.md)：`name` 从 `antfu-create-pr` 改为 `create-pr`。 |

`create-pr` 的 [references/pr-body.md](skills-worker/create-pr/references/pr-body.md) 中，因仓库 `markdown/require-alt-text` 要求图片具有替代文本，给对照示例的 Before 图补充 `Connection settings before the change`，After 图补充 `Connection settings after the change`，图片路径与表格结构不变。

`create-pr` 的 [README.md](skills-worker/create-pr/README.md)、[references/visual-evidence.md](skills-worker/create-pr/references/visual-evidence.md) 和 [scripts/upload-github-attachment.sh](skills-worker/create-pr/scripts/upload-github-attachment.sh) 均未改写。脚本的上游文件模式为 `100755`。`review` 中的 `antfu-query` 是上游可选外部技能，不属于本次复制的四个技能，未改名或另行引入。

## create-pr 的上游致谢

下列改编均由上游完成，详见 [README 的 Credits](skills-worker/create-pr/README.md#credits) 和 [SKILL.md 的 Credits](skills-worker/create-pr/SKILL.md#credits)。下列版本用于核对来源和许可，不表示上游当时采用的确切基线。

- 工作流、正文结构和视觉证据流程参考了 moeru-ai/airi 的 [create-pr](https://github.com/moeru-ai/airi/blob/cb3c15907a33f8c04a76184d383c0344227a13a5/.agents/skills/create-pr/SKILL.md) 与 [upload-github-attachment](https://github.com/moeru-ai/airi/blob/cb3c15907a33f8c04a76184d383c0344227a13a5/.agents/skills/upload-github-attachment/SKILL.md)。[MIT 许可证](https://github.com/moeru-ai/airi/blob/cb3c15907a33f8c04a76184d383c0344227a13a5/LICENSE)，Neko Ayaka。
- 旧版 GitHub CLI 使用的上传脚本改编自 nekomeowww 提交的 [antfu/pulls.review#76](https://github.com/antfu/pulls.review/pull/76) 中的[脚本](https://github.com/antfu/pulls.review/blob/06f681ccfa730ba8cb97fcaadf2926bba0a307a6/.agents/skills/upload-github-attachment/scripts/upload-github-attachment.sh)。[MIT 许可证](https://github.com/antfu/pulls.review/blob/06f681ccfa730ba8cb97fcaadf2926bba0a307a6/LICENSE)，Anthony Fu。
- 证据分类、如实说明与评审状态披露改编自 Hugo Richard 的文章 [What my pull requests look like now](https://hugorcd.com/writing/what-my-pull-requests-look-like-now)。保留原文署名，未收录文章全文；下列软件许可证不适用于该文章。

## MIT 许可声明

以下三项版权声明依次对应 antfu/skills、moeru-ai/airi 和 antfu/pulls.review。三者的许可和免责声明正文相同，在此合并列出。

```text
MIT License

Copyright (c) 2025-PRESENT Anthony Fu <https://github.com/antfu>
Copyright (c) 2024-PRESENT Neko Ayaka
Copyright (c) 2021-PRESENT Anthony Fu<https://github.com/antfu>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
