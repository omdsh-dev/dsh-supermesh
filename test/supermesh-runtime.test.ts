import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { delimiter, dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../', import.meta.url))
const fixture = fileURLToPath(new URL('./fixtures/supermesh-runtime.mjs', import.meta.url))

async function runCase(name: string): Promise<string> {
  const cli = process.env.DSH_E2E_CLI
  const installation = process.env.DSH_INSTALL_DIR ?? (cli ? dirname(dirname(resolve(cli))) : undefined)
  const executable = process.env.DSH_NODE_EXECUTABLE ?? (cli ? process.execPath : undefined)
  if (!executable || !installation)
    throw new Error('Real official runtime requires DSH_NODE_EXECUTABLE/DSH_INSTALL_DIR or DSH_E2E_CLI; no mock or local dependency fallback is permitted')
  const temporaryRoot = resolve(root, '.temp')
  await mkdir(temporaryRoot, { recursive: true })
  const directory = await mkdtemp(join(temporaryRoot, 'supermesh-runtime-'))
  if (!resolve(directory).startsWith(`${temporaryRoot}\\`) && !resolve(directory).startsWith(`${temporaryRoot}/`))
    throw new Error(`Refusing cleanup outside owned .temp directory: ${directory}`)
  const run = (scenario: string) => new Promise<string>((resolve, reject) => {
    const child = spawn(executable, [fixture, scenario], {
      cwd: directory,
      env: {
        ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/KEY|PASSWORD|SECRET|TOKEN/i.test(key) && !key.toUpperCase().startsWith('GIT_') && key.toUpperCase() !== 'PATH' && key !== 'SUPERMESH_TEST_DB_FILE')),
        PATH: [process.env.SUPERMESH_TEST_GLAB_DIR, ...(process.env.PATH ?? '').split(delimiter).filter(path => !/[\\/]\.supermesh[\\/](?:cli|role-cli)[\\/]bin[\\/]?$/i.test(path) && !/[\\/]worker-bin[\\/]?$/i.test(path))].filter(Boolean).join(delimiter),
        ELECTRON_RUN_AS_NODE: '1',
        DSH_INSTALL_DIR: installation,
        DSH_HOME: join(directory, 'home'),
        HOME: join(directory, 'home'),
        USERPROFILE: join(directory, 'home'),
        XDG_CONFIG_HOME: join(directory, 'home', '.config'),
        APPDATA: join(directory, 'home', 'AppData', 'Roaming'),
        LOCALAPPDATA: join(directory, 'home', 'AppData', 'Local'),
        GH_CONFIG_DIR: join(directory, 'home', 'ambient-gh'),
        GLAB_CONFIG_DIR: join(directory, 'home', 'ambient-glab'),
        GH_TOKEN: '',
        GITHUB_TOKEN: '',
        GH_ENTERPRISE_TOKEN: '',
        GITHUB_ENTERPRISE_TOKEN: '',
        GITLAB_TOKEN: '',
        GLAB_TOKEN: '',
        GIT_CONFIG_GLOBAL: join(directory, 'home', 'ambient-gitconfig'),
        GIT_CONFIG_NOSYSTEM: '1',
        SUPERMESH_TEST_CWD: directory,
        SUPERMESH_TEST_NODE: process.execPath,
      },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 60000,
    })
    let output = ''
    child.stdout.setEncoding('utf8').on('data', (data: string) => {
      output += data
    })
    child.stderr.setEncoding('utf8').on('data', (data: string) => {
      output += data
    })
    child.on('error', reject)
    child.on('close', (code, signal) => {
      if (code !== 0)
        reject(new Error(`Real runtime case ${scenario} failed (exit=${code}, signal=${signal}):\n${output}`))
      else
        resolve(output)
    })
  })
  try {
    if (name === 'workerCrashRecovery')
      await run('workerCrashDuringDispatch')
    if (name === 'workerRepeatedCrash') {
      await run('workerCrashAfterSend')
      await run('workerCrashOnRecovery')
    }
    const output = await run(name)
    if (name === 'shortReferences')
      expect(await run('restoredReferences')).toContain('SUPERMESH_RUNTIME_PASS restoredReferences DSH=')
    return output
  }
  finally {
    await rm(directory, { recursive: true, force: true })
  }
}

