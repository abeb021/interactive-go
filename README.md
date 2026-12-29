# Interactive Go Study Book

**Live:** https://abeb021.github.io/interactive-go/ — also linked from https://abeb.tech/study/go/.

A quiet, terminal-style study book for Go. Short transcript blocks scroll on the left while real Go code morphs on the right. Steps fire as the reading cursor reaches key words on a deterministic timer derived from word counts. There is **no audio, voiceover or speech synthesis** — playback is a silent reading timer you can pause, scrub or step by hand.

Built with Vite + React + TypeScript. No backend, no account, no runtime CDN or font fetch — progress is saved locally in the browser.

## What is inside

- **16 chapters across 3 levels** — **86 animated-code sections**, **8 embedded lab sections** and **16 checkpoints** (**110 guided sections**, **281 code steps**)
  - `L1 Foundations` — toolchain and modules, types and methods, slices/arrays/maps, interfaces, errors, defer/panic/recover
  - `L2 Concurrency & Runtime` — GMP scheduler, channels, mutexes/atomics/races, context, memory/escape analysis/GC, patterns
  - `L3 Production` — testing/fuzzing/benchmarks, production HTTP services, goroutine leaks and pitfalls, static builds and deployment
- **Tiny prose**: transcripts average **32 words** (max 44, hard cap 70), one idea per section, no bullet dumps or “under the hood” notes. Every code animation has **2–4 steps** (max 4).
- **Guided chapter player**
  - Near-fullscreen black split: scrollable mono prose left, centered code or interactive demo right; stacked stage-over-prose on mobile.
  - Word-level upcoming / active / past highlighting with smooth transitions and a soft active-word glow while playing.
  - Code panel with local syntax highlighting, LCS line identity, FLIP movement, dimming/focus, blinking cursor, inline status annotation and copy snapshot.
  - Slim bottom transport: scrubber line, restart, play/pause, previous/next animation step, previous/next block, counter.
  - Outline drawer (opened from the chapter title or list icon), keyboard shortcut sheet (`?`), word-click seek, click-section jump.
  - Progress persistence: visited sections, resume position, quiz choice, completion, last chapter. The cover shows progress rings and Continue.
  - `prefers-reduced-motion`: no autoplay timers, no ambient/celebration motion, instant transitions; manual stepping and scrubbing still work.
  - Completion celebration: blue ring flash and drifting squares at the checkpoint (no audio; skipped for reduced motion).
- **7 interactive labs**, each embedded in its chapter as a practice section and also available standalone:
  - Slice Lab, Defer & Panic Lab, GMP Scheduler Lab, Channel Lab, Race & Mutex Lab, Context Lab, Escape & GC Lab (revisited in the pitfalls chapter).
- **Checkpoints** close every chapter with one question, immediate feedback, an explanation and automatic completion.

## Keyboard controls

| Key | Action |
| --- | --- |
| `Space` | Play / pause the reading timer |
| `↓` / `J` | Next block (section) |
| `↑` / `K` | Previous block (section) |
| `→` | Next animation step inside the current block |
| `←` | Previous animation step inside the current block |
| `R` | Restart current block (and play) |
| `gg` / `Home` | First block |
| `G` / `End` | Last block (checkpoint) |
| `gh` | Back to the cover |
| `?` | Open the shortcut sheet |
| `Esc` | Close overlays |

`Alt` + arrows still step as an extra alias. Clicking a word in the active transcript seeks to it; dragging the scrubber line seeks; clicking an inactive section jumps to it.

## Run locally

Requires Node 20+.

```bash
npm install
npm run dev            # http://localhost:5173
npm run check:content  # compile content; enforce prose/step limits and trigger validity
npm run typecheck
npm run build
npm run preview
```

### Tests

The repo-local Playwright suite runs against the production build (`vite preview`) at desktop `1440x1000` and mobile `390x844`:

```bash
npm run build
npm run test:e2e       # playwright test
# If Playwright's bundled Chromium is not installed, point at a local browser:
PLAYWRIGHT_CHROMIUM_PATH=/run/current-system/sw/bin/chromium npm run test:e2e
```

