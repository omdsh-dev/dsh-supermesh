import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { channelTriggerRejection, channelTriggerStrength, ticketAllowed, ticketAuthorizationRequired } from '@/channel/_shared/admission'
import { enabledAutoAcceptRules, isBotListed, resolveAdmissionRow, resolveAutoAcceptMatches } from '@/types/admission'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))

let previousDshHome: string | undefined
let isolatedDir = ''
let setting: typeof import('@/service/setting').setting
let administrator: typeof import('@/service/administrator').administrator
let admission: typeof import('@/service/admission')
let authorization: typeof import('@/service/authorization').authorization
let triggerRouting: typeof import('@/service/trigger-routing').triggerRouting
let storage: typeof import('@/storage').storage
let db: typeof import('@/database').db

beforeAll(async () => {
  previousDshHome = process.env.DSH_HOME
  const tempRoot = resolve(repoRoot, '.temp')
  await mkdir(tempRoot, { recursive: true })
  isolatedDir = await mkdtemp(join(tempRoot, 'admission-config-'))
  if (!resolve(isolatedDir).startsWith(`${tempRoot}\\`) && !resolve(isolatedDir).startsWith(`${tempRoot}/`))
    throw new Error(`Refusing test directory outside owned .temp: ${isolatedDir}`)
  process.env.DSH_HOME = join(isolatedDir, 'home')
  const paths = await import('@/config/paths')
  if (!resolve(paths.DSH_PLUGIN_HOME).startsWith(resolve(isolatedDir)))
    throw new Error(`Storage path was not isolated to temp directory: ${paths.DSH_PLUGIN_HOME}`)
  setting = (await import('@/service/setting')).setting
  administrator = (await import('@/service/administrator')).administrator
  admission = await import('@/service/admission')
  authorization = (await import('@/service/authorization')).authorization
  triggerRouting = (await import('@/service/trigger-routing')).triggerRouting
  storage = (await import('@/storage')).storage
  db = (await import('@/database')).db
})

afterAll(async () => {
  await administrator?.replaceMembers?.('feishu', []).catch(() => undefined)
  await db?.deleteFrom('channel_account').where('id', '=', 'github:admissionbot').execute().catch(() => undefined)
  await storage?.dispose()
  await db?.destroy().catch(() => undefined)
  if (previousDshHome === undefined)
    delete process.env.DSH_HOME
  else
    process.env.DSH_HOME = previousDshHome
  if (isolatedDir)
    await rm(isolatedDir, { recursive: true, force: true })
})

const base = { self: false, human: true, historical: false, subscribed: false, admin: false, mentioned: true, kind: 'comment', issue: false, ignored: false, inferred: 'observe' } as const

describe('准入矩阵默认值与解析', () => {
  it('git 来源保留既有默认：Issue/PR 新开的在名单未点名是候选，评论未点名忽略；聊天渠道保留成员候选', () => {
    expect(resolveAdmissionRow(undefined, 'github', 'issue')).toEqual({ listedAddressed: 'explicit', listedUnaddressed: 'inferred', unlistedAddressed: 'ignore', unlistedUnaddressed: 'ignore' })
    expect(resolveAdmissionRow(undefined, 'gitlab', 'comment')).toEqual({ listedAddressed: 'explicit', listedUnaddressed: 'ignore', unlistedAddressed: 'ignore', unlistedUnaddressed: 'ignore' })
    expect(resolveAdmissionRow(undefined, 'feishu', 'direct')).toEqual({ listedAddressed: 'explicit', listedUnaddressed: 'inferred', unlistedAddressed: 'inferred', unlistedUnaddressed: 'inferred' })
  })

  it('按来源和接收范围覆盖单元格，群组范围可回退到 group:*，缺省单元格沿用默认值', () => {
    const source = {
      scopes: {
        'group:oc_a': { listedUnaddressed: 'ignore' as const },
        'group:*': { unlistedAddressed: 'explicit' as const },
      },
      bots: ['dependabot[bot]'],
    }
    expect(resolveAdmissionRow(source, 'feishu', 'group:oc_a')).toEqual({ listedAddressed: 'explicit', listedUnaddressed: 'ignore', unlistedAddressed: 'inferred', unlistedUnaddressed: 'inferred' })
    expect(resolveAdmissionRow(source, 'feishu', 'group:oc_b')).toEqual({ listedAddressed: 'explicit', listedUnaddressed: 'inferred', unlistedAddressed: 'explicit', unlistedUnaddressed: 'inferred' })
    expect(resolveAdmissionRow({ scopes: { comment: { unlistedAddressed: 'ignore' as const, listedAddressed: 'inferred' as const } } }, 'github', 'comment')).toEqual({ listedAddressed: 'inferred', listedUnaddressed: 'ignore', unlistedAddressed: 'ignore', unlistedUnaddressed: 'ignore' })
    expect(isBotListed(source, ['DEPENDABOT[BOT]'])).toBe(true)
    expect(isBotListed(source, ['renovate[bot]'])).toBe(false)
    expect(isBotListed(undefined, ['dependabot[bot]'])).toBe(false)
  })
})

