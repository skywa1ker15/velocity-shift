/**
 * Halcyon, the relay city (Chapter 1): the vocabulary a zone is dressed with.
 *
 * Sunlit sandstone houses with tiled roofs and shuttered windows, arcades, bell towers, the
 * aqueduct in the distance, awnings, washing lines, postboxes, cypress and orchard trees. All of
 * it is decoration (no collision) written as ordinary `DecorDef` data in a zone's unrolled space,
 * so it merges into the level's static meshes and costs no draw calls. Material roles in the
 * Halcyon presets: base = sandstone, alt = terracotta, dark = umber stone and timber,
 * glass = teal (shutters, awnings, domes, water), accent = gold.
 *
 * Nothing here is random: variety comes from the zone's seeded generator or from the arguments.
 */
import type { MatId } from '../types';
import type { Zone } from './zone';

const PI = Math.PI;

export interface HouseOpts {
  /** Centre x, the z it spans, and the height of its eaves. */
  x: number;
  z0: number;
  z1: number;
  w: number;
  top: number;
  roof?: 'tile' | 'flat' | 'terrace' | 'dome';
  /** Faces that get windows: toward -X / +X ('r' / 'l' of the runner), -Z / +Z ('s' / 'n'). */
  faces?: string;
  mat?: MatId;
  /** Ridge runs along 'z' (default) or 'x'. */
  ridge?: 'x' | 'z';
  /** Storeys of windows from the eaves down (default 2). */
  rows?: number;
  chimney?: boolean;
}

/** A house: a sandstone body from the ground to its eaves, windows with teal shutters, a roof. */
export function house(zn: Zone, o: HouseOpts) {
  const b = zn.b,
    g = zn.ground;
  const d = o.z1 - o.z0,
    zc = (o.z0 + o.z1) / 2,
    h = o.top - g;
  if (h <= 0.5 || d <= 0.5) return;
  const mat = o.mat ?? 'base';
  b.decor('box', [o.x, g + h / 2, zc], [o.w, h, d], mat);
  // a string course under the eaves
  b.decor('box', [o.x, o.top - 0.25, zc], [o.w + 0.5, 0.3, d + 0.5], 'dark');
  const faces = o.faces ?? '';
  const rows = o.rows ?? 2;
  for (const f of faces) {
    const alongZ = f === 'r' || f === 'l';
    const len = alongZ ? d : o.w;
    const n = Math.max(1, Math.floor((len - 1.2) / 3.4));
    const sign = f === 'l' || f === 'n' ? 1 : -1;
    for (let r = 0; r < rows; r++) {
      const wy = o.top - 2.3 - r * 3.3;
      if (wy - 1 < g + 1) break;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5 - n / 2) * (len / n);
        const px = alongZ ? o.x + sign * (o.w / 2 + 0.03) : o.x + u,
          pz = alongZ ? zc + u : zc + sign * (d / 2 + 0.03);
        const open = (i + r + Math.round(o.x + zc)) % 3 !== 0;
        // the opening, and a pair of shutters either side (or closed across it)
        b.decor('box', [px, wy, pz], alongZ ? [0.1, 1.5, 0.95] : [0.95, 1.5, 0.1], open ? 'dark' : 'glass');
        if (open)
          for (const e of [-1, 1])
            b.decor(
              'box',
              alongZ ? [px + sign * 0.03, wy, pz + e * 0.72] : [px + e * 0.72, wy, pz + sign * 0.03],
              alongZ ? [0.08, 1.5, 0.42] : [0.42, 1.5, 0.08],
              'glass',
            );
        b.decor(
          'box',
          alongZ ? [px + sign * 0.06, wy - 0.85, pz] : [px, wy - 0.85, pz + sign * 0.06],
          alongZ ? [0.22, 0.12, 1.3] : [1.3, 0.12, 0.22],
          'dark',
        );
      }
    }
  }
  const roof = o.roof ?? 'tile';
  if (roof === 'tile') tileRoof(zn, o.x, o.top, zc, o.w, d, o.ridge ?? (d >= o.w ? 'z' : 'x'));
  else if (roof === 'flat' || roof === 'terrace') {
    // a parapet round a flat roof
    for (const sx of [-1, 1])
      b.decor('box', [o.x + sx * (o.w / 2 - 0.2), o.top + 0.45, zc], [0.4, 0.9, d], mat);
    for (const sz of [-1, 1])
      b.decor('box', [o.x, o.top + 0.45, zc + sz * (d / 2 - 0.2)], [o.w - 0.8, 0.9, 0.4], mat);
    if (roof === 'terrace') b.decor('box', [o.x, o.top + 0.04, zc], [o.w - 0.9, 0.08, d - 0.9], 'alt');
  } else if (roof === 'dome') {
    b.decor('box', [o.x, o.top + 0.5, zc], [o.w * 0.72, 1, d * 0.72], mat);
    b.decor('orb', [o.x, o.top + 1, zc], [o.w * 0.66, o.w * 0.6, d * 0.66], 'glass');
    b.decor('box', [o.x, o.top + 1 + o.w * 0.3 + 0.4, zc], [0.18, 1.2, 0.18], 'accent', { glow: 0.6 });
  }
  if (o.chimney) {
    const cx = o.x + o.w * 0.28,
      cz = zc - d * 0.22;
    b.decor('box', [cx, o.top + 1.3, cz], [0.9, 2.6, 0.9], mat);
    b.decor('box', [cx, o.top + 2.7, cz], [1.15, 0.25, 1.15], 'dark');
  }
}

