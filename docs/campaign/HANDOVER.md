# Handover: exact state for resuming

Update this at every milestone and before any session ends.

- **Repository:** `skywa1ker15/velocity-shift`, production on Vercel from `main` (https://velocity-shift.vercel.app).
- **Design:** `docs/campaign/01`–`08` (approved). **Plan:** `ROADMAP.md`. **History:** `DEVLOG.md`. **Agent rules:** `AGENT-RULES.md`.
- **Contract:** `src/campaign/contract.ts`; presentation bus: `src/core/presentation.ts`.
- **Push procedure:** `git -c push.negotiate=true push origin HEAD:<branch>`, then verify with `git ls-remote`. Commit trailers are in `AGENT-RULES.md`.
- **Standing rules:** nothing is pushed or deployed until typecheck, lint, the full unit suite, the build and the full browser suite pass on the integrated result; never claim human playtesting; the Trials must not change.

## Current state (2026-11-29, evening)

- `main` holds Chapter 1 (released, all ten levels) plus the **progression milestone** (branch `m2/progression`): see the DEVLOG entry of the same date. No specialists are running.
- Save version **5** (`CAMPAIGN_SAVE_VERSION`); migration is field by field in `saveBlocks.sanitizeCampaignBlocks`.

## Where the progression systems live

| System | Code | Notes |
| --- | --- | --- |
| Shards on completion, Seeker bonus | `campaign/rewards.ts`, `saveBlocks.ts` (`seeker`) | the placed shard stays in a level until its Seeker find |
| Shard reveal on results | `ui/campaign/StoneReveal.tsx` | first beat of the results reveal |
| Campaign achievements | `campaign/achievements.ts` (framework + shared), `achievements-ch1.ts` (config), `achievements-all.ts` (import this) | a new chapter adds one config file; ids start `c:` and share `save.achievements` with the Trials |
| Lifetime counters | `save.campaign.stats` (free-form keys) | `recordRunStats`, `bumpStat` |
| Shop | `ui/campaign/Shop.tsx`, `campaign/shop.ts` (unchanged rules) | sells finishes, effects, trails; tiers, flourishes and runner items are catalogued but not sold (no models yet) |
| Rendered cosmetics | `character/weaponFinish.ts` (finishes as palette swaps), `fx/cosmetics.ts` (effects via `BladeAura`, trails via `SlashFx`/`FangsFx`), `Game.wornCosmetics` | cosmetic only |
| Weapon preview | `ui/campaign/WeaponPreview.ts` | own renderer, universe shading off |
| Armoury and intro weapon choice | `ui/campaign/Armoury.tsx`, `LevelIntro.tsx`, `Game.chooseStartWeapon`, `WeaponRack.startWith` | the choice is `campaign.lastWeapon` |
| Chapter weapon reward | `contract.CHAPTER_WEAPON` + story assembly (unchanged) | finishing a chapter now always holds its ten shards |
| Wrong way | `campaign/runtime/wrongWay.ts`, `Game.frameCampaign`, `CampaignWrongWay` in `CampaignHud.tsx` | off in exploration, puzzle, boss and survival levels |
| Skitter, Mason | `combat/kinds/skitter.ts`, `mason.ts`; views on the Stalker and Bulwark rigs (`enemies/spec.ts` `VIEW_BASE`, scale) | `CombatBot.slamComing` jumps the slam |
| Encounter pass | `levels/campaign/encounters.ts` (one table) | applied to every zone in `levels/campaign/index.ts` |
| Standard pressure | `combat/config.ts` | engage 0.75, tokenGap 0.18; bosses keep their own recovery |
| Evolve carry cap | `CampaignSession.temperCarry`, `EVO_CARRY_CAP` = 10 | per zone shift |

## Next steps

Wait for the owner's playtest notes. Open items are listed at the end of the DEVLOG entry.
