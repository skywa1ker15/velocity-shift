/**
 * The campaign interface's logic (src/ui/campaign), without a browser:
 *  - the flag that hides the campaign is off by default and can be forced for tests
 *  - the HUD bridge keeps its store slice in step with the level runtime's `campaign` slice, copes
 *    with no combat layer, and keeps story captions to document 01's limits
 *  - "still to earn" agrees with what completeLevel then pays
 *  - the sample saves and outcomes the debug hook serves are states the rules really produce
 */
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ui, type CampaignUi } from '../../src/app/store';
import type { GoalDef, LevelResult } from '../../src/campaign/contract';
import { CAMPAIGN_LEVELS, campaignLevel, chapterLevels } from '../../src/campaign/levels';
import {
  campaignProgress,
  chapterProgress,
  levelState,
  nextLevel,
  weaponAssembly,
} from '../../src/campaign/progress';
import { completeLevel, CREDITS, type RewardKind } from '../../src/campaign/rewards';
import { Emitter } from '../../src/core/events';
import type { SimEvents } from '../../src/gameplay/Simulation';
import {
  CAMPAIGN_RELEASED,
  campaignAvailable,
  campaignBuilt,
  connectCampaign,
  setCampaignAvailable,
  setCampaignPreview,
} from '../../src/ui/campaign/connect';
import { earnTotal, stillToEarn } from '../../src/ui/campaign/earn';
import { defaultCampaignBlocks } from '../../src/campaign/saveBlocks';
import {
  CAPTION_LIMIT,
  captionMs,
  clampWords,
  connectCampaignHud,
  FIGHT_QUIET_MS,
  mmss,
  popCaption,
} from '../../src/ui/campaign/hudBridge';
import {
  OUTCOME_SAMPLES,
  SAVE_SAMPLES,
  sampleBuilt,
  sampleOutcome,
  sampleResult,
  sampleSave,
} from '../../src/ui/campaign/samples';

const hud = () => ui.getState().campaignHud!;

/** A stand-in for the game the bridge reads: the running simulation (fights, goal kinds) and the save. */
function fakeGame(goals: readonly GoalDef[] = []) {
  return {
    sim: { events: new Emitter<SimEvents>(), data: { campaign: { goals } } },
    save: { data: defaultCampaignBlocks() },
  };
}

/** A runtime snapshot (what Game writes to `ui.campaign`), with sensible defaults. */
function snap(over: Partial<CampaignUi> = {}): CampaignUi {
  return {
    levelId: 'c1-02',
    zone: 0,
    zones: 4,
    zoneId: 'z1',
    zoneTitle: 'Zone 1',
    seconds: 0,
    objective: null,
    goals: [],
    exitOpen: false,
    shard: false,
    secrets: [],
    pages: [],
    integrity: 5,
    maxIntegrity: 5,
    weapon: 'edge',
    deaths: 0,
    falls: 0,
    shifting: false,
    comms: null,
    result: null,
    ...over,
  };
}
/** The runtime writes a new snapshot: only the fields given change. */
const write = (over: Partial<CampaignUi>) =>
  ui.getState().set({ campaign: { ...ui.getState().campaign!, ...over } });

const GOALS: GoalDef[] = [
  { id: 'anchors', label: 'Destroy five stasis anchors', kind: 'destroy', tag: 'anchor', count: 5 },
  { id: 'gate', label: 'Open the gate', kind: 'switches', ids: ['a', 'b'] },
  { id: 'loft', label: 'Find the loft', kind: 'reach', p: [0, 0, 0], s: [1, 1, 1], optional: true },
];

describe('the campaign flag', () => {
  it('is off by default, so players do not see an unfinished campaign', () => {
    setCampaignAvailable(null);
    expect(CAMPAIGN_RELEASED).toBe(false);
    expect(campaignAvailable()).toBe(false);
  });

  it('can be forced on and off, and returns to the default', () => {
    setCampaignAvailable(true);
    expect(campaignAvailable()).toBe(true);
    setCampaignAvailable(false);
    expect(campaignAvailable()).toBe(false);
    setCampaignAvailable(null);
    expect(campaignAvailable()).toBe(CAMPAIGN_RELEASED);
  });

  it('by default asks levels/campaign which levels are built; the preview can pretend otherwise', () => {
    setCampaignPreview({ save: null, built: null });
    // nothing in this file changes what is built: the answer must match the registry, whatever it holds
    expect(typeof campaignBuilt()('c1-01')).toBe('boolean');
    setCampaignPreview({ built: sampleBuilt('all') });
    expect(campaignBuilt()('c6-10')).toBe(true);
    setCampaignPreview({ built: null });
  });
});

