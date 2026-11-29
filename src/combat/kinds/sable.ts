/**
 * Sable (docs/campaign/01 and 07): a Shiftrunner of the Still, the only one who can keep pace with
 * Kite. A mini-boss in 1-7, back in 4-9 and (as the Curator's echo) in 5-8/5-9. Her fights end by
 * story, not by a kill. One kind, two parts (`EnemySpawn.role`):
 *
 *  'chase'  She runs her line (`EnemySpawn.line`, see combat/bosses/chaseLine) ahead of the runner,
 *           as fast as a runner: she keeps a lead, eases off when left far behind (never stopping),
 *           and fires the level events on her line (bridges she cuts, things she drops behind her).
 *           The chase meter: fall more than `max` metres behind for a second and the section
 *           restarts (the runner goes back to their checkpoint; she starts again ahead of it). At the
 *           end of her line she waits, then shifts away: an escape, not a defeat (spawn it with
 *           `tally: false`). If the runner was never more than 20 m behind, she fires
 *           `done:<fight>-close` (a level's custom goal of that id is the "stay close" objective).
 *           She cannot be fought while she runs (`passive`).
 *  'duel'   A blade duel built on clear tells, all read from her stance: a dash-cut (lane), a
 *           three-cut flurry (close arcs, the last heavy), a leaping cut (heavy; jump aside), and from
 *           three-quarters health a low sliding kick (jump it). She parries light cuts from the front
 *           while she stands guard (strike her as she recovers, from the side, or with a heavy cut),
 *           answers two parries in a row with a quick riposte, and now and then dashes aside from a
 *           swing as a runner would. At half health she yields and leaves (the fight is cleared).
 *           A lost attempt after three-quarters starts again from there (fight memory 'sable.phase').
 *
 * Deterministic: seeded choices only (`e.rng`).
 */
import type { BossState, Difficulty } from '../../campaign/contract';
import { clamp, type V3 } from '../../core/math';
import { ChaseLine } from '../bosses/chaseLine';
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import { newBlow, type AttackDef, type EnemyKindDef } from '../types';

// ----- the chase ----------------------------------------------------------------------------------
interface ChaseTune {
  /** Her speed when far behind her and when close (m/s), and the gaps those apply at (m). */
  vmin: number;
  vmax: number;
  near: number;
  far: number;
  /** The meter: metres behind that restarts the section (after `grace` seconds over it). */
  max: number;
  grace: number;
}
export const CHASE: Record<Difficulty, ChaseTune> = {
  story: { vmin: 7, vmax: 10.4, near: 12, far: 28, max: 56, grace: 1.6 },
  standard: { vmin: 8.2, vmax: 11.6, near: 10, far: 25, max: 46, grace: 1.1 },
  hard: { vmin: 9, vmax: 12.3, near: 9, far: 22, max: 36, grace: 0.8 },
};
/** The "stay close" objective's distance (docs/campaign/03, 1-7). */
export const CLOSE = 20;
/** She waits at the start of her line until the runner is this near (or this long has passed). */
const START_GAP = 18;
const START_WAIT = 6;
/** At the end of her line she leaves once the runner is this near (or after this long). */
const END_NEAR = 15;
const END_WAIT = 7;
const PAUSE = 1.6;

// ----- the duel -----------------------------------------------------------------------------------
/** Health at which she yields (a fraction of her full health). */
export const YIELD_AT = 0.5;
/** Duel distances: the ring she circles at, and where each attack is chosen. */
const RING = 3.7;
/** Half-angle of the arc in front of her that her blade covers when she is on guard. */
export const GUARD_ARC = 0.95;
/**
 * On guard: in her stance and through her wind-ups (the tell is the stance shifting). Her openings
 * are the recovery after each move, and a stagger.
 */
export const onGuard = (e: Enemy) => e.phase === 'pursue' || e.phase === 'circle' || e.phase === 'windup';
/** Blows she takes in one opening before she is out of it (difficulty). */
const OPENING: Record<Difficulty, number> = { story: 3, standard: 2, hard: 1 };
const DODGE: Record<Difficulty, number> = { story: 0.08, standard: 0.28, hard: 0.38 };

