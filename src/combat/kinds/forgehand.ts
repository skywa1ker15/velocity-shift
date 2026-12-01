/**
 * Forgehand (docs/campaign/07, Chapter 3): the foundry's armoured heavy. A Mason's frame cast in
 * iron, a hammer-fist on each arm, a furnace core glowing in its back.
 *
 *   slam   both fists driven into the floor: a shockwave ring over everything within 5.2 m. The
 *          ring marker fills as it winds up; a jump clears the wave.
 *   swing  a wide backhand when the runner is close and to the front.
 *
 * Its iron front turns every light blow aside (no damage); heavy blows dent it for half. Its back
 * core takes double. After a slam the fists are buried: it can be got behind. It turns slowly.
 * (The Breaker's heavy blows crack the armour from any side.)
 */
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import type { AttackDef, Blow, BlowResult, EnemyKindDef } from '../types';

/** Radius of the slam's shockwave (m), and how high a runner must be to clear it. */
export const FORGE_SLAM_R = 5.2;
const SLAM_CLEAR = 0.45;
const SWING_RANGE = 3.2;
const SLAM_RANGE = 4.4;

const slam: AttackDef = {
  id: 'slam',
  token: 'melee',
  tell: 1.15,
  track: 0.5,
  active: 0.12,
  recover: 1.9,
  cooldown: 3.6,
  heavy: true,
  dash: 0,
  reach: 0,
  arc: Math.PI,
  high: SLAM_CLEAR,
  knock: 12,
  lift: 4,
  custom: true,
  shape: { shape: 'ring', range: FORGE_SLAM_R / 2, width: FORGE_SLAM_R },
  release(e: Enemy, w: CombatSim) {
    if (e.hitDone) return;
    e.hitDone = true;
    const p = w.player.pos;
    const d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z);
    if (d > FORGE_SLAM_R + 0.35) return;
    const dy = p.y - e.pos.y;
    if (dy > SLAM_CLEAR || dy < -1.2) return;
    w.hurtRunner(true, e.pos.x, e.pos.y + 0.2, e.pos.z, slam.knock, slam.lift);
  },
};

const swing: AttackDef = {
  id: 'swing',
  token: 'melee',
  tell: 0.75,
  track: 0.6,
  active: 0.26,
  recover: 0.95,
  cooldown: 2.3,
  heavy: true,
  dash: 3.5,
  reach: 1.4,
  arc: 1.5,
  high: 2.6,
  turnBoost: 1.5,
  knock: 12,
  lift: 3,
};

export const forgehand: EnemyKindDef = {
  kind: 'forgehand',
  health: 18,
  eliteHealth: 28,
  radius: 1.0,
  height: 3.0,
  hitY: 1.7,
  hitR: 1.25,
  mover: 'ground',
  walk: 2.1,
  run: 2.5,
  accel: 10,
  turn: 1.1,
  sight: 18,
  fov: 1.0,
  hearing: 6,
  alertTime: 0.7,
  wakeTime: 1.4,
  spawnTime: 1.1,
  poise: 4,
  staggerTime: 0.6,
  heavyStagger: 1.0,
  mass: 4.5,
  attacks: { slam, swing },

  think(e: Enemy, w: CombatSim, dt: number) {
    const f = e.owner,
      def = e.def;
    const rp = w.player.pos;
    e.face(rp.x, rp.z, def.turn, dt);
    const d = Math.hypot(f.goalX - e.pos.x, f.goalZ - e.pos.z);
    if (d > 2.2 || e.floor !== f.goalFloor) e.moveTo(f.arena, f.goalX, f.goalZ, f.goalFloor, def.walk);
    if (e.attackCd > 0 || !f.reach || e.hop > 0) return;
    const pd = Math.hypot(rp.x - e.pos.x, rp.z - e.pos.z);
    const off = e.angleTo(rp.x, rp.z);
    const level = Math.abs(rp.y - e.pos.y) < 1.5;
    if (pd < SWING_RANGE && off < 0.7 && e.rng() < 0.4) {
      if (w.takeToken(e, 'melee')) w.beginAttack(e, 'swing');
    } else if (pd < SLAM_RANGE && level) {
      if (w.takeToken(e, 'melee')) w.beginAttack(e, 'slam');
    }
  },

  resolve(e: Enemy, b: Blow, r: BlowResult) {
    if (b.by === 'env') return;
    const fromFront = (b.fx - e.pos.x) * e.fx + (b.fz - e.pos.z) * e.fz > 0;
    // the back core: double; the iron front: light blows glance, heavy ones dent it for half
    if (!fromFront) r.damage *= 2;
    else if (b.by === 'breaker') return;
    else if (!b.heavy) {
      r.damage = 0;
      r.blocked = true;
    } else r.damage *= 0.5;
  },
};
