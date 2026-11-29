import { describe, expect, test } from 'vitest';
import type { ChapterId, LevelResult, Rank } from '../../src/campaign/contract';
import {
  CAMPAIGN_LEVELS,
  campaignLevel,
  chapterLevels,
  defaultPar,
  type CampaignLevelMeta,
} from '../../src/campaign/levels';
import { levelRecord } from '../../src/campaign/progress';
import {
  CREDITS,
  chapterMultiplier,
  completeLevel,
  leaveLevel,
  type LevelOutcome,
} from '../../src/campaign/rewards';
import { defaultSave, type SaveData } from '../../src/save/SaveSystem';

const all = () => true;
const level = (id: string) => campaignLevel(id)!;

/** What a run found and fought, apart from how well it was played. */
interface Facts {
  shard: boolean;
  objectives: number; // how many of the two optional objectives
  secrets: number; // how many of the level's secrets
  enemies: { standard: number; elite: number; total: number };
  broken: number;
}

/**
 * A run of quality q (0 hopeless … 1 flawless): q sets the time, the damage, the falls and how
 * varied the fighting was. What was found is fixed by `facts`.
 */
function run(l: CampaignLevelMeta, q: number, facts: Facts, over: Partial<LevelResult> = {}): LevelResult {
  return {
    levelId: l.id,
    difficulty: 'standard',
    seconds: Math.round(defaultPar(l) * (1 + 3 * (1 - q))),
    deaths: q < 0.25 ? 2 : q < 0.5 ? 1 : 0,
    falls: Math.round(6 * (1 - q)),
    damageTaken: Math.round(12 * (1 - q)),
    enemies: facts.enemies,
    envKills: q >= 1 ? 3 : 0,
    weaponsUsed: q >= 0.9 ? ['edge', 'fangs'] : ['edge'],
    moveKinds: 1 + Math.round(3 * q),
    bestChain: Math.round(5 * q),
    shots: { fired: 0, hit: 0 },
    objects: { broken: facts.broken, total: 200 },
    shard: facts.shard,
    optionalDone: l.optional.slice(0, facts.objectives).map((o) => o.id),
    secretsFound: ['s1', 's2'].slice(0, Math.min(facts.secrets, l.secrets)),
    pagesFound: [],
    ...over,
  };
}

/** The best-played run with these facts that earns exactly this rank, found by trying it on a copy of the save. */
function runAtRank(save: SaveData, l: CampaignLevelMeta, rank: Rank, facts: Facts): LevelResult {
  for (let q = 100; q >= 0; q--) {
    const r = run(l, q / 100, facts);
    if (completeLevel(structuredClone(save), l, r, { built: all }).rank === rank) return r;
  }
  throw new Error(`${l.id}: no run with these facts earns ${rank}`);
}

const sum = (out: LevelOutcome, kind: string) =>
  out.rewards.filter((r) => r.kind === kind).reduce((n, r) => n + r.credits, 0);
const kinds = (out: LevelOutcome) => out.rewards.map((r) => r.kind);
const FULL: Facts = {
  shard: true,
  objectives: 2,
  secrets: 2,
  enemies: { standard: 21, elite: 3, total: 24 },
  broken: 200,
};
const NOTHING: Facts = {
  shard: false,
  objectives: 0,
  secrets: 0,
  enemies: { standard: 0, elite: 0, total: 0 },
  broken: 0,
};