const melee = (id: string, o: Partial<AttackDef>): AttackDef => ({
  id,
  token: 'melee',
  tell: 0.5,
  track: 0.7,
  active: 0.2,
  recover: 0.8,
  cooldown: 1.6,
  heavy: false,
  dash: 0,
  reach: 1,
  arc: 1,
  high: 1.8,
  knock: 4,
  lift: 0,
  ...o,
});
// the dash-cut: she sinks into her stance, blade back along her line, and goes through
const dash = melee('dash', {
  tell: 0.56,
  track: 0.82,
  active: 0.24,
  dash: 24,
  reach: 1.1,
  arc: 0.9,
  high: 1.3,
  recover: 0.9,
  cooldown: 1.3,
  knock: 5,
  home: 0.9,
  turnBoost: 1.3,
});
// three cuts: two light, the third heavy and wider
const flurry = melee('flurry', {
  tell: 0.46,
  active: 0.16,
  dash: 5,
  reach: 1.6,
  arc: 1.1,
  recover: 0.1,
  cooldown: 1.8,
  knock: 3,
  track: 0.85,
});
const flurry2 = melee('flurry2', {
  tell: 0.4,
  active: 0.16,
  dash: 5,
  reach: 1.6,
  arc: 1.1,
  recover: 0.1,
  cooldown: 1.8,
  knock: 3,
  track: 0.85,
});
const flurry3 = melee('flurry3', {
  tell: 0.5,
  active: 0.2,
  dash: 6,
  reach: 1.8,
  arc: 1.3,
  recover: 1.05,
  cooldown: 1.8,
  heavy: true,
  knock: 7,
  track: 0.85,
});
// a leap: she crouches, springs and comes down blade first where the runner stood
const leap = melee('leap', {
  tell: 0.76,
  track: 0.72,
  active: 0.5,
  dash: 14,
  reach: 1.1,
  arc: 1.4,
  high: 2.8,
  recover: 1.25,
  cooldown: 2.4,
  heavy: true,
  knock: 8,
  lift: 4,
  home: 0.3,
});
// from three-quarters health: a low sliding kick (a jump clears it)
const sweep = melee('sweep', {
  tell: 0.5,
  active: 0.4,
  dash: 14,
  reach: 0.5,
  arc: 1.0,
  high: 0.75,
  recover: 0.95,
  cooldown: 1.8,
  knock: 4,
  track: 0.8,
});
// the answer to two parries in a row
const riposte = melee('riposte', {
  // (fast and wide: a blade that keeps hammering on her guard is answered, and that is the lesson)
  tell: 0.4,
  track: 0.9,
  active: 0.16,
  dash: 9,
  reach: 1.7,
  arc: 1.5,
  high: 2.1,
  recover: 0.75,
  cooldown: 1.2,
  knock: 4,
  home: 1.5,
});
// on hard the answer to a parry is the heavy one: the same move, the blade driven through
const counter: AttackDef = { ...riposte, id: 'counter', heavy: true, knock: 7 };

// ----- per-enemy state ------------------------------------------------------------------------------
type Mode = 'wait' | 'run' | 'pause' | 'end' | 'leaving' | 'intro' | 'fight' | 'yield' | 'gone';

interface SableState {
  role: 'chase' | 'duel';
  mode: Mode;
  modeT: number;
  line: ChaseLine | null;
  /** Her distance along the line, her speed, the runner's distance along it. */
  s: number;
  v: number;
  ks: number;
  /** Seconds the meter has been past its limit. */
  over: number;
  /** Points whose 'fire:' tags have fired, and the last point she paused at. */
  fired: Set<number>;
  paused: number;
  /** What her body is doing, for her view: 'run', 'jump', 'wall', 'slide', 'cut', 'stand'. */
  act: string;
  /** Where she leaves to (duel), and from. */
  from: V3;
  to: V3;
  finishing: boolean;
  /** Obstacles she drops behind her (a chase): where each lands, its size, and when it does. */
  drops: { x: number; y: number; z: number; w: number; h: number; d: number; at: number; handle: number }[];
  nextDrop: number;
  /** Blows that landed in the current opening, when it began, and a back-dash owed. */
  openHits: number;
  openT: number;
  escape: boolean;
  readonly boss: { -readonly [K in keyof BossState]: BossState[K] };
}

