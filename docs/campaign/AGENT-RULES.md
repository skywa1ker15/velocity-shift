# Rules for every specialist agent working on the campaign

VELOCITY: SHIFT is a browser first-person movement game: TypeScript, three.js 0.187, Rapier KCC, React 19 + zustand, Vite, Vitest, Playwright (software rendering). It is being expanded into a six-chapter, sixty-level campaign. Several specialist agents work at the same time, each in its own git worktree. An integrator merges, runs the full test suite and deploys. You are one specialist.

## Read these first, and little else

1. Your task's named design documents in `docs/campaign/` (01 story, 02 environments, 03 levels, 04 weapons, 05 economy, 06 shop, 07 enemies, 08 architecture). They are the approved design and the source of truth.
2. `src/campaign/contract.ts` — the shared types (zones, fights, goals, enemy state, events, level results).
3. `src/core/presentation.ts` — the presentation bus and the layer entry points (how views and effects attach without editing `Game.ts`).
4. The files your task names. Search for specifics; do not survey the whole codebase.

## Workspace

- The integrator's checkout is `/home/claude/velocity-shift`. Never touch it: no edits, no branch switches, no stash.
- Create your worktree with the command in your task, run `npm ci` in it, and work only there. Never touch another agent's worktree.

## Ownership

- Edit only the files your task lists as yours, plus new files in your own folders.
- If you truly need a change in someone else's file, make it minimal and additive, mark it `// <your-area>:`, and list it in your report.
- The contract is additive only. Add what you need (marked the same way) and report it. Never rename or remove.
- Things another agent provides are missing or null in your worktree. Code against the contract and handle their absence; say in your report what the integrator must connect.

## Project rules (from the project owner, mandatory)

- **The existing game must not change.** The nine courses and the gym (the "Trials"), their movement physics, checkpoints, medal times, records, ghosts, sword behaviour, power-ups, graphics and comfort settings stay exactly as they are. Existing tests are the proof: never weaken or delete one to make your work pass. Courses have no `campaign` block on their level data; nothing you add may run for them.
- **Deterministic simulation.** No `Math.random`, no wall-clock time in simulation, level or geometry code. Use the seeded generators that exist. Presentation should use fixed sequences too.
- **One play mode.** Never add a second mode ("Pure" was removed and must not return).
- **No flicker.** Nothing strobes or re-rolls per frame (`tests/unit/no-flicker.test.ts`). Respect comfort settings (Reduce Motion, motion intensity).
- **Performance.** Smooth on a modest laptop: pool and reuse, cap counts, no per-frame allocation in hot paths, dispose on level clear.
- **Original work only.** No characters, names, logos or assets from any existing property. Everything is built in code in the game's cel-shaded, inked style; no external model, texture or audio files.
- **No placeholders presented as finished.** If something is not done, say so; do not ship a stub that looks complete.
- **Honesty.** Never claim something works because it compiles, never fabricate results, never claim a person played it. Report separately what you implemented, what you tested, and what you saw in captures.

## Testing (keep it lean)

- While working: `npx tsc --noEmit -p .`, `npx eslint <your files>`, targeted `npx vitest run <file>`.
- Write unit or simulation tests for your logic, and where your work is visible, one small browser test `tests/e2e/<area>.spec.ts` (`tests/e2e/presentation.spec.ts` shows how to boot the game and use the `__vs` debug hooks).
- Before committing, once: `npm run typecheck`, `npm run lint`, `npx prettier --check src tests`, `npm test` (about 4 minutes), `npm run build`, and your own browser test.
- Do NOT run the full browser suite (`npm run test:e2e`); the integrator runs it.
- Playwright port: 4173 is the integrator's. Use the port in your task. Copy `playwright.config.ts` to `/tmp/pw-<area>.config.ts`; in the copy set `baseURL`, the webServer `command` (`npx vite preview --port <PORT> --strictPort`), `url`, `cwd` (your worktree) and `testDir` (absolute path to your worktree's `tests/e2e`). If the copy cannot resolve `@playwright/test`, import it by absolute path from your worktree's `node_modules`. Never commit a changed port.
- For anything visible, take captures from the real game with Playwright into `/home/claude/captures/<area>/`, look at them yourself, and fix what looks wrong.

## Git

- Commit on your own branch when the work is complete and the checks pass, and also commit work in progress at sensible points (prefix the message "WIP:") so an interruption loses little. Do NOT push, merge or deploy.
- End every commit message with exactly:
  ```
  Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01TRLUXqoY39y2gSHZRp25Bz
  ```

## Final report (70 lines at most)

1. Branch and final commit hash.
2. What you built, by system.
3. Every edit outside your own files, and every contract addition, with the reason.
4. What the integrator or other agents must do to connect to your work (exact function and type names).
5. Commands run and their results; capture paths and what you saw.
6. Performance numbers where relevant.
7. What is not done, and known problems. Be plain.
