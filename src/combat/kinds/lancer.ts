/**
 * Lancer (docs/campaign/07, Chapter 2): ranged. It stands off, paints a line at the runner for
 * 1.2 s (the line follows them for the first part, then holds still), and fires along it. After a
 * shot it may relocate to another of its fight's floors (another roof, another balcony). Close in
 * on it and it jabs with the lance's butt, then tries to get away.
 *
 * The answers: break line of sight (the shot stops at the first wall), step off the line once it
 * holds still, close fast, or out-shoot it. It falls to two light hits.
 *
 * Perfected (elite): tougher, and one extra move: a quick second shot straight after the first,
 * along a line that tracks for less time.
 *
 * The line: while it winds up, `aim` is where the line points (the runner's chest, led a little);
 * from the moment it holds, `aim` stays. On release the shot runs from the lance's tip through
 * `aim` until it meets a wall (`aim` is then moved to where it struck, for the view) or reaches
 * LANCER_RANGE. It hurts the runner if they are within LANCER_HIT of the line, in front of the wall.
 */
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import type { AttackDef, EnemyKindDef } from '../types';

/** The shot's reach (m), and how close to the line (m, from the runner's centre line) it hurts. */
export const LANCER_RANGE = 44;
export const LANCER_HIT = 0.62;
/** Where the lance's tip is: up from the feet, forward from the body (m). */
export const LANCER_MUZZLE = { up: 1.55, fwd: 0.75 };
/** The distance it keeps: it relocates when the runner is inside NEAR, and comes on beyond FAR. */
const NEAR = 7.5;
const FAR = 30;
/** It jabs a runner this close. */
const JAB_FROM = 2.6;
const _ray = { dist: 0, nx: 0, ny: 0, nz: 0, id: 0, wallrun: false };
const _g = { x: 0, z: 0 };

/** Paint the line, then fire: the line tracks for the first 55% of the 1.2 s. */
const shot: AttackDef = {
  id: 'shot',
  token: 'ranged',
  tell: 1.2,
  track: 0.55,
  active: 0.25,
  recover: 0.85,
  cooldown: 2.8,
  heavy: false,
  dash: 0,
  reach: 0,
  arc: 0.2,
  high: 99,
  knock: 3,
  lift: 0,
  custom: true,
  shape: { shape: 'lane', range: LANCER_RANGE, width: 2 * LANCER_HIT },
  release(e, w) {
    fire(e, w);
  },
};

/** The butt of the lance driven into a runner who has closed in. */
const jab: AttackDef = {
  id: 'jab',
  token: 'melee',
  tell: 0.5,
  track: 0.7,
  active: 0.22,
  recover: 0.7,
  cooldown: 1.8,
  heavy: false,
  dash: 3,
  reach: 0.9,
  arc: 0.9,
  high: 1.6,
  knock: 6,
  lift: 0,
};

/** The line from the lance's tip: where it starts, and its direction toward `aim` (unit). */
export function lancerLine(e: {
  pos: { x: number; y: number; z: number };
  yaw: number;
  aim: { x: number; y: number; z: number };
}) {
  const fx = -Math.sin(e.yaw),
    fz = -Math.cos(e.yaw);
  const ox = e.pos.x + fx * LANCER_MUZZLE.fwd,
    oy = e.pos.y + LANCER_MUZZLE.up,
    oz = e.pos.z + fz * LANCER_MUZZLE.fwd;
  let dx = e.aim.x - ox,
    dy = e.aim.y - oy,
    dz = e.aim.z - oz;
  const l = Math.hypot(dx, dy, dz) || 1;
  dx /= l;
  dy /= l;
  dz /= l;
  return { ox, oy, oz, dx, dy, dz };
}

