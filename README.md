# Interactive Go Study Book

**Live:** https://abeb021.github.io/interactive-go/ — also linked from https://abeb.tech/study/go/.

A browser-based study book for Go, rebuilt around a guided chapter player: short transcript sections scroll on the left while real Go code morphs step by step on the right. Steps fire as the reading cursor reaches trigger words in the transcript, on a deterministic pseudo-timeline derived from word counts. There is **no audio, voiceover or speech synthesis** — playback is a quiet reading timer you can pause, scrub or step by hand.

Built with Vite + React + TypeScript. No backend, no account, no runtime CDN or font fetch — progress is stored locally in the browser.

## What is inside

- **16 chapters across 3 levels** — 86 animated-code sections, 8 embedded lab sections and 16 checkpoints (**110 guided sections**, **512 code steps**)
  - `L1 Foundations` — toolchain and modules, types and methods, slices/arrays/maps, interfaces, errors, defer/panic/recover
  - `L2 Concurrency & Runtime` — GMP scheduler, channels, mutexes/atomics/races, context, memory/escape analysis/GC, patterns
  - `L3 Production` — testing/fuzzing/benchmarks, production HTTP services, goroutine leaks and pitfalls, static builds and deployment
- **Guided chapter player**
  - Split-screen layout: continuous scrollable prose on the left, synchronized code/demo stage on the right (stacked stage-over-prose on mobile).
  - Transcript renderer with word-level upcoming / active / past highlighting.
  - Animated code panel: line-level edits with diff-based line identity, FLIP movement, focus dimming, blinking cursor, inline status annotation, local syntax highlighting (Go, shell, Dockerfile, plain text), copy snapshot.
  - Transport with play/pause, previous/next section, restart, animation step back/forward, playback speed, timeline scrubber with step ticks, and time display.
  - Outline drawer with visited markers, embedded-lab/checkpoint badges, and previous/next chapter links.
  - Keyboard-first controls (below) and a `?` shortcut sheet: `←`/`→` iterate the block's animation steps, `↑`/`↓` change block.
  - Progress persistence: per-chapter visited sections, resume position, quiz choice, completion, last chapter. Cover shows chapter progress + Continue.
  - Respects `prefers-reduced-motion`: autoplay timers are disabled and all transitions are instant; manual stepping and scrubbing still work.
- **7 interactive labs**, each embedded in its chapter as an interactive section and also available standalone:
  - Slice Lab — header (ptr/len/cap), backing arrays, append growth, aliasing and copy
  - Defer & Panic Lab — line-by-line execution, defer LIFO stack, named returns, panic/recover
  - GMP Scheduler Lab — goroutines, Ps, Ms, local/global queues, work stealing, syscalls
  - Channel Lab — buffered/unbuffered send/receive blocking, close, drain and deadlock states
  - Race & Mutex Lab — unsynchronized lost updates, mutex serialization, atomics and race detector
  - Context Lab — cancellation tree, deadlines, propagation and goroutine leaks
  - Escape & GC Lab — stack vs heap escapes, allocation, mark/sweep GC and GOGC (also revisited in the pitfalls chapter)
- **Checkpoints** at the end of every chapter: one question with immediate feedback, an explanation, and automatic chapter completion.

## Keyboard controls

| Key | Action |
| --- | --- |
| `Space` | Play / pause the reading timeline |
| `↓` / `J` | Next block (section) |
| `↑` / `K` | Previous block (section) |
| `→` | Next animation step inside the current block |
| `←` | Previous animation step inside the current block |
| `R` | Restart current section (and play) |
| `gg` / `Home` | First section |
| `G` / `End` | Last section (checkpoint) |
| `gh` | Back to the cover |
| `?` | Open the shortcut sheet |
| `Esc` | Close overlays |

Clicking a word in the active transcript seeks to that word. Dragging the timeline scrubs the section; clicking an inactive section jumps to it.

## Run locally

Requires Node 20+.

