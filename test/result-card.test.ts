import type { ChatRepoAddPrompt, ChatResultCardData } from '@/channel/chat/types'
import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import {
  buildFeishuRepoAddCard,
  buildFeishuRepoAddDecisionCard,
  buildFeishuResultCard,
  parseFeishuCardAction,
} from '@/channel/chat/providers/feishu/card'
import {
  buildQqRepoAddKeyboard,
  buildQqResultKeyboard,
  formatQqRepoAddFallbackText,
  formatQqRepoAddMarkdown,
  formatQqResultFallbackText,
  formatQqResultMarkdown,
  parseQqInteractionAction,
} from '@/channel/chat/providers/qq/keyboard'
import {
  formatPlainResultCard,
  notifyTicketReady,
  parseNaturalResultReply,
  parseRepoActionPayload,
} from '@/channel/chat/result-card'
import { db } from '@/database'

const createdProjectIds: string[] = []
const createdTicketIds: string[] = []
const createdThreadIds: string[] = []

function sampleResultCardData(overrides: Partial<ChatResultCardData> = {}): ChatResultCardData {
  return {
    ticketId: 'T-501',
    title: '支持双仓协同合入',
    projectName: 'SuperMesh',
    status: 'ready',
    summary: '已完成后端服务与前端结果页联调，全部单元测试通过。',
    resultUrl: 'https://mesh.example.com/#/result/T-501',
    repositories: [
      {
        repositoryId: 'repo-a',
        name: 'backend',
        slug: 'backend',
        status: 'ready',
        sourceKind: 'local',
        branch: 'supermesh/T-501',
        baseBranch: 'main',
        prUrl: null,
        prState: null,
        ciState: null,
        filesChanged: 4,
        additions: 120,
        deletions: 18,
        mergeError: null,
      },
      {
        repositoryId: 'repo-b',
        name: 'frontend',
        slug: 'frontend',
        status: 'ready',
        sourceKind: 'clone',
        branch: 'supermesh/T-501',
        baseBranch: 'main',
        prUrl: 'https://github.com/acme/frontend/pull/88',
        prState: 'open',
        ciState: 'passing',
        filesChanged: 2,
        additions: 45,
        deletions: 6,
        mergeError: null,
      },
    ],
    totals: { filesChanged: 6, additions: 165, deletions: 24 },
    hasConflicts: false,
    conflictFiles: [],
    canMerge: true,
    ...overrides,
  }
}

const sampleRepoPrompt: ChatRepoAddPrompt = {
  askId: 'ask-repo-42',
  question: '需要将该本地仓库接入当前项目以执行修复任务。',
  payload: {
    sourceKind: 'local',
    projectId: 'proj-1',
    projectName: 'SuperMesh',
    directory: '/srv/work/backend',
    name: 'backend',
    slug: 'backend',
    defaultBranch: 'main',
  },
}

afterAll(async () => {
  for (const ticketId of createdTicketIds)
    await db.deleteFrom('ticket').where('id', '=', ticketId).execute().catch(() => undefined)
  for (const threadId of createdThreadIds)
    await db.deleteFrom('thread').where('id', '=', threadId).execute().catch(() => undefined)
  for (const projectId of createdProjectIds)
    await db.deleteFrom('project').where('id', '=', projectId).execute().catch(() => undefined)
})

