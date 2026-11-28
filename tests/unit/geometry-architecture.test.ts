/**
 * Geometry & architecture: the generators are deterministic, stay inside their envelopes, build
 * well-formed (outward-facing) solids without coplanar overlapping faces (z-fighting), and the
 * level dressing never changes what collides: the shadow-casting level mesh lies entirely inside
 * the colliders, and everything hung under the course stays clear of anything the player can reach.
 */
import { readFileSync, readdirSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getEnv } from '../../src/environment/presets';
import {
  generate,
  Kit,
  LANDMARK_KINDS,
  levelClearance,
  paintsFromColors,
  splitParts,
  TOWER_STYLES,
  type Generated,
} from '../../src/geometry';
import { isMonolith, isSlab } from '../../src/geometry/dress';
import { GeoBuilder } from '../../src/render/geometry';
import { LevelView } from '../../src/render/LevelView';
import type { LevelData } from '../../src/levels/types';

const paint = paintsFromColors({
  body: new THREE.Color(0x445566),
  trim: new THREE.Color(0x8899aa),
  deep: new THREE.Color(0x111822),
  glass: new THREE.Color(0x66ccff),
  light: new THREE.Color(0xffaa33),
});

function bounds(g: Generated) {
  const b = new THREE.Box3();
  for (const geo of [g.mass, g.detail]) {
    const p = geo.getAttribute('position');
    if (p) for (let i = 0; i < p.count; i++) b.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
  }
  return b;
}

/** Triangles as [a, b, c, normal] from a geometry. */
function tris(geo: THREE.BufferGeometry) {
  const p = geo.getAttribute('position');
  const idx = geo.getIndex();
  const out: { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; n: THREE.Vector3 }[] = [];
  if (!p || !idx) return out;
  for (let i = 0; i < idx.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(p, idx.getX(i));
    const b = new THREE.Vector3().fromBufferAttribute(p, idx.getX(i + 1));
    const c = new THREE.Vector3().fromBufferAttribute(p, idx.getX(i + 2));
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (n.lengthSq() < 1e-12) continue;
    out.push({ a, b, c, n: n.normalize() });
  }
  return out;
}

/** 2D triangle overlap by separating axes, with the triangles shrunk slightly (edge contact is fine). */
function overlap2(t1: THREE.Vector2[], t2: THREE.Vector2[]) {
  const shrink = (t: THREE.Vector2[]) => {
    const c = t[0]
      .clone()
      .add(t[1])
      .add(t[2])
      .multiplyScalar(1 / 3);
    return t.map((p) => p.clone().lerp(c, 0.02));
  };
  const A = shrink(t1),
    B = shrink(t2);
  for (const T of [A, B])
    for (let i = 0; i < 3; i++) {
      const e = T[(i + 1) % 3].clone().sub(T[i]);
      const ax = new THREE.Vector2(-e.y, e.x);
      const pa = A.map((p) => p.dot(ax)),
        pb = B.map((p) => p.dot(ax));
      if (Math.max(...pa) <= Math.min(...pb) + 1e-6 || Math.max(...pb) <= Math.min(...pa) + 1e-6)
        return false;
    }
  return true;
}

/** Pairs of same-facing triangles lying in the same plane and overlapping: these z-fight. */
function zFights(geos: THREE.BufferGeometry[], tol = 0.004) {
  const groups = new Map<string, ReturnType<typeof tris>>();
  for (const g of geos)
    for (const t of tris(g)) {
      const d = t.n.dot(t.a);
      const k = [t.n.x, t.n.y, t.n.z].map((v) => Math.round(v * 200)).join(',') + '|' + Math.round(d / tol);
      let l = groups.get(k);
      if (!l) groups.set(k, (l = []));
      l.push(t);
    }
  let found = 0;
  for (const l of groups.values()) {
    if (l.length < 2) continue;
    const n = l[0].n;
    const u = new THREE.Vector3()
      .crossVectors(n, Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0))
      .normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    const p2 = (p: THREE.Vector3) => new THREE.Vector2(p.dot(u), p.dot(v));
    const flat = l.map((t) => [p2(t.a), p2(t.b), p2(t.c)]);
    for (let i = 0; i < flat.length; i++)
      for (let j = i + 1; j < flat.length; j++) if (overlap2(flat[i], flat[j])) found++;
  }
  return found;
}

