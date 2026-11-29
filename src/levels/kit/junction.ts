/**
 * ch1b: the junction hall (1-8 Lockdown): a twelve-sided machine hall with a core to defend.
 *
 * Built at the zone's cursor heading +Z: the runner comes in by the south door and leaves by the
 * north one once the zone's goals are done. Three doors (left, right, far) open onto short service
 * tunnels the enemies arrive by. Round the inside: an upper gallery on corbels, reached by two ramps
 * either side of the way in; pump turbines and pipe runs under it; railings, caged lamps, gauges. In
 * the middle the core: a tall glass column in a brass cage on a plinth, its floor plate a ring
 * that sinks into a pit when the core vents (exposing what lies under it) and comes back up.
 *
 * It emits colliders and decoration, a checkpoint just inside the way in (a death restarts the
 * running wave there), the defended target (ZoneCampaign.targets) and the hall's fight floors (one
 * twelve-sided floor, the three tunnels, and the gallery over each door with a jump down). Waves are
 * fights the zone builds with `wave()`, each its own fight so a death restarts only that one.
 *
 * Positions inside the hall are given from its centre (x across, + = the runner's left; z along).
 */
import type { DefendTargetDef, EnemyKind, EnemySpawn, FightDef } from '../../campaign/contract';
import type { Vec3Tuple } from '../../core/math';
import { beam, cageLamp, cableTray, gauge, pipe, railing, turbine, valveWheel } from './machinery';
import { gate, wallX, wallZ } from './parts';
import type { Zone } from './zone';

const SIDES = 12;
const TAN = Math.tan(Math.PI / SIDES);

export type Door = 'l' | 'r' | 'n';

export interface HallOpts {
  /** Ids: the hall's fights are `${id}-w1`.. and its target `${id}-core`. */
  id: string;
  /** Inner apothem (centre to the inside of a wall). Default 15. */
  R?: number;
  wallH?: number;
  /** Height of the gallery floor. Default 5.2. */
  galleryY?: number;
  /** Core health, its repairs (level events), and the share `held` asks for. */
  coreHealth: number;
  /** The level event that opens the north tunnel's blast door (default 'goals-done'). */
  exitOn?: string;
  /** The level event the core vents on (the plate sinks), and how long it stays down. */
  ventOn?: string;
  ventFor?: number;
}

export interface Hall {
  x: number;
  y: number;
  z: number;
  R: number;
  galleryY: number;
  target: DefendTargetDef;
  /** The hall's floors (every wave shares them): hall, tunnels, galleries. */
  floors: FightDef['floors'];
  links: NonNullable<FightDef['links']>;
  obstacles: NonNullable<FightDef['obstacles']>;
  /** The way in, for each wave's barrier. */
  entryBarrier: { p: Vec3Tuple; s: Vec3Tuple };
  /** A point in the hall from its centre. */
  at(x: number, z: number, up?: number): Vec3Tuple;
  /** Where enemies come in by a door: in its tunnel, `k`-th of a few side by side. */
  arrive(door: Door, k: number): Vec3Tuple;
  /** On the gallery over a door. */
  perch(door: Door, k: number): Vec3Tuple;
  /** The vent pit: the plate's ring (inner and outer half-size), its sunk height. */
  pit: { inner: number; outer: number; down: number; niche: Vec3Tuple };
  /** One of the hall's waves as a fight (floors, links, obstacles and the entry barrier filled in). */
  wave(
    n: number,
    spawns: EnemySpawn[][],
    o?: { after?: { fight: string; delay: number }; when?: number; delay?: number },
  ): FightDef;
}

/** A spawn helper: `kind` at `p`, going for the core (`siege`) or for the runner. */
export const at = (
  kind: EnemyKind,
  p: Vec3Tuple,
  siege?: string,
  more: Partial<EnemySpawn> = {},
): EnemySpawn => ({
  kind,
  p,
  ...(siege ? { siege } : {}),
  ...more,
});

