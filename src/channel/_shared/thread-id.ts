import type { Insertable } from 'kysely'
import type { DB } from '@/database/types'

// 只认采集侧会生成的规范形式：GitHub 仓库名已是小写，GitLab 的 refId 带站点 origin。
const GITHUB_THREAD = /^github:([a-z0-9._-]+\/[a-z0-9._-]+):([1-9]\d*)$/
const GITLAB_THREAD = /^gitlab:(https?:\/\/[^/\s]+)((?:\/\w[\w.-]*){2,}):(issue|pull):([1-9]\d*)$/

/**
 * 从 threadId 推导占位话题。auto 准入靠它登记本地还没记录的话题；
 * 采集侧之后按同一个 id/refId 写真实元数据，不会多出第二条。
 */
export function placeholderThread(id: string, at: string): Insertable<DB['thread']> | null {
  const github = GITHUB_THREAD.exec(id)
  if (github) {
    const repository = github[1]!
    const number = github[2]!
    return {
      id,
      channelId: 'github',
      projectId: null,
      refId: `${repository}:${number}`,
      kind: 'issue',
      title: `#${number}`,
      url: `https://github.com/${repository}/issues/${number}`,
      createdAt: at,
      updatedAt: at,
      triage: 'pending',
      triagedAt: null,
    }
  }
  const gitlab = GITLAB_THREAD.exec(id)
  if (gitlab) {
    const source = `${gitlab[1]!}${gitlab[2]!}`
    const kind = gitlab[3] as 'issue' | 'pull'
    const number = gitlab[4]!
    return {
      id,
      channelId: 'gitlab',
      projectId: null,
      refId: `${source}:${kind}:${number}`,
      kind,
      title: `${kind === 'issue' ? '#' : '!'}${number}`,
      url: `${source}/${kind === 'issue' ? 'issues' : 'merge_requests'}/${number}`,
      createdAt: at,
      updatedAt: at,
      triage: 'pending',
      triagedAt: null,
    }
  }
  return null
}
