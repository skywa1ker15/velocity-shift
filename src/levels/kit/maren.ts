/**
 * Maren's kit (Chapter 2, docs/campaign/02): the furniture of a drowned canal city in the rain.
 *
 * Material roles under the Maren presets: base = wet slate and stone, alt = slate roof and painted
 * timber, dark = tarred timber and iron, accent = lamplight, glass = sea-glass and weed light.
 *
 *  gaslamp         an iron lamp post with a lit head
 *  tenement        a tall narrow house on piles over the water, slate roof, lit windows
 *  marenTown       tenements either side of a zone's line, standing in the water
 *  cable           a sagging tram wire between two points (decoration)
 *  wireRun         a tram girder: a narrow beam under a live wire, between two masts
 *  gutterSlide     a zinc gutter down a roof: a chute with lips and rain running down it
 *  weed            hanging strands of glowing weed
 *  waterTank       a rooftop tank on legs; cut its two stays and it tips over
 *  lightningRod    a rod on a roof: on a cycle it draws a strike (a spark field round its foot)
 *  canal           a canal between quay walls at water level
 *  piles           timber piles under a floor, down to the water
 *  nestPerch       a Lancer's nest: a small railed roof platform with a signal lamp
 */
import type { SparkDef } from '../../campaign/contract';
import type { MatId } from '../types';
import { house } from './halcyon';
import type { Zone } from './zone';

/** An iron lamp post `h` tall standing at (x, y, z), its lit head on an arm toward `side`. */
export function gaslamp(zn: Zone, x: number, y: number, z: number, h = 3.6, side: 1 | -1 = 1) {
  const b = zn.b;
  b.decor('box', [x, y + 0.15, z], [0.42, 0.3, 0.42], 'dark');
  b.decor('box', [x, y + h / 2, z], [0.14, h, 0.14], 'dark');
  b.decor('box', [x + side * 0.35, y + h - 0.05, z], [0.7, 0.07, 0.07], 'dark');
  b.decor('box', [x + side * 0.7, y + h - 0.42, z], [0.34, 0.5, 0.34], 'accent', { glow: 1 });
  b.decor('box', [x + side * 0.7, y + h - 0.12, z], [0.46, 0.1, 0.46], 'dark');
}

export interface TenementOpts {
  x: number;
  z0: number;
  z1: number;
  w: number;
  /** Eaves height. */
  top: number;
  /** Height of the water it stands in (default the zone's ground). */
  water?: number;
  /** Faces with windows, as house(): 'r', 'l', 's', 'n'. */
  faces?: string;
  /** Piles under it instead of a wall to the water (it stands on stilts). */
  stilts?: number;
  seed?: number;
}

/**
 * A tenement: a tall narrow slate house, its roof steep, some of its windows lit. On `stilts` it
 * stands on timber piles that far out of the water, with a plank deck under it.
 */
