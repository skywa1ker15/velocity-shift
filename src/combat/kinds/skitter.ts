/**
 * Skitter (progression, Chapter 1): small, fast, and never alone. A pack hunter built from the
 * guardians' broken-off pieces. It weaves in on a zig-zag (hard to line up a cut on), snaps a short
 * low lunge at the runner's legs, and darts back out at once. Alone it is a nuisance; four of them
 * around a Bulwark or a Mason are the fight. It falls to any single blow, and any hit knocks it
 * out of its lunge. A jump clears the lunge (it is low).
 *
 * Perfected (elite): two hits, and a second move: a long pounce from range.
 *
 * Numbers are tuned so a pack threatens without stun-locking: the melee token system lets only a
 * couple bite at once, each bite is a light hit with a little knock, and every Skitter backs off
 * after it bites.
 */
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import type { AttackDef, EnemyKindDef } from '../types';

/** How close it weaves in before it lunges, and how far it darts back afterwards. */
const BITE_FROM = 3.6;
const WEAVE = 2.6; // m/s of sideways weave on the approach
const BACK_OFF = 1.1; // seconds it keeps away after a bite
const POUNCE_NEAR = 5,
  POUNCE_FAR = 9;

const lunge: AttackDef = {
  id: 'lunge',
  token: 'melee',
  tell: 0.42,
  track: 0.8,
  active: 0.22,
  recover: 0.45,
  cooldown: 1.7,
  heavy: false,
  dash: 13,
  reach: 0.45,
  arc: 1.0,
  // a low snap at the legs: a jump clears it
  high: 0.8,
  home: 1.6,
  knock: 3,
  lift: 0,
};

const pounce: AttackDef = {
  ...lunge,
  id: 'pounce',
  tell: 0.6,
  track: 0.7,
  active: 0.36,
  recover: 0.7,
  cooldown: 3.6,
  dash: 15,
  high: 1.3,
  knock: 4,
  lift: 1.5,
};

export const skitter: EnemyKindDef = {
  kind: 'skitter',
  health: 1,
  eliteHealth: 2,
  radius: 0.28,
  height: 1.1,
  hitY: 0.6,
  hitR: 0.55,
  mover: 'ground',
  walk: 5.5,
  run: 10.5,
  accel: 55,
  turn: 12,
  sight: 18,
  fov: 1.4,
  hearing: 8,
  alertTime: 0.3,
  wakeTime: 0.6,
  spawnTime: 0.55,
  poise: 0.5,
  staggerTime: 0.4,
  heavyStagger: 0.6,
  mass: 0.5,
  attacks: { lunge, pounce },

  onSpawn(e: Enemy) {
    // each one weaves to its own side first, so a pack fans out
    e.dir = e.rng() < 0.5 ? -1 : 1;
    e.t0 = 0.3 + e.rng() * 0.5;
  },

  think(e: Enemy, w: CombatSim, dt: number) {
    const f = e.owner,
      def = e.def;
    const rp = w.player.pos;
    const dx = f.goalX - e.pos.x,
      dz = f.goalZ - e.pos.z;
    const d = Math.hypot(dx, dz) || 1e-6;
    const pd = Math.hypot(rp.x - e.pos.x, rp.z - e.pos.z);
    const ux = dx / d,
      uz = dz / d;
    e.t0 -= dt;
    if (e.t0 <= 0) {
      e.dir = -e.dir;
      e.t0 = 0.35 + e.rng() * 0.45;
    }
    // after a bite it keeps away for a moment (t1), circling out at its weave
    if (e.t1 > 0) {
      e.t1 -= dt;
      const away = d < BITE_FROM + 1.5 ? -def.walk : 0;
      e.wish(ux * away - uz * e.dir * WEAVE, uz * away + ux * e.dir * WEAVE);
      e.face(rp.x, rp.z, def.turn, dt);
      return;
    }
    // the approach: straight in, weaving across the line
    if (d > 0.3) e.moveTo(f.arena, f.goalX, f.goalZ, f.goalFloor, def.run);
    e.wishX += -uz * e.dir * WEAVE;
    e.wishZ += ux * e.dir * WEAVE;
    if (e.hop <= 0) e.face(rp.x, rp.z, def.turn, dt);
    if (e.attackCd > 0 || !f.reach || e.hop > 0) return;
    if (pd < BITE_FROM && e.angleTo(rp.x, rp.z) < 0.7) {
      if (w.canReach(e, lunge) && w.takeToken(e, 'melee')) w.beginAttack(e, 'lunge');
    } else if (e.elite && pd > POUNCE_NEAR && pd < POUNCE_FAR && e.angleTo(rp.x, rp.z) < 0.35) {
      if (w.canReach(e, pounce) && w.takeToken(e, 'melee')) w.beginAttack(e, 'pounce');
    }
  },

  after(e: Enemy) {
    // dart back out after every bite
    e.t1 = BACK_OFF * (0.8 + 0.4 * e.rng());
    return '';
  },
};
