/**
 * The story layer's data types (docs/campaign/01, "How the story is told").
 *
 * A chapter's story is one data module (`ch1.ts`, later `ch2.ts` …) holding every word the chapter
 * says: the text of each comms cue its levels place, the text of each page they hide, its panel
 * cinematics and its "story so far". Levels place cues and pages by id; the words live here.
 * Nothing in this folder draws anything: the panel art is named by id and drawn by src/ui/story.
 */
import type { ChapterId, CommsCue, WeaponId } from '../contract';

export type Speaker = CommsCue['who'];

/** One comms caption: who speaks, and at most twenty words. */
export interface StoryLine {
  who: Speaker;
  text: string;
}

/**
 * A level's comms, by cue id. `null` cuts a cue the level places (kept out of the budget of eight).
 * `extra` adds cues the level does not place itself: they fire on a named zone event only.
 */
export interface LevelComms {
  lines: Record<string, StoryLine | null>;
  extra?: { zone: string; id: string; on: string; line: StoryLine }[];
}

/** What a page is, in the world: it decides the card it is drawn on in the Archive. */
export type PageKind = 'postbox' | 'ledger' | 'notice' | 'tag' | 'log' | 'mural' | 'card' | 'letter';

/** A collectible story page: one or two sentences. */
export interface StoryPage {
  id: string;
  /** The level that holds it ('c1-01'). */
  level: string;
  kind: PageKind;
  /** Where it was found, as the card's heading ("Postbox, Laundry Terraces"). */
  title: string;
  text: string;
}

/** A slow camera move across one panel: where the view starts and ends (x, y in % of the panel; zoom). */
export interface PanelCamera {
  from: [number, number, number];
  to: [number, number, number];
}

/** One comic panel of a cinematic. */
export interface PanelDef {
  /** The illustration, by id (src/ui/story/panelArt.tsx draws it). */
  art: string;
  /** The narration box (top left). */
  caption?: string;
  /** A spoken line (a speech balloon or a comms strip). */
  line?: StoryLine;
  camera?: PanelCamera;
  /** How long the panel holds before the next, in seconds (default 5.5). */
  seconds?: number;
}

export type CinematicKind = 'opening' | 'ending' | 'boss' | 'assembly';

/** A panel sequence: three to six panels, skippable, played once (its id goes into storySeen). */
export interface Cinematic {
  /** Saved in `campaign.storySeen` once it has been shown or skipped ('c1-open'). */
  id: string;
  chapter: ChapterId;
  kind: CinematicKind;
  /** Its name in the Archive. */
  title: string;
  /** The level it opens (opening, boss) or closes (ending). */
  level?: string;
  /** For an assembly: the weapon it makes. */
  weapon?: WeaponId;
  panels: PanelDef[];
}

export interface ChapterStory {
  chapter: ChapterId;
  /** Comms by level id. */
  comms: Record<string, LevelComms>;
  pages: StoryPage[];
  cinematics: Cinematic[];
  /** The Archive's "story so far", shown once the chapter is complete. */
  sofar: string[];
}
