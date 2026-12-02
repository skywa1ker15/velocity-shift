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
import type { BossState } from '../../campaign/contract';
import { clamp } from '../../core/math';
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import { newBlow, type AttackDef, type EnemyKindDef } from '../types';

/** The shockwave's reach (m) and how close to its line it hurts (m). */
export const ANVIL_RANGE = 46;
export const ANVIL_HIT = 0.9;
/** Where the maul strikes: up from where he stands, forward toward the runner (m). */
export const ANVIL_MAUL = { up: 1.2, fwd: 4.2 };
/** Seconds between shockwaves, by phase. */
const BEAM_GAP = [2.6, 2.4, 2.0];
/** How fast he strides along his forge to keep level with the runner (m/s), by phase. */
const STRIDE = [5.5, 6.5, 7.5];
/** Every third attack is a stomp: the whole forge floor shakes and a runner on the ground is hit. */
const STOMP_EVERY = 3;
/** The stomp's reach (m). */
export const STOMP_R = 34;
const ROAR = 1.8;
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
  /** Shockwaves that landed this phase. */
  hits: number;
  /** Attacks made (every STOMP_EVERY-th is a stomp), and how far along his forge he may stride. */
  attacks: number;
  zMin: number;
  zMax: number;
  boss: Mutable<BossState> & { targets: AnvilTarget[] };
  finishing: boolean;
}
const states = new WeakMap<Enemy, AnvilState>();
export const anvilState = (e: Enemy) => states.get(e) ?? null;

const NEXT = [
  'Break the three press-plate locks',
  "Cut the crane magnet's chains",
  "Break the crucible's pour gates",
];

const wave: AttackDef = {
  id: 'wave',
  token: 'ranged',
  tell: 1.4,
  track: 0.4,
  active: 0.3,
  recover: 1.2,
  cooldown: 4.2,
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
  cooldown: 3,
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
    const st = states.get(e);
    if (st) st.hits++;
    w.hurtRunner(false, e.pos.x, e.pos.y, e.pos.z, 6, 0);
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
  const st = states.get(e);
  if (st) st.hits++;
  w.hurtRunner(false, L.ox, L.oy, L.oz, wave.knock, 0);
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
  attacks: { wave, stomp },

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
      attacks: 0,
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
        next:
          (BOSS_NEXT[e.def.kind] ?? NEXT)[phase] +
          ': follow the beam of light. Jump his shockwaves and stomps',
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
    // across the ring; he plants his feet to strike
    const busy = e.phase === 'windup' || e.phase === 'attack';
    if (st.mode === 'fight' && !busy) {
      const tz = clamp(rp.z + 6, st.zMin, st.zMax);
      const dz = tz - e.pos.z;
      e.wish(0, clamp(dz * 1.5, -STRIDE[st.phase], STRIDE[st.phase]));
    } else e.wish(0, 0);
    if (st.mode !== 'fight') return;
    if (e.attackCd <= 0 && e.angleTo(rp.x, rp.z) < 0.45 && w.takeToken(e, 'ranged')) {
      st.attacks++;
      w.beginAttack(e, st.attacks % STOMP_EVERY === 0 ? 'stomp' : 'wave');
      e.attackCd = BEAM_GAP[st.phase];
    }
  },

  onTick(e: Enemy, w: CombatSim, dt: number) {
    const st = states.get(e);
    if (!st) return;
    st.modeT += dt;
    // the painted line follows the runner for the first part of the paint, then holds
    if (e.phase === 'windup' && e.attack === 'wave' && e.phaseT < e.phaseDur * wave.track) {
      const pl = w.player;
      w.predictRunner(0.3, 0.6, _g);
      e.aim.x = _g.x;
      e.aim.y = pl.pos.y + 0.3;
      e.aim.z = _g.z;
    }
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
