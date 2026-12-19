import { describe, expect, it } from 'vitest'
import { composePrompt } from '@/ai/_shared/compose-prompt'
import { formatWorkerDispatchPrompt } from '@/service/worker.prompt'
import { ShortIds } from '@/utils/short-ids'

const room = 'room:session-4a40edc7-ecb4-4964-bfde-40eb2df3518e:session-73b066d5-d4b2-4a06-8c25-da694815832d'
const threadId = `ds-bot:group:${room}`
const first = { id: `${threadId}:msg:1`, kind: 'comment' as const, actorName: null, ref: null }
const followup = { ...first, id: `${threadId}:msg:2` }
const dispatch = {
  ticket: { id: 'T-187', title: '跟进 org/repo#187', description: `分诊来源 ${threadId} ${first.id}`, workspaceDir: null },
  settings: { autoMerge: false, autoMergeMaxLines: 200 },
  sources: [{ threadId, latest: first }, { threadId, latest: first }, { threadId, latest: followup }],
  dispatched: false,
  resumeNote: '恢复继续',
}

describe('编排引用', () => {
  it.each(['reception', 'orchestrator', 'manager', 'worker'] as const)('%s 能根据同一份前缀说明传递工具引用且无 sv 前缀', (role) => {
    const prompt = composePrompt(role)
    for (const prefix of ['th', 'tr', 'm', 'r', 'p', 's', 'i'])
      expect(prompt.split(`\`${prefix}:\``)).toHaveLength(2)
    expect(prompt).not.toContain('`sv:`')
  })

  it('派工时压缩历史分诊正文，只追加同话题的新触发，重派仍能读到不同触发', () => {
    const refs = new ShortIds()
    refs.add('th', threadId)
    refs.add('tr', first.id)
    refs.add('tr', followup.id)
    const initial = formatWorkerDispatchPrompt(dispatch, refs)
    const resumed = formatWorkerDispatchPrompt({ ...dispatch, dispatched: true, recoveryNote: `继续 ${followup.id}` }, refs)
    expect(initial).toContain('分诊来源 th:')
    expect(resumed).not.toContain('分诊来源')
    expect(resumed).toContain('继续 tr:')
    for (const text of [initial, resumed]) {
      expect(text).toContain('T-187: 跟进 org/repo#187')
      expect(text).not.toContain('session-')
      expect(text.length).toBeLessThan(dispatch.ticket.description.length)
      expect(text.match(/th:[a-f0-9]+/g)?.map(id => refs.resolve('th', id))).toEqual([threadId])
      expect(text.match(/tr:[a-f0-9]+/g)?.map(id => refs.resolve('tr', id)).sort()).toEqual([first.id, followup.id])
    }
  })

  it('话题前缀与派工范围外的话题冲突时仍发送完整唯一短码，旧短码不屏蔽新引用', () => {
    const refs = new ShortIds()
    refs.add('th', 'qq:group:35557', false)
    refs.add('th', 'qq:group:149127')
    const prompt = formatWorkerDispatchPrompt({
      ...dispatch,
      ticket: { ...dispatch.ticket, description: '历史记录 th:15313491' },
      sources: [{ threadId: 'qq:group:149127' }],
    }, refs)
    expect(prompt).toContain('来源话题：\nQQ群聊\nth:153134913')
    expect(refs.resolve('th', 'th:153134913')).toBe('qq:group:149127')
  })
})
