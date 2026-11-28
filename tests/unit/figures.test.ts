/** World figures (character/figures.ts): named, convex, separable parts the breakable system can cut. */
import { describe, expect, it } from 'vitest';
import {
  barPart,
  buildGuardian,
  buildTarget,
  figureArt,
  figureBounds,
  figureGroup,
  figureParts,
  taperPart,
} from '../../src/character/figures';
import { clipPart, partCentroid, type ConvexPart, type P3 } from '../../src/render/convex';

/** Every face of a convex part must face away from the part's middle. */
function outwardOk(part: ConvexPart): boolean {
  const c = partCentroid(part);
  for (const f of part.faces) {
    const u: P3 = [f[1][0] - f[0][0], f[1][1] - f[0][1], f[1][2] - f[0][2]];
    const v: P3 = [f[2][0] - f[0][0], f[2][1] - f[0][1], f[2][2] - f[0][2]];
    const n: P3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m: P3 = [0, 0, 0];
    for (const p of f) for (let i = 0; i < 3; i++) m[i] += p[i] / f.length;
    if (n[0] * (m[0] - c[0]) + n[1] * (m[1] - c[1]) + n[2] * (m[2] - c[2]) < -1e-9) return false;
  }
  return true;
}

describe('guardian figure', () => {
  const g = buildGuardian();

  it('has the named groups the breakable system separates', () => {
    const names = g.parts.map((p) => p.name);
    for (const n of [
      'base',
      'legL',
      'legR',
      'waist',
      'torso',
      'shoulderL',
      'shoulderR',
      'armL',
      'armR',
      'head',
      'weapon',
    ])
      expect(names).toContain(n);
    expect(new Set(names).size).toBe(names.length);
    expect(figureGroup(g, 'head').length).toBeGreaterThan(5);
    expect(figureGroup(g, 'nope').length).toBe(0);
    // only the plinth stays standing
    const art = figureArt(g);
    expect(art.remain.length).toBe(figureGroup(g, 'base').length);
    expect(art.cut.length + art.remain.length).toBe(figureParts(g).length);
  });

  it('stands about 2.1 m tall on the ground, facing -Z, inside a sensible footprint', () => {
    const b = figureBounds(figureParts(g));
    expect(b.min[1]).toBeCloseTo(0, 5);
    expect(b.max[1]).toBeGreaterThan(2.05);
    expect(b.max[1]).toBeLessThan(2.25);
    expect(g.height).toBeCloseTo(b.max[1], 1);
    expect(b.max[0]).toBeLessThan(0.62);
    expect(b.min[0]).toBeGreaterThan(-0.62);
    expect(b.max[0]).toBeCloseTo(-b.min[0], 2); // symmetric left to right
    // the head sits on top, the weapon in front
    expect(figureBounds(figureGroup(g, 'head')).min[1]).toBeGreaterThan(1.75);
    expect(figureBounds(figureGroup(g, 'weapon')).min[2]).toBeLessThan(-0.3);
    const mid = (name: string) => {
      const b = figureBounds(figureGroup(g, name));
      return (b.min[0] + b.max[0]) / 2;
    };
    expect(mid('armL')).toBeLessThan(-0.15);
    expect(mid('armR')).toBeGreaterThan(0.15);
    expect(mid('shoulderL')).toBeLessThan(-0.3);
  });

  it('is made of convex parts wound outward, so a plane can cut any of them', () => {
    const parts = figureParts(g);
    expect(parts.length).toBeGreaterThan(50);
    expect(parts.length).toBeLessThan(90);
    for (const p of parts) {
      expect(outwardOk(p)).toBe(true);
      for (const f of p.faces) expect(f.length).toBeGreaterThanOrEqual(3);
    }
    // a slanted cut through the chest splits the torso into two real pieces
    const torso = figureGroup(g, 'torso');
    let both = 0;
    for (const p of torso) {
      const [front, back] = clipPart(p, [0.3, 0.9, 0.1], 1.5);
      if (front && back) both++;
    }
    expect(both).toBeGreaterThan(1);
  });

  it('is deterministic and takes a palette', () => {
    const a = JSON.stringify(figureParts(buildGuardian()).map((p) => p.faces));
    const b = JSON.stringify(figureParts(buildGuardian()).map((p) => p.faces));
    expect(a).toBe(b);
    const red = buildGuardian({ armour: 0xff0000 });
    expect(figureParts(red).some((p) => p.color === 0xff0000)).toBe(true);
    expect(figureParts(g).some((p) => p.color === 0xff0000)).toBe(false);
  });
});

describe('training target', () => {
  const t = buildTarget();

  it('keeps the board where the old disc was, so the bullseye rule still holds', () => {
    const b = figureBounds(figureGroup(t, 'board').filter((p) => p.faces.length > 8));
    expect((b.min[1] + b.max[1]) / 2).toBeCloseTo(1.45, 2);
    expect((b.max[0] - b.min[0]) / 2).toBeGreaterThan(0.44);
    expect((b.max[0] - b.min[0]) / 2).toBeLessThan(0.5);
    expect(b.min[2]).toBeLessThan(0); // the rings face -Z
  });

  it('has named groups, with the stand left standing', () => {
    expect(t.parts.map((p) => p.name)).toEqual(['base', 'post', 'board', 'arms', 'head']);
    const art = figureArt(t);
    expect(art.remain.length).toBe(figureGroup(t, 'base').length + figureGroup(t, 'post').length);
    for (const p of figureParts(t)) expect(outwardOk(p)).toBe(true);
    expect(figureBounds(figureParts(t)).min[1]).toBeCloseTo(0, 5);
  });
});

describe('convex helpers', () => {
  it('taperPart and barPart are closed hexahedra of the asked size', () => {
    const p = taperPart(0.2, 0.1, 0.1, 0.05, 0.4, 0xffffff);
    expect(p.faces.length).toBe(6);
    expect(outwardOk(p)).toBe(true);
    const b = figureBounds([p]);
    expect(b.max[1] - b.min[1]).toBeCloseTo(0.4, 6);
    const bar = barPart([0, 0, 0], [1, 1, 0], 0.1, 0.1, 0xffffff);
    expect(outwardOk(bar)).toBe(true);
    const c = partCentroid(bar);
    expect(c[0]).toBeCloseTo(0.5, 6);
    expect(c[1]).toBeCloseTo(0.5, 6);
  });
});