describe('the reward table (document 05)', () => {
  test('the amounts', () => {
    expect(CREDITS).toMatchObject({
      firstCompletion: 300,
      replayCompletion: 75,
      // progression (save 5): the shard unlocks on finishing (200); finding it where it hides is the
      // Seeker bonus (150). Together they pay 100 more than the old 250 for a found shard.
      shard: 200,
      seeker: 150,
      objective: 100,
      secret: 75,
      rank: { D: 0, C: 50, B: 100, A: 200, S: 350, 'S+': 500 },
      enemy: 5,
      eliteEnemy: 15,
      enemyCap: 150,
      objectsPerCredit: 5,
      destructionCap: 40,
      replayShare: 0.25,
      boss: 600,
      chapter: 1000,
      shardSet: 500,
    });
    expect(([1, 2, 3, 4, 5, 6] as ChapterId[]).map(chapterMultiplier)).toEqual([1, 1.1, 1.2, 1.3, 1.4, 1.5]);
  });

  test('a flawless first run of 1-1 pays every line once, itemised, and the balance is their sum', () => {
    const save = defaultSave();
    const out = completeLevel(save, 'c1-01', run(level('c1-01'), 1, FULL), { built: all });
    expect(out.rank).toBe('S+');
    expect(out.rewards).toEqual([
      { kind: 'completion', label: 'Level complete', credits: 300 },
      { kind: 'rank', label: 'Rank S+', credits: 500 },
      { kind: 'shard', label: 'Keystone shard unlocked', credits: 200 },
      { kind: 'seeker', label: 'Seeker: found where it hid', credits: 150 },
      { kind: 'objective', label: 'Find the three postboxes', credits: 100 },
      { kind: 'objective', label: 'Take the roof-garden shortcut', credits: 100 },
      { kind: 'secret', label: 'Secret areas × 2', credits: 150 },
      { kind: 'enemies', label: 'Enemies defeated', credits: 150 },
      { kind: 'destruction', label: 'Objects destroyed', credits: 40 },
    ]);
    expect(out.credits).toBe(1690);
    expect(out.balance).toBe(1690);
    expect(save.wallet).toEqual({ credits: 1690, earnedTotal: 1690, spentTotal: 0 });
    expect(out).toMatchObject({
      first: true,
      shard: 'found',
      newBestRank: true,
      previousRank: null,
      rankRecorded: true,
    });
    expect(out.time).toEqual({ seconds: 294, par: 294, previousBest: null, isBest: true });
    expect(out.secrets).toEqual({ found: 2, total: 2, newly: 2 });
    expect(out.objectives.map((o) => [o.done, o.newly, o.ever])).toEqual([
      [true, true, true],
      [true, true, true],
    ]);
    expect(levelRecord(save, 'c1-01')).toMatchObject({
      done: true,
      completions: 1,
      bestTime: 294,
      bestScore: 1000,
      bestRank: 'S+',
      shard: true,
    });
  });

  test('first completion pays 300 × the chapter multiplier, and a replay a quarter of that', () => {
    const save = defaultSave();
    const firsts: number[] = [];
    const replays: number[] = [];
    for (const l of CAMPAIGN_LEVELS) {
      const out = completeLevel(save, l, run(l, 0.5, NOTHING), { built: all });
      if (l.index === 1) firsts.push(sum(out, 'completion'));
      expect(sum(out, 'completion')).toBe(300 * chapterMultiplier(l.chapter));
      expect(sum(out, 'replay')).toBe(0);
    }
    for (const l of CAMPAIGN_LEVELS.filter((x) => x.index === 1)) {
      const out = completeLevel(save, l, run(l, 0.5, NOTHING), { built: all });
      expect(sum(out, 'completion')).toBe(0);
      replays.push(sum(out, 'replay'));
    }
    expect(firsts).toEqual([300, 330, 360, 390, 420, 450]);
    expect(replays).toEqual([75, 83, 90, 98, 105, 113]); // 75 × m, to the nearest Credit
  });

  test('enemies pay 5 and 15, up to 150 a run; destruction pays 1 per 5 objects, up to 40', () => {
    const pays = (enemies: Facts['enemies'], broken: number) => {
      const out = completeLevel(
        defaultSave(),
        'c1-02',
        run(level('c1-02'), 0.5, { ...NOTHING, enemies, broken }),
        { built: all },
      );
      return [sum(out, 'enemies'), sum(out, 'destruction')];
    };
    expect(pays({ standard: 0, elite: 0, total: 10 }, 0)).toEqual([0, 0]);
    expect(pays({ standard: 1, elite: 0, total: 10 }, 4)).toEqual([5, 0]);
    expect(pays({ standard: 7, elite: 2, total: 10 }, 5)).toEqual([65, 1]);
    expect(pays({ standard: 30, elite: 0, total: 30 }, 199)).toEqual([150, 39]);
    expect(pays({ standard: 0, elite: 10, total: 10 }, 200)).toEqual([150, 40]);
    expect(pays({ standard: 100, elite: 100, total: 200 }, 5000)).toEqual([150, 40]);
  });

  test('on a replay, enemies and destruction pay a quarter, rounded down', () => {
    const save = defaultSave();
    const facts = { ...NOTHING, enemies: { standard: 21, elite: 3, total: 24 }, broken: 200 };
    const first = completeLevel(save, 'c1-02', run(level('c1-02'), 0.5, facts), { built: all });
    expect([sum(first, 'enemies'), sum(first, 'destruction')]).toEqual([150, 40]);
    const replay = completeLevel(save, 'c1-02', run(level('c1-02'), 0.5, facts), { built: all });
    expect([sum(replay, 'enemies'), sum(replay, 'destruction')]).toEqual([37, 10]);
    const small = completeLevel(
      save,
      'c1-02',
      run(level('c1-02'), 0.5, { ...NOTHING, enemies: { standard: 3, elite: 0, total: 24 }, broken: 19 }),
      { built: all },
    );
    expect([sum(small, 'enemies'), sum(small, 'destruction')]).toEqual([3, 0]);
    // and it keeps paying, every time
    const again = completeLevel(save, 'c1-02', run(level('c1-02'), 0.5, facts), { built: all });
    expect(again.credits).toBe(75 + 37 + 10);
  });

  test('only bosses pay the boss reward, on the first defeat', () => {
    const save = defaultSave();
    for (const l of CAMPAIGN_LEVELS) {
      const out = completeLevel(save, l, run(l, 0.5, NOTHING), { built: all });
      expect(sum(out, 'boss'), l.id).toBe(l.kind === 'boss' ? 600 : 0);
    }
    for (const l of CAMPAIGN_LEVELS.filter((x) => x.kind === 'boss'))
      expect(sum(completeLevel(save, l, run(l, 0.5, NOTHING), { built: all }), 'boss')).toBe(0);
  });

  test('an unknown level is refused loudly', () => {
    expect(() => completeLevel(defaultSave(), 'c9-01', run(level('c1-01'), 1, FULL))).toThrow(
      /Unknown campaign level/,
    );
    expect(() => leaveLevel(defaultSave(), 'awakening', { shard: true })).toThrow(/Unknown campaign level/);
  });
});

