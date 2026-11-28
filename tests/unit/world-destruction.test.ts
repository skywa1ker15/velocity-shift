/**
 * World destruction, the pure parts: how materials fracture, the fragment budget, the models of
 * every destructible kind, explosive cascades, and the breakable view's pooling.
 */
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BREAKABLE_SPECS } from '../../src/gameplay/breakables';
import type { BreakableDef, BreakableKind } from '../../src/levels/types';
import {
  BREAK_PROFILES,
  CASCADE_TIMING,
  DestructionCascade,
  FUSE_TICKS,
} from '../../src/levels/world/cascade';
import { ARCHETYPES, PROP_IDS, type PropGroup } from '../../src/levels/world/props';
import { art } from '../../src/render/breakArt';
import { BreakableView, FRAGMENT_BUDGET } from '../../src/render/BreakableView';
import { boxPart, type ConvexPart } from '../../src/render/convex';
import { fragmentBudget } from '../../src/render/DestructionPresentation';
import { lethalShape, longAxis } from '../../src/render/entityArt';
import {
  fracturePlanes,
  fragmentCount,
  FRAGMENT_RANGE,
  launch,
  MATERIAL_PROFILES,
  sequence,
  splitGroups,
  type Frame,
} from '../../src/render/fracture';

const volume = (p: ConvexPart) => {
  let v = 0;
  for (const f of p.faces)
    for (let i = 1; i + 1 < f.length; i++) {
      const a = f[0],
        b = f[i],
        c = f[i + 1];
      v +=
        (a[0] * (b[1] * c[2] - b[2] * c[1]) -
          a[1] * (b[0] * c[2] - b[2] * c[0]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
        6;
    }
  return v;
};

const frame = (hx: number, hy: number, hz: number): Frame => ({
  c: [0, 0, 0],
  ax: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  half: [hx, hy, hz],
});
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('fracture by material', () => {
  it('wood goes in planks: slices side by side across the board, not across the grain', () => {
    // a plank 2 m long (x), 0.4 wide (y), 0.04 thick
    const f = frame(1, 0.2, 0.02);
    const planes = fracturePlanes('wood', 4, f, sequence(3));
    expect(planes).toHaveLength(3);
    // every cut runs along the grain: its normal is mostly across the width
    for (const p of planes) expect(Math.abs(p.n[1])).toBeGreaterThan(0.85);
    const groups = splitGroups([boxPart(1, 0.2, 0.02, 0xffffff)], planes);
    expect(groups).toHaveLength(4);
    // each plank still runs most of the board's length
    for (const g of groups) {
      const xs = g.flatMap((p) => p.faces.flatMap((face) => face.map((q) => q[0])));
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1.2);
    }
  });

  it('glass goes in shards that radiate from the blow', () => {
    const f = frame(0.7, 0.5, 0.01);
    const focus: [number, number, number] = [0.2, -0.1, 0];
    const planes = fracturePlanes('glass', 9, f, sequence(5), focus);
    expect(planes.length).toBe(5);
    for (const p of planes) {
      expect(Math.abs(dot(p.n, focus) - p.d)).toBeLessThan(1e-9); // through the point struck
      expect(Math.abs(p.n[2])).toBeLessThan(1e-9); // cuts across the pane, never along it
    }
    const groups = splitGroups([boxPart(0.7, 0.5, 0.01, 0xffffff)], planes);
    expect(groups.length).toBeGreaterThanOrEqual(8);
  });

  it('a stone column goes in drums; metal shears in two', () => {
    const col = frame(0.3, 1.15, 0.3);
    const stone = fracturePlanes('stone', 3, col, sequence(7));
    expect(stone).toHaveLength(2);
    for (const p of stone) expect(Math.abs(p.n[1])).toBeGreaterThan(0.85); // across the shaft
    const metal = fracturePlanes('metal', 2, frame(0.8, 0.6, 0.6), sequence(7));
    expect(metal).toHaveLength(1);
    expect(splitGroups([boxPart(0.8, 0.6, 0.6, 0xffffff)], metal)).toHaveLength(2);
  });

  it('nothing is lost or made: the fragments add up to the object', () => {
    const parts = [boxPart(0.45, 0.45, 0.45, 0xffffff), boxPart(0.1, 0.6, 0.1, 0xffffff)];
    const total = parts.reduce((a, p) => a + volume(p), 0);
    for (const mat of ['wood', 'glass', 'stone', 'metal', 'energy'] as const) {
      const planes = fracturePlanes(mat, 6, frame(0.45, 0.6, 0.45), sequence(11));
      const groups = splitGroups(parts, planes);
      const sum = groups.flat().reduce((a, p) => a + volume(p), 0);
      expect(sum, mat).toBeCloseTo(total, 6);
    }
  });

  it('is repeatable: the same seed breaks the same way, and nothing uses Math.random', () => {
    const f = frame(0.5, 0.5, 0.5);
    expect(fracturePlanes('stone', 8, f, sequence(42))).toEqual(fracturePlanes('stone', 8, f, sequence(42)));
    expect(fracturePlanes('stone', 8, f, sequence(42))).not.toEqual(
      fracturePlanes('stone', 8, f, sequence(43)),
    );
    for (const file of [
      'src/render/fracture.ts',
      'src/render/BreakableView.ts',
      'src/render/breakArt.ts',
      'src/render/entityArt.ts',
      'src/render/DestructionPresentation.ts',
      'src/levels/world/details.ts',
      'src/levels/world/cascade.ts',
    ])
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/Math\.random/);
  });
});

