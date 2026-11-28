# Integration guide

`main` is the stable, deployed game: every push to `main` deploys to production on Vercel. Feature branches never merge into `main` themselves; the lead integrates them one at a time.

## Before work starts: Task 0 (recommended)

`src/app/Game.ts` is the one file every specialist could touch. Before or alongside the other branches, the VFX specialist's first deliverable should be a **behaviour-preserving extraction**:

- Move the effect helpers and effect spawning out of Game.ts into `src/fx/GameFx.ts`. That covers `breakFx`, `burst`, `flames`, `shock`, `puffs`, `glints`, `slashFlames` and the effect lines in event handlers.
- Game.ts then calls `this.fx.onBreak(info)`, `this.fx.onPower(...)` and similar.
- No visual or timing change. All tests, including the effect browser tests, must pass unchanged.

The lead merges Task 0 first. After that, VFX work no longer touches Game.ts. Until it lands, region ownership (see BRANCH-OWNERSHIP.md) is the guard.

## What every specialist does before asking for integration

1. Fetch `main` and rebase your branch onto it (`git fetch origin && git rebase origin/main`). Resolve conflicts in your own files only.
2. Run `node scripts/check-ownership.mjs <your-branch>`. It must say "Ownership OK". List any lead-approval files with their approval.
3. Run `npm run typecheck && npm run lint && npx prettier --check src tests`.
4. Run `npm test` (all unit and simulation tests), then `npm run build` and `npm run test:e2e`. The browser suite takes about 15 minutes under software rendering.
5. If movement tuning or course geometry changed: `npm run gen:slots`, re-measure the reference times, and recalibrate medals for the courses affected (see LEVEL_AUTHORING.md). Say so in the report.
6. Write `docs/parallel-development/changes/<branch-with-dashes>.md` (template below), commit with a descriptive message, and push your branch only.
7. Tell the lead: "ready for integration", with the report path and commit hash.

## What the lead does for each branch

1. **Read the diff, not just the report.** Run `git log main..<branch>` and `git diff --stat main...<branch>`, then read every hunk in shared and lead-approval files.
2. **Run the ownership check.** Foreign files mean not ready until agreed. For Game.ts, check each hunk sits in the branch's region.
3. **Check for duplicates.** No second effect system, no second movement path, no parallel event bus, no copy of an existing helper.
4. **Merge in a scratch branch first.** `git checkout -b integrate/<name> main && git merge --no-ff <branch>`.
5. **Regenerate.** Run `npm run gen:slots` when movement or levels changed, and fix medal times if a reference run moved out of its gold band.
6. **Run the full gate:** typecheck, lint, prettier check, `npm test`, `npm run build`, `npm run test:e2e`, and `node scripts/check-ownership.mjs --coverage`.
7. **Look at it.** Load the affected courses in the browser at 1280×720 and 1920×1080. Check the console for errors. Compare against the previous production build.
8. **Merge.** Fast-forward `main` to the integration branch, tag it `integrated/<branch-name>-<yyyymmdd>`, and update `PROJECT-STATUS.md` and `CHANGELOG.md`.
9. **Push `main`.** Confirm the Vercel production deployment is READY and the site loads.
10. Ask the remaining specialists to rebase onto the new `main`.

A branch that fails any step goes back with the failing output. It is never "fixed quietly" by the lead.

## Merge order

| #   | Branch                        | Why this position                                                                    |
| --- | ----------------------------- | ------------------------------------------------------------------------------------ |
| 0   | VFX Task 0 (extraction only)  | removes the main source of conflicts in Game.ts                                      |
| 1   | `feature/player-movement`     | everything is measured on movement: reference runs, medals, slots, level feasibility |
| 2   | `feature/level-design`        | re-validated on the final movement; regenerates slots and medals once                |
| 3   | `feature/combat-destruction`  | defines the cut and break events and the data that effects and scoring consume       |
| 4   | `feature/vfx-animation`       | consumes movement, combat and level events as they finally are                       |
| 5   | `feature/environments-worlds` | visual identity on top of the final geometry and effects                             |
| 6   | `feature/ui-progression`      | presents whatever data the others produced; last to avoid re-plumbing the HUD        |

A branch that is ready earlier can go earlier **if it does not depend on a later one**. UI work on menus alone, for example, is independent. The lead decides.

## Conflict resolution

- **Conflict in your own file after a rebase:** resolve it yourself and re-run the gate.
- **Conflict in a shared file:** the lead resolves it, keeping both behaviours, and asks both owners to confirm.
- **Two branches need the same new capability:** the lead defines one interface (SHARED-INTERFACES.md), one owner implements it, and the other consumes it.
- **Generated files:** take `main`'s version, then regenerate.
- **Behavioural disagreement** (for example, movement makes a level gap impossible): the level-design owner adapts the course, or the movement owner adjusts tuning, as the lead decides. Never two half-fixes.

## Rollback

- **Production broke after a merge:** in Vercel, promote the previous production deployment (instant rollback, no rebuild). Then fix forward on a branch.
- **Undo a merge on `main`:** `git revert -m 1 <merge-commit>`, push, and confirm the deployment. Never force-push `main`.
- **Find the last good state:** every integration is tagged `integrated/...`, so `git checkout <tag>` reproduces it.

## Branch report template

Save as `docs/parallel-development/changes/<branch-with-dashes>.md`:

```
# <branch> — report
Commit: <hash>   Base: main @ <hash>
## What changed (player-visible)
## Files changed (own / lead-approved / generated)
## Approved shared changes (who approved, when, why)
## Interfaces added or changed (also added to SHARED-INTERFACES.md)
## Tests: commands run and results (paste the summary lines)
## Seen in the browser (what, where, screenshots in docs/<area>/ if any)
## Performance notes (draw calls, pools, allocations per frame)
## Known issues and limits
## Needs from other branches
```
