/**
 * The progression milestone: automatic shards, campaign achievements, the shop's weapon rule and
 * skins, the save migration to version 5, Evolve's carry cap, the wrong-way detector, the Chapter 1
 * encounter pass and the Mason's armour.
 */
import { describe, expect, test } from 'vitest';
import { withAchievements } from '../../src/campaign/achievementOutcome';
import {
  ACH_CREDITS,
  achievementState,
  bumpStat,
  campaignAchievement,
  campaignAchievements,
  checkCampaignAchievements,
  recordRunStats,
} from '../../src/campaign/achievements-all';
import { chapterLevels, campaignLevel } from '../../src/campaign/levels';
import { hasShard, hasSeeker, shardCount, weaponAssembly } from '../../src/campaign/progress';
import { completeLevel, CREDITS } from '../../src/campaign/rewards';
import { EVO_CARRY_CAP, temperCarry } from '../../src/campaign/runtime/CampaignSession';
import { WrongWay, WARN_AFTER } from '../../src/campaign/runtime/wrongWay';
import { sanitizeCampaignBlocks } from '../../src/campaign/saveBlocks';
import { buy, canBuy, equip, itemStatus, shopItems } from '../../src/campaign/shop';
import { FINISH_LOOK_IDS, finishTint } from '../../src/character/weaponFinish';
import { mason } from '../../src/combat/kinds/mason';
import { newBlow, type BlowResult } from '../../src/combat/types';
import { EFFECT_LOOKS, TRAIL_LOOKS } from '../../src/fx/cosmetics';
import { zonesOf } from '../../src/levels/campaign';
import { ENCOUNTER_MIX } from '../../src/levels/campaign/encounters';
import { defaultSave, upgradeSave } from '../../src/save/SaveSystem';
import { sampleResult } from '../../src/ui/campaign/samples';

const all = () => true;
const finish = (save: ReturnType<typeof defaultSave>, id: string, shard = false) => {
  const level = campaignLevel(id)!;
  const result = sampleResult(level, 'good', { shard });
  const outcome = completeLevel(save, level, result, { built: all });
  recordRunStats(save, result);
  return withAchievements(outcome, checkCampaignAchievements(save, { level, result, outcome }));
};

describe('Keystone shards unlock when a level is finished', () => {
  test('finishing pays the shard once; finding it pays the Seeker bonus once; replays pay neither', () => {
    const save = defaultSave();
    const a = finish(save, 'c1-01');
    expect(a.shard).toBe('unlocked');
    expect(a.seeker).toBe('missed');
    expect(hasShard(save, 'c1-01')).toBe(true);
    expect(hasSeeker(save, 'c1-01')).toBe(false);
    const b = finish(save, 'c1-01', true);
    expect(b.shard).toBe('held');
    expect(b.seeker).toBe('found');
    expect(b.rewards.filter((r) => r.kind === 'shard')).toHaveLength(0);
    expect(b.rewards.find((r) => r.kind === 'seeker')?.credits).toBe(CREDITS.seeker);
    const c = finish(save, 'c1-01', true);
    expect(c.rewards.some((r) => r.kind === 'shard' || r.kind === 'seeker')).toBe(false);
    expect(shardCount(save, 1)).toBe(1);
  });

  test("finishing the chapter holds all five shards, so the chapter's weapon is ready at once", () => {
    const save = defaultSave();
    for (const l of chapterLevels(1)) finish(save, l.id);
    expect(shardCount(save, 1)).toBe(5);
    expect(save.campaign.weapons).toContain('fangs');
    expect(weaponAssembly(save, 1).state).toBe('assembled');
  });
});