export function tenement(zn: Zone, o: TenementOpts) {
  const b = zn.b;
  const water = o.water ?? zn.ground;
  const stilts = o.stilts ?? 0;
  const zc = (o.z0 + o.z1) / 2,
    d = o.z1 - o.z0;
  // the house itself, from the deck up (house() builds from the zone's ground: raise the ground
  // by building it at a shifted copy of the zone's ground is not possible, so draw the body here)
  const foot = water + stilts;
  const h = o.top - foot;
  if (h < 2) return;
  b.decor('box', [o.x, foot + h / 2, zc], [o.w, h, d], 'base');
  b.decor('box', [o.x, o.top - 0.25, zc], [o.w + 0.5, 0.3, d + 0.5], 'dark');
  // a steep slate roof
  const ridgeZ = d >= o.w;
  const span = ridgeZ ? o.w : d,
    len = ridgeZ ? d : o.w;
  const rise = Math.min(4.6, span * 0.45);
  const slope = Math.hypot(span / 2, rise) + 0.45;
  const a = Math.atan2(rise, span / 2);
  for (const e of [-1, 1]) {
    if (ridgeZ)
      b.decor(
        'box',
        [o.x + e * (span / 4 + 0.08), o.top + rise / 2 + 0.1, zc],
        [slope, 0.26, len + 0.7],
        'alt',
        {
          r: [0, 0, -e * a],
        },
      );
    else
      b.decor(
        'box',
        [o.x, o.top + rise / 2 + 0.1, zc + e * (span / 4 + 0.08)],
        [len + 0.7, 0.26, slope],
        'alt',
        {
          r: [e * a, 0, 0],
        },
      );
  }
  if (ridgeZ) b.decor('box', [o.x, o.top + rise + 0.15, zc], [0.4, 0.26, len + 0.9], 'dark');
  else b.decor('box', [o.x, o.top + rise + 0.15, zc], [len + 0.9, 0.26, 0.4], 'dark');
  for (const e of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const f = 1 - (k + 0.5) / 3;
      const gy = o.top + (rise * (k + 0.5)) / 3;
      if (ridgeZ) b.decor('box', [o.x, gy, zc + e * (len / 2 - 0.2)], [span * f, rise / 3, 0.36], 'base');
      else b.decor('box', [o.x + e * (len / 2 - 0.2), gy, zc], [0.36, rise / 3, span * f], 'base');
    }
  // a chimney on the ridge
  b.decor(
    'box',
    [o.x + (ridgeZ ? 0 : len * 0.25), o.top + rise + 0.6, zc + (ridgeZ ? d * 0.25 : 0)],
    [0.8, 1.6, 0.8],
    'base',
  );
  // windows: tall narrow sashes, about one in three lit
  const seed = o.seed ?? Math.round(o.x * 7 + zc * 3);
  for (const f of o.faces ?? '') {
    const alongZ = f === 'r' || f === 'l';
    const flen = alongZ ? d : o.w;
    const n = Math.max(1, Math.floor((flen - 1) / 2.6));
    const sign = f === 'l' || f === 'n' ? 1 : -1;
    for (let r = 0; ; r++) {
      const wy = o.top - 1.9 - r * 3;
      if (wy - 1 < foot + 1.2) break;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5 - n / 2) * (flen / n);
        const px = alongZ ? o.x + sign * (o.w / 2 + 0.03) : o.x + u,
          pz = alongZ ? zc + u : zc + sign * (d / 2 + 0.03);
        const k = (seed * 31 + i * 7 + r * 13) % 9;
        const lit = k < 3;
        b.decor(
          'box',
          [px, wy, pz],
          alongZ ? [0.1, 1.6, 0.8] : [0.8, 1.6, 0.1],
          lit ? 'accent' : 'dark',
          lit ? { glow: 0.55 + (k % 3) * 0.15 } : {},
        );
        // the sill
        b.decor(
          'box',
          alongZ ? [px + sign * 0.06, wy - 0.88, pz] : [px, wy - 0.88, pz + sign * 0.06],
          alongZ ? [0.2, 0.1, 1.05] : [1.05, 0.1, 0.2],
          'dark',
        );
      }
    }
  }
  if (stilts > 0) {
    // the deck it stands on, and its piles
    b.decor('box', [o.x, foot - 0.2, zc], [o.w + 1.2, 0.4, d + 1.2], 'dark');
    piles(zn, o.x, foot - 0.4, zc, o.w + 0.6, d + 0.6, water);
  } else {
    // a green tide line where the water meets the wall
    b.decor('box', [o.x, water + 0.5, zc], [o.w + 0.06, 1, d + 0.06], 'dark');
  }
}

/** Timber piles under a floor from `y` down to the water, round a w x d footprint. */
export function piles(zn: Zone, x: number, y: number, z: number, w: number, d: number, water = zn.ground) {
  const h = y - water + 1.2;
  if (h <= 0.4) return;
  const nx = Math.max(2, Math.round(w / 3.2) + 1),
    nz = Math.max(2, Math.round(d / 3.2) + 1);
  for (let i = 0; i < nx; i++)
    for (let k = 0; k < nz; k++) {
      if (i > 0 && i < nx - 1 && k > 0 && k < nz - 1) continue;
      const px = x - w / 2 + (w * i) / (nx - 1),
        pz = z - d / 2 + (d * k) / (nz - 1);
      zn.b.decor('box', [px, y - h / 2 + 0.3, pz], [0.36, h, 0.36], 'dark');
    }
  // weed on the piles at the waterline
  zn.b.decor('box', [x - w / 2, water + 0.6, z], [0.42, 0.9, 0.42], 'glass', { glow: 0.35 });
}

export interface MarenTownOpts {
  from?: number;
  to?: number;
  /** Distance from the line to the near wall of a row. */
  setback?: number;
  /** Eaves relative to the line's height: [low, high]. */
  eaves?: [number, number];
  /** Stand every other tenement on stilts. */
  stilts?: boolean;
}

/**
 * Tenements either side of a zone's whole line, standing in the water, following the line as it
 * climbs and falls. Call it last, before closing the zone. Nothing is put where the zone itself
 * stands (the zone's own solids, padded).
 */