describe('来源准入执行', () => {
  it('非管理员点名在 unlistedAddressed=explicit 时是明确请求，ignore 时丢弃并记录原因，inferred 时是候选', () => {
    const explicit = resolveAdmissionRow({ scopes: { comment: { unlistedAddressed: 'explicit' } } }, 'github', 'comment')
    expect(channelTriggerStrength({ ...base, cells: explicit })).toBe('explicit')
    expect(channelTriggerRejection({ ...base, cells: explicit })).toBeNull()
    const ignored = resolveAdmissionRow({ scopes: { comment: { unlistedAddressed: 'ignore' } } }, 'github', 'comment')
    expect(channelTriggerStrength({ ...base, cells: ignored })).toBeNull()
    expect(channelTriggerRejection({ ...base, cells: ignored })).toBe('not_administrator')
    const inferred = resolveAdmissionRow({ scopes: { comment: { unlistedAddressed: 'inferred' } } }, 'github', 'comment')
    expect(channelTriggerStrength({ ...base, cells: inferred })).toBe('inferred')
  })

  it('显式单元格不受自动模式 off 影响；候选在 off 下被拒绝', () => {
    const explicit = resolveAdmissionRow({ scopes: { comment: { unlistedAddressed: 'explicit' } } }, 'github', 'comment')
    const inferred = resolveAdmissionRow({ scopes: { comment: { unlistedAddressed: 'inferred' } } }, 'github', 'comment')
    expect(channelTriggerStrength({ ...base, cells: explicit, inferred: 'off' })).toBe('explicit')
    expect(channelTriggerStrength({ ...base, cells: inferred, inferred: 'off' })).toBeNull()
    expect(channelTriggerRejection({ ...base, cells: inferred, inferred: 'off' })).toBe('inference_disabled')
  })

  it('机器人名单只允许第三方机器人作为 inferred 候选，未列入、历史与关闭模式仍拒绝', () => {
    const cells = resolveAdmissionRow(undefined, 'github', 'comment')
    const bot = { ...base, human: false, mentioned: false, cells, receivesAll: true, botListed: true }
    expect(channelTriggerStrength(bot)).toBe('inferred')
    expect(channelTriggerRejection(bot)).toBeNull()
    expect(channelTriggerStrength({ ...bot, botListed: false })).toBeNull()
    expect(channelTriggerRejection({ ...bot, botListed: false })).toBe('bot_actor')
    expect(channelTriggerStrength({ ...bot, inferred: 'off' })).toBeNull()
    expect(channelTriggerRejection({ ...bot, inferred: 'off' })).toBe('inference_disabled')
    expect(channelTriggerRejection({ ...bot, historical: true })).toBe('historical')
    expect(channelTriggerStrength({ ...bot, mentioned: true, botListed: true })).toBe('inferred')
  })

  it('已订阅话题上的跟进绕过忽略单元格，但显式准入单元格仍可升级为 explicit', () => {
    const ignored = resolveAdmissionRow(undefined, 'github', 'comment')
    expect(channelTriggerStrength({ ...base, cells: ignored, subscribed: true })).toBe('inferred')
    expect(channelTriggerStrength({ ...base, cells: ignored, subscribed: true, admin: true })).toBe('explicit')
    const explicit = resolveAdmissionRow({ scopes: { comment: { unlistedAddressed: 'explicit' } } }, 'github', 'comment')
    expect(channelTriggerStrength({ ...base, cells: explicit, subscribed: true })).toBe('explicit')
    expect(channelTriggerStrength({ ...base, cells: explicit, metric: undefined } as never)).toBe('explicit')
  })
})

