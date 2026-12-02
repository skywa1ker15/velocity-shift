import { describe, expect, test } from 'vitest';
import { RANKS, type LevelResult, type RankKind } from '../../src/campaign/contract';
import { CAMPAIGN_LEVELS, campaignLevel, defaultPar, type CampaignLevelMeta } from '../../src/campaign/levels';
import {
  RANK_AT,
  RANK_WEIGHTS,
  rankIndex,
  rankOf,
  scoreLevel,
  timeValue,
  type ScoreContext,
  type ScorePartId,
} from '../../src/campaign/scoring';

/**
 * One level of each rank kind. The five-a-chapter campaign plays every run as 'mixed' (two levels
 * back to back) or 'boss', so the other kinds are real runs with their kind set, as the scorer
 * still supports them.
 */
const KINDED: Record<string, CampaignLevelMeta> = {
  'x-traversal': { ...campaignLevel('c1-01')!, id: 'x-traversal', kind: 'traversal', rankKind: 'traversal' },
  'x-combat': { ...campaignLevel('c1-02')!, id: 'x-combat', kind: 'combat', rankKind: 'combat' },
  'x-exploration': { ...campaignLevel('c1-04')!, id: 'x-exploration', kind: 'exploration', rankKind: 'exploration' },
};
const level = (id: string) => KINDED[id] ?? campaignLevel(id)!;
const SAMPLE: Record<RankKind, string> = {
  traversal: 'x-traversal',
  combat: 'x-combat',
  exploration: 'x-exploration',
  mixed: 'c1-03',
  boss: 'c1-05',
};

/** A flawless run of a level with twenty enemies and two hundred breakable objects. */
const flawless = (id: string, over: Partial<LevelResult> = {}): LevelResult => {
  const l = level(id);
  return {
    levelId: id,
    difficulty: 'standard',
    seconds: defaultPar(l),
    deaths: 0,
    falls: 0,
    damageTaken: 0,
    enemies: { standard: 18, elite: 2, total: 20 },
    envKills: 3,
    weaponsUsed: ['edge'],
    moveKinds: 4,
    bestChain: 5,
    shots: { fired: 0, hit: 0 },
    objects: { broken: 200, total: 200 },
    shard: true,
    optionalDone: l.optional.map((o) => o.id),
    secretsFound: l.secrets ? ['s1', 's2'] : [],
    pagesFound: [],
    ...over,
  };
};
const part = (id: string, r: LevelResult, which: ScorePartId, ctx?: ScoreContext) =>
  scoreLevel(level(id), r, ctx).parts.find((p) => p.id === which)!.value;

