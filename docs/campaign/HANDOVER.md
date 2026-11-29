# Handover: exact state for resuming

Update this at every milestone and before any session ends.

- **Repository:** `skywa1ker15/velocity-shift`, production on Vercel from `main` (https://velocity-shift.vercel.app).
- **Design:** `docs/campaign/01`–`08` (approved). **Plan:** `ROADMAP.md`. **History:** `DEVLOG.md`. **Agent rules:** `AGENT-RULES.md`.
- **Contract:** `src/campaign/contract.ts`; presentation bus: `src/core/presentation.ts`.
- **Push procedure:** `git -c push.negotiate=true push origin HEAD:<branch>`, then verify with `git ls-remote`. Commit trailers are in `AGENT-RULES.md`.
- **Standing rules:** nothing is pushed or deployed until typecheck, lint, the full unit suite, the build and the full browser suite pass on the integrated result; never claim human playtesting; the Trials must not change.

## Current state (2026-11-29)

- `main` @ `477b90e` (M0). Production unchanged in behaviour.
- **`integrate/m1`** (local) @ `3a3a1ac` holds: campaign core and save v4; combat (Integrity, Stalker, Bulwark, fights, weapon rack); enemy views; zone runtime, level kit, levels 1-1 and 1-2; Twin Fangs and the weapon view pattern; the M1 wiring and first combat pass. Typecheck and lint clean; 1,139 unit tests passed on the wiring branch. The full browser suite has not yet run on the merged result.
- Specialists running (worktrees under `/home/claude/`, committing locally, WIP commits allowed):

| Specialist         | Worktree    | Branch                | Scope                                                                                         |
| ------------------ | ----------- | --------------------- | --------------------------------------------------------------------------------------------- |
| Campaign interface | `cw-ui`     | `campaign/ui`         | chapter/level select, HUD, results, settings (asked to merge `integrate/m1` before finishing) |
| Chapter 1 levels A | `cw-ch1a`   | `campaign/ch1-a`      | 1-3, 1-4, 1-5, 1-6, density pass on 1-1 and 1-2                                               |
| Chapter 1 levels B | `cw-ch1b`   | `campaign/ch1-b`      | 1-8, 1-9, defend goals, patrols                                                               |
| Chapter 1 bosses   | `cw-bosses` | `campaign/ch1-bosses` | Sable and 1-7, the Gatekeeper and 1-10, boss bar and intros                                   |

## Owner instruction (2026-11-29)
When Chapter 1 is complete: switch the campaign on (`CAMPAIGN_RELEASED = true`), run the full checks, deploy, and **stop**. The owner will play Chapter 1 and say what to work on next. Do not start the shop, the hub or Chapter 2 before that.

## Next steps

1. Merge `campaign/ui`; connect it (`connect.ts`); run the full unit and browser suites on `integrate/m1`; fast-forward `main`, push, verify the deployment with the campaign entry still hidden. That closes M1.
2. Merge the three Chapter 1 content branches (expect conflicts in `src/levels/campaign/index.ts`, `par.ts`, `CampaignBot.ts`); then a story-layer specialist (comms, panel cinematics, pages, Archive) and the weapon assembly sequence; a Chapter 1 balance and quality review with captures; switch the campaign entry on; deploy Chapter 1 (M2).
3. Then M3 (shop, cosmetics in game, hub) and Chapters 2–6 as in `ROADMAP.md`.
