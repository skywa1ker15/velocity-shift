/**
 * Tinker (docs/campaign/07, Chapter 3): the foundry's small support Warden. It does not fight: it
 * keeps away from the runner and mends its fight's other Wardens (one point at a time, from close
 * by, with a long wind-up you can see), and it shields its turrets. Kill it first. It falls to two
 * light hits.
 *
 *   mend   kneels by a hurt Warden for 1.2 s, then restores 2 health to it.
 *   flee   a runner within 6 m sends it to the floor point farthest away.
 */
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import type { AttackDef, EnemyKindDef } from '../types';

const NEAR = 6;
const MEND_R = 3.2;

/** Its mend is an "attack" with no reach: it hurts nobody (token 'none'), it is only a tell. */
const mend: AttackDef = {
  id: 'mend',
  token: 'none',
  tell: 1.2,
  track: 0,
  active: 0.1,
  recover: 0.5,
  cooldown: 2.6,
  heavy: false,
  dash: 0,
  reach: 0,
  arc: 0.3,
  high: 0,
  knock: 0,
  lift: 0,
  custom: true,
  shape: { shape: 'ring', range: 0.2, width: 0.4 },
  release(e: Enemy, w: CombatSim) {
    // the nearest hurt ally in reach gets two health back
    let best: Enemy | null = null,
      bd = MEND_R;
    for (const o of w.enemies) {
      if (o === e || !o.alive || o.owner !== e.owner || o.health >= o.maxHealth) continue;
      const d = Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    if (best) best.health = Math.min(best.maxHealth, best.health + 2);
  },
};

export const tinker: EnemyKindDef = {
  kind: 'tinker',
  health: 2,
  eliteHealth: 4,
  radius: 0.36,
  height: 1.3,
  hitY: 0.75,
  hitR: 0.6,
  mover: 'ground',
  walk: 3.4,
  run: 6.8,
  accel: 26,
  turn: 7,
  sight: 30,
  fov: 2.2,
  hearing: 10,
  alertTime: 0.4,
  wakeTime: 0.8,
  spawnTime: 0.6,
  poise: 0.5,
  staggerTime: 0.6,
  heavyStagger: 0.9,
  mass: 0.6,
  attacks: { mend },

  think(e: Enemy, w: CombatSim, dt: number) {
    const f = e.owner,
      def = e.def;
    const rp = w.player.pos;
    const pd = Math.hypot(rp.x - e.pos.x, rp.z - e.pos.z);
    // too close: run for the floor point farthest from the runner
    if (pd < NEAR) {
      const ar = f.arena;
      let best = -1,
        bd = -1;
      for (let i = 0; i < ar.floors.length; i++) {
        const fl = ar.floors[i];
        const d = Math.hypot(fl.cx - rp.x, fl.cz - rp.z);
        if (d > bd && ar.route(e.floor, i)) {
          bd = d;
          best = i;
        }
      }
      const fl = best >= 0 ? ar.floors[best] : ar.floors[e.floor];
      // away from the runner within its floor if it has nowhere better
      const k = 1 / Math.max(pd, 0.05);
      const tx = best >= 0 && best !== e.floor ? fl.cx : e.pos.x + (e.pos.x - rp.x) * k * 4,
        tz = best >= 0 && best !== e.floor ? fl.cz : e.pos.z + (e.pos.z - rp.z) * k * 4;
      e.moveTo(ar, tx, tz, best >= 0 ? best : e.floor, def.run);
      e.face(e.pos.x + e.wishX, e.pos.z + e.wishZ, def.turn, dt);
      return;
    }
    // otherwise go to the nearest hurt ally and mend it
    let target: Enemy | null = null,
      td = Infinity;
    for (const o of w.enemies) {
      if (o === e || !o.alive || o.owner !== f || o.health >= o.maxHealth) continue;
      const d = Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z);
      if (d < td) {
        td = d;
        target = o;
      }
    }
    if (!target) {
      e.wish(0, 0);
      e.face(rp.x, rp.z, def.turn, dt);
      return;
    }
    if (td > MEND_R * 0.8) {
      e.moveTo(f.arena, target.pos.x, target.pos.z, target.floor, def.walk);
      e.face(target.pos.x, target.pos.z, def.turn, dt);
      return;
    }
    e.wish(0, 0);
    e.face(target.pos.x, target.pos.z, def.turn, dt);
    if (e.attackCd <= 0) w.beginAttack(e, 'mend');
  },
};