describe('飞书 V2 结果卡片与仓库变更确认卡片', () => {
  it('buildFeishuResultCard 按状态生成 V2 交互卡片并区分本地/无仓按钮与冲突告警', () => {
    const readyCard = buildFeishuResultCard(sampleResultCardData())
    expect(readyCard.schema).toBe('2.0')
    expect(readyCard.header?.template).toBe('blue')
    expect(readyCard.header?.title.content).toContain('T-501')

    const bodyMd = readyCard.body.elements[0] as { content: string }
    expect(bodyMd.content).toContain('backend')
    expect(bodyMd.content).toContain('+120/-18')
    expect(bodyMd.content).toContain('[查看 PR](https://github.com/acme/frontend/pull/88)')

    const columnSet = readyCard.body.elements.find(el => el.tag === 'column_set') as { columns: { elements: { text: { content: string }, behaviors: unknown[] }[] }[] }
    expect(columnSet.columns).toHaveLength(3)
    expect(columnSet.columns.map(col => col.elements[0]!.text.content)).toEqual(['查看结果', '一键合入', '放弃'])

    const noRepoCard = buildFeishuResultCard(sampleResultCardData({ repositories: [], resultUrl: '/result/T-501' }))
    const noRepoColumns = (noRepoCard.body.elements.find(el => el.tag === 'column_set') as { columns: { elements: { text: { content: string } }[] }[] }).columns
    expect(noRepoColumns.map(col => col.elements[0]!.text.content)).toEqual(['确认完成', '放弃'])

    const conflictCard = buildFeishuResultCard(sampleResultCardData({ hasConflicts: true, conflictFiles: ['合入冲突（app.ts）'] }))
    expect(conflictCard.header?.template).toBe('orange')
    expect(conflictCard.header?.title.content).toContain('合入遇冲突')

    const doneCard = buildFeishuResultCard(sampleResultCardData({ status: 'done' }))
    expect(doneCard.header?.template).toBe('green')
    const doneColumns = (doneCard.body.elements.find(el => el.tag === 'column_set') as { columns: { elements: { text: { content: string } }[] }[] }).columns
    expect(doneColumns.map(col => col.elements[0]!.text.content)).toEqual(['查看结果'])

    const cancelledCard = buildFeishuResultCard(sampleResultCardData({ status: 'cancelled' }))
    expect(cancelledCard.header?.template).toBe('grey')
  })

  it('buildFeishuRepoAddCard 与 buildFeishuRepoAddDecisionCard 构造仓库接入确认卡片并能被回调解析', () => {
    const promptCard = buildFeishuRepoAddCard(sampleRepoPrompt)
    expect(promptCard.schema).toBe('2.0')
    expect(promptCard.header?.template).toBe('orange')
    expect((promptCard.body.elements[0] as { content: string }).content).toContain('/srv/work/backend')

    const parsedMerge = parseFeishuCardAction({
      header: { event_id: 'evt-merge-1' },
      event: {
        operator: { open_id: 'ou_admin', name: 'Admin' },
        context: { open_chat_id: 'oc_1', open_message_id: 'om_res_1' },
        action: { value: { action: 'result_merge', ticketId: 'T-501', channelId: 'feishu' } },
      },
    })
    expect(parsedMerge).toMatchObject({
      decision: 'result_merge',
      ticketId: 'T-501',
      senderId: 'ou_admin',
    })

    const parsedApprove = parseFeishuCardAction({
      header: { event_id: 'evt-repo-1' },
      event: {
        operator: { open_id: 'ou_admin', name: 'Admin' },
        context: { open_chat_id: 'oc_1', open_message_id: 'om_repo_1' },
        action: { value: { action: 'repo_add_approve', askId: 'ask-repo-42', channelId: 'feishu' } },
      },
    })
    expect(parsedApprove).toMatchObject({
      decision: 'repo_add_approve',
      askId: 'ask-repo-42',
    })

    const approvedCard = buildFeishuRepoAddDecisionCard(sampleRepoPrompt.payload, 'approved', '已绑定仓库 backend')
    const rejectedCard = buildFeishuRepoAddDecisionCard(sampleRepoPrompt.payload, 'rejected', '管理员已拒绝')
    const failedCard = buildFeishuRepoAddDecisionCard(sampleRepoPrompt.payload, 'failed', '路径非法')
    expect(approvedCard.header?.template).toBe('green')
    expect(rejectedCard.header?.template).toBe('grey')
    expect(failedCard.header?.template).toBe('red')
  })
})

