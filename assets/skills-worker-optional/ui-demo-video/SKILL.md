---
name: ui-demo-video
description: Record a smooth, highlight-focused UI demo video (<= 60s) via a delegated subagent in one uninterrupted script with the bundled blue cursor highlight and smooth motion driver (`scripts/demo-driver.mjs`), supporting headless Linux with Playwright, xvfb, and ffmpeg, proactive isolated dependency installation, keyframe and freeze self-check, and attaching the video in deliverables.artifacts.
---

# UI Demo Video Recording

Record a smooth, highlight-focused, real-app demo video (typically 15–60s, hard cap <= 60s) that shows how changed UI actually behaves in motion with a clear blue cursor highlight and click ripple. This skill is mounted only when UI Demo Video is enabled for the current project or globally.

## 1. When to Record (and When to Skip)

- **Supplement, not replacement**: Always keep Before/After static screenshots for visual diffs and result cards. Demo video adds motion proof on top of static screenshots.
- **Record when**:
  - The change introduces or modifies user interactions (forms, modals, menus, filters, drag-and-drop, inline editing, toggles with visible feedback).
  - The change involves animations, transitions, streaming updates, loading/empty/error state progressions, or multi-step UI journeys.
  - The user explicitly asks for a demo video or screen recording.
- **Skip when**:
  - The change is purely static copy, color, spacing, or single-state styling where Before/After static screenshots already prove the result completely.
  - No user-visible UI changed.

## 2. Delegate to a Subagent

Delegate the entire recording workflow to a **subagent** instead of running browser setup, retries, dependency installation, and ffmpeg commands in the main Worker context. This keeps the main Worker session focused and clean.

Include all of the following in the subagent brief:

1. **App startup & target URL**: Exact dev/preview command, working directory, expected URL/port, readiness check, and any required safe test env vars.
2. **Single continuous script & tight highlight pacing (NO step-by-step recording, NO artificial padding)**:
   - **One uninterrupted script**: **NEVER** record while driving the browser turn-by-turn across LLM tool calls—each tool round-trip creates multi-second frozen stalls in the video. Complete app boot, login/auth cookie setup, and fixture seeding *before* opening the recording context (or navigate directly with pre-authenticated state), then run **one uninterrupted Node script** from start to finish.
   - **Bundled blue cursor & smooth motion driver**: Pass the absolute path to this skill's bundled `scripts/demo-driver.mjs` (or resolve it alongside `SKILL.md`) so the subagent uses `installDemoCursor` + `createDemoDriver` for every pointer movement, click, hover, typing, and scroll.
   - **Natural duration (`15–60s`, hard cap `<= 60s`)**: Let the video finish naturally based on the actual highlights (cap at `<= 60s` unless the user explicitly asks for longer). **Do NOT pad with dead pauses to stretch a short flow to 30s!**
   - **Pacing budget**: `0.6–1.0s` establishing frame → smooth cursor glides (`200–400ms`) + tight `200–350ms` rests after routine clicks → `0.8–1.2s` hold **only** on major state reveals and the final settled outcome.
3. **Viewport, theme, and sanitized data**: Default `1280x720` viewport, target light/dark theme, and synthetic/demo fixtures only (never real user records, tokens, or secrets).
4. **Isolated output path**: A directory **outside tracked repo files**, e.g. `/tmp/ui-demo-<ticketId>/` (or `$TMPDIR/ui-demo-<ticketId>/`), with expected final output path `/tmp/ui-demo-<ticketId>/demo.mp4` (or `.webm` fallback).
5. **Self-check & cleanup**: Verify keyframes before returning, stop any temporary server/xvfb started for recording, delete temporary recorder scripts/packages, and leave every repository worktree `git status` completely clean.

## 3. Recording Workflows (Headless Linux First-Class)

### A. Web UI (Primary — Headless Playwright + Bundled Blue Cursor Driver)

Works identically on headless Linux servers, macOS, and Windows.

**Mandatory rules for smooth, legible Web demos**:

1. **Single uninterrupted Node script**: Never record interactively across LLM tool calls. Complete server readiness, authentication, and data seeding before opening the recording context, then execute the full demo journey in one continuous script.
2. **Use the bundled `scripts/demo-driver.mjs`**: Always call `installDemoCursor(context)` before `context.newPage()` and drive interactions with `createDemoDriver(page)` (`driver.hover`, `driver.click`, `driver.fill`, `driver.scroll`, `driver.hold`). Do **NOT** use raw teleporting `page.click()` / `page.fill()` or long `page.waitForTimeout(1000)` stalls between routine clicks.
3. **Important ESM resolution rule**: Scripts placed in `/tmp/ui-demo-<ticketId>/` cannot use bare `import { chromium } from 'playwright'` because Node ESM ignores `NODE_PATH`. Always resolve Playwright by explicit path—checking the target repo's `node_modules` first (to reuse its already-cached Chromium version), then `/tmp/demo-recorder/node_modules`—and import `scripts/demo-driver.mjs` via `pathToFileURL(driverPath).href`:

