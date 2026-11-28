# Art pass 6: three tones, impact and framing

A refinement pass guided by 22 reference images. The references themselves are not in the repository. "Observed" below means screenshots of the real production build in headless Chrome with software rendering at the High preset, 1280×720; nobody has hand-played this build, and frame rate was not measured on a GPU.

## What the references asked for

| Family | Seen in | What defines it |
|---|---|---|
| Cel-shaded 2D effects | flame streaks, a burning sword, an explosion sheet, paint splashes | hard-edged shapes in three or four flat tones: a dark outer mass, a saturated body, a white-yellow core; no soft glow |
| Comic and pop-art graphics | BAM/POW panels, manga pages, inverted anime impact frames | halftone dots, jagged starbursts, thick black borders, heavy outlined lettering, very few colours per frame |
| Graphic limited-palette scenes | a samurai poster, a red-moon fortress, Spider-Verse cities, a teal-to-lime city | two or three flat colour fields and one accent, large silhouettes, structures that frame the view (a torii avenue, a hexagonal portal) |
| Mood pieces | a voxel landscape, a mossy forest | already served by the Blockworld and Elderwild universes |

## Audit against the game

Already aligned, and left alone: the ten universes (Issue #1's halftone, Ink's manga page, Neon District, Outrun, Blockworld, Elderwild and the rest), their skies and palettes, the ink outlines, the per-universe sword trail, bloom and tone mapping.

Gaps found, with what was done:

| Gap | Before | After |
|---|---|---|
| Effects were one flat tint | every puff, star and ring was a single colour with an outline | every sprite is painted in shade, body and hot core; new explosion (4 frames), flame (3), crescent, ember, dust wave, hexagon, focus lines |
| Destruction had no impact | a breached wall was grey blocks tumbling | an explosion sized to the object; walls, pillars, containers and cores add a dust wave on the floor and flame thrown the way you run; a wall blasts across its width |
| Pickups barely registered in the world | two thin rings | a ring of rising flame round the runner, a hexagon opening on the floor; rare finds get a burst |
| Sword power-ups looked like a recoloured trail | tinted arc only | each slash throws flame along the blade's own path; a Forward Wave drags fire |
| Call-outs were thin text, and the checkpoint split printed on top of them | unreadable when both showed (which happens at most power-ups) | a tilted ink plate with outlined lettering and a halftone edge, a jagged burst for the rarest; the split sits above and the call-out moves under it |
| Section-built track was bare | flat decks, thin posts, turns in open space | a fan of gate arches with banners through every turn, spokes to the hub and a lit collar; lintels and banners on runways and halls |

## How it works

- `src/fx/Fx.ts`: the sheet is 8×4 cells. Paint carries two markers besides ink: a low green channel is the shade band, a low blue channel is the hot core. The shader makes `dark` and `hot` from the sprite's one colour. Per universe: Neon has no ink, the core burns white and the shade is a dim halo; Ink turns the shade band solid black; pixel universes quantise as before.
- `src/app/Game.ts`: `burst`, `flames`, `shock` and `slashFlames`. Sizes come from `BURST_SIZE` by object kind. **Readability rule:** an explosion is capped at 0.27× its distance from the eye (about a third of the view's height at full size), flames at 0.19×, the dust wave at 0.5×, and nothing is drawn nearer than 1.1 m. Variation uses a deterministic sequence, not `Math.random`.
- `src/ui/hud.css`: comic call-out plates; `.hud:has(.flash.checkpoint) .callout` moves the call-out under a visible checkpoint split.
- `src/levels/sections.ts`: decoration only (no collision, no change to any route or reference time).

## Checked

- Unit: sprite cells are unique and fit the sheet; the flicker guard still passes.
- Browser: the sheet really contains shade and core tones in the explosion, flame, dust and star cells; breaching a wall spawns at least two explosions, a dust wave and three flames, and no explosion's full size exceeds half its distance; a power-up call-out and a checkpoint split shown together do not overlap, and the lettering is outlined and tilted.
- Observed: `wall-breach-before-after.webp` (Hand-Drawn, Issue #1, Neon, Ink), `turns-before-after.webp` (Awakening, Verticality, Momentum), `callout-before-after.webp`, `flame-slash.webp`, `sprite-sheet.webp` (the sheet with the shader's tone decoding, in two colours).

## Not done, and limits

- Skies, palettes, materials and bloom were not changed: the audit did not find them lacking against the references.
- No full-screen impact frames or screen flashes were added (the inverted anime frames in the references). They would be a recurring full-screen change, and earlier feedback was firmly against screen flicker.
- The hand-built first part of each course did not get the gates; its architecture was already dense.
- Effects in motion were judged from stepped stills, not from play. Timing (0.3–0.46 s) and sizes are first-pass.
- Objects cut from closer than about 1.1 m show only the cut mark, by design.