describe('the HUD bridge', () => {
  let off: (() => void) | null = null;
  const connect = (game = fakeGame(), now?: () => number) => {
    off = connectCampaignHud(game, now);
    return game;
  };
  beforeEach(() => ui.getState().set({ campaign: null, campaignHud: null }));
  afterEach(() => {
    off?.();
    off = null;
  });

  it('is null on a course (no runtime slice), and follows the runtime once a level is up', () => {
    connect();
    expect(ui.getState().campaignHud).toBeNull();
    ui.getState().set({ campaign: snap({ levelId: 'c1-01', zone: 0, zones: 3, exitOpen: true }) });
    expect(hud()).toMatchObject({
      levelId: 'c1-01',
      zone: 1,
      zones: 3,
      integrity: 5,
      maxIntegrity: 5,
      weapon: 'edge',
      shard: 'none',
      // a zone with no goals of its own has nothing to announce: the way on is simply open
      exitOpen: false,
    });
    // no goal: the level's own objective line
    expect(hud().objective).toMatchObject({ id: '', label: campaignLevel('c1-01')!.objective });
    // the level is left: the HUD goes
    ui.getState().set({ campaign: null });
    expect(ui.getState().campaignHud).toBeNull();
  });

  it('with no combat layer (Integrity null): a full row, or what the level last showed', () => {
    connect();
    ui.getState().set({ campaign: snap({ integrity: null, maxIntegrity: null }) });
    expect(hud()).toMatchObject({ integrity: 5, maxIntegrity: 5 });
    write({ integrity: 2, maxIntegrity: 5 });
    write({ integrity: null, maxIntegrity: null, zone: 1 });
    expect(hud()).toMatchObject({ integrity: 2, zone: 2 });
  });

  it('Integrity changes move the pips and are recorded once each', () => {
    connect();
    ui.getState().set({ campaign: snap() });
    expect(hud().integrityFx).toBeNull();
    write({ integrity: 3 });
    const first = hud().integrityFx!;
    expect(hud().integrity).toBe(3);
    expect(first).toMatchObject({ kind: 'damage', from: 5 });
    write({ integrity: 4 });
    expect(hud().integrityFx).toMatchObject({ kind: 'heal', from: 3 });
    expect(hud().integrityFx!.serial).toBeGreaterThan(first.serial);
    // a new snapshot with the same value is not a change: nothing re-animates
    const serial = hud().integrityFx!.serial;
    write({ integrity: 4, seconds: 12 });
    expect(hud().integrityFx!.serial).toBe(serial);
    write({ integrity: 0 });
    expect(hud()).toMatchObject({ integrity: 0, integrityFx: { kind: 'down', from: 4 } });
    // out-of-range values are held to the row
    write({ integrity: 9 });
    expect(hud().integrity).toBe(5);
  });

  it('the objective line is the runtime objective, with progress, then the exit opens', () => {
    connect(fakeGame(GOALS));
    ui.getState().set({
      campaign: snap({
        levelId: 'c1-05',
        objective: { id: 'anchors', label: 'Destroy five stasis anchors', done: 0, of: 5 },
      }),
    });
    expect(hud().exitOpen).toBe(false);
    expect(hud().objective).toMatchObject({ id: 'anchors', done: 0, of: 5, unit: 'count' });
    write({ objective: { id: 'anchors', label: 'Destroy five stasis anchors', done: 3, of: 5 } });
    expect(hud().objective).toMatchObject({ done: 3, of: 5 });
    write({ objective: { id: 'gate', label: 'Open the gate', done: 0, of: 2 } });
    expect(hud().objective).toMatchObject({ id: 'gate', label: 'Open the gate' });
    write({
      objective: null,
      exitOpen: true,
      goals: [{ id: 'anchors', label: 'x', optional: false, done: true, progress: 5, of: 5 }],
    });
    expect(hud().exitOpen).toBe(true);
    expect(hud().objective?.label).toBe(campaignLevel('c1-05')!.objective);
  });

  it('a survive goal counts in seconds', () => {
    connect(fakeGame([{ id: 'hold', label: 'Hold the plaza', kind: 'survive', seconds: 90 }]));
    ui.getState().set({
      campaign: snap({
        levelId: 'c1-08',
        objective: { id: 'hold', label: 'Hold the plaza', done: 30.5, of: 90 },
      }),
    });
    expect(hud().objective).toMatchObject({ of: 90, done: 30.5, unit: 'seconds' });
    expect(mmss(90 - 30.5)).toBe('1:00');
    expect(mmss(59.2)).toBe('1:00');
    expect(mmss(5)).toBe('0:05');
    expect(mmss(-3)).toBe('0:00');
  });

  it('the shard indicator: found on this run, held from an earlier run, or not yet', () => {
    const game = connect();
    ui.getState().set({ campaign: snap({ levelId: 'c1-03' }) });
    expect(hud().shard).toBe('none');
    write({ shard: true });
    expect(hud().shard).toBe('found');
    game.save.data.campaign.levels['c1-04'] = {
      ...(game.save.data.campaign.levels['c1-04'] ?? ({} as never)),
      shard: true,
    };
    ui.getState().set({ campaign: snap({ levelId: 'c1-04' }) });
    expect(hud().shard).toBe('held');
  });

  it('the weapon in hand follows the runtime', () => {
    connect();
    ui.getState().set({ campaign: snap() });
    write({ weapon: 'fangs' });
    expect(hud().weapon).toBe('fangs');
  });

  it('captions queue one behind another, are cut at twenty words, and stop at eight a level', () => {
    connect();
    ui.getState().set({ campaign: snap() });
    const long = Array.from({ length: 27 }, (_, i) => `w${i}`).join(' ');
    write({ comms: { serial: 1, cue: { id: 'a', who: 'dess', text: 'First line.' } } });
    write({ comms: { serial: 2, cue: { id: 'b', who: 'sable', text: long } } });
    // the same cue in a later snapshot is not a new caption
    write({ seconds: 3 });
    expect(hud().captions.map((c) => c.who)).toEqual(['dess', 'sable']);
    expect(hud().captions[1].text.split(' ')).toHaveLength(20);
    expect(hud().captions[1].text.endsWith('…')).toBe(true);
    // only the head is ever on screen; popping it brings on the next
    popCaption(hud().captions[0].id);
    expect(hud().captions.map((c) => c.who)).toEqual(['sable']);
    popCaption(-1); // not the head: ignored
    expect(hud().captions).toHaveLength(1);
    for (let i = 0; i < 12; i++)
      write({ comms: { serial: 3 + i, cue: { id: `x${i}`, who: 'dess', text: `line ${i}` } } });
    expect(hud().captionCount).toBe(CAPTION_LIMIT);
    expect(hud().captions).toHaveLength(CAPTION_LIMIT - 1); // one was already shown
    // a new level starts a new budget
    ui.getState().set({ campaign: snap({ levelId: 'c1-03' }) });
    expect(hud()).toMatchObject({ captionCount: 0, captions: [] });
  });

  it('a fight starting in the running simulation holds captions back for its first seconds', () => {
    let now = 10_000;
    const game = connect(fakeGame(), () => now);
    ui.getState().set({ campaign: snap() });
    expect(hud().captionHoldUntil).toBe(0);
    game.sim.events.emit('fight', { type: 'start', id: 'court-1' });
    expect(hud().captionHoldUntil).toBe(10_000 + FIGHT_QUIET_MS);
    now = 20_000;
    game.sim.events.emit('fight', { type: 'clear', id: 'court-1' });
    expect(hud().captionHoldUntil).toBe(10_000 + FIGHT_QUIET_MS); // only a start holds
  });

  it('disconnecting stops following the runtime', () => {
    connect();
    ui.getState().set({ campaign: snap() });
    off!();
    off = null;
    write({ integrity: 1, shard: true });
    expect(hud()).toMatchObject({ integrity: 5, shard: 'none' });
  });

  it('connectCampaign: a finished level is scored into the save and shown on the results screen', () => {
    const save = defaultCampaignBlocks();
    let flushed = 0;
    const game = {
      sim: null,
      save: { data: save, flush: () => flushed++ },
      onCampaignResult: null as ((r: LevelResult) => void) | null,
    };
    const disconnect = connectCampaign(game as never);
    expect(typeof game.onCampaignResult).toBe('function');
    const level = campaignLevel('c1-01')!;
    // what Game does at the end of the last zone: the screen first, then the handler
    ui.getState().set({ screen: 'campaignResults' });
    game.onCampaignResult!(sampleResult(level, 'good'));
    const st = ui.getState();
    expect(st.screen).toBe('campaignResults');
    expect(st.campaignUi.outcome?.level.id).toBe('c1-01');
    expect(save.campaign.levels['c1-01'].done).toBe(true);
    expect(save.wallet.credits).toBe(st.campaignUi.outcome!.balance);
    expect(flushed).toBe(1);
    disconnect();
    expect(game.onCampaignResult).toBeNull();
  });

  it('caption helpers: word limit and reading time', () => {
    expect(clampWords('  one   two three ')).toBe('one two three');
    expect(clampWords('a b c d', 3)).toBe('a b c…');
    expect(captionMs('Short.')).toBe(2600);
    expect(captionMs(Array(20).fill('word').join(' '))).toBe(6500);
    expect(captionMs(Array(8).fill('word').join(' '))).toBeGreaterThan(captionMs('Short.'));
  });
});