`npm test` runs `check:content` followed by Playwright. The config starts preview on port **4319** with `reuseExistingServer: false`, so it can never test another project's server.

- `tests/content.spec.ts` — content contract: zero authoring issues, 16 chapters/110 sections, prose length limits (8–70 words, average ≤ 45), plain paragraphs only, 1–4 steps per animated section, all 7 labs embedded, deterministic timeline.
- `tests/book.spec.ts` — minimal cover and Continue, syntax/code rendering, steps/focus/scrubbing, autoplay/pause/auto-advance, outline + keyboard mapping (`←/→` step, `↑/↓` block), embedded lab interactions, checkpoint completion + celebration + persistence, resume, viewport/overflow/console checks, reduced motion.

## Routes

Hashes keep the static build working from GitHub Pages or any subpath:

| Hash | Page |
| --- | --- |
| `#/` | Cover: badge, chapter list with progress rings and Continue |
| `#/lesson/<chapter-id>` | Chapter player (resumes at the last visited block) |
| `#/lesson/<chapter-id>/<section-id>` | Deep link to a block (kept in sync while navigating) |
| `#/chapters/<chapter-id>` | Alias for `#/lesson/<chapter-id>` |
| `#/labs` | All labs |
| `#/labs/<lab-id>` | Full-page lab simulator with a link back to its embedded block |

## Architecture

```
src/
  content/
    types.ts            Content + compiled data model
    dsl.ts              section(), chapter(), edit helpers (set/after/before/drop/append/prepend)
    timeline.ts         Deterministic pseudo-timing, trigger resolution, line edits, LCS frames, compileChapter
    levels.ts           Level metadata, chapter compilation (adds lab + checkpoint), issue collection
    labs-meta.ts        Lab metadata + short embedded-lab transcripts (no React)
    chapters/           16 chapter definitions (short transcript + 2-4 step code timeline)
    index.ts            CHAPTERS, CONTENT_ISSUES, bookStats, lookups
  components/
    ChapterPlayer.tsx   Split layout, reading loop, keyboard, slim transport, outline, shortcuts
    CodePanel.tsx       Centered morphing code: tokens, focus, cursor, FLIP, annotation
    Transcript.tsx      Word-state prose renderer
    CheckpointPanel.tsx Checkpoint quiz, celebration trigger
    Home.tsx            Cover column: dot grid, Go badge, chapter rows with progress rings, Continue
    Labs.tsx            Minimal labs index + full-page lab wrapper
    Topbar.tsx          Cover/labs top bar (Go, Chapters, Labs, GitHub)
    DotGrid.tsx         Ambient/click ripple dot grid (2D canvas)
    GoBadge.tsx         Rotating word-ring + pulsing core
    Celebration.tsx     Ring flash + drifting squares portal
    icons.tsx           Tiny inline SVG icon set
    RichText.tsx        Inline code/bold/italic rendering for checkpoints
  lib/highlight.ts      Local tokenizer (Go / shell / Dockerfile / text), no runtime deps
  labs/                 7 interactive simulators + labs.css + labs-base.css
  hooks/                useHashRoute, useProgress
  assets/fonts/         Commit Mono (variable) + its MIT license text
  chapter.css           Chapter split, prose words, code panel, transport, overlays
  styles.css            Tokens, shell, cover, labs pages, celebration
scripts/check-content.mjs  Content validation CLI used by CI and authoring
tests/                  Playwright content + browser smoke suite
playwright.config.ts    Desktop 1440x1000 + mobile 390x844 projects, preview webserver
```

### Playback model

1. `compileTranscript` turns the markdown-lite transcript into blocks and word units. Each word gets a start/end time from its character count plus punctuation and paragraph pauses; total duration is the last word end plus a short tail.
2. Each step has a trigger phrase (`at`) resolved in reading order against the plain transcript. That word's start time becomes the frame time; step 1 is held ≥ 300 ms and steps are spaced ≥ 120 ms so frames never collide.
3. `compileCode` applies line edits (`replace`, `insertAfter`, `insertBefore`, `remove`, `append`, `prepend`) to build snapshots. Lines are matched across frames with LCS so unchanged lines keep stable ids; focus defaults to changed lines, `focus: 'all'` clears dimming or explicit substrings pick lines; cursors persist while their line survives.
4. A `requestAnimationFrame` loop advances the single time value; words, active frame, cursor and scrubber all derive from it. Reaching the end of a block auto-advances to the next while playing. `prefers-reduced-motion` disables the timer and all decorative motion.

