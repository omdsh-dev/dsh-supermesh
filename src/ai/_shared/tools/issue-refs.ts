export const issueRefs = {
  type: 'array',
  items: { type: 'number' },
  description: '工单项目仓库的 GitHub Issue 编号或 GitLab Issue IID，正整数数组，不含 PR/MR。',
} as const

export function issueWarning(linked: number[], ...texts: (string | null | undefined)[]) {
  const mentioned = new Set<number>()
  for (const text of texts) {
    for (const match of text?.matchAll(/(?:#|＃|\bissues?\s*(?:[:：/]\s*)?)(\d+)(?:\s*[,，、]\s*\d+)*/gi) ?? []) {
      for (const ref of match[0].match(/\d+/g) ?? [])
        mentioned.add(Number(ref))
    }
  }
  if (mentioned.size < 2)
    return
  const missing = [...mentioned].filter(ref => !linked.includes(ref))
  if (missing.length)
    return `提及的编号 ${missing.map(ref => `#${ref}`).join('、')} 未关联。请核对原始需求、项目和资源类型，确认是待解决的 Issue 后再补充 issueRefs。`
}
