/**
 * Regent Anvil (docs/campaign/03, level 3-10): chapter 3 (emberlock). The foundry's overseer, a
 * squat giant of iron plate on his own forge, an anvil for a head and a maul he never puts down. He
 * stands on the rotating forge platform beside the ring the runner runs; what wins each phase is
 * what the runner does to the forge round him, and he answers with his maul.
 *
 *  1 ('p1')  He slams shockwaves along the ring. Bait them onto the press plates: break the three
 *            plate locks and the presses come down on his forge.
 *  2 ('p2')  The metal rises and Tinkers come to mend him. Cut the crane magnet's two chains.
 *  3 ('p3')  He wades into the crucible after you. Break the crucible's two pour gates over him.
 *
 * The same shape as the Tidemother (2-10): each phase its own zone and spawn (`role`), the spawn's
 * `line` points tagged 'target:<event>' are the phase's targets, done when those events fire;
 * phases one and two end with `tally: false` (not a defeat), phase three is the fall. He never
 * chases and never blocks the way (`passive`). His one attack is the shockwave: he raises the maul
 * for 1.4 s (painting the line along the ground to the runner, tracking for the first 40%), then
 * slams and the wave runs along that line; the line stops at the first wall. A runner who jumps
 * it or is off it is not hit.
 *
 * Optional ('shockwaves'): take the last phase without a shockwave hit: he fires
 * `done:shockwaves` as he falls if none landed in it.
 */
import type { BossState, BossTell } from '../../campaign/contract';
import { clamp } from '../../core/math';
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import { newBlow, type AttackDef, type EnemyKindDef } from '../types';

/** The shockwave's reach (m) and how close to its line it hurts (m). */
export const ANVIL_RANGE = 46;
export const ANVIL_HIT = 0.9;
/** Where the maul strikes: up from where he stands, forward toward the runner (m). */
export const ANVIL_MAUL = { up: 1.2, fwd: 4.2 };
/** Overhaul phase 3: the rest he takes between attacks (s), by phase: he strides in it. */
const REST = [1.1, 0.8, 0.55];
/** How fast he strides along his forge to keep level with the runner (m/s), by phase. */
const STRIDE = [5.5, 6.5, 7.5];
/** The stomp's reach (m). */
export const STOMP_R = 34;
const ROAR = 1.8;
/** The opening after each combo (s), by phase: he is spent, attacks nothing, and glows. */
const OPENING = [3.6, 3.3, 3.0];
const _ray = { dist: 0, nx: 0, ny: 0, nz: 0, id: 0, wallrun: false };
const _g = { x: 0, z: 0 };

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
interface AnvilTarget {
  tag: string;
  x: number;
  y: number;
  z: number;
  open: boolean;
  done: boolean;
}

interface AnvilState {
  phase: number;
  mode: 'wait' | 'intro' | 'fight' | 'roar' | 'under' | 'fall' | 'fallen';
  modeT: number;
  events: string[];
  /** Attacks that landed this phase. */
  hits: number;
  /** Where in this phase's combo he is, and the rest before the next attack. */
  step: number;
  rest: number;
  /** Seconds left in an opening (0: none). */
  opening: number;
  zMin: number;
  zMax: number;
  /** This attack has hurt the runner (one hit an attack). */
  landed: boolean;
  /** Marked floor (the Curator's stasis): its centres, chosen at the wind-up. */
  marks: { x: number; y: number; z: number }[];
  boss: Mutable<BossState> & { targets: AnvilTarget[]; tells: BossTell[] };
  finishing: boolean;
}
const states = new WeakMap<Enemy, AnvilState>();
export const anvilState = (e: Enemy) => states.get(e) ?? null;

const NEXT = [
  'Break the three press-plate locks',
  "Cut the crane magnet's chains",
  "Break the crucible's pour gates",
];

/** A straight line along the ground from the boss toward its aim (or turned off it by `turn` rad). */
function laneOf(e: Enemy, turn = 0) {
  const L = anvilLine(e);
  if (turn) {
    const c = Math.cos(turn),
      sn = Math.sin(turn);
    const dx = L.dx * c - L.dz * sn,
      dz = L.dx * sn + L.dz * c;
    L.dx = dx;
    L.dz = dz;
  }
  return L;
}

