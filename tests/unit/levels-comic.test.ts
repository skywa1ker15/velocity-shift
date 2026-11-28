/** The comic director: scoring, the intensity hierarchy, cooldowns, fatigue and fresh words. */
import { describe, expect, it } from 'vitest';
import {
  COMIC_TUNING,
  ComicDirector,
  type ComicEvent,
  type ComicSample,
} from '../../src/comic/ComicDirector';
import { WORDS } from '../../src/comic/words';

/** A tiny scripted runner: feeds the director one tick at a time. */
class Script {
  readonly d: ComicDirector;
  readonly out: ComicEvent[] = [];
  tick = 0;
  pos: [number, number, number] = [0, 0, 0];
  constructor(seed = 1) {
    this.d = new ComicDirector(seed);
    this.d.events.on('comic', (e) => this.out.push(e));
  }
  run(seconds: number, s: Partial<ComicSample> & { vz?: number } = {}) {
    const n = Math.round(seconds * 120);
    const vz = s.vz ?? s.speed ?? 0;
    for (let i = 0; i < n; i++) {
      this.tick++;
      this.pos = [this.pos[0], this.pos[1], this.pos[2] + vz / 120];
      this.d.sample({
        tick: this.tick,
        grounded: s.grounded ?? true,
        speed: s.speed ?? Math.abs(vz),
        pos: this.pos,
        vel: [0, 0, vz],
        wallRunning: s.wallRunning ?? false,
        dashing: s.dashing ?? false,
      });
    }
  }
  /** A jump: take off, fly `air` seconds at `vz`, land. */
  jump(air: number, vz: number, tricks: ('doubleJump' | 'dash')[] = []) {
    this.d.move('jump', this.pos);
    this.run(1 / 120, { grounded: false, vz });
    tricks.forEach((t) => this.d.move(t, this.pos));
    this.run(air, { grounded: false, vz });
    this.d.landed(this.pos, 6);
    this.run(1 / 120, { grounded: true, vz });
  }
  of(cat: string) {
    return this.out.filter((e) => e.category === cat);
  }
}