/**
 * A pitched tiled roof over a w x d footprint whose eaves are at `y`: two terracotta slopes, a
 * ridge cap, and gable ends closed in sandstone.
 */
export function tileRoof(zn: Zone, x: number, y: number, z: number, w: number, d: number, ridge: 'x' | 'z') {
  const b = zn.b;
  const span = ridge === 'z' ? w : d,
    len = ridge === 'z' ? d : w;
  const rise = Math.min(3.2, span * 0.28);
  const slope = Math.hypot(span / 2, rise) + 0.5;
  const a = Math.atan2(rise, span / 2);
  for (const e of [-1, 1]) {
    if (ridge === 'z')
      b.decor('box', [x + e * (span / 4 + 0.1), y + rise / 2 + 0.1, z], [slope, 0.28, len + 0.8], 'alt', {
        r: [0, 0, -e * a],
      });
    else
      b.decor('box', [x, y + rise / 2 + 0.1, z + e * (span / 4 + 0.1)], [len + 0.8, 0.28, slope], 'alt', {
        r: [e * a, 0, 0],
      });
  }
  // ridge cap, and the gables: a stepped triangle of sandstone at each end
  if (ridge === 'z') b.decor('box', [x, y + rise + 0.2, z], [0.5, 0.3, len + 1], 'dark');
  else b.decor('box', [x, y + rise + 0.2, z], [len + 1, 0.3, 0.5], 'dark');
  for (const e of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const f = 1 - (k + 0.5) / 3;
      const gw = span * f,
        gy = y + (rise * (k + 0.5)) / 3;
      if (ridge === 'z') b.decor('box', [x, gy, z + e * (len / 2 - 0.2)], [gw, rise / 3, 0.4], 'base');
      else b.decor('box', [x + e * (len / 2 - 0.2), gy, z], [0.4, rise / 3, gw], 'base');
    }
}

/**
 * A bell tower: a square sandstone shaft in stages, an open belfry with a gold bell, and a
 * pyramid cap in terracotta. `base` is the height it rises from, `h` the height of the shaft.
 */
