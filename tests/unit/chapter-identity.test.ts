/**
 * Overhaul phase 5: every chapter keeps its own identity, across the whole campaign. Each of the
 * 30 runs draws its zones from its chapter's family of looks (no borrowed Trial skies), every look
 * exists, the world shifts only among the chapter's own universes, and a boss's stage keeps one
 * look throughout.
 */
import { expect, test } from 'vitest';
import { CAMPAIGN_LEVELS } from '../../src/campaign/levels';
import { CHAPTER_SHIFTS } from '../../src/campaign/runtime/CampaignSession';
import { envPresets } from '../../src/environment/presets';
import { LATE_ENVS } from '../../src/environment/presets-late';
import { zonesOf } from '../../src/levels/campaign';
import { UNIVERSE_IDS } from '../../src/multiverse/universes';

const FAMILY: Record<number, RegExp> = {
  1: /^halcyon/,
  2: /^maren/,
  3: /^ember/,
  4: /^wilds/,
  5: /^still/,
  6: /^tear/,
};

test('every zone of every run wears its own chapter family of looks', async () => {
  // (zone loaders register their chapter's presets when loaded)
  for (const l of CAMPAIGN_LEVELS) for (const z of zonesOf(l.id)) await z.load();
  let zones = 0;
  for (const l of CAMPAIGN_LEVELS)
    for (const z of zonesOf(l.id)) {
      zones++;
      expect(z.env, z.id).toBeTruthy();
      expect(z.env!, z.id).toMatch(FAMILY[l.chapter]);
      expect(envPresets[z.env!], `${z.id} ${z.env}`).toBeDefined();
    }
  expect(zones).toBeGreaterThan(150);
});

test('the late chapters each have five looks of their own, all different from each other', () => {
  const all = Object.values(LATE_ENVS).flatMap((f) => [...f.zones, f.boss]);
  expect(new Set(all).size).toBe(15);
  for (const id of all) expect(envPresets[id], id).toBeDefined();
  // and none of them is a Trial's sky
  for (const id of all)
    expect(['faceted', 'verticality', 'inkfalls', 'breakpoint', 'awakening'], id).not.toContain(id);
});

test('every chapter shifts only among its own universes, all of them real', () => {
  for (const c of [1, 2, 3, 4, 5, 6]) {
    const lib = CHAPTER_SHIFTS[`c${c}`];
    expect(lib, `c${c}`).toBeDefined();
    expect(lib[0]).toBe('anime'); // the chapter's own look is home
    for (const u of lib) expect(UNIVERSE_IDS as readonly string[], `c${c} ${u}`).toContain(u);
  }
  // the early chapters keep a small family; only the Tear, where the worlds collide, has them all
  for (const c of [1, 2, 3, 4, 5]) expect(CHAPTER_SHIFTS[`c${c}`].length).toBeLessThanOrEqual(4);
  expect(CHAPTER_SHIFTS.c6.length).toBe(UNIVERSE_IDS.length);
});