describe('自动接单规则', () => {
  const rules = [
    { id: 'fix', name: '修复缺陷', description: '修复已确认的缺陷', enabled: true },
    { id: 'docs', name: '补充文档', description: '补充使用文档', enabled: true },
    { id: 'off', name: '已停用', description: '停用规则', enabled: false },
  ]

  it('只评估启用规则，命中多条时全部保留，缺失、重复、未知、停用或空理由都拒绝', () => {
    expect(enabledAutoAcceptRules(rules).map(rule => rule.id)).toEqual(['fix', 'docs'])
    expect(resolveAutoAcceptMatches(rules, [{ ruleId: 'fix', reason: ' 匹配缺陷修复 ' }, { ruleId: 'docs', reason: '需要补文档' }])).toEqual([
      { rule: rules[0], reason: '匹配缺陷修复' },
      { rule: rules[1], reason: '需要补文档' },
    ])
    expect(resolveAutoAcceptMatches(rules, undefined)).toEqual([])
    expect(() => resolveAutoAcceptMatches(rules, [{ ruleId: 'missing', reason: 'x' }])).toThrow('不存在')
    expect(() => resolveAutoAcceptMatches(rules, [{ ruleId: 'off', reason: 'x' }])).toThrow('未启用')
    expect(() => resolveAutoAcceptMatches(rules, [{ ruleId: 'fix', reason: ' ' }])).toThrow('理由')
    expect(() => resolveAutoAcceptMatches(rules, [{ ruleId: 'fix', reason: 'a' }, { ruleId: 'fix', reason: 'b' }])).toThrow('重复')
  })

  it('建票闸在 auto 模式要求至少命中一条启用规则，管理员授权与 explicit/self 不受影响', () => {
    expect(ticketAllowed('inferred', 'auto')).toBe(false)
    expect(ticketAllowed('inferred', 'auto', false, 1)).toBe(true)
    expect(ticketAllowed('inferred', 'auto', true, 0)).toBe(true)
    expect(ticketAllowed('inferred', 'observe', false, 1)).toBe(false)
    expect(ticketAllowed('explicit', 'off', false, 0)).toBe(true)
    expect(ticketAllowed('self', 'off', false, 0)).toBe(true)
    expect(ticketAuthorizationRequired('inferred', 'auto', 0)).toBe(true)
    expect(ticketAuthorizationRequired('inferred', 'auto', 1)).toBe(false)
  })
})