/** Does a lane hit the runner (on the ground, within `width` of it, before the first wall)? */
function laneHits(e: Enemy, w: CombatSim, turn: number, range: number, width: number, jumpable: boolean) {
  const L = laneOf(e, turn);
  let len = range;
  if (w.sim.physics.raycast(L.ox, L.oy, L.oz, L.dx, 0, L.dz, range, _ray)) len = _ray.dist;
  const pl = w.player,
    p = pl.pos;
  const rx = p.x - L.ox,
    rz = p.z - L.oz;
  const l = Math.hypot(L.dx, L.dz) || 1;
  const ux = L.dx / l,
    uz = L.dz / l;
  const t = rx * ux + rz * uz;
  if (t < 0 || t > len + width) return false;
  if (Math.abs(rx * -uz + rz * ux) > width) return false;
  if (jumpable && !pl.grounded) return false;
  return true;
}

function hurt(e: Enemy, w: CombatSim, knock: number, lift = 0) {
  const st = states.get(e);
  if (!st || st.landed) return;
  st.landed = true;
  st.hits++;
  w.hurtRunner(false, e.pos.x, e.pos.y + 2, e.pos.z, knock, lift);
}

const wave: AttackDef = {
  id: 'wave',
  token: 'ranged',
  tell: 1.4,
  track: 0.4,
  active: 0.3,
  recover: 1.0,
  cooldown: 0,
  heavy: false,
  dash: 0,
  reach: 0,
  arc: 0.2,
  high: 99,
  knock: 4,
  lift: 0,
  custom: true,
  shape: { shape: 'lane', range: ANVIL_RANGE, width: 2 * ANVIL_HIT },
  release(e, w) {
    fire(e, w);
  },
};

/**
 * The stomp: both fists raised (1.1 s), then down on the forge; the floor of the whole ring jumps.
 * A runner on the ground within STOMP_R is knocked off their feet; one in the air rides it out.
 */
const stomp: AttackDef = {
  id: 'stomp',
  token: 'ranged',
  tell: 1.1,
  track: 0,
  active: 0.25,
  recover: 1.0,
  cooldown: 0,
  heavy: true,
  dash: 0,
  reach: 0,
  arc: 0.2,
  high: 99,
  knock: 6,
  lift: 4,
  custom: true,
  release(e, w) {
    const pl = w.player;
    if (!pl.grounded) return;
    if (Math.hypot(pl.pos.x - e.pos.x, pl.pos.z - e.pos.z) > STOMP_R) return;
    hurt(e, w, 6, 0);
  },
};

// ----- the Chorus: chords (three lanes fanned; slip between them) and the resonance (a ring that
// runs out across the floor from it; jump it as it passes) ---------------------------------------
const CHORD_FAN = 0.2;
const RING_SPEED = 20;
const RING_R = 52;
const chord: AttackDef = {
  ...wave,
  id: 'chord',
  tell: 1.25,
  track: 0.5,
  shape: { shape: 'lane', range: ANVIL_RANGE, width: 1.6 },
  release(e, w) {
    for (const t of [-CHORD_FAN, 0, CHORD_FAN])
      if (laneHits(e, w, t, ANVIL_RANGE, 0.85, true)) hurt(e, w, 1.5);
  },
};
const resonance: AttackDef = {
  ...stomp,
  id: 'resonance',
  tell: 1.0,
  active: RING_R / RING_SPEED,
  recover: 0.6,
  release() {
    // the ring's front is checked every tick while it is out (onTick)
  },
};

// ----- Warden-Prime: the thrust (a fast narrow lane: sidestep it) and the sweep (the lance swept
// low across the floor: jump it) -------------------------------------------------------------------
const SWEEP_HALF = 0.7;
const thrust: AttackDef = {
  ...wave,
  id: 'thrust',
  tell: 0.85,
  track: 0.55,
  knock: 3,
  shape: { shape: 'lane', range: 52, width: 1.4 },
  release(e, w) {
    if (laneHits(e, w, 0, 52, 0.7, false)) hurt(e, w, 1.5);
  },
};
const sweep: AttackDef = {
  ...wave,
  id: 'sweep',
  tell: 1.2,
  track: 0.3,
  active: 0.9,
  shape: undefined,
  release() {
    // the lance's line crosses the floor through the active time (onTick)
  },
};

