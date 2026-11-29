/**
 * Bulwark (docs/campaign/07): shielded. It walks at the runner behind a tower shield, turning
 * slowly to keep it between them, and bashes when they come close. Light cuts from the front stop
 * on the shield, and walking into it pushes the runner back. The answers: get behind it (it turns
 * slowly), slide past it, or hit it hard: the combo's closing cut, an aerial cut or a quick-draw
 * goes through (the shield takes the force of it, so it does not flinch), and two such blows break
 * the shield for good and leave it reeling. After a bash the shield hangs low for a moment and
 * anything lands.
 *
 * Perfected (elite): tougher, a sturdier shield, and one extra move: a charge from range.
 */
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import type { AttackDef, EnemyKindDef } from '../types';

/** How close it comes before it stops and waits, and how close the runner must be for a bash. */
export const BULWARK_STANDOFF = 1.9;
export const BULWARK_BASH_RANGE = 2.6;
const CHARGE_NEAR = 5,
  CHARGE_FAR = 10;

const bash: AttackDef = {
  id: 'bash',
  token: 'melee',
  // the shield is drawn back; it follows the runner (slowly) for the first half
  tell: 0.6,
  track: 0.5,
  active: 0.24,
  recover: 1.0,
  cooldown: 2.6,
  heavy: true,
  dash: 8,
  reach: 0.55,
  arc: 1.0,
  high: 1.7,
  // it brings the shield round quicker while it draws back than it turns when it walks
  turnBoost: 2.2,
  home: 0.8,
  knock: 9,
  lift: 3.5,
};

const charge: AttackDef = {
  id: 'charge',
  token: 'melee',
  tell: 0.75,
  track: 0.6,
  active: 0.7,
  recover: 1.3,
  cooldown: 5,
  heavy: true,
  dash: 11,
  reach: 0.5,
  arc: 0.9,
  high: 1.7,
  home: 0.5,
  knock: 10,
  lift: 4,
};

export const bulwark: EnemyKindDef = {
  kind: 'bulwark',
  health: 8,
  eliteHealth: 11,
  radius: 0.6,
  height: 2.1,
  hitY: 1.1,
  hitR: 0.9,
  mover: 'ground',
  walk: 2.6,
  run: 2.6,
  accel: 14,
  turn: 1.5,
  sight: 16,
  fov: 1.0,
  hearing: 5,
  alertTime: 0.6,
  wakeTime: 1.2,
  spawnTime: 0.9,
  poise: 2,
  staggerTime: 0.5,
  heavyStagger: 0.6,
  mass: 2.5,
  guard: { points: 2, arc: 1.15, breakStagger: 1.4, shove: true },
  attacks: { bash, charge },

  onSpawn(e: Enemy) {
    // perfected: the shield takes one more heavy blow
    if (e.elite) e.guardPts = 3;
  },

  think(e: Enemy, w: CombatSim, dt: number) {
    const f = e.owner,
      def = e.def;
    const rp = w.player.pos;
    // it always turns (slowly) to keep the shield toward the runner: that is what flanking beats
    e.face(rp.x, rp.z, def.turn, dt);
    const off = e.angleTo(rp.x, rp.z);
    const dx = f.goalX - e.pos.x,
      dz = f.goalZ - e.pos.z;
    const d = Math.hypot(dx, dz);
    const near = e.floor === f.goalFloor && d < BULWARK_STANDOFF;
    if (e.phase === 'circle') {
      // holding its ground, shield up
      if (!near && (e.floor !== f.goalFloor || d > BULWARK_STANDOFF + 0.5)) w.setPhase(e, 'pursue');
    } else if (near) w.setPhase(e, 'circle');
    else {
      // advance behind the shield: full pace only when it faces the way it walks
      e.moveTo(f.arena, f.goalX, f.goalZ, f.goalFloor, def.walk);
      const wl = Math.hypot(e.wishX, e.wishZ);
      if (wl > 0.01) {
        const along = (e.wishX * e.fx + e.wishZ * e.fz) / wl;
        const k = Math.max(0.25, along);
        e.wishX *= k;
        e.wishZ *= k;
      }
    }
    if (e.attackCd > 0 || !f.reach || e.hop > 0) return;
    const pd = Math.hypot(rp.x - e.pos.x, rp.z - e.pos.z);
    if (pd < BULWARK_BASH_RANGE && off < 0.6) {
      if (w.takeToken(e, 'melee')) w.beginAttack(e, 'bash');
    } else if (e.elite && pd > CHARGE_NEAR && pd < CHARGE_FAR && off < 0.3 && e.floor === f.goalFloor) {
      if (w.takeToken(e, 'melee')) w.beginAttack(e, 'charge');
    }
  },
};
