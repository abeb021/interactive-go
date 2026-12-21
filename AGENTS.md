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
- **Before merging:** run `npm run typecheck` and `npm run build`; resolve overlaps in `src/styles.css`,
  `src/data/index.ts`, registries or shared components in the merge commit.
- **Ownership boundaries:** `src/data/**` (content), `src/visuals/**` (step diagrams),
  `src/labs/**` (simulators), `src/components/**` + `src/hooks/**` + `src/styles.css` (shell).
- Do not commit `node_modules/`, `dist/`, `.worktrees/`, or local caches.
