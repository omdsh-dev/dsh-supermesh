---
name: simplify
description: Use when asked to simplify, slim down, clean up, or reduce a PR or ticket branch diff. Evaluate removals and delegate verified, behavior-preserving cuts to a Worker.
metadata:
  author: Anthony Fu
  version: "2026.10.31"
---

# Simplify changes

The project orchestrator inspects read-only. Use the configured bot for `gh pr diff <n> --repo <owner>/<repo>`, or compare the ticket worktree with `git -C <worktree> merge-base HEAD origin/<default>`. Read the full diff and surrounding files. State the goal in one sentence.

Limit changes to the diff and code that must change to remove it. Preserve behavior, public APIs, local style, naming and comment density. No features or unrelated fixes. Escalate uncertain scope or API decisions via the query protocol (`ask` / `escalate`).

## Ablation study

For each piece, ask what concretely breaks if you remove, inline or merge it. Fix causes rather than symptoms. Keep real edge cases (empty input, concurrency, cleanup, platform paths, error propagation) and generalize fixes tied to a particular name, path or value.

| Piece | Try | Keep if |
| --- | --- | --- |
| Helper | Inline | Multiple callers or a name that explains a subtle step |
| Wrapper or factory | Call directly | Hides real complexity or a likely-to-change boundary |
| Parameter, option or hook | Use the only value | A caller needs variation now |
| Type or generic | Infer or reuse | Exported or inference is worse or wrong |
| Guard, branch or catch | Delete and test | Handles a reachable input or failure without swallowing errors |
| File | Merge into sole consumer | Multiple consumers or distinct responsibility |
| Dependency | Use existing tools | Handles difficult edge cases |
| Duplicate logic | Search repo, runtime and dependencies | No equivalent exists |
| State, flags or caches | Derive from existing data | Derivation would change required behavior or cost |
| Comment | Delete | Explains a constraint or surprising choice |
| Test | Remove and check lost coverage | Protects unique behavior or a regression, not implementation details |

Unify near-identical paths. Usually extract on the third repetition, not the first or second. Merge trivial abstractions and split unrelated responsibilities to reduce concepts, not just lines. Drop unrelated edits, dead code, unused imports/exports and formatting churn introduced by the diff.

## Execute and report

1. `send` the goal, files, symbols and exact cuts to the ticket's Worker, or dispatch via `create_worker`. Delegate all edits, checks and commits. End the manager turn without waiting.
2. Have the Worker apply small batches, run focused tests, typecheck and lint after each, and revert cuts that break behavior. Justify uncovered removals explicitly or keep the piece. Return before/after `git diff --stat` and check results. Commit or push only when the task or user expects a PR update.
3. On return, re-read the diff against the goal, edge cases and generality. Report a short piece/action/reason table, both diff sizes and checks via `reply_channel` for channel requests or directly in session. List unrelated findings separately.
