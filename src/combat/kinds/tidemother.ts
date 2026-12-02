/**
 * The Tidemother (docs/campaign/07, level 2-10): the serpentine pump engine that drowned Maren,
 * coiled in the flooded amphitheatre's pool. Its body is too big and too far out on the water to be
 * cut: what wins each phase is what the runner does to the things round it, and it answers.
 *
 *  1 ('p1')  It sweeps its intake beam over the tiers. Cut its three intake hoses.
 *  2 ('p2')  The water rises; Lancers hold the floating wreckage. Turn the lighthouse beam on its
 *            casing (cut the mirror's chain).
 *  3 ('p3')  The pool drains into a vortex and it goes down with it. Slide the whirlpool after its
 *            core and cut it on the way down.
 *
 * Each phase is its own zone and its own spawn (`EnemySpawn.role`); the spawn's `line` lists the
 * phase's targets: points tagged 'target:<event>' (world space), done when that level event fires.
 * When all of a phase's targets are done it roars and goes under (phases one and two: `tally: false`,
 * it is not a defeat) or falls (phase three). A runner who goes down replays the phase: the targets
 * come back with the attempt, and it reads them afresh.
 *
 * It never chases and never blocks the way (`passive`): the runner plays the phase's route. Its one
 * attack is the beam: it paints a line from its intake mouth to the runner for 1.6 s (tracking for
 * the first 40%), then fires along it; the line stops at the first wall. A runner on the move is
 * rarely still on the line when it fires. Its fight's memory holds nothing: each phase stands alone.
 *
 * Optional ('hoses'): cut all three hoses within one cycle of its beam rhythm (HOSE_CYCLE seconds
 * from the first cut): it fires `done:hoses`.
 */
import type { BossState } from '../../campaign/contract';
import { clamp } from '../../core/math';
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import { newBlow, type AttackDef, type EnemyKindDef } from '../types';

/** The beam's reach (m) and how close to its line it hurts (m). */
export const TIDE_RANGE = 70;
export const TIDE_HIT = 0.8;
/** Its intake mouth: up from where it stands, forward toward the runner (m). */
export const TIDE_MOUTH = { up: 21, fwd: 2.4 };
/** Seconds between beams, by phase. Phase three has none (it is going down the vortex). */
const BEAM_GAP = [3.6, 6.5, 0];
/** Seconds from the first hose cut in which all three must be cut for the optional. */
export const HOSE_CYCLE = 24;
const ROAR = 1.8;
const _ray = { dist: 0, nx: 0, ny: 0, nz: 0, id: 0, wallrun: false };
const _g = { x: 0, z: 0 };

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
interface TideTarget {
  tag: string;
  x: number;
  y: number;
  z: number;
  open: boolean;
  done: boolean;
}

interface TideState {
  phase: number;
  mode: 'wait' | 'intro' | 'fight' | 'roar' | 'under' | 'fall' | 'fallen';
  modeT: number;
  events: string[];
  /** The time the first hose was cut (phase one), or -1. */
  firstCut: number;
  boss: Mutable<BossState> & { targets: TideTarget[] };
  finishing: boolean;
}
const states = new WeakMap<Enemy, TideState>();
export const tidemotherState = (e: Enemy) => states.get(e) ?? null;

const NEXT = [
  'Cut the three intake hoses',
  'Turn the lighthouse beam on its casing',
  'Slide the vortex and cut its core',
];

const beam: AttackDef = {
  id: 'beam',
  token: 'ranged',
  tell: 1.6,
  track: 0.4,
  active: 0.3,
  recover: 1.2,
  cooldown: 3.6,
  heavy: false,
  dash: 0,
  reach: 0,
  arc: 0.2,
  high: 99,
  knock: 4,
  lift: 0,
  custom: true,
  shape: { shape: 'lane', range: TIDE_RANGE, width: 2 * TIDE_HIT },
  release(e, w) {
    fire(e, w);
  },
};