describe('save version 5', () => {
  test('a version-4 save keeps everything; finished levels gain their shard, found shards count as Seeker finds', () => {
    const v4 = {
      version: 4,
      campaign: {
        levels: {
          'c1-01': { done: true, completions: 2, bestTime: 200, bestRank: 'A', bestScore: 760, shard: true },
          'c1-02': { done: true, completions: 1, bestTime: 240, bestRank: 'C', bestScore: 400, shard: false },
        },
        weapons: ['edge'],
        lastWeapon: 'edge',
        difficulty: 'hard',
        chaptersDone: [],
        shardSets: [],
        storySeen: ['x'],
      },
      wallet: { credits: 1234, earnedTotal: 1500, spentTotal: 266 },
      owned: ['finish-edge-gilt'],
      loadout: { edge: { tier: 1, finish: 'finish-edge-gilt' } },
      achievements: { 'first-steps': 5 },
    };
    const s = upgradeSave(v4);
    expect(s.version).toBe(5);
    expect(s.campaign.levels['c1-01']).toMatchObject({
      done: true,
      shard: true,
      seeker: true,
      bestRank: 'A',
    });
    expect(s.campaign.levels['c1-02']).toMatchObject({ done: true, shard: true, seeker: false });
    expect(s.wallet).toEqual({ credits: 1234, earnedTotal: 1500, spentTotal: 266 });
    expect(s.owned).toEqual(['finish-edge-gilt']);
    expect(s.loadout.edge.finish).toBe('finish-edge-gilt');
    expect(s.campaign.difficulty).toBe('hard');
    expect(s.campaign.stats).toEqual({});
    expect(s.achievements['first-steps']).toBe(5);
    // the shard of 1-2 is held now, and its next completion does not pay for it again
    const o = completeLevel(s, 'c1-02', sampleResult(campaignLevel('c1-02')!, 'good'), { built: all });
    expect(o.rewards.some((r) => r.kind === 'shard')).toBe(false);
  });

  test('stats keep whole, named counts and drop anything else', () => {
    const b = sanitizeCampaignBlocks({
      campaign: { stats: { kills: 12.7, 'kills:mason': 2, bad: -3, 'no spaces': 4, x: 'y' } },
    });
    expect(b.campaign.stats).toEqual({ kills: 12, 'kills:mason': 2 });
  });
});

describe('campaign achievements', () => {
  test('ids are unique and namespaced; every one has a tier, a category and a way to be earned', () => {
    const defs = campaignAchievements();
    expect(defs.length).toBeGreaterThanOrEqual(30);
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    for (const d of defs) {
      expect(d.id.startsWith('c:')).toBe(true);
      expect(ACH_CREDITS[d.tier]).toBeGreaterThan(0);
      expect(!!d.test || (d.goal !== undefined && !!d.progress), d.id).toBe(true);
      expect(d.name.length).toBeGreaterThan(2);
      expect(d.desc.length).toBeGreaterThan(8);
    }
    // nothing for chapters that are not in the game yet
    expect(defs.some((d) => (d.chapter ?? 1) > 3)).toBe(false);
  });

  test('a level achievement is earned with the level, pays once, and shows on the results', () => {
    const save = defaultSave();
    const o = finish(save, 'c1-01');
    expect(o.achievements?.map((a) => a.id)).toContain('c:c1-01');
    const line = o.rewards.find((r) => r.kind === 'achievement' && r.label.includes(campaignAchievement('c:c1-01')!.name));
    expect(line?.credits).toBe(ACH_CREDITS.bronze);
    // the outcome's balance is the wallet's
    expect(o.balance).toBe(save.wallet.credits);
    expect(save.achievements['c:c1-01']).toBeGreaterThan(0);
    const again = finish(save, 'c1-01');
    expect(again.achievements ?? []).toEqual([]);
  });

  test('counters persist in the save and drive progress; locked until the chapter opens', () => {
    const save = defaultSave();
    const def = campaignAchievement('c:skitter-50')!;
    expect(achievementState(save, def)).toMatchObject({ state: 'open', progress: 0, goal: 50 });
    recordRunStats(save, {
      ...sampleResult(campaignLevel('c1-03')!, 'good'),
      kills: { skitter: 20, stalker: 4 },
    });
    expect(save.campaign.stats['kills:skitter']).toBe(20);
    expect(save.campaign.stats.kills).toBeGreaterThan(0);
    expect(achievementState(save, def).progress).toBe(20);
    // the stats survive a save round trip
    const back = upgradeSave(JSON.parse(JSON.stringify(save)));
    expect(back.campaign.stats['kills:skitter']).toBe(20);
  });

  test('shop and weapon achievements come from what the save holds', () => {
    const save = defaultSave();
    save.wallet.credits = 5000;
    expect(buy(save, 'finish-edge-gilt').ok).toBe(true);
    expect(equip(save, 'finish-edge-gilt').ok).toBe(true);
    bumpStat(save, 'equips');
    const got = checkCampaignAchievements(save).map((e) => e.def.id);
    expect(got).toEqual(expect.arrayContaining(['c:shop-first', 'c:equip']));
    expect(checkCampaignAchievements(save)).toEqual([]);
  });

  test('a secret is hidden by the screen, not by the rules: the Gatekeeper untouched', () => {
    const save = defaultSave();
    for (const l of chapterLevels(1).slice(0, 4)) finish(save, l.id);
    const level = campaignLevel('c1-05')!;
    const result = { ...sampleResult(level, 'perfect'), damageTaken: 0, deaths: 0 };
    const outcome = completeLevel(save, level, result, { built: all });
    const ids = checkCampaignAchievements(save, { level, result, outcome }).map((e) => e.def.id);
    expect(ids).toEqual(expect.arrayContaining(['c:gatekeeper-clean', 'c:ch1', 'c:c1-05']));
    expect(campaignAchievement('c:gatekeeper-clean')!.secret).toBe(true);
  });
});

