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
/** A runner faster than this (m/s) is hunted rather than circled; it runs this many seconds of their travel ahead. */
const HUNT_SPEED = 6;
const CUT_OFF = 0.8;
const _g = { x: 0, z: 0 };
/** The spring back: inside this distance (m), at most once in this many seconds, this fast (m/s). */
const SPRING_IN = 2.4;
const SPRING_EVERY = 1.8;
const SPRING_SPEED = 9;

const lunge: AttackDef = {
  id: 'lunge',
  token: 'melee',
  // the crouch: it follows the runner for the first 70%, then the line is fixed
  tell: 0.55,
  track: 0.75,
  active: 0.36,
  recover: 0.8,
  cooldown: 2.4,
  heavy: false,
  dash: 15,
  // (its claws: what the dive reaches beyond the two bodies)
  // ch1-polish: 0.6 → 0.7: a dive dodged by a hair still rakes (the ground marker shows it; a
  // sidestep once its line is fixed still clears it)
  reach: 0.7,
  arc: 1.2,
  // a low dive: a jump clears it
  high: 1.0,
  // the dive bends toward the runner a little as it goes
  home: 1.2,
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
    const rp = w.player.pos,
      rv = w.player.vel;
    const dx = f.goalX - e.pos.x,
      dz = f.goalZ - e.pos.z;
    const d = Math.hypot(dx, dz);
    const pd = Math.hypot(rp.x - e.pos.x, rp.z - e.pos.z);
    const fast = Math.hypot(rv.x, rv.z) > HUNT_SPEED;
    // lunge when it is its turn, the runner can be reached from the floor, and the dive would meet
    // them if they keep going (a runner outrunning it is hunted down first)
    const tryLunge = () => {
      if (e.attackCd > 0 || !f.reach || pd > LUNGE_FROM || e.hop > 0) return false;
      if (e.angleTo(rp.x, rp.z) > (fast ? 1.2 : 0.6)) return false;
      if (!w.canReach(e, lunge) || !w.takeToken(e, 'melee')) return false;
      e.n0 = 0;
      w.beginAttack(e, 'lunge');
      return true;
    };

    if (e.phase === 'pursue') {
      if (fast) {
        // a runner on the move is hunted: it runs to where they are going, and dives when it can
        // meet them (the point is kept on its floor)
        w.predictRunner(CUT_OFF, 1, _g);
        if (f.goalFloor >= 0) f.arena.clamp(f.goalFloor, _g.x, _g.z, def.radius, _g);
        e.moveTo(f.arena, _g.x, _g.z, f.goalFloor, def.run);
        if (e.hop <= 0)
          e.face(
            pd < LUNGE_FROM ? rp.x : e.pos.x + e.wishX,
            pd < LUNGE_FROM ? rp.z : e.pos.z + e.wishZ,
            def.turn,
            dt,
          );
        if (e.attackCd <= 0 && e.n0 === 0) e.attackCd = (0.25 + e.rng() * 0.4) * w.tune.engage;
        e.n0 = 1;
        tryLunge();
        return;
      }
      // run them down
      e.moveTo(f.arena, f.goalX, f.goalZ, f.goalFloor, def.run);
      if (e.hop <= 0) e.face(e.pos.x + e.wishX, e.pos.z + e.wishZ, def.turn, dt);
      if (
        e.floor === f.goalFloor &&
        d < STALKER_RING + 0.6 &&
        e.hop <= 0 &&
        f.arena.clearLine(e.floor, e.pos.x, e.pos.z, f.goalX, f.goalZ, def.radius * 0.6)
      ) {
        w.setPhase(e, 'circle');
        e.t0 = 1 + e.rng() * 2;
        e.n0 = 0;
        // it circles before it commits
        e.attackCd = Math.max(e.attackCd, (0.5 + e.rng() * 0.7) * w.tune.engage);
      }
      return;
    }
    // circle: hold the ring, strafe round, change direction now and then or when a floor edge stops it
    // (cover between it and the runner: it goes round, it does not circle the far side of a wall;
    // a runner who breaks into a run is hunted instead)
    if (
      fast ||
      e.floor !== f.goalFloor ||
      d > STALKER_RING + 3.5 ||
      !f.arena.clearLine(e.floor, e.pos.x, e.pos.z, f.goalX, f.goalZ, def.radius * 0.6)
    ) {
      w.setPhase(e, 'pursue');
      e.n0 = 0;
      return;
    }
    e.t0 -= dt;
    if (e.t1 > 0) e.t1 -= dt;
    // a runner closing in on it while it circles: it springs back out of reach (now and then; it
    // is quick, not untouchable), so the opening is its lunge and the recovery after it
    if (pd < SPRING_IN && e.t1 <= 0 && e.hop <= 0 && pd > 0.05) {
      e.t1 = SPRING_EVERY * (0.8 + 0.4 * e.rng());
      const k = SPRING_SPEED / pd;
      e.kbx -= (rp.x - e.pos.x) * k;
      e.kbz -= (rp.z - e.pos.z) * k;
      // and it may answer straight out of the spring
      e.attackCd = Math.min(e.attackCd, 0.35);
    }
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
    tryLunge();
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
