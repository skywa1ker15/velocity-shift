# CrazyGames basic launch

Branch `crazygames/basic-launch`. Requirements read on docs.crazygames.com on 10 Dec 2026.

## Build

```bash
npm ci
npm run build:crazygames      # -> dist-crazygames/ (adds the CrazyGames SDK v3 script)
```

Zip the *contents* of `dist-crazygames/` (index.html at the root of the zip) and upload that.
The normal `npm run build` (Vercel) does not load the SDK.

Measured: 8.5 MB, 182 files, relative paths only (limits: 50 MB initial download, 250 MB total,
1,500 files).

## What the CrazyGames build does

- `src/platform/crazygames.ts` initialises the SDK (4 s timeout; a blocked SDK is ignored) and
  reports `loadingStart/Stop` (boot and level loads) and `gameplayStart/Stop` (entering and
  leaving `playing`), from `Game.mode`.
- Phones and tablets are detected with CrazyGames' own `systemInfo.device.type`.
- No ads, no login, no external links, no custom fullscreen button. Esc frees the mouse (pointer
  lock) and pauses, as CrazyGames' mouse-control guidance asks.
- Test locally on `localhost` (the SDK runs in its "local" mode there) or add `?useLocalSdk=true`.

## Store media

Covers (landscape 1920x1080, portrait 800x1200, square 800x800; title only, no borders or icons):

```powershell
npm run build
$env:STORE_MEDIA="store-media"; npx playwright test store-media --project chrome
```

This writes six candidates per size to `store-media/` from the menu's attract run with the
interface hidden. Pick one of each.

Preview videos (15 to 20 s, no sound, landscape 1080p 16:9 and portrait 1080p 2:3, under 50 MB,
no "Play now" text, no mouse cursor, no black bars):

1. Open the game, Settings > Hide HUD on, play a good stretch of a Trial.
2. Record about 22 s at 1080p with Windows Game Bar (Win + Alt + R) or OBS.
3. Convert (cuts the first 2 s, drops sound):

```powershell
ffmpeg -ss 2 -i clip.mp4 -t 18 -an -vf "scale=1920:1080" -c:v libx264 -crf 20 -pix_fmt yuv420p landscape.mp4
ffmpeg -ss 2 -i clip.mp4 -t 18 -an -vf "crop=ih*2/3:ih,scale=1080:1620" -c:v libx264 -crf 20 -pix_fmt yuv420p portrait.mp4
```

If a file is over 50 MB, raise `-crf` to 24. CrazyGames asks for the static cover as the first frame.
