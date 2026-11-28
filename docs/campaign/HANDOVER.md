# Handover: exact state for resuming

Update this at every milestone and before any session ends.

- **Repository:** `skywa1ker15/velocity-shift`, production on Vercel from `main` (https://velocity-shift.vercel.app).
- **Design:** `docs/campaign/01`–`08` (approved). **Plan:** `ROADMAP.md`. **History:** `DEVLOG.md`. **Agent rules:** `AGENT-RULES.md`.
- **Contract:** `src/campaign/contract.ts`; presentation bus: `src/core/presentation.ts`.
- **Push procedure:** `git -c push.negotiate=true push origin HEAD:<branch>`, then verify with `git ls-remote`. Commit trailers are in `AGENT-RULES.md`.
- **Standing rules:** nothing is pushed or deployed until typecheck, lint, the full unit suite, the build and the full browser suite pass on the integrated result; never claim human playtesting; the Trials must not change.

## Current state

- **M0 done** and pushed: `main` @ `02f0f60` (contract, inert hooks, zone registry stub, enemy presentation entry point, documents). Production is unchanged in behaviour.
- **M1 in progress.** Four specialists, each in a worktree branched from `main` @ `02f0f60`, committing locally only:

| Specialist                   | Worktree                  | Branch                | Owns                                                                                                              |
| ---------------------------- | ------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Campaign core and save       | `/home/claude/cw-core`    | `campaign/core`       | `src/campaign/*` (not the contract), `src/save/SaveSystem.ts`                                                     |
| Combat simulation            | `/home/claude/cw-combat`  | `campaign/combat`     | `src/combat/*`, `Simulation.ts`, `Sword.ts` (interface only), `src/input/*`                                       |
| Zone runtime and level kit   | `/home/claude/cw-levels`  | `campaign/levels`     | `src/campaign/runtime/*`, `src/levels/kit/*`, `src/levels/campaign/*`, campaign parts of `Game.ts` and `store.ts` |
| Enemy and shard presentation | `/home/claude/cw-enemies` | `campaign/enemy-view` | `src/character/enemies/*`, enemy effects, shard view, sounds                                                      |

## Next steps

1. When each specialist reports, merge its branch into an integration branch from `main` (order: core, combat, levels, enemy view).
2. Connect them: `clear` goals to real fights (the levels branch treats fights as cleared while `sim.combat` is null); carry Integrity and weapon between zones through `SimOptions.campaign`; run the combat bot through levels 1-1 and 1-2 in the completion tests.
3. Run typecheck, lint, the full unit suite, the build and the full browser suite; review captures; push to `main` (the campaign stays hidden from players until M2).
4. Start M2 (see ROADMAP): campaign UI and HUD, results, story panels; Twin Fangs; levels 1-3 to 1-9 (two level authors); Sable and the Gatekeeper; weapon assembly.
