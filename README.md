# Interactive Go Study Book

A browser-based study book for Go: concepts are split by **level** and **topic**, every lesson is a short step-through diagram with a checkpoint, and the runtime internals have live simulators you can step through and break.

Built with Vite + React + TypeScript. No backend, no account — progress is stored locally in the browser.

## What is inside

- **16 lessons across 3 levels**
  - `L1 Foundations` — toolchain and modules, types and methods, slices/arrays/maps, interfaces, errors, defer/panic/recover
  - `L2 Concurrency & Runtime` — GMP scheduler, channels, sync and races, context, memory/escape analysis/GC, patterns
  - `L3 Production` — testing/fuzzing/benchmarks, production HTTP services, goroutine leaks and pitfalls, static builds and deployment
- **Step-through diagrams** for every lesson: prev/next/play/scrub, keyboard arrows, scene list, explanations, code samples with copy, key points and "under the hood" notes.
- **Checkpoints** after each lesson with immediate feedback and explanations; a correct answer marks the lesson complete.
- **7 interactive labs**
  - Slice Lab — header (ptr/len/cap), backing arrays, append growth, aliasing and copy
  - Defer & Panic Lab — line-by-line execution, defer LIFO stack, named returns, panic/recover
  - GMP Scheduler Lab — goroutines, Ps, Ms, local/global queues, work stealing, syscalls
  - Channel Lab — buffered/unbuffered send/receive blocking, close, drain and deadlock states
  - Race & Mutex Lab — unsynchronized lost updates, mutex serialization, atomics and race detector
  - Context Lab — cancellation tree, deadlines, propagation and goroutine leaks
  - Escape & GC Lab — stack vs heap escapes, allocation, mark/sweep GC and GOGC
- **Progress tracking** with per-level meters, resume and reset.
- **Filterable curriculum** by level and concept, a full-screen contents sheet, and accent colour swatches.

## Design

The visual system matches the author's portfolio specimen style: near-black `#0c0c0c` plates, `#fafafa` ink, hairline rules, 11px mono annotations, square edges, local OpenMono + Inter fonts, and a switchable accent (default `#4F8BFF`). It supports keyboard navigation, focus-visible outlines, semantic landmarks, reduced-motion preferences and mobile layouts.

## Run locally

```bash
npm install
npm run dev
npm run build
npm run preview
```

## Structure

```
src/
  components/   shell: cover, contents, lesson player, labs pages
  data/         levels + lesson content (types in src/data/types.ts)
  visuals/      step-driven SVG diagrams (VISUALS registry)
  labs/         interactive simulators (LABS registry)
  hooks/        hash routing, localStorage progress, accent
  styles.css    design tokens + layout + shared lab helpers
```

Routes use hashes (`#/`, `#/lesson/<id>`, `#/labs`, `#/labs/<id>`) so the static build works from GitHub Pages or any subpath.

## Deploy

Pushing to `main` builds the site and deploys `dist/` to GitHub Pages via `.github/workflows/deploy.yml` (enable **Settings → Pages → Source: GitHub Actions**).
