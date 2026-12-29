import { describe, expect, it } from 'vitest'
import { githubRateLimit } from '@/channel/git/github/rate-limit'
import { buildGitConfigCountEnv, checkUnsafeGitPush, publishesOrAccounts, writesAuthentication } from '@/utils/git-guard'
import { formatMergeCommitMessage } from '@/utils/git-merge'
import {
  computeAdaptivePollIntervalSeconds,
  computeRateLimitBackoffSeconds,
  computeTieredPullCooldownMs,
  detectGitHubTokenKind,
  missingGithubScopes,
  parseGitHubRateLimitHeaders,
} from '@/utils/github-rate-limit'

describe('git-guard 纯规则校验', () => {
  it('不硬拦截 git pull 与只读 gh api，仅拦未授权直推主分支与裸强推', () => {
    expect(checkUnsafeGitPush('git pull origin main')).toBeUndefined()
    expect(checkUnsafeGitPush('git fetch origin main && git merge origin/main')).toBeUndefined()
    expect(checkUnsafeGitPush('git push -u origin dsh/fix-auth')).toBeUndefined()
    expect(checkUnsafeGitPush('git push --force-with-lease origin dsh/fix-auth')).toBeUndefined()
    expect(checkUnsafeGitPush('git push origin main', { allowDirectPush: true })).toBeUndefined()

    expect(checkUnsafeGitPush('git push origin main')).toContain('默认/受保护分支')
    expect(checkUnsafeGitPush('git push origin HEAD:main')).toContain('默认/受保护分支')
    expect(checkUnsafeGitPush('git push origin refs/heads/master')).toContain('默认/受保护分支')
    expect(checkUnsafeGitPush('git push origin :main')).toContain('禁止删除')
    expect(checkUnsafeGitPush('git push origin --delete main')).toContain('禁止删除')
    expect(checkUnsafeGitPush('git push --force origin dsh/fix-auth')).toContain('--force-with-lease')
    expect(checkUnsafeGitPush('git push -f origin dsh/fix-auth')).toContain('--force-with-lease')
    expect(checkUnsafeGitPush('git push origin +dsh/fix-auth')).toContain('--force-with-lease')
    expect(checkUnsafeGitPush('git push --force-with-lease --force origin dsh/fix-auth')).toContain('--force-with-lease')
    expect(checkUnsafeGitPush('git push --repo origin main')).toContain('默认/受保护分支')
    expect(checkUnsafeGitPush('git push --repo=origin main')).toContain('默认/受保护分支')
    expect(checkUnsafeGitPush('git push --all origin')).toContain('--all')
    expect(checkUnsafeGitPush('git push --mirror origin')).toContain('--mirror')
    expect(checkUnsafeGitPush('(git push origin main)')).toContain('默认/受保护分支')

    // Non-command mentions and heredoc contents must never false-positive.
    expect(checkUnsafeGitPush('echo "git push origin main"')).toBeUndefined()
    expect(checkUnsafeGitPush('cat <<\'EOF\'\ngit push origin main\ngit push --force origin dsh/foo\nEOF')).toBeUndefined()
  })

  it('只读 gh api 放行，写入类 gh/git 操作准确识别', () => {
    expect(publishesOrAccounts('gh api repos/owner/repo --jq .permissions.push')).toBe(false)
    expect(publishesOrAccounts('gh pr view 12 --json state,mergedAt')).toBe(false)
    expect(publishesOrAccounts('gh api repos/owner/repo/issues/1/comments -X POST -f body=ok')).toBe(true)
    expect(publishesOrAccounts('gh api repos/owner/repo/issues/1 -f state=closed')).toBe(true)
    expect(publishesOrAccounts('gh pr create --title test')).toBe(true)
    expect(publishesOrAccounts('git push origin dsh/test')).toBe(true)
  })

  it('凭据篡改检测拦截写配置但放行只读查询', () => {
    expect(writesAuthentication('gh auth login --web')).toBe(true)
    expect(writesAuthentication('git config credential.helper store')).toBe(true)
    expect(writesAuthentication('git config --get credential.helper')).toBe(false)
  })

  it('buildGitConfigCountEnv 按序生成 GIT_CONFIG_COUNT 覆盖变量', () => {
    expect(buildGitConfigCountEnv([])).toEqual({})
    expect(buildGitConfigCountEnv([
      ['credential.helper', ''],
      ['http.extraheader', ''],
      ['credential.https://github.com.helper', '!\'/bin/gh\' auth git-credential'],
    ])).toEqual({
      GIT_CONFIG_COUNT: '3',
      GIT_CONFIG_KEY_0: 'credential.helper',
      GIT_CONFIG_VALUE_0: '',
      GIT_CONFIG_KEY_1: 'http.extraheader',
      GIT_CONFIG_VALUE_1: '',
      GIT_CONFIG_KEY_2: 'credential.https://github.com.helper',
      GIT_CONFIG_VALUE_2: '!\'/bin/gh\' auth git-credential',
    })
  })
})

