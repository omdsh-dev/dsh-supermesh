import { describe, expect, it } from 'vitest'
import { githubMentioned, githubMentionTargets, gitlabMentioned, gitlabMentionTargets } from '@/channel/_shared/mention'

const bots = [{ name: 'hairyfbot' }]
const mentioned = (body: string) => [githubMentioned(body, bots), gitlabMentioned(body, bots)]

describe('点名判定剥掉平台不解析成 mention 的区域', () => {
  it('行内代码里的 @ 不算点名', () => {
    expect(mentioned('| 2026-11-24T02:38:23Z | 评论 `@hairyfbot 修复并提交 PR` |')).toEqual([false, false])
  })

  it('围栏代码块里的 @ 不算点名', () => {
    expect(mentioned(['```', '@hairyfbot 修复并提交 PR', '```'].join('\n'))).toEqual([false, false])
    expect(mentioned(['~~~ts', '@hairyfbot', '~~~'].join('\n'))).toEqual([false, false])
  })

  it('引用块里的 @ 不算点名', () => {
    expect(mentioned('> @hairyfbot 修复并提交 PR')).toEqual([false, false])
  })

  it('没闭合的围栏吞掉后面的正文', () => {
    expect(mentioned(['```', '@hairyfbot'].join('\n'))).toEqual([false, false])
  })

  it('代码块外的 @ 仍然算点名', () => {
    expect(mentioned('@hairyfbot 修复并提交 PR')).toEqual([true, true])
    expect(mentioned('麻烦 @hairyfbot 看一下')).toEqual([true, true])
    expect(mentioned(['`@hairyfbot` 和 @hairyfbot'].join('\n'))).toEqual([true, true])
    expect(mentioned(['> 引用', '@hairyfbot 修一下'].join('\n'))).toEqual([true, true])
    expect(mentioned(['```ts', '@hairyfbot', '```', '@hairyfbot 修'].join('\n'))).toEqual([true, true])
  })

  it('反引号要配对才算行内代码', () => {
    expect(mentioned('``代码里的 ` 和 @hairyfbot``')).toEqual([false, false])
    expect(mentioned('`未闭合的 @hairyfbot')).toEqual([true, true])
  })

  it('正文末尾只剩空格的 @ 也算点名', () => {
    expect(mentioned(['请关联相关 issues 一起修了', '', '@hairyfbot '].join('\n'))).toEqual([true, true])
    expect(mentioned('@hairyfbot')).toEqual([true, true])
  })

  it('大小写和名字边界按平台规则判定', () => {
    expect(mentioned('@HairyFBot 修复')).toEqual([true, true])
    expect(mentioned('@hairyfbot2 修复')).toEqual([false, false])
  })
})

describe('区分点名机器人与只点名其他成员', () => {
  const targets = (body: string) => [githubMentionTargets(body, bots), gitlabMentionTargets(body, bots)]
  const onlyOther = { mentioned: false, mentionedOthers: true }
  const onlyBot = { mentioned: true, mentionedOthers: false }
  const both = { mentioned: true, mentionedOthers: true }
  const none = { mentioned: false, mentionedOthers: false }

  it('只 @ 其他成员时不算点名机器人但能识别出别人', () => {
    expect(targets('@wally8-8 我认为我们应该尽可能减少自定义样式')).toEqual([onlyOther, onlyOther])
    expect(targets('@wally8-8 请看一下')).toEqual([onlyOther, onlyOther])
    expect(targets('@hairyfbot2 请看一下')).toEqual([onlyOther, onlyOther])
    expect(targets('(@wally8-8)')).toEqual([onlyOther, onlyOther])
  })

  it('只 @ 机器人、同时 @ 机器人与其他人、以及不 @ 任何人分别判定', () => {
    expect(targets('@hairyfbot 请处理')).toEqual([onlyBot, onlyBot])
    expect(targets('@HairyFBot: 请处理')).toEqual([onlyBot, onlyBot])
    expect(targets('@hairyfbot @wally8-8 一起看')).toEqual([both, both])
    expect(targets('麻烦 @wally8-8 和 @hairyfbot 一起看')).toEqual([both, both])
    expect(targets('普通跟进评论')).toEqual([none, none])
    expect(targets('')).toEqual([none, none])
  })

  it('代码块、行内代码与引用块里的其他人的 @ 不算 mention', () => {
    expect(targets('`@wally8-8` 请处理')).toEqual([none, none])
    expect(targets(['```', '@wally8-8 请处理', '```'].join('\n'))).toEqual([none, none])
    expect(targets('> @wally8-8 请处理')).toEqual([none, none])
    expect(targets(['> 引用 @wally8-8', '', '正文里的 @hairyfbot'].join('\n'))).toEqual([onlyBot, onlyBot])
    expect(targets(['```ts', '@wally8-8 请处理', '```', '@hairyfbot 再看下'].join('\n'))).toEqual([onlyBot, onlyBot])
  })

  it('邮箱地址不会被当成对其他成员的 mention', () => {
    expect(targets('请联系 alice@example.com 处理')).toEqual([none, none])
    expect(targets('foo@wally8-8 这不是点名')).toEqual([none, none])
    expect(targets('alice@example.com 和 @hairyfbot')).toEqual([onlyBot, onlyBot])
  })

  it('同名边界按平台用户名规则区分机器人与其他成员', () => {
    expect(targets('@hairyfbot-other 看一下')).toEqual([onlyOther, onlyOther])
    expect(githubMentionTargets('@hairyfbot_other 看一下', bots)).toEqual(onlyBot)
    expect(gitlabMentionTargets('@hairyfbot_other 看一下', bots)).toEqual(onlyOther)
    expect(githubMentionTargets('@hairyfbot.other 看一下', bots)).toEqual(onlyBot)
    expect(gitlabMentionTargets('@hairyfbot.other 看一下', bots)).toEqual(onlyOther)
  })
})