const states = new WeakMap<Enemy, SableState>();
/** For tests, the autopilot and her view: Sable's script state. */
export function sableState(e: Enemy) {
  return states.get(e) ?? null;
}

const _v: V3 = { x: 0, y: 0, z: 0 };
const _w: V3 = { x: 0, y: 0, z: 0 };

export const sable: EnemyKindDef = {
  kind: 'sable',
  health: 24,
  eliteHealth: 30,
  radius: 0.4,
  height: 1.8,
  hitY: 1.0,
  hitR: 0.7,
  mover: 'ground',
  walk: 4.8,
  run: 8.6,
  accel: 42,
  turn: 10,
  sight: 30,
  fov: Math.PI,
  hearing: 20,
  alertTime: 2.6,
  wakeTime: 0.9,
  spawnTime: 0.6,
  poise: 4.5,
  staggerTime: 0.3,
  heavyStagger: 0.45,
  mass: 1,
  attacks: { dash, flurry, flurry2, flurry3, leap, sweep, riposte, counter },

  onSpawn(e, w) {
    const role = e.spawn.role === 'chase' ? 'chase' : 'duel';
    const st: SableState = {
      role,
      mode: role === 'chase' ? 'wait' : 'intro',
      modeT: 0,
      line: null,
      s: 0,
      v: 0,
      ks: 0,
      over: 0,
      fired: new Set(),
      paused: -1,
      act: 'stand',
      from: { x: 0, y: 0, z: 0 },
      to: { x: 0, y: 0, z: 0 },
      finishing: false,
      drops: [],
      nextDrop: 0,
      openHits: 0,
      openT: -9,
      escape: false,
      boss: {
        name: 'Sable',
        mode: role === 'chase' ? 'chase' : 'intro',
        modeT: 0,
        phase: 0,
        phases: role === 'chase' ? 1 : 2,
        progress: 0,
        total: 0,
        next: '',
        targets: [],
        chase: null,
      },
    };
    states.set(e, st);
    e.boss = st.boss;
    if (role === 'chase') {
      const all = e.spawn.line ?? [[e.pos.x, e.pos.y, e.pos.z]];
      // points tagged 'obstacle:w:h:d' are not her path: they are where what she drops lands
      const raw = all.filter((p) => !p[3]?.startsWith('obstacle'));
      for (const p of all)
        if (p[3]?.startsWith('obstacle')) {
          const [w0, h0, d0] = p[3].split(':').slice(1).map(Number);
          st.drops.push({
            x: p[0],
            y: p[1],
            z: p[2],
            w: w0 || 3,
            h: h0 || 1.1,
            d: d0 || 1.2,
            at: -1,
            handle: -1,
          });
        }
      // a restart takes away what an earlier attempt dropped
      clearDrops(w, e.owner.id);
      const line = (st.line = new ChaseLine(raw));
      // a restart: she begins a little way ahead of the checkpoint the runner is coming back to
      const sim = w.sim;
      if (sim.checkpoint > 0) {
        const cp = sim.data.checkpoints[sim.checkpoint];
        const ks = line.project(cp.p[0], cp.p[1], cp.p[2], 0, 0, line.length);
        st.ks = ks;
        const next = line.pts.find((p) => p.s >= ks + 12) ?? line.pts[line.pts.length - 1];
        st.s = next.s;
        for (const p of line.pts) if (p.s <= st.s) st.fired.add(line.pts.indexOf(p));
      }
      line.at(st.s, _v);
      e.pos.x = e.prevPos.x = _v.x;
      e.pos.y = e.prevPos.y = _v.y;
      e.pos.z = e.prevPos.z = _v.z;
      e.perched = true;
      st.boss.chase = { gap: 0, max: CHASE[w.difficulty].max, warn: 0 };
      st.boss.next = 'Keep her in sight';
    } else {
      // a duel already past three-quarters starts there again
      if ((e.owner.memory.get('sable.phase') ?? 0) >= 1) e.health = Math.ceil(e.maxHealth * 0.75);
      st.boss.next = 'Read her stance; strike as she recovers';
    }
  },

  passive(e) {
    const st = states.get(e);
    return (
      !st ||
      st.role === 'chase' ||
      st.mode === 'intro' ||
      st.mode === 'yield' ||
      st.mode === 'leaving' ||
      st.mode === 'gone'
    );
  },

  // (no shield: her guard is her blade, and her own resolve parries with it; see `onGuard`)
  guardUp() {
    return false;
  },

  think(e, w, dt) {
    const st = states.get(e);
    if (!st || st.role === 'chase' || st.mode !== 'fight') return;
    duelThink(e, st, w, dt);
  },

  after(e, w, a) {
    const st = states.get(e);
    if (!st || st.role === 'chase' || st.mode !== 'fight') return '';
    if (a.id === 'flurry') return 'flurry2';
    // on hard a dash-cut that misses turns straight into a second one
    if (a.id === 'dash' && w.difficulty === 'hard' && !e.hitDone && e.n0 === 0 && e.rng() < 0.5) {
      e.n0 = -1;
      return 'dash';
    }
    if (a.id === 'flurry2') return 'flurry3';
    // on hard a riposte that is avoided runs on into the flurry (its own tell first)
    if (a.id === 'counter' && !e.hitDone && e.owner.reach && e.rng() < 0.6) {
      const d = Math.hypot(w.player.pos.x - e.pos.x, w.player.pos.z - e.pos.z);
      if (d < 3) return 'flurry';
    }
    // from three-quarters health a dash-cut runs straight into the flurry when it lands close
    if (
      a.id === 'dash' &&
      (e.boss!.phase >= 1 || w.difficulty === 'hard') &&
      e.owner.reach &&
      e.rng() < (w.difficulty === 'hard' ? 0.8 : 0.4)
    ) {
      const d = Math.hypot(w.player.pos.x - e.pos.x, w.player.pos.z - e.pos.z);
      if (d < 2.6) return 'flurry';
    }
    return '';
  },

  resolve(e, b, r, w) {
    const st = states.get(e);
    if (!st) return;
    if (st.finishing) {
      r.damage = e.health;
      r.blocked = false;
      return;
    }
    if (st.role === 'chase' || st.mode !== 'fight') {
      // a runner who catches her mid-chase is turned aside; once she yields it is over
      r.damage = 0;
      r.blocked = true;
      return;
    }
    // her guard is a parry, not a shield: a blow from in front, however heavy, meets her blade
    if (!r.blocked && onGuard(e) && w.frontal(e, b.fx, b.fz, GUARD_ARC)) {
      r.blocked = true;
      r.damage = 0;
    }
    if (r.blocked) {
      // a parry: two in a row and she answers at once
      e.n0++;
      // (on hard a single parried blow is answered)
      if (e.n0 >= (w.difficulty === 'hard' ? 1 : 2)) {
        e.attackCd = 0;
        e.t0 = 1;
      }
      return;
    }
    if (r.damage > 0) {
      e.n0 = 0;
      // an opening lasts two blows: then she is out of it, back on guard
      const now = w.time;
      if (now - st.openT > 1.3) {
        st.openT = now;
        st.openHits = 0;
      }
      if (++st.openHits >= OPENING[w.difficulty]) st.escape = true;
    }
    const floor = Math.ceil(e.maxHealth * YIELD_AT);
    if (e.health - r.damage <= floor) {
      r.damage = Math.max(0, e.health - floor);
      startYield(e, st, w);
    } else if (e.health - r.damage <= e.maxHealth * 0.75 && st.boss.phase === 0) {
      st.boss.phase = 1;
      e.owner.memory.set('sable.phase', 1);
      w.sim.fire(`boss:${e.owner.id}:phase2`);
    }
  },

  onTick(e, w, dt) {
    const st = states.get(e);
    if (!st) return;
    st.modeT += dt;
    if (st.role === 'chase') tickChase(e, st, w, dt);
    else tickDuel(e, st, w, dt);
    publish(e, st);
  },
};