describe('ranks', () => {
  test('six ranks at the thresholds of document 05', () => {
    expect(RANKS).toEqual(['D', 'C', 'B', 'A', 'S', 'S+']);
    expect(RANK_AT).toEqual({ D: 0, C: 350, B: 550, A: 720, S: 850, 'S+': 940 });
    const at: [number, string][] = [
      [0, 'D'],
      [349, 'D'],
      [350, 'C'],
      [549, 'C'],
      [550, 'B'],
      [719, 'B'],
      [720, 'A'],
      [849, 'A'],
      [850, 'S'],
      [939, 'S'],
      [940, 'S+'],
      [1000, 'S+'],
    ];
    for (const [score, rank] of at) expect(rankOf(score), String(score)).toBe(rank);
    expect(RANKS.map(rankIndex)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test('the weights are the table of document 05, and every kind adds up to 1,000', () => {
    expect(RANK_WEIGHTS).toEqual({
      traversal: { time: 450, combat: 100, integrity: 150, exploration: 150, objectives: 150 },
      combat: { time: 150, combat: 400, integrity: 250, exploration: 50, objectives: 150 },
      exploration: { time: 150, combat: 150, integrity: 150, exploration: 350, objectives: 200 },
      mixed: { time: 250, combat: 250, integrity: 200, exploration: 150, objectives: 150 },
      boss: { time: 200, combat: 350, integrity: 300, exploration: 0, objectives: 150 },
    });
    for (const w of Object.values(RANK_WEIGHTS))
      expect(Object.values(w).reduce((a, b) => a + b, 0)).toBe(1000);
  });

  test('a flawless run is 1,000 and S+ on every one of the sixty levels', () => {
    for (const l of CAMPAIGN_LEVELS) {
      const s = scoreLevel(l, flawless(l.id));
      expect(s.score, l.id).toBe(1000);
      expect(s.rank, l.id).toBe('S+');
      expect(s.tip, l.id).toBeNull();
      expect(s.parts.map((p) => p.id)).toEqual(['time', 'combat', 'integrity', 'exploration', 'objectives']);
      expect(s.parts.map((p) => p.weight)).toEqual(Object.values(RANK_WEIGHTS[l.rankKind]));
    }
  });

  test('a run with nothing to its credit is a D', () => {
    for (const id of Object.values(SAMPLE)) {
      const s = scoreLevel(
        level(id),
        flawless(id, {
          seconds: defaultPar(level(id)) * 5,
          deaths: 6,
          falls: 9,
          damageTaken: 30,
          enemies: { standard: 0, elite: 0, total: 20 },
          envKills: 0,
          moveKinds: 0,
          bestChain: 0,
          weaponsUsed: [],
          objects: { broken: 0, total: 200 },
          shard: false,
          optionalDone: [],
          secretsFound: [],
        }),
      );
      expect(s.score, id).toBe(0);
      expect(s.rank, id).toBe('D');
    }
  });

  test('the score is the rounded sum of value × weight, stays within 0 … 1,000 and never changes its input', () => {
    const r = flawless(SAMPLE.mixed, { seconds: 700, damageTaken: 3, falls: 1, bestChain: 2, optionalDone: [] });
    const before = JSON.stringify(r);
    const a = scoreLevel(level(SAMPLE.mixed), r, { weaponsOwned: 1 });
    const b = scoreLevel(level(SAMPLE.mixed), r, { weaponsOwned: 1 });
    expect(a).toEqual(b);
    expect(JSON.stringify(r)).toBe(before);
    expect(a.score).toBe(Math.round(a.parts.reduce((n, p) => n + p.value * p.weight, 0)));
    for (const p of a.parts) {
      expect(p.points).toBeCloseTo(p.value * p.weight);
      expect(p.value).toBeGreaterThanOrEqual(0);
      expect(p.value).toBeLessThanOrEqual(1);
      expect(p.tip.length).toBeGreaterThan(10);
    }
    expect(a.score).toBeGreaterThan(0);
    expect(a.score).toBeLessThan(1000);
  });

  test('garbage numbers cannot push a score outside its range', () => {
    const r = flawless('c1-02', {
      seconds: NaN,
      damageTaken: -5,
      falls: Infinity,
      bestChain: 1e9,
      moveKinds: -3,
      envKills: NaN,
      objects: { broken: 999, total: 3 },
    });
    const s = scoreLevel(level('c1-02'), r);
    expect(s.score).toBeGreaterThanOrEqual(0);
    expect(s.score).toBeLessThanOrEqual(1000);
    for (const p of s.parts) expect(Number.isFinite(p.value)).toBe(true);
  });
});

describe('time', () => {
  test('the curve: full marks to par, half at twice par, nothing at four times', () => {
    expect(timeValue(60, 100)).toBe(1);
    expect(timeValue(100, 100)).toBe(1);
    expect(timeValue(110, 100)).toBeCloseTo(0.95);
    expect(timeValue(125, 100)).toBeCloseTo(0.875);
    expect(timeValue(150, 100)).toBeCloseTo(0.75);
    expect(timeValue(200, 100)).toBeCloseTo(0.5);
    expect(timeValue(300, 100)).toBeCloseTo(0.25);
    expect(timeValue(400, 100)).toBe(0);
    expect(timeValue(4000, 100)).toBe(0);
    expect(timeValue(100, 0)).toBe(0);
  });

  test('it never rises with time and has no step in it', () => {
    let last = 1;
    for (let s = 0; s <= 450; s++) {
      const v = timeValue(s, 100);
      expect(v).toBeLessThanOrEqual(last);
      expect(last - v).toBeLessThanOrEqual(0.0051);
      last = v;
    }
  });

  test('par comes from the context when given, and from the estimate otherwise', () => {
    const l = level('c1-01');
    expect(defaultPar(l)).toBe(630); // 70% of fifteen minutes
    expect(scoreLevel(l, flawless('c1-01', { seconds: 630 })).par).toBe(630);
    expect(part('c1-01', flawless('c1-01', { seconds: 1260 }), 'time')).toBeCloseTo(0.5);
    const measured = scoreLevel(l, flawless('c1-01', { seconds: 588 }), { par: 588 });
    expect(measured.par).toBe(588);
    expect(measured.score).toBe(1000);
    expect(scoreLevel(l, flawless('c1-01'), { par: 0 }).par).toBe(630);
  });

  test('speed is decisive only where speed is the point', () => {
    const slow = (id: string) => flawless(id, { seconds: defaultPar(level(id)) * 2 });
    const lost = (id: string) => 1000 - scoreLevel(level(id), slow(id)).score;
    expect(lost(SAMPLE.traversal)).toBe(225);
    expect(lost(SAMPLE.combat)).toBe(75);
    expect(lost(SAMPLE.exploration)).toBe(75);
    expect(lost(SAMPLE.mixed)).toBe(125);
    expect(lost(SAMPLE.boss)).toBe(100);
    // twice par costs the S+ on a traversal level and leaves it on a combat level
    expect(scoreLevel(level(SAMPLE.traversal), slow(SAMPLE.traversal)).rank).toBe('A');
    expect(scoreLevel(level(SAMPLE.combat), slow(SAMPLE.combat)).rank).toBe('S');
  });
});

describe('combat', () => {
  const id = 'c1-02';
  const combat = (over: Partial<LevelResult>, ctx?: ScoreContext) =>
    part(id, flawless(id, over), 'combat', ctx);

  test('a level with no enemies is not marked down for it', () => {
    expect(
      combat({
        enemies: { standard: 0, elite: 0, total: 0 },
        moveKinds: 0,
        bestChain: 0,
        envKills: 0,
        weaponsUsed: [],
      }),
    ).toBe(1);
  });

  test('kill count alone is not enough: everything defeated with one move and no chain scores poorly', () => {
    const grind = combat({
      enemies: { standard: 18, elite: 2, total: 20 },
      moveKinds: 1,
      bestChain: 1,
      envKills: 0,
    });
    // defeated 0.35 × 1, variety 0.35 × (0.6 × 1/4 + 0.4), chain 0.30 × 1/5
    expect(grind).toBeCloseTo(0.35 + 0.35 * 0.55 + 0.3 * 0.2);
    const skilled = combat({
      enemies: { standard: 11, elite: 1, total: 20 },
      moveKinds: 4,
      bestChain: 5,
      envKills: 0,
    });
    expect(skilled).toBe(1);
    expect(skilled).toBeGreaterThan(grind + 0.35);
  });

  test('sixty per cent of the enemies is enough; fewer is marked down in proportion', () => {
    const base = { moveKinds: 4, bestChain: 5, envKills: 0 };
    expect(combat({ ...base, enemies: { standard: 12, elite: 0, total: 20 } })).toBe(1);
    expect(combat({ ...base, enemies: { standard: 6, elite: 0, total: 20 } })).toBeCloseTo(
      0.35 * 0.5 + 0.35 + 0.3,
    );
    expect(combat({ ...base, enemies: { standard: 0, elite: 0, total: 20 } })).toBeCloseTo(0.65);
  });

  test('chains: the target scales with the size of the level, from one to five', () => {
    const base = { moveKinds: 4, envKills: 0 };
    const twenty = { standard: 20, elite: 0, total: 20 };
    expect(combat({ ...base, enemies: twenty, bestChain: 5 })).toBe(1);
    expect(combat({ ...base, enemies: twenty, bestChain: 0 })).toBeCloseTo(0.7);
    expect(combat({ ...base, enemies: twenty, bestChain: 3 })).toBeCloseTo(0.7 + 0.3 * 0.6);
    // one enemy: one move, one defeat and a chain of one are all it can ask
    expect(
      combat({ enemies: { standard: 1, elite: 0, total: 1 }, moveKinds: 1, bestChain: 1, envKills: 0 }),
    ).toBe(1);
    // five enemies: a chain of two
    expect(combat({ ...base, enemies: { standard: 5, elite: 0, total: 5 }, bestChain: 2 })).toBe(1);
    expect(combat({ ...base, enemies: { standard: 5, elite: 0, total: 5 }, bestChain: 1 })).toBeCloseTo(0.85);
  });

  test('variety of weapons is asked only of a player who owns more than one', () => {
    const one = { weaponsUsed: ['edge' as const], envKills: 0 };
    expect(combat(one, { weaponsOwned: 1 })).toBe(1);
    expect(combat(one, { weaponsOwned: 3 })).toBeCloseTo(1 - 0.35 * 0.4 * 0.5);
    expect(combat({ weaponsUsed: ['edge', 'fangs'], envKills: 0 }, { weaponsOwned: 3 })).toBe(1);
    // the same weapon listed twice is one weapon
    expect(combat({ weaponsUsed: ['edge', 'edge'], envKills: 0 }, { weaponsOwned: 3 })).toBeCloseTo(0.93);
  });

  test('kills with the environment add on top, and are not needed for full marks', () => {
    const weak = { moveKinds: 2, bestChain: 2, enemies: { standard: 20, elite: 0, total: 20 } };
    const without = combat({ ...weak, envKills: 0 });
    expect(without).toBeCloseTo(0.35 + 0.35 * 0.7 + 0.3 * 0.4);
    expect(combat({ ...weak, envKills: 1 })).toBeCloseTo(without + 0.05);
    expect(combat({ ...weak, envKills: 3 })).toBeCloseTo(without + 0.15);
    expect(combat({ ...weak, envKills: 30 })).toBeCloseTo(without + 0.15);
    expect(combat({ envKills: 0 })).toBe(1);
    expect(combat({ envKills: 3 })).toBe(1);
  });

  test('accuracy counts when shots were fired, and only then', () => {
    expect(combat({ envKills: 0, shots: { fired: 0, hit: 0 } })).toBe(1);
    expect(combat({ envKills: 0, shots: { fired: 40, hit: 40 } })).toBe(1);
    expect(combat({ envKills: 0, shots: { fired: 40, hit: 20 } })).toBeCloseTo((1 + 0.25 * 0.5) / 1.25);
    expect(combat({ envKills: 0, shots: { fired: 40, hit: 0 } })).toBeCloseTo(0.8);
  });
});

describe('integrity', () => {
  const integrity = (over: Partial<LevelResult>) => part('c1-02', flawless('c1-02', over), 'integrity');

  test('damage, falls and restarts each cost their share, down to nothing', () => {
    expect(integrity({})).toBe(1);
    expect(integrity({ damageTaken: 1 })).toBeCloseTo(0.94);
    expect(integrity({ damageTaken: 5 })).toBeCloseTo(0.7);
    expect(integrity({ falls: 1 })).toBeCloseTo(0.95);
    expect(integrity({ falls: 4 })).toBeCloseTo(0.8);
    expect(integrity({ deaths: 1 })).toBeCloseTo(0.9);
    expect(integrity({ damageTaken: 5, falls: 2, deaths: 1 })).toBeCloseTo(0.5);
    expect(integrity({ damageTaken: 40 })).toBe(0);
  });

  test('it weighs most where the fight is the level', () => {
    const hurt = (id: string) => 1000 - scoreLevel(level(id), flawless(id, { damageTaken: 5 })).score;
    expect(hurt(SAMPLE.boss)).toBe(90);
    expect(hurt(SAMPLE.combat)).toBe(75);
    expect(hurt(SAMPLE.mixed)).toBe(60);
    expect(hurt(SAMPLE.traversal)).toBe(45);
    expect(hurt(SAMPLE.exploration)).toBe(45);
  });
});

describe('exploration', () => {
  const id = 'c1-04';
  const explore = (over: Partial<LevelResult>, ctx?: ScoreContext) =>
    part(id, flawless(id, over), 'exploration', ctx);

  test('the shard, the secrets and the share of objects broken, weighted 0.40 : 0.25 : 0.20', () => {
    expect(explore({})).toBe(1);
    expect(explore({ shard: false })).toBeCloseTo(0.45 / 0.85);
    expect(explore({ secretsFound: ['s1'] })).toBeCloseTo(0.725 / 0.85);
    expect(explore({ secretsFound: [] })).toBeCloseTo(0.6 / 0.85);
    expect(explore({ objects: { broken: 0, total: 200 } })).toBeCloseTo(0.65 / 0.85);
    expect(explore({ shard: false, secretsFound: [], objects: { broken: 0, total: 200 } })).toBe(0);
    // the same secret reported twice is one secret; a third cannot count for more than all
    expect(explore({ secretsFound: ['s1', 's1'] })).toBeCloseTo(0.725 / 0.85);
    expect(explore({ secretsFound: ['s1', 's2', 's3'] })).toBe(1);
  });

  test('four objects in five is enough', () => {
    expect(explore({ objects: { broken: 160, total: 200 } })).toBe(1);
    expect(explore({ objects: { broken: 80, total: 200 } })).toBeCloseTo(0.75 / 0.85);
  });

  test('pages count when the level says how many it has, and are left out when it does not', () => {
    expect(explore({ pagesFound: [] })).toBe(1);
    expect(explore({ pagesFound: [] }, { pagesTotal: 0 })).toBe(1);
    expect(explore({ pagesFound: [] }, { pagesTotal: 3 })).toBeCloseTo(0.85);
    expect(explore({ pagesFound: ['p1'] }, { pagesTotal: 3 })).toBeCloseTo(0.9);
    expect(explore({ pagesFound: ['p1', 'p2', 'p3'] }, { pagesTotal: 3 })).toBe(1);
  });

  test('a level with nothing to break, or no secrets, is judged on what it has', () => {
    expect(explore({ objects: { broken: 0, total: 0 } })).toBe(1);
    expect(explore({ shard: false, objects: { broken: 0, total: 0 } })).toBeCloseTo(0.25 / 0.65);
    // a boss arena has no secrets (and exploration has no weight there)
    expect(part('c1-05', flawless('c1-05', { objects: { broken: 0, total: 0 } }), 'exploration')).toBe(1);
    expect(scoreLevel(level('c1-05'), flawless('c1-05', { shard: false })).score).toBe(1000);
  });

  test('what was banked on an earlier run still counts on a replay', () => {
    const replay = { shard: false, secretsFound: ['s2'] };
    expect(explore(replay)).toBeCloseTo((0.125 + 0.2) / 0.85);
    expect(explore(replay, { held: { shard: true, secrets: ['s1'] } })).toBe(1);
    expect(explore(replay, { held: { shard: true, secrets: ['s2'] } })).toBeCloseTo(0.725 / 0.85);
    expect(explore({ pagesFound: ['p2'] }, { pagesTotal: 2, held: { pages: ['p1'] } })).toBe(1);
  });
});

describe('objectives', () => {
  const id = 'c1-01';
  const [a, b] = level(id).optional.map((o) => o.id);
  const objectives = (done: string[], ctx?: ScoreContext) =>
    part(id, flawless(id, { optionalDone: done }), 'objectives', ctx);

  test('each of the two optional objectives is worth half', () => {
    expect(objectives([])).toBe(0);
    expect(objectives([a])).toBe(0.5);
    expect(objectives([b])).toBe(0.5);
    expect(objectives([a, b])).toBe(1);
    expect(objectives([a, a])).toBe(0.5);
  });

  test("another level's objective, or an unknown id, counts for nothing", () => {
    expect(objectives(['c1-02-loft', 'made-up'])).toBe(0);
  });

  test('one done before and one done now make both', () => {
    expect(objectives([b], { held: { objectives: [a] } })).toBe(1);
    expect(objectives([], { held: { objectives: [a, b] } })).toBe(1);
  });
});

describe('the tip', () => {
  test('it is the tip of the part that lost the most points', () => {
    const l = level('c1-01');
    const slow = scoreLevel(l, flawless('c1-01', { seconds: defaultPar(l) * 3, falls: 1 }));
    expect(slow.tip).toBe(slow.parts[0].tip);
    expect(slow.tip).toContain('Par is 10:30');
    const noShard = scoreLevel(l, flawless('c1-01', { shard: false }));
    expect(noShard.tip).toBe(`The Keystone shard is still here. ${l.shardHint}`);
    const open = scoreLevel(l, flawless('c1-01', { optionalDone: [l.optional[0].id] }));
    expect(open.tip).toBe(`Still open: ${l.optional[1].label}.`);
    const hurt = scoreLevel(level('c1-05'), flawless('c1-05', { deaths: 2, damageTaken: 9 }));
    expect(hurt.tip).toContain('Restarts cost the most');
  });
});