describe('formatMergeCommitMessage 提交信息格式化', () => {
  it('为 squash 与 merge 生成结构化提交信息并保留 Conventional Commits 前缀', () => {
    const conventional = formatMergeCommitMessage({
      ticketId: 'T-42',
      title: 'fix(git): avoid redundant polling',
      summary: 'Switch GitHub collector to undici HTTP and ETag 304.',
      branch: 'dsh/fix-polling',
      method: 'squash',
    })
    expect(conventional).toBe(
      'fix(git): avoid redundant polling (T-42)\n\nSwitch GitHub collector to undici HTTP and ETag 304.\n\nTicket: T-42\nSource-Branch: dsh/fix-polling',
    )

    const merged = formatMergeCommitMessage({
      ticketId: 'T-43',
      title: '优化认证流程',
      branch: 'dsh/optimize-auth',
      method: 'merge',
    })
    expect(merged).toBe('Merge dsh/optimize-auth (T-43): 优化认证流程\n\nTicket: T-43\nSource-Branch: dsh/optimize-auth')
  })
})

describe('github-rate-limit 限流、Token 分类与分级轮询', () => {
  it('区分 OAuth / Classic PAT / Fine-grained PAT 且不误报 Fine-grained scope', () => {
    expect(detectGitHubTokenKind('gho_abc')).toBe('oauth')
    expect(detectGitHubTokenKind('ghp_abc')).toBe('classic_pat')
    expect(detectGitHubTokenKind('github_pat_abc')).toBe('fine_grained_pat')
    expect(missingGithubScopes('repo, read:org', 'oauth')).toEqual(['workflow'])
    expect(missingGithubScopes('read:org', 'classic_pat')).toEqual(['repo', 'workflow'])
    expect(missingGithubScopes('', 'fine_grained_pat')).toEqual([])
    expect(missingGithubScopes('read:org', 'fine_grained_pat')).toEqual([])
  })

  it('403 主限流耗尽时按 x-ratelimit-reset 计算退避秒数', () => {
    const nowMs = Date.parse('2026-12-29T10:00:00.000Z')
    const resetEpoch = Math.floor(nowMs / 1000) + 180
    const parsed = parseGitHubRateLimitHeaders({
      'x-ratelimit-limit': '5000',
      'x-ratelimit-remaining': '0',
      'x-ratelimit-reset': String(resetEpoch),
    }, nowMs)
    expect(parsed).toEqual({
      limit: 5000,
      remaining: 0,
      resetEpochSeconds: resetEpoch,
      retryAfterSeconds: null,
    })
    expect(computeRateLimitBackoffSeconds(403, parsed, 'API rate limit exceeded', nowMs)).toEqual({
      rateLimited: true,
      retryAfterSeconds: 182,
    })
  })

  it('剩余配额低于 20% 与 10% 时自动倍增轮询间隔', () => {
    const nowMs = Date.parse('2026-12-29T10:00:00.000Z')
    expect(computeAdaptivePollIntervalSeconds(120, { limit: 5000, remaining: 4000, resetAt: null, backoffUntil: null }, nowMs))
      .toEqual({ effectiveIntervalSeconds: 120, throttled: false })
    expect(computeAdaptivePollIntervalSeconds(120, { limit: 5000, remaining: 800, resetAt: null, backoffUntil: null }, nowMs))
      .toEqual({ effectiveIntervalSeconds: 240, throttled: true })
    expect(computeAdaptivePollIntervalSeconds(120, { limit: 5000, remaining: 200, resetAt: null, backoffUntil: null }, nowMs))
      .toEqual({ effectiveIntervalSeconds: 480, throttled: true })
    expect(computeAdaptivePollIntervalSeconds(120, { limit: 5000, remaining: 0, resetAt: null, backoffUntil: new Date(nowMs + 600_000).toISOString() }, nowMs))
      .toEqual({ effectiveIntervalSeconds: 600, throttled: true })
  })

  it('按 PR 活跃状态分级返回冷却时间', () => {
    expect(computeTieredPullCooldownMs({ hasLiveRunningTicket: true, ciActive: false, hasReadyTicket: false, recentlyUpdated: false })).toBe(0)
    expect(computeTieredPullCooldownMs({ hasLiveRunningTicket: false, ciActive: true, hasReadyTicket: true, recentlyUpdated: false })).toBe(0)
    expect(computeTieredPullCooldownMs({ hasLiveRunningTicket: false, ciActive: false, hasReadyTicket: true, recentlyUpdated: true })).toBe(0)
    expect(computeTieredPullCooldownMs({ hasLiveRunningTicket: false, ciActive: false, hasReadyTicket: true, recentlyUpdated: false })).toBe(5 * 60_000)
    expect(computeTieredPullCooldownMs({ hasLiveRunningTicket: false, ciActive: false, hasReadyTicket: false, recentlyUpdated: false })).toBe(10 * 60_000)
  })

  it('monitor 与 bot 限流分桶互不干扰', () => {
    githubRateLimit.reset()
    const nowMs = Date.parse('2026-12-29T12:00:00.000Z')
    githubRateLimit.observe({ 'x-ratelimit-limit': '5000', 'x-ratelimit-remaining': '4500' }, 'monitor', nowMs)
    githubRateLimit.observe({ 'x-ratelimit-limit': '5000', 'x-ratelimit-remaining': '0' }, 'bot', nowMs)
    githubRateLimit.recordBackoff(300, 'bot', nowMs)

    expect(githubRateLimit.backoffRemainingMs('monitor', nowMs)).toBe(0)
    expect(githubRateLimit.status(120, 'monitor', nowMs)).toMatchObject({ remaining: 4500, throttled: false, effectiveIntervalSeconds: 120 })
    expect(githubRateLimit.backoffRemainingMs('bot', nowMs)).toBe(300_000)
    expect(githubRateLimit.status(120, 'bot', nowMs)).toMatchObject({ remaining: 0, throttled: true, effectiveIntervalSeconds: 480 })
    githubRateLimit.reset()
  })
})
