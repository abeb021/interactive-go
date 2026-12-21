# Interactive Go Study Book

**Live:** https://abeb021.github.io/interactive-go/ — also linked from https://abeb.tech/study/go/.

A browser-based study book for Go: concepts are split by **level** and **topic**, every lesson is a real 3D WebGL stage with a checkpoint, and the runtime internals have live simulators you can step through and break.

Built with Vite + React + TypeScript. No backend, no account — progress is stored locally in the browser.

## What is inside

- **16 lessons across 3 levels**
  - `L1 Foundations` — toolchain and modules, types and methods, slices/arrays/maps, interfaces, errors, defer/panic/recover
  - `L2 Concurrency & Runtime` — GMP scheduler, channels, sync and races, context, memory/escape analysis/GC, patterns
  - `L3 Production` — testing/fuzzing/benchmarks, production HTTP services, goroutine leaks and pitfalls, static builds and deployment
- **Real 3D WebGL stages for every lesson**: each scene is an isometric Three.js / React Three Fiber stage with extruded structs, stacks, heap objects, Ps/Ms and goroutines, floor grid, pedestal pads, lighting, shadows and animated packet paths. Drag to orbit, reset the view, and step through choreography that moves, reveals and highlights real objects as the explanation advances — plus keyboard arrows and scene scrubbing.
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
  visuals/      Three.js / R3F engine + 16 step-driven 3D scenes (VISUALS registry)
  labs/         interactive simulators (LABS registry)
  hooks/        hash routing, localStorage progress, accent
  styles.css    design tokens + layout + shared lab helpers
```

Routes use hashes (`#/`, `#/lesson/<id>`, `#/labs`, `#/labs/<id>`) so the static build works from GitHub Pages or any subpath.

## Deploy

This public repo deploys its own static build with GitHub Actions Pages (`.github/workflows/deploy.yml`) on every push to `main`. The portfolio's Study Books landing page links here via `https://abeb.tech/study/go/`.