export function marenTown(zn: Zone, o: MarenTownOpts = {}) {
  const from = o.from ?? -12,
    to = o.to ?? zn.z + 30;
  const setback = o.setback ?? 16;
  const [e0, e1] = o.eaves ?? [-2, 7];
  const taken = zn.b.data.solids.map((s) => {
    const hx = s.s[0] / 2 + (s.r || s.q ? s.s[2] / 2 : 0),
      hz = s.s[2] / 2 + (s.r || s.q ? s.s[0] / 2 : 0);
    return [s.p[0] - hx, s.p[0] + hx, s.p[2] - hz, s.p[2] + hz] as const;
  });
  const free = (x0: number, x1: number, z0: number, z1: number, pad = 2.5) =>
    !taken.some((t) => x0 - pad < t[1] && x1 + pad > t[0] && z0 - pad < t[3] && z1 + pad > t[2]);
  const corner = (side: number, z0: number, z1: number) =>
    zn.course.bends.some((bd) => bd.dir === side && z1 > bd.z - 50 && z0 < bd.z + 50);
  let k = 0;
  for (const side of [-1, 1]) {
    let z = from + (side > 0 ? 4 : 0);
    while (z < to) {
      const d = 7 + ((k * 7) % 3) * 2.5,
        w = 7 + ((k * 5) % 4) * 1.5;
      const at = zn.lineAt(z + d / 2);
      const near = at.x + side * (setback + ((k * 11) % 3) * 2);
      const x0 = side > 0 ? near : near - w,
        x1 = side > 0 ? near + w : near;
      const top = at.y + e0 + (((k * 3) % 5) / 4) * (e1 - e0);
      if (top > zn.ground + 6 && !corner(side, z, z + d) && free(x0, x1, z, z + d))
        tenement(zn, {
          x: (x0 + x1) / 2,
          z0: z,
          z1: z + d,
          w,
          top,
          faces: side > 0 ? 'rsn' : 'lsn',
          stilts: o.stilts && k % 2 === 0 ? 2.5 : 0,
          seed: k,
        });
      z += d + 1.5 + ((k * 13) % 3);
      k++;
    }
  }
}

/** A sagging cable from a to b (decoration): short straight runs along a shallow curve. */
export function cable(zn: Zone, a: [number, number, number], c: [number, number, number], sag = 0.8, n = 6) {
  for (let i = 0; i < n; i++) {
    const t0 = i / n,
      t1 = (i + 1) / n;
    const p0 = lerp3(a, c, t0),
      p1 = lerp3(a, c, t1);
    p0[1] -= sag * 4 * t0 * (1 - t0);
    p1[1] -= sag * 4 * t1 * (1 - t1);
    const dx = p1[0] - p0[0],
      dy = p1[1] - p0[1],
      dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz);
    const yaw = Math.atan2(dx, dz),
      pitch = -Math.atan2(dy, Math.hypot(dx, dz));
    zn.b.decor(
      'box',
      [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2],
      [0.06, 0.06, len + 0.04],
      'dark',
      {
        r: [pitch, yaw, 0],
      },
    );
  }
}

const lerp3 = (a: number[], c: number[], t: number): [number, number, number] => [
  a[0] + (c[0] - a[0]) * t,
  a[1] + (c[1] - a[1]) * t,
  a[2] + (c[2] - a[2]) * t,
];

/**
 * A tram girder `len` long from the cursor: a narrow beam (0.7 m) between two lattice masts, the
 * live wire overhead, insulators glowing. Drops `drop` metres over its length (a girder sloping
 * down to the next district). The cursor ends on the far mast's landing.
 */
