/**
 * Turret (docs/campaign/07, Chapter 3): a Tinker's gun on a tripod. It does not move. It paints a
 * line at the runner for 1.3 s (following them for the first half), then fires along it; the shot
 * stops at the first wall. It falls to one heavy hit or three light ones, and the Breaker or the
 * Arc Caster take it apart from range or close.
 */
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import type { AttackDef, EnemyKindDef } from '../types';

export const TURRET_RANGE = 36;
export const TURRET_HIT = 0.6;
export const TURRET_MUZZLE = { up: 1.05, fwd: 0.55 };
const _ray = { dist: 0, nx: 0, ny: 0, nz: 0, id: 0, wallrun: false };
const _g = { x: 0, z: 0 };

const shot: AttackDef = {
  id: 'shot',
  token: 'ranged',
  tell: 1.3,
  track: 0.5,
  active: 0.25,
  recover: 0.9,
  cooldown: 3,
  heavy: false,
  dash: 0,
  reach: 0,
  arc: 0.2,
  high: 99,
  knock: 3,
  lift: 0,
  custom: true,
  shape: { shape: 'lane', range: TURRET_RANGE, width: 2 * TURRET_HIT },
  release(e, w) {
    fire(e, w);
  },
};

/** The line from the muzzle toward `aim` (unit direction). */
export function turretLine(e: {
  pos: { x: number; y: number; z: number };
  yaw: number;
  aim: { x: number; y: number; z: number };
}) {
  const fx = -Math.sin(e.yaw),
    fz = -Math.cos(e.yaw);
  const ox = e.pos.x + fx * TURRET_MUZZLE.fwd,
    oy = e.pos.y + TURRET_MUZZLE.up,
    oz = e.pos.z + fz * TURRET_MUZZLE.fwd;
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
  const L = turretLine(e);
  let len = TURRET_RANGE;
  if (w.sim.physics.raycast(L.ox, L.oy, L.oz, L.dx, L.dy, L.dz, TURRET_RANGE, _ray)) len = _ray.dist;
  e.aim.x = L.ox + L.dx * len;
  e.aim.y = L.oy + L.dy * len;
  e.aim.z = L.oz + L.dz * len;
  const pl = w.player,
    p = pl.pos;
  const cy = p.y + pl.height * 0.55;
  const rx = p.x - L.ox,
    ry = cy - L.oy,
    rz = p.z - L.oz;
  const t = rx * L.dx + ry * L.dy + rz * L.dz;
  if (t < 0 || t > len + TURRET_HIT) return;
  const qx = rx - L.dx * t,
    qz = rz - L.dz * t,
    qy = ry - L.dy * t;
  const vy = Math.max(0, Math.abs(qy) - pl.height * 0.45);
  if (Math.hypot(qx, qz, vy) > TURRET_HIT) return;
  w.hurtRunner(false, L.ox, L.oy, L.oz, shot.knock, 0);
}

/** A clear line from the muzzle to the runner's chest. */
function clearShot(e: Enemy, w: CombatSim): boolean {
  const pl = w.player;
  const fx = -Math.sin(e.yaw),
    fz = -Math.cos(e.yaw);
  const ox = e.pos.x + fx * TURRET_MUZZLE.fwd,
    oy = e.pos.y + TURRET_MUZZLE.up,
    oz = e.pos.z + fz * TURRET_MUZZLE.fwd;
  const dx = pl.pos.x - ox,
    dy = pl.pos.y + pl.height * 0.6 - oy,
    dz = pl.pos.z - oz;
  const l = Math.hypot(dx, dy, dz);
  if (l > TURRET_RANGE - 2) return false;
  if (l < 0.6) return true;
  return !w.sim.physics.raycast(ox, oy, oz, dx / l, dy / l, dz / l, l - 0.5, _ray);
}

export const turret: EnemyKindDef = {
  kind: 'turret',
  health: 3,
  eliteHealth: 5,
  radius: 0.5,
  height: 1.3,
  hitY: 0.85,
  hitR: 0.6,
  mover: 'ground',
  walk: 0,
  run: 0,
  accel: 0,
  turn: 2.4,
  sight: 36,
  fov: 6.3,
  hearing: 20,
  alertTime: 0.5,
  wakeTime: 0.8,
  spawnTime: 0.6,
  poise: 2,
  staggerTime: 0.4,
  heavyStagger: 0.8,
  mass: 9,
  attacks: { shot },

  think(e: Enemy, w: CombatSim, dt: number) {
    const rp = w.player.pos;
    e.wish(0, 0);
    e.face(rp.x, rp.z, e.def.turn, dt);
    if (e.attackCd <= 0 && e.angleTo(rp.x, rp.z) < 0.3 && clearShot(e, w) && w.takeToken(e, 'ranged'))
      w.beginAttack(e, 'shot');
  },

  onTick(e: Enemy, w: CombatSim) {
    if (e.phase === 'windup' && e.attack === 'shot' && e.phaseT < e.phaseDur * shot.track) {
      const pl = w.player;
      w.predictRunner(Math.max(0.1, e.phaseDur - e.phaseT) * 0.3, 0.6, _g);
      e.aim.x = _g.x;
      e.aim.y = pl.pos.y + pl.height * 0.6;
      e.aim.z = _g.z;
    }
  },
};