describe('one-off rewards are paid once', () => {
  test('a second flawless run of the same level pays only the replay lines', () => {
    const save = defaultSave();
    const first = completeLevel(save, 'c1-01', run(level('c1-01'), 1, FULL), { built: all });
    const again = completeLevel(save, 'c1-01', run(level('c1-01'), 1, FULL), { built: all });
    expect(first.credits).toBe(1690);
    expect(kinds(again)).toEqual(['replay', 'enemies', 'destruction']);
    expect(again.credits).toBe(75 + 37 + 10);
    expect(again).toMatchObject({ first: false, shard: 'held', newBestRank: false, previousRank: 'S+' });
    expect(again.secrets.newly).toBe(0);
    expect(again.objectives.every((o) => o.done && !o.newly && o.ever)).toBe(true);
    expect(save.wallet.credits).toBe(1690 + 122);
    // ten more replays never pay a one-off again
    for (let i = 0; i < 10; i++)
      expect(kinds(completeLevel(save, 'c1-01', run(level('c1-01'), 1, FULL), { built: all }))).toEqual([
        'replay',
        'enemies',
        'destruction',
      ]);
    expect(save.wallet.credits).toBe(1690 + 11 * 122);
  });

  test('each objective and each secret pays once, whichever run finds it', () => {
    const save = defaultSave();
    const l = level('c1-03');
    const [a, b] = l.optional.map((o) => o.id);
    const base = run(l, 0.5, NOTHING);
    const one = completeLevel(
      save,
      l,
      { ...base, optionalDone: [a], secretsFound: ['north'] },
      { built: all },
    );
    expect([sum(one, 'objective'), sum(one, 'secret')]).toEqual([100, 75]);
    expect(one.rewards.find((r) => r.kind === 'secret')!.label).toBe('Secret area');
    const same = completeLevel(
      save,
      l,
      { ...base, optionalDone: [a], secretsFound: ['north'] },
      { built: all },
    );
    expect([sum(same, 'objective'), sum(same, 'secret')]).toEqual([0, 0]);
    const other = completeLevel(
      save,
      l,
      { ...base, optionalDone: [a, b], secretsFound: ['south', 'north'] },
      { built: all },
    );
    expect([sum(other, 'objective'), sum(other, 'secret')]).toEqual([100, 75]);
    expect(other.objectives.map((o) => o.newly)).toEqual([false, true]);
    expect(other.secrets).toEqual({ found: 2, total: 2, newly: 1 });
    const done = completeLevel(
      save,
      l,
      { ...base, optionalDone: [a, b], secretsFound: ['south', 'north'] },
      { built: all },
    );
    expect([sum(done, 'objective'), sum(done, 'secret')]).toEqual([0, 0]);
    expect(levelRecord(save, l.id)).toMatchObject({ objectives: [a, b], secrets: ['north', 'south'] });
  });

  test('secrets never pay for more than the level has, and unknown objectives pay nothing', () => {
    const save = defaultSave();
    const l = level('c1-03');
    const out = completeLevel(
      save,
      l,
      { ...run(l, 0.5, NOTHING), secretsFound: ['a', 'b', 'c', 'd'], optionalDone: ['c1-01-garden', 'x'] },
      { built: all },
    );
    expect(sum(out, 'secret')).toBe(150);
    expect(sum(out, 'objective')).toBe(0);
    expect(out.secrets).toEqual({ found: 2, total: 2, newly: 2 });
    expect(levelRecord(save, l.id).objectives).toEqual([]);
    // a boss arena has no secrets to pay for
    const boss = completeLevel(
      defaultSave(),
      'c1-10',
      { ...run(level('c1-10'), 0.5, NOTHING), secretsFound: ['a'] },
      { built: all },
    );
    expect(sum(boss, 'secret')).toBe(0);
  });

  test('the best rank pays only the improvement', () => {
    const save = defaultSave();
    const l = level('c1-01');
    const at = (rank: Rank) =>
      completeLevel(save, l, runAtRank(save, l, rank, { ...FULL, shard: false }), { built: all });
    const b = at('B');
    expect(b).toMatchObject({ rank: 'B', previousRank: null, newBestRank: true });
    expect(sum(b, 'rank')).toBe(100);
    const worse = at('C');
    expect(worse).toMatchObject({ rank: 'C', previousRank: 'B', newBestRank: false });
    expect(sum(worse, 'rank')).toBe(0);
    expect(levelRecord(save, l.id).bestRank).toBe('B');
    const a = at('A');
    expect(sum(a, 'rank')).toBe(100); // 200 − 100
    expect(a.rewards.find((r) => r.kind === 'rank')!.label).toBe('Rank A (was B)');
    expect(sum(at('A'), 'rank')).toBe(0);
    const top = completeLevel(save, l, run(l, 1, FULL), { built: all });
    expect(top.rank).toBe('S+');
    expect(sum(top, 'rank')).toBe(300); // 500 − 200
    // in all, exactly what S+ is worth
    expect(100 + 100 + 300).toBe(CREDITS.rank['S+']);
    expect(levelRecord(save, l.id)).toMatchObject({ bestRank: 'S+', bestScore: 1000 });
  });

  test('a D pays nothing for rank, and is still recorded', () => {
    const save = defaultSave();
    const out = completeLevel(save, 'c1-01', run(level('c1-01'), 0, NOTHING), { built: all });
    expect(out.rank).toBe('D');
    expect(sum(out, 'rank')).toBe(0);
    expect(out.newBestRank).toBe(true);
    expect(levelRecord(save, 'c1-01').bestRank).toBe('D');
  });

  test('chapter completed pays 1,000 once, and all ten shards 500 once', () => {
    const save = defaultSave();
    let chapter = 0;
    let set = 0;
    for (const l of chapterLevels(1)) {
      const out = completeLevel(save, l, run(l, 0.5, { ...NOTHING, shard: l.index <= 9 }), { built: all });
      chapter += sum(out, 'chapter');
      set += sum(out, 'shard-set');
      expect(sum(out, 'chapter')).toBe(l.index === 10 ? 1000 : 0);
    }
    // progression: finishing the tenth level holds the tenth shard, so the set pays with the chapter
    expect([chapter, set]).toEqual([1000, 500]);
    expect(save.campaign.chaptersDone).toEqual([1]);
    expect(save.campaign.shardSets).toEqual([1]);
    // the tenth Seeker find, on a replay, pays only its bonus
    const last = completeLevel(save, 'c1-10', run(level('c1-10'), 0.5, { ...NOTHING, shard: true }), {
      built: all,
    });
    expect(sum(last, 'shard-set')).toBe(0);
    expect(sum(last, 'seeker')).toBe(150);
    expect(sum(last, 'chapter')).toBe(0);
    // replaying the whole chapter pays neither again
    for (const l of chapterLevels(1)) {
      const out = completeLevel(save, l, run(l, 0.5, { ...NOTHING, shard: true }), { built: all });
      expect(sum(out, 'chapter') + sum(out, 'shard-set') + sum(out, 'shard') + sum(out, 'boss')).toBe(0);
    }
  });

  test('Credits never go down here, and earnedTotal always matches what was paid', () => {
    const save = defaultSave();
    let paid = 0;
    let last = 0;
    for (const l of CAMPAIGN_LEVELS.slice(0, 25)) {
      for (const q of [0.2, 0.9]) {
        const out = completeLevel(save, l, run(l, q, FULL), { built: all });
        paid += out.credits;
        expect(out.credits).toBeGreaterThan(0);
        expect(out.credits).toBe(out.rewards.reduce((n, r) => n + r.credits, 0));
        expect(out.rewards.every((r) => Number.isInteger(r.credits) && r.credits > 0)).toBe(true);
        expect(out.balance).toBe(last + out.credits);
        last = out.balance;
      }
    }
    expect(save.wallet).toEqual({ credits: paid, earnedTotal: paid, spentTotal: 0 });
  });
});