describe('the fragment budget', () => {
  it('distance decides: full count close by, two plain pieces further off, none far away', () => {
    const p = BREAK_PROFILES.shatter;
    expect(fragmentCount(p, 5, 64)).toBe(p.fragments);
    expect(fragmentCount(p, FRAGMENT_RANGE.near + 1, 64)).toBe(2);
    expect(fragmentCount(p, FRAGMENT_RANGE.far + 1, 64)).toBe(0);
    expect(fragmentCount(p, 5, 3)).toBe(3); // never more than there is room for
  });

  it('the cap follows the graphics tier', () => {
    expect(fragmentBudget(0.35)).toBe(FRAGMENT_BUDGET.min);
    expect(fragmentBudget(1)).toBe(FRAGMENT_BUDGET.max);
    expect(fragmentBudget(0.6)).toBeGreaterThan(FRAGMENT_BUDGET.min);
    expect(fragmentBudget(0.6)).toBeLessThan(FRAGMENT_BUDGET.max);
  });

  it('behaviours move differently: collapses drop, scatters fling, topples carry the way you run', () => {
    const fwd: [number, number, number] = [0, 0, 1];
    const out: [number, number, number] = [1, 0, 0];
    const avg = (b: keyof typeof BREAK_PROFILES) => {
      const r = sequence(9);
      let side = 0,
        up = 0,
        along = 0;
      for (let i = 0; i < 40; i++) {
        const L = launch(BREAK_PROFILES[b], 'wood', out, fwd, 0, r);
        side += L.vel[0] / 40;
        up += L.vel[1] / 40;
        along += L.vel[2] / 40;
      }
      return { side, up, along };
    };
    const collapse = avg('collapse'),
      scatter = avg('scatter'),
      shatter = avg('shatter'),
      explode = avg('explode');
    expect(scatter.side).toBeGreaterThan(collapse.side * 2.5);
    expect(scatter.up).toBeGreaterThan(collapse.up * 2.5);
    expect(collapse.along).toBeGreaterThan(0.3); // directional: it goes the way the runner travels
    expect(shatter.along).toBe(0); // a shatter bursts where it stands
    expect(explode.side).toBeGreaterThan(scatter.side);
    expect(BREAK_PROFILES.topple.bend).toBeGreaterThan(0);
    expect(BREAK_PROFILES.swing.hinge).toBe(1);
    expect(MATERIAL_PROFILES.metal.bend).toBeGreaterThan(0); // metal leans before it shears
  });
});