// ----- the chase ---------------------------------------------------------------------------------
function setMode(st: SableState, m: Mode) {
  st.mode = m;
  st.modeT = 0;
}

function tickChase(e: Enemy, st: SableState, w: CombatSim, dt: number) {
  const line = st.line!;
  const tune = CHASE[w.difficulty];
  const pl = w.player,
    sim = w.sim;
  // the runner's place along her line
  if (!sim.dead) st.ks = line.project(pl.pos.x, pl.pos.y, pl.pos.z, st.ks, 25, 60);
  // metres behind her along her line (a runner not yet on it: how far they are from its start too)
  let gap = st.s - st.ks;
  if (st.ks < 0.5) {
    const p0 = line.pts[0];
    gap += Math.hypot(pl.pos.x - p0.x, pl.pos.y - p0.y, pl.pos.z - p0.z);
  }
  const f = e.owner;
  e.perched = true;
  e.vel.x = e.vel.y = e.vel.z = 0;
  e.wish(0, 0);
  // the framework holds still: her line is all she does
  if (e.phase !== 'recover') w.setPhase(e, 'recover', 1e9);
  switch (st.mode) {
    case 'wait': {
      st.act = 'stand';
      faceRunner(e, w, dt);
      const near = Math.hypot(pl.pos.x - e.pos.x, pl.pos.y - e.pos.y, pl.pos.z - e.pos.z);
      const ready = !sim.dead && (near < START_GAP || (st.modeT > START_WAIT && near < 45));
      if (ready) {
        setMode(st, 'run');
        if (f.state === 'idle') f.start();
        sim.fire(`boss:${f.id}:run`);
      }
      break;
    }
    case 'run':
    case 'pause': {
      if (st.mode === 'pause') {
        st.act = 'cut';
        faceRunner(e, w, dt);
        if (st.modeT >= PAUSE) setMode(st, 'run');
        break;
      }
      // the rubber band: she presses on when the runner is close, eases off when far
      const k = clamp((gap - tune.near) / (tune.far - tune.near), 0, 1);
      const target = tune.vmax + (tune.vmin - tune.vmax) * k;
      st.v += clamp(target - st.v, -8 * dt, 6 * dt);
      const before = st.s;
      st.s = Math.min(line.length, st.s + st.v * dt);
      // what she passes: events, pauses
      const i0 = line.segment(before),
        i1 = line.segment(st.s);
      for (let i = i0; i <= i1 + 1 && i < line.pts.length; i++) {
        const p = line.pts[i];
        if (p.s > st.s || st.fired.has(i)) continue;
        st.fired.add(i);
        for (const t of p.tags) if (t.startsWith('fire:')) sim.fire(t.slice(5));
        // she knocks something down behind her: it lands a moment later where its point says
        if (p.tags.includes('drop') && st.nextDrop < st.drops.length) {
          st.drops[st.nextDrop++].at = w.time + DROP_FALL;
          sim.fire(`boss:${f.id}:drop`);
        }
        // (a runner right on her heels gets no pause: she never lets them by)
        if (p.tags.includes('wait') && st.paused !== i && gap > 7) {
          st.paused = i;
          st.s = p.s;
          setMode(st, 'pause');
        }
      }
      const seg = line.segment(st.s);
      st.act = line.has(seg, 'j')
        ? 'jump'
        : line.has(seg, 'w')
          ? 'wall'
          : line.has(seg, 's')
            ? 'slide'
            : 'run';
      if (st.s >= line.length - 1e-6) {
        setMode(st, 'end');
        st.act = 'stand';
      }
      break;
    }
    case 'end': {
      st.act = 'stand';
      faceRunner(e, w, dt);
      const d = Math.hypot(pl.pos.x - e.pos.x, pl.pos.y - e.pos.y, pl.pos.z - e.pos.z);
      if ((!sim.dead && d < END_NEAR) || st.modeT > END_WAIT) {
        setMode(st, 'leaving');
        sim.fire(`boss:${f.id}:shift`);
      }
      break;
    }
    case 'leaving': {
      st.act = 'shift';
      if (st.modeT >= 0.7) {
        // gone through: the runner is told how close they kept
        const worst = f.memory.get('sable.gapMax') ?? 0;
        if (worst <= CLOSE) sim.fire(`done:${f.id}-close`);
        finish(e, st, w);
      }
      break;
    }
    default:
  }
  // where she is now, and which way she faces (along her line, or toward the runner)
  if (st.mode !== 'leaving') {
    line.at(st.s, _v);
    e.pos.x = _v.x;
    e.pos.y = _v.y;
    e.pos.z = _v.z;
    if (st.mode === 'run') {
      line.at(st.s + 1.5, _w);
      if (Math.hypot(_w.x - _v.x, _w.z - _v.z) > 0.05)
        e.turnTo(Math.atan2(-(_w.x - _v.x), -(_w.z - _v.z)), 12, dt);
    }
  }
  landDrops(st, w, f.id);
  // the meter (only once she is off: a runner still finding their feet is not judged)
  if (st.mode === 'run' || st.mode === 'pause' || st.mode === 'end') {
    if (!sim.dead) {
      const worst = Math.max(f.memory.get('sable.gapMax') ?? 0, gap);
      f.memory.set('sable.gapMax', worst);
    }
    st.over = gap > tune.max && !sim.dead ? st.over + dt : 0;
    if (st.over >= tune.grace) {
      st.over = 0;
      sim.fire(`boss:${f.id}:lost`);
      sim.kill('chase');
    }
  }
  const m = st.boss.chase as { gap: number; max: number; warn: number };
  m.gap = Math.max(0, gap);
  m.max = tune.max;
  m.warn = clamp((gap - tune.max * 0.65) / (tune.max * 0.35), 0, 1);
}