function fire(e: Enemy, w: CombatSim) {
  const L = lancerLine(e);
  // the shot stops at the first wall
  let len = LANCER_RANGE;
  if (w.sim.physics.raycast(L.ox, L.oy, L.oz, L.dx, L.dy, L.dz, LANCER_RANGE, _ray)) len = _ray.dist;
  e.aim.x = L.ox + L.dx * len;
  e.aim.y = L.oy + L.dy * len;
  e.aim.z = L.oz + L.dz * len;
  // the runner: their centre line (feet to head), nearest to the shot
  const pl = w.player,
    p = pl.pos;
  const cy = p.y + pl.height * 0.55;
  const rx = p.x - L.ox,
    ry = cy - L.oy,
    rz = p.z - L.oz;
  const t = rx * L.dx + ry * L.dy + rz * L.dz;
  if (t < 0 || t > len + LANCER_HIT) return;
  const qx = rx - L.dx * t,
    qz = rz - L.dz * t;
  // vertically, anywhere along the body counts (half the height either side of its middle)
  const qy = ry - L.dy * t;
  const vy = Math.max(0, Math.abs(qy) - pl.height * 0.45);
  if (Math.hypot(qx, qz, vy) > LANCER_HIT) return;
  w.hurtRunner(false, L.ox, L.oy, L.oz, shot.knock, 0);
}

/** Point the line at the runner's chest, led by `lead` seconds of their travel. */
function track(e: Enemy, w: CombatSim, lead: number) {
  const pl = w.player;
  w.predictRunner(lead, 0.6, _g);
  e.aim.x = _g.x;
  e.aim.y = pl.pos.y + pl.height * 0.6;
  e.aim.z = _g.z;
}

/** A clear line from the lance to the runner's chest. */
function clearShot(e: Enemy, w: CombatSim): boolean {
  const pl = w.player;
  const fx = -Math.sin(e.yaw),
    fz = -Math.cos(e.yaw);
  const ox = e.pos.x + fx * LANCER_MUZZLE.fwd,
    oy = e.pos.y + LANCER_MUZZLE.up,
    oz = e.pos.z + fz * LANCER_MUZZLE.fwd;
  const dx = pl.pos.x - ox,
    dy = pl.pos.y + pl.height * 0.6 - oy,
    dz = pl.pos.z - oz;
  const l = Math.hypot(dx, dy, dz);
  if (l > LANCER_RANGE - 2) return false;
  if (l < 0.6) return true;
  return !w.sim.physics.raycast(ox, oy, oz, dx / l, dy / l, dz / l, l - 0.5, _ray);
}