describe('destructible models', () => {
  const kinds = Object.keys(BREAKABLE_SPECS) as BreakableKind[];
  const palette = { accent: 0xff9a3c, glass: 0x88ccff };

  it('every kind has a model that sits in its hit box', () => {
    for (const kind of kinds) {
      const a = art(kind, 1, palette);
      if (kind === 'energy') continue; // a membrane between two posts: no solid body
      expect(a.cut.length, kind).toBeGreaterThan(0);
      const s = BREAKABLE_SPECS[kind];
      const box = new THREE.Box3();
      for (const p of a.cut)
        for (const f of p.faces) for (const q of f) box.expandByPoint(new THREE.Vector3(...q));
      const c = box.getCenter(new THREE.Vector3());
      // the body is centred on the hit box sideways, and the hit-box centre is inside it
      expect(Math.abs(c.x), `${kind} x`).toBeLessThan(0.35);
      expect(Math.abs(c.z), `${kind} z`).toBeLessThan(0.35);
      expect(box.min.y, `${kind} bottom`).toBeLessThan(s.cy + 0.05);
      expect(box.max.y, `${kind} top`).toBeGreaterThan(s.cy - 0.05);
      // and is not wildly bigger than what the blade can hit
      expect(box.max.x - box.min.x, `${kind} width`).toBeLessThan(s.hx * 2 + 1.1);
    }
  });

  it('the new and rebuilt kinds are detailed models, not boxes', () => {
    for (const kind of [
      'crate',
      'container',
      'pillar',
      'column',
      'barrier',
      'pylon',
      'sign',
      'lantern',
      'wall',
      'barrel',
      'blastBarrel',
      'bench',
      'lamp',
      'fence',
      'urn',
      'window',
      'door',
      'hangSign',
    ] as BreakableKind[]) {
      const a = art(kind, 0.7, palette);
      expect(a.cut.length + a.remain.length + a.fine.length, kind).toBeGreaterThanOrEqual(10);
      // surface detail never carries an outline hull (it is the cheap layer)
      for (const p of a.fine) expect(p.opts?.noInk, kind).toBe(true);
    }
  });

  it('stays within a triangle budget per object', () => {
    for (const kind of kinds) {
      const a = art(kind, 1, palette);
      const count = (parts: typeof a.cut) =>
        parts.reduce((n, p) => {
          const t = p.faces.reduce((m, f) => m + f.length - 2, 0);
          return n + (p.opts?.noInk ? t : t * 2); // the outline hull doubles a part
        }, 0);
      const far = count(a.cut) + count(a.remain);
      // guardian figures (there are about twenty a course) may carry more close-range detail,
      // but what is drawn at any distance stays as light as everything else
      const figure = kind === 'sentinel' || kind === 'target';
      expect(far, kind).toBeLessThan(figure ? 700 : 1200);
      expect(far + count(a.fine), kind).toBeLessThan(figure ? 2000 : 1200);
    }
  });
});

describe('explosive cascades', () => {
  const group = (members: number[], blast?: number[]): PropGroup => ({
    id: 'g',
    archetype: 'powderCache',
    behaviour: 'explode',
    members,
    dir: [0, 1],
    blast,
  });
  const run = (cas: DestructionCascade, first: number, n: number, ticks = 400) => {
    const broken = new Array(n).fill(false);
    const order: [number, number][] = [];
    const brk = (i: number, t: number) => {
      if (broken[i]) return;
      broken[i] = true;
      order.push([i, t]);
      cas.onBreak(i, t, [0, 1]);
    };
    brk(first, 0);
    for (let t = 1; t < ticks; t++)
      cas.tick(
        t,
        (i) => broken[i],
        (i) => brk(i, t),
      );
    return order;
  };

  it('the charge takes its group and everything in reach, nearest first', () => {
    const cas = new DestructionCascade([group([0, 1, 2], [5, 4])], 6);
    const order = run(cas, 0, 6);
    expect(order.map((o) => o[0])).toEqual([0, 1, 2, 5, 4]);
    expect(order[1][1]).toBe(CASCADE_TIMING.explode!.first);
    expect(cas.blastSource(5)).toBe(0);
    expect(cas.blastSource(3)).toBe(-1);
  });

  it('breaking a neighbour first lights the fuse: the charge cooks off, then the rest goes', () => {
    const cas = new DestructionCascade([group([0, 1, 2])], 3);
    cas.onBreak(1, 0, [0, 1]);
    expect(cas.waitingIndices()).toEqual([0]); // the charge is next: it shows cracks
    const cas2 = new DestructionCascade([group([0, 1, 2])], 3);
    const order = run(cas2, 1, 3);
    expect(order.map((o) => o[0])).toEqual([1, 0, 2]);
    expect(order[1][1]).toBe(FUSE_TICKS);
  });

  it('charges in reach of each other chain', () => {
    const a = group([0, 1], [2]),
      b = { ...group([2, 3], [4]), id: 'b' },
      c = { ...group([4, 5]), id: 'c' };
    const cas = new DestructionCascade([a, b, c], 6);
    const order = run(cas, 0, 6);
    expect(new Set(order.map((o) => o[0]))).toEqual(new Set([0, 1, 2, 3, 4, 5]));
    const at = (i: number) => order.find((o) => o[0] === i)![1];
    expect(at(2)).toBeGreaterThan(at(0));
    expect(at(4)).toBeGreaterThan(at(2)); // the blast runs down the line
  });

  it('a restart forgets the blast', () => {
    const cas = new DestructionCascade([group([0, 1, 2])], 3);
    cas.onBreak(0, 500, [0, 1]);
    expect(cas.waiting).toBe(2);
    cas.onBreak(0, 3, [0, 1]); // the tick count went back: a new attempt
    expect(cas.waitingIndices().sort()).toEqual([1, 2]);
  });

  it('every archetype has members and a behaviour with a profile', () => {
    const r = sequence(1);
    for (const id of PROP_IDS) {
      const a = ARCHETYPES[id];
      expect(a.members(r).length, id).toBeGreaterThan(0);
      expect(BREAK_PROFILES[a.behaviour], id).toBeDefined();
    }
    expect(ARCHETYPES.powderCache.members(r)[0].kind).toBe('blastBarrel'); // the charge comes first
  });
});