describe('geometry kit', () => {
  it('every primitive is a closed solid whose faces all point outwards', () => {
    const shapes: [string, (k: Kit) => void][] = [
      ['box', (k) => k.box(0, 0, 0, 2, 3, 4, paint.body)],
      ['frustum', (k) => k.frustum(0, 0, 0, 4, 3, 2, 1, 2, paint.body, 0.3, -0.2)],
      ['prism', (k) => k.prism(0, 0, 0, 8, 2, 1.5, 3, paint.body)],
      ['fluted', (k) => k.prism(0, 0, 0, 16, 2, 1.8, 3, paint.body, { flute: 0.1 })],
      ['spire', (k) => k.prism(0, 0, 0, 6, 2, 0, 3, paint.body)],
      ['wedge', (k) => k.wedge(-1, 0, 0, 2, 3, 2, paint.body)],
      ['beam', (k) => k.beam({ x: 0, y: 0, z: 0 }, { x: 3, y: 2, z: 1 }, 0.5, 0.3, paint.body)],
    ];
    for (const [name, make] of shapes) {
      const kit = new Kit();
      make(kit);
      const geo = kit.mass.build();
      const ts = tris(geo);
      const c = new THREE.Vector3();
      const p = geo.getAttribute('position');
      for (let i = 0; i < p.count; i++) c.add(new THREE.Vector3().fromBufferAttribute(p, i));
      c.multiplyScalar(1 / p.count);
      expect(ts.length, name).toBeGreaterThan(3);
      for (const t of ts) {
        const m = t.a
          .clone()
          .add(t.b)
          .add(t.c)
          .multiplyScalar(1 / 3);
        expect(t.n.dot(m.sub(c)), name).toBeGreaterThan(-1e-6);
      }
      geo.dispose();
    }
  });

  it('quads and fans carry box-face coordinates, so they get ink edges like the course', () => {
    const b = new GeoBuilder();
    b.addQuad(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(2, 0, 0),
      new THREE.Vector3(2, 1, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Color(),
      [0, 0, 0],
    );
    const face = b.build().getAttribute('aFace');
    expect([face.getX(2), face.getY(2), face.getZ(2), face.getW(2)]).toEqual([2, 1, 2, 1]);
  });
});

describe('architecture generators', () => {
  it('towers of every style fill their envelope and never leave it, deterministically', () => {
    for (const style of TOWER_STYLES)
      for (let seed = 1; seed <= 12; seed++) {
        const w = 6 + (seed % 5) * 9,
          d = 6 + (seed % 3) * 11,
          h = 40 + seed * 37;
        const g = generate({ kind: 'tower', seed, w, h, d, style }, paint);
        const b = bounds(g);
        const eps = 1e-3;
        expect(b.min.x, `${style}/${seed}`).toBeGreaterThanOrEqual(-w / 2 - eps);
        expect(b.max.x, `${style}/${seed}`).toBeLessThanOrEqual(w / 2 + eps);
        expect(b.min.z, `${style}/${seed}`).toBeGreaterThanOrEqual(-d / 2 - eps);
        expect(b.max.z, `${style}/${seed}`).toBeLessThanOrEqual(d / 2 + eps);
        expect(b.min.y, `${style}/${seed}`).toBeGreaterThanOrEqual(-eps);
        expect(b.max.y, `${style}/${seed}`).toBeLessThanOrEqual(h + eps);
        // it actually fills it: the silhouette reaches near every side and the top
        expect(b.max.y).toBeGreaterThan(h * 0.9);
        expect(Math.max((b.max.x - b.min.x) / w, (b.max.z - b.min.z) / d)).toBeGreaterThan(0.8);
        expect(Math.min((b.max.x - b.min.x) / w, (b.max.z - b.min.z) / d)).toBeGreaterThan(0.45);
        // a budget for one building
        expect(g.triangles, `${style}/${seed}`).toBeLessThan(6000);
        const again = generate({ kind: 'tower', seed, w, h, d, style }, paint);
        expect(Array.from(again.mass.getAttribute('position').array)).toEqual(
          Array.from(g.mass.getAttribute('position').array),
        );
        g.dispose();
        again.dispose();
      }
  });

  it('different seeds give genuinely different towers', () => {
    const sig = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const g = generate({ kind: 'tower', seed, w: 14, h: 140, d: 14 }, paint);
      const b = bounds(g);
      sig.add(`${g.triangles}:${b.max.y.toFixed(1)}:${g.parts.map((p) => p.name).join(',')}`);
      g.dispose();
    }
    expect(sig.size).toBeGreaterThanOrEqual(15);
  });

  it('landmarks of every kind stay inside their envelope', () => {
    for (const landmark of LANDMARK_KINDS)
      for (let seed = 1; seed <= 6; seed++) {
        const w = 70 + seed * 6,
          d = 50,
          h = 200 + seed * 20;
        const g = generate({ kind: 'landmark', seed, w, h, d, landmark }, paint);
        const b = bounds(g);
        const eps = 0.05;
        expect(b.min.x, landmark).toBeGreaterThanOrEqual(-w / 2 - eps);
        expect(b.max.x, landmark).toBeLessThanOrEqual(w / 2 + eps);
        expect(b.min.z, landmark).toBeGreaterThanOrEqual(-d / 2 - eps);
        expect(b.max.z, landmark).toBeLessThanOrEqual(d / 2 + eps);
        expect(b.min.y, landmark).toBeGreaterThanOrEqual(-eps);
        expect(b.max.y, landmark).toBeLessThanOrEqual(h + eps);
        expect(g.triangles, landmark).toBeLessThan(25000);
        g.dispose();
      }
  });

  it('a platform envelope is exactly its collider, and nothing rises above the walkable top', () => {
    for (const [w, h, d] of [
      [4, 1, 6],
      [14, 1, 60],
      [3, 0.4, 3],
      [8, 2, 8],
      [2, 1.5, 12],
    ]) {
      const g = generate({ kind: 'platform', seed: 3, w, h, d }, paint);
      const b = bounds(g);
      expect(b.min.toArray().map((v) => +v.toFixed(5))).toEqual([-w / 2, -h, -d / 2]);
      expect(b.max.toArray().map((v) => +v.toFixed(5))).toEqual([w / 2, 0, d / 2]);
      // the walkable top is ONE face the full size of the collider (same as the plain box)
      const tops = tris(g.mass).filter((t) => t.n.y > 0.99 && Math.abs(t.a.y) < 1e-6);
      let area = 0;
      for (const t of tops)
        area +=
          new THREE.Vector3().subVectors(t.b, t.a).cross(new THREE.Vector3().subVectors(t.c, t.a)).length() /
          2;
      expect(area).toBeCloseTo(w * d, 4);
      g.dispose();
      // its underside stays inside the footprint and below the slab
      const u = generate({ kind: 'platform', seed: 9, w, h, d, under: 6 }, paint);
      const ub = bounds(u);
      expect(ub.max.y).toBeLessThanOrEqual(1e-6);
      expect(ub.min.y).toBeGreaterThanOrEqual(-h - 6 - 1e-3);
      expect(ub.min.x).toBeGreaterThanOrEqual(-w / 2 - 1e-3);
      expect(ub.max.z).toBeLessThanOrEqual(d / 2 + 1e-3);
      u.dispose();
    }
  });

  it('no generated structure has coplanar overlapping faces (no z-fighting)', () => {
    const geos: Generated[] = [];
    for (const style of TOWER_STYLES)
      for (let seed = 1; seed <= 4; seed++)
        geos.push(generate({ kind: 'tower', seed, w: 12 + seed * 5, h: 120, d: 16, style }, paint));
    for (const landmark of LANDMARK_KINDS)
      geos.push(generate({ kind: 'landmark', seed: 2, w: 90, h: 240, d: 50, landmark }, paint));
    for (const k of ['keel', 'girder', 'ribs'] as const)
      geos.push(generate({ kind: 'platform', seed: 5, w: 10, h: 1, d: 30, under: 6, underKind: k }, paint));
    geos.push(generate({ kind: 'bridge', seed: 1, w: 6, h: 3, d: 40 }, paint));
    geos.push(generate({ kind: 'pylon', seed: 1, w: 3, h: 60 }, paint));
    const report: string[] = [];
    for (const g of geos) {
      const n = zFights([g.mass, g.detail]);
      if (n) report.push(`${g.parts.map((p) => p.name).join('/')}: ${n}`);
      g.dispose();
    }
    expect(report).toEqual([]);
  });

  it('parts split into separate geometries (breakable assemblies)', () => {
    const g = generate({ kind: 'tower', seed: 4, w: 16, h: 120, d: 14, style: 'bands' }, paint);
    const parts = splitParts(g);
    expect(parts.size).toBeGreaterThanOrEqual(3);
    let triangles = 0;
    for (const p of parts.values()) triangles += p.getIndex()!.count / 3;
    expect(triangles).toBeLessThanOrEqual(g.mass.getIndex()!.count / 3);
    g.dispose();
  });

  it('generation never uses Math.random', () => {
    const files = readdirSync('src/geometry').map((f) => 'src/geometry/' + f);
    for (const f of [...files, 'src/render/LevelView.ts', 'src/render/geometry.ts'])
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/Math\.random/);
  });
});