```bash
npm install
npm run dev            # http://localhost:5173
npm run check:content  # compile content, fail on bad triggers/edits/focus patterns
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

`npm test` runs `check:content` followed by the Playwright suite. The Playwright config starts preview on port **4319** with `reuseExistingServer: false` so it can never accidentally test another project's dev server.

Coverage:

- `tests/content.spec.ts` — content contract: no authoring issues, 16 chapters, section shape, every lab embedded, deterministic timeline, frame ordering.
- `tests/book.spec.ts` — cover navigation + Continue, accent persistence, syntax/code rendering, steps + focus + scrubbing, autoplay/pause/auto-advance, outline + keyboard shortcuts, embedded lab interactions, checkpoint completion and progress persistence, resume, viewport/overflow/console checks, reduced-motion behaviour.

## Routes

Hashes are used so the static build works from GitHub Pages or any subpath:

| Hash | Page |
| --- | --- |
| `#/` | Cover with chapters, progress and Continue |
| `#/lesson/<chapter-id>` | Chapter player (resumes at last visited section) |
| `#/lesson/<chapter-id>/<section-id>` | Deep link to a specific section (the active section is kept in sync) |
| `#/chapters/<chapter-id>` | Alias for `#/lesson/<chapter-id>` |
| `#/labs` | All labs |
| `#/labs/<lab-id>` | Full-page lab simulator (links back to its embedded chapter section) |

## Architecture

```
src/
  content/
    types.ts            Content + compiled data model
    dsl.ts              section(), chapter(), edit helpers (set/after/before/drop/append/prepend)
    timeline.ts         Deterministic pseudo-timing, trigger resolution, line edits, LCS frames, compileChapter
    levels.ts           Level metadata, chapter compilation (adds lab + checkpoint), issue collection
    labs-meta.ts        Lab metadata + embedded-lab transcripts (no React)
    chapters/           16 chapter definitions (transcript + code timeline per section)
    index.ts            CHAPTERS, CONTENT_ISSUES, bookStats, lookups
  components/
    ChapterPlayer.tsx   Split layout, playback loop, keyboard, outline, transport, shortcuts dialog
    CodePanel.tsx       Syntax-highlighted, morphing code with focus/cursor/annotation
    Transcript.tsx      Block/list/note renderer with per-word active progress
    CheckpointPanel.tsx Checkpoint quiz + completion
    Home.tsx            Cover: WaveField hero, progress, Continue, chapter list, labs, colophon
    ContentsSheet.tsx   Global contents modal
    Labs.tsx            Labs index + full-page lab wrapper
    Topbar.tsx, WaveField.tsx, RichText.tsx, PlateHead.tsx
  lib/highlight.ts      Local tokenizer (Go / shell / Dockerfile / text), no runtime deps
  labs/                 7 interactive simulators + labs.css (unchanged behaviour, styled)
  hooks/                useHashRoute, useProgress, useAccent
  chapter.css           Chapter player, code panel, transport, outline styles
  styles.css            Design tokens, shell, cover, labs pages, lab base helpers
  book.ts               Book identity (title, accent default #4F8BFF, storage keys)
scripts/check-content.mjs  Content validation CLI used by CI and authoring
tests/                  Playwright content + browser smoke suite
playwright.config.ts    Desktop 1440x1000 + mobile 390x844 projects, preview webserver
```

### How playback works

1. `compileTranscript` parses markdown-lite transcripts into blocks and word units, assigning each word a start/end time from its character count (plus code/bold weights) and punctuation/paragraph pauses. Total section duration is the end of the last word plus a short tail.
2. Each step has a trigger phrase (`at`). `resolveTrigger` finds it in the plain transcript in reading order (word-boundary matched, with sequential search so repeated words work). That word's start time becomes the frame time; step 1 is held for at least 300 ms, and steps are spaced by at least 120 ms so frames never collide.
3. `compileCode` applies line edits (`replace`, `insertAfter`, `insertBefore`, `remove`, `append`, `prepend`) to produce full snapshots. Lines are matched across frames with an LCS pass so unchanged lines keep stable ids; new lines get `changed` flags. Focus defaults to changed lines, `focus: 'all'` clears dimming, or explicit substrings pick lines. Cursors persist to the next frame when their line survives.
4. The player runs a `requestAnimationFrame` loop at the selected speed; the active frame is derived from time (`frameAt`), words derive their state from time, and reaching the section end auto-advances to the next section while playing. Manual step/scrub/section jumps update the same single time value, so code, cursor, transcript highlighting and timeline always agree.

## Writing content

Chapters live in `src/content/chapters/*.ts`. A section pairs a transcript with a code timeline or a demo (labs and checkpoints are appended automatically from `labId` and `checkpoint`).