// ----- the Curator: the gallery (five frames thrown in a fan: find the gap) and stasis (the floor
// where the runner is going is marked, then stops: get off it) ------------------------------------
const GALLERY_FAN = 0.13;
const STASIS_R = 3.6;
const gallery: AttackDef = {
  ...wave,
  id: 'gallery',
  tell: 1.3,
  track: 0.5,
  shape: { shape: 'lane', range: ANVIL_RANGE, width: 1.4 },
  release(e, w) {
    for (let k = -2; k <= 2; k++)
      if (laneHits(e, w, k * GALLERY_FAN, ANVIL_RANGE, 0.7, true)) hurt(e, w, 1.5);
  },
};
const stasis: AttackDef = {
  ...stomp,
  id: 'stasis',
  tell: 1.35,
  active: 0.3,
  recover: 0.6,
  release(e, w) {
    const st = states.get(e);
    if (!st) return;
    const p = w.player.pos;
    if (st.marks.some((m) => Math.hypot(p.x - m.x, p.z - m.z) < STASIS_R)) hurt(e, w, 0, 2);
  },
};

/** The shockwave's line from the maul toward `aim` (unit direction). */
export function anvilLine(e: {
  pos: { x: number; y: number; z: number };
  yaw: number;
  aim: { x: number; y: number; z: number };
}) {
  const fx = -Math.sin(e.yaw),
    fz = -Math.cos(e.yaw);
  const ox = e.pos.x + fx * ANVIL_MAUL.fwd,
    oy = e.pos.y + ANVIL_MAUL.up,
    oz = e.pos.z + fz * ANVIL_MAUL.fwd;
  let dx = e.aim.x - ox,
    dy = e.aim.y - oy,
    dz = e.aim.z - oz;
  const l = Math.hypot(dx, dy, dz) || 1;
  dx /= l;
  dy /= l;
  dz /= l;
  return { ox, oy, oz, dx, dy, dz };
}

function fire(e: Enemy, w: CombatSim) {
  const L = anvilLine(e);
  let len = ANVIL_RANGE;
  if (w.sim.physics.raycast(L.ox, L.oy, L.oz, L.dx, L.dy, L.dz, ANVIL_RANGE, _ray)) len = _ray.dist;
  e.aim.x = L.ox + L.dx * len;
  e.aim.y = L.oy + L.dy * len;
  e.aim.z = L.oz + L.dz * len;
  const pl = w.player,
    p = pl.pos;
  const cy = p.y + pl.height * 0.55;
  const rx = p.x - L.ox,
    ry = cy - L.oy,
    rz = p.z - L.oz;
  const t = rx * L.dx + ry * L.dy + rz * L.dz;
  if (t < 0 || t > len + ANVIL_HIT) return;
  const qx = rx - L.dx * t,
    qz = rz - L.dz * t;
  const qy = ry - L.dy * t;
  const vy = Math.max(0, Math.abs(qy) - pl.height * 0.45);
  if (Math.hypot(qx, qz, vy) > ANVIL_HIT) return;
  // jumped: a runner off the ground rides over the wave
  if (!pl.grounded) return;
  hurt(e, w, wave.knock);
}

/** Each boss's combos, by phase: the attacks in order, then an opening. */
export const MOVES: Record<string, string[][]> = {
  anvil: [
    ['wave', 'wave', 'stomp'],
    ['wave', 'stomp', 'wave'],
    ['stomp', 'wave', 'wave', 'stomp'],
  ],
  chorus: [
    ['chord', 'chord', 'resonance'],
    ['chord', 'resonance', 'chord'],
    ['resonance', 'chord', 'chord', 'resonance'],
  ],
  prime: [
    ['thrust', 'thrust', 'sweep'],
    ['thrust', 'sweep', 'thrust'],
    ['sweep', 'thrust', 'thrust', 'sweep'],
  ],
  curator: [
    ['gallery', 'stasis', 'gallery'],
    ['stasis', 'gallery', 'stasis'],
    ['gallery', 'stasis', 'stasis', 'gallery'],
  ],
};
/** What each boss's attacks ask of the runner (the bar's second line). */
const HOW: Record<string, string> = {
  anvil: 'Jump his shockwaves and stomps',
  chorus: 'Slip between its chords, jump the rings',
  prime: 'Sidestep the thrust, jump the sweep',
  curator: 'Find the gap in the frames, get off the marked floor',
};