describe('ranks and difficulty', () => {
  test('on Story the rank is shown but not recorded or paid; everything else is', () => {
    const save = defaultSave();
    const l = level('c1-01');
    const story = completeLevel(save, l, run(l, 1, FULL, { difficulty: 'story' }), { built: all });
    expect(story).toMatchObject({ rank: 'S+', rankRecorded: false, newBestRank: false, difficulty: 'story' });
    expect(sum(story, 'rank')).toBe(0);
    expect(story.credits).toBe(1690 - 500);
    expect(levelRecord(save, l.id)).toMatchObject({
      done: true,
      bestRank: null,
      bestScore: 0,
      shard: true,
      bestTime: 294,
    });
    // the same run on Standard then records and pays the rank
    const standard = completeLevel(save, l, run(l, 1, FULL), { built: all });
    expect(standard).toMatchObject({ rankRecorded: true, newBestRank: true, previousRank: null });
    expect(sum(standard, 'rank')).toBe(500);
    expect(
      completeLevel(defaultSave(), l, run(l, 1, FULL, { difficulty: 'hard' }), { built: all }).rankRecorded,
    ).toBe(true);
  });

  test('the best time is kept apart from the best rank', () => {
    const save = defaultSave();
    const l = level('c1-01');
    completeLevel(save, l, run(l, 1, FULL, { seconds: 400 }), { built: all });
    const slower = completeLevel(save, l, run(l, 1, FULL, { seconds: 500 }), { built: all });
    expect(slower.time).toMatchObject({ previousBest: 400, isBest: false });
    const faster = completeLevel(save, l, run(l, 1, FULL, { seconds: 310.5 }), { built: all });
    expect(faster.time).toMatchObject({ previousBest: 400, isBest: true });
    expect(levelRecord(save, l.id).bestTime).toBe(310.5);
    const broken = completeLevel(save, l, run(l, 1, FULL, { seconds: NaN }), { built: all });
    expect(broken.time.isBest).toBe(false);
    expect(levelRecord(save, l.id).bestTime).toBe(310.5);
  });

  test('a measured par and a page count reach the score through the context', () => {
    const l = level('c1-01');
    const r = run(l, 1, FULL, { seconds: 600, pagesFound: ['p1'] });
    const guessed = completeLevel(defaultSave(), l, r, { built: all });
    const measured = completeLevel(defaultSave(), l, r, { built: all, par: 600, pagesTotal: 3 });
    expect(guessed.time.par).toBe(294);
    expect(measured.time.par).toBe(600);
    expect(measured.score.parts[0].value).toBe(1);
    expect(measured.score.parts[3].value).toBeCloseTo(0.9);
    expect(measured.newPages).toEqual(['p1']);
  });

  test('what was banked before counts toward the rank of a replay', () => {
    const save = defaultSave();
    const l = level('c1-04');
    completeLevel(save, l, run(l, 0.3, FULL), { built: all });
    // a flawless replay that picks nothing up again
    const replay = completeLevel(save, l, run(l, 1, { ...NOTHING, enemies: FULL.enemies, broken: 200 }), {
      built: all,
    });
    expect(replay.score.score).toBe(1000);
    expect(replay.rank).toBe('S+');
    expect(replay.shard).toBe('held');
  });
});