```ts
import { after, append, chapter, section, set } from '../dsl';
import type { ChapterSpec } from '../types';

export const example: ChapterSpec = chapter(
  'go-xx-example',
  {
    order: 17,
    level: 'production',
    concept: 'Example',
    title: 'Example chapter',
    subtitle: 'One line for the cover and chapter intro.',
    minutes: 8,
    objectives: ['What the reader can do afterwards.'],
    // labId: 'slice', // optional: embeds LAB_META entry for this chapter before the checkpoint
    checkpoint: { question: '…', options: ['A', 'B'], answer: 0, explanation: '…' },
  },
  [
    section('some-section', {
      title: 'Section title',
      kicker: 'Short label',
      transcript: `
First paragraph. When the reader reaches a word like **append**, the code on the right changes.

- Bullet lines become a styled list
- **bold**, *italic* and \`inline code\` are supported

> Lines starting with "> " render as an under-the-hood note.
      `,
      code: {
        label: 'example.go',
        initial: `
s := make([]int, 0, 2)
s = append(s, 1)
        `,
        steps: [
          {
            at: 'append',              // trigger phrase in the transcript, in reading order
            edit: [after('s = append(s, 1)', 's = append(s, 2) // fills capacity')],
            note: 'Annotation shown under the code while this frame is active.',
            tone: 'ok',                // info | ok | warn | err
            cursor: 'fills capacity',
          },
          {
            at: 'capacity',
            edit: [set('s = append(s, 2)', 's = append(s, 2, 3) // grows: new backing array')],
            focus: 'all',              // or ['substring'] / omit to spotlight changed lines
            tone: 'warn',
            note: 'len == cap, so append reallocates.',
          },
        ],
      },
    }),
  ],
);
```

Content rules:

- **Every step trigger must exist in the transcript, in reading order.** `npm run check:content` fails on a missing/out-of-order trigger, a failed edit match, an unmatched focus/cursor pattern, duplicate ids, empty transcripts, invalid checkpoint answers, or sections without code/demo. It also checks each chapter has at least 5 sections, at least 3 animated-code sections, exactly one checkpoint and the expected lab section when `labId` is set.
- **Edit helpers**: `set(find, replacement)` replaces the first line containing `find`; `after`/`before` insert at the anchor's indentation when lines have no leading whitespace; `drop(find)` removes; `append`/`prepend` add at the ends. Write deeper indentation explicitly (leading whitespace is preserved verbatim). Lines must not contain embedded newlines.
- **Transcripts** are markdown-lite: paragraphs separated by blank lines, `- ` bullets, `> ` notes, inline `` `code` ``, `**bold**`, `*italic*`. Triggers are matched against the plain text (markup stripped), case-insensitively, on word boundaries.
- **Labs** are React simulators in `src/labs/` registered in `src/labs/registry.tsx`; their metadata + embedded transcript live in `src/content/labs-meta.ts` with `chapterId`. A chapter embeds a lab through `labId`; the lab section id is `lab-<labId>`. `memory` is intentionally embedded in both `go-11-memory` and `go-15-pitfalls`.
- **No audio/TTS/voiceover** files or placeholders. Timing is deterministic pseudo-timing from transcripts.
- **No 3D libraries** (`three`, `@react-three/*`, `drei`) and no runtime CDN/font fetches; syntax highlighting is local (`src/lib/highlight.ts`) and fonts are bundled locally (OpenMono + Inter).

## Design

Near-black surfaces (`#0c0c0c` / `#0a0a0a` stage), `#fafafa` ink, hairline rules, square edges, 11px OpenMono annotations, Inter prose, and a switchable accent defaulting to `#4F8BFF`. The cover reuses the WaveField canvas behind a terminal prompt and the Go wordmark. Chapter pages are full-viewport split screens with an internal prose scroller, a scrolling stage and a fixed transport; mobile stacks the stage above the prose with a compact transport. Focus-visible outlines, semantic landmarks, labels on icon buttons and reduced-motion support are included.

## Deploy

`.github/workflows/deploy.yml` runs on pushes to `main`, pull requests and manual dispatch. The `verify` job runs `npm ci`, `npm run check:content`, `npm run typecheck`, `npm run build`, installs Playwright Chromium and runs `npm run test:e2e`; it then uploads `dist/` as the Pages artifact. The `deploy` job publishes to GitHub Pages only from `main` after `verify` passes. The portfolio Study Books landing page links here via `https://abeb.tech/study/go/`.