```mjs
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const candidates = [
  process.env.REPO_DIR && join(process.env.REPO_DIR, 'node_modules', 'playwright'),
  '/tmp/demo-recorder/node_modules/playwright',
].filter(Boolean)
const pwPath = candidates.find(dir => existsSync(dir))
if (!pwPath)
  throw new Error('Playwright not found; install into /tmp/demo-recorder first')

// Resolve this skill's bundled scripts/demo-driver.mjs (pass via DEMO_DRIVER_PATH from the skill directory)
const driverPath = process.env.DEMO_DRIVER_PATH
if (!driverPath || !existsSync(driverPath))
  throw new Error('Set DEMO_DRIVER_PATH to the ui-demo-video skill scripts/demo-driver.mjs')
const { installDemoCursor, createDemoDriver } = await import(pathToFileURL(driverPath).href)

const { chromium } = require(pwPath)
// Add args: ['--no-sandbox'] as a fallback only if launching as root fails in restricted containers
const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: '/tmp/ui-demo-<ticketId>/raw', size: { width: 1280, height: 720 } },
})
await installDemoCursor(context)

const page = await context.newPage()
const driver = createDemoDriver(page)
await page.goto(targetUrl, { waitUntil: 'networkidle' })

// Establishing frame (0.6-1.0s), then smooth glides (200-400ms) + tight rests (200-350ms)
await driver.hold(800)
await driver.hover(page.getByRole('button', { name: 'Filters' }))
await driver.click(page.getByRole('button', { name: 'Filters' }))
await driver.fill(page.getByPlaceholder('Search'), 'priority:high')
await driver.scroll(320)
await driver.click(page.getByRole('button', { name: 'Apply' }), { pauseMs: 300 })
// Purposeful hold (0.8-1.2s) ONLY on major state reveals and final settled outcome
await driver.hold(1000)

// Capture 2-3 checkpoint screenshots (start / mid / end) for visual inspection
const video = page.video()
await page.close()
await context.close() // Required: Playwright flushes the video file only after context.close()
const rawWebmPath = await video.path()
await browser.close()
```

**Transcode `.webm` to `.mp4` (Loose Format Policy)**:

