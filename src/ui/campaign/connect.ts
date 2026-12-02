/**
 * Every point where the campaign interface touches the game. One small file, so wiring the
 * campaign into the game means reading this and nothing else in src/ui/campaign.
 *
 * HOW IT IS CONNECTED
 *   1. The flag.    CAMPAIGN_RELEASED (below) is the one switch that shows the campaign to players.
 *                   It is false. `?campaign=1` and tests turn it on; `?campaign=0` forces it off.
 *   2. Wiring.      App calls `connectCampaign(game)` once: the HUD slice follows the runtime's
 *                   `ui.campaign` (hudBridge.ts). Nothing else needs calling.
 *   3. Starting.    Level select, the results screen and chapter select's Continue call
 *                   `game.startCampaignLevel(id)` (Game reads difficulty, weapons and the shard from
 *                   the save itself). A refused start (locked, or no zones built) says why.
 *   4. Results.     Game scores a finished level into the save (`completeLevel`), sets
 *                   `ui.campaign.outcome` and the 'campaignResults' screen; CampaignResults reads
 *                   that outcome. `game.onCampaignResult` is not used by the interface.
 *
 * GAME FUNCTIONS AND STATE USED BY THE CAMPAIGN INTERFACE (all of them are in this file)
 *   game.startCampaignLevel(id)         startCampaignLevel()
 *   ui.campaign (read)                  connectCampaign() → hudBridge.connectCampaignHud; results
 *   game.sim.events 'fight' (read)      hudBridge: a fight's first seconds hold story captions back
 *   game.begin()                        beginCampaignLevel(): the intro card's Start, as on a course
 *   game.quitToMenu()                   leaveToChapter(), leaveToChapters() (Game banks what the run kept)
 *   game.save.data                      campaignData()
 *   game.save.save() / flush()          setCampaignDifficulty(), writeSave()
 *   game.save.exportCode()              exportProgressCode()
 *   game.save.importCode(code)          importProgressCode()
 *   game.save.resetProgress(scope)      resetProgress()
 *   game.updateSettings({})             after an import or a reset, to re-apply settings
 *   game.input.bindings = …             after an import, as the file import in Settings does
 *
 * Rules are not decided here. Locked, open and done come from campaign/progress.ts, rewards from
 * campaign/rewards.ts; this file only says which save and which "is it built" they are asked about.
 */
import type { Game } from '../../app/Game';
import { ui } from '../../app/store';
import type { ChapterId, Difficulty, WeaponId } from '../../campaign/contract';
import { levelState, setDifficulty, type Built } from '../../campaign/progress';
import type { LevelOutcome } from '../../campaign/rewards';
import type { CampaignBlocks } from '../../campaign/saveBlocks';
import { isBuilt } from '../../levels/campaign';
import type { ResetScope } from '../../save/SaveSystem';

import { connectCampaignHud } from './hudBridge';
import { beforeStart } from '../story/flow';

// ----- 1. the flag ------------------------------------------------------------------------------
/** The one switch: is the campaign shown to players. Off until Chapter 1 is ready to be played. */
export const CAMPAIGN_RELEASED = true;

let forced: boolean | null = null;

function fromAddress(): boolean | null {
  try {
    const v = new URLSearchParams(window.location.search).get('campaign');
    if (v === null) return null;
    return !(v === '0' || v === 'off' || v === 'false');
  } catch {
    return null;
  }
}

/** Should the campaign's entry, screens and settings be shown. Every campaign component asks this. */
export function campaignAvailable(): boolean {
  return forced ?? fromAddress() ?? CAMPAIGN_RELEASED;
}

/** Tests and the `__vsUi` debug hook: force the flag on or off; null returns to the default. */
export function setCampaignAvailable(on: boolean | null) {
  forced = on;
  refresh();
}

// ----- which save, and which levels are built -----------------------------------------------------
let previewSave: CampaignBlocks | null = null;
let previewBuilt: Built | null = null;

/** The campaign blocks the screens read: the player's save (or the debug hook's sample). */
export const campaignData = (game: Game): CampaignBlocks => previewSave ?? game.save.data;
/** Which levels exist in this build (levels/campaign), or what the debug hook pretends. */
export const campaignBuilt = (): Built => previewBuilt ?? isBuilt;
/** A sample save or a sample "built" is being shown: nothing is written to the player's save. */
export const previewing = (): boolean => previewSave !== null;

/** The `__vsUi` debug hook only: show sample progress and pretend levels are built. Null clears each. */
export function setCampaignPreview(p: { save?: CampaignBlocks | null; built?: Built | null }) {
  if (p.save !== undefined) previewSave = p.save;
  if (p.built !== undefined) previewBuilt = p.built;
  refresh();
}

/** Menus re-read the save when this number changes (the same signal the rest of the UI uses). */
function refresh() {
  const s = ui.getState();
  s.set({ saveRev: s.saveRev + 1 });
}

// ----- moving between the campaign's screens -----------------------------------------------------
export function openChapters() {
  ui.getState().set({ screen: 'chapters', overlay: null });
}

