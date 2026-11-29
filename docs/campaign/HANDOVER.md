# Handover: exact state for resuming

Update this at every milestone and before any session ends.

- **Repository:** `skywa1ker15/velocity-shift`, production on Vercel from `main` (https://velocity-shift.vercel.app).
- **Design:** `docs/campaign/01`–`08` (approved). **Plan:** `ROADMAP.md`. **History:** `DEVLOG.md`. **Agent rules:** `AGENT-RULES.md`.
- **Contract:** `src/campaign/contract.ts`; presentation bus: `src/core/presentation.ts`.
- **Push procedure:** `git -c push.negotiate=true push origin HEAD:<branch>`, then verify with `git ls-remote`. Commit trailers are in `AGENT-RULES.md`.
- **Standing rules:** nothing is pushed or deployed until typecheck, lint, the full unit suite, the build and the full browser suite pass on the integrated result; never claim human playtesting; the Trials must not change.

## Current state

- `main` @ `477b90e` (M0). Production unchanged in behaviour.
- Integration branch **`integrate/m1`** (local, not pushed) holds the merged foundations: campaign core, combat simulation, enemy presentation, zone runtime with levels 1-1 and 1-2. It builds and runs; typecheck fails only in `tests/sim/campaign-runtime.test.ts` and one campaign browser test fails, both assigned to the wiring specialist.
- Specialists running (worktrees under `/home/claude/`, each committing locally only):

| Specialist                                         | Worktree    | Branch               | Based on                      |
| -------------------------------------------------- | ----------- | -------------------- | ----------------------------- |
| M1 wiring and first combat pass                    | `cw-wiring` | `campaign/m1-wiring` | `integrate/m1` @ `58908a2`    |
| Twin Fangs and weapon view pattern                 | `cw-fangs`  | `campaign/fangs`     | `integrate/m1` @ `58908a2`    |
| Campaign interface (menus, HUD, results, settings) | `cw-ui`     | `campaign/ui`        | `integrate/m1` with core only |

## Next steps

1. Merge `campaign/m1-wiring`, then `campaign/fangs`, then `campaign/ui` into `integrate/m1`; connect the interface (store fields, `startCampaignLevel`, results from `LevelOutcome`, HUD bridge); keep the campaign entry hidden.
2. Run typecheck, lint, the full unit suite, the build and the full browser suite; fast-forward `main`, push, verify the deployment. That completes M1.
3. M2 wave: two or three level authors for 1-3 to 1-9 (plus a density pass on 1-1 and 1-2), a specialist for Sable and the Gatekeeper, and one for the story layer (comms lines, panel sequences, pages, Archive) and the weapon assembly sequence. Then the Chapter 1 deploy with the campaign entry switched on.