export function bellTower(zn: Zone, x: number, z: number, base: number, h: number, w = 5.5) {
  const b = zn.b;
  // stages under 25 m each (taller blocks would be taken for towers by the dressing pass)
  const stages = Math.max(1, Math.ceil(h / 16));
  for (let i = 0; i < stages; i++) {
    const sh = h / stages,
      sw = w - i * 0.35;
    b.decor('box', [x, base + sh * (i + 0.5), z], [sw, sh, sw], 'base');
    b.decor('box', [x, base + sh * (i + 1) - 0.2, z], [sw + 0.5, 0.4, sw + 0.5], 'dark');
    // a slit window on each face of each stage
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      b.decor(
        'box',
        [x + dx * (sw / 2 + 0.02), base + sh * (i + 0.55), z + dz * (sw / 2 + 0.02)],
        dx ? [0.1, 2.2, 0.6] : [0.6, 2.2, 0.1],
        'dark',
      );
  }
  const top = base + h,
    bw = w - stages * 0.35;
  // the belfry: four corner piers, a ring beam, the bell
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.decor('box', [x + sx * (bw / 2 - 0.4), top + 2, z + sz * (bw / 2 - 0.4)], [0.8, 4, 0.8], 'base');
  b.decor('box', [x, top + 4.25, z], [bw + 0.4, 0.5, bw + 0.4], 'dark');
  b.decor('orb', [x, top + 2.4, z], [1.7, 1.9, 1.7], 'accent', { glow: 0.35 });
  b.decor('box', [x, top + 3.6, z], [0.2, 0.8, 0.2], 'dark');
  // the cap: a pyramid (an octahedron turned 45°, its lower half inside the belfry)
  const a = (bw / 2 + 0.5) * Math.SQRT2;
  b.decor('shard', [x, top + 4.5, z], [a, 4.6, a], 'alt', { r: [0, PI / 4, 0] });
  b.decor('box', [x, top + 9.4, z], [0.14, 1.4, 0.14], 'accent', { glow: 0.8 });
}

/**
 * The aqueduct: a run of piers and arches carrying a channel, from (x0, z0) to (x1, z1) with its
 * channel at height `top`. Meant for the distance; `piers` sets how many.
 */
export function aqueduct(
  zn: Zone,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  top: number,
  piers = 8,
  thick = 5,
) {
  const b = zn.b,
    g = zn.ground - 30;
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
  const bay = len / piers;
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2;
  // the channel and its parapet
  b.decor('box', [cx, top - 1.2, cz], alongX ? [len + 4, 2.4, thick + 1] : [thick + 1, 2.4, len + 4], 'base');
  b.decor(
    'box',
    [cx, top + 0.3, cz],
    alongX ? [len + 4, 0.6, thick + 1.6] : [thick + 1.6, 0.6, len + 4],
    'dark',
  );
  // the arcade under it: spandrels over each pier, leaving arched openings between
  const archTop = top - 2.4;
  for (let i = 0; i <= piers; i++) {
    const t = i / piers;
    const px = x0 + (x1 - x0) * t,
      pz = z0 + (z1 - z0) * t;
    const pw = Math.min(5, bay * 0.3);
    // piers are built in stages so none reads as a tower block
    const total = archTop - g;
    const st = Math.max(1, Math.ceil(total / 22));
    for (let k = 0; k < st; k++)
      b.decor(
        'box',
        [px, g + (total * (k + 0.5)) / st, pz],
        alongX ? [pw, total / st, thick] : [thick, total / st, pw],
        'base',
      );
    // the springing of the arches: two stepped corbels either side of the pier's head
    for (const e of [-1, 1])
      for (let k = 0; k < 2; k++) {
        const off = pw / 2 + (k + 0.5) * (bay * 0.14),
          hh = (2 - k) * (bay * 0.16);
        if (i === 0 && e < 0) continue;
        if (i === piers && e > 0) continue;
        b.decor(
          'box',
          alongX ? [px + e * off, archTop - hh / 2, pz] : [px, archTop - hh / 2, pz + e * off],
          alongX ? [bay * 0.14, hh, thick - 0.4] : [thick - 0.4, hh, bay * 0.14],
          'base',
        );
      }
  }
}

/**
 * An arcade front: columns carrying round-headed arches and an entablature, along Z at `x` from
 * z0 to z1, standing on `y`, `h` to the top of the arches. Decoration only.
 */