describe('the shop', () => {
  test("skins for a weapon not unlocked cannot be bought; the sword's can; any purchase is final and kept", () => {
    const save = defaultSave();
    save.wallet.credits = 2000;
    expect(canBuy(save, 'finish-fangs-tide')).toMatchObject({ ok: false, reason: 'weapon-locked' });
    expect(itemStatus(save, 'finish-fangs-tide')?.state).toBe('locked');
    expect(buy(save, 'finish-edge-slate').ok).toBe(true);
    expect(save.wallet.credits).toBe(1700);
    expect(buy(save, 'finish-edge-slate')).toMatchObject({ ok: false, reason: 'already-owned' });
    // the Fangs unlocked: their skins open
    save.campaign.weapons.push('fangs');
    expect(canBuy(save, 'finish-fangs-tide').ok).toBe(true);
    // not enough Credits: nothing changes
    save.wallet.credits = 100;
    expect(buy(save, 'finish-fangs-tide')).toMatchObject({
      ok: false,
      reason: 'not-enough-credits',
      short: 200,
    });
    expect(save.owned).toEqual(['finish-edge-slate']);
  });

  test('every finish, effect and trail sold for the built weapons has a real look', () => {
    for (const w of ['edge', 'fangs'] as const)
      for (const i of shopItems({ category: 'finish', weapon: w })) {
        expect(FINISH_LOOK_IDS, i.id).toContain(i.id);
        const tint = finishTint(i.id)!;
        // it changes the weapon's steel
        expect(tint(w === 'edge' ? 0xa9b6c8 : 0x9fb0c6)).not.toBe(w === 'edge' ? 0xa9b6c8 : 0x9fb0c6);
      }
    for (const i of shopItems({ category: 'effect' })) expect(EFFECT_LOOKS[i.id], i.id).toBeDefined();
    for (const i of shopItems({ category: 'trail' })) expect(TRAIL_LOOKS[i.id], i.id).toBeDefined();
  });
});

describe('Evolve between zones', () => {
  test('what crosses a shift is capped, trimmed from the furthest-raised abilities first', () => {
    const c = {
      levels: { a: 4, b: 4, c: 3, d: 2, e: 1 } as never,
      synergies: [],
      flux: 3,
      power: {},
      aegis: true,
      void: false,
      stats: { byKind: {} } as never,
      peakStreak: 9,
    };
    const t = temperCarry(c);
    const lv = Object.values(t.levels as Record<string, number>);
    expect(lv.reduce((n, v) => n + v, 0)).toBe(EVO_CARRY_CAP);
    // breadth kept: every ability still has a level
    expect(lv.every((v) => v >= 1)).toBe(true);
    expect(t.flux).toBe(3);
    expect(t.aegis).toBe(true);
    // under the cap: untouched
    expect(temperCarry({ ...c, levels: { a: 2, b: 1 } as never }).levels).toEqual({ a: 2, b: 1 });
  });
});