export function openChapter(chapter: ChapterId, level: string | null = null) {
  const s = ui.getState();
  s.set({ screen: 'chapter', overlay: null, campaignUi: { ...s.campaignUi, chapter, level } });
}

export function selectLevel(level: string | null) {
  const s = ui.getState();
  if (s.campaignUi.level !== level) s.set({ campaignUi: { ...s.campaignUi, level } });
}

// ----- 2. wiring --------------------------------------------------------------------------------
/** Connect the campaign interface to the game (the HUD follows `ui.campaign`). Called once by App. */
export function connectCampaign(game: Game): () => void {
  return connectCampaignHud(game);
}

// ----- 3. starting a level -----------------------------------------------------------------------
/**
 * Start (or replay) a campaign level: `game.startCampaignLevel(id)`. Game reads the difficulty, the
 * weapons and the shard from the save. A refused start says why and changes nothing.
 */
export function startCampaignLevel(game: Game, id: string): void {
  const refused = () => {
    const st = levelState(game.save.data, id, campaignBuilt());
    // (a start that another start replaced is not refused: say nothing, the newer one is loading)
    if (st !== 'locked' && st !== 'unbuilt') return;
    ui.getState().toast(
      'info',
      st === 'locked' ? 'Locked' : 'Not in this build',
      st === 'locked'
        ? 'Finish the level before it to open this one.'
        : 'This level cannot be played in this build yet.',
    );
  };
  if (typeof game.startCampaignLevel !== 'function') return refused();
  const go = () => {
    const started: unknown = game.startCampaignLevel(id);
    void Promise.resolve(started).then((ok) => {
      if (ok === false) refused();
    });
  };
  // story: a level's opening or boss introduction plays first, once (src/ui/story/flow.ts)
  if (levelState(game.save.data, id, campaignBuilt()) !== 'locked' && beforeStart(game, id, go)) return;
  go();
}

/**
 * The intro card's Start (LevelIntro.tsx): the click that locks the pointer and begins play, the
 * same `game.begin()` a course's intro card calls.
 */
export function beginCampaignLevel(game: Game) {
  void game.begin();
}

/** From a level or its results back to that chapter's level select. */
export function leaveToChapter(game: Game, chapter: ChapterId, level: string | null = null) {
  game.quitToMenu();
  const s = ui.getState();
  s.set({ screen: 'chapter', overlay: null, campaignUi: { chapter, level, outcome: null } });
}

/** From a level or its results back to chapter select. */
export function leaveToChapters(game: Game) {
  game.quitToMenu();
  const s = ui.getState();
  s.set({ screen: 'chapters', overlay: null, campaignUi: { ...s.campaignUi, outcome: null } });
}

// ----- 4. results --------------------------------------------------------------------------------
/** Show the campaign results screen for a finished level (the runtime's 'campaignResults' screen). */
export function showCampaignResults(outcome: LevelOutcome) {
  const s = ui.getState();
  s.set({
    screen: 'campaignResults',
    overlay: null,
    prompt: null,
    campaignUi: { chapter: outcome.level.chapter, level: outcome.level.id, outcome },
    saveRev: s.saveRev + 1,
  });
}

// ----- settings ----------------------------------------------------------------------------------
export function setCampaignDifficulty(game: Game, difficulty: Difficulty) {
  setDifficulty(campaignData(game), difficulty);
  if (!previewing()) game.save.save();
  refresh();
}

/** Write the player's save now (the debug hook's `endLevel`, which scores a sample run into it). */
export function writeSave(game: Game) {
  game.save.save();
  game.save.flush();
}

/** The whole save as a text code. */
export const exportProgressCode = (game: Game): string => game.save.exportCode();

export type ImportOutcome = { ok: true } | { ok: false; reason: 'format' | 'version' | 'checksum' | 'data' };

/** Replace the save from a text code. A refused code changes nothing. */
export function importProgressCode(game: Game, code: string): ImportOutcome {
  const r = game.save.importCode(code);
  if (r.ok) afterReplace(game);
  return r;
}

/** Remove progress: the campaign only, or everything. Settings and key bindings are kept. */
export function resetProgress(game: Game, scope: ResetScope) {
  game.save.resetProgress(scope);
  afterReplace(game);
}

/** The save object was replaced: point the game's live references at the new one. */
function afterReplace(game: Game) {
  game.input.bindings = game.save.data.bindings;
  game.updateSettings({}); // re-applies settings and tells the menus to re-read the save
}

// ----- progression: the shop, the armoury and the intro card's weapon choice -----------------------
/** Write the save at once (after a purchase, an equip or a weapon choice), tell the screens, and
 * award any achievement the change earned. */
export function commitProgression(game: Game) {
  game.save.save();
  game.save.flush();
  ui.getState().set({ saveRev: ui.getState().saveRev + 1 });
  game.checkProgression();
}

/** On a campaign level's intro card: start with this weapon (saved as the armoury's choice too). */
export function chooseStartWeapon(game: Game, id: WeaponId): boolean {
  return game.chooseStartWeapon(id);
}
