/**
 * The Gatekeeper (combat/kinds/gatekeeper.ts) on a bare crown terrace, driven through the real
 * Simulation by the zone autopilot (its boss part, BossBot): every blow told well ahead, nothing
 * that empties a full Integrity in one hit, three phases in order, a lost phase restarting only
 * that phase, its body a fair surface (no crush, no collider switched on inside the runner), and
 * a human-limited player beating it most of the time on standard while losing a few pips.
 */
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/campaign/contract';
import { CampaignBot } from '../../src/campaign/runtime/CampaignBot';
import { GK, GK_J, GK_SEALS, J, newGkPose, solveGk, standPose } from '../../src/combat/bosses/gatekeeperRig';
import type { Enemy } from '../../src/combat/Enemy';
import {
  GK_REACH,
  gatekeeperMarks,
  gatekeeperState,
  gatekeeperStillPose,
  newGkMark,
} from '../../src/combat/kinds/gatekeeper';
import { buildGatekeeper, GK_TRIANGLE_BUDGET } from '../../src/character/bosses/gatekeeperModel';
import { gatekeeperArena } from './boss-arena';

interface Run {
  won: boolean;
  time: number;
  /** Pips lost in each phase (0..2), and runner deaths in each. */
  pips: number[];
  deaths: number[];
  tells: { attack: string; seconds: number }[];
  /** The most pips one blow took, and whether any blow took a full Integrity at once. */
  worst: number;
  oneHit: boolean;
  crushed: number;
  released: number;
  events: string[];
  /** Ticks an enabled box overlapped the runner's capsule (the body must never switch on inside it). */
  inside: number;
}

async function fight(
  o: {
    difficulty?: Difficulty;
    human?: number;
    seconds?: number;
    onTick?: (e: Enemy, t: number) => void;
  } = {},
): Promise<Run> {
  const a = await gatekeeperArena({ difficulty: o.difficulty ?? 'standard' });
  const sim = a.d.sim;
  sim.data.bot = [{ p: [0, 0, -19] }, { p: [0, 0, -17] }, { p: [0, 0, -16], act: 'hold' }];
  const bot = new CampaignBot(sim, null, o.human !== undefined ? { human: { seed: o.human } } : {});
  const gk = () => a.combat.enemies.find((e) => e.kind === 'gatekeeper');
  const r: Run = {
    won: false,
    time: 0,
    pips: [0, 0, 0],
    deaths: [0, 0, 0],
    tells: [],
    worst: 0,
    oneHit: false,
    crushed: 0,
    released: 0,
    events: [],
    inside: 0,
  };
  const phase = () => {
    const e = gk();
    return e?.boss ? Math.min(2, e.boss.phase) : 0;
  };
  let before = a.combat.integrity;
  sim.events.on('integrity', (e) => {
    if (e.type === 'damage') {
      const lost = before - e.pips;
      r.pips[phase()] += lost;
      r.worst = Math.max(r.worst, lost);
      if (before === a.combat.maxIntegrity && e.pips === 0) r.oneHit = true;
    }
    before = e.pips;
  });
  sim.events.on('death', (e) => {
    r.deaths[phase()]++;
    if (e.reason === 'crushed') r.crushed++;
  });
  sim.events.on('event', (e) => {
    if (e.name.startsWith('boss:')) r.events.push(e.name.slice(e.name.lastIndexOf(':') + 1));
  });
  sim.events.on('enemy', (e) => {
    if (e.kind === 'gatekeeper' && e.type === 'tell')
      r.tells.push({ attack: e.attack ?? '', seconds: e.seconds ?? 0 });
  });
  const max = Math.round((o.seconds ?? 300) * 120);
  for (let t = 0; t < max; t++) {
    sim.tick(bot.step());
    const e = gk();
    if (e) {
      const st = gatekeeperState(e)!;
      // a box that is solid now and holds the runner's capsule inside it (beyond a hair)
      for (let i = 0; i < st.body.boxes.length; i++)
        if (st.body.on[i] && st.body.distance(i, sim.player) < -0.05) r.inside++;
      o.onTick?.(e, t);
      r.released = st.body.released;
    }
    if (a.combat.fights[0].state === 'clear') {
      r.won = true;
      break;
    }
  }
  r.time = sim.runTime;
  return r;
}

