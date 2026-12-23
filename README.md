# VELOCITY: SHIFT

**Run, and the whole world changes art style around you.** Ink, neon, comic, voxel: a first-person
parkour run in the browser that never lays the same route twice, unless a friend sends you theirs to beat.

**Play:** https://velocity-shift.vercel.app

On a computer (keyboard and mouse, or a gamepad) or a phone or tablet (touch). No install, no account; progress
is saved in your browser, and Settings can keep an online copy under a recovery code.

The game counts anonymously how it is played (no names, no addresses, nothing that follows you elsewhere). About
says exactly what is sent, Settings turns it off, and Do Not Track and Global Privacy Control are honoured.

## Controls (keys and gamepad buttons can be changed)

On a phone the runner runs by itself: the left thumb steers, the right thumb looks, tap to jump, swipe down to
slide, swipe up to dash.

| Action | Key |
|---|---|
| Move | W A S D |
| Look | Mouse |
| Jump · double jump · wall jump | Space |
| Slide | C (or right mouse button) |
| Dash | Q (or E) |
| Sprint | Shift (hold, or toggle in Settings): +3 m/s on top of the full running pace, drawing stamina |
| Restart from checkpoint | R (hold R: restart the level) |
| Pause | Esc or P |

Wall-running and vaulting are automatic: jump beside a lit wall while moving forward to run on
it; run straight at a waist-high obstacle to vault it.

## What is in the game

- **Movement**: momentum-based sprint, slide (with slopes, slide-jumps and slide-landings), a
  two-charge dash, double jump with redirect, wall-run and wall-jump, vault, coyote time and jump
  buffering — one state machine, so everything chains.
- **Evolve, the one mode**: every run grows as you play it — collectibles, upgrades that change how
  you move and cut, timed power-ups, Flow and the Kinetic Chain. There is no mode to pick.
- **A visible body**: arms, hands, legs and torso animated in code and reacting to every move.
- **Endless Run**: a new route every run, sector after sector, each longer and harder than the last
  and set in a different place. The Fade follows you along the route: being caught, or falling,
  costs one of three lives, and a clean sector wins one back. Distance is the score.
- **Someone to beat**: leaderboards for the day, the week, all time and each route, a daily streak, a link that
  starts your exact route for a friend, and a picture of your run to share.
- **Nine timed courses** and a training gym, each with its own look, moving terrain, three hidden
  shards, optional objectives and a hidden route.
- **Dynamic terrain**: drifting and rising platforms, a turning carousel, a lift, sliding shutters,
  a low-gravity spire, collapsing bridges, a chute that drops one lane, blinking platforms,
  crushers, laser beams, boost and launch pads — all telegraphed.
- **Speedrunning** (courses): tick-accurate timer, checkpoint splits against your best, bronze / silver / gold
  medals plus a hidden tier, a results screen with movement statistics, and a ghost of your best run.
- **Progression**: 42 achievements and cosmetic unlocks (suit colours, burst styles, speed-line
  colours, HUD themes, sword forms), all earned by playing.
- **Settings**: quality presets with an adaptive Auto mode, field of view, sensitivity, full key
  rebinding, Reduce Motion and other comfort options, separate volume controls, save export / import.
- **Sound**: every effect and all music is synthesised at runtime and follows your speed.

## Develop

Requires Node 22+.

```bash
npm install
npm run dev          # http://localhost:5173  (add ?dev for the live movement tuning panel)
npm run typecheck
npm run lint
npm test             # unit + headless simulation tests
npm run build        # production build → dist/
npm run preview      # serve the build on http://localhost:4173
npm run test:e2e     # browser tests against the build
```

## Deploy

The build is plain static files in `dist/` with relative asset paths, so any static host works.

- **Vercel (current)**: the repository is connected; every push to `main` builds (`npm run build`)
  and publishes `dist/`. Settings are in `vercel.json`.
- **Online service (Supabase)**: leaderboards, play counts and save copies live in one edge function and its
  tables. `supabase/README.md` has how to deploy it and read the statistics. The game plays the same without it.
- **Cloudflare Pages**: create a Pages project connected to this repository with build command
  `npm run build`, output directory `dist` and environment variable `NODE_VERSION=22`.
  `public/_headers` already sets long-lived caching for the hashed assets.
- **Anything else**: run `npm run build` and upload `dist/`.

## Documentation

| File | Contents |
|---|---|
| `docs/MOVEMENT.md` | how movement works, the transition table, chains, tuning values |
| `docs/ARCHITECTURE.md` | systems, the frame, layering rules, how to extend |
| `docs/ART_DIRECTION.md` | visual language, palettes, readability rules |
| `docs/LEVEL_AUTHORING.md` | how to build a level and its reference line |
| `docs/TESTING.md` | automated suites and the manual checklist |
| `docs/DECISIONS.md` | choices, deviations from the brief, known risks |
| `ASSETS_LICENSES.md` | fonts and libraries |
| `CHANGELOG.md` | phase-by-phase build report |