export function junctionHall(zn: Zone, o: HallOpts): Hall {
  const b = zn.b;
  const R = o.R ?? 15,
    t = 1,
    H = o.wallH ?? 12,
    GY = o.galleryY ?? 5.2,
    GD = 2.6;
  const y = zn.y,
    cx = zn.x,
    zs = zn.z;
  const cz = zs + t + R;
  const P = (px: number, pz: number, up = 0): Vec3Tuple => [cx + px, y + up, cz + pz];
  const doorW = 4.6,
    doorH = 4.2,
    entryW = 5;
  const side = 2 * (R + t) * TAN + 0.3;

  // ----- the floor, with the pit in the middle --------------------------------------------------
  const hole = 3.9,
    col = 1.6,
    pitDown = 2.0,
    FT = 2.8;
  const half = R + t;
  // four slabs round the pit, thick enough to be its walls
  b.plat(cx, y, cz - (hole + half) / 2, 2 * half, half - hole, { h: FT });
  // the far slab, with a niche let into the pit's wall under the floor (where the core's plate
  // hides what it hides): a strip by the pit in three pieces, the middle one hollowed
  const NI = 1.6,
    nw = 0.8;
  b.plat(cx, y, cz + (hole + NI + half) / 2, 2 * half, half - hole - NI, { h: FT });
  for (const sx of [-1, 1])
    b.plat(cx + (sx * (half + nw)) / 2, y, cz + hole + NI / 2, half - nw, NI, { h: FT });
  b.plat(cx, y, cz + hole + NI / 2, 2 * nw, NI, { h: 1.0 });
  b.plat(cx, y - pitDown, cz + hole + NI / 2, 2 * nw, NI, { h: FT - pitDown });
  b.decor('box', [cx, y - pitDown + 0.02, cz + hole + 0.5], [2 * nw - 0.1, 0.04, 0.9], 'accent', {
    glow: 0.6,
  });
  for (const sx of [-1, 1]) b.plat(cx + (sx * (hole + half)) / 2, y, cz, half - hole, 2 * hole, { h: FT });
  // the pit floor, and the core's foot standing on it
  b.plat(cx, y - pitDown - 0.4, cz, 2 * hole, 2 * hole, { h: FT - pitDown - 0.4, mat: 'dark' });
  const coreTop = 5.6;
  b.solid({
    p: [cx, y + (coreTop - pitDown - 0.4) / 2, cz],
    s: [col * 2, coreTop + pitDown + 0.4, col * 2],
    // (the collider is the core's glass itself: lit from within)
    mat: 'glass',
    glow: 0.85,
  });

  // ----- the walls: twelve sides, doors in four of them -----------------------------------------
  const ring = R + t / 2;
  for (let k = 0; k < SIDES; k++) {
    const th = (k * 2 * Math.PI) / SIDES; // 0: +X (left), PI/2: +Z (far), -PI/2: -Z (the way in)
    const deg = Math.round((th * 180) / Math.PI);
    const wx = cx + Math.cos(th) * ring,
      wz = cz + Math.sin(th) * ring;
    if (deg === 0 || deg === 180)
      wallZ(zn, wx, wz - side / 2, wz + side / 2, y, H, t, [{ c: wz, w: doorW, h: doorH }], { mat: 'base' });
    else if (deg === 90)
      wallX(zn, wx - side / 2, wx + side / 2, wz, y, H, t, [{ c: wx, w: doorW, h: doorH }], { mat: 'base' });
    else if (deg === 270)
      wallX(zn, wx - side / 2, wx + side / 2, wz, y, H, t, [{ c: wx, w: entryW, h: doorH }], { mat: 'base' });
    else b.solid({ p: [wx, y + H / 2, wz], s: [side, H, t], r: [0, -(th + Math.PI / 2), 0], mat: 'base' });
    // outside: a buttress at each corner, a cornice
    const ca = th + Math.PI / SIDES;
    const bx = cx + Math.cos(ca) * (R + t + 0.5),
      bz = cz + Math.sin(ca) * (R + t + 0.5);
    b.decor('box', [bx, y + H / 2 - 0.5, bz], [1.4, H - 1, 1.4], 'base', { r: [0, -(ca + Math.PI / 2), 0] });
    b.decor('box', [bx, y + H - 0.6, bz], [1.8, 0.5, 1.8], 'dark', { r: [0, -(ca + Math.PI / 2), 0] });
    b.decor(
      'box',
      [wx + Math.cos(th) * 0.3, y + H + 0.25, wz + Math.sin(th) * 0.3],
      [side + 0.4, 0.5, t + 0.8],
      'dark',
      {
        r: [0, -(th + Math.PI / 2), 0],
      },
    );
    // inside: a string course at the gallery and a band of lamps above it
    if (deg !== 270)
      b.decor(
        'box',
        [cx + Math.cos(th) * (R - 0.08), y + GY + 3.2, cz + Math.sin(th) * (R - 0.08)],
        [side - 0.6, 0.2, 0.16],
        'dark',
        {
          r: [0, -(th + Math.PI / 2), 0],
        },
      );
    cageLamp(zn, cx + Math.cos(ca) * (R - 0.4), y + GY + 2.4, cz + Math.sin(ca) * (R - 0.4));
  }
  // over the way in, a lit lintel
  b.decor('box', [cx, y + doorH + 0.3, zs + t / 2], [entryW + 0.6, 0.5, t + 0.2], 'accent', { glow: 0.6 });

  // ----- the gallery: corbelled slabs round the walls, none where the ramps climb ----------------
  const gR = R - GD / 2;
  const gSide = 2 * R * TAN + 0.02;
  const ramps = new Set([300, 240]); // the two sides either side of the way in
  for (let k = 0; k < SIDES; k++) {
    const th = (k * 2 * Math.PI) / SIDES;
    const deg = Math.round((th * 180) / Math.PI);
    if (ramps.has(deg)) continue;
    const gx = cx + Math.cos(th) * gR,
      gz = cz + Math.sin(th) * gR;
    const s = zn.b.solid({
      p: [gx, y + GY - 0.2, gz],
      s: deg % 90 === 0 ? (deg % 180 === 0 ? [GD, 0.4, gSide] : [gSide, 0.4, GD]) : [gSide, 0.4, GD],
      ...(deg % 90 === 0 ? {} : { r: [0, -(th + Math.PI / 2), 0] as Vec3Tuple }),
      mat: 'alt',
    });
    zn.noSupport.add(s);
    // its railing along the inner edge, and corbels under it
    const ix = cx + Math.cos(th) * (R - GD),
      iz = cz + Math.sin(th) * (R - GD);
    const tx = -Math.sin(th),
      tz = Math.cos(th);
    const hl = (2 * (R - GD) * TAN) / 2;
    railing(zn, ix - tx * hl, iz - tz * hl, ix + tx * hl, iz + tz * hl, y + GY);
    for (const e of [-0.6, 0.6]) {
      const qx = cx + Math.cos(th) * (R - 0.5) + tx * e * gSide * 0.6,
        qz = cz + Math.sin(th) * (R - 0.5) + tz * e * gSide * 0.6;
      b.decor('box', [qx, y + GY - 0.9, qz], [0.5, 1.4, 0.9], 'dark', { r: [0, -(th + Math.PI / 2), 0] });
    }
  }
  // the ramps: up along the wall from beside the way in to the gallery's ends
  for (const sx of [-1, 1]) {
    const a0 = -Math.PI / 2 + sx * (Math.PI / SIDES) * 1.05,
      a1 = -Math.PI / 2 + sx * (Math.PI / SIDES) * 2.95;
    const rr = R - 1.05;
    zn.b.ramp(
      [cx + Math.cos(a0) * rr, y, cz + Math.sin(a0) * rr],
      [cx + Math.cos(a1) * rr, y + GY, cz + Math.sin(a1) * rr],
      1.9,
      { h: 0.4, mat: 'alt' },
    );
    const ix0 = cx + Math.cos(a0) * (R - 2.05),
      iz0 = cz + Math.sin(a0) * (R - 2.05),
      ix1 = cx + Math.cos(a1) * (R - 2.05),
      iz1 = cz + Math.sin(a1) * (R - 2.05);
    // filled in under it (nothing gets wedged beneath), in steps that follow its yaw
    {
      const ax = cx + Math.cos(a0) * rr,
        az = cz + Math.sin(a0) * rr,
        bx = cx + Math.cos(a1) * rr,
        bz = cz + Math.sin(a1) * rr;
      const len = Math.hypot(bx - ax, bz - az);
      const yaw = -Math.atan2(bz - az, bx - ax);
      const n = 5;
      for (let k = 1; k < n; k++) {
        const f0 = k / n,
          f1 = (k + 1) / n;
        const hgt = GY * f0 - 0.55;
        if (hgt < 0.3) continue;
        const fm = (f0 + f1) / 2;
        zn.b.solid({
          p: [ax + (bx - ax) * fm, y + hgt / 2, az + (bz - az) * fm],
          s: [(len / n) * 1.02, hgt, 1.7],
          r: [0, yaw, 0],
          mat: 'base',
        });
      }
    }
    // a sloping handrail on its open side, on posts
    beam(zn, [ix0, y + 1.05, iz0], [ix1, y + GY + 1.05, iz1], 0.07, 0.07);
    beam(zn, [ix0, y + 0.55, iz0], [ix1, y + GY + 0.55, iz1], 0.04, 0.04);
    for (let k = 0; k <= 4; k++) {
      const f = k / 4;
      b.decor(
        'box',
        [ix0 + (ix1 - ix0) * f, y + GY * f + 0.52, iz0 + (iz1 - iz0) * f],
        [0.08, 1.05, 0.08],
        'dark',
      );
    }
  }

  // ----- the doors' tunnels (enemies come in by them; the north one is the way out) -------------
  const tunnel = (door: Door) => {
    const th = door === 'l' ? 0 : door === 'r' ? Math.PI : Math.PI / 2;
    const ux = Math.round(Math.cos(th)),
      uz = Math.round(Math.sin(th));
    const len = door === 'n' ? 9 : 8;
    const r0 = R + t,
      r1 = r0 + len;
    const mid = (r0 + r1) / 2;
    const tw = doorW + 0.4;
    const fx = cx + ux * mid,
      fz = cz + uz * mid;
    b.plat(fx, y, fz, ux ? len : tw + 2, ux ? tw + 2 : len, { h: 1 });
    // walls either side, a roof, and (for the side tunnels) the blast door at the end
    const lo = Math.min(r0 * (ux || uz), r1 * (ux || uz)),
      hi = Math.max(r0 * (ux || uz), r1 * (ux || uz));
    for (const e of [-1, 1]) {
      if (ux) wallX(zn, cx + lo, cx + hi, cz + e * (tw / 2 + 0.5), y, doorH + 0.6, 1, [], { mat: 'dark' });
      else wallZ(zn, cx + e * (tw / 2 + 0.5), cz + lo, cz + hi, y, doorH + 0.6, 1, [], { mat: 'dark' });
    }
    b.solid({ p: [fx, y + doorH + 0.8, fz], s: ux ? [len, 0.4, tw + 2] : [tw + 2, 0.4, len], mat: 'dark' });
    if (door !== 'n') {
      const ex = cx + ux * (r1 + 0.4);
      wallZ(zn, ex, cz - tw / 2 - 1, cz + tw / 2 + 1, y, doorH + 0.6, 0.8, [], { mat: 'dark' });
      // the blast door: iron leaves with a lit seam
      b.decor('box', [ex - ux * 0.45, y + doorH / 2, cz], [0.1, doorH - 0.2, tw - 0.3], 'alt');
      b.decor('box', [ex - ux * 0.52, y + doorH / 2, cz], [0.04, doorH - 0.4, 0.08], 'accent', { glow: 0.8 });
    }
    // lamps and a cable tray along it
    for (const k of [0.3, 0.7])
      cageLamp(
        zn,
        cx + ux * (r0 + len * k) + uz * (tw / 2 - 0.3),
        y + doorH - 0.4,
        cz + uz * (r0 + len * k) + ux * (tw / 2 - 0.3),
      );
    if (ux) cableTray(zn, 'x', cx + ux * r0, cx + ux * r1, cz - tw / 2 + 0.4, y + doorH - 0.15);
    else cableTray(zn, 'z', cz + uz * r0, cz + uz * r1, cx - tw / 2 + 0.4, y + doorH - 0.15);
    // its floor (overlapping the hall's, so enemies walk straight in)
    // (a deep overlap: two enemies coming through side by side both find their way onto the hall)
    const a = R - 3.5,
      c = r1 - 0.6;
    const hw = tw / 2 - 0.5;
    floors.push({
      id: `tunnel-${door}`,
      y,
      poly: ux
        ? [
            [cx + ux * a, cz - hw],
            [cx + ux * c, cz - hw],
            [cx + ux * c, cz + hw],
            [cx + ux * a, cz + hw],
          ]
        : [
            [cx - hw, cz + uz * a],
            [cx + hw, cz + uz * a],
            [cx + hw, cz + uz * c],
            [cx - hw, cz + uz * c],
          ],
    });
    // a lit keystone over the door, inside
    b.decor(
      'box',
      [cx + ux * (R - 0.05), y + doorH + 0.3, cz + uz * (R - 0.05)],
      ux ? [0.2, 0.5, doorW + 0.6] : [doorW + 0.6, 0.5, 0.2],
      'accent',
      {
        glow: 0.7,
      },
    );
  };

  // ----- the hall's floors ------------------------------------------------------------------------
  const inset = 0.7;
  const fr = (R - inset) / Math.cos(Math.PI / SIDES);
  const poly: [number, number][] = [];
  for (let k = 0; k < SIDES; k++) {
    const a = ((k + 0.5) * 2 * Math.PI) / SIDES;
    poly.push([cx + Math.cos(a) * fr, cz + Math.sin(a) * fr]);
  }
  const floors: FightDef['floors'] = [{ id: 'hall', y, poly }];
  tunnel('l');
  tunnel('r');
  tunnel('n');
  // the gallery over each door: a floor with a jump down to the hall
  const links: NonNullable<FightDef['links']> = [];
  const perchAt = (door: Door, k: number, r = R - GD / 2): Vec3Tuple => {
    const th = door === 'l' ? 0 : door === 'r' ? Math.PI : Math.PI / 2;
    const tx = -Math.sin(th),
      tz = Math.cos(th);
    const off = (k - 1) * 1.6;
    return [cx + Math.cos(th) * r + tx * off, y + GY, cz + Math.sin(th) * r + tz * off];
  };
  for (const door of ['l', 'r', 'n'] as Door[]) {
    const th = door === 'l' ? 0 : door === 'r' ? Math.PI : Math.PI / 2;
    const ux = Math.round(Math.cos(th)),
      uz = Math.round(Math.sin(th));
    const r0 = R - GD + 0.35,
      r1 = R - 0.35,
      hw = gSide / 2 - 0.5;
    floors.push({
      id: `gallery-${door}`,
      y: y + GY,
      poly: ux
        ? [
            [cx + ux * r0, cz - hw],
            [cx + ux * r1, cz - hw],
            [cx + ux * r1, cz + hw],
            [cx + ux * r0, cz + hw],
          ]
        : [
            [cx - hw, cz + uz * r0],
            [cx + hw, cz + uz * r0],
            [cx + hw, cz + uz * r1],
            [cx - hw, cz + uz * r1],
          ],
    });
    for (const k of [0, 2]) {
      const a = perchAt(door, k, R - GD + 0.5);
      const bb = perchAt(door, k, R - GD - 2.2);
      links.push({ from: `gallery-${door}`, to: 'hall', a, b: [bb[0], y, bb[2]] });
    }
  }

  // ----- the way out: the north tunnel's blast door ---------------------------------------------
  const nEnd = cz + R + t + 9;
  gate(zn, cx, y, nEnd - 0.6, doorW + 0.4, doorH, 'z', o.exitOn ?? 'goals-done');
  b.decor('box', [cx, y + doorH + 0.4, nEnd - 0.6], [doorW + 1.2, 0.6, 0.6], 'dark');
  b.decor('box', [cx, y + doorH + 0.15, nEnd - 0.3], [doorW, 0.12, 0.1], 'accent', { glow: 0.8 });

  // ----- the core ---------------------------------------------------------------------------------
  const tgtId = `${o.id}-core`;
  coreDress(zn, cx, y, cz, col, coreTop, H);
  // the plate round its foot: a ring that sinks into the pit and comes back
  const ventOn = o.ventOn;
  const ring2 = (hole + col) / 2,
    rw = hole - col - 0.04;
  const parts = [
    { p: [0, -0.2, ring2] as Vec3Tuple, s: [2 * hole - 0.04, 0.4, rw] as Vec3Tuple, mat: 'alt' as const },
    { p: [0, -0.2, -ring2] as Vec3Tuple, s: [2 * hole - 0.04, 0.4, rw] as Vec3Tuple, mat: 'alt' as const },
    { p: [ring2, -0.2, 0] as Vec3Tuple, s: [rw, 0.4, 2 * col + 0.04] as Vec3Tuple, mat: 'alt' as const },
    { p: [-ring2, -0.2, 0] as Vec3Tuple, s: [rw, 0.4, 2 * col + 0.04] as Vec3Tuple, mat: 'alt' as const },
  ];
  if (ventOn) {
    const ventFor = o.ventFor ?? 10;
    b.entity({
      type: 'structure',
      id: `${o.id}-plate`,
      on: ventOn,
      p: [cx, y, cz],
      warn: 1,
      steps: [
        { t: 1.6, move: [0, -pitDown, 0], ease: 'smooth' },
        { t: ventFor },
        { t: 1.6, move: [0, pitDown, 0], ease: 'smooth' },
      ],
      parts,
    });
    // steam from the pit's corners while it vents (no collision)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        b.entity({
          type: 'mover',
          on: ventOn,
          ghost: true,
          s: [0.9, 5, 0.9],
          path: [
            [cx + sx * (hole - 0.5), y - 5.4, cz + sz * (hole - 0.5)],
            [cx + sx * (hole - 0.5), y + 1.2, cz + sz * (hole - 0.5)],
          ],
          speed: 4,
          phase: -1.6,
          pause: ventFor - 1,
          rest: 9999,
          mat: 'glass',
        });
  } else b.solid({ p: [cx, y - 0.2, cz], s: [2 * hole, 0.4, 2 * hole], mat: 'alt' });
  // the plate's rim, and lit chevrons round it
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.decor(
      'box',
      [cx + Math.cos(a) * (hole + 0.25), y + 0.02, cz + Math.sin(a) * (hole + 0.25)],
      [0.9, 0.04, 0.25],
      'accent',
      {
        glow: 0.5,
        r: [0, -a, 0],
      },
    );
  }
  const target: DefendTargetDef = {
    id: tgtId,
    p: [cx, y, cz],
    r: col + 0.3,
    h: coreTop,
    health: o.coreHealth,
  };
  (zn.campaign.targets ??= []).push(target);
  const obstacles: Hall['obstacles'] = [{ p: [cx, y + coreTop / 2, cz], s: [col * 2, coreTop, col * 2] }];

  // ----- dressing: turbines under the gallery between the doors, pipe runs, gauges --------------
  for (const deg of [30, 60, 120, 150]) {
    const th = (deg * Math.PI) / 180;
    const tx = cx + Math.cos(th) * (R - 1.4),
      tz = cz + Math.sin(th) * (R - 1.4);
    const ax = Math.abs(Math.cos(th)) > Math.abs(Math.sin(th)) ? 'z' : 'x';
    turbine(zn, tx, y, tz, 3.6, 0.9, ax);
    obstacles.push({ p: [tx, y + 1, tz], s: [2.6, 2, 2.6] });
    b.solid({ p: [tx, y + 0.9, tz], s: [2.2, 1.8, 2.2], mat: 'dark' });
    gauge(zn, tx - Math.cos(th) * 1.15, y + 2.6, tz - Math.sin(th) * 1.15, ax === 'z' ? 'x' : 'z', -1, deg);
  }
  // the risers: pipes up the wall at the corners either side of each door
  for (let k = 0; k < SIDES; k++) {
    const ca = ((k + 0.5) * 2 * Math.PI) / SIDES;
    const px = cx + Math.cos(ca) * (R - 0.35),
      pz = cz + Math.sin(ca) * (R - 0.35);
    pipe(zn, [px, y, pz], [px, y + GY - 0.5, pz], 0.2, 'alt', 1.6);
    pipe(zn, [px, y + GY + 0.2, pz], [px, y + H - 0.5, pz], 0.16, 'alt', 2);
  }
  // the roof: iron trusses from the wall heads (a rafter, a tie, a strut) to a lantern over the core
  for (let k = 0; k < SIDES; k++) {
    const ca = ((k + 0.5) * 2 * Math.PI) / SIDES;
    const c = Math.cos(ca),
      s2 = Math.sin(ca);
    const r0 = R + 0.2,
      r1 = 3.4,
      rise = 4;
    const foot: [number, number, number] = [cx + c * r0, y + H, cz + s2 * r0];
    const head: [number, number, number] = [cx + c * r1, y + H + rise, cz + s2 * r1];
    beam(zn, foot, head, 0.35, 0.5);
    beam(zn, foot, [cx + c * r1, y + H, cz + s2 * r1], 0.25, 0.3);
    const rm = (r0 + r1) / 2;
    beam(zn, [cx + c * rm, y + H, cz + s2 * rm], [cx + c * rm, y + H + rise / 2, cz + s2 * rm], 0.2, 0.2);
  }
  b.decor('ring', [cx, y + H + 4.1, cz], [7, 0.5, 7], 'dark');
  b.decor('pillar', [cx, y + H + 4.6, cz], [6.2, 1, 6.2], 'glass', { glow: 0.25 });
  b.decor('shard', [cx, y + H + 5.1, cz], [4.6, 2.4, 4.6], 'alt', { r: [0, Math.PI / 4, 0] });

  // ----- a checkpoint just inside the way in ------------------------------------------------------
  zn.checkpoint(zs - 3);
  zn.b.checkpoint(cx, y, zs + t + 3.2, Math.PI, [entryW + 2, 5, 2.4]);

  const entryBarrier = {
    p: [cx, y + doorH / 2, zs + t / 2] as Vec3Tuple,
    s: [entryW, doorH, t] as Vec3Tuple,
  };
  const hall: Hall = {
    x: cx,
    y,
    z: cz,
    R,
    galleryY: GY,
    target,
    floors,
    links,
    obstacles,
    entryBarrier,
    at: P,
    arrive: (door, k) => {
      const th = door === 'l' ? 0 : door === 'r' ? Math.PI : Math.PI / 2;
      const ux = Math.round(Math.cos(th)),
        uz = Math.round(Math.sin(th));
      const r = R + t + 2 + Math.floor(k / 2) * 1.8;
      const off = (k % 2 ? 1 : -1) * 0.9;
      return [cx + ux * r + uz * off, y, cz + uz * r + ux * off];
    },
    perch: (door, k) => perchAt(door, k),
    pit: { inner: col, outer: hole, down: pitDown, niche: [cx, y - 1.5, cz + hole + 0.55] },
    wave: (n, spawns, wo = {}) => {
      const f: FightDef = {
        id: `${o.id}-w${n}`,
        floors,
        links,
        obstacles,
        barriers: [entryBarrier],
        waves: spawns.map((s, i) => ({
          spawns: s,
          ...(i < spawns.length - 1 && wo.when !== undefined ? { when: wo.when } : {}),
          ...(i < spawns.length - 1 && wo.delay !== undefined ? { delay: wo.delay } : {}),
        })),
      };
      if (wo.after) f.after = wo.after;
      return zn.fight(f);
    },
  };
  // the line: in by the door; the zone adds the rest (where to hold, the way out)
  zn.at(cx, y, zs - 1);
  zn.at(cx, y, zs + t + 3.2, undefined, 1.2);
  zn.z = nEnd;
  return hall;
}

