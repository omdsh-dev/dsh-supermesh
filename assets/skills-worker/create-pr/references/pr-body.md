# PR body section guide

A small local change usually needs just Summary, User prompts and Verification. Include visual evidence for visible UI changes. Do not invent content to fill a heading. For a larger PR, end Summary with `In short:` and two or three sentences for readers outside the module.

## User prompts

Name the session's actual model and harness on the first line. Use `unknown` for anything not stated. Briefly paraphrase requests, constraints, preferences and corrections in order. One request needs one bullet. Exclude interpretations, reasoning, guesses, pleasantries, private channel content and secrets.

## Evidence by change type

Put evidence in Verification or a dedicated Evidence section for larger changes. Compare against the real base, production or last deploy, never a faked revert. Inspect each capture, use sanitized or demo data and state what was not run.

| Change | Evidence |
| --- | --- |
| Visible UI | Same page, size and crop on both sides; short video for motion. See [visual evidence](visual-evidence.md). |
| Bug fix | Same input, both outputs |
| Faster or cheaper | Repeat the same workload on both sides |
| Command or build output | Actual captures before and after, not retyped |
| New API | Calling code a user would write |

## Change map

For multiple modules or moved responsibilities, tabulate module or boundary, before, after and reason. If layout itself changed, show a short responsibility tree instead of listing files.

## Architecture and behavior

Use Mermaid when faster to follow than prose. Name real modules or symbols and label calls, events or data.

- Flowchart for cross-module features or moved boundaries.
- Sequence diagram for ordering, async work, retries, cancellation or cleanup. Match `alt` paths to code branches.
- State diagram for changed transitions or terminal states.

For a flow or state fix, pair Before and After at the same abstraction level and name the changed edge or step. If a diagram is expected but inapplicable, say why.

## Boundaries and risks

For real failure modes, migrations or external effects, tabulate invariant, failure mode, protection and evidence or `Not verified`. Check validation and auth, failure mapping, retries, duplicates, concurrency, ordering, cleanup, schema changes, backfills, rollback, secrets in logs or errors, and UI loading, error, empty, stale and repeated-action states.

## Rollout and follow-up

When applicable, describe migrations, flags, staged rollout, monitoring, gaps and follow-up PRs. State whether each gap blocks merge.

<!--
Source references:
- https://github.com/moeru-ai/airi/blob/main/.agents/skills/create-pr/references/pr-body.md
- https://hugorcd.com/writing/what-my-pull-requests-look-like-now (Hugo Richard: evidence by change type, honesty rules, plain-language ending)
-->