describe('comic director', () => {
  it('an ordinary jump gets nothing; a long one gets a callout that grows with it', () => {
    const s = new Script();
    s.run(1, { speed: 11 });
    s.jump(0.6, 7); // 4 m hop
    expect(s.of('jump')).toHaveLength(0);
    s.run(5, { speed: 11 });
    s.jump(1.6, 12, ['doubleJump']); // ~19 m with a double jump
    const j = s.of('jump');
    expect(j).toHaveLength(1);
    expect(j[0].tier).toBeGreaterThanOrEqual(2);
    expect(j[0].sub).toMatch(/M$/);
    expect(j[0].anchor).not.toBeNull();
    s.run(5, { speed: 11 });
    s.jump(2.6, 16, ['doubleJump', 'dash']); // a launch pad flight
    expect(s.of('jump').at(-1)!.tier).toBeGreaterThan(j[0].tier);
  });

  it('the same move over and over stops being praised (fatigue)', () => {
    const s = new Script();
    for (let i = 0; i < 6; i++) {
      s.run(COMIC_TUNING.cooldown.jump + 0.1, { speed: 11 });
      s.jump(1.3, 11, ['doubleJump']); // the same good jump each time
    }
    const j = s.of('jump');
    expect(j.length).toBeGreaterThanOrEqual(1);
    expect(j.length).toBeLessThan(4);
    // after a long rest it is fresh again
    s.run(40, { speed: 11 });
    const before = s.of('jump').length;
    s.jump(1.3, 11, ['doubleJump']);
    expect(s.of('jump').length).toBe(before + 1);
  });

  it('speed: only sustained speed counts, a dash burst does not, and it re-arms only after slowing down', () => {
    const s = new Script();
    s.run(0.4, { speed: 26, dashing: true });
    s.run(2, { speed: 11 });
    expect(s.of('speed')).toHaveLength(0);
    s.run(1, { speed: 17 });
    expect(s.of('speed')).toHaveLength(1);
    expect(s.of('speed')[0].tier).toBe(2);
    expect(s.of('speed')[0].anchor).toBeNull();
    s.run(20, { speed: 17 }); // cruising fast: no repeats
    expect(s.of('speed')).toHaveLength(1);
    s.run(1, { speed: 25 }); // faster still: it escalates
    expect(s.of('speed')).toHaveLength(2);
    expect(s.of('speed')[1].tier).toBe(4);
  });

  it('destruction builds through tiers within a window, sword combos by chain length', () => {
    const s = new Script();
    s.run(5);
    for (let i = 0; i < 8; i++) {
      s.d.broke({ by: 'body', pos: [0, 1, i] });
      s.run(0.25);
    }
    const tiers = s.of('smash').map((e) => e.tier);
    expect(tiers[0]).toBe(1);
    expect(tiers).toContain(2);
    expect(Math.max(...tiers)).toBeGreaterThanOrEqual(3);
    // strictly escalating within the burst
    for (let i = 1; i < tiers.length; i++) expect(tiers[i]).toBeGreaterThan(tiers[i - 1]);
    const c = new Script();
    c.run(1);
    for (let k = 1; k <= 6; k++) {
      c.d.broke({ by: 'sword', pos: [0, 1, k], combo: k, air: k === 6 });
      c.run(0.6);
    }
    const sl = c.of('slash');
    expect(sl.length).toBeGreaterThanOrEqual(2);
    expect(sl.at(-1)!.tier).toBeGreaterThanOrEqual(3);
    expect(sl.at(-1)!.sub).toMatch(/^x\d/);
  });

  it('a chain of different moves is a trick; its size sets the tier', () => {
    const s = new Script();
    s.run(1, { speed: 11 });
    for (const m of [
      'jump',
      'wallRun',
      'wallJump',
      'wallRun',
      'wallJump',
      'doubleJump',
      'dash',
      'slide',
    ] as const) {
      s.d.move(m, s.pos);
      s.run(0.3, { grounded: m === 'slide', speed: 11 });
    }
    s.run(2, { speed: 11 });
    const t = s.of('trick');
    expect(t).toHaveLength(1);
    expect(t[0].tier).toBeGreaterThanOrEqual(3);
  });

  it('cascades and hard landings speak in their own words', () => {
    const s = new Script();
    s.run(1);
    s.d.cascade(9, [0, 2, 5], [0, 1]);
    expect(s.of('cascade')[0].tier).toBe(4);
    s.run(1);
    s.d.landed([0, 0, 0], 23);
    expect(s.of('land')[0].tier).toBe(3);
    for (const e of s.out) expect(WORDS[e.category][e.tier]).toContain(e.word);
  });

  it('a global gap keeps callouts apart; only a bigger one may cut in, replacing the smaller', () => {
    const s = new Script();
    s.run(5);
    s.d.broke({ by: 'body', pos: [0, 1, 0] }); // smash tier 1
    s.d.cascade(2, [0, 1, 0], [0, 1]); // cascade tier 1 inside the gap: dropped
    s.d.cascade(5, [0, 1, 0], [0, 1]); // cascade tier 3: cuts in
    expect(s.out.map((e) => [e.category, e.tier])).toEqual([
      ['smash', 1],
      ['cascade', 3],
    ]);
    expect(s.out[1].replaces).toBe(s.out[0].seq);
    expect(s.out[1].impactFrame).toBe(true);
    expect(s.out[1].hitStopMs).toBeGreaterThan(0);
  });

  it('never repeats a word within its memory, and is deterministic per seed', () => {
    const play = (seed: number) => {
      const s = new Script(seed);
      for (let i = 0; i < 30; i++) {
        s.run(6);
        s.d.cascade(3 + (i % 3), [0, 1, i], [0, 1]);
      }
      return s.out;
    };
    const a = play(4);
    const words = a.map((e) => e.word);
    for (let i = 0; i < words.length; i++) {
      const same = a.slice(Math.max(0, i - 2), i).filter((e) => e.word === words[i] && e.tier === a[i].tier);
      expect(same, `${words[i]} repeated`).toHaveLength(0);
    }
    expect(play(4).map((e) => e.word)).toEqual(words);
  });

  it('a restart (ticks going back) forgets the run', () => {
    const s = new Script();
    s.run(2);
    s.d.cascade(9, [0, 1, 0], [0, 1]);
    expect(s.out).toHaveLength(1);
    s.tick = 0;
    s.run(1);
    s.d.cascade(9, [0, 1, 0], [0, 1]); // within the old cooldown, but a new attempt
    expect(s.out).toHaveLength(2);
  });
});
