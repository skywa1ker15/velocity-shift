/**
 * Stalker (docs/campaign/07): fast melee. It runs the runner down, circles them at a few metres,
 * then crouches and lunges along a line it fixes at the end of the crouch. The answer is to
 * sidestep and cut: it falls to two light hits, and any hit staggers it out of its crouch.
 *
 * Perfected (elite): tougher, and one extra move: a second lunge straight out of the first.
 */
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import type { AttackDef, EnemyKindDef } from '../types';

/** Circling distance, and how far away it will still start a lunge. */
export const STALKER_RING = 4.6;
const LUNGE_FROM = 6.5;

const lunge: AttackDef = {
  id: 'lunge',
  token: 'melee',
  // the crouch: it follows the runner for the first 70%, then the line is fixed
  tell: 0.55,
  track: 0.7,
  active: 0.36,
  recover: 0.8,
  cooldown: 2.4,
  heavy: false,
  dash: 15,
  reach: 0.45,
  arc: 1.2,
  // a low dive: a jump clears it
  high: 1.0,
  knock: 4,
  lift: 0,
};

export const stalker: EnemyKindDef = {
  kind: 'stalker',
  health: 2,
  eliteHealth: 4,
  radius: 0.4,
  height: 1.7,
  hitY: 0.95,
  hitR: 0.7,
  mover: 'ground',
  walk: 4.6,
  run: 8.5,
  accel: 40,
  turn: 9,
  sight: 18,
  fov: 1.05,
  hearing: 6,
  alertTime: 0.45,
  wakeTime: 0.9,
  spawnTime: 0.7,
  poise: 1,
  staggerTime: 0.45,
  heavyStagger: 0.7,
  mass: 1,
  attacks: {
    lunge,
    // the perfected Stalker's second lunge: a shorter crouch, the same line rules
    relunge: { ...lunge, id: 'relunge', tell: 0.42, track: 0.75, active: 0.32, recover: 0.95, cooldown: 2.8 },
  },

  think(e: Enemy, w: CombatSim, dt: number) {
    const f = e.owner,
      def = e.def;
    const dx = f.goalX - e.pos.x,
      dz = f.goalZ - e.pos.z;
    const d = Math.hypot(dx, dz);
    const rp = w.player.pos;
    if (e.phase === 'pursue') {
      // run them down
      e.moveTo(f.arena, f.goalX, f.goalZ, f.goalFloor, def.run);
      if (e.hop <= 0) e.face(e.pos.x + e.wishX, e.pos.z + e.wishZ, def.turn, dt);
      if (e.floor === f.goalFloor && d < STALKER_RING + 0.6 && e.hop <= 0) {
        w.setPhase(e, 'circle');
        e.t0 = 1 + e.rng() * 2;
        e.n0 = 0;
        // it circles before it commits
        e.attackCd = Math.max(e.attackCd, 0.7 + e.rng() * 0.9);
      }
      return;
    }
    // circle: hold the ring, strafe round, change direction now and then or when a floor edge stops it
    if (e.floor !== f.goalFloor || d > STALKER_RING + 3.5) {
      w.setPhase(e, 'pursue');
      return;
    }
    e.t0 -= dt;
    if (e.blocked || e.t0 <= 0) {
      if (e.blocked || e.rng() < 0.5) e.dir = -e.dir;
      e.t0 = 1.2 + e.rng() * 2.2;
    }
    if (d > 0.05) {
      const ux = dx / d,
        uz = dz / d;
      const radial = Math.max(-def.walk, Math.min(def.walk, (d - STALKER_RING) * 3));
      e.wish(-uz * e.dir * def.walk + ux * radial, ux * e.dir * def.walk + uz * radial);
    }
    e.face(rp.x, rp.z, def.turn, dt);
    // lunge when it is its turn and the runner can be reached from the floor
    if (
      e.attackCd <= 0 &&
      f.reach &&
      d < LUNGE_FROM &&
      e.angleTo(rp.x, rp.z) < 0.6 &&
      w.takeToken(e, 'melee')
    ) {
      e.n0 = 0;
      w.beginAttack(e, 'lunge');
    }
  },

  after(e: Enemy) {
    // perfected: one more lunge, straight out of the first
    if (e.elite && e.n0 === 0 && e.owner.reach) {
      e.n0 = 1;
      return 'relunge';
    }
    return '';
  },
};