describe('"still to earn" agrees with the rewards', () => {
  const ONE_OFF: RewardKind[] = ['completion', 'boss', 'shard', 'objective', 'secret'];
  const everything = () => true;

  for (const name of ['fresh', 'early', 'waiting', 'late'] as const) {
    it(`on the "${name}" save: a perfect run pays exactly the one-off rewards listed, then nothing is left`, () => {
      const base = sampleSave(name);
      // every level the rules let you play on this save, one from each state
      const playable = CAMPAIGN_LEVELS.filter((l) => {
        const st = levelState(base, l.id, everything);
        return st === 'open' || st === 'done';
      });
      expect(playable.length).toBeGreaterThan(0);
      for (const level of playable) {
        const save = structuredClone(base);
        const listed = stillToEarn(save, level);
        const o = completeLevel(save, level, sampleResult(level, 'perfect'), { built: everything });
        const paid = (kinds: RewardKind[]) =>
          o.rewards.filter((r) => kinds.includes(r.kind)).reduce((n, r) => n + r.credits, 0);
        const want = (kinds: string[]) =>
          listed.filter((l) => kinds.includes(l.kind)).reduce((n, l) => n + l.credits, 0);
        expect(paid(ONE_OFF), level.id).toBe(want(ONE_OFF));
        // the rank line is the most a rank can still pay: S+ pays all of it
        const rankListed = want(['rank']);
        expect(paid(['rank']), level.id).toBeLessThanOrEqual(rankListed);
        if (o.rank === 'S+') expect(paid(['rank']), level.id).toBe(rankListed);
        // afterwards only a better rank can still be listed
        expect(
          stillToEarn(save, level).filter((l) => l.kind !== 'rank'),
          level.id,
        ).toEqual([]);
      }
    });
  }

  it('lists a new level in full, from the reward table', () => {
    const level = campaignLevel('c3-10')!; // a boss, chapter multiplier 1.2
    const lines = stillToEarn(sampleSave('fresh'), level);
    expect(Object.fromEntries(lines.map((l) => [l.kind, l.credits]))).toEqual({
      completion: 360,
      boss: CREDITS.boss,
      shard: CREDITS.shard,
      objective: 2 * CREDITS.objective,
      rank: CREDITS.rank['S+'],
    });
    expect(earnTotal(lines)).toBe(360 + 600 + 250 + 200 + 500);
  });
});