describe('qq 结果卡片 Markdown / InlineKeyboard / 降级纯文本与回调解析', () => {
  it('构造结果与仓库确认键盘、Markdown 与降级纯文本，并正确解析交互回调', () => {
    const data = sampleResultCardData()
    const kb = buildQqResultKeyboard(data)
    expect(kb.content.rows).toHaveLength(1)
    expect(kb.content.rows[0]!.buttons.map(btn => btn.id)).toEqual(['result-merge', 'result-dismiss', 'result-view'])

    const doneKb = buildQqResultKeyboard(sampleResultCardData({ status: 'done' }))
    expect(doneKb.content.rows[0]!.buttons.map(btn => btn.id)).toEqual(['result-view'])

    const md = formatQqResultMarkdown(data)
    expect(md).toContain('**【结果待验收】T-501 · 支持双仓协同合入**')
    expect(md).toContain('[查看完整结果](https://mesh.example.com/#/result/T-501)')
    expect(md).toContain('backend')

    const fallback = formatQqResultFallbackText(data)
    expect(fallback).toContain('【结果待验收】T-501 · 支持双仓协同合入')
    expect(fallback).toContain('查看结果：https://mesh.example.com/#/result/T-501')

    const repoKb = buildQqRepoAddKeyboard(sampleRepoPrompt)
    expect(repoKb.content.rows[0]!.buttons.map(btn => btn.id)).toEqual(['repo-add-approve', 'repo-add-reject'])
    expect(formatQqRepoAddMarkdown(sampleRepoPrompt)).toContain('绑定本地仓库')
    expect(formatQqRepoAddFallbackText(sampleRepoPrompt)).toContain('回复「批准」执行落地')

    const mergeEvent = parseQqInteractionAction({
      id: 'qq-int-1',
      group_openid: 'grp_1',
      group_member_openid: 'user_admin',
      data: {
        resolved: {
          button_data: kb.content.rows[0]!.buttons[0]!.action.data,
          message_id: 'msg_1',
        },
      },
    })
    expect(mergeEvent).toMatchObject({
      decision: 'result_merge',
      ticketId: 'T-501',
      senderId: 'user_admin',
    })

    const repoRejectEvent = parseQqInteractionAction({
      id: 'qq-int-2',
      group_openid: 'grp_1',
      group_member_openid: 'user_admin',
      data: {
        resolved: {
          button_data: repoKb.content.rows[0]!.buttons[1]!.action.data,
        },
      },
    })
    expect(repoRejectEvent).toMatchObject({
      decision: 'repo_add_reject',
      askId: 'ask-repo-42',
    })
  })
})

describe('纯文本结果卡片、自然回复与仓库载荷解析', () => {
  it('formatPlainResultCard 区分纯文本渠道与交互卡片渠道提示并在终态省略操作提示', () => {
    const data = sampleResultCardData()
    const wechatText = formatPlainResultCard(data, { channelPlatform: 'wechat' })
    expect(wechatText).toContain('可回复「合入」一键合入')
    expect(wechatText).toContain('backend [supermesh/T-501]: +120/-18 (4 个文件)')

    const feishuText = formatPlainResultCard(data, { channelPlatform: 'feishu' })
    expect(feishuText).toContain('可点击卡片按钮操作')

    const doneText = formatPlainResultCard(sampleResultCardData({ status: 'done' }), { channelPlatform: 'ds-bot' })
    expect(doneText).toContain('【已合入完成】T-501')
    expect(doneText).not.toContain('可回复「合入」')
  })

  it('parseNaturalResultReply 准确识别合入、放弃与带反馈打回，忽略普通讨论', () => {
    expect(parseNaturalResultReply('合入')).toEqual({ action: 'merge' })
    expect(parseNaturalResultReply('@SuperMesh 一键合入！')).toEqual({ action: 'merge' })
    expect(parseNaturalResultReply('merge')).toEqual({ action: 'merge' })
    expect(parseNaturalResultReply('放弃。')).toEqual({ action: 'dismiss' })
    expect(parseNaturalResultReply('dismiss')).toEqual({ action: 'dismiss' })
    expect(parseNaturalResultReply('修改：请补一下空值边界测试')).toEqual({ action: 'reject', feedback: '请补一下空值边界测试' })
    expect(parseNaturalResultReply('@bot reject: handle timeout properly')).toEqual({ action: 'reject', feedback: 'handle timeout properly' })

    expect(parseNaturalResultReply('修改：   ')).toBeNull()
    expect(parseNaturalResultReply('这个方案我再看看，明天讨论')).toBeNull()
    expect(parseNaturalResultReply('合入\n顺便帮我看下日志')).toBeNull()
  })

  it('parseRepoActionPayload 校验 sourceKind 并归一化合法载荷', () => {
    expect(parseRepoActionPayload(JSON.stringify({
      sourceKind: 'clone',
      projectName: '  Demo  ',
      url: ' https://github.com/acme/demo.git ',
      defaultBranch: ' main ',
    }))).toEqual({
      sourceKind: 'clone',
      projectName: 'Demo',
      url: 'https://github.com/acme/demo.git',
      defaultBranch: 'main',
    })

    expect(parseRepoActionPayload(null)).toBeNull()
    expect(parseRepoActionPayload('{not-json')).toBeNull()
    expect(parseRepoActionPayload(JSON.stringify({ sourceKind: 'invalid' }))).toBeNull()
    expect(parseRepoActionPayload('[]')).toBeNull()
  })
})