export function arcadeFront(zn: Zone, x: number, z0: number, z1: number, y: number, h = 4.6, bay = 4) {
  const b = zn.b;
  const n = Math.max(1, Math.round((z1 - z0) / bay));
  const step = (z1 - z0) / n;
  for (let i = 0; i <= n; i++) {
    const z = z0 + i * step;
    b.decor('box', [x, y + (h - 1) / 2, z], [0.55, h - 1, 0.55], 'base');
    b.decor('box', [x, y + 0.18, z], [0.85, 0.36, 0.85], 'dark');
    b.decor('box', [x, y + h - 1.1, z], [0.8, 0.22, 0.8], 'dark');
    if (i === n) break;
    // the arch head: a lintel with two haunches
    b.decor('box', [x, y + h - 0.3, z + step / 2], [0.5, 0.6, step], 'base');
    for (const e of [-1, 1])
      b.decor('box', [x, y + h - 0.82, z + step / 2 + e * (step / 2 - 0.55)], [0.48, 0.5, 0.9], 'base');
  }
  b.decor('box', [x, y + h + 0.2, (z0 + z1) / 2], [0.8, 0.4, z1 - z0 + 0.8], 'dark');
}

/** The same across the line: an arcade front along X at `z`. */
export function arcadeFrontX(zn: Zone, z: number, x0: number, x1: number, y: number, h = 4.6, bay = 4) {
  const b = zn.b;
  const n = Math.max(1, Math.round((x1 - x0) / bay));
  const step = (x1 - x0) / n;
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * step;
    b.decor('box', [x, y + (h - 1) / 2, z], [0.55, h - 1, 0.55], 'base');
    b.decor('box', [x, y + 0.18, z], [0.85, 0.36, 0.85], 'dark');
    b.decor('box', [x, y + h - 1.1, z], [0.8, 0.22, 0.8], 'dark');
    if (i === n) break;
    b.decor('box', [x + step / 2, y + h - 0.3, z], [step, 0.6, 0.5], 'base');
    for (const e of [-1, 1])
      b.decor('box', [x + step / 2 + e * (step / 2 - 0.55), y + h - 0.82, z], [0.9, 0.5, 0.48], 'base');
  }
  b.decor('box', [(x0 + x1) / 2, y + h + 0.2, z], [x1 - x0 + 0.8, 0.4, 0.8], 'dark');
}

/** A cloth awning: a slanted teal (or terracotta) sheet on two poles, shading `d` metres out along X. */
export function awning(
  zn: Zone,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  side: 1 | -1,
  mat: MatId = 'glass',
) {
  const b = zn.b;
  b.decor('box', [x + (side * d) / 2, y + 2.75, z], [d + 0.2, 0.07, w], mat, { r: [0, 0, side * 0.2] });
  for (const e of [-1, 1])
    b.decor('box', [x + side * (d - 0.15), y + 1.25, z + e * (w / 2 - 0.1)], [0.08, 2.5, 0.08], 'dark');
  // a striped valance along its front edge
  b.decor('box', [x + side * d, y + 2.36, z], [0.05, 0.3, w], 'accent', { glow: 0.15 });
}

/**
 * A washing line between two points at the same height, with cloths pegged along it. `seed`
 * picks the cloths (sizes and colours), so every line differs and none ever changes.
 */
export function washing(zn: Zone, x0: number, z0: number, x1: number, z1: number, y: number, seed = 0) {
  const b = zn.b;
  const dx = x1 - x0,
    dz = z1 - z0,
    len = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  b.decor('box', [(x0 + x1) / 2, y, (z0 + z1) / 2], [0.04, 0.04, len], 'dark', { r: [0, yaw, 0] });
  const n = Math.max(2, Math.floor(len / 1.5));
  const mats: MatId[] = ['base', 'glass', 'alt', 'base', 'accent', 'glass'];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.6) / (n + 0.2);
    const k = (i * 7 + seed * 3) % 6;
    const cw = 0.7 + ((i * 5 + seed) % 3) * 0.25,
      ch = 0.8 + ((i * 3 + seed * 2) % 4) * 0.22;
    b.decor('box', [x0 + dx * t, y - ch / 2 - 0.03, z0 + dz * t], [0.03, ch, cw], mats[k], {
      r: [0, yaw, 0],
      glow: mats[k] === 'accent' ? 0.1 : undefined,
    });
  }
}

