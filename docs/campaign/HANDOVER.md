# Handover: exact state for resuming

Update this at every milestone and before any session ends.

- **Repository:** `skywa1ker15/velocity-shift`, production on Vercel from `main` (https://velocity-shift.vercel.app).
- **Design:** `docs/campaign/01`–`08` (approved). **Plan:** `ROADMAP.md`. **History:** `DEVLOG.md`. **Agent rules:** `AGENT-RULES.md`.
- **Contract:** `src/campaign/contract.ts`; presentation bus: `src/core/presentation.ts`.
- **Push procedure:** `git -c push.negotiate=true push origin HEAD:<branch>`, then verify with `git ls-remote`. Commit trailers are in `AGENT-RULES.md`.
- **Standing rules:** nothing is pushed or deployed until typecheck, lint, the full unit suite, the build and the full browser suite pass on the integrated result; never claim human playtesting; the Trials must not change.

## Current state (2026-12-01)

- `main` holds Chapter 1, **Chapter 2 · Undertow** (branch `m4/chapter-2`) and **Chapter 3 · The Foundry of Hours** (all ten levels, the Forgehand, the Tinker and its turrets, Regent Anvil, the Breaker, the chapter's story and achievements; branch `m5/chapter-3`), on top of the progression milestone. See the DEVLOG entries of 2026-12-01. No specialists are running.
- Save version **5** (`CAMPAIGN_SAVE_VERSION`); migration is field by field in `saveBlocks.sanitizeCampaignBlocks`.

## Where the progression systems live

| System                             | Code                                                                                                                                                       | Notes                                                                                                           |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Shards on completion, Seeker bonus | `campaign/rewards.ts`, `saveBlocks.ts` (`seeker`)                                                                                                          | the placed shard stays in a level until its Seeker find                                                         |
| Shard reveal on results            | `ui/campaign/StoneReveal.tsx`                                                                                                                              | first beat of the results reveal                                                                                |
| Campaign achievements              | `campaign/achievements.ts` (framework + shared), `achievements-ch1.ts` (config), `achievements-all.ts` (import this)                                       | a new chapter adds one config file; ids start `c:` and share `save.achievements` with the Trials                |
| Lifetime counters                  | `save.campaign.stats` (free-form keys)                                                                                                                     | `recordRunStats`, `bumpStat`                                                                                    |
| Shop                               | `ui/campaign/Shop.tsx`, `campaign/shop.ts` (unchanged rules)                                                                                               | sells finishes, effects, trails; tiers, flourishes and runner items are catalogued but not sold (no models yet) |
| Rendered cosmetics                 | `character/weaponFinish.ts` (finishes as palette swaps), `fx/cosmetics.ts` (effects via `BladeAura`, trails via `SlashFx`/`FangsFx`), `Game.wornCosmetics` | cosmetic only                                                                                                   |
| Weapon preview                     | `ui/campaign/WeaponPreview.ts`                                                                                                                             | own renderer, universe shading off                                                                              |
| Armoury and intro weapon choice    | `ui/campaign/Armoury.tsx`, `LevelIntro.tsx`, `Game.chooseStartWeapon`, `WeaponRack.startWith`                                                              | the choice is `campaign.lastWeapon`                                                                             |
| Chapter weapon reward              | `contract.CHAPTER_WEAPON` + story assembly (unchanged)                                                                                                     | finishing a chapter now always holds its ten shards                                                             |
| Wrong way                          | `campaign/runtime/wrongWay.ts`, `Game.frameCampaign`, `CampaignWrongWay` in `CampaignHud.tsx`                                                              | off in exploration, puzzle, boss and survival levels                                                            |
| Skitter, Mason                     | `combat/kinds/skitter.ts`, `mason.ts`; views on the Stalker and Bulwark rigs (`enemies/spec.ts` `VIEW_BASE`, scale)                                        | `CombatBot.slamComing` jumps the slam                                                                           |
| Encounter pass                     | `levels/campaign/encounters.ts` (one table)                                                                                                                | applied to every zone in `levels/campaign/index.ts`                                                             |
| Standard pressure                  | `combat/config.ts`                                                                                                                                         | engage 0.75, tokenGap 0.18; bosses keep their own recovery                                                      |
| Evolve carry cap                   | `CampaignSession.temperCarry`, `EVO_CARRY_CAP` = 10                                                                                                        | per zone shift                                                                                                  |

## Where Chapter 2 lives

| Part            | Code                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Levels          | `levels/campaign/c2-*`, registry `levels/campaign/chapter2.ts`, kit `levels/kit/maren.ts`, pars `campaign/runtime/par.ts` |
| Look            | `environment/presets-maren.ts`, `fx/Rain.ts`, `Renderer.setStorm`                                                         |
| Lancer, Skimmer | `combat/kinds/lancer.ts`, `skimmer.ts`; `character/enemies/ch2Models.ts`, `animCh2.ts`; `fx/LineTellFx.ts`                |
| Tidemother      | `combat/kinds/tidemother.ts`, `character/bosses/tidemotherView.ts`, `BossPresentation`                                    |
| Arc Caster      | `combat/weapons/caster.ts`, `character/weapons/CasterView.ts`, `fx/CasterFx.ts`                                           |
| Story           | `campaign/story/ch2.ts`, `ui/story/panelArtCh2.tsx`, `achievements-ch2.ts`                                                |

## Where Chapter 3 lives

| Part                      | Code                                                                                                                              |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Levels                    | `levels/campaign/c3-*`, registry `levels/campaign/chapter3.ts`, helpers `levels/campaign/c3-common.ts`, kit `levels/kit/ember.ts` |
| Look                      | `environment/presets-ember.ts`                                                                                                    |
| Forgehand, Tinker, turret | `combat/kinds/forgehand.ts`, `tinker.ts`, `turret.ts`; turret model in `character/enemies/ch2Models.ts`, pose in `animCh2.ts`     |
| Regent Anvil              | `combat/kinds/anvil.ts` (kind `anvil`), `character/bosses/anvilView.ts`, `BossPresentation`, zones `levels/campaign/c3-10`        |
| Breaker                   | `combat/weapons/breaker.ts`, `character/weapons/BreakerView.ts`, `fx/BreakerFx.ts`, Slam bar on the HUD                           |
| Story                     | `campaign/story/ch3.ts`, `ui/story/panelArtCh3.tsx`, `achievements-ch3.ts`                                                        |

## Next steps

Wait for the owner's playtest notes. Open items are listed at the end of the latest DEVLOG entry; Chapter 4 is next on the roadmap.
