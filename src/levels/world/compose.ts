/**
 * The world composer: dresses a course as a journey through distinct places.
 *
 * It runs after a course is built and its turns are applied, from the course's reference line
 * (its recorded slots), and adds only decoration and non-colliding destructible props. Nothing it
 * adds can block or carry the player, so the course plays exactly as authored: reference times,
 * medals, ghosts and slot files are untouched.
 *
 * Walking the line, it lays out:
 *  1. stretches: one district per stretch, from the level's weighted mix, never the same district
 *     twice running and penalising recently used ones and repeated pairs (VarietyPool), each
 *     stretch its own length, and a threshold gate where one district gives way to the next;
 *  2. structures along each stretch at a density that swells and thins along the course (a seeded
 *     rhythm), on the sides the district uses, each picked from the district's kit with the same
 *     no-repeat rules, built with per-structure dimensions so no two read alike;
 *  3. one feature per stretch over or across the line (a bridge, a gantry, an arch, a halo);
 *  4. landmarks: the level's monuments, spread along the course, no repeats within it;
 *  5. destructible set pieces (a domino hall, a glass corridor, a smash gauntlet, a crate fort) on
 *     the straights, and prop groups between them chosen by district and level.
 *
 * Deterministic: the same course, slots and seed give the same world. No Math.random.
 */
import { makeRng } from '../../core/math';
import type { Slot } from '../../evolution/slots';
import type { BreakableDef, DecorDef, LevelData } from '../types';
import { DISTRICTS, threshold, type DistrictId } from './districts';
import { Dresser } from './dresser';
import { DISTRICT_PROPS, identityFor, type Identity } from './identity';
import { LANDMARKS, type LandmarkId } from './landmarks';
import { rhythm, range, VarietyPool, type Rng } from './pool';
import { ARCHETYPES, Placer, placeArchetype, type Archetype, type PropGroup, type PropId } from './props';
import { keepOutFor, Line } from './space';

export type SetPieceId = 'dominoHall' | 'glassCorridor' | 'smashGauntlet' | 'crateFort';
export const SET_PIECE_IDS: readonly SetPieceId[] = [
  'dominoHall',
  'glassCorridor',
  'smashGauntlet',
  'crateFort',
];

export interface Stretch {
  district: DistrictId;
  d0: number;
  d1: number;
  /** Structures kept in it. */
  structures: number;
  /** Density it was dressed at (structures per 10 m). */
  density: number;
}

export interface WorldPlan {
  levelId: string;
  motif: string;
  stretches: Stretch[];
  landmarks: { id: LandmarkId; d: number }[];
  setPieces: { id: SetPieceId; d: number }[];
  /** Destructible groups (indices into the course's breakables). */
  groups: PropGroup[];
  stats: {
    decor: number;
    structures: number;
    rejected: number;
    moving: number;
    props: number;
    lineLength: number;
    refused: Record<string, number>;
  };
}

/** A course with its composed world attached. */
export type ComposedLevel = LevelData & { world?: WorldPlan };

export function worldOf(data: LevelData): WorldPlan | undefined {
  return (data as ComposedLevel).world;
}

const seedOf = (levelId: string, seed: number) => {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < levelId.length; i++) h = Math.imul(h ^ levelId.charCodeAt(i), 16777619);
  return (h ^ 0x9e3779b9) >>> 0;
};

const entries = <K extends string>(w: Partial<Record<K, number>>) =>
  (Object.entries(w) as [K, number][]).filter(([, v]) => v > 0).map(([value, weight]) => ({ value, weight }));

/**
 * Compose the world for a course. Returns a new LevelData (the input is not changed) with extra
 * decoration and destructible props, and the plan under `world`.
 */