describe('level dressing on every course', async () => {
  const { levels } = await import('../../src/levels/registry');
  const built: { id: string; data: LevelData; env: string }[] = [];
  for (const entry of levels)
    built.push({ id: entry.meta.id, data: (await entry.load()).build(), env: entry.meta.env });

  const positions = (v: LevelView) => {
    const out: number[] = [];
    v.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.geometry.getAttribute('position')) {
        const a = m.geometry.getAttribute('position').array;
        out.push(a.length, a[0], a[a.length - 1]);
        let s = 0;
        for (let i = 0; i < a.length; i += 7) s += a[i] * ((i % 13) + 1);
        out.push(Math.round(s * 1000));
      }
    });
    return out;
  };

  it('builds the same geometry every time (deterministic)', () => {
    for (const { id, data, env } of built) {
      const a = new LevelView(data, getEnv(env), null);
      const b = new LevelView(data, getEnv(env), null);
      expect(positions(a), id).toEqual(positions(b));
      a.dispose();
      b.dispose();
    }
  });

  it('dresses each course and keeps it to a triangle budget', () => {
    const lines: string[] = [];
    for (const { id, data, env } of built) {
      const v = new LevelView(data, getEnv(env), null);
      let tri = 0;
      v.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && m.geometry.getIndex())
          tri += m.geometry.getIndex()!.count / 3;
      });
      const s = v.dress!.stats;
      lines.push(`${id}: ${Math.round(tri / 1000)}k tris, ${JSON.stringify(s)}, ${v.lods.length} chunks`);
      expect(s.slabs, id).toBeGreaterThan(5);
      expect(tri, id).toBeLessThan(420_000);
      v.dispose();
    }
    console.log(lines.join('\n'));
  });

  it('the shadow-casting (collider) mesh lies entirely inside the colliders', () => {
    for (const { id, data, env } of built) {
      const v = new LevelView(data, getEnv(env), null);
      const solidMesh = v.group.children.find(
        (o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).castShadow,
      ) as THREE.Mesh;
      const boxes = data.solids.map((s) => {
        const q = s.q
          ? new THREE.Quaternion(...s.q)
          : s.r
            ? new THREE.Quaternion().setFromEuler(new THREE.Euler(s.r[0], s.r[1], s.r[2], 'XYZ'))
            : new THREE.Quaternion();
        return {
          p: new THREE.Vector3(...s.p),
          h: new THREE.Vector3(...s.s).multiplyScalar(0.5),
          inv: q.clone().invert(),
        };
      });
      // bucket by x/z for speed
      const cell = 20;
      const grid = new Map<string, number[]>();
      boxes.forEach((b, i) => {
        const r = b.h.length();
        for (let x = Math.floor((b.p.x - r) / cell); x <= Math.floor((b.p.x + r) / cell); x++)
          for (let z = Math.floor((b.p.z - r) / cell); z <= Math.floor((b.p.z + r) / cell); z++) {
            const k = x + ',' + z;
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k)!.push(i);
          }
      });
      const p = solidMesh.geometry.getAttribute('position');
      const v3 = new THREE.Vector3();
      let outside = 0;
      for (let i = 0; i < p.count; i++) {
        v3.fromBufferAttribute(p, i);
        const cand = grid.get(Math.floor(v3.x / cell) + ',' + Math.floor(v3.z / cell)) ?? [];
        const inside = cand.some((j) => {
          const b = boxes[j];
          const l = v3.clone().sub(b.p).applyQuaternion(b.inv);
          return (
            Math.abs(l.x) <= b.h.x + 2e-3 && Math.abs(l.y) <= b.h.y + 2e-3 && Math.abs(l.z) <= b.h.z + 2e-3
          );
        });
        if (!inside) outside++;
      }
      expect(outside, id).toBe(0);
      v.dispose();
    }
  });

  it('structure hung under the course keeps clear of floors, the racing line and every volume', () => {
    for (const { id, data, env } of built) {
      const v = new LevelView(data, getEnv(env), null);
      const replaced = v.dress!.decor;
      const clear = levelClearance(data, replaced);
      const bad: string[] = [];
      for (const h of v.dress!.hung) {
        if (h.tag.startsWith('ramp:')) continue; // checked along its length when built
        const own = new Set(['solid:' + h.owner]);
        const hits = clear.hits(h.aabb, 0, own);
        if (hits.length) bad.push(`${h.tag} → ${hits.map((b) => b.tag).join(',')}`);
      }
      expect(bad, id).toEqual([]);
      v.dispose();
    }
  });

  it('classifies the shapes it rebuilds conservatively', () => {
    for (const { id, data } of built) {
      for (const s of data.solids) if (isSlab(s)) expect(s.collide, id).not.toBe(false);
      for (const d of data.decor) if (isMonolith(d)) expect(d.s[1], id).toBeGreaterThanOrEqual(25);
    }
  });
});