Resolve `FFMPEG` explicitly (do **NOT** use Playwright's bundled `~/.cache/ms-playwright/ffmpeg-*`, which lacks `libx264` and fails MP4 muxing):

```bash
FFMPEG="$(command -v ffmpeg || echo /tmp/demo-recorder/node_modules/ffmpeg-static/ffmpeg)"
if [ -x "$FFMPEG" ]; then
  "$FFMPEG" -y -i "$RAW_WEBM" \
    -c:v libx264 -pix_fmt yuv420p -movflags +faststart \
    -preset fast -crf 24 -vf "scale='trunc(min(1280,iw)/2)*2':-2" \
    /tmp/ui-demo-<ticketId>/demo.mp4
else
  cp "$RAW_WEBM" /tmp/ui-demo-<ticketId>/demo.webm
fi
```

If `ffmpeg` is unavailable and cannot be installed, **keep the native `.webm` file directly**. Never fail recording solely because MP4 transcoding is unavailable.

### B. Desktop / Electron / GUI Apps on Headless Linux

- **Electron**: Prefer Playwright `_electron.launch(...)` with `recordVideo`, or run under `xvfb-run`.
- **General X11 GUI apps**: Launch the app under a virtual framebuffer and capture with `"$FFMPEG" -f x11grab`:

```bash
FFMPEG="$(command -v ffmpeg || echo /tmp/demo-recorder/node_modules/ffmpeg-static/ffmpeg)"
FFMPEG="$FFMPEG" xvfb-run -a --server-args="-screen 0 1280x720x24" sh -c '
  <start-app> &
  APP_PID=$!
  sleep 2
  "$FFMPEG" -y -f x11grab -video_size 1280x720 -framerate 24 -i "$DISPLAY" \
    -c:v libx264 -pix_fmt yuv420p -movflags +faststart -t 60 \
    /tmp/ui-demo-<ticketId>/demo.mp4 &
  FF_PID=$!
  <drive-demo-interactions>
  kill -INT "$FF_PID"
  wait "$FF_PID" || true
  kill "$APP_PID" 2>/dev/null || true
'
```

Always stop `ffmpeg` cleanly with `SIGINT` (not `SIGKILL`) so the MP4 `moov` atom is written, and use `wait "$FF_PID" || true` (clean `SIGINT` exits `ffmpeg` with code `255`, which would otherwise abort cleanup under `set -e`).

## 4. Environment Probe & Proactive Isolated Dependency Installation

Probe existing tools first to avoid unnecessary downloads:

1. **Playwright + Chromium**: Check `<repo>/node_modules/playwright` first. Only if absent (or its browser binary is missing) install into `/tmp/demo-recorder`:

```bash
mkdir -p /tmp/demo-recorder
npm --prefix /tmp/demo-recorder install --no-audit --no-fund playwright
/tmp/demo-recorder/node_modules/.bin/playwright install chromium
```

On Linux, if Chromium fails to launch due to missing shared libraries and permissions allow:

```bash
/tmp/demo-recorder/node_modules/.bin/playwright install-deps chromium
```

2. **ffmpeg**: Check `command -v ffmpeg` first. Do **NOT** pick `~/.cache/ms-playwright/ffmpeg-*` (no `libx264`). If missing, install `ffmpeg-static` into `/tmp/demo-recorder` and verify the binary was downloaded (`ignore-scripts` / strict `allowScripts` can skip `ffmpeg-static`'s postinstall script):

```bash
mkdir -p /tmp/demo-recorder
npm --prefix /tmp/demo-recorder install --no-audit --no-fund ffmpeg-static
FFMPEG=/tmp/demo-recorder/node_modules/ffmpeg-static/ffmpeg
[ -x "$FFMPEG" ] || echo "ffmpeg-static binary missing; try system pkg manager or keep .webm"
```

Alternatively, install via system package manager when permitted (`apt-get update && apt-get install -y ffmpeg` / `apk add ffmpeg` / `dnf install -y ffmpeg` / `brew install ffmpeg`).

3. **xvfb** (only needed for non-Playwright X11 GUI apps on headless Linux):
   Check `command -v xvfb-run`; if missing and permitted, install `xvfb` (`apt-get update && apt-get install -y xvfb` / `apk add xvfb-run` / `dnf install -y xorg-x11-server-Xvfb`).

**Hard rule**: NEVER modify the target repository's `package.json`, lockfiles, `node_modules`, or git working tree.

## 5. Quality Self-Check

Before accepting the recorded file:

1. Verify the file exists, is non-empty, and is within size limits (`<= 100 MB` server limit; aim for `< 20 MB` for fast playback and IM attachment delivery). If `"$FFMPEG"` is executable, inspect stream metadata without assuming `ffprobe` is installed:

```bash
"$FFMPEG" -i "$VIDEO" 2>&1 | grep -E "Duration:|Video:" || true
```

Check that the recorded `Duration:` finishes naturally for the change (typically **15–60s**, hard cap `<= 60s` unless longer was explicitly requested — neither an unreadable 1–2s flash nor artificially padded or bloated `> 60s`). Also check motion continuity for unintended multi-second dead freezes during active steps:

```bash
"$FFMPEG" -i "$VIDEO" -vf "freezedetect=n=0.0001:d=1.5" -f null - 2>&1 | grep -E "freeze_start|freeze_duration" || true
```

2. Inspect **2-3 keyframes** (start, middle, end) with the image reading tool — either screenshots captured during the Playwright flow or frames extracted via `"$FFMPEG"`:

```bash
"$FFMPEG" -y -ss 1 -i "$VIDEO" -frames:v 1 /tmp/ui-demo-<ticketId>/kf-start.png
"$FFMPEG" -y -sseof -1 -i "$VIDEO" -frames:v 1 /tmp/ui-demo-<ticketId>/kf-end.png
```

3. Confirm the video shows:
   - The **blue cursor arrow + soft blue highlight halo** clearly visible and accurately aligned with target UI elements (without obscuring labels or snapping back to `(0, 0)`), and smooth continuous motion without awkward multi-second dead freezes.
   - **No** blank page, infinite loading spinner, error boundary / 404 / 500 screen, broken layout, or private data / credentials. If any issue is found, fix the script and re-record.

## 6. Cleanup

- Terminate every temporary dev server, preview server, `xvfb`, or helper process started for recording and verify it exited.
- Remove temporary raw captures, keyframes, and recorder scripts/dirs (`/tmp/demo-recorder` or per-ticket scratch files) while keeping the final video file at `/tmp/ui-demo-<ticketId>/demo.mp4` (or `.webm`) until `report(state: "ready")` completes.
- Confirm `git status` in every repository worktree shows zero untracked video or temp files.

## 7. Delivery

Pass the final video path in `report(state: "ready")` under `deliverables.artifacts`:

```json
{
  "title": "交互演示视频（简短说明）",
  "kind": "video",
  "pathOrUrl": "/tmp/ui-demo-<ticketId>/demo.mp4"
}
```

- Supermesh copies and persists video artifacts up to **100 MB**, serves them with HTTP Range streaming, renders an inline `<video>` player on the Web Result Page, and forwards them as file/video attachments in Feishu, QQ, and WeChat (automatically falling back to the result page link if a platform's upload cap is exceeded).
- For GitHub PRs, you may also attach the video with `gh pr create --attach <video>` and embed `![](<video>)` in the PR body alongside Before/After screenshots.

## 8. Graceful Degradation (Soft Constraint)

Recording a UI demo video is a **soft enhancement** and must never block delivery:

- If dependencies genuinely cannot be installed (e.g., offline sandbox, blocked network, missing OS libraries without root permission) or the target app cannot be booted/recorded in the current environment, **do NOT block `report(state: "ready")`**.
- Fall back to Before/After static screenshots (when available) and state the recording limitation clearly and honestly in the delivery summary.
