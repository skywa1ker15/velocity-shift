/**
 * Which pieces of a campaign zone are effects rather than things (owner: Chapter 1 combat polish).
 *
 * The level kit builds a steam column, a blast's flash, a vent's plume and a sluice's surge as
 * ghost movers (no collision: the simulation uses them only for their timing and, for a surge, its
 * shove), and a shaft of daylight as thin glowing rods of decoration. Drawn as they are they read as
 * flat coloured boxes and hard rods. `fx/HazardFx.ts` draws them as cel effects and soft volumes
 * instead; the level view (render/LevelView.ts) asks this file which pieces to leave to it.
 *
 * Pure and cheap: it reads only the level data, so the simulation, its timing and every course are
 * untouched (a course has no campaign block, so nothing here ever answers for one).
 */
import type { DecorDef, LevelData, MoverDef } from '../levels/types';

export type HazardFxKind = 'steam' | 'blast' | 'surge';

/** A mover that is one of the effects the hazard layer draws, or null. Only for campaign zones. */
export function hazardFxOf(data: Pick<LevelData, 'campaign'>, d: MoverDef): HazardFxKind | null {
  if (!data.campaign || !d.ghost) return null;
  // a sluice's burst of water (gusts of wind have their own ids and stay as they are)
  if (d.surge && /(^|-)surge-\d+$/.test(d.id ?? '')) return 'surge';
  // a one-shot column: switched on by an event, it rises once and stays (rest 9999)
  if (!d.on || (d.rest ?? 0) < 999 || d.path.length !== 2) return null;
  const [a, b] = d.path;
  if (Math.abs(a[0] - b[0]) > 1e-6 || Math.abs(a[2] - b[2]) > 1e-6 || b[1] <= a[1]) return null;
  if (d.mat === 'glass') return 'steam';
  if (d.mat === 'hazard') return 'blast';
  return null;
}

/** A thin slanting rod of light (cistern/light shafts): drawn as part of a soft beam instead. */
export function isLightRay(data: Pick<LevelData, 'campaign'>, d: DecorDef): boolean {
  return (
    !!data.campaign &&
    d.shape === 'box' &&
    d.mat === 'accent' &&
    d.s[0] <= 0.06 &&
    d.s[2] <= 0.06 &&
    d.s[1] > 0.4 &&
    !!d.r &&
    Math.abs(d.r[2]) > 0.02 &&
    Math.abs(d.r[0]) < 1e-6
  );
}

/** One shaft of light gathered from its rods: where it starts and ends, how wide, how it leans. */
export interface LightShaft {
  /** Top centre (the grate) and the floor height it reaches. */
  x: number;
  z: number;
  top: number;
  bottom: number;
  /** Lean in x per metre of fall (the rods' tilt), and the beam's width at the top. */
  lean: number;
  w: number;
  d: number;
}

/**
 * The shafts of light in a zone: its light rods gathered by place (rods within 2.5 m across of one
 * another and of the same lean belong to one shaft).
 */
export function lightShafts(data: Pick<LevelData, 'campaign' | 'decor'>): LightShaft[] {
  const groups: { rods: DecorDef[]; x: number; z: number; lean: number }[] = [];
  for (const d of data.decor ?? []) {
    if (!isLightRay(data, d)) continue;
    const lean = Math.tan(d.r![2]);
    let g = groups.find(
      (q) => Math.abs(q.lean - lean) < 0.02 && Math.abs(q.z - d.p[2]) < 2.5 && Math.abs(q.x - d.p[0]) < 5,
    );
    if (!g) groups.push((g = { rods: [], x: d.p[0], z: d.p[2], lean }));
    g.rods.push(d);
  }
  const out: LightShaft[] = [];
  for (const g of groups) {
    let top = -Infinity,
      bottom = Infinity,
      zmin = Infinity,
      zmax = -Infinity;
    for (const r of g.rods) {
      top = Math.max(top, r.p[1] + r.s[1] / 2);
      bottom = Math.min(bottom, r.p[1] - r.s[1] / 2);
      zmin = Math.min(zmin, r.p[2]);
      zmax = Math.max(zmax, r.p[2]);
    }
    // the top rods: their x at the top is the grate's centre (they lean by `lean` per metre down)
    let sx = 0,
      sxmin = Infinity,
      sxmax = -Infinity,
      n = 0;
    for (const r of g.rods) {
      const xTop = r.p[0] - (top - r.p[1]) * g.lean;
      sx += xTop;
      sxmin = Math.min(sxmin, xTop);
      sxmax = Math.max(sxmax, xTop);
      n++;
    }
    const w = Math.max(0.8, sxmax - sxmin + 0.9);
    const d = Math.max(0.8, zmax - zmin + 0.9);
    // (the lowest band of rods ends on the floor, where its pool of light lies)
    out.push({ x: sx / n, z: (zmin + zmax) / 2, top, bottom, lean: g.lean, w, d });
  }
  return out;
}

/** A stallholder frozen in a stasis shell (1-5): the shell's breakable and the figure's own parts. */
export interface HolderFigure {
  /** The shell (a breakable): cutting it frees them. */
  index: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** The decoration that drew the frozen figure (the view draws it instead, so it can move). */
  decor: number[];
}

// the frozen figure's parts as the level kit lays them (bazaar.ts frozenHolder): sizes are its own
const HOLDER_PARTS: [string, number, number, number][] = [
  ['box', 0.22, 0.9, 0.22],
  ['box', 0.55, 0.75, 0.32],
  ['box', 0.5, 0.6, 0.05],
  ['box', 0.6, 0.12, 0.5],
  ['orb', 0.32, 0.36, 0.32],
  ['orb', 0.3, 0.38, 0.3],
];

/** The zone's frozen stallholders (shells whose id names a holder), each with its figure's parts. */
export function holderFigures(data: Pick<LevelData, 'campaign' | 'decor' | 'breakables'>): HolderFigure[] {
  if (!data.campaign) return [];
  const out: HolderFigure[] = [];
  const decor = data.decor ?? [];
  (data.breakables ?? []).forEach((b, index) => {
    if (b.kind !== 'prism' || !/-holder-\d+$/.test(b.id)) return;
    const x = b.p[0],
      z = b.p[2],
      y = b.ground ?? b.p[1] + 0.6;
    const parts: number[] = [];
    let yaw = 0;
    decor.forEach((d, i) => {
      if (Math.abs(d.p[0] - x) > 1.05 || Math.abs(d.p[2] - z) > 1.05) return;
      if (d.p[1] < y - 0.05 || d.p[1] > y + 2.2) return;
      const hit = HOLDER_PARTS.some(
        ([shape, sx, sy, sz]) =>
          d.shape === shape &&
          Math.abs(d.s[0] - sx) < 1e-6 &&
          Math.abs(d.s[1] - sy) < 1e-6 &&
          Math.abs(d.s[2] - sz) < 1e-6,
      );
      if (!hit) return;
      parts.push(i);
      if (d.shape === 'box' && d.r) yaw = d.r[1];
    });
    if (parts.length >= 6) out.push({ index, x, y, z, yaw, decor: parts });
  });
  return out;
}
