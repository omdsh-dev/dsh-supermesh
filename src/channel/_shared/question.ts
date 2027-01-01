import type { InferArgs, ParameterSchemaSpec } from '@deepseek-ai/dsh-tools'

export const questionParameters = {
  question: { type: 'string', required: true, description: '用一句话提问，选项放在 options，不在问题中编号。' },
  options: {
    type: 'array',
    description: '涉及范围、验收或取舍时给出 2–4 个选项，推荐项的标签加 (Recommended)。开放问题省略。',
    items: {
      type: 'object',
      additionalProperties: false,
      properties: {
        label: { type: 'string', required: true, description: '简短、互不重复的选项名称。' },
        description: { type: 'string', description: '一句话说明取舍。' },
      },
    },
  },
  summary: { type: 'string', description: '一两句话说明决策依据和影响，授权范围、风险或不可逆操作必须写在问题或摘要里。' },
  detail: { type: 'string', description: '可折叠的补充背景、命令或验证记录，不重复摘要。' },
  multiSelect: { type: 'boolean', description: '允许多选，默认单选。' },
  allowCustom: { type: 'boolean', description: '允许在选项之外自行填写答案。' },
} as const satisfies ParameterSchemaSpec

export type UserQuestion = InferArgs<typeof questionParameters>

export function formatQuestion({ question, summary, detail, options, multiSelect, allowCustom }: UserQuestion) {
  const lines = [question, summary, detail]
  if (options?.length) {
    lines.push(`${multiSelect ? '可多选' : '单选'}${allowCustom ? '，也可自填' : ''}：`)
    for (const [index, { label, description }] of options.entries())
      lines.push(`${index + 1}. ${label}${description ? `：${description}` : ''}`)
  }
  return lines.filter(Boolean).join('\n')
}
