# Agent workflow — interactive-go

- **Baseline branch:** `main`. Keep it buildable at all times.
- **Parallel work uses branches + git worktrees.** Never let two agents edit the same checkout.
  ```bash
  git worktree add .worktrees/<topic> -b feat/<topic>
  # work inside .worktrees/<topic>, commit there
  ```
- **One topic per branch** (`feat/<topic>`, `fix/<topic>`, `docs/<topic>`). Keep commits scoped to owned paths.
- **Integrate with merge commits**, not fast-forwards:
  ```bash
  git checkout main
  git merge --no-ff feat/<topic>
  npm run build
  git push origin main
  git worktree remove .worktrees/<topic>
  ```
- **Before merging:** run `npm run check:content`, `npm run typecheck`, `npm run build`, and `npm run test:e2e`
  (after `npm run build`; Playwright serves `dist/` via `vite preview` on port 4319). Resolve overlaps in
  `src/styles.css`, `src/chapter.css`, `src/content/index.ts`, registries or shared components in the merge commit.
- **Ownership boundaries:**
  - `src/content/**` — chapter/section content, DSL (`dsl.ts`), pseudo-timing + compiler (`timeline.ts`), lab metadata
  - `src/components/**` — minimal shell: chapter player, code panel, transcript, cover, labs, DotGrid, GoBadge, Celebration
  - `src/lib/highlight.ts` — local syntax tokenizer (no external highlighter/CDN)
  - `src/labs/**` — interactive simulators (`registry.tsx`, `labs.css`, `labs-base.css`)
  - `src/hooks/**`, `src/styles.css`, `src/chapter.css` — routing, progress, tokens and layout
  - `src/assets/fonts/**` — Commit Mono variable font + `CommitMono-LICENSE.txt` (keep license/attribution intact)
  - `tests/**`, `playwright.config.ts`, `scripts/check-content.mjs` — quality gates
- **Design rules (Effect-style minimal):**
  - `#000` ground, `#f1efe8` text, `#222` hairlines, one mono system (Commit Mono), one restrained accent (`#4F8BFF`).
  - No hero WaveField/typewriter/KPI rows/color swatches/marketing copy, no cards, shadows, gradients, rounded panels,
    numbered pills or uppercase eyebrow clutter. Cover is a narrow centered column; chapter is a full-screen split.
  - Ambient motion: pulsing dot grid, rotating Go badge, word fades, FLIP code lines, stage fades, ring/flash celebration.
  - No audio, TTS, voiceover files or fake voiceover placeholders. No Three.js/R3F/Drei or WebGL; 2D canvas/SVG only.
  - Respect `prefers-reduced-motion`: no timers or decorative animations; manual stepping still works.
  - Keyboard mapping is fixed: `←`/`→` = animation step, `↑`/`↓` (and `j`/`k`) = block/section, `Space` play/pause,
    `r` restart, `gg`/`G`, `gh`, `?`, `Esc`.
- **Content rules:**
  - Every transcript is short conversational prose: 8–70 words (target 20–45, book average ≤ 45), plain paragraphs only —
    no bullets, no notes, no roadmap dumps.
  - Every animated section has 1–4 steps (2–4 typical). Each step's `at` trigger must appear in its transcript in
    reading order. Run `npm run check:content` after any content edit; it also fails on failed edits or unmatched
    focus/cursor patterns.
  - Use edit helpers (`set`, `after`, `before`, `drop`, `append`, `prepend`) rather than full snapshots.
  - Chapters live in `src/content/chapters/*.ts` and are imported in `src/content/index.ts`; checkpoints and embedded lab
    sections are appended by `chapterSpecsToCompiled` (`labId` + `src/content/labs-meta.ts`).
  - Keep all 16 chapters across 3 levels, all 16 checkpoints and all 7 labs working. Each lab stays embedded in its host
    chapter (`lab-<labId>`) and at `#/labs/<labId>`.
  - Default accent is `#4F8BFF`; keep hash routes (`#/`, `#/lesson/<id>/<section>`, `#/labs/<id>`) for GitHub Pages.
- **Tests:** Playwright smoke suite covers desktop `1440x1000` and mobile `390x844`. Locally, if Playwright's browser
  is not installed: `PLAYWRIGHT_CHROMIUM_PATH=/run/current-system/sw/bin/chromium npm run test:e2e`.
  Do not reuse an arbitrary preview server — the config uses port 4319 with `reuseExistingServer: false` because other
  books may be serving on common ports.
- Do not commit `node_modules/`, `dist/`, `.worktrees/`, `test-results/`, `playwright-report/`, or local caches.
