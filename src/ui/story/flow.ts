/**
 * The story layer's place in the interface: which story screen is up, and when one is called for.
 *
 * One small store (`useStory`) says what the story layer shows over the game's own screens:
 *   cinematic  a panel sequence (opening, boss introduction, ending; replays from the Archive)
 *   assembly   a weapon's assembly (panels over a turntable of the real model)
 *   archive    the Archive
 *   trial      the weapon's trial room is running (a banner over the HUD, and where to go after)
 * The game's screens stay as they are underneath. Nothing here changes the simulation.
 *
 * When the story plays by itself (StoryLayer.tsx watches the store; `beforeStart` is called by
 * connect.startCampaignLevel):
 *   - before a level whose opening or boss introduction has not been seen: the sequence, then the level
 *   - on the results of a level whose ending has not been seen (first completion): the ending
 *   - on the results, chapter or chapter-select screens, while a chapter's weapon is ready to
 *     assemble (progress weaponAssembly 'ready'): the assembly, then the trial room or straight back
 * Each sequence is recorded in `campaign.storySeen` as it starts, so it plays once; skipping it
 * counts as seeing it. An assembly makes the weapon owned (story claimWeapon) when it is first
 * shown or skipped. Nothing plays while a sample save is previewed (the `__vsUi` hook).
 */
import { create } from 'zustand';
import type { Game } from '../../app/Game';
import { ui } from '../../app/store';
import type { ChapterId } from '../../campaign/contract';
import type { LevelOutcome } from '../../campaign/rewards';
import { beforeLevel, chapterStory, claimWeapon, hasSeen, markSeen } from '../../campaign/story';
import { previewing } from '../campaign/connect';

export type StoryView =
  | { kind: 'cinematic'; id: string; replay: boolean; then: () => void }
  | { kind: 'assembly'; chapter: ChapterId; replay: boolean; then: (trial: boolean) => void }
  | { kind: 'archive'; chapter: ChapterId }
  | { kind: 'trial'; chapter: ChapterId; back: TrialReturn };

/** Where the trial room returns to: the results it interrupted, or a chapter's level select. */
export type TrialReturn = { to: 'results'; outcome: LevelOutcome } | { to: 'chapter'; chapter: ChapterId };

interface StoryState {
  view: StoryView | null;
  /** Tests and captures (`__vsStory.hold`): panels wait to be moved on instead of timing out. */
  hold: boolean;
  set(view: StoryView | null): void;
}

export const useStory = create<StoryState>((set) => ({
  view: null,
  hold: false,
  set: (view) => set({ view }),
}));
export const story = useStory;

/** Write the player's save at once (a sequence seen, a weapon claimed). */
function persist(game: Game) {
  game.save.save();
  game.save.flush();
  const s = ui.getState();
  s.set({ saveRev: s.saveRev + 1 }); // the menus re-read the save
}

/** Play a sequence (replay: from the Archive, records nothing). `then` runs when it ends or is skipped. */
export function playCinematic(game: Game, id: string, then: () => void, replay = false) {
  if (!replay && markSeen(game.save.data, id)) persist(game);
  story.getState().set({
    kind: 'cinematic',
    id,
    replay,
    then: () => {
      story.getState().set(null);
      then();
    },
  });
}

/**
 * Called before a campaign level starts. When the level has an opening or boss introduction the
 * player has not seen, play it and start the level after (returns true); otherwise false.
 */
export function beforeStart(game: Game, levelId: string, start: () => void): boolean {
  if (previewing()) return false;
  const c = beforeLevel(levelId);
  if (!c || hasSeen(game.save.data, c.id)) return false;
  playCinematic(game, c.id, start);
  return true;
}

/**
 * Play a chapter's weapon assembly. The weapon is claimed as the sequence starts: skipping it, or
 * closing the game half way, still leaves it owned (docs/campaign/04: owned once it has fired or
 * been skipped). `then(trial)`: the player chose the trial room (true) or to go straight on.
 */
export function playAssembly(game: Game, chapter: ChapterId, then: (trial: boolean) => void, replay = false) {
  if (!replay && claimWeapon(game.save.data, chapter)) persist(game);
  story.getState().set({
    kind: 'assembly',
    chapter,
    replay,
    then: (trial) => {
      story.getState().set(null);
      then(trial);
    },
  });
}

/** Open the Archive at a chapter; one whose story is not written yet opens the latest that is. */
export function openArchive(chapter: ChapterId = 1) {
  let c = chapter;
  while (c > 1 && !chapterStory(c)) c = (c - 1) as ChapterId;
  story.getState().set({ kind: 'archive', chapter: c });
}

export function closeStory() {
  story.getState().set(null);
}
