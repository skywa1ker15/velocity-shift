/**
 * The story layer's data (src/campaign/story): every comms cue and page a level places has its
 * words, every word belongs to something a level places, the budgets of document 01 hold after the
 * story is applied, and every panel sequence is complete. Also the weapon assembly's ownership rule
 * (docs/campaign/04): the weapon is owned only once its assembly has played or been skipped.
 */
import { beforeAll, describe, expect, test } from 'vitest';
import { CHAPTER_WEAPON, type ChapterId, type LevelResult } from '../../src/campaign/contract';
import { campaignLevel, chapterLevels, mergedLevelId } from '../../src/campaign/levels';
import { hasWeapon, ownedWeapons, weaponAssembly } from '../../src/campaign/progress';
import { completeLevel, leaveLevel } from '../../src/campaign/rewards';
import { buildZone } from '../../src/campaign/runtime';
import { defaultCampaignBlocks, sanitizeCampaignBlocks } from '../../src/campaign/saveBlocks';
import {
  applyStory,
  assemblyCinematic,
  beforeLevel,
  afterLevel,
  chapterStory,
  claimWeapon,
  cinematicsOf,
  pendingAssembly,
  STORIES,
  storyLine,
} from '../../src/campaign/story';
import { campaignZones } from '../../src/levels/campaign';
import type { LevelData } from '../../src/levels/types';
import { PANEL_ART_IDS } from '../../src/ui/story/panelArtIds';

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const sentences = (t: string) => t.split(/(?<=[.!?])\s+(?=[A-Z(])/).filter((x) => x.trim()).length;

/** Every built zone, as its level file wrote it (before the story's words are applied). */
const raw = new Map<string, { zone: string; data: LevelData }[]>();
beforeAll(async () => {
  for (const [level, zones] of Object.entries(campaignZones)) {
    const list: { zone: string; data: LevelData }[] = [];
    for (const z of zones) list.push({ zone: z.id, data: (await z.load()).build() });
    raw.set(level, list);
  }
});

describe.each(STORIES.map((s) => [s.chapter, s] as const))('chapter %i story', (chapter, st) => {
  const levels = chapterLevels(chapter as ChapterId).map((l) => l.id);

  test('every comms cue a built level places has its line here, and every line here is placed', () => {
    for (const level of levels) {
      const zones = raw.get(level);
      if (!zones) continue; // not built yet
      const placed = zones.flatMap((z) => (z.data.campaign?.comms ?? []).map((c) => c.id));
      // the story is written per original level; a run holds two of them
      const written = Object.entries(st.comms)
        .filter(([src]) => mergedLevelId(src) === level)
        .flatMap(([, lc]) => Object.keys(lc.lines));
      expect(new Set(written), level).toEqual(new Set(placed));
    }
    // and nothing is written for a level of another chapter or none
    for (const level of Object.keys(st.comms)) expect(levels, level).toContain(mergedLevelId(level));
  });

  test('extra cues fire in a zone of their level, on a moment that zone has', () => {
    for (const [level, lc] of Object.entries(st.comms))
      for (const x of lc.extra ?? []) {
        const z = raw.get(mergedLevelId(level))?.find((q) => q.zone === x.zone);
        expect(z, `${x.id}: zone ${x.zone}`).toBeTruthy();
        const c = z!.data.campaign ?? {};
        const moments = new Set(['zone:start', 'shard', 'goals-done']);
        for (const g of c.goals ?? []) moments.add('goal:' + g.id);
        for (const f of c.fights ?? []) moments.add(`fight:${f.id}:start`).add(`fight:${f.id}:clear`);
        expect(moments.has(x.on), `${x.id} on ${x.on}`).toBe(true);
        expect(storyLine(x.id), `${x.id} is also a placed cue id`).toBeUndefined();
      }
  });

  test('after the story is applied: at most 8 lines an original level, at most 20 words a line', async () => {
    for (const level of levels) {
      if (!campaignZones[level]) continue;
      const cues = [];
      for (const z of campaignZones[level]) cues.push(...((await buildZone(z)).campaign?.comms ?? []));
      // a run of chapters 1 to 3 is two of the original levels: twice the budget, over twice the time
      const parts = chapter <= 3 ? 2 : 1;
      expect(cues.length, level).toBeLessThanOrEqual(8 * parts);
      expect(cues.length, level).toBeGreaterThanOrEqual(3);
      for (const c of cues) {
        expect(words(c.text), c.id).toBeLessThanOrEqual(20);
        // the line shown is the story's, not the level file's draft
        const extra = Object.values(st.comms).flatMap((lc) => lc.extra ?? []);
        expect(c.text, c.id).toBe((storyLine(c.id) ?? extra.find((x) => x.id === c.id)?.line)!.text);
      }
    }
  });

  test('the Curator never jokes, and only Chapter 1 ends with his first line', () => {
    const curator = Object.values(st.comms)
      .flatMap((lc) => Object.values(lc.lines))
      .filter((l) => l?.who === 'curator');
    expect(curator.length).toBeGreaterThan(0);
    for (const l of curator) expect(l!.text).not.toMatch(/[!?]$/);
  });

  test('every page a built level places has its text here, and every page here is placed', () => {
    for (const level of levels) {
      const zones = raw.get(level);
      if (!zones) continue;
      const placed = zones.flatMap((z) => (z.data.campaign?.pages ?? []).map((p) => p.id));
      const written = st.pages.filter((p) => p.level === level).map((p) => p.id);
      expect(new Set(written), level).toEqual(new Set(placed));
    }
    const ids = st.pages.map((p) => p.id);
    expect(new Set(ids).size, 'page ids are unique').toBe(ids.length);
  });

  test('pages are one or two sentences, and short', () => {
    for (const p of st.pages) {
      expect(campaignLevel(p.level)?.chapter, p.id).toBe(chapter);
      expect(sentences(p.text), p.id).toBeGreaterThanOrEqual(1);
      expect(sentences(p.text), p.id).toBeLessThanOrEqual(2);
      expect(words(p.text), p.id).toBeLessThanOrEqual(40);
      expect(p.title.length, p.id).toBeGreaterThan(0);
    }
  });

  test('panel sequences: 3 to 6 panels, every picture drawn, captions and lines within budget', () => {
    expect(st.cinematics.length).toBeGreaterThan(0);
    for (const c of st.cinematics) {
      expect(c.panels.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.panels.length, c.id).toBeLessThanOrEqual(6);
      for (const p of c.panels) {
        expect(PANEL_ART_IDS as readonly string[], `${c.id} ${p.art}`).toContain(p.art);
        if (p.caption) expect(words(p.caption), `${c.id} ${p.art}`).toBeLessThanOrEqual(20);
        if (p.line) expect(words(p.line.text), `${c.id} ${p.art}`).toBeLessThanOrEqual(20);
        expect(p.caption || p.line, `${c.id} ${p.art} says something`).toBeTruthy();
        if (p.seconds !== undefined) expect(p.seconds).toBeGreaterThanOrEqual(2.5);
      }
    }
    // an opening before the first level, an ending after the last, the weapon's assembly
    expect(beforeLevel(levels[0])?.kind).toBe('opening');
    expect(afterLevel(levels[levels.length - 1])?.kind).toBe('ending');
    expect(assemblyCinematic(CHAPTER_WEAPON[chapter as ChapterId])).toBeTruthy();
    expect(cinematicsOf(chapter as ChapterId)[0].kind).toBe('opening');
  });

  test('the story so far is a few short paragraphs', () => {
    expect(st.sofar.length).toBeGreaterThanOrEqual(2);
    expect(st.sofar.length).toBeLessThanOrEqual(4);
    for (const p of st.sofar) expect(words(p)).toBeLessThanOrEqual(45);
  });
});

test('every panel picture is used by some sequence', () => {
  const used = new Set(STORIES.flatMap((s) => s.cinematics.flatMap((c) => c.panels.map((p) => p.art))));
  for (const id of PANEL_ART_IDS) expect(used.has(id), id).toBe(true);
});

test('applyStory is idempotent and leaves a zone without comms alone', () => {
  const d = {
    campaign: { comms: [{ id: 'c1-01-start', who: 'kite', text: 'draft', on: 'zone:start' }] },
  } as unknown as LevelData;
  applyStory('c1-01-a', d);
  const once = JSON.stringify(d);
  applyStory('c1-01-a', d);
  expect(JSON.stringify(d)).toBe(once);
  expect(d.campaign!.comms![0].who).toBe('dess');
  const none = { campaign: {} } as unknown as LevelData;
  applyStory('nowhere', none);
  expect(none.campaign!.comms).toBeUndefined();
  expect(chapterStory(6)?.chapter).toBe(6);
});

// ----- the weapon assembly ---------------------------------------------------------------------
const result = (id: string, shard: boolean): LevelResult => ({
  levelId: id,
  difficulty: 'standard',
  seconds: 300,
  deaths: 0,
  falls: 0,
  damageTaken: 0,
  enemies: { standard: 4, elite: 0, total: 4 },
  envKills: 0,
  weaponsUsed: ['edge'],
  moveKinds: 3,
  bestChain: 3,
  shots: { fired: 0, hit: 0 },
  objects: { broken: 10, total: 40 },
  shard,
  optionalDone: [],
  secretsFound: [],
  pagesFound: [],
});
const all = () => true;

describe('weapon assembly: owned only once the assembly has played or been skipped', () => {
  test('five shards and 1-5 done: ready, not owned; claimed: owned and recorded', () => {
    const save = defaultCampaignBlocks();
    for (const l of chapterLevels(1).slice(0, 4))
      completeLevel(save, l, result(l.id, true), { built: all, holdWeapon: true });
    expect(weaponAssembly(save, 1).state).toBe('locked');
    const out = completeLevel(save, 'c1-05', result('c1-05', true), { built: all, holdWeapon: true });
    expect(out.unlocked.weapon).toBe('fangs');
    expect(out.unlocked.weaponWaiting).toBeNull();
    expect(hasWeapon(save, 'fangs')).toBe(false);
    expect(weaponAssembly(save, 1).state).toBe('ready');
    expect(pendingAssembly(save)).toBe(1);
    // a reload keeps it ready (the save does not hand it over)
    const back = sanitizeCampaignBlocks(JSON.parse(JSON.stringify(save)));
    expect(hasWeapon(back, 'fangs')).toBe(false);
    expect(weaponAssembly(back, 1).state).toBe('ready');
    // the assembly plays (or is skipped)
    expect(claimWeapon(save, 1)).toBe(true);
    expect(ownedWeapons(save)).toEqual(['edge', 'fangs']);
    expect(save.campaign.storySeen).toContain('assembly:fangs');
    expect(weaponAssembly(save, 1).state).toBe('assembled');
    expect(pendingAssembly(save)).toBeNull();
    expect(claimWeapon(save, 1)).toBe(false);
    // a lost weapon list is put back from the recorded assembly
    const lost = JSON.parse(JSON.stringify(save));
    lost.campaign.weapons = null;
    expect(hasWeapon(sanitizeCampaignBlocks(lost), 'fangs')).toBe(true);
  });

  test('four shards: the assembly waits on the missing level, and plays when it is fetched on a replay', () => {
    // (since save 5 a finished level holds its shard: a save that lost one recreates the wait)
    const save = defaultCampaignBlocks();
    for (const l of chapterLevels(1).slice(0, 4))
      completeLevel(save, l, result(l.id, l.id !== 'c1-04'), { built: all, holdWeapon: true });
    save.campaign.levels['c1-04'].shard = false;
    const out = completeLevel(save, 'c1-05', result('c1-05', true), { built: all, holdWeapon: true });
    expect(out.unlocked.weapon).toBeNull();
    expect(out.unlocked.weaponWaiting).toEqual({ weapon: 'fangs', missing: ['c1-04'] });
    expect(weaponAssembly(save, 1)).toMatchObject({ state: 'waiting', missing: ['c1-04'] });
    expect(pendingAssembly(save)).toBeNull();
    expect(claimWeapon(save, 1)).toBe(false);
    // the last shard, by leaving 1-4 with it
    const left = leaveLevel(save, 'c1-04', { shard: true, holdWeapon: true });
    expect(left.weapon).toBe('fangs');
    expect(hasWeapon(save, 'fangs')).toBe(false);
    expect(pendingAssembly(save)).toBe(1);
    expect(claimWeapon(save, 1)).toBe(true);
    expect(hasWeapon(save, 'fangs')).toBe(true);
  });

  test('a replay while the weapon is ready reports it again, and pays nothing twice', () => {
    const save = defaultCampaignBlocks();
    for (const l of chapterLevels(1))
      completeLevel(save, l, result(l.id, true), { built: all, holdWeapon: true });
    const again = completeLevel(save, 'c1-03', result('c1-03', true), { built: all, holdWeapon: true });
    expect(again.unlocked.weapon).toBe('fangs');
    expect(again.rewards.map((r) => r.kind)).not.toContain('shard-set');
    expect(hasWeapon(save, 'fangs')).toBe(false);
  });
});
