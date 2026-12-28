import type { GetApiSupermeshTicketidResultResponse } from '@/client/apis/index.type'
import { describe, expect, it } from 'vitest'
import { getAttachments, isCodePreviewArtifact } from '@/client/pages/result/components/deliverable-showcase'

const createdAt = '2026-12-23T00:00:00Z'
const base = '/api/supermesh/ticket/T-1'
const pair = {
  kind: 'compare' as const,
  id: 'pair',
  title: '订单导出',
  beforeLabel: '修复前',
  afterLabel: '修复后',
  beforeFileName: 'before.png',
  afterFileName: 'after.png',
  beforeMimeType: 'image/png',
  afterMimeType: 'image/png',
  beforeUrl: `${base}/artifact/before.png`,
  afterUrl: `${base}/artifact/after.png`,
}
const delivery: NonNullable<GetApiSupermeshTicketidResultResponse['deliverables']> = {
  version: 1,
  ticketId: 'T-1',
  createdAt,
  headline: '导出结果',
  highlights: [],
  metrics: [],
  visuals: [pair],
  artifacts: [],
}

function output(name: string) {
  return { id: name, role: 'output' as const, kind: 'image' as const, name, mimeType: 'image/png', caption: null, url: `${base}/media/${name}`, createdAt }
}

describe('交付附件合并', () => {
  it('对比组与两张输出原图只计一项，额外的独立截图仍保留', () => {
    const media = [output('before.png'), output('after.png')]
    expect(getAttachments({ deliverables: delivery, media }).visuals).toEqual([pair])
    expect(getAttachments({ deliverables: delivery, media: [...media, output('other.png')] }).visuals.map(item => item.id)).toEqual(['pair', 'other.png'])
  })

  it('无效对比组不会遮掉可用的输出原图', () => {
    const deliverables = { ...delivery, visuals: [{ ...pair, afterUrl: '' }] }
    expect(getAttachments({ deliverables, media: [output('before.png')] }).visuals).toMatchObject([{ kind: 'image', fileName: 'before.png' }])
  })

  it('对比原图以相同链接出现或流程图以渲染文件名出现时都不再补图', () => {
    const diagram = { id: 'flow', kind: 'mermaid' as const, title: '流程', diagram: 'graph TD; A-->B', renderedUrl: `${base}/artifact/flow.png`, renderedFileName: 'flow.png' }
    const media = [{ ...output('alias.png'), url: pair.afterUrl }, output('flow.png')]
    const deliverables = { ...delivery, visuals: [pair, diagram] }
    expect(getAttachments({ deliverables, media }).visuals).toEqual([pair, diagram])
  })

  it('代码、diff 与结构化数据附件走代码查看器，Markdown 与报告正文保持 Markdown 渲染', () => {
    expect(isCodePreviewArtifact({ kind: 'file', fileName: 'changes.diff' })).toBe(true)
    expect(isCodePreviewArtifact({ kind: 'file', fileName: 'fix.patch' })).toBe(true)
    expect(isCodePreviewArtifact({ kind: 'file', fileName: 'src/index.tsx' })).toBe(true)
    expect(isCodePreviewArtifact({ kind: 'file', fileName: '.env.local' })).toBe(true)
    expect(isCodePreviewArtifact({ kind: 'file', fileName: 'config\\.env.local' })).toBe(true)
    expect(isCodePreviewArtifact({ kind: 'file', fileName: 'diagram.mmd' })).toBe(true)
    expect(isCodePreviewArtifact({ kind: 'file', fileName: 'metrics.csv', mimeType: 'text/csv; charset=utf-8' })).toBe(true)
    expect(isCodePreviewArtifact({ kind: 'html', fileName: 'preview' })).toBe(true)
    expect(isCodePreviewArtifact({ kind: 'file', mimeType: 'application/json' })).toBe(true)
    expect(isCodePreviewArtifact({ kind: 'report', fileName: 'summary.md', mimeType: 'text/markdown' })).toBe(false)
    expect(isCodePreviewArtifact({ kind: 'report', fileName: 'notes.txt', mimeType: 'text/plain' })).toBe(false)
  })
})