/** A postbox: a teal pillar box with a gold slot and a domed cap (the story pages sit in these). */
export function postbox(zn: Zone, x: number, y: number, z: number) {
  const b = zn.b;
  b.decor('box', [x, y + 0.1, z], [0.62, 0.2, 0.62], 'dark');
  b.decor('box', [x, y + 0.75, z], [0.5, 1.1, 0.5], 'glass');
  b.decor('box', [x, y + 1.36, z], [0.6, 0.14, 0.6], 'dark');
  b.decor('orb', [x, y + 1.42, z], [0.5, 0.36, 0.5], 'glass');
  for (const [dx, dz] of [
    [0.26, 0],
    [-0.26, 0],
    [0, 0.26],
    [0, -0.26],
  ])
    b.decor('box', [x + dx, y + 1.02, z + dz], dx ? [0.03, 0.07, 0.3] : [0.3, 0.07, 0.03], 'accent', {
      glow: 0.9,
    });
}

/** A cypress: a dark trunk and a tall teal flame of foliage. */
export function cypress(zn: Zone, x: number, y: number, z: number, h = 7) {
  const b = zn.b;
  b.decor('box', [x, y + 0.5, z], [0.3, 1, 0.3], 'dark');
  b.decor('shard', [x, y + 1 + h / 2, z], [0.85, h / 2, 0.85], 'glass');
}

/** An orchard tree: a trunk, a round teal crown and a few gold fruit. */
export function orchardTree(zn: Zone, x: number, y: number, z: number, h = 4.2, seed = 0) {
  const b = zn.b;
  b.decor('box', [x, y + (h - 1.4) / 2, z], [0.34, h - 1.4, 0.34], 'dark');
  b.decor('orb', [x, y + h - 0.4, z], [3.1, 2.5, 3.1], 'glass');
  b.decor('orb', [x + 0.9, y + h - 1.1, z - 0.5], [1.7, 1.4, 1.7], 'glass');
  for (let i = 0; i < 3; i++) {
    const a = seed * 1.3 + i * 2.1;
    b.decor(
      'orb',
      [x + Math.cos(a) * 1.25, y + h - 1 + (i % 2) * 0.5, z + Math.sin(a) * 1.25],
      [0.3, 0.3, 0.3],
      'accent',
      {
        glow: 0.5,
      },
    );
  }
}

/** A stone planter with a shrub (teal), `w` x `d`. */
export function planter(zn: Zone, x: number, y: number, z: number, w: number, d: number) {
  const b = zn.b;
  b.decor('box', [x, y + 0.3, z], [w, 0.6, d], 'base');
  b.decor('box', [x, y + 0.62, z], [w - 0.3, 0.06, d - 0.3], 'dark');
  const n = Math.max(1, Math.round(Math.max(w, d) / 1.4));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n - 0.5;
    b.decor(
      'orb',
      [x + (w >= d ? t * (w - 0.6) : 0), y + 1, z + (w >= d ? 0 : t * (d - 0.6))],
      [1.1, 0.95, 1.1],
      'glass',
    );
  }
}

/** A fountain's upper works (the basin is the arena's cover): a stem, two bowls, a gold finial, water. */
export function fountainTop(zn: Zone, x: number, y: number, z: number, r: number) {
  const b = zn.b;
  b.decor('box', [x, y + 0.5, z], [r * 1.5, 0.08, r * 1.5], 'glass', { glow: 0.2 });
  b.decor('pillar', [x, y + 1.3, z], [0.7, 2.6, 0.7], 'base');
  b.decor('pillar', [x, y + 1.75, z], [r * 1.05, 0.22, r * 1.05], 'base');
  b.decor('pillar', [x, y + 1.88, z], [r * 0.9, 0.06, r * 0.9], 'glass', { glow: 0.2 });
  b.decor('pillar', [x, y + 2.7, z], [r * 0.5, 0.18, r * 0.5], 'base');
  b.decor('orb', [x, y + 3.15, z], [0.5, 0.6, 0.5], 'accent', { glow: 0.7 });
}

/** A hanging lantern on a wall bracket (gold light). `side`: which way the bracket reaches along X. */
export function wallLantern(zn: Zone, x: number, y: number, z: number, side: 1 | -1) {
  const b = zn.b;
  b.decor('box', [x + side * 0.4, y, z], [0.8, 0.07, 0.07], 'dark');
  b.decor('box', [x + side * 0.75, y - 0.38, z], [0.3, 0.5, 0.3], 'accent', { glow: 0.9 });
  b.decor('box', [x + side * 0.75, y - 0.08, z], [0.4, 0.08, 0.4], 'dark');
}