describe('the samples are states the rules produce', () => {
  const all = sampleBuilt('all');

  it('sample saves', () => {
    expect(SAVE_SAMPLES).toHaveLength(6);
    expect(campaignProgress(sampleSave('fresh')).levelsDone).toBe(0);

    const early = sampleSave('early');
    expect(nextLevel(early, all)?.id).toBe('c1-03');
    expect(early.wallet.credits).toBeGreaterThan(0);

    const waiting = sampleSave('waiting');
    expect(weaponAssembly(waiting, 1)).toMatchObject({ state: 'waiting', missing: ['c1-04', 'c1-07'] });
    expect(chapterProgress(waiting, 2, all).open).toBe(true);
    expect(nextLevel(waiting, all)?.id).toBe('c2-05');

    const assembled = sampleSave('assembled');
    expect(weaponAssembly(assembled, 1)).toMatchObject({ state: 'assembled', owned: true, missing: [] });

    expect(campaignProgress(sampleSave('late')).chaptersDone).toBe(4);

    const complete = campaignProgress(sampleSave('complete'));
    expect(complete).toMatchObject({ complete: true, levelsDone: 60, shards: 60, percent: 100 });
  });

  it('one chapter can show all four level states at once', () => {
    const built = sampleBuilt(['c1-01', 'c1-02', 'c1-03', 'c1-04', 'c1-06']);
    const states = chapterLevels(1).map((l) => levelState(sampleSave('early'), l.id, built));
    expect(states).toEqual([
      'done',
      'done',
      'open',
      'locked',
      'unbuilt',
      'locked',
      'unbuilt',
      'unbuilt',
      'unbuilt',
      'unbuilt',
    ]);
  });

  it('sample outcomes carry what their names say', () => {
    const o = Object.fromEntries(OUTCOME_SAMPLES.map((n) => [n, sampleOutcome(n)]));
    expect(o.first).toMatchObject({ first: true, shard: 'found', next: { id: 'c1-04', state: 'open' } });
    expect(o.first.unlocked.level).toBe('c1-04');
    expect(o.missed).toMatchObject({ first: true, shard: 'missed' });
    expect(o.missed.shardHint).toBe(campaignLevel('c1-03')!.shardHint);
    expect(o.replay).toMatchObject({ first: false, shard: 'held', newBestRank: true });
    expect(o.replay.time.isBest).toBe(true);
    expect(o.story).toMatchObject({ difficulty: 'story', rankRecorded: false, newBestRank: false });
    expect(o.story.rewards.some((r) => r.kind === 'rank')).toBe(false);
    expect(o['chapter-weapon'].unlocked).toMatchObject({
      chapterComplete: 1,
      chapterOpened: 2,
      weapon: 'fangs',
    });
    expect(o['chapter-waiting'].unlocked.weapon).toBeNull();
    expect(o['chapter-waiting'].unlocked.weaponWaiting).toMatchObject({
      weapon: 'fangs',
      missing: ['c1-04', 'c1-07', 'c1-10'],
    });
    expect(o['next-unbuilt'].next).toEqual({ id: 'c1-04', state: 'unbuilt' });
    expect(o['longest-name'].level.name).toBe(
      [...CAMPAIGN_LEVELS].sort((a, b) => b.name.length - a.name.length)[0].name,
    );
    expect(o.last.next).toBeNull();
    expect(o.last.unlocked.campaignComplete).toBe(true);
    // every outcome's Credits are what its lines add up to
    for (const x of Object.values(o)) expect(x.credits).toBe(x.rewards.reduce((n, r) => n + r.credits, 0));
  });

  it('a sample result is deterministic', () => {
    const level = campaignLevel('c2-04')!;
    const a: LevelResult = sampleResult(level, 'good');
    expect(sampleResult(level, 'good')).toEqual(a);
  });
});