/** The beam's line from the mouth toward `aim` (unit direction). */
export function tideLine(e: {
  pos: { x: number; y: number; z: number };
  yaw: number;
  aim: { x: number; y: number; z: number };
}) {
  const fx = -Math.sin(e.yaw),
    fz = -Math.cos(e.yaw);
  const ox = e.pos.x + fx * TIDE_MOUTH.fwd,
    oy = e.pos.y + TIDE_MOUTH.up,
    oz = e.pos.z + fz * TIDE_MOUTH.fwd;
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
  const L = tideLine(e);
  let len = TIDE_RANGE;
  if (w.sim.physics.raycast(L.ox, L.oy, L.oz, L.dx, L.dy, L.dz, TIDE_RANGE, _ray)) len = _ray.dist;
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
  if (t < 0 || t > len + TIDE_HIT) return;
  const qx = rx - L.dx * t,
    qz = rz - L.dz * t;
  const qy = ry - L.dy * t;
  const vy = Math.max(0, Math.abs(qy) - pl.height * 0.45);
  if (Math.hypot(qx, qz, vy) > TIDE_HIT) return;
  w.hurtRunner(false, L.ox, L.oy, L.oz, beam.knock, 0);
}

function setMode(st: TideState, m: TideState['mode']) {
  st.mode = m;
  st.modeT = 0;
}

function finish(e: Enemy, w: CombatSim, st: TideState) {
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

export const tidemother: EnemyKindDef = {
  kind: 'tidemother',
  health: 60,
  eliteHealth: 60,
  radius: 3.2,
  height: 24,
  hitY: 6,
  hitR: 3.4,
  mover: 'ground',
  walk: 0,
  run: 0,
  accel: 0,
  turn: 0.9,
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
  attacks: { beam },

  onSpawn(e) {
    const role = e.spawn.role ?? 'p1';
    const phase = role === 'p3' ? 2 : role === 'p2' ? 1 : 0;
    const pts = (e.spawn.line ?? []).filter((p) => p[3]?.startsWith('target:'));
    const st: TideState = {
      phase,
      mode: 'wait',
      modeT: 0,
      events: pts.map((p) => p[3]!.slice('target:'.length)),
      firstCut: -1,
      finishing: false,
      boss: {
        name: 'The Tidemother',
        mode: 'wait',
        modeT: 0,
        phase,
        phases: 3,
        progress: 0,
        total: phase / 3,
        next: NEXT[phase] + ': follow the beam of light',
        targets: pts.map((p) => ({
          tag: phase === 0 ? 'hose' : phase === 1 ? 'casing' : 'core',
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
    e.wish(0, 0);
    e.face(rp.x, rp.z, e.def.turn, dt);
    if (st.mode !== 'fight' || BEAM_GAP[st.phase] <= 0) return;
    if (e.attackCd <= 0 && e.angleTo(rp.x, rp.z) < 0.3 && w.takeToken(e, 'ranged')) {
      w.beginAttack(e, 'beam');
      e.attackCd = BEAM_GAP[st.phase];
    }
  },

  onTick(e: Enemy, w: CombatSim, dt: number) {
    const st = states.get(e);
    if (!st) return;
    st.modeT += dt;
    // the painted line follows the runner for the first part of the paint, then holds
    if (e.phase === 'windup' && e.attack === 'beam' && e.phaseT < e.phaseDur * beam.track) {
      const pl = w.player;
      w.predictRunner(0.3, 0.6, _g);
      e.aim.x = _g.x;
      e.aim.y = pl.pos.y + pl.height * 0.6;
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
    if (st.phase === 0 && done > 0 && st.firstCut < 0) st.firstCut = w.sim.time;
    if (
      st.phase === 0 &&
      done === st.events.length &&
      st.events.length &&
      st.firstCut >= 0 &&
      w.sim.time - st.firstCut <= HOSE_CYCLE
    )
      w.sim.fire('done:hoses');
    const n = Math.max(1, st.events.length);
    st.boss.progress = clamp(done / n, 0, 1);
    st.boss.total = clamp((st.phase + st.boss.progress) / 3, 0, 1);
    switch (st.mode) {
      case 'wait':
        // under the water until its fight starts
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
    // only its own going under ends it: a blade on its plating does nothing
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