### Writing content

Chapters live in `src/content/chapters/*.ts`. A section is a short transcript plus a code timeline; labs and checkpoints are appended automatically from `labId` and `checkpoint`.

```ts
section('some-section', {
  title: 'Section title',
  transcript: `
A slice is a three-word header: pointer, \`len\`, and \`cap\`. \`append\` fills spare capacity until length catches capacity.
  `,
  code: {
    label: 'example.go',
    initial: `
s := make([]int, 0, 2)
s = append(s, 1)
    `,
    steps: [
      {
        at: 'append', // trigger phrase in the transcript, in reading order
        focus: ['s = append(s, 1)'],
        cursor: 'append',
        note: 'One sentence annotation shown under the code.',
      },
      {
        at: 'capacity',
        edit: [set('s = append(s, 1)', 's = append(s, 1, 2, 3) // len == cap: reallocates')],
        note: 'Two extra elements do not fit; append allocates.',
        tone: 'warn',
      },
    ],
  },
})
```

Content rules enforced by `npm run check:content` and `tests/content.spec.ts`:

- **Prose**: 8–70 words per transcript (target ~20–45; book average ≤ 45), plain paragraphs only — no bullets, no “under the hood” notes, no roadmap dumps.
- **Animation**: 1–4 steps per animated section (2–4 is typical). Every `at` trigger must exist in the transcript in reading order. Failed edit matches, unmatched focus/cursor patterns and timing collisions fail the check.
- **Editing helpers**: `set(find, replacement)` replaces the first line containing `find`; `after`/`before` insert at the anchor’s indentation when lines have no leading whitespace; `drop(find)` removes; `append`/`prepend` add at the ends. Lines must not contain embedded newlines.
- **Chapter shape**: ≥ 5 sections, ≥ 3 animated-code sections, exactly one checkpoint and the expected lab section when `labId` is set. Checkpoints and embedded lab sections (`lab-<labId>`) are appended by `chapterSpecsToCompiled`.
- **Labs**: React simulators in `src/labs/`, registered in `src/labs/registry.tsx`; metadata + short transcript in `src/content/labs-meta.ts` with `chapterId`. `memory` is intentionally embedded in both `go-11-memory` and `go-15-pitfalls`.
- **No audio/TTS/voiceover** files or placeholders. **No 3D libraries.** No runtime CDN/font fetches; syntax highlighting is local and fonts are bundled.

## Design

Pure black `#000` ground, warm off-white `#f1efe8` text, hairline `#222` borders, square edges, one mono typography system (Commit Mono, variable weights), and a single restrained accent — Go blue `#4F8BFF` — for syntax highlights, focus bars, progress rings and active states. The cover is a narrow centered column (~752px) with a dot-grid badge, one-line intro, chapter rows with progress rings and a Continue action. Chapter pages are near-fullscreen splits with minimal top bars, popover overlays, a slim bottom transport and generous negative space. No cards, gradients, shadows or color-swatch chrome.

**Font**: Commit Mono variable (`src/assets/fonts/commitmono-variable.woff2`) by Eigil Nikolajsen, MIT licensed. The license text is bundled at `src/assets/fonts/CommitMono-LICENSE.txt`.

## Deploy

`.github/workflows/deploy.yml` runs on pushes to `main`, pull requests and manual dispatch. The `verify` job runs `npm ci`, `npm run check:content`, `npm run typecheck`, `npm run build`, installs Playwright Chromium and runs `npm run test:e2e`, then uploads `dist/` as the Pages artifact. The `deploy` job publishes to GitHub Pages only from `main` after `verify` passes. The portfolio Study Books landing page links here via `https://abeb.tech/study/go/`.
