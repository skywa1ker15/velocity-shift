/**
 * Mason (progression, Chapter 1): the heavy. A towering guardian of the city's stoneworks, half
 * again a Bulwark's height, carrying its stone slab as a hammer. It is slow and it is not subtle,
 * and every one of its attacks is read on the ground well before it lands:
 *
 *   slam    the slab raised overhead, then driven into the floor: a shockwave over everything
 *           within four metres. The ring marker fills as it winds up; a jump clears the wave.
 *   bash    a wide sideways sweep of the slab when the runner is close and to the front.
 *   charge  (perfected only) a lumbering rush along a lane from range.
 *
 * What makes it a fight and not a wall of health:
 *   - its stone front turns light blows: from the front, outside its openings, a light cut does
 *     half damage. Heavy blows (combo finishers, air and dash cuts) and anything from behind land
 *     in full;
 *   - after a slam the slab is buried for a long moment (the opening): everything does double
 *     damage and a heavy blow staggers it;
 *   - light blows never flinch it (high poise).
 * It turns slowly, so getting behind it pays, and it shares the fight with smaller enemies, so
 * the runner has to choose when to commit.
 */
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import type { AttackDef, Blow, BlowResult, EnemyKindDef } from '../types';

/** Radius of the slam's shockwave (m), and how high a runner must be over the floor to clear it. */
export const MASON_SLAM_R = 4.6;
const SLAM_CLEAR = 0.45;
const BASH_RANGE = 3.4;
const SLAM_RANGE = 3.8;
const CHARGE_NEAR = 6,
  CHARGE_FAR = 12;

const slam: AttackDef = {
  id: 'slam',
  token: 'melee',
  // a long, readable wind-up; it turns to the runner for the first half only
  tell: 1.05,
  track: 0.5,
  active: 0.12,
  // the opening: the slab is stuck in the floor
  recover: 1.7,
  cooldown: 3.4,
  heavy: true,
  dash: 0,
  reach: 0,
  arc: Math.PI,
  high: SLAM_CLEAR,
  knock: 11,
  lift: 4,
  custom: true,
  shape: { shape: 'ring', range: MASON_SLAM_R / 2, width: MASON_SLAM_R },
  release(e: Enemy, w: CombatSim) {
    if (e.hitDone) return;
    e.hitDone = true;
    const p = w.player.pos;
    const d = Math.hypot(p.x - e.pos.x, p.z - e.pos.z);
    if (d > MASON_SLAM_R + 0.35) return;
    // a runner in the air over the wave is clear of it, and one on another floor is out of it
    const dy = p.y - e.pos.y;
    if (dy > SLAM_CLEAR || dy < -1.2) return;
    w.hurtRunner(true, e.pos.x, e.pos.y + 0.2, e.pos.z, slam.knock, slam.lift);
  },
};

const bash: AttackDef = {
  id: 'bash',
  token: 'melee',
  tell: 0.7,
  track: 0.6,
  active: 0.26,
  recover: 0.9,
  cooldown: 2.2,
  heavy: true,
  dash: 4,
  reach: 1.3,
  arc: 1.4,
  high: 2.6,
  turnBoost: 1.6,
  knock: 12,
  lift: 3,
};

const charge: AttackDef = {
  id: 'charge',
  token: 'melee',
  tell: 0.9,
  track: 0.6,
  active: 0.85,
  recover: 1.6,
  cooldown: 6,
  heavy: true,
  dash: 9.5,
  reach: 0.6,
  arc: 0.9,
  high: 2.6,
  home: 0.4,
  knock: 13,
  lift: 4.5,
};

/** Is it in the opening after a slam (the slab buried)? */
const opening = (e: Enemy) => e.phase === 'recover' && e.attack === 'slam';

export const mason: EnemyKindDef = {
  kind: 'mason',
  health: 16,
  eliteHealth: 24,
  radius: 0.95,
  height: 3.0,
  hitY: 1.7,
  hitR: 1.25,
  mover: 'ground',
  walk: 2.2,
  run: 2.6,
  accel: 10,
  turn: 1.3,
  sight: 18,
  fov: 1.0,
  hearing: 6,
  alertTime: 0.7,
  wakeTime: 1.4,
  spawnTime: 1.1,
  poise: 3,
  staggerTime: 0.6,
  heavyStagger: 1.1,
  mass: 4,
  attacks: { slam, bash, charge },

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
    // the wave runs along its own floor: a runner on another level is not slammed at
    const level = Math.abs(rp.y - e.pos.y) < 1.5;
    // close and in front: the sweep, now and then; within the wave: the slam
    if (pd < BASH_RANGE && off < 0.7 && e.rng() < 0.45) {
      if (w.takeToken(e, 'melee')) w.beginAttack(e, 'bash');
    } else if (pd < SLAM_RANGE && level) {
      if (w.takeToken(e, 'melee')) w.beginAttack(e, 'slam');
    } else if (e.elite && pd > CHARGE_NEAR && pd < CHARGE_FAR && off < 0.3 && e.floor === f.goalFloor) {
      if (w.takeToken(e, 'melee')) w.beginAttack(e, 'charge');
    }
  },

  resolve(e: Enemy, b: Blow, r: BlowResult) {
    if (b.by === 'env') return;
    if (opening(e)) {
      r.damage *= 2;
      // a heavy blow in the opening staggers it outright (its poise is spent)
      if (b.heavy) e.poise += 2;
      return;
    }
    // the stone front turns light blows (from behind they land in full)
    const fromFront = (b.fx - e.pos.x) * e.fx + (b.fz - e.pos.z) * e.fz > 0;
    if (!b.heavy && fromFront) r.damage *= 0.5;
  },
};