/** Seconds between her knocking an obstacle down and it landing (and becoming solid). */
export const DROP_FALL = 0.45;
const dropped = new WeakMap<CombatSim, Map<string, number[]>>();

/** What has landed becomes solid, unless the runner is standing where it lands (then it waits). */
function landDrops(st: SableState, w: CombatSim, fight: string) {
  for (const o of st.drops) {
    if (o.at < 0 || o.handle >= 0 || w.time < o.at) continue;
    const p = w.player.pos;
    const clear =
      Math.abs(p.x - o.x) > o.w / 2 + 0.5 ||
      Math.abs(p.z - o.z) > o.d / 2 + 0.5 ||
      p.y > o.y + o.h + 0.05 ||
      p.y + w.player.height < o.y;
    if (!clear) continue;
    o.handle = w.sim.physics.addBox(
      { x: o.x, y: o.y + o.h / 2, z: o.z },
      { x: o.w / 2, y: o.h / 2, z: o.d / 2 },
    );
    let map = dropped.get(w);
    if (!map) dropped.set(w, (map = new Map()));
    let list = map.get(fight);
    if (!list) map.set(fight, (list = []));
    list.push(o.handle);
  }
}

function clearDrops(w: CombatSim, fight: string) {
  const list = dropped.get(w)?.get(fight);
  if (!list) return;
  for (const h of list) w.sim.physics.removeBox(h);
  list.length = 0;
}