/**
 * "What a player can expect" (document 05). The three players are played through all sixty levels,
 * in order, with results built to earn the ranks the document names. The enemy and destruction
 * figures are assumptions (the document gives only the caps): a straight-through player defeats
 * about 85 Credits' worth of enemies a level, a thorough one 120, and the S+ player hits both caps.
 */
describe('what a player can expect', () => {
  function play(rank: Rank, facts: (l: CampaignLevelMeta) => Facts) {
    const save = defaultSave();
    const by: Record<string, number> = {};
    for (const l of CAMPAIGN_LEVELS) {
      const out = completeLevel(save, l, runAtRank(save, l, rank, facts(l)), { built: all });
      expect(out.rank, l.id).toBe(rank);
      expect(out.first, l.id).toBe(true);
      for (const r of out.rewards) by[r.kind] = (by[r.kind] ?? 0) + r.credits;
    }
    return { save, by, total: save.wallet.credits };
  }
  const within = (value: number, target: number, share: number) =>
    expect(Math.abs(value - target) / target, `${value} against ${target}`).toBeLessThan(share);

  test('plays straight through (B ranks, half the Seeker finds): about 74,000', () => {
    const { by, total, save } = play('B', (l) => ({
      shard: l.index % 2 === 1,
      objectives: 1,
      secrets: 1,
      enemies: { standard: 14, elite: 1, total: 20 },
      broken: 75,
    }));
    // progression: every finished level holds its shard; half are Seeker finds
    expect(by).toEqual({
      completion: 22500,
      rank: 6000,
      shard: 12000,
      seeker: 4500,
      objective: 6000,
      secret: 4050,
      enemies: 5100,
      destruction: 900,
      boss: 3600,
      chapter: 6000,
      'shard-set': 3000,
    });
    expect(total).toBe(73650);
    within(total, 73650, 0.02);
    // every chapter finished is every weapon earned
    expect(save.campaign.weapons).toHaveLength(7);
  });

  test('thorough (A ranks, every Seeker find, both objectives): about 97,000', () => {
    const { by, total, save } = play('A', () => ({
      shard: true,
      objectives: 2,
      secrets: 2,
      enemies: { standard: 18, elite: 2, total: 20 },
      broken: 150,
    }));
    expect(by).toEqual({
      completion: 22500,
      rank: 12000,
      shard: 12000,
      seeker: 9000,
      objective: 12000,
      secret: 8100,
      enemies: 7200,
      destruction: 1800,
      boss: 3600,
      chapter: 6000,
      'shard-set': 3000,
    });
    expect(total).toBe(97200);
    within(total, 97200, 0.02);
    expect(save.campaign.weapons).toHaveLength(7);
  });

  test('everything at S+: about 118,000', () => {
    const { by, total } = play('S+', () => FULL);
    expect(by).toEqual({
      completion: 22500,
      rank: 30000,
      shard: 12000,
      seeker: 9000,
      objective: 12000,
      secret: 8100,
      enemies: 9000,
      destruction: 2400,
      boss: 3600,
      chapter: 6000,
      'shard-set': 3000,
    });
    expect(total).toBe(117600);
    within(total, 117600, 0.02);
  });

  test('a second pass of the whole campaign pays far less, but always pays', () => {
    const { save, total } = play('S+', () => FULL);
    let second = 0;
    for (const l of CAMPAIGN_LEVELS) {
      const out = completeLevel(save, l, run(l, 1, FULL), { built: all });
      expect(kinds(out)).toEqual(['replay', 'enemies', 'destruction']);
      expect(out.credits).toBeGreaterThan(0);
      second += out.credits;
    }
    // 75 × m summed over sixty levels, plus a quarter of both caps on each
    expect(second).toBe(5640 + 60 * 37 + 60 * 10);
    expect(second).toBeLessThan(total / 10);
  });
});