describe('the breakable view', () => {
  const palette = { accent: 0xff9a3c, glass: 0x88ccff };
  const defs: BreakableDef[] = Array.from({ length: 30 }, (_, i) => ({
    id: 'b' + i,
    kind: (['crate', 'barrel', 'urn', 'window', 'fence'] as const)[i % 5],
    p: [i * 2, 0, 0] as [number, number, number],
    ground: 0,
  }));
  const eye = new THREE.Vector3(0, 1.6, -3);
  const vel = new THREE.Vector3(0, 0, 8);

  it('batches intact objects into a few meshes', () => {
    const v = new BreakableView(defs, palette, null);
    const d = v.debug();
    expect(d.batched).toBe(30);
    expect(d.single).toBe(0);
    // 60 m of props: main + detail (+ remains) per cell, far fewer meshes than objects
    expect(v.group.children.length).toBeLessThan(10);
    v.dispose();
  });

  it('never has more fragments alive than its budget, and reuses them', () => {
    const v = new BreakableView(defs, palette, null);
    v.budget = 20;
    for (let i = 0; i < 30; i++) {
      v.break(i, 'body', undefined, vel, eye);
      v.release(i, { by: 'body', profile: BREAK_PROFILES.scatter, dist: 4 });
      expect(v.pieceCount).toBeLessThanOrEqual(20);
    }
    expect(v.pieceCount).toBeGreaterThan(10);
    // everything fades and is retired; the meshes go back to the pool
    for (let t = 0; t < 200; t++) v.update(1 / 60);
    expect(v.pieceCount).toBe(0);
    expect(v.debug().pooled).toBeGreaterThan(10);
    expect(v.debug().pooled).toBeLessThanOrEqual(20);
    v.dispose();
  });

  it('skips fragment detail with distance', () => {
    const v = new BreakableView(defs, palette, null);
    v.break(0, 'body', undefined, vel, eye);
    v.release(0, { by: 'body', profile: BREAK_PROFILES.scatter, dist: FRAGMENT_RANGE.far + 5 });
    expect(v.pieceCount).toBe(0);
    v.break(1, 'body', undefined, vel, eye);
    v.release(1, { by: 'body', profile: BREAK_PROFILES.scatter, dist: FRAGMENT_RANGE.near + 5 });
    expect(v.pieceCount).toBe(2);
    v.break(2, 'body', undefined, vel, eye);
    v.release(2, { by: 'body', profile: BREAK_PROFILES.scatter, dist: 3 });
    expect(v.pieceCount).toBeGreaterThan(4);
    v.dispose();
  });

  it('a sword cut always leaves at least two pieces, and a toppling object leans first', () => {
    const v = new BreakableView(defs, palette, null);
    v.break(
      0,
      'sword',
      { target: 0, nx: 0, ny: 1, nz: 0, tx: 1, ty: 0, tz: 0, kind: 0, power: 0.7 },
      vel,
      eye,
    );
    v.release(0, { by: 'sword', profile: null, dist: 3 });
    expect(v.pieceCount).toBeGreaterThanOrEqual(2);
    const before = v.pieceCount;
    v.break(1, 'body', undefined, vel, eye);
    v.release(1, { by: 'chain', profile: BREAK_PROFILES.topple, dist: 3 });
    expect(v.debug().bends).toBe(1); // leaning: nothing thrown yet
    expect(v.pieceCount).toBe(before);
    for (let t = 0; t < 30; t++) v.update(1 / 60);
    expect(v.debug().bends).toBe(0);
    expect(v.pieceCount).toBeGreaterThan(before);
    v.dispose();
  });

  it('shows cracks on what is next, and clears them when it breaks', () => {
    const v = new BreakableView(defs, palette, null);
    v.setCracked([3, 4]);
    expect(v.isCracked(3) && v.isCracked(4)).toBe(true);
    v.break(3, 'body', undefined, vel, eye);
    expect(v.isCracked(3)).toBe(false);
    v.setCracked([]);
    expect(v.isCracked(4)).toBe(false);
    v.dispose();
  });
});

describe('entity models', () => {
  it('lethal boxes are read by shape: bars and sheets are lasers, blocks are crushers', () => {
    expect(lethalShape([8.4, 0.3, 0.2])).toBe('beam');
    expect(lethalShape([0.5, 4, 0.5])).toBe('beam');
    expect(lethalShape([9.6, 4, 0.3])).toBe('curtain');
    expect(lethalShape([9, 3, 4])).toBe('block');
    expect(longAxis([0.2, 0.3, 8.4])).toBe(2);
    expect(longAxis([0, 6, 0])).toBe(1);
  });
});