export function composeWorld(
  data: LevelData,
  slots: readonly Slot[],
  levelId: string,
  seed: number,
): ComposedLevel {
  // hand-authored courses (the Training gym) stay as they are
  if (!slots.length || data.evoItems) return data;
  const id = identityFor(levelId);
  const rng = makeRng(seedOf(levelId, seed));
  const line = new Line(slots);
  if (line.length < 100) return data;
  const keep = keepOutFor(data, slots);
  const decor: DecorDef[] = [];
  const dr = new Dresser(keep, decor);
  const placer = new Placer(data, line);
  const props: BreakableDef[] = [];
  const groups: PropGroup[] = [];
  const base = data.breakables.length;
  const plan: WorldPlan = {
    levelId,
    motif: id.motif,
    stretches: [],
    landmarks: [],
    setPieces: [],
    groups,
    stats: {
      decor: 0,
      structures: 0,
      rejected: 0,
      moving: 0,
      props: 0,
      lineLength: line.length,
      refused: placer.refused,
    },
  };

  layStretches(plan, id, line, dr, rng);
  layLandmarks(plan, id, line, dr, rng);

  // ----- destructibles --------------------------------------------------------------------------
  const addGroup = (
    a: Archetype,
    pid: PropId,
    fr: ReturnType<Line['at']>,
    side: number,
    setPiece?: string,
  ) => {
    if (!fr) return false;
    const n = groups.length;
    const defs = placeArchetype(placer, line, a, fr, side, rng, `wv-${pid}-${n}`);
    if (!defs) return false;
    const first = base + props.length;
    props.push(...defs);
    groups.push({
      id: `wv-${n}`,
      archetype: pid,
      behaviour: a.behaviour,
      members: defs.map((_, i) => first + i),
      dir: [fr.f[0], fr.f[2]],
      setPiece,
    });
    return true;
  };
  const districtAt = (d: number): DistrictId =>
    (plan.stretches.find((s) => d >= s.d0 && d < s.d1) ?? plan.stretches[plan.stretches.length - 1]).district;

  // set pieces first: they need the long straights
  const nSet = Math.max(1, Math.round((line.length / 1000) * id.setPiecesPerKm));
  const setPool = new VarietyPool(
    SET_PIECE_IDS.map((value) => ({ value, weight: 1 })),
    rng,
    { memory: 3 },
  );
  const reserved: [number, number][] = [];
  // every straight long enough for a set piece, then the ones nearest evenly spread targets
  const straights: number[] = [];
  for (let d = 40; d < line.length - 60; d += 6) if (line.straight(d, d + 30, 0.85)) straights.push(d);
  for (let k = 0; k < nSet && straights.length; k++) {
    const target = ((k + 0.5) / nSet) * line.length;
    const kind = setPool.pick();
    if (!kind) break;
    const cands = straights
      .filter((d) => !reserved.some(([a, b]) => d + 34 > a && d < b))
      .sort((a, b) => Math.abs(a - target) - Math.abs(b - target))
      .slice(0, 14);
    for (const d of cands)
      if (layPiece(kind, d)) {
        plan.setPieces.push({ id: kind, d: Math.round(d) });
        reserved.push([d - 12, d + 44]);
        break;
      }
  }
  function layPiece(kind: SetPieceId, d: number): boolean {
    const before = groups.length;
    const sp = `${kind}-${plan.setPieces.length}`;
    const side = rng() < 0.5 ? 1 : -1;
    if (kind === 'dominoHall') {
      // a long colonnade beside the line: hit the first column and they go over ahead of you
      const n = 7 + Math.floor(rng() * 3);
      const kindOf = rng() < 0.6 ? 'column' : 'pillar';
      const a: Archetype = {
        behaviour: 'topple',
        minMembers: 5,
        lat: kindOf === 'column' ? [1.6, 1.75] : [1.8, 1.9],
        members: () =>
          Array.from({ length: n }, (_, i) => ({
            kind: kindOf,
            out: 0,
            along: i * (kindOf === 'column' ? 2.6 : 3),
            up: 0,
            grounded: true,
            scale: kindOf === 'pillar' ? 0.8 : 1,
          })),
      };
      addGroup(a, kindOf === 'column' ? 'colonnade' : 'pillarRow', line.at(d), side, sp);
    } else if (kind === 'glassCorridor') {
      // hanging glass down both sides: the break runs along the row you hit
      for (const s of [side, -side])
        addGroup(longRow('glassRow', 5), 'glassRow', line.at(d + (s === side ? 0 : 4)), s, sp);
    } else if (kind === 'smashGauntlet') {
      // a run of clutter alternating sides: something to smash every few metres
      const pool = [
        'crateStack',
        'cratePile',
        'barricade',
        'signRow',
        'pylonCluster',
        'containerStack',
      ] as PropId[];
      let s = side;
      for (let z = 0; z < 30; z += 5.5) {
        const pid = pool[Math.floor(rng() * pool.length)];
        addGroup(ARCHETYPES[pid], pid, line.at(d + z), s, sp);
        s = -s;
      }
    } else {
      // a fort of crates and containers either side of the line
      for (const [dz, pid] of [
        [0, 'crateStack'],
        [6, 'containerStack'],
        [12, 'cratePile'],
        [18, 'crateStack'],
      ] as [number, PropId][]) {
        addGroup(ARCHETYPES[pid], pid, line.at(d + dz), side, sp);
        addGroup(ARCHETYPES[pid], pid, line.at(d + dz + 3), -side, sp);
      }
    }
    if (groups.length - before >= 2 || (kind === 'dominoHall' && groups.length > before)) return true;
    // not enough of it fitted: take it back out
    const drop = groups.splice(before);
    const firstIdx = drop.length ? drop[0].members[0] - base : props.length;
    props.length = firstIdx;
    return false;
  }

  // prop groups along the rest of the line, by district and level
  const propPool = new VarietyPool(entries(id.props) as { value: PropId; weight: number }[], rng, {
    memory: 4,
    recentPenalty: 0.3,
  });
  let lastSide = 1;
  for (let d = 30 + rng() * 20; d < line.length - 30;) {
    let step = id.propEvery * range(rng, 0.65, 1.35);
    if (reserved.some(([a, b]) => d > a && d < b)) {
      d += step;
      continue;
    }
    const dist = districtAt(d);
    const pref = DISTRICT_PROPS[dist];
    const pid = propPool.pick(undefined, (v) => 0.35 + (pref[v] ?? 0));
    if (!pid) {
      d += step;
      continue;
    }
    let ok = false;
    for (const off of [0, 4, 8, 12, 16, -4, -8, 20]) {
      const s = rng() < 0.65 ? -lastSide : lastSide;
      for (const side of [s, -s]) {
        if (addGroup(ARCHETYPES[pid], pid, line.at(d + off), side)) {
          lastSide = side;
          ok = true;
          break;
        }
      }
      if (ok) break;
    }
    // nothing fitted here: try again a little further on rather than a whole step
    if (!ok) step = 12;
    d += step;
  }

  plan.stats.decor = decor.length;
  plan.stats.structures = dr.stats.structures;
  plan.stats.rejected = dr.stats.rejected;
  plan.stats.moving = dr.stats.moving;
  plan.stats.props = props.length;
  return {
    ...data,
    decor: [...data.decor, ...decor],
    breakables: [...data.breakables, ...props],
    world: plan,
  };
}