describe('notifyTicketReady 渠道分发边界（GitHub / GitLab 跳过，聊天渠道入队）', () => {
  it('对 github 与 gitlab 渠道工单不推送结果卡片，对 feishu 聊天工单入队结果卡片通知', async () => {
    const now = new Date().toISOString()
    for (const channelId of ['github', 'gitlab', 'feishu'] as const) {
      if (!(await db.channel.findById(channelId)))
        await db.channel.saveConfiguration(channelId, channelId, null, true, { commitName: '', commitEmail: '' })
    }

    const project = await db.project.createProject({
      id: `proj_${randomUUID().slice(0, 8)}`,
      name: 'Result Card Routing',
    })
    createdProjectIds.push(project.id)

    const createReadyTicket = async (channelId: 'github' | 'gitlab' | 'feishu', threadKind: 'issue' | 'chat', refId: string) => {
      const suffix = randomUUID().slice(0, 6)
      const threadId = `${channelId}:${refId}:${suffix}`
      const ticketId = `T-RC-${suffix}`
      createdThreadIds.push(threadId)
      createdTicketIds.push(ticketId)
      await db.insertInto('thread').values({
        id: threadId,
        channelId,
        projectId: project.id,
        refId: `${refId}:${suffix}`,
        kind: threadKind,
        title: `Thread ${suffix}`,
        url: null,
        createdAt: now,
        updatedAt: now,
        triage: 'claimed',
        triagedAt: now,
      }).execute()
      await db.ticket.create({
        id: ticketId,
        projectId: project.id,
        channelId,
        mainAgentId: null,
        title: `Ready ticket ${channelId}`,
        description: null,
        status: 'ready',
        createdAt: now,
        updatedAt: now,
        startedAt: now,
        endedAt: null,
        prUrl: null,
        prState: null,
        ciState: null,
        paused: 0,
        prepareError: null,
        resultSummary: '交付摘要',
        workspaceDir: null,
      })
      await db.ticketThread.link(ticketId, threadId, now, 'source')
      return ticketId
    }

    const githubTicket = await createReadyTicket('github', 'issue', 'acme/app')
    const gitlabTicket = await createReadyTicket('gitlab', 'issue', 'acme/app')
    const feishuTicket = await createReadyTicket('feishu', 'chat', 'group:oc_rc')

    await notifyTicketReady(githubTicket)
    await notifyTicketReady(gitlabTicket)
    await notifyTicketReady(feishuTicket)

    expect(await db.inbox.findLatestResultByTicket(githubTicket, 'github')).toBeUndefined()
    expect(await db.inbox.findLatestResultByTicket(gitlabTicket, 'gitlab')).toBeUndefined()

    const feishuResultMail = await db.inbox.findLatestResultByTicket(feishuTicket, 'feishu')
    expect(feishuResultMail).toBeDefined()
    expect(feishuResultMail?.replyPurpose).toBe('result')
    expect(feishuResultMail?.origin).toBe('system')
    expect(feishuResultMail?.message).toContain(`【结果待验收】${feishuTicket}`)
    expect(feishuResultMail?.message).toContain('交付摘要')
  })
})