describe('supermesh services composed with the installed official runtime', () => {
  it.each([
    ['shell', 'native CLI shims use isolated bot credentials and git identities, reject other hosts and restore the process environment'],
    ...(process.platform === 'win32'
      ? [['niubWorkerShell', 'Windows dsh-niub Worker bash receives the isolated bot environment and refuses host-credential fallback']] as [string, string][]
      : []),
    ['runCodeWorkerShell', 'run_code Worker programs receive the isolated bot environment and reject identity spoofing and publishing without bot credentials'],
    ['shellGitRevision', 'git revision syntax reaches the real git through the official resolver and a native shell instead of a cmd shim'],
    ['projectSync', 'official workspace changes discover and disable repositories while preserving history and explicit choices'],
    ['meshWorkspaceRegistration', 'previously unregistered Git and plain group directories each become independent workspaces and projects without initializing Git'],
    ['workspace', 'non-worker sessions share and persist one official workspace and reuse role bindings'],
    ['roleImageOffload', 'cold sessions with offloaded images preserve their own role and the other sidebar roles'],
    ['workerModelScope', 'saving the worker model applies to every existing worker session, including queued sessions and retained ended sessions'],
    ['createMail', 'internal mail creates and wakes the orchestrator and manager with mail counts'],
    ['channelContext', 'chat mail stays lean while thread and trigger metadata expose context on demand'],
    ['chatEnvironment', 'chat environment injects a scoped snapshot, emits revisioned diffs and resyncs after target_gone'],
    ['chiefOrchestratorRouting', 'DS Bot Chief stays an external chat bot: reception delegates to the orchestrator inbox while explicit chat and bot-trigger guards hold'],
    ['shortReferences', 'group triage, dispatch, follow-up and reply round-trip typed references without crossing authority boundaries'],
    ['threadContext', 'context-only links appear in mailbox, trigger and ticket reads without routing, waking or granting private access'],
    ['resumeMail', 'internal mail resumes cold role sessions without replacing their bindings'],
    ['writerHeldDeliveryRetry', 'an active writer blocks takeover without stalling mail, legacy writer-held deliveries revive after release, and grouped notices deliver together'],
    ['workerDispatchWriterHeldRetry', 'a writer-held worker dispatch stays queued without prepareError or failure mail and starts after the writer is released'],
    ['workerRunningWriterHeldRecovery', 'writer contention during recovery keeps the running worker recoverable without prepareError and deferred recovery wakes it after release'],
    ['invalidMail', 'disabled projects are skipped and an invalid mail does not prevent valid delivery'],
    ['channelIsolation', 'a permanently failed channel delivery does not block internal mail for the same recipient'],
    ['workerEnd', 'a ticket that reached a terminal state ends the worker that was still running'],
    ['workerSessionTitle', 'a Supermesh Worker pins its stable ticket title without official title requests while ordinary sessions still accept official auto naming'],
    ['workerTitleWorktree', 'a dispatched and redispatched Worker keeps its pinned title while using the official worktree workspace lifecycle'],
    ['replyFailure', 'a reply that never reaches the channel stalls and tells the orchestrator instead of failing silently'],
    ['replyQueueGuard', 'a permanently stalled earlier reply no longer blocks later replies, and a reply held behind an in-flight one stalls and tells the orchestrator'],
    ['replyPurposeDedupe', 'ack does not block result, same-purpose duplicates return the existing row across roles, unready results fail, and ask_user owns questions'],
    ['workerSettlement', 'a worker ending without a report wakes the manager with an idle mail notice instead of claiming delivery'],
    ['workerUnreportedEnd', 'an unreported normal turn end stays distinct from delivery across worker, ticket, derived state and notice, and can resume to an explicit ready report'],
    ['workerSettledPullRequestWithoutReport', 'a normal turn end after every pull request settled keeps worker, ticket, derived state and notice completed'],
    ['workerPrepareErrorSettlement', 'stale preparation errors clear on complete, failed, waiting and background reclaim settlement while live conflicts stay visible'],
    ['workerReadySettlement', 'a ready report marks a ticket ready for acceptance'],
    ['workerReplacementPrTakeover', 'a replacement worker takes over an ended ticket merged pull request with real merge and CI facts, while an active owner still refuses and leaves no partial binding'],
    ['answerNotice', 'an answer for the manager lands in its mailbox and wakes it with a compact notice'],
    ['channelNotice', 'a channel trigger wakes the manager with the same compact notice and keeps its body in the mailbox'],
    ['triggerAttribution', 'a channel trigger carries the project matched by its repository and the mailbox exposes that as a server fact'],
    ['selfTrigger', 'a self opened issue wakes the orchestrator and passes the ticket gate while a bot comment is dropped'],
    ['cancelledThread', 'a cancelled ticket keeps its subscription but never receives or holds the thread, so the orchestrator can re-triage and open a new one'],
    ['completedThread', 'a human follow-up without a mention revives its done ticket, the orchestrator can still open the implementation ticket, and older done tickets stay finished unless explicitly addressed'],
    ['ticketOwnership', 'same-thread tickets fan out independently and executor handbacks queue one orchestrator reassessment'],
    ['ticketArchive', 'a ticket that reached a terminal state archives its ended worker sessions and skips them when archiving is off'],
    ['workerArchiveSweep', 'ready workers archive automatically when enabled, auto-continue prompts do not block deduplication, and closed tickets compensate failed archives'],
    ['threadIssueClose', 'merging a pull request closes delivered issues without closing shared task lists or issues referenced by active tickets'],
    ['workerRedispatch', 'a requeued worker receives the dispatch prompt again instead of being deduplicated by request id'],
    ['workerTransientRetry', 'a persisted transient retry waits for its due time, resumes the same worker session and worktree once, dispatches the third retry, and clears pending retries on pause'],
    ['workerTransientFailureRetry', 'a real transient provider failure schedules backoff retries in the original session, recovers after one failure, survives restart, and fails only after three retries or a non-retryable 400'],
    ['workerNonRetryableFailure', 'a real non-retryable model failure ends the worker as failed without scheduling another attempt'],
    ['workerRestart', 'plugin startup wakes the interrupted worker once in its original worktree with report and ask available'],
    ['workerLegacyRecovery', 'plugin startup repairs a persisted workingDirectory recovery failure on the original execution exactly once'],
    ['workerLegacyGuards', 'failed restore repair excludes superseded, closed, archived, stopped, paused, manual and unrelated failures'],
    ['workerRestartGuards', 'restart leaves cancelled, ended, paused, archived, stopped and waiting workers cold'],
    ['workerCrashRecovery', 'after a process exit an interrupted inbox claim and the recovery note enter one turn together'],
    ['workerRepeatedCrash', 'manager send followed by two process exits keeps the original worker and wakes it once per restart'],
    ['workerRestartWithoutWorktree', 'a restart resumes a persisted worker in the project directory without sending another dispatch prompt'],
    ['workerRestartBeforeDispatch', 'a restart before the first prompt re-queues the worker so the full instructions are delivered exactly once'],
    ['workerDispatchNotice', 'a ticket keeps one effective dispatch notice across dispatch, fallback reminder, dedupe and dependency release'],
    ['workerHumanPrioritySlots', 'full workers reserve a slot for human requests, keep background work queued, preempt without duplicate dispatch, and preserve persisted priority across restart'],
    ['workerHumanPriorityLiveYield', 'a live background worker yields its slot to a human request, then resumes in the same session and worktree without duplicate dispatch'],
    ['ticketStop', 'admin stop cancels a bot-sourced ticket, withdraws queued workers before released slots can dispatch them, handles workers started just before stop, and rejects unauthorized or bot triggers'],
    ['workerDispatchWorktree', 'a dispatch without a worktree creates one instead of running in the project clone'],
    ['workerCheckoutMode', 'dispatch_worker requires a custom dsh branch for isolated checkouts and only explicit false uses the project directory'],
    ['plainDirectoryProject', 'plain non-Git directories become independent persistent projects, reject Git-only worktree/PR operations with clear guidance, and complete the direct delivery flow without git init'],
    ['plainDirectoryPromotion', 'a plain directory initialized externally as a Git repository keeps its project and tickets while sync opens official worktrees and repository PR binding'],
    ['workerDispatchFailure', 'a dispatch that cannot create a worktree fails loudly, archives its orphaned session, and recovers on redispatch'],
    ['worktreeTransientLockRetry', 'a transient ref lock cleans up stale lock and worktree leftovers and succeeds on retry with the original branch'],
    ['worktreeSerializeAndFailureDetails', 'concurrent worktree creations serialize per repository and exhausted lock retries preserve full argv and stderr'],
    ['workerHumanContaminatedSession', 'a worker session touched by human prompts keeps its identity and report/ask ability across restart and repeated recovery, and explicit cancellation still ends it'],
    ['workerRotationReusesWorktree', 'a rotated worker reuses its existing checkout and switches its branch instead of stacking another worktree'],
    ['workerRotationRestoresWorktree', 'an archived worker whose checkout was reclaimed resumes its branch under the original project workspace'],
    ['workerWorkspaceMissing', 'a missing project workspace blocks dispatch without registering another workspace'],
    ['workerWorkspaceGrouping', 'workers join the first participating repository workspace, repair missing workspace records instead of falling back to the agent workspace, and keep membership across restart'],
    ['workerCompletionReclaims', 'a finished ticket reclaims its worker sessions and managed worktrees, while an open ticket keeps them'],
    ['workerOfficialWorktreeLifecycle', 'official repo-local worktrees, archive cleanup, dirty retention, legacy rotation and project workspace repair work together'],
    ['workerInjectedContextStaysDedicated', 'injected user-role context without an rpc id does not mark a clean worker session as human-used'],
    ['answerRelay', 'an answer for an archived worker is relayed to the manager with the reason and never replayed'],
    ['answerResume', 'an answer for an ended but live worker resumes it and reaches its session instead of being dropped'],
    ['sendEndedWorker', 'send resumes an ended worker session instead of being rejected and forcing a full re-dispatch'],
    ['workerDirectInput', 'an owner prompt resumes only the original idle worker before report and ask, without another dispatch'],
    ['workerReviewInput', 'an owner prompt on a ready ticket with a ready report resumes the worker before the new report is recorded'],
    ['resultHumanMerge', 'result page remote merges and merge-all use the host default gh login while Worker direct merges stay blocked'],
    ['workerDirectGuards', 'direct prompts respect ticket, project, dependency, archive and execution ownership boundaries before entering a model step'],
    ['roleMarker', 'only the four role sessions receive the bot identity marker'],
    ['mainReadOnlyTools', 'the read-only filesystem tools wired by the main orchestrator preset expose read, read_image, glob and grep, can read, glob and grep, and never expose write, edit, apply_patch, bash, pwsh or run_code'],
    ['sendDelivery', 'running sessions steer at the next step while idle sessions and explicit queues open a new turn'],
    ['inboxPushToggle', 'turning Inbox push off stops only the notice while mail stays readable, and turning it back on pushes exactly one notice'],
    ['trustedHostOrigin', 'authorize delegates Host/Origin trust and owner authentication to connection.admit so configured trustedHosts succeed'],
    ['pluginStartup', 'the full plugin restricts channel discovery, invocation and slash expansion to verified sessions across restarts'],
    ['workerSkillAccess', 'new, resumed and already live workers can discover and load create-pr with the official skill tool'],
    ['workerRoleReload', 'unloading and reapplying the plugin restores an existing Worker prompt, tools, pre-step, skills, chat environment and role identity, and blocks publishing when the binding is missing'],
    ['roleSkills', 'manager loads only triage/review/simplify, worker loads create-pr with references, and orchestrator loads none of them'],
    ['inboxListReadOnly', 'inbox_list returns summaries without marking mail read or done'],
    ['managerLinkTicket', 'manager link_ticket records depends and relates in the declared direction'],
    ['delegateManagerWorkflow', 'the orchestrator delegates repo-level workflows directly to the manager via dispatch_ticket without creating a ticket while keeping admission boundaries and session reuse'],
    ['authorizationRecheck', 'dispatch_ticket snapshots and rechecks authorization, admin removal blocks redispatch, and reconfirmation restores it'],
    ['multiMainAgentSessions', 'multiple non-default main agents create concurrent reception and orchestrator sessions without ambiguous session collisions'],
  ])('%s: %s', async (name) => {
    const output = await runCase(name)
    expect(output).toContain(`SUPERMESH_RUNTIME_PASS ${name} DSH=`)
    if (name === 'shell' && process.env.SUPERMESH_TEST_GLAB_DIR)
      expect(output).toContain('SUPERMESH_GLAB_REAL_PASS')
  }, 70000)
})
