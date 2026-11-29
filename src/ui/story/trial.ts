/**
 * A weapon's trial room (docs/campaign/04): a short, safe place to try a weapon just assembled.
 *
 * One small zone: a walled courtyard of Halcyon at evening with crates, barrels and practice
 * targets to cut, a low wall to run along and a few steps to jump from, and the shift gate at the
 * far end. Nothing in it can hurt the runner (no enemies, no hazards, and nowhere to fall). The
 * room is run by the game as a campaign session that is not a level (Game.startCampaignTrial):
 * it is never scored and banks nothing. Reaching the gate, or leaving through the menu, returns
 * to where the trial was started from (the results, or the chapter's level select).
 */
import type { Game } from '../../app/Game';
import { ui } from '../../app/store';
import { CHAPTER_WEAPON, type ChapterId, type ZoneEntry } from '../../campaign/contract';
import { ownedWeapons } from '../../campaign/progress';
import { openChapter, showCampaignResults } from '../campaign/connect';
import { story, type TrialReturn } from './flow';

import { trialId } from './trialIds';
export { isTrialId, trialId } from './trialIds';

export function trialEntry(chapter: ChapterId): ZoneEntry {
  return {
    id: trialId(chapter) + '-a',
    title: 'Trial Room',
    env: 'halcyonDusk',
    // the room's geometry is its own chunk, like every zone's
    load: async () => {
      const m = await import('./trialRoom');
      return { build: () => m.buildTrialRoom(chapter) };
    },
  };
}

/** Go back to where the trial was started from. */
export function returnFrom(game: Game, back: TrialReturn) {
  story.getState().set(null);
  game.quitToMenu();
  if (back.to === 'results') showCampaignResults(back.outcome);
  else openChapter(back.chapter);
}

/** Start the chapter's weapon trial. Returns false (and goes straight back) if it cannot start. */
export async function startTrial(game: Game, chapter: ChapterId, back: TrialReturn): Promise<boolean> {
  const weapon = CHAPTER_WEAPON[chapter];
  if (typeof game.startCampaignTrial !== 'function') {
    returnFrom(game, back);
    return false;
  }
  story.getState().set({ kind: 'trial', chapter, back });
  const weapons = ownedWeapons(game.save.data);
  const ok = await game.startCampaignTrial(
    trialId(chapter),
    [trialEntry(chapter)],
    { difficulty: 'story', weapons: weapons.includes(weapon) ? weapons : [...weapons, weapon], weapon },
    () => returnFrom(game, back),
  );
  if (!ok) {
    ui.getState().toast('info', 'Trial room unavailable', 'Going back.');
    returnFrom(game, back);
  }
  return ok;
}