/** The bar's instruction: what to break, then how to survive; an opening says so. */
function nextLine(kind: string, phase: number, opening: number) {
  const what = (BOSS_NEXT[kind] ?? NEXT)[phase];
  if (opening > 0) return `Opening! ${what} now`;
  return `${what} in its openings: follow the beam of light. ${HOW[kind] ?? HOW.anvil}`;
}

/** Where its attack will land, for the view to mark on the floor. */
function tellsOf(e: Enemy, st: AnvilState): BossTell[] {
  const out: BossTell[] = [];
  if (!e.attack || (e.phase !== 'windup' && e.phase !== 'attack')) return out;
  const live = e.phase === 'attack';
  const fill = live ? 1 : clamp(e.phaseT / Math.max(0.01, e.phaseDur), 0, 1);
  const y = Math.min(e.pos.y, e.aim.y);
  const lane = (turn: number, width: number, dodge: 'jump' | 'move') => {
    const L = laneOf(e, turn);
    out.push({
      shape: 'lane',
      x: L.ox,
      y,
      z: L.oz,
      yaw: Math.atan2(-L.dx, -L.dz),
      r0: width,
      r1: ANVIL_RANGE,
      half: 0,
      fill,
      dodge,
      live,
    });
  };
  const disc = (x: number, z: number, r0: number, r1: number, dodge: 'jump' | 'move', at = y) =>
    out.push({ shape: 'sector', x, y: at, z, yaw: e.yaw, r0, r1, half: Math.PI, fill, dodge, live });
  switch (e.attack) {
    case 'wave':
      lane(0, 2 * ANVIL_HIT, 'jump');
      break;
    case 'stomp':
      disc(e.pos.x, e.pos.z, 0, STOMP_R, 'jump');
      break;
    case 'chord':
      for (const t of [-CHORD_FAN, 0, CHORD_FAN]) lane(t, 1.7, 'jump');
      break;
    case 'resonance':
      if (live) {
        const r = e.phaseT * RING_SPEED;
        disc(e.pos.x, e.pos.z, Math.max(0, r - 1.1), r + 1.1, 'jump');
      } else disc(e.pos.x, e.pos.z, 0, 6, 'jump');
      break;
    case 'thrust':
      lane(0, 1.4, 'move');
      break;
    case 'sweep': {
      const L = laneOf(e, 0);
      out.push({
        shape: 'sweep',
        x: L.ox,
        y,
        z: L.oz,
        yaw: Math.atan2(-L.dx, -L.dz),
        r0: 3,
        r1: ANVIL_RANGE,
        half: SWEEP_HALF,
        fill: live ? clamp(e.phaseT / Math.max(0.01, e.phaseDur), 0, 1) : fill,
        dodge: 'jump',
        live,
      });
      break;
    }
    case 'gallery':
      for (let k = -2; k <= 2; k++) lane(k * GALLERY_FAN, 1.4, 'jump');
      break;
    case 'stasis':
      for (const m of st.marks) disc(m.x, m.z, 0, STASIS_R, 'move', m.y);
      break;
  }
  return out;
}

function setMode(st: AnvilState, m: AnvilState['mode']) {
  st.mode = m;
  st.modeT = 0;
}

function finish(e: Enemy, w: CombatSim, st: AnvilState) {
  st.finishing = true;
  const b = newBlow();
  b.by = 'body';
  b.damage = e.health;
  b.pierce = true;
  b.heavy = false;
  b.fx = e.pos.x;
  b.fy = e.pos.y + 2;
  b.fz = e.pos.z + 1;
  b.dz = -1;
  w.strike(e, b);
}