export function wireRun(zn: Zone, len: number, o: { drop?: number; width?: number } = {}) {
  const b = zn.b;
  const drop = o.drop ?? 0,
    w = o.width ?? 0.7;
  const x = zn.x,
    y0 = zn.y,
    z0 = zn.z;
  // landings at each end
  b.plat(x, y0, z0 + 2, 4, 4);
  const y1 = y0 - drop;
  const zb = z0 + 4,
    ze = zb + len;
  // the girder (a ramp when it slopes)
  if (Math.abs(drop) < 0.05) b.plat(x, y0, (zb + ze) / 2, w, len);
  else b.ramp([x, y0, zb], [x, y1, ze], w, { mat: 'dark' });
  b.plat(x, y1, ze + 2, 4, 4);
  // masts and the wire
  for (const [mz, my] of [
    [z0 + 2, y0],
    [ze + 2, y1],
  ] as const) {
    for (const sx of [-1.6, 1.6]) b.decor('box', [x + sx, my - 3 + 3.6, mz], [0.22, 7.2, 0.22], 'dark');
    b.decor('box', [x, my + 4.2, mz], [3.6, 0.22, 0.3], 'dark');
    b.decor('box', [x, my + 3.9, mz], [0.24, 0.36, 0.24], 'glass', { glow: 0.8 });
  }
  cable(zn, [x, y0 + 3.8, z0 + 2], [x, y1 + 3.8, ze + 2], 0.5, 8);
  // girder trusses under the beam
  const n = Math.max(2, Math.floor(len / 4));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const zz = zb + len * t,
      yy = y0 - drop * t;
    b.decor('box', [x, yy - 0.6, zz], [w + 0.3, 0.12, 0.12], 'dark');
    b.decor('box', [x, yy - 0.35, zz], [0.12, 0.5, 0.12], 'dark');
  }
  zn.pt(0, 0, z0 + 2);
  zn.pt(0, -drop, ze + 2);
  zn.y = y1;
  zn.z = ze + 4;
}

/**
 * A zinc gutter down a roof: a chute from the cursor that drops `drop` over `len`, with lips
 * either side and pale streaks of running rain. Uses the course's chute (a slide).
 */
export function gutterSlide(zn: Zone, drop: number, len: number) {
  const x = zn.x,
    y0 = zn.y,
    z0 = zn.z;
  zn.course.chute(drop, len);
  // running water down the middle of it
  const a = Math.atan2(drop, len);
  zn.b.decor(
    'box',
    [x, y0 - drop / 2 + 0.12, z0 + len / 2 + 4],
    [0.6, 0.03, Math.hypot(len, drop) * 0.8],
    'glass',
    {
      r: [a, 0, 0],
      glow: 0.15,
    },
  );
}

/** Hanging strands of weed, glowing faintly, from (x, y, z) down `h` metres. */
export function weed(zn: Zone, x: number, y: number, z: number, h = 1.6, n = 3) {
  for (let i = 0; i < n; i++) {
    const hh = h * (0.6 + 0.4 * (((i * 7) % 5) / 4));
    zn.b.decor(
      'box',
      [x + (i - (n - 1) / 2) * 0.22, y - hh / 2, z + ((i % 2) - 0.5) * 0.15],
      [0.06, hh, 0.06],
      'glass',
      {
        glow: 0.6,
      },
    );
  }
}

/**
 * A rooftop water tank in a low cradle, held by two chain stays. Cutting both stays fires
 * `<id>-tip` and the tank tips over off its stand, spilling what is inside. Returns the event.
 * The tank stands at (x, y, z) (y: the roof it stands on), tips toward `toward` (+x or -x).
 */
export function waterTank(zn: Zone, id: string, x: number, y: number, z: number, toward: 1 | -1 = 1) {
  const b = zn.b;
  const ev = `${id}-tip`;
  // the stand: a low iron cradle (decoration) on the roof
  for (const sx of [-1, 1]) b.decor('box', [x + sx * 1.2, y + 0.15, z], [0.3, 0.3, 3], 'dark');
  // the stays: two chains from the tank's top to the roof, cut both and it goes
  const cuts: string[] = [];
  for (const sz of [-1, 1]) {
    const cid = `${id}-stay-${sz > 0 ? 'n' : 's'}`;
    cuts.push(cid);
    b.breakable('chain', x - toward * 2.2, y + 1.6, z + sz * 1.9, { hang: 1.6, fires: `${cid}-cut` });
  }
  // the tank: a structure that waits for the tip event, leans out and falls
  b.entity({
    type: 'structure',
    id: ev,
    on: ev,
    p: [x + toward * 1.5, y + 0.3, z],
    warn: 0.8,
    steps: [{ t: 0.7, rot: [0, 0, -toward, 80], ease: 'in' }],
    fall: 2.2,
    parts: [
      { p: [-toward * 1.5, 1.5, 0], s: [2.8, 3, 2.8], mat: 'alt' },
      { p: [-toward * 1.5, 3.1, 0], s: [3.1, 0.25, 3.1], mat: 'dark' },
    ],
  });
  // both stays cut: the tank goes (a level event that waits for the two cut events)
  zn.campaign.relays ??= [];
  zn.campaign.relays.push({ all: cuts.map((c) => `${c}-cut`), fires: ev });
  return ev;
}

export interface RodOpts {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Rod height above its roof (default 4.5). */
  h?: number;
  /** Radius of ground round its foot the strike makes live (default 2.4). */
  r?: number;
  /** Seconds between strikes, seconds live, head start. */
  rest?: number;
  live?: number;
  phase?: number;
}

