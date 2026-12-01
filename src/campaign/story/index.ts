/**
 * The story layer: the words of each chapter (ch1.ts …), and the rules for when they are shown.
 *
 * Public API
 *   STORIES                         every chapter's story module, in order
 *   chapterStory(chapter)           one chapter's story (undefined until it is written)
 *   storyLine(cueId)                the line for a comms cue: a StoryLine, null (cut), or undefined
 *   applyStory(zoneId, data)        put a built zone's comms in their final words (buildZone calls it)
 *   storyPage(id) / levelPages(id)  a page's text; the pages a level holds, in order
 *   cinematic(id)                   a panel sequence
 *   cinematicsOf(chapter)           a chapter's sequences in story order
 *   beforeLevel(levelId)            the sequence that plays before a level starts (opening, boss)
 *   afterLevel(levelId)             the sequence that plays when a level is first finished (ending)
 *   assemblyCinematic(weapon)       a weapon's assembly sequence
 *   hasSeen(save, id) / markSeen(save, id)
 *   pendingAssembly(save)           the first chapter whose weapon is ready to assemble, or null
 *   claimWeapon(save, chapter)      the assembly fired or was skipped: the weapon is now owned
 *
 * Ownership rule (docs/campaign/04, "Unlock sequence"): a chapter's weapon is owned only after its
 * assembly has played or been skipped. Finishing the chapter with all ten shards makes it 'ready'
 * (campaign/progress weaponAssembly); `claimWeapon` is the one place it becomes owned in play.
 */
import { CHAPTER_WEAPON, WEAPON_IDS, type ChapterId, type WeaponId } from '../contract';
import type { LevelData } from '../../levels/types';
import { weaponAssembly } from '../progress';
import type { CampaignBlocks } from '../saveBlocks';
import { CH1 } from './ch1';
import { CH2 } from './ch2';
import { CH3 } from './ch3';
import { CH4, CH5, CH6 } from './ch456';
import type { ChapterStory, Cinematic, StoryLine, StoryPage } from './types';
import { mergedLevelId } from '../levels';

export type * from './types';

export const STORIES: readonly ChapterStory[] = [CH1, CH2, CH3, CH4, CH5, CH6]; // chapter 2 (maren); chapter 3 (emberlock)

export const chapterStory = (chapter: ChapterId): ChapterStory | undefined =>
  STORIES.find((s) => s.chapter === chapter);

const LINES = new Map<string, StoryLine | null>();
const EXTRA = new Map<string, { id: string; on: string; line: StoryLine }[]>();
const PAGES = new Map<string, StoryPage>();
const CINEMATICS = new Map<string, Cinematic>();
for (const s of STORIES) {
  for (const lc of Object.values(s.comms)) {
    for (const [id, line] of Object.entries(lc.lines)) LINES.set(id, line);
    for (const x of lc.extra ?? []) {
      const list = EXTRA.get(x.zone) ?? [];
      list.push({ id: x.id, on: x.on, line: x.line });
      EXTRA.set(x.zone, list);
    }
  }
  // five levels a chapter: a page or sequence written for one of the original ten belongs to the
  // run that holds it now ('c1-10' → 'c1-05')
  for (const p of s.pages) {
    p.level = mergedLevelId(p.level);
    PAGES.set(p.id, p);
  }
  for (const c of s.cinematics) {
    if (c.level) c.level = mergedLevelId(c.level);
    CINEMATICS.set(c.id, c);
  }
}

/** The line for a comms cue: its words, `null` when the story cuts it, undefined when it has none. */
export const storyLine = (cueId: string): StoryLine | null | undefined => LINES.get(cueId);

/**
 * Put a built zone's comms in their final words: each cue the level places takes its line from
 * the story (a cue the story cuts is removed), and the story's extra cues for this zone are added.
 * A cue the story has no line for keeps its author's draft (the data tests flag it). Idempotent.
 */
export function applyStory(zoneId: string, data: LevelData): LevelData {
  const c = data.campaign;
  if (!c) return data;
  const out = [];
  for (const cue of c.comms ?? []) {
    const line = LINES.get(cue.id);
    if (line === null) continue;
    out.push(line ? { ...cue, who: line.who, text: line.text } : cue);
  }
  for (const x of EXTRA.get(zoneId) ?? [])
    if (!out.some((q) => q.id === x.id)) out.push({ id: x.id, who: x.line.who, text: x.line.text, on: x.on });
  if (out.length || c.comms) c.comms = out;
  return data;
}

export const storyPage = (id: string): StoryPage | undefined => PAGES.get(id);
export const levelPages = (levelId: string): StoryPage[] =>
  STORIES.flatMap((s) => s.pages.filter((p) => p.level === levelId));

export const cinematic = (id: string): Cinematic | undefined => CINEMATICS.get(id);
/** A chapter's sequences in the order the story meets them. */
export const cinematicsOf = (chapter: ChapterId): Cinematic[] => {
  const order = { opening: 0, boss: 1, ending: 2, assembly: 3 } as const;
  const list = chapterStory(chapter)?.cinematics ?? [];
  return [...list].sort(
    (a, b) =>
      order[a.kind] - order[b.kind] ||
      (a.level ?? '').localeCompare(b.level ?? '') ||
      list.indexOf(a) - list.indexOf(b),
  );
};
export const beforeLevel = (levelId: string): Cinematic | undefined =>
  [...CINEMATICS.values()].find((c) => (c.kind === 'opening' || c.kind === 'boss') && c.level === levelId);
export const afterLevel = (levelId: string): Cinematic | undefined =>
  [...CINEMATICS.values()].find((c) => c.kind === 'ending' && c.level === levelId);
export const assemblyCinematic = (weapon: WeaponId): Cinematic | undefined =>
  [...CINEMATICS.values()].find((c) => c.kind === 'assembly' && c.weapon === weapon);

// ----- seen -----------------------------------------------------------------------------------
export const hasSeen = (save: CampaignBlocks, id: string): boolean => save.campaign.storySeen.includes(id);

/** Record a sequence as shown (or skipped). Returns true when it was not recorded before. */
export function markSeen(save: CampaignBlocks, id: string): boolean {
  if (!id || id.length > 64 || save.campaign.storySeen.includes(id)) return false;
  save.campaign.storySeen.push(id);
  return true;
}

// ----- weapon assembly ------------------------------------------------------------------------
/** The first chapter whose weapon is ready to assemble (final level done, all ten shards, not owned). */
export function pendingAssembly(save: CampaignBlocks): ChapterId | null {
  for (const s of [1, 2, 3, 4, 5, 6] as ChapterId[]) if (weaponAssembly(save, s).state === 'ready') return s;
  return null;
}

/**
 * The chapter's assembly has played or been skipped: its weapon is owned from now on, and the
 * assembly is recorded as seen. Only a weapon that is ready can be claimed; false otherwise.
 */
export function claimWeapon(save: CampaignBlocks, chapter: ChapterId): boolean {
  if (weaponAssembly(save, chapter).state !== 'ready') return false;
  const weapon = CHAPTER_WEAPON[chapter];
  save.campaign.weapons.push(weapon);
  save.campaign.weapons.sort((a, b) => WEAPON_IDS.indexOf(a) - WEAPON_IDS.indexOf(b));
  markSeen(save, `assembly:${weapon}`);
  return true;
}