/** The core: a glass column in a brass cage on a stepped plinth, cables up to the roof, a crown. */
function coreDress(zn: Zone, x: number, y: number, z: number, col: number, top: number, H: number) {
  const b = zn.b;
  b.decor('pillar', [x, y + top / 2 + 0.2, z], [col * 1.7, top - 0.6, col * 1.7], 'glass', { glow: 0.9 });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    b.decor(
      'box',
      [x + Math.cos(a) * (col + 0.02), y + top / 2, z + Math.sin(a) * (col + 0.02)],
      [0.16, top, 0.16],
      'alt',
    );
  }
  for (const h of [0.5, 2.1, 3.7, top - 0.2])
    b.decor('ring', [x, y + h, z], [col * 2.25, 0.22, col * 2.25], h === 0.5 ? 'dark' : 'alt');
  b.decor('box', [x, y + top + 0.3, z], [col * 2.4, 0.6, col * 2.4], 'dark');
  b.decor('pillar', [x, y + top + 1, z], [col * 1.2, 0.9, col * 1.2], 'accent', { glow: 0.7 });
  // cables from its crown up to the roof lantern
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    b.decor(
      'box',
      [x + Math.cos(a) * 1.1, y + (top + H + 4) / 2 + 0.5, z + Math.sin(a) * 1.1],
      [0.14, H + 4 - top - 1, 0.14],
      'dark',
    );
  }
  // valve wheels on its cage at waist height (decoration)
  valveWheel(zn, x + col + 0.18, y + 1.4, z, 'x');
  valveWheel(zn, x - col - 0.18, y + 1.4, z, 'x');
}