describe('presentation rules', () => {
  const dir = 'src/ui/campaign';
  const files = readdirSync(dir).filter((f) => /\.(tsx?|css)$/.test(f));

  it('nothing in the campaign interface is random or re-rolled over time', () => {
    for (const f of files) {
      const s = readFileSync(`${dir}/${f}`, 'utf8');
      expect(s, f).not.toMatch(/Math\.random/);
      expect(s, f).not.toMatch(/Date\.now/);
    }
  });

  it('no animation blinks: the only repeating ones are the slow locked-chapter sheen and ring', () => {
    for (const f of files.filter((x) => x.endsWith('.css'))) {
      const s = readFileSync(`${dir}/${f}`, 'utf8');
      const repeating = [...s.matchAll(/animation:\s*([^;]+);/g)]
        .map((m) => m[1])
        .filter((a) => /infinite/.test(a));
      for (const a of repeating) {
        expect(a, f).toMatch(/^ch(Sheen|Turn)\b/);
        // slow: ten seconds or more a cycle
        expect(Number(/([\d.]+)s/.exec(a)![1]), f).toBeGreaterThanOrEqual(10);
      }
      if (f === 'hud.css') expect(repeating, 'the HUD never loops an animation').toEqual([]);
    }
  });

  it('every game function the campaign interface calls is in connect.ts', () => {
    for (const f of files.filter((x) => /\.tsx?$/.test(x) && x !== 'connect.ts')) {
      const s = readFileSync(`${dir}/${f}`, 'utf8');
      expect(s, f).not.toMatch(/game\.save\.(importCode|exportCode|resetProgress|flush|save)\(/);
      expect(s, f).not.toMatch(/\.startCampaignLevel\(/);
      expect(s, f).not.toMatch(/game\.(quitToMenu|begin|loadLevel|updateSettings)\(/);
    }
  });
});