function faceRunner(e: Enemy, w: CombatSim, dt: number) {
  const p = w.player.pos;
  e.face(p.x, p.z, 8, dt);
}

/** She leaves: taken out of the fight (an escape for a chase, the duel's end for a duel). */
function finish(e: Enemy, st: SableState, w: CombatSim) {
  setMode(st, 'gone');
  st.finishing = true;
  const b = newBlow();
  b.by = 'body';
  b.damage = e.health;
  b.pierce = true;
  b.heavy = false;
  b.fx = e.pos.x;
  b.fy = e.pos.y;
  b.fz = e.pos.z + 1;
  b.dz = -1;
  w.strike(e, b);
}

// ----- the duel ---------------------------------------------------------------------------------
function tickDuel(e: Enemy, st: SableState, w: CombatSim, dt: number) {
  switch (st.mode) {
    case 'intro':
      st.act = 'stand';
      if (e.phase === 'pursue' || e.phase === 'circle') {
        setMode(st, 'fight');
        e.attackCd = 0.4;
      }
      break;
    case 'fight':
      if (e.t1 > 0) e.t1 -= dt;
      if (st.escape && e.phase !== 'windup' && e.phase !== 'attack') {
        // out of the opening: a dash back off the runner's blade, guard up, and she comes again
        st.escape = false;
        st.openHits = 0;
        const rp = w.player.pos;
        const dx = e.pos.x - rp.x,
          dz = e.pos.z - rp.z;
        const d = Math.hypot(dx, dz) || 1;
        e.kbx += (dx / d) * 11;
        e.kbz += (dz / d) * 11;
        w.dropToken(e);
        e.attack = '';
        w.setPhase(e, 'circle');
        e.attackCd = Math.min(e.attackCd, 0.55);
      }
      st.act =
        e.phase === 'windup' || e.phase === 'attack' ? 'attack' : e.phase === 'stagger' ? 'stagger' : 'guard';
      break;
    case 'yield': {
      // she staggers back, lowers her blade, says her piece
      st.act = 'yield';
      if (st.modeT < 0.6) {
        e.wish(-e.fx * 2.5, -e.fz * 2.5);
      } else e.wish(0, 0);
      faceRunner(e, w, dt);
      if (st.modeT >= 2.4) {
        setMode(st, 'leaving');
        st.from.x = e.pos.x;
        st.from.y = e.pos.y;
        st.from.z = e.pos.z;
        // up and away: to the point tagged 'exit' on her spawn's line, or straight up
        const ex = (e.spawn.line ?? []).find((p) => p[3] === 'exit');
        st.to.x = ex ? ex[0] : e.pos.x;
        st.to.y = ex ? ex[1] : e.pos.y + 12;
        st.to.z = ex ? ex[2] : e.pos.z;
        e.perched = true;
        w.sim.fire(`boss:${e.owner.id}:leave`);
      }
      break;
    }
    case 'leaving': {
      st.act = 'jump';
      const k = clamp(st.modeT / 1.3, 0, 1);
      e.perched = true;
      e.vel.x = e.vel.z = 0;
      e.wish(0, 0);
      e.pos.x = st.from.x + (st.to.x - st.from.x) * k;
      e.pos.z = st.from.z + (st.to.z - st.from.z) * k;
      e.pos.y = st.from.y + (st.to.y - st.from.y) * k + 4 * 3 * k * (1 - k);
      if (Math.hypot(st.to.x - st.from.x, st.to.z - st.from.z) > 0.1)
        e.turnTo(Math.atan2(-(st.to.x - st.from.x), -(st.to.z - st.from.z)), 10, dt);
      if (k >= 1) finish(e, st, w);
      break;
    }
    default:
  }
}