/**
 * A lightning rod on a roof (2-1): an iron rod with a copper finial and a marked ring of plate
 * round its foot. On a cycle it draws a strike: the ring glows as the charge builds (the warning),
 * then the strike lands and the ring is live for a moment. The strike is drawn by the hazard layer
 * (fx/HazardFx, a `look: 'rod'` spark field); the runtime is the sparking panel's (combat/defence).
 */
export function lightningRod(zn: Zone, o: RodOpts): SparkDef {
  const b = zn.b;
  const h = o.h ?? 4.5,
    r = o.r ?? 2.4;
  const { x, y, z } = o;
  b.decor('box', [x, y + h / 2, z], [0.16, h, 0.16], 'dark');
  b.decor('box', [x, y + h + 0.3, z], [0.12, 0.6, 0.12], 'accent', { glow: 0.5 });
  b.decor('box', [x, y + 0.2, z], [0.6, 0.4, 0.6], 'dark');
  // the marked plate: a hazard-striped square ring
  for (const e of [-1, 1]) {
    b.decor('box', [x + e * r, y + 0.03, z], [0.18, 0.06, 2 * r + 0.18], 'hazard', { glow: 0.2 });
    b.decor('box', [x, y + 0.03, z + e * r], [2 * r, 0.06, 0.18], 'hazard', { glow: 0.2 });
  }
  const entity = zn.uid('rod');
  b.entity({
    type: 'mover',
    id: entity,
    ghost: true,
    visible: false,
    s: [2 * r - 0.1, 0.3, 2 * r - 0.1],
    path: [
      [x, y - 0.3, z],
      [x, y + 0.04, z],
    ],
    speed: 0.34 / 0.8,
    pause: o.live ?? 0.7,
    rest: o.rest ?? 4.2,
    phase: o.phase ?? 0,
  });
  const def: SparkDef = {
    id: o.id,
    entity,
    p: [x, y + 0.1, z],
    s: [2 * r, 0.4, 2 * r],
    look: 'rod',
    top: y + h + 0.6,
  };
  (zn.campaign.sparks ??= []).push(def);
  return def;
}

/** A canal between quay walls at water level, `w` wide, from z0 to z1 at x (decoration). */
export function canal(zn: Zone, x: number, z0: number, z1: number, w: number, water = zn.ground) {
  const b = zn.b;
  const zc = (z0 + z1) / 2,
    d = z1 - z0;
  b.decor('box', [x, water + 0.05, zc], [w, 0.1, d], 'glass', { glow: 0.02 });
  for (const e of [-1, 1]) {
    b.decor('box', [x + e * (w / 2 + 0.6), water + 0.4, zc], [1.2, 1.6, d], 'base');
    // mooring posts
    for (let zz = z0 + 4; zz < z1 - 2; zz += 9)
      b.decor('box', [x + e * (w / 2 + 0.2), water + 1.4, zz], [0.3, 1.2, 0.3], 'dark');
  }
}

/**
 * A Lancer's nest: a small railed platform (w x d) at (x, y, z) with a signal lamp. The nest's
 * Lancer stands on it; the platform is its own fight floor (returned as a polygon).
 */
export function nestPerch(zn: Zone, x: number, y: number, z: number, w = 4, d = 4, mat: MatId = 'dark') {
  const b = zn.b;
  b.plat(x, y, z, w, d, { mat });
  for (const e of [-1, 1]) {
    b.decor('box', [x + e * (w / 2 - 0.05), y + 0.55, z], [0.08, 1.1, d], 'dark');
    b.decor('box', [x, y + 0.55, z + e * (d / 2 - 0.05)], [w, 1.1, 0.08], 'dark');
  }
  b.decor('box', [x + w / 2 - 0.3, y + 1.6, z + d / 2 - 0.3], [0.1, 3.2, 0.1], 'dark');
  b.decor('box', [x + w / 2 - 0.3, y + 3.3, z + d / 2 - 0.3], [0.32, 0.32, 0.32], 'hazard', { glow: 0.9 });
  const poly: [number, number][] = [
    [x - w / 2 + 0.4, z - d / 2 + 0.4],
    [x + w / 2 - 0.4, z - d / 2 + 0.4],
    [x + w / 2 - 0.4, z + d / 2 - 0.4],
    [x - w / 2 + 0.4, z + d / 2 - 0.4],
  ];
  return poly;
}

/** Ensure a house from the shared kit is in reach (Maren reuses it for squat warehouses). */
export const warehouse = house;
