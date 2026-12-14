# Visual evidence

## Capture

1. List affected pages, routes, dialogs, components, breakpoints, themes and locales. Cover multiple consumers for shared primitives or global styles. Give each state a stable ID and readable title.
2. Compare the PR head with the actual target merge base in a temporary detached worktree (`git worktree add --detach <temporary-path> <base-sha>`). Leave the working branch untouched. Remove only that worktree after capture.
3. Prefer an existing story or e2e scenario. Run the same capture command on both revisions with identical viewport, theme, locale, sanitized fixtures and readiness condition. Never use real user or private channel data. Save pairs under ignored paths such as `.pr-shots/base/<id>.png` and `.pr-shots/head/<id>.png`.
4. Inspect every image. Reject wrong pages, blank, loading, error or unstable captures unless intentional. Mark a new state `Before: Absent`, a deleted one `After: Removed`. A failed capture is a blocker, not an absent state.
5. Identify both revisions. For non-obvious setups, include the command and a manifest of ID, title, viewport and revisions below the table.

## Attach

With push access and [GitHub CLI 2.99+](https://docs.github.com/en/github-cli/github-cli/attaching-files-with-github-cli), pass `--attach <path>` for each image or media file on `gh pr create` or `gh pr edit`. Match body paths exactly so the CLI replaces them with uploaded URLs rather than appending files.

```markdown
## Visual changes

| Before | After |
| --- | --- |
| ![Settings / Connection before](.pr-shots/base/settings-connection.png) | ![Settings / Connection after](.pr-shots/head/settings-connection.png) |
| Settings / Connection, 1440x900, dark | Settings / Connection, 1440x900, dark |
```

Place a video alone in its paragraph (`![](path.mp4)`) for playback. Verify rendering and labels inside GitHub, not by GET/HEAD probes of asset URLs, which may return anonymous 404s.

If capture or upload fails or `--attach` is unavailable, keep the PR in draft. Record local capture paths and the exact limitation in Visual changes and `report`. Never commit screenshots, extract or print tokens, or report `ready` without verified Before/After evidence.

<!--
Source references:
- https://github.com/moeru-ai/airi/blob/main/.agents/skills/create-pr/SKILL.md
- https://github.com/antfu/pulls.review/pull/76
- https://hugorcd.com/writing/what-my-pull-requests-look-like-now (Hugo Richard)
-->