describe('设置持久化、飞书成员同步与命中记录', () => {
  it('准入配置与规则通过真实设置存储规范化并拒绝非法输入', async () => {
    const saved = await setting.save({
      admission: {
        github: {
          scopes: { comment: { unlistedAddressed: 'explicit', listedUnaddressed: 'ignore' } },
          bots: [' dependabot[bot] ', 'DEPENDABOT[BOT]', 'renovate[bot]'],
          syncChat: '',
        },
        feishu: {
          scopes: { 'group:oc_abc123': { unlistedAddressed: 'explicit' } },
          syncChat: ' oc_abc123 ',
        },
      },
      autoAcceptRules: [
        { id: ' fix-bug ', name: ' 修复缺陷 ', description: ' 修复已确认的缺陷 ', enabled: true },
        { id: 'docs', name: '补充文档', description: '补充使用文档', enabled: false },
      ],
    })
    expect(saved.admission.github).toEqual({ scopes: { comment: { unlistedAddressed: 'explicit', listedUnaddressed: 'ignore' } }, bots: ['dependabot[bot]', 'renovate[bot]'] })
    expect(saved.admission.feishu).toEqual({ scopes: { 'group:oc_abc123': { unlistedAddressed: 'explicit' } }, syncChat: 'oc_abc123' })
    expect(saved.autoAcceptRules).toEqual([
      { id: 'fix-bug', name: '修复缺陷', description: '修复已确认的缺陷', enabled: true },
      { id: 'docs', name: '补充文档', description: '补充使用文档', enabled: false },
    ])
    const loaded = await setting.load()
    expect(loaded.admission).toEqual(saved.admission)
    expect(loaded.autoAcceptRules).toEqual(saved.autoAcceptRules)

    const invalidAdmission = [
      { github: { scopes: { comment: { listedAddressed: 'bad' } } } },
      { github: { scopes: { comment: { listedAddressed: 'explicit' } }, bots: ['bad bot'] } },
      { github: { syncChat: 'oc_bad-id!' } },
      { github: { extra: true } },
    ]
    for (const admission of invalidAdmission)
      await expect(setting.save({ admission: admission as never })).rejects.toThrow('invalid_config')
    const invalidRules = [
      [{ id: 'a', name: 'x', description: '', enabled: true }],
      [{ id: 'a b', name: 'x', description: 'y', enabled: true }],
      [{ id: 'a', name: 'x', description: 'y', enabled: true }, { id: 'a', name: 'z', description: 'w', enabled: true }],
      [{ id: 'a', name: '', description: 'y', enabled: true }],
      [{ id: 'a', name: 'x', description: 'y', enabled: 'yes' }],
    ]
    for (const autoAcceptRules of invalidRules)
      await expect(setting.save({ autoAcceptRules: autoAcceptRules as never })).rejects.toThrow('invalid_config')
    await storage.setItem('setting.json', { autoAcceptRules: [{ id: 'a', name: 'x', description: '', enabled: true }] })
    await expect(setting.load()).rejects.toThrow('invalid_stored_settings')
    await storage.setItem('setting.json', { updatedAt: new Date().toISOString() })
    await expect(setting.load()).resolves.toMatchObject({ inferred: 'observe', admission: {}, autoAcceptRules: [] })
  })

  it('飞书成员按当前名单持久化，移除成员后同一请求从已列入判定为未列入', async () => {
    const saved = await setting.save({
      administrators: [],
      admission: { feishu: { scopes: { direct: { listedAddressed: 'explicit', unlistedAddressed: 'inferred' } } } },
      inferred: 'observe',
      autoAcceptRules: [],
    })
    const cells = resolveAdmissionRow(saved.admission.feishu, 'feishu', 'direct')
    await administrator.replaceMembers('feishu', [
      { identity: 'ou_Member', name: '成员 一' },
      { identity: ' ou_member ', name: '重复成员' },
      { identity: 'ou_second', name: '第二人' },
    ])
    expect(await administrator.isAdministrator('feishu', 'ou_member')).toBe(true)
    expect(await admission.chatAdministratorsFor('feishu')).toEqual(['ou_member', 'ou_second'])
    const currentInput = async (actor: string) => ({
      ...base,
      admin: await administrator.isAdministrator('feishu', actor),
      cells,
      kind: 'open',
      issue: false,
      mentioned: true,
    })
    expect(channelTriggerStrength(await currentInput('ou_member'))).toBe('explicit')
    await administrator.replaceMembers('feishu', [{ identity: 'ou_second', name: '第二人' }])
    expect(await administrator.isAdministrator('feishu', 'ou_member')).toBe(false)
    expect(channelTriggerStrength(await currentInput('ou_member'))).toBe('inferred')
    expect(channelTriggerStrength(await currentInput('ou_second'))).toBe('explicit')
    await expect(admission.syncAdministrators('github', 'oc_abc123')).rejects.toThrow('sync_unsupported')
    await expect(admission.syncAdministrators('feishu', 'bad-chat')).rejects.toThrow('invalid_sync_chat')
    await expect(admission.syncAdministrators('feishu', '')).rejects.toThrow('invalid_sync_chat')
    await expect(admission.syncAdministrators('feishu', 'oc_abc123')).rejects.toThrow('not_logged_in')
  })

  it('多条规则命中写入触发与票的处置记录，重复写入不产生重复行；停用规则后复核拒绝', async () => {
    const suffix = Math.random().toString(36).slice(2, 10)
    const projectId = `p-rule-${suffix}`
    const threadId = `github:rule/${suffix}:1`
    const ticketId = `T-rule-${suffix}`
    const triggerId = `${threadId}:comment:1`
    const at = new Date().toISOString()
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.insertInto('project').values({ id: projectId, name: projectId, workspaceId: `ws-${suffix}`, directory: `/rule/${suffix}`, remoteUrl: `https://github.com/owner/rule-${suffix}`, enabled: 1, orchestratorSessionId: null, createdAt: at, updatedAt: at }).execute()
    await db.insertInto('thread').values({ id: threadId, channelId: 'github', projectId, refId: `owner/rule-${suffix}:1`, kind: 'issue', title: '规则命中', url: `https://github.com/owner/rule-${suffix}/issues/1`, createdAt: at, updatedAt: at, triage: 'pending', triagedAt: null }).execute()
    await db.insertInto('ticket').values({ id: ticketId, projectId, channelId: 'github', title: '规则命中票', description: null, status: 'queued', createdAt: at, updatedAt: at, startedAt: null, endedAt: null, prUrl: null, prState: null, ciState: null, paused: 0, prepareError: null }).execute()
    await db.insertInto('trigger').values({ id: triggerId, channelId: 'github', kind: 'comment', actorName: 'bob', human: 1, mentioned: 1, text: '@bot 修复这个缺陷并补文档', url: `https://github.com/owner/rule-${suffix}/issues/1#issuecomment-1`, at, ref: null }).execute()
    await db.insertInto('trigger_thread').values({ triggerId, threadId, relation: 'primary', createdAt: at }).execute()

    const rules = [
      { id: 'fix', name: '修复缺陷', description: '修复已确认的缺陷', enabled: true },
      { id: 'docs', name: '补充文档', description: '补充使用文档', enabled: true },
    ]
    await setting.save({ inferred: 'auto', autoAcceptRules: rules })
    const matches = resolveAutoAcceptMatches(rules, [{ ruleId: 'fix', reason: '描述的是缺陷' }, { ruleId: 'docs', reason: '要求补文档' }])
    await triggerRouting.recordRuleMatches(triggerId, ticketId, matches)
    await triggerRouting.recordRuleMatches(triggerId, ticketId, matches)
    const recorded = await db.triggerDisposition.listByTicket(ticketId)
    expect(recorded.map(row => ({ stage: row.stage, outcome: row.outcome, ticketId: row.ticketId, triggerId: row.triggerId }))).toEqual([
      { stage: 'rule', outcome: 'fix', ticketId, triggerId },
      { stage: 'rule', outcome: 'docs', ticketId, triggerId },
    ])
    expect(recorded[0]!.reason).toBe('修复缺陷：描述的是缺陷')
    expect(recorded[1]!.reason).toBe('补充文档：要求补文档')

    const prepared = await authorization.prepareGrant({ channelId: 'github', basis: 'inferred', projectId, threadIds: [threadId], triggerId, threadId, actorName: 'bob', actorId: 'bob' })
    await db.ticketAuthorization.append({ id: `auth-${suffix}`, ticketId, ...prepared, createdAt: at, recheckedAt: null, recheckResult: null, recheckReason: null, revokedAt: null })
    expect(await authorization.recheck(ticketId)).toMatchObject({ allowed: true })
    await setting.save({ autoAcceptRules: rules.map(rule => ({ ...rule, enabled: false })) })
    expect(await authorization.recheck(ticketId)).toMatchObject({ allowed: false, reason: 'inference_disabled' })
  })
  it('gitHub 真实入站执行配置：非管理员点名 explicit 进入流程，列入的 dependabot 评论成为候选，未列入仍拒绝', async () => {
    const { courier } = await import('@/service/courier')
    const { createGitBinding, github, githubProvider } = await import('@/channel/git')
    const { recordThread } = await import('@/channel/_shared/thread')
    const at = new Date().toISOString()
    await db.insertInto('channel').values({ id: 'github', name: 'GitHub', enabled: 1, host: null, createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
    await db.insertInto('channel_account').values({ id: 'github:admissionbot', channelId: 'github', role: 'bot', name: 'admissionbot', avatar: null, status: 'online', createdAt: at }).onConflict(oc => oc.column('id').doNothing()).execute()
    await setting.save({
      administrators: [],
      inferred: 'observe',
      autoAcceptRules: [],
      admission: { github: { scopes: { comment: { unlistedAddressed: 'explicit', listedUnaddressed: 'ignore' } }, bots: ['dependabot[bot]'] } },
    })
    const suffix = randomUUID().slice(0, 8)
    const ref = `owner/admission-${suffix}:1`
    const thread = await recordThread({ channel: 'github', refId: ref, kind: 'issue', title: '来源准入集成', url: `https://github.com/owner/admission-${suffix}/issues/1`, createdAt: at, updatedAt: at })
    const ingestor = createGitBinding(githubProvider, github).ingestor
    const baseline = '1970-01-01T00:00:00.000Z'
    const comment = (id: number, login: string, body: string, type = 'User') => ({
      id,
      body,
      user: { login, type },
      html_url: `https://github.com/owner/admission-${suffix}/issues/1#issuecomment-${id}`,
      created_at: at,
      updated_at: at,
    })

    const explicitId = `${thread.id}:comment:1`
    await courier.ingest(ingestor, thread, comment(1, 'guest', '@admissionbot 请修复这个问题'), 'comment', baseline, 'comment')
    const explicitTrigger = await db.trigger.findById(explicitId)
    expect(explicitTrigger).toMatchObject({ actorName: 'guest', human: 1, mentioned: 1 })
    expect(await admission.triggerStrength(explicitTrigger!)).toBe('explicit')
    expect(await db.triggerDisposition.listByTrigger(explicitId)).toEqual(expect.arrayContaining([expect.objectContaining({ stage: 'admission', outcome: 'admitted' })]))
    expect((await db.inbox.listRecent(1000)).some(row => row.triggerId === explicitId && row.type === 'orchestrator')).toBe(true)

    const botId = `${thread.id}:comment:2`
    await courier.ingest(ingestor, thread, comment(2, 'dependabot[bot]', 'Bump lodash from 4.17.20 to 4.17.21', 'Bot'), 'comment', baseline, 'comment')
    expect(await admission.triggerStrength((await db.trigger.findById(botId))!)).toBe('inferred')
    expect(await db.triggerDisposition.listByTrigger(botId)).toEqual(expect.arrayContaining([expect.objectContaining({ stage: 'admission', outcome: 'admitted' })]))

    const otherBotId = `${thread.id}:comment:3`
    await courier.ingest(ingestor, thread, comment(3, 'renovate[bot]', 'Update dependencies', 'Bot'), 'comment', baseline, 'comment')
    expect(await admission.triggerStrength((await db.trigger.findById(otherBotId))!)).toBeNull()
    expect(await db.triggerDisposition.listByTrigger(otherBotId)).toEqual(expect.arrayContaining([expect.objectContaining({ stage: 'admission', outcome: 'bot_actor' })]))

    await courier.ingest(ingestor, thread, comment(4, 'guest', '@admissionbot 再帮我修复'), 'comment', baseline, 'comment')
    await setting.save({ admission: { github: { scopes: { comment: { unlistedAddressed: 'ignore' } } } } })
    const ignoredId = `${thread.id}:comment:4`
    expect(await admission.triggerStrength((await db.trigger.findById(ignoredId))!)).toBeNull()
  })
})
