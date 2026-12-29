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
  - `src/components/**` — guided chapter player, code panel, transcript, home, contents, labs shell
  - `src/lib/highlight.ts` — local syntax tokenizer (no external highlighter/CDN)
  - `src/labs/**` — interactive simulators (`labs/registry.tsx`, `labs.css`)
  - `src/hooks/**`, `src/styles.css`, `src/chapter.css` — shell, routing, progress, tokens and layout
  - `tests/**`, `playwright.config.ts`, `scripts/check-content.mjs` — quality gates
- **Content rules:**
  - Every section needs a transcript and either an animated `code` timeline or a `demo`. Every step's `at` trigger
    must appear in its transcript in reading order; run `npm run check:content` after any content edit.
  - Use the edit helpers (`set`, `after`, `before`, `drop`, `append`, `prepend`) instead of duplicating whole snapshots.
  - Chapters are authored in `src/content/chapters/*.ts` and imported in `src/content/index.ts`; checkpoints and
    embedded lab sections are appended automatically by `chapterSpecsToCompiled` (`labId` + `src/content/labs-meta.ts`).
  - Keep all 16 chapters across 3 levels, all 16 checkpoints and all 7 labs working. Each lab must stay embedded in its
    host chapter section (`lab-<labId>`) and on `#/labs/<labId>`.
  - **No audio, TTS, voiceover files or fake voiceover placeholders.** Timing is derived deterministically from transcripts.
  - **No Three.js / R3F / Drei or other 3D engine.** Stages are animated code + 2D/SVG/interactive demos.
  - No runtime CDN fetches; fonts are local (`src/assets/fonts`, OpenMono + Inter) and syntax highlighting is local.
  - Default accent is `#4F8BFF`; keep hash routes (`#/`, `#/lesson/<id>/<section>`, `#/labs/<id>`) for GitHub Pages.
- **Tests:** Playwright smoke suite covers desktop `1440x1000` and mobile `390x844`. Locally, if Playwright's browser
  is not installed: `PLAYWRIGHT_CHROMIUM_PATH=/run/current-system/sw/bin/chromium npm run test:e2e`.
  Do not reuse an arbitrary preview server — the config uses port 4319 with `reuseExistingServer: false` because other
  books may be serving on common ports.
- Do not commit `node_modules/`, `dist/`, `.worktrees/`, `test-results/`, `playwright-report/`, or local caches.
