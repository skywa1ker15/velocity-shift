/**
 * Every point where the campaign interface touches the game. One small file, so wiring the
 * campaign into the game means reading this and nothing else in src/ui/campaign.
 *
 * WHAT THE INTEGRATOR CONNECTS
 *   1. The flag.    CAMPAIGN_RELEASED (below) is the one switch that shows the campaign to players.
 *                   It is false. `?campaign=1` and tests turn it on; `?campaign=0` forces it off.
 *   2. Starting.    The menus and the results screen call `game.startCampaignLevel(id)` through
 *                   `startCampaignLevel(game, id)`. Until Game has that method, the call shows a
 *                   note and does nothing.
 *   3. The HUD.     Call `bridgeCampaignHud(sim, info)` (hudBridge.ts, re-exported here) each time
 *                   a zone's Simulation is created, call the `dispose()` it returns when that zone
 *                   is torn down, and call `clearCampaignHud()` when the level is left.
 *   4. Results.     When a level ends, call `showCampaignResults(outcome)` with what
 *                   `completeLevel(save, levelId, result, ctx)` returned (campaign/rewards.ts).
 *                   `reportLevelResult(game, result, ctx)` does both steps and writes the save.
 *
 * GAME FUNCTIONS CALLED FROM THE CAMPAIGN INTERFACE (all of them are in this file)
 *   game.startCampaignLevel(id)         startCampaignLevel()
 *   game.begin()                        beginCampaignLevel(): the intro card's Start, as on a course
 *   game.quitToMenu()                   leaveToChapter(), leaveToChapters()
 *   game.save.data                      campaignData()
 *   game.save.save() / flush()          setCampaignDifficulty(), reportLevelResult()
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
import type { ChapterId, Difficulty, LevelResult } from '../../campaign/contract';
import { campaignLevel } from '../../campaign/levels';
import { setDifficulty, type Built } from '../../campaign/progress';
import { completeLevel, type CompleteContext, type LevelOutcome } from '../../campaign/rewards';
import type { CampaignBlocks } from '../../campaign/saveBlocks';
import { isBuilt } from '../../levels/campaign';
import type { ResetScope } from '../../save/SaveSystem';

export { bridgeCampaignHud, clearCampaignHud } from './hudBridge';

// ----- 1. the flag ------------------------------------------------------------------------------
/** The one switch: is the campaign shown to players. Off until Chapter 1 is ready to be played. */
export const CAMPAIGN_RELEASED = false;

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

// ----- 2. starting a level -----------------------------------------------------------------------
/** What the level runtime adds to Game. */
interface CampaignGame {
  startCampaignLevel(id: string): unknown;
}

/** Start (or replay) a campaign level: `game.startCampaignLevel(id)`. */
export function startCampaignLevel(game: Game, id: string): boolean {
  const g = game as unknown as Partial<CampaignGame>;
  if (typeof g.startCampaignLevel !== 'function') {
    ui.getState().toast('info', 'Not in this build', 'Campaign levels cannot be started yet.');
    return false;
  }
  void g.startCampaignLevel(id);
  return true;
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
/** Show the campaign results screen for a finished level. */
export function showCampaignResults(outcome: LevelOutcome) {
  const s = ui.getState();
  s.set({
    screen: 'outcome',
    overlay: null,
    prompt: null,
    campaignUi: { chapter: outcome.level.chapter, level: outcome.level.id, outcome },
    saveRev: s.saveRev + 1,
  });
}

/**
 * A level ended: apply it to the player's save (campaign/rewards.ts decides everything), write the
 * save and show the results. Returns the outcome, or null for an id that is not a campaign level.
 */
export function reportLevelResult(
  game: Game,
  result: LevelResult,
  ctx?: CompleteContext,
): LevelOutcome | null {
  if (!campaignLevel(result.levelId)) return null;
  const outcome = completeLevel(game.save.data, result.levelId, result, ctx);
  game.save.flush();
  showCampaignResults(outcome);
  return outcome;
}

// ----- settings ----------------------------------------------------------------------------------
export function setCampaignDifficulty(game: Game, difficulty: Difficulty) {
  setDifficulty(campaignData(game), difficulty);
  if (!previewing()) game.save.save();
  refresh();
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