function startYield(e: Enemy, st: SableState, w: CombatSim) {
  setMode(st, 'yield');
  w.dropToken(e);
  e.attack = '';
  e.hitDone = true;
  w.setPhase(e, 'recover', 99);
  st.boss.progress = 1;
  w.sim.fire(`boss:${e.owner.id}:yield`);
}

function duelThink(e: Enemy, st: SableState, w: CombatSim, dt: number) {
  const f = e.owner,
    def = e.def;
  const pl = w.player,
    rp = pl.pos;
  const dx = f.goalX - e.pos.x,
    dz = f.goalZ - e.pos.z;
  const d = Math.hypot(dx, dz);
  const pd = Math.hypot(rp.x - e.pos.x, rp.z - e.pos.z);
  const phase = st.boss.phase;

  // a swing coming at her from close by: now and then she dashes aside, as a runner would
  if (w.sim.sword.attacking && pd < 3.2 && e.t1 <= 0 && pd > 0.05) {
    e.t1 = 2.4;
    if (e.rng() < DODGE[w.difficulty] * (phase >= 1 ? 1.25 : 1)) {
      const side = e.rng() < 0.5 ? 1 : -1;
      const ux = (rp.x - e.pos.x) / pd,
        uz = (rp.z - e.pos.z) / pd;
      e.kbx += -uz * side * 10 - ux * 2.5;
      e.kbz += ux * side * 10 - uz * 2.5;
      // and she comes back quickly
      e.attackCd = Math.min(e.attackCd, 0.5);
      return;
    }
  }

  // attacks: whatever range she is at has its move
  if (e.attackCd <= 0 && f.reach && e.hop <= 0 && e.angleTo(rp.x, rp.z) < 0.7) {
    let pick = '';
    if (e.t0 > 0) pick = w.difficulty === 'hard' ? 'counter' : 'riposte';
    else if (pd < 3.3) pick = 'flurry';
    else if (pd < 7.2) {
      const r = e.rng();
      pick = phase >= 1 && r < 0.25 ? 'sweep' : pd > 4.4 && r < 0.45 ? 'leap' : 'dash';
    } else if (pd < 10 && e.rng() < 0.5) pick = 'leap';
    if (pick && w.canReach(e, def.attacks[pick]) && w.takeToken(e, 'melee')) {
      e.t0 = 0;
      e.n0 = 0;
      w.beginAttack(e, pick);
      return;
    }
  }

  // footwork: close to her ring, then circle it, changing direction now and then
  if (e.phase === 'pursue') {
    e.moveTo(f.arena, f.goalX, f.goalZ, f.goalFloor, def.run);
    e.face(rp.x, rp.z, def.turn, dt);
    if (e.floor === f.goalFloor && d < RING + 1) {
      w.setPhase(e, 'circle');
      e.dir = e.rng() < 0.5 ? 1 : -1;
      e.attackCd = Math.max(e.attackCd, 0.35 + e.rng() * 0.5);
    }
    return;
  }
  if (e.floor !== f.goalFloor || d > RING + 3.5) {
    w.setPhase(e, 'pursue');
    return;
  }
  if (e.blocked || e.rng() < dt * 0.4) e.dir = -e.dir;
  if (d > 0.05) {
    const ux = dx / d,
      uz = dz / d;
    const radial = clamp((d - RING) * 3, -def.walk, def.walk);
    e.wish(-uz * e.dir * def.walk + ux * radial, ux * e.dir * def.walk + uz * radial);
  }
  e.face(rp.x, rp.z, def.turn, dt);
}

