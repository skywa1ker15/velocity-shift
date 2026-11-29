/**
 * Chapter 1's encounter pass (progression): where the Skitter and the Mason come in, and how the
 * fights grow across the chapter. One table, applied to a zone's fights when the zone is built, so
 * the level files keep their geometry and their authored fights and this file says what changed.
 *
 * The arc it gives the chapter (kinds per encounter):
 *   1-1, 1-2   Stalkers only: learn to sidestep the lunge and cut.
 *   1-3        the first Skitter pack closes the second gantry: small, fast, one blow each.
 *   1-4        the Bulwark arrives (as authored); Skitters join it late in the level, so the
 *              shield and the pack have to be handled together.
 *   1-5        the Mason: alone in the Dovecote, a set piece to learn its slam and its opening;
 *              then with Skitters in the Lantern finale.
 *   1-6        mixed ledges: Bulwark with Skitters, a Mason holding the feeds.
 *   1-8        Lockdown's waves pick up packs; the last wave's pack is led by a perfected Skitter
 *              (no Mason: its slam would land on the core it is defending, which reads as unfair).
 *   1-9        the Long Stair's landings and the final guard post mix all four.
 *   1-10       the belfry before the Gatekeeper ends on a Mason.
 * Counts barely rise: difficulty comes from what is mixed with what (a shield to get round while a
 * pack nips at the legs; a slam to jump while Stalkers lunge), not from health.
 *
 * Each entry replaces the kinds of one wave of one fight, spawn by spawn, at the authored
 * positions. `'+'` entries add a spawn beside the wave's first one (a little to one side). A kind
 * written with '*' is perfected (elite). Entries for fights or waves that do not exist are ignored.
 */
import type { EnemyKind, EnemySpawn, FightDef } from '../../campaign/contract';

type Vec3Tuple = [number, number, number];
import type { LevelData } from '../types';

type K = 'st' | 'bu' | 'sk' | 'ma' | 'st*' | 'bu*' | 'sk*' | 'ma*';
/** fight id → wave index → the wave's kinds, in spawn order; extra entries are added spawns. */
export const ENCOUNTER_MIX: Record<string, Record<number, K[]>> = {
  'c1-03-gantry-2': { 1: ['sk', 'sk', 'sk'] },
  'c1-04-reliquary': { 2: ['sk', 'sk', 'sk'] },
  'c1-04-keepers': { 1: ['sk', 'sk', 'st'] },
  'c1-05-spice': { 1: ['sk', 'sk', 'sk'] },
  'c1-05-dovecote': { 2: ['ma'] },
  'c1-05-lantern': { 3: ['ma', 'sk', 'sk'] },
  'c1-05-clothiers': { 2: ['bu', 'sk', 'sk'] },
  'c1-06-keepers': { 2: ['st', 'bu', 'sk', 'sk'] },
  'c1-06-feeds': { 0: ['ma'], 1: ['sk', 'sk'] },
  'c1-08-yard': { 1: ['sk', 'sk', 'st'] },
  'c1-08-w2': { 1: ['sk', 'sk', 'sk', 'sk'] },
  'c1-08-w3': { 1: ['sk', 'st*', 'sk', 'sk'] },
  'c1-08-w4': { 2: ['sk', 'sk', 'sk*'] },
  'c1-09-landing': { 1: ['sk', 'st*', 'sk'] },
  'c1-09-loft': { 1: ['sk', 'sk', 'st', 'sk'] },
  'c1-09-guard': { 1: ['ma', 'sk', 'st'], 2: ['sk*', 'st*', 'sk'] },
  'c1-10-belfry': { 2: ['ma', 'sk', 'sk'] },
  'c1-10-leads': { 1: ['sk', 'bu', 'sk*'] },
};

const KIND: Record<string, EnemyKind> = { st: 'stalker', bu: 'bulwark', sk: 'skitter', ma: 'mason' };

function insidePoly(poly: [number, number][], x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i],
      [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** A point beside `p` on one of the fight's floors (the nearest ring that has one), else `p`. */
function beside(f: FightDef, p: Vec3Tuple, i: number): Vec3Tuple {
  for (const r of [1.4, 2.2, 3.2])
    for (let k = 0; k < 8; k++) {
      const a = ((k + i * 3) / 8) * Math.PI * 2;
      const x = p[0] + Math.cos(a) * r,
        z = p[2] + Math.sin(a) * r;
      for (const fl of f.floors)
        if (Math.abs(fl.y - p[1]) < 1.2 && insidePoly(fl.poly, x, z)) return [x, fl.y, z];
    }
  return p;
}

function respawn(f: FightDef, base: EnemySpawn, k: K, i: number, first: EnemySpawn): EnemySpawn {
  const elite = k.endsWith('*');
  const kind = KIND[k.replace('*', '')];
  // an added spawn stands beside the wave's first one, on the fight's floor
  const p: Vec3Tuple = base === first && i > 0 ? beside(f, first.p as Vec3Tuple, i) : base.p;
  const out: EnemySpawn = { ...base, kind, p, elite: elite || undefined };
  if (!elite) delete out.elite;
  // a Mason never stands asleep as a statue at a spot made for a smaller one: it arrives with its wave
  if (kind === 'mason') delete out.asleep;
  return out;
}

export function mixFight(f: FightDef): FightDef {
  const mix = ENCOUNTER_MIX[f.id];
  if (!mix) return f;
  return {
    ...f,
    waves: f.waves.map((w, wi) => {
      const kinds = mix[wi];
      if (!kinds || !w.spawns.length) return w;
      const first = w.spawns[0];
      const spawns = kinds.map((k, i) => respawn(f, w.spawns[i] ?? first, k, i, first));
      return { ...w, spawns };
    }),
  };
}

/** The encounter pass over one built zone. */
export function mixEncounters(d: LevelData): LevelData {
  const fights = d.campaign?.fights;
  if (!fights?.some((f) => ENCOUNTER_MIX[f.id])) return d;
  return { ...d, campaign: { ...d.campaign!, fights: fights.map(mixFight) } };
}
