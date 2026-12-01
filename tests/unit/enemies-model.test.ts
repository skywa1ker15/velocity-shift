/**
 * Enemy models and animation (src/character/enemies): budgets, rigid skinning, the pose functions'
 * readable warnings, stride that follows real speed, and blending that never pops.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { EnemyPhase } from '../../src/campaign/contract';
import {
  advanceStride,
  Blender,
  blendTime,
  FOOT_DOWN,
  footfalls,
  idleInput,
  Pose,
  POSERS,
  solve,
  type AnimInput,
} from '../../src/character/enemies/anim';
import { buildEnemy, buildStalker } from '../../src/character/enemies/models';
import { KIND_SPECS, reachOf, strideLength, VIEW_KINDS } from '../../src/character/enemies/spec';
import { TickAlpha } from '../../src/character/enemies/tickAlpha';
import { SIM_DT } from '../../src/core/loop';

const PHASES: EnemyPhase[] = [
  'asleep',
  'idle',
  'alert',
  'pursue',
  'circle',
  'windup',
  'attack',
  'recover',
  'stagger',
  'dead',
];
const ALL = VIEW_KINDS.flatMap((kind) => [false, true].map((elite) => buildEnemy(kind, elite)));

describe('enemy models', () => {
  it('stay inside the budget: at most 2,500 triangles each, outline included, in one geometry', () => {
    for (const m of ALL) {
      expect(m.triangles, `${m.kind} ${m.elite}`).toBeLessThanOrEqual(2500);
      expect(m.triangles).toBeGreaterThan(1200); // and are not bare
      expect(m.bones.length).toBeLessThanOrEqual(24);
    }
  });

  it('bind every vertex (hull included) rigidly to one valid bone', () => {
    for (const m of ALL) {
      const w = m.geometry.getAttribute('skinWeight'),
        i = m.geometry.getAttribute('skinIndex');
      expect(w.count).toBe(m.geometry.getAttribute('position').count);
      for (let v = 0; v < w.count; v += 7) {
        expect(w.getX(v)).toBe(1);
        expect(w.getY(v) + w.getZ(v) + w.getW(v)).toBe(0);
        expect(i.getX(v)).toBeLessThan(m.bones.length);
      }
    }
  });

  it('give every bone but the root plates of its own, so every bone is a fragment', () => {
    for (const m of ALL) {
      const used = new Set<number>();
      const i = m.geometry.getAttribute('skinIndex');
      for (let v = 0; v < i.count; v++) used.add(i.getX(v));
      for (let b = 1; b < m.bones.length; b++) expect(used.has(b), `${m.kind} ${m.bones[b].name}`).toBe(true);
      expect(used.has(0)).toBe(false);
      expect(m.radii.slice(1).every((r) => r > 0.02)).toBe(true);
    }
  });

  it('are built the same way every time', () => {
    const a = buildStalker(),
      b = buildStalker();
    expect(Array.from(a.geometry.getAttribute('position').array)).toEqual(
      Array.from(b.geometry.getAttribute('position').array),
    );
  });

  it('read apart: the Bulwark is far broader and carries a shield; elites add silhouette', () => {
    const width = (m: (typeof ALL)[number]) => {
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox!;
      return bb.max.x - bb.min.x;
    };
    const height = (m: (typeof ALL)[number]) => {
      m.geometry.computeBoundingBox();
      return m.geometry.boundingBox!.max.y;
    };
    const [s, se, b, be] = ALL;
    expect(width(b)).toBeGreaterThan(width(s) * 1.5);
    expect(b.guardBones.length).toBe(3);
    expect(s.guardBones.length).toBe(0);
    // elites: taller (crest, horns) and more to them
    expect(height(se)).toBeGreaterThan(height(s) + 0.1);
    expect(height(be)).toBeGreaterThan(height(b) + 0.1);
    expect(se.triangles).toBeGreaterThan(s.triangles);
    expect(be.triangles).toBeGreaterThan(b.triangles);
    // and a different palette
    for (const k of VIEW_KINDS)
      expect(KIND_SPECS[k].elitePalette.light).not.toBe(KIND_SPECS[k].palette.light);
    // the Bulwark is the heavy one, and slower
    expect(KIND_SPECS.bulwark.weight).toBeGreaterThan(KIND_SPECS.stalker.weight);
    expect(KIND_SPECS.bulwark.topSpeed).toBeLessThan(KIND_SPECS.stalker.topSpeed);
  });
});

const input = (o: Partial<AnimInput>): AnimInput => ({ ...idleInput(), ...o });
const posed = (m: (typeof ALL)[number], o: Partial<AnimInput>) => {
  const P = new Pose(m.bones.length),
    out = new Pose(m.bones.length);
  POSERS[m.kind](P.clear(), m, input(o));
  return solve(out, P, m);
};

describe('enemy poses', () => {
  it('are pure: the same state always gives the same pose, for every phase', () => {
    for (const m of ALL)
      for (const phase of PHASES) {
        const o = {
          phase,
          t: 0.21,
          dur: 0.6,
          attack: m.kind === 'stalker' ? 'lunge' : 'bash',
          speed: 3,
          stride: 1.3,
        };
        expect(Array.from(posed(m, o).rot)).toEqual(Array.from(posed(m, o).rot));
        expect(Array.from(posed(m, o).rot).every(Number.isFinite)).toBe(true);
      }
  });

  it('asleep is a statue: nothing in the pose depends on the clock', () => {
    for (const m of ALL) {
      const a = posed(m, { phase: 'asleep', time: 0, t: 0 }),
        b = posed(m, { phase: 'asleep', time: 7.3, t: 4, stride: 2 });
      expect(Array.from(a.rot)).toEqual(Array.from(b.rot));
      expect(Array.from(a.off)).toEqual(Array.from(b.off));
    }
  });

  it("the Stalker's wind-up is a deep crouch that grows through the warning", () => {
    const m = ALL[0];
    const hips = (o: Partial<AnimInput>) => m.bones[m.index.hips].p[1] + posed(m, o).off[1];
    const ready = hips({ phase: 'alert', t: 1 });
    const early = hips({ phase: 'windup', attack: 'lunge', t: 0.05, dur: 0.6 });
    const full = hips({ phase: 'windup', attack: 'lunge', t: 0.6, dur: 0.6 });
    expect(full).toBeLessThan(ready - 0.2);
    expect(full).toBeLessThan(early);
    // the lunge itself leaves the ground, laid out flat
    const lunge = posed(m, { phase: 'attack', attack: 'lunge', t: 0.1, dur: 0.25 });
    expect(lunge.lift).toBeGreaterThan(0.2);
    expect(lunge.rot[m.index.hips * 3]).toBeLessThan(-1);
  });

  it("the Bulwark's wind-up draws the shield back and its bash drives it forward", () => {
    const m = ALL[2];
    const wind = posed(m, { phase: 'windup', attack: 'bash', t: 0.8, dur: 0.8 });
    const hit = posed(m, { phase: 'attack', attack: 'bash', t: 0.2, dur: 0.3 });
    const twist = (P: Pose) => ['hips', 'spine', 'chest'].reduce((a, b) => a + P.rot[m.index[b] * 3 + 1], 0);
    // wound to its left with the shield pulled back toward the body…
    expect(twist(wind)).toBeGreaterThan(0.8);
    expect(wind.aux[2]).toBeGreaterThan(0.1);
    // …then past square, the shield thrust out ahead and the body stepping in behind it
    expect(twist(hit)).toBeLessThan(-0.3);
    expect(hit.aux[2]).toBeLessThan(-0.2);
    expect(hit.off[2]).toBeLessThan(-0.15);
    // without the shield the same attack is thrown with the gauntlet instead
    const bare = posed(m, { phase: 'attack', attack: 'bash', t: 0.2, dur: 0.3, shield: false });
    expect(bare.aux[2]).toBe(0);
    expect(bare.rot[m.index.armUR * 3]).toBeGreaterThan(0.8);
  });

  it('a worn-down figure carries itself differently from a fresh one', () => {
    for (const m of [ALL[0], ALL[2]]) {
      const a = posed(m, { phase: 'idle', health: 1 }),
        b = posed(m, { phase: 'idle', health: 0.2 });
      expect(Array.from(a.rot)).not.toEqual(Array.from(b.rot));
    }
  });
});

describe('stride', () => {
  it('advances by the distance covered: one full cycle per stride length, at any speed', () => {
    for (const kind of VIEW_KINDS)
      for (const v of [0.5, 2, KIND_SPECS[kind].topSpeed]) {
        const L = strideLength(kind, v);
        expect(advanceStride(kind, 0, L, v)).toBeCloseTo(Math.PI * 2, 6);
        // no movement, no stepping
        expect(advanceStride(kind, 1.2, 0, v)).toBe(1.2);
      }
    // faster means longer strides, up to a cap
    expect(strideLength('stalker', 8)).toBeGreaterThan(strideLength('stalker', 2));
    expect(strideLength('stalker', 80)).toBe(KIND_SPECS.stalker.stride[2]);
    // the heavy one steps far less often: at its own top speed, well under the Stalker's cadence
    const cadence = (k: 'stalker' | 'bulwark') =>
      KIND_SPECS[k].topSpeed / strideLength(k, KIND_SPECS[k].topSpeed);
    expect(cadence('bulwark')).toBeLessThan(cadence('stalker') * 0.7);
  });

  it('reports each foot once per cycle', () => {
    let left = 0,
      right = 0,
      ph = 0;
    for (let i = 0; i < 1000; i++) {
      const next = ph + 0.0314;
      const f = footfalls(ph, next);
      if (f & 1) left++;
      if (f & 2) right++;
      ph = next;
    }
    const cycles = ph / (Math.PI * 2);
    expect(Math.abs(left - cycles)).toBeLessThanOrEqual(1);
    expect(Math.abs(right - cycles)).toBeLessThanOrEqual(1);
    expect(footfalls(FOOT_DOWN - 0.01, FOOT_DOWN + 0.01)).toBe(1);
  });
});

describe('blending between phases', () => {
  it('never pops: the frame after any phase change is still the old pose, and then it arrives', () => {
    for (const m of [ALL[0], ALL[2]]) {
      const atk = m.kind === 'stalker' ? 'lunge' : 'bash';
      const target = new Pose(m.bones.length);
      const at = (phase: EnemyPhase) =>
        POSERS[m.kind](
          target.clear(),
          m,
          input({ phase, t: 0.3, dur: 0.6, attack: atk, speed: 2, stride: 0.7 }),
        );
      for (const from of PHASES)
        for (const to of PHASES) {
          if (from === to) continue;
          const b = new Blender(m.bones.length);
          at(from);
          b.update(target, from, atk, from, KIND_SPECS[m.kind].weight, 1 / 240);
          const before = Float32Array.from(b.cur.rot);
          at(to);
          const gap = Math.max(...Array.from(target.rot).map((v, i) => Math.abs(v - before[i])));
          b.update(target, to, atk, from, KIND_SPECS[m.kind].weight, 1 / 240);
          const moved = Math.max(...Array.from(b.cur.rot).map((v, i) => Math.abs(v - before[i])));
          // a pop would move the whole gap in one frame; a blend moves a sliver of it
          expect(moved, `${m.kind} ${from}>${to}`).toBeLessThanOrEqual(gap * 0.06 + 1e-6);
          // and by the end of the blend time it is exactly the new pose
          const frames = Math.ceil(blendTime(from, to, KIND_SPECS[m.kind].weight) * 240) + 1;
          for (let f = 0; f < frames; f++)
            b.update(target, to, atk, from, KIND_SPECS[m.kind].weight, 1 / 240);
          expect(b.settled).toBe(1);
          expect(Array.from(b.cur.rot)).toEqual(Array.from(target.rot));
        }
    }
  });

  it('waking is the slowest change, an attack the quickest; heavy bodies change more slowly', () => {
    expect(blendTime('asleep', 'alert', 0.3)).toBeGreaterThan(blendTime('idle', 'alert', 0.3) * 2);
    expect(blendTime('windup', 'attack', 0.3)).toBeLessThan(blendTime('alert', 'pursue', 0.3));
    expect(blendTime('idle', 'alert', 1)).toBeGreaterThan(blendTime('idle', 'alert', 0.3));
  });
});

describe('attack reach', () => {
  it("uses the simulation's reach when it gives one, and the kind's own table when it does not", () => {
    const given = { shape: 'lane', range: 9, width: 2 } as const;
    expect(reachOf({ kind: 'stalker', attack: 'lunge', reach: given })).toBe(given);
    expect(reachOf({ kind: 'stalker', attack: 'lunge' })).toEqual(KIND_SPECS.stalker.attacks.lunge);
    expect(reachOf({ kind: 'bulwark', attack: 'bash' })?.shape).toBe('arc');
    // an attack id this layer has never heard of still gets the kind's usual marker
    expect(reachOf({ kind: 'bulwark', attack: 'something-new' })).toEqual(KIND_SPECS.bulwark.attacks.bash);
    // kinds with no view yet have no marker
    expect(reachOf({ kind: 'forgehand', attack: 'shot' })).toBeNull();
  });
});

describe('tick interpolation estimate', () => {
  it('locks onto the loop: it closes on the real accumulator and stays within a few percent of a tick', () => {
    // a fixed, irregular run of frame times (about 60 Hz with jitter), fed to a copy of the loop
    const est = new TickAlpha();
    let acc = 0,
      clock = 0,
      worst = 0;
    for (let i = 0; i < 600; i++) {
      const dt = 0.0166 + 0.004 * Math.sin(i * 1.7) + (i % 37 === 0 ? 0.03 : 0);
      acc += dt;
      while (acc >= SIM_DT) {
        clock += SIM_DT;
        acc -= SIM_DT;
      }
      const a = est.update(clock, SIM_DT, dt);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
      if (i > 300) worst = Math.max(worst, Math.abs(a - acc / SIM_DT));
    }
    // (a tick is 1/120 s: three percent of one is a quarter of a millisecond of motion)
    expect(worst).toBeLessThan(0.03);
  });

  it('shows the latest state while the simulation is not advancing', () => {
    const est = new TickAlpha();
    for (let i = 0; i < 5; i++) expect(est.update(3, SIM_DT, 0.016)).toBe(1);
    // and while paused (no frame time, no ticks) it stays where it was
    expect(est.update(3, SIM_DT, 0)).toBe(1);
  });
});

describe('nothing in the enemy shaders or poses runs on a clock or a dice roll', () => {
  const FILES = [
    'src/character/enemies/anim.ts',
    'src/character/enemies/models.ts',
    'src/character/enemies/EnemyView.ts',
    'src/character/enemies/enemyMaterial.ts',
    'src/character/enemies/puppet.ts',
    'src/character/enemies/EnemyPresentation.ts',
    'src/fx/EnemyFx.ts',
    'src/fx/EnemyMarks.ts',
    'src/fx/ScreenMarks.ts',
    'src/render/ShardView.ts',
  ];
  it('no Math.random, no wall clock, no time-stepped patterns', () => {
    for (const f of FILES) {
      const s = readFileSync(f, 'utf8');
      expect(s, f).not.toMatch(/Math\.random|Date\.now|performance\.now/);
      expect(s, f).not.toMatch(/floor\(\s*uTime|floor\(\s*uT\s*\*|fract\(\s*uT/);
    }
    // the marker shaders take no time uniform at all: a marker only ever fills
    for (const f of ['src/fx/EnemyMarks.ts', 'src/fx/ScreenMarks.ts'])
      expect(readFileSync(f, 'utf8')).not.toMatch(/uTime|uT\b/);
  });
});