function publish(e: Enemy, st: SableState) {
  const b = st.boss;
  b.mode =
    st.role === 'chase' ? (st.mode === 'leaving' || st.mode === 'gone' ? 'leaving' : 'chase') : st.mode;
  b.modeT = st.modeT;
  if (st.role === 'duel') {
    const floor = Math.ceil(e.maxHealth * YIELD_AT);
    const lost = (e.maxHealth - e.health) / (e.maxHealth - floor);
    b.total = clamp(lost, 0, 1);
    b.progress = b.phase === 0 ? clamp(lost * 2, 0, 1) : clamp(lost * 2 - 1, 0, 1);
  } else {
    const line = st.line!;
    b.total = b.progress = line.length > 0 ? clamp(st.s / line.length, 0, 1) : 0;
    // what she has dropped, for her view to draw (falling, then lying where it landed)
    if (b.targets.length !== st.drops.length)
      b.targets = st.drops.map((o) => ({
        tag: `drop:${o.w}:${o.h}:${o.d}`,
        x: o.x,
        y: o.y,
        z: o.z,
        open: false,
        done: false,
      }));
    for (let i = 0; i < st.drops.length; i++) {
      const t = b.targets[i] as { done: boolean; open: boolean };
      t.open = st.drops[i].at >= 0;
      t.done = st.drops[i].handle >= 0;
    }
  }
}

/** Her act for the view (what her body is doing this tick). */
export function sableAct(e: Enemy): string {
  return states.get(e)?.act ?? 'stand';
}