/** The floor of its fight farthest from the runner (where it relocates to), or -1. */
function farFloor(e: Enemy, w: CombatSim): number {
  const ar = e.owner.arena;
  const rp = w.player.pos;
  let best = -1,
    bd = -1;
  for (let i = 0; i < ar.floors.length; i++) {
    if (i === e.floor || !ar.route(e.floor, i)) continue;
    const fl = ar.floors[i];
    const d = Math.hypot(fl.cx - rp.x, fl.cz - rp.z);
    if (d > bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

export const lancer: EnemyKindDef = {
  kind: 'lancer',
  health: 2,
  eliteHealth: 4,
  radius: 0.42,
  height: 2.05,
  hitY: 1.05,
  hitR: 0.72,
  mover: 'ground',
  walk: 3,
  run: 6.5,
  accel: 30,
  turn: 6,
  sight: 40,
  fov: 1.3,
  hearing: 8,
  alertTime: 0.5,
  wakeTime: 0.9,
  spawnTime: 0.7,
  poise: 1,
  staggerTime: 0.5,
  heavyStagger: 0.8,
  mass: 1,
  attacks: {
    shot,
    // the perfected Lancer's second shot: a shorter paint, the same line rules
    reshot: { ...shot, id: 'reshot', tell: 0.85, track: 0.4, cooldown: 3.2 },
    jab,
  },

  think(e: Enemy, w: CombatSim, dt: number) {
    const f = e.owner,
      def = e.def;
    const rp = w.player.pos;
    const pd = Math.hypot(rp.x - e.pos.x, rp.z - e.pos.z);
    // relocating: on its way to another floor (n0 = target floor + 1)
    if (e.n0 > 0) {
      const to = e.n0 - 1;
      const c = f.arena.floors[to];
      if (!c || (e.floor === to && Math.hypot(c.cx - e.pos.x, c.cz - e.pos.z) < 1.2)) e.n0 = 0;
      else {
        e.moveTo(f.arena, c.cx, c.cz, to, def.run);
        if (e.hop <= 0) e.face(e.pos.x + e.wishX, e.pos.z + e.wishZ, def.turn, dt);
        return;
      }
    }
    // a runner right on it: jab, then get away
    if (pd < JAB_FROM && e.attackCd <= 0 && e.hop <= 0 && Math.abs(rp.y - e.pos.y) < 1.4) {
      e.face(rp.x, rp.z, def.turn * 1.5, dt);
      if (e.angleTo(rp.x, rp.z) < 0.5 && w.takeToken(e, 'melee')) {
        w.beginAttack(e, 'jab');
        return;
      }
    }
    // keep its distance: too close, and it goes to the floor farthest from the runner (if it has one)
    if (pd < NEAR && e.t1 <= 0) {
      const to = farFloor(e, w);
      if (to >= 0) {
        e.n0 = to + 1;
        e.t1 = 4;
        return;
      }
      // nowhere to go: back off along its floor
      const k = 1 / Math.max(pd, 0.05);
      e.wish((e.pos.x - rp.x) * k * def.walk, (e.pos.z - rp.z) * k * def.walk);
    } else if (pd > FAR && f.goalFloor >= 0) {
      // too far for a fair shot: come on a little
      w.predictRunner(0.5, 0.5, _g);
      f.arena.clamp(e.floor, _g.x, _g.z, def.radius, _g);
      e.moveTo(f.arena, _g.x, _g.z, e.floor, def.walk);
    } else {
      // hold its ground, strafing a step now and then
      e.t0 -= dt;
      if (e.blocked || e.t0 <= 0) {
        e.dir = e.rng() < 0.5 ? -e.dir : e.dir;
        e.t0 = 1.5 + e.rng() * 2;
      }
      const dx = rp.x - e.pos.x,
        dz = rp.z - e.pos.z;
      const d = Math.max(0.05, Math.hypot(dx, dz));
      e.wish((-dz / d) * e.dir * def.walk * 0.4, (dx / d) * e.dir * def.walk * 0.4);
    }
    if (e.t1 > 0) e.t1 -= dt;
    e.face(rp.x, rp.z, def.turn, dt);
    // paint the line when it is its turn and the runner is in clear sight
    if (
      e.attackCd <= 0 &&
      e.hop <= 0 &&
      e.angleTo(rp.x, rp.z) < 0.35 &&
      clearShot(e, w) &&
      w.takeToken(e, 'ranged')
    ) {
      e.wish(0, 0);
      w.beginAttack(e, 'shot');
    }
  },

  onTick(e: Enemy, w: CombatSim) {
    // the painted line follows the runner until the attack's track fraction, then holds
    if (e.phase === 'windup' && (e.attack === 'shot' || e.attack === 'reshot')) {
      const a = e.def.attacks[e.attack];
      if (e.phaseT < e.phaseDur * a.track) track(e, w, Math.max(0.1, e.phaseDur - e.phaseT) * 0.35);
    }
  },

  after(e: Enemy, w: CombatSim, a: AttackDef) {
    // perfected: a second shot straight after the first
    if (e.elite && a.id === 'shot' && e.n2 === 0) {
      e.n2 = 1;
      if (w.takeToken(e, 'ranged')) return 'reshot';
    }
    e.n2 = 0;
    // after a shot it may move to another roof; after a jab it always tries to
    if (a.id === 'jab' || e.rng() < 0.4) {
      const to = farFloor(e, w);
      if (to >= 0) e.n0 = to + 1;
    }
    return '';
  },
};