/** A market stall: a counter, crates of goods and a striped awning on four poles. */
export function stall(zn: Zone, x: number, y: number, z: number, w = 3, mat: MatId = 'alt') {
  const b = zn.b;
  b.decor('box', [x, y + 0.45, z], [1.2, 0.9, w], 'dark');
  b.decor('box', [x, y + 0.95, z], [1.4, 0.1, w + 0.2], 'base');
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.decor('box', [x + sx * 0.75, y + 1.35, z + sz * (w / 2 + 0.05)], [0.08, 2.7, 0.08], 'dark');
  b.decor('box', [x, y + 2.75, z], [1.9, 0.07, w + 0.5], mat, { r: [0, 0, 0.12] });
  for (let i = 0; i < 3; i++)
    b.decor(
      'orb',
      [x - 0.1, y + 1.13, z + (i - 1) * (w / 3.4)],
      [0.5, 0.3, 0.5],
      i % 2 ? 'accent' : 'glass',
      {
        glow: i % 2 ? 0.25 : undefined,
      },
    );
}

/** A rooftop garden bed: low walls, soil and rows of teal planting with gold blooms. */
export function gardenBed(zn: Zone, x: number, y: number, z: number, w: number, d: number, seed = 0) {
  const b = zn.b;
  b.decor('box', [x, y + 0.22, z], [w, 0.44, d], 'base');
  b.decor('box', [x, y + 0.46, z], [w - 0.35, 0.05, d - 0.35], 'dark');
  const nx = Math.max(1, Math.floor(w / 1.2)),
    nz = Math.max(1, Math.floor(d / 1.2));
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const px = x + ((i + 0.5) / nx - 0.5) * (w - 0.5),
        pz = z + ((j + 0.5) / nz - 0.5) * (d - 0.5);
      const k = (i * 3 + j * 5 + seed) % 4;
      b.decor('orb', [px, y + 0.75, pz], [0.9, 0.7 + k * 0.12, 0.9], 'glass');
      if (k === 0)
        b.decor('orb', [px + 0.2, y + 1.15, pz - 0.1], [0.22, 0.22, 0.22], 'accent', { glow: 0.6 });
    }
}

/** A pergola: posts and beams over a w x d patch, with a vine canopy. */
export function pergola(zn: Zone, x: number, y: number, z: number, w: number, d: number, h = 3.2) {
  const b = zn.b;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.decor('box', [x + sx * (w / 2 - 0.15), y + h / 2, z + sz * (d / 2 - 0.15)], [0.24, h, 0.24], 'dark');
  for (const sx of [-1, 1])
    b.decor('box', [x + sx * (w / 2 - 0.15), y + h + 0.1, z], [0.2, 0.2, d + 0.6], 'dark');
  const n = Math.max(2, Math.round(d / 1.1));
  for (let i = 0; i < n; i++)
    b.decor('box', [x, y + h + 0.28, z + ((i + 0.5) / n - 0.5) * d], [w + 0.6, 0.12, 0.14], 'dark');
  b.decor('box', [x, y + h + 0.42, z], [w * 0.8, 0.1, d * 0.8], 'glass');
}

export interface TownOpts {
  /** Unrolled z range to line with houses (default: the whole zone so far, and a little beyond). */
  from?: number;
  to?: number;
  /** Distance from the line to the nearest house fronts (default 20). */
  setback?: number;
  /** Eaves relative to the line's floor there: lowest and highest (default -3 .. 5). */
  eaves?: [number, number];
  /** Storeys of windows (default 2). */
  rows?: number;
  /** How often a dome or a flat roof replaces a tiled one (default: domes rarely). */
  domes?: boolean;
  /** A bell tower about every this many metres, alternating sides (default 190; 0 for none). */
  towers?: number;
  /** A cypress about every this many metres (default 95; 0 for none). */
  cypresses?: number;
  /** The aqueduct across the far end, this far past the cursor (default 75; 0 for none), and its height over the line. */
  aqueduct?: number;
  aqueductTop?: number;
}

