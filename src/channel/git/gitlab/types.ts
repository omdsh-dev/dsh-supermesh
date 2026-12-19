import type { GitRemotePort } from '@/channel/git/types'

export type GitLabCiRemote = Pick<GitRemotePort, 'site' | 'request' | 'project'>

export type GitLabMergeRequestRemote = Pick<GitRemotePort, 'site' | 'threadClosed'>
