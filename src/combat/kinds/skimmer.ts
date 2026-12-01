/**
 * Skimmer (docs/campaign/07, Chapter 2): a flyer. It strafes round the runner above head height,
 * swinging in and out, then pulls up, holds (its tail lit: the warning, tracking the runner for
 * the first part) and dives along a line that is then fixed. The dive carries on past and climbs
 * away. It falls to one light hit (two when perfected).
 *
 * The answers: cut it as it comes down (it is in reach only then), sidestep the fixed line, or hit
 * it with a ranged weapon or an air or wall cut while it strafes.
 *
 * Perfected (elite): one extra move: out of the climb, a second, shorter dive.
 *
 * Its fight needs an air box (FightDef.air): it never leaves it.
 */
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import type { AttackDef, EnemyKindDef } from '../types';

/** Strafing: distance from the runner, height over their feet. */
const RING = 7.5;
const HIGH = 4.2;
/** The dive: speed (m/s) and how far past the locked point it carries on. */
export const SKIMMER_DIVE = 15;
const OVERSHOOT = 3.5;
/** How close (m) to the runner's chest the dive hurts. */
const HIT = 1.05;
const _g = { x: 0, z: 0 };

const dive: AttackDef = {
  id: 'dive',
  token: 'melee',
  // the hold at the top: it tracks for the first 60%, then the line is fixed
  tell: 0.85,
  track: 0.6,
  active: 0.75,
  recover: 0.9,
  cooldown: 2.6,
  heavy: false,
  dash: 0,
  reach: 0,
  arc: 0.6,
  high: 99,
  knock: 5,
  lift: 2,
  custom: true,
  shape: { shape: 'lane', range: 12, width: 2 * HIT },
  release(e) {
    // the line from where it hangs, through the locked point, and on past it
    const dx = e.aim.x - e.pos.x,
      dy = e.aim.y - e.pos.y,
      dz = e.aim.z - e.pos.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    e.t2 = (l + OVERSHOOT) / SKIMMER_DIVE;
    e.vel.x = (dx / l) * SKIMMER_DIVE;
    e.vel.y = (dy / l) * SKIMMER_DIVE;
    e.vel.z = (dz / l) * SKIMMER_DIVE;
  },
  during(e, w, dt) {
    // flying the line (the dive is its own; it ignores its wish while it lasts)
    if (e.t2 > 0) {
      e.t2 -= dt;
      e.wish(e.vel.x, e.vel.z, e.vel.y);
    } else {
      // pulling out: level off and climb
      e.wish(e.vel.x * 0.5, e.vel.z * 0.5, 6);
    }
    if (e.hitDone) return;
    const pl = w.player,
      p = pl.pos;
    const d = Math.hypot(p.x - e.pos.x, p.y + pl.height * 0.55 - e.pos.y, p.z - e.pos.z);
    if (d < HIT + e.def.radius) {
      e.hitDone = true;
      w.hurtRunner(false, e.pos.x, e.pos.y, e.pos.z, dive.knock, dive.lift);
    }
  },
};

export const skimmer: EnemyKindDef = {
  kind: 'skimmer',
  health: 1,
  eliteHealth: 2,
  radius: 0.55,
  height: 0.6,
  hitY: 0.3,
  // (wide: its wings are in reach too)
  hitR: 1.0,
  mover: 'air',
  walk: 6,
  run: 10,
  accel: 26,
  turn: 7,
  sight: 32,
  fov: 1.6,
  hearing: 10,
  alertTime: 0.4,
  wakeTime: 0.8,
  spawnTime: 0.9,
  poise: 1,
  staggerTime: 0.55,
  heavyStagger: 0.8,
  mass: 0.6,
  attacks: {
    dive,
    // the perfected Skimmer's second dive, out of the climb
    redive: { ...dive, id: 'redive', tell: 0.6, track: 0.5, cooldown: 3 },
  },

  think(e: Enemy, w: CombatSim, dt: number) {
    const def = e.def;
    const pl = w.player,
      rp = pl.pos;
    const dx = e.pos.x - rp.x,
      dz = e.pos.z - rp.z;
    const d = Math.max(0.05, Math.hypot(dx, dz));
    // strafe: round the runner at RING, swinging in and out, HIGH over their feet
    e.t0 -= dt;
    if (e.blocked || e.t0 <= 0) {
      if (e.blocked || e.rng() < 0.4) e.dir = -e.dir;
      e.t0 = 1.4 + e.rng() * 1.8;
    }
    e.t1 += dt;
    const ring = RING + Math.sin(e.t1 * 1.3 + e.id) * 1.6;
    const ux = dx / d,
      uz = dz / d;
    const radial = Math.max(-def.walk, Math.min(def.walk, (ring - d) * 2.5));
    const tan = def.walk * e.dir;
    const wantY = rp.y + HIGH + Math.sin(e.t1 * 0.9) * 0.6;
    e.wish(
      -uz * tan + ux * radial,
      ux * tan + uz * radial,
      Math.max(-5, Math.min(5, (wantY - e.pos.y) * 2.5)),
    );
    e.face(rp.x, rp.z, def.turn, dt);
    // dive when it is its turn and the runner is in front and below
    if (
      e.attackCd <= 0 &&
      e.angleTo(rp.x, rp.z) < 0.6 &&
      d < RING + 4 &&
      e.pos.y > rp.y + 1.5 &&
      w.takeToken(e, 'melee')
    ) {
      e.wish(0, 0, 0);
      w.beginAttack(e, 'dive');
    }
  },

  onTick(e: Enemy, w: CombatSim, dt: number) {
    if (e.phase === 'windup') {
      // the hold: it hangs still, rising a little, and its line follows the runner until it fixes
      e.wish(0, 0, 0.8);
      const a = e.def.attacks[e.attack];
      if (e.phaseT < e.phaseDur * a.track) {
        const pl = w.player;
        w.predictRunner(Math.max(0.1, e.phaseDur - e.phaseT) * 0.5, 0.5, _g);
        e.aim.x = _g.x;
        e.aim.y = pl.pos.y + pl.height * 0.5;
        e.aim.z = _g.z;
      }
    } else if (e.phase === 'recover') {
      // climbing back to its height
      e.wish(e.vel.x * 0.9, e.vel.z * 0.9, 5);
    } else if (e.phase === 'stagger') {
      // knocked out of the air a little: it drops, then rights itself
      e.wish(0, 0, -2);
    }
    void dt;
  },

  after(e: Enemy, w: CombatSim, a: AttackDef) {
    if (e.elite && a.id === 'dive' && e.n2 === 0) {
      e.n2 = 1;
      return 'redive';
    }
    e.n2 = 0;
    void w;
    return '';
  },
};