/**
 * The town round a zone: a row of houses either side of the whole line, following it as it shifts
 * and climbs, bell towers and cypresses at intervals, and the aqueduct across the far end. Call it
 * last, before closing the zone. Nothing is placed where the zone itself stands, nor on the inside
 * of a corner (where the rows before and after it would run into each other).
 */
export function town(zn: Zone, o: TownOpts = {}) {
  const g = zn.ground;
  const from = o.from ?? -12,
    to = o.to ?? zn.z + 30;
  const setback = o.setback ?? 20;
  const [e0, e1] = o.eaves ?? [-3, 5];
  // what the zone has built, in plan (unrolled): nothing of the town may stand in it
  const taken = zn.b.data.solids.map((s) => {
    const hx = Math.hypot(s.s[0], s.q || s.r ? s.s[2] : 0) / 2 || s.s[0] / 2,
      hz = Math.hypot(s.s[2], s.q || s.r ? s.s[0] : 0) / 2 || s.s[2] / 2;
    return [s.p[0] - hx, s.p[0] + hx, s.p[2] - hz, s.p[2] + hz] as const;
  });
  const free = (x0: number, x1: number, z0: number, z1: number, pad = 2.5) =>
    !taken.some((t) => x0 - pad < t[1] && x1 + pad > t[0] && z0 - pad < t[3] && z1 + pad > t[2]);
  const corner = (side: number, z0: number, z1: number) =>
    zn.course.bends.some((b) => b.dir === side && z1 > b.z - 55 && z0 < b.z + 55);
  let k = 0;
  for (const side of [-1, 1]) {
    let z = from + (side > 0 ? 5 : 0);
    while (z < to) {
      const d = 12 + ((k * 7) % 3) * 4,
        w = 11 + ((k * 5) % 4) * 2;
      const at = zn.lineAt(z + d / 2);
      const near = at.x + side * (setback + ((k * 11) % 3) * 2.5);
      const x0 = side > 0 ? near : near - w,
        x1 = side > 0 ? near + w : near;
      const top = at.y + e0 + (((k * 3) % 5) / 4) * (e1 - e0);
      if (top > g + 4 && !corner(side, z, z + d) && free(x0, x1, z, z + d))
        house(zn, {
          x: (x0 + x1) / 2,
          z0: z,
          z1: z + d,
          w,
          top,
          roof: o.domes && k % 5 === 2 ? 'dome' : k % 4 === 3 ? 'flat' : 'tile',
          faces: side > 0 ? 'r' : 'l',
          chimney: k % 3 === 0,
          rows: o.rows ?? 2,
        });
      z += d + 1.5 + ((k * 13) % 3);
      k++;
    }
  }
  const every = o.towers ?? 190;
  if (every > 0)
    for (let z = from + every * 0.4, i = 0; z < to; z += every, i++) {
      const side = i % 2 ? 1 : -1;
      const at = zn.lineAt(z);
      const x = at.x + side * (setback + 22 + (i % 3) * 5);
      if (!corner(side, z - 8, z + 8) && free(x - 4, x + 4, z - 4, z + 4, 6))
        bellTower(zn, x, z, g, at.y - g + 26 + (i % 3) * 6, 5.5 + (i % 2));
    }
  const cyp = o.cypresses ?? 95;
  if (cyp > 0)
    for (let z = from + cyp * 0.3, i = 0; z < to; z += cyp, i++) {
      const side = i % 2 ? -1 : 1;
      const at = zn.lineAt(z);
      const x = at.x + side * (setback - 2.5);
      if (!corner(side, z - 3, z + 3) && free(x - 1, x + 1, z - 1, z + 1, 2))
        cypress(zn, x, g, z, at.y - g + 5);
    }
  const far = o.aqueduct ?? 75;
  if (far > 0) {
    const at = zn.lineAt(zn.z);
    aqueduct(zn, at.x - 170, zn.z + far, at.x + 170, zn.z + far, at.y + (o.aqueductTop ?? 28), 11, 6.5);
  }
}