/** A row archetype with exactly `n` members. */
function longRow(pid: 'glassRow', n: number): Archetype {
  const a = ARCHETYPES[pid];
  return {
    behaviour: a.behaviour,
    lat: a.lat,
    minMembers: 3,
    members: (rng) => {
      const one = a.members(rng)[0];
      return Array.from({ length: n }, (_, i) => ({ ...one, along: i * 1.9 }));
    },
  };
}

function layStretches(plan: WorldPlan, id: Identity, line: Line, dr: Dresser, rng: Rng) {
  const pool = new VarietyPool(entries(id.districts) as { value: DistrictId; weight: number }[], rng, {
    memory: 3,
    recentPenalty: 0.3,
    pairPenalty: 0.35,
  });
  const swell = rhythm(Math.floor(rng() * 1e6), id.rhythm);
  const kitPools = new Map<DistrictId, VarietyPool<number>>();
  let d = 0;
  let prev: DistrictId | null = null;
  while (d < line.length) {
    const did = pool.pick()!;
    const dist = DISTRICTS[did];
    const len = range(rng, dist.span[0], dist.span[1]);
    const d1 = Math.min(line.length, d + len);
    const st: Stretch = { district: did, d0: d, d1, structures: 0, density: 0 };
    const before = dr.stats.structures;
    // the transition: a gate in the arriving district's tones
    if (prev)
      for (const dd of [d, d + 6, d + 12, d - 6]) {
        const fr = line.at(dd);
        if (fr && threshold(dr, fr, rng, dist)) break;
      }
    // its feature, somewhere in the middle
    if (dist.feature)
      for (const t of [0.5, 0.35, 0.65, 0.25, 0.75]) {
        const fr = line.at(d + (d1 - d) * t);
        if (fr && dist.feature(dr, fr, rng, 1, 0)) break;
      }
    // the structures, at a density that swells and thins along the course
    let kp = kitPools.get(did);
    if (!kp) {
      kp = new VarietyPool(
        dist.kit.map((k, i) => ({ value: i, weight: k.weight })),
        rng,
        { memory: 2, recentPenalty: 0.5, pairPenalty: 0.6 },
      );
      kitPools.set(did, kp);
    }
    const oneSide = rng() < 0.5 ? 1 : -1;
    let run = 0,
      lastSide = 0;
    let z = d + range(rng, 2, 8);
    let densSum = 0,
      densN = 0;
    while (z < d1) {
      const density = range(rng, dist.density[0], dist.density[1]) * id.density * (0.45 + 1.1 * swell(z));
      densSum += density;
      densN++;
      const fr = line.at(z);
      if (fr) {
        let sides: number[];
        if (dist.sides === 'pair') sides = [1, -1];
        else if (dist.sides === 'one') sides = [rng() < 0.85 ? oneSide : -oneSide];
        else {
          let s = rng() < 0.5 ? 1 : -1;
          if (s === lastSide && run >= 2) s = -s;
          run = s === lastSide ? run + 1 : 1;
          lastSide = s;
          sides = [s];
        }
        for (const side of sides) {
          const k = dist.kit[kp.pick()!];
          const lat = range(rng, k.lat[0], k.lat[1]);
          if (!k.build(dr, fr, rng, side, lat)) k.build(dr, fr, rng, side, lat * 1.5 + 4);
        }
      }
      z += (10 / Math.max(0.15, density)) * (dist.sides === 'pair' ? 1.6 : 1) * range(rng, 0.7, 1.3);
    }
    st.structures = dr.stats.structures - before;
    st.density = densN ? Math.round((densSum / densN) * 100) / 100 : 0;
    plan.stretches.push(st);
    prev = did;
    d = d1;
  }
}

function layLandmarks(plan: WorldPlan, id: Identity, line: Line, dr: Dresser, rng: Rng) {
  const n = Math.max(2, Math.round((line.length / 1000) * id.landmarksPerKm));
  const pool = new VarietyPool(
    (entries(id.landmarks) as { value: LandmarkId; weight: number }[]).map((e) => ({ ...e, minGap: 99 })),
    rng,
  );
  for (let k = 0; k < n; k++) {
    const target = ((k + 0.3 + rng() * 0.4) / n) * line.length;
    const lid = pool.pick();
    if (!lid) break;
    const lm = LANDMARKS[lid];
    let placed = false;
    for (let tries = 0; tries < 12 && !placed; tries++) {
      const d = target + (tries % 2 ? -1 : 1) * Math.ceil(tries / 2) * 18;
      const fr = line.at(d);
      if (!fr) continue;
      for (const side of rng() < 0.5 ? [1, -1] : [-1, 1])
        if (lm.build(dr, fr, rng, side)) {
          plan.landmarks.push({ id: lid, d: Math.round(d) });
          placed = true;
          break;
        }
    }
  }
}