describe('wrong-way detection', () => {
  // a straight route 100 m long down -Z
  const route: [number, number, number][] = [
    [0, 0, 0],
    [0, 0, -50],
    [0, 0, -100],
  ];
  const run = (
    ww: WrongWay,
    from: number,
    to: number,
    speed: number,
    seconds: number,
    suppressed = false,
  ) => {
    let shown = false;
    const steps = Math.round(seconds * 60);
    for (let i = 0; i <= steps; i++) {
      const z = from + ((to - from) * i) / steps;
      const vz = Math.sign(to - from) * speed;
      shown = ww.update(1 / 60, { x: 0, y: 0, z, vx: 0, vz, suppressed });
    }
    return shown;
  };

  test('running back past where you have been warns after a few seconds, and turning round clears it', () => {
    const ww = new WrongWay(route);
    expect(run(ww, 0, -60, 9, 6.6)).toBe(false);
    // back the way they came, fast
    expect(run(ww, -60, -50, 8, 1.2)).toBe(false);
    expect(run(ww, -50, -20, 8, WARN_AFTER + 1)).toBe(true);
    expect(run(ww, -20, -24, 8, 0.7)).toBe(false);
  });

  test('a fight, a shift or a scripted moment suppresses it; so does wandering off the route', () => {
    const ww = new WrongWay(route);
    run(ww, 0, -60, 9, 6.6);
    expect(run(ww, -60, -20, 8, 5, true)).toBe(false);
    const off = new WrongWay(route);
    run(off, 0, -60, 9, 6.6);
    let shown = false;
    for (let i = 0; i < 300; i++)
      shown = off.update(1 / 60, { x: 30, y: 0, z: -60 + i * 0.13, vx: 0, vz: 8, suppressed: false });
    expect(shown).toBe(false);
  });

  test('a short look back, a jump or a small loop does not warn', () => {
    const ww = new WrongWay(route);
    run(ww, 0, -60, 9, 6.6);
    expect(run(ww, -60, -54, 8, 0.75)).toBe(false);
    expect(run(ww, -54, -70, 9, 2)).toBe(false);
  });

  test('a route that doubles back on itself is followed, not confused', () => {
    const there: [number, number, number][] = [
      [0, 0, 0],
      [0, 0, -40],
      [6, 0, -40],
      [6, 0, 0],
    ];
    const ww = new WrongWay(there);
    // the whole route, as authored: out, across, and back
    for (let i = 0; i <= 300; i++)
      ww.update(1 / 60, { x: 0, y: 0, z: -i * (40 / 300), vx: 0, vz: -8, suppressed: false });
    for (let i = 0; i <= 60; i++)
      ww.update(1 / 60, { x: i * 0.1, y: 0, z: -40, vx: 6, vz: 0, suppressed: false });
    let shown = false;
    for (let i = 0; i <= 300; i++)
      shown =
        ww.update(1 / 60, { x: 6, y: 0, z: -40 + i * (40 / 300), vx: 0, vz: 8, suppressed: false }) || shown;
    expect(shown).toBe(false);
    expect(ww.progress.along).toBeGreaterThan(70);
  });
});

describe('the Chapter 1 encounter pass', () => {
  const kindsOf = async (id: string) => {
    const out = new Set<string>();
    for (const z of zonesOf(id)) {
      const d = (await z.load()).build();
      for (const f of d.campaign?.fights ?? [])
        for (const w of f.waves) for (const s of w.spawns) out.add(s.kind);
    }
    return out;
  };

  test('the chapter teaches one thing at a time: Stalkers, then Skitters, the Bulwark, then the Mason', async () => {
    // five runs a chapter: each run is two of the original levels, so each teaches two things
    expect([...(await kindsOf('c1-01'))]).toEqual(['stalker']);
    expect(await kindsOf('c1-02')).toEqual(new Set(['stalker', 'skitter', 'bulwark']));
    expect(await kindsOf('c1-03')).toEqual(new Set(['stalker', 'bulwark', 'skitter', 'mason']));
    expect((await kindsOf('c1-02')).has('mason')).toBe(false);
    expect((await kindsOf('c1-05')).has('gatekeeper')).toBe(true);
    // every entry names a real fight
    const ids = new Set<string>();
    for (let i = 1; i <= 5; i++)
      for (const z of zonesOf(`c1-${String(i).padStart(2, '0')}`))
        for (const f of (await z.load()).build().campaign?.fights ?? []) ids.add(f.id);
    for (const id of Object.keys(ENCOUNTER_MIX)) expect(ids, id).toContain(id);
  });
});

describe('the Mason', () => {
  const hit = (heavy: boolean, from: 'front' | 'back', phase = 'pursue', attack = '') => {
    const e = { pos: { x: 0, y: 0, z: 0 }, fx: 0, fz: -1, phase, attack, poise: 0 } as never;
    const b = { ...newBlow(), by: 'edge' as const, heavy, damage: 2, fx: 0, fz: from === 'front' ? -2 : 2 };
    const r = { damage: 2 } as BlowResult;
    mason.resolve!(e, b, r, null as never);
    return r.damage;
  };
  test('its stone front turns light blows; heavy blows and blows from behind land in full; the opening doubles everything', () => {
    expect(hit(false, 'front')).toBe(1);
    expect(hit(true, 'front')).toBe(2);
    expect(hit(false, 'back')).toBe(2);
    expect(hit(false, 'front', 'recover', 'slam')).toBe(4);
  });
});
