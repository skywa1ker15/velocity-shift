/**
 * `window.__vsStory`: a debug hook for the story layer's browser tests and captures. Never called
 * by the game. Unlike `__vsUi`'s previews, `seed` writes the player's real save (the story only
 * plays for the real save), so tests start from a known one.
 *
 *   seed(name)          'fresh' | 'nine' (1-1 … 1-9 done, 1-4's shard missing) | 'ten' (1-1 … 1-9
 *                       done with all nine shards) | 'pages' (1-1 … 1-9 done, three pages found)
 *   play(id)            replay a panel sequence (nothing is recorded)
 *   assembly(ch, replay) open a chapter's assembly (replay: true records nothing)
 *   archive(ch)         open the Archive
 *   view()              the story screen up now ('cinematic' | 'assembly' | 'archive' | 'trial' | null)
 *   seen() / owned() / state(ch)   storySeen, weapons owned, the chapter's assembly state
 *   close()             close whatever story screen is up
 *   hold(on)            panels wait for Space instead of timing out (captures)
 */
import type { Game } from '../../app/Game';
import { ui } from '../../app/store';
import type { ChapterId, WeaponId } from '../../campaign/contract';
import { chapterLevels } from '../../campaign/levels';
import { ownedWeapons, weaponAssembly } from '../../campaign/progress';
import { emptyLevelRecord } from '../../campaign/saveBlocks';
import { openArchive, story } from './flow';

export type StorySeed = 'fresh' | 'nine' | 'ten' | 'pages';

export interface StoryDebug {
  seed(name: StorySeed): void;
  play(id: string): void;
  assembly(chapter?: ChapterId, replay?: boolean): void;
  archive(chapter?: ChapterId): void;
  view(): string | null;
  seen(): string[];
  owned(): WeaponId[];
  state(chapter?: ChapterId): string;
  close(): void;
  /** Panels wait for Space instead of moving on by themselves (captures). */
  hold(on: boolean): void;
}

export function installStoryDebug(game: Game): () => void {
  const refresh = () => {
    game.save.save();
    game.save.flush();
    const s = ui.getState();
    s.set({ saveRev: s.saveRev + 1 });
  };
  const api: StoryDebug = {
    seed(name) {
      const c = game.save.data.campaign;
      c.levels = {};
      c.weapons = ['edge'];
      c.lastWeapon = 'edge';
      c.chaptersDone = [];
      c.shardSets = [];
      c.storySeen = [];
      if (name !== 'fresh')
        for (const l of chapterLevels(1).slice(0, 9)) {
          const r = emptyLevelRecord();
          r.done = true;
          r.completions = 1;
          r.bestTime = 300;
          r.shard = name !== 'nine' || l.id !== 'c1-04';
          if (name === 'pages' && l.id === 'c1-01') r.pages = ['c1-01-page-1', 'c1-01-page-3'];
          if (name === 'pages' && l.id === 'c1-09') r.pages = ['c1-09-page-1'];
          c.levels[l.id] = r;
        }
      refresh();
    },
    play(id) {
      story.getState().set({ kind: 'cinematic', id, replay: true, then: () => story.getState().set(null) });
    },
    assembly(chapter = 1, replay = true) {
      story.getState().set({ kind: 'assembly', chapter, replay, then: () => story.getState().set(null) });
    },
    archive: (chapter = 1) => openArchive(chapter),
    view: () => story.getState().view?.kind ?? null,
    seen: () => [...game.save.data.campaign.storySeen],
    owned: () => ownedWeapons(game.save.data),
    state: (chapter = 1) => weaponAssembly(game.save.data, chapter).state,
    close: () => story.getState().set(null),
    hold: (on) => story.setState({ hold: on }),
  };
  (window as unknown as { __vsStory?: StoryDebug }).__vsStory = api;
  return () => {
    const w = window as unknown as { __vsStory?: StoryDebug };
    if (w.__vsStory === api) delete w.__vsStory;
  };
}