describe('the Gatekeeper', () => {
  it('its rig stands on the terrace with limbs of the right length, and its model fits its budget', () => {
    const j = standPose(new Float64Array(GK_J), 0) as Float64Array;
    const pose = newGkPose();
    solveGk(j, pose);
    // both ankles at their height over the terrace, the pelvis at standing height
    expect(j[J.ary]).toBeCloseTo(GK.ankle, 3);
    expect(j[J.aly]).toBeCloseTo(GK.ankle, 3);
    expect(j[J.py]).toBeCloseTo(GK.standY, 1);
    const m1 = buildGatekeeper(),
      m2 = buildGatekeeper();
    // the redesign (ch1 boss pass): a far richer mech, still one draw call; the budget is
    // the redesign's own, about the triangles of the arena's own bells and props
    expect(m1.triangles).toBeLessThan(GK_TRIANGLE_BUDGET);
    expect(m1.triangles).toBeGreaterThan(12000);
    // four exhaust stacks on the back, four talons on each claw (a thumb each), and the lights
    expect(m1.stacks).toHaveLength(4);
    expect(m1.talons).toHaveLength(8);
    expect(m1.talons.filter((t) => t.thumb)).toHaveLength(2);
    expect(m1.talons.filter((t) => t.side > 0)).toHaveLength(4);
    for (const st of m1.stacks) expect(st.mouth.every(Number.isFinite)).toBe(true);
    expect(m1.lights.wrists).toHaveLength(2);
    // every bone the geometry is skinned to exists
    const bi = m1.geometry.getAttribute('skinIndex');
    if (bi) for (let i = 0; i < bi.array.length; i++) expect(bi.array[i]).toBeLessThan(m1.bones.length);
    // deterministic: the same build twice
    const p1 = m1.geometry.getAttribute('position').array,
      p2 = m2.geometry.getAttribute('position').array;
    expect(p1.length).toBe(p2.length);
    let diff = 0;
    for (let i = 0; i < p1.length; i++) diff = Math.max(diff, Math.abs(p1[i] - p2[i]));
    expect(diff).toBe(0);
    // a still figure: its statue and fallen poses solve without anything leaving the model
    for (const kind of ['statue', 'fallen'] as const) {
      const s = gatekeeperStillPose(kind, 0, new Float64Array(j.length));
      solveGk(s, pose);
      for (const p of pose.p) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    }
    expect(GK_SEALS.filter((s) => s.tag === 'shoulderL')).toHaveLength(1);
  });

  it('the autopilot beats it in three phases, in order; every blow is told at least a second ahead and none empties a full Integrity', async () => {
    const r = await fight();
    expect(r.won).toBe(true);
    // (it wakes as the runner comes up, before these listeners are on: the arena starts close)
    const order = r.events.filter((e) => ['phase2', 'phase3', 'fall', 'stall'].includes(e));
    expect(order).toEqual(['phase2', 'phase3', 'fall', 'stall']);
    expect(r.tells.length).toBeGreaterThan(4);
    for (const t of r.tells) expect(t.seconds, t.attack).toBeGreaterThanOrEqual(1);
    expect(r.oneHit).toBe(false);
    expect(r.worst).toBeLessThanOrEqual(2);
    expect(r.crushed).toBe(0);
    expect(r.inside).toBe(0);
  }, 300_000);

  it('a lost phase restarts that phase only: the seals already cut stay cut', async () => {
    const a = await gatekeeperArena();
    const sim = a.d.sim;
    sim.data.bot = [{ p: [0, 0, -19] }, { p: [0, 0, -17] }, { p: [0, 0, -16], act: 'hold' }];
    const bot = new CampaignBot(sim, null, {});
    const gk = () => a.combat.enemies.find((e) => e.kind === 'gatekeeper')!;
    let t = 0;
    for (; t < 120 * 200 && !(gk()?.boss?.phase === 1 && gk().boss!.mode === 'fight'); t++)
      sim.tick(bot.step());
    expect(gk().boss!.phase).toBe(1);
    const ankles = ['ankleRo', 'ankleRi', 'ankleLo', 'ankleLi'];
    const cut = () => gatekeeperState(gk())!.hp;
    for (const s of ankles) expect(cut()[s]).toBe(0);
    // the runner falls: the fight resets, but not to the start
    sim.kill('void');
    for (let i = 0; i < 120 * 3; i++) sim.tick(bot.step());
    expect(sim.dead).toBe(false);
    const e = gk();
    expect(e.boss!.phase).toBe(1);
    for (const s of ankles) expect(cut()[s]).toBe(0);
    expect(cut().shoulderR).toBeGreaterThan(0);
    expect(cut().shoulderL).toBeGreaterThan(0);
    // and it is beaten from there
    let won = false;
    for (let i = 0; i < 120 * 240 && !won; i++) {
      sim.tick(bot.step());
      won = a.combat.fights[0].state === 'clear';
    }
    expect(won).toBe(true);
  }, 300_000);

  it('its tells are drawn where its blows land: a stomp under the foot, a slam where the hand comes down, waves outward', async () => {
    const seen = new Set<string>();
    const marks = [newGkMark(), newGkMark(), newGkMark()];
    await fight({
      seconds: 120,
      onTick: (e) => {
        if (e.phase !== 'windup' || !e.attack) return;
        const n = gatekeeperMarks(e, marks);
        expect(n).toBeGreaterThan(0);
        const m = marks[0];
        if (e.attack === 'sweep') {
          expect(m.shape).toBe('sweep');
          expect(m.r0).toBe(GK_REACH.sweepIn);
          expect(m.r1).toBe(GK_REACH.sweepOut);
        } else {
          expect(m.shape).toBe('disc');
          expect(m.r1).toBe(e.attack === 'stomp' ? GK_REACH.stomp : GK_REACH.slam);
          expect(marks[1].shape).toBe('band');
        }
        expect(m.fill).toBeGreaterThanOrEqual(0);
        expect(m.fill).toBeLessThanOrEqual(1);
        seen.add(e.attack);
      },
    });
    expect([...seen].sort()).toEqual(['slam', 'stomp', 'sweep']);
  }, 300_000);

  it('a human-limited player wins on standard most of the time and loses pips doing it; hard costs more', async () => {
    const rows: string[] = [];
    const stats: Record<string, { wins: number; pips: number[]; deaths: number[]; n: number; time: number }> =
      {};
    for (const difficulty of ['standard', 'hard'] as const) {
      const s = (stats[difficulty] = { wins: 0, pips: [0, 0, 0], deaths: [0, 0, 0], n: 0, time: 0 });
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const r = await fight({ difficulty, human: seed });
        s.n++;
        if (r.won) s.wins++;
        s.time += r.time;
        for (let p = 0; p < 3; p++) {
          s.pips[p] += r.pips[p];
          s.deaths[p] += r.deaths[p];
        }
        expect(r.crushed, `${difficulty} seed ${seed}`).toBe(0);
        expect(r.oneHit).toBe(false);
        rows.push(
          `${difficulty} seed ${seed}: won=${r.won} t=${r.time.toFixed(0)}s pips/phase=${r.pips.join('/')} deaths/phase=${r.deaths.join('/')}`,
        );
      }
    }
    for (const [d, s] of Object.entries(stats))
      rows.push(
        `${d}: won ${s.wins}/${s.n}, mean ${(s.time / s.n).toFixed(0)}s, mean pips per phase ${s.pips.map((p) => (p / s.n).toFixed(1)).join(' / ')}, deaths per phase ${s.deaths.join(' / ')}`,
      );
    console.log('[gatekeeper human-limits]\n' + rows.join('\n'));
    const st = stats.standard,
      hd = stats.hard;
    expect(st.wins).toBeGreaterThanOrEqual(4);
    const total = (x: typeof st) =>
      x.pips.reduce((a, b) => a + b, 0) + 4 * x.deaths.reduce((a, b) => a + b, 0);
    expect(total(st) / st.n).toBeGreaterThanOrEqual(1);
    expect(total(hd)).toBeGreaterThan(total(st));
  }, 1_200_000);
});
