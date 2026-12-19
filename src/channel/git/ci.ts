import type { GitPlatformId, GitRemotePort } from '@/channel/git/types'
import type { CollectContext } from '@/service/courier.types'
import { notifyBranchCi } from '@/channel/_shared/ci'
import { now } from '@/channel/_shared/primitives'
import { db } from '@/database'

export interface BranchCiNotice {
  channel: GitPlatformId
  projectId: string
  ref: string
  fingerprint: string
  head: string
  title: string
  message: string
  url: string
  silent: boolean
}

export async function reportBranchCi(input: BranchCiNotice): Promise<void> {
  await notifyBranchCi(input)
}

export async function isBranchCiObserved(
  channelId: GitPlatformId,
  projectId: string,
  ref: string,
  branch: string,
): Promise<boolean> {
  const threadId = `${channelId}:${ref}`
  const live = (await db.ticketThread.listFollowers(threadId)).some(follower => !['done', 'completed', 'cancelled'].includes(follower.status))
  if (live)
    return true
  const known = await db.ciWatch.findTarget(channelId, 'branch', ref)
  const thread = await db.thread.findById(threadId)
  if (known && thread)
    return false
  // Legacy upgrade: backfill CI thread as subscription entry without re-polling when baseline exists.
  if (!thread) {
    const at = now()
    await db.thread.record({
      id: threadId,
      channelId,
      refId: ref,
      kind: 'ci',
      title: `CI ${branch}`,
      url: null,
      projectId,
      triage: 'claimed',
      triagedAt: at,
      createdAt: at,
      updatedAt: at,
    })
  }
  return !known
}

export async function collectBranchesCi(
  context: CollectContext,
  remote: GitRemotePort,
  branches: readonly string[],
  signal?: AbortSignal,
): Promise<void> {
  const seen = new Set<string>()
  for (const branch of branches) {
    if (!branch || seen.has(branch))
      continue
    seen.add(branch)
    try {
      await remote.provider.collectBranchCi(remote, context.projectId, branch, signal)
    }
    catch (error) {
      if (signal?.aborted)
        return
      context.fail(error, `ci:${branch}`)
    }
  }
}