export const anvil: EnemyKindDef = {
  kind: 'anvil',
  health: 60,
  eliteHealth: 60,
  radius: 3,
  height: 9,
  hitY: 4,
  hitR: 3,
  mover: 'ground',
  walk: 7.5,
  run: 7.5,
  accel: 14,
  turn: 2.2,
  sight: 90,
  fov: 6.3,
  hearing: 90,
  alertTime: 0.2,
  wakeTime: 1.2,
  spawnTime: 0.5,
  poise: 999,
  staggerTime: 0,
  heavyStagger: 0,
  mass: 99,
  attacks: { wave, stomp, chord, resonance, thrust, sweep, gallery, stasis },

  onSpawn(e) {
    const role = e.spawn.role ?? 'p1';
    const phase = role === 'p3' ? 2 : role === 'p2' ? 1 : 0;
    const pts = (e.spawn.line ?? []).filter((p) => p[3]?.startsWith('target:'));
    const st: AnvilState = {
      phase,
      mode: 'wait',
      modeT: 0,
      events: pts.map((p) => p[3]!.slice('target:'.length)),
      hits: 0,
      step: 0,
      rest: 1.2,
      opening: 0,
      landed: false,
      marks: [],
      zMin: Math.min(e.pos.z, ...pts.map((p) => p[2])) - 6,
      zMax: Math.max(e.pos.z, ...pts.map((p) => p[2])) + 6,
      finishing: false,
      boss: {
        name: BOSS_NAME[e.def.kind] ?? 'Regent Anvil',
        mode: 'wait',
        modeT: 0,
        phase,
        phases: 3,
        progress: 0,
        total: phase / 3,
        next: nextLine(e.def.kind, phase, 0),
        tells: [],
        opening: 0,
        targets: pts.map((p) => ({
          tag: phase === 0 ? 'plate' : phase === 1 ? 'magnet' : 'gate',
          x: p[0],
          y: p[1],
          z: p[2],
          open: true,
          done: false,
        })),
      },
    };
    states.set(e, st);
    e.boss = st.boss;
  },

  think(e: Enemy, w: CombatSim, dt: number) {
    const st = states.get(e);
    if (!st) return;
    const rp = w.player.pos;
    e.face(rp.x, rp.z, e.def.turn, dt);
    // he keeps level with the runner along his forge, a little ahead, so he is always in view
    // across the ring; he plants his feet to strike, and strides between attacks
    const busy = e.phase === 'windup' || e.phase === 'attack';
    if (st.mode === 'fight' && !busy) {
      const tz = clamp(rp.z + 6, st.zMin, st.zMax);
      const dz = tz - e.pos.z;
      e.wish(0, clamp(dz * 1.5, -STRIDE[st.phase], STRIDE[st.phase]));
    } else e.wish(0, 0);
    if (st.mode !== 'fight' || st.opening > 0) return;
    // the next attack of the combo, once he has rested and stopped recovering
    if (busy || e.phase === 'recover') return;
    st.rest -= dt;
    if (st.rest > 0 || e.angleTo(rp.x, rp.z) > 0.45 || !w.takeToken(e, 'ranged')) return;
    const combo = (MOVES[e.def.kind] ?? MOVES.anvil)[st.phase];
    const id = combo[st.step];
    st.landed = false;
    if (id === 'stasis') {
      // the floor is marked where the runner is going, and either side of it
      w.predictRunner(1.2, 0.9, _g);
      const fx = rp.x - e.pos.x,
        fz = rp.z - e.pos.z;
      const l = Math.hypot(fx, fz) || 1;
      st.marks = [-1, 0, 1].map((k) => ({
        x: _g.x + (fz / l) * k * 5.5,
        y: w.player.pos.y,
        z: _g.z - (fx / l) * k * 5.5,
      }));
    } else st.marks = [];
    w.beginAttack(e, id);
    st.step++;
    st.rest = REST[st.phase];
    if (st.step >= combo.length) {
      // the combo is done: he is spent for a moment (the opening), then begins again
      st.step = 0;
      st.rest = REST[st.phase] + 0.2;
      st.opening = -1; // opens once this last attack has played out
    }
  },

  onTick(e: Enemy, w: CombatSim, dt: number) {
    const st = states.get(e);
    if (!st) return;
    st.modeT += dt;
    const k = e.def.kind;
    // the painted line follows the runner for the first part of the wind-up, then holds
    const a = e.attack ? e.def.attacks[e.attack] : null;
    if (e.phase === 'windup' && a && a.track > 0 && e.phaseT < e.phaseDur * a.track) {
      const pl = w.player;
      w.predictRunner(0.3, 0.6, _g);
      e.aim.x = _g.x;
      e.aim.y = pl.pos.y + 0.3;
      e.aim.z = _g.z;
    }
    // what is out now, every tick: the resonance's ring and the sweep's lance
    if (e.phase === 'attack' && e.attack === 'resonance') {
      const r = e.phaseT * RING_SPEED;
      const pl = w.player;
      const d = Math.hypot(pl.pos.x - e.pos.x, pl.pos.z - e.pos.z);
      if (pl.grounded && Math.abs(d - r) < 1.1) hurt(e, w, 1, 2);
    }
    if (e.phase === 'attack' && e.attack === 'sweep') {
      const turn = -SWEEP_HALF + (2 * SWEEP_HALF * e.phaseT) / Math.max(0.01, e.phaseDur);
      if (laneHits(e, w, turn, ANVIL_RANGE, 1.0, true)) hurt(e, w, 1.5);
    }
    // the opening: begins when the combo's last attack has played out
    if (st.opening < 0 && e.phase !== 'windup' && e.phase !== 'attack' && e.phase !== 'recover') {
      st.opening = OPENING[st.phase];
      w.sim.fire(`boss:${e.owner.id}:opening`);
    } else if (st.opening > 0) st.opening = Math.max(0, st.opening - dt);
    st.boss.opening = st.opening > 0 ? st.opening : 0;
    // its targets are guarded while it fights; they give only in an opening (and once it is down)
    const guarded = st.mode === 'fight' && st.opening <= 0;
    w.sim.shielded = guarded ? new Set(st.events.filter((ev) => !w.sim.hasFired(ev))) : null;
    st.boss.tells = st.mode === 'fight' ? tellsOf(e, st) : [];
    // its targets, as the level has them this attempt
    let done = 0;
    for (let i = 0; i < st.events.length; i++) {
      const d = w.sim.hasFired(st.events[i]);
      st.boss.targets[i].done = d;
      st.boss.targets[i].open = !d;
      if (d) done++;
    }
    const n = Math.max(1, st.events.length);
    st.boss.progress = clamp(done / n, 0, 1);
    st.boss.total = clamp((st.phase + st.boss.progress) / 3, 0, 1);
    st.boss.next = nextLine(k, st.phase, st.opening);
    switch (st.mode) {
      case 'wait':
        // at rest on his forge until his fight starts
        if (e.owner.state === 'active') setMode(st, 'intro');
        break;
      case 'intro':
        if (st.modeT >= 1.6) {
          setMode(st, 'fight');
          w.sim.fire(`boss:${e.owner.id}:wake`);
        }
        break;
      case 'fight':
        if (st.events.length && done === st.events.length) {
          if (st.phase === 2 && st.hits === 0) w.sim.fire('done:shockwaves');
          setMode(st, st.phase === 2 ? 'fall' : 'roar');
          w.sim.fire(`boss:${e.owner.id}:${st.phase === 2 ? 'fall' : `phase${st.phase + 2}`}`);
        }
        break;
      case 'roar':
        if (st.modeT >= ROAR) {
          setMode(st, 'under');
          finish(e, w, st);
        }
        break;
      case 'fall':
        if (st.modeT >= ROAR) {
          setMode(st, 'fallen');
          finish(e, w, st);
        }
        break;
      default:
    }
    st.boss.mode = st.mode;
    st.boss.modeT = st.modeT;
  },

  resolve(e, _b, r) {
    const st = states.get(e);
    // only the forge brings him down: a blade on his plate does nothing
    if (st?.finishing) {
      r.damage = e.health;
      r.blocked = false;
      return;
    }
    r.damage = 0;
    r.blocked = true;
  },

  passive() {
    return true;
  },
};

// ----- the same phase boss for chapters 4 to 6 (the generated runs) ----------------------------
/** Each boss's name. */
const BOSS_NAME: Record<string, string> = {
  anvil: 'Regent Anvil',
  chorus: 'The Chorus',
  prime: 'Warden-Prime',
  curator: 'The Curator',
};
/** What each phase asks of the runner. */
const BOSS_NEXT: Record<string, string[]> = {
  chorus: ['Shatter the three singing crystals', 'Cut the two root tethers', 'Break the heart-glass seals'],
  prime: ['Break the three frame locks', 'Cut the two power cables', 'Break the core shutters'],
  curator: [
    'Tear down the three plate pins',
    'Cut the two hanging wires',
    'Break the frame of the last plate',
  ],
};
export const chorus: EnemyKindDef = { ...anvil, kind: 'chorus' };
export const prime: EnemyKindDef = { ...anvil, kind: 'prime' };
export const curator: EnemyKindDef = { ...anvil, kind: 'curator' };
/** The kinds that are this phase boss (its view, its bar, its shockwave line). */
export const PHASE_BOSS_KINDS: ReadonlySet<string> = new Set(['anvil', 'chorus', 'prime', 'curator']);
