/**
 * The Gatekeeper (docs/campaign/07, level 1-10): a thirty-metre stone colossus astride the Tower
 * crown. Three phases, each about one thing to hit; a lost phase restarts that phase only (what is
 * beaten is kept in the fight's memory).
 *
 *  1. Sweeps and stomps with long tells. Cut the four ankle seals (two cuts each).
 *  2. It slams an arm down where the runner stands; the arm then rests on the terrace as a ramp.
 *     Run up it and cut that shoulder's seal (either ends the phase; the left holds the shard)
 *     while Stalkers drop in from the bell frames.
 *  3. Cut a bell rope: the bell's fall staggers it to its knees, its back a ramp. Run up the rear
 *     thigh and the spine to the head and cut the crown seal.
 *  Defeat: it rears back, and the Stall takes it mid-fall: it freezes, stone, and the fight is done.
 *
 * The body is terrain: its bones carry kinematic colliders (combat/bosses/BossBody) posed from the
 * same rig the view draws (combat/bosses/gatekeeperRig). Limbs that are attacking are not solid
 * (their damage is the attack's, judged here from the script, never a shove into a wall); limbs at
 * rest are. Nothing it does can take a full runner to zero in one blow (Integrity guarantees it),
 * every attack winds up for at least a second on standard, and each has a ground marker
 * (`EnemyState.boss` publishes what presentation needs).
 *
 * Its spawn's `line` lists its bell ropes: points tagged 'rope' (where each rope is tied off, in
 * world space). Its fight's memory keys: 'gk.phase' (0..2) and 'gk.cut' (a bit per seal cut in
 * phases already won).
 */
import type { BossState, Difficulty } from '../../campaign/contract';
import { angleDelta, clamp, type V3 } from '../../core/math';
import { BossBody } from '../bosses/BossBody';
import {
  B,
  GK,
  GK_BONES,
  GK_BOXES,
  GK_J,
  GK_SEALS,
  J,
  newGkPose,
  solveGk,
  standPose,
  type GkPose,
} from '../bosses/gatekeeperRig';
import type { CombatSim } from '../Combat';
import type { Enemy } from '../Enemy';
import type { Fight } from '../Fight';
import { newBlow, type AttackDef, type EnemyKindDef } from '../types';

// ----- tuning -----------------------------------------------------------------------------------
/** Seconds the slammed arm rests on the terrace, and the kneeling stagger lasts, per difficulty. */
const REST: Record<Difficulty, number> = { story: 8.5, standard: 6.5, hard: 4.8 };
const STAGGER: Record<Difficulty, number> = { story: 14, standard: 11, hard: 8.5 };
/** In phase three the slammed arm is no way up (the shoulders are spent): it barely rests. */
const restFor = (st: { phase: number }, d: Difficulty) => (st.phase >= 2 ? 2.2 : REST[d]);
/** How fast its torso turns to follow the runner (rad/s). */
const TURN: Record<Difficulty, number> = { story: 0.45, standard: 0.65, hard: 0.85 };
/** Cuts each seal takes. */
const SEAL_HP: Record<string, number> = {
  ankleRo: 2,
  ankleRi: 2,
  ankleLo: 2,
  ankleLi: 2,
  shoulderR: 3,
  shoulderL: 3,
  crown: 3,
};
const ANKLES = ['ankleRo', 'ankleRi', 'ankleLo', 'ankleLi'];
/** Radii of its attacks (m): a stomp's foot, a sweep's band, a slam's hand, their shockwaves. */
export const GK_REACH = {
  stomp: 5.2,
  stompWave: 14,
  sweepIn: 6.4,
  sweepOut: 20.5,
  slam: 4.8,
  slamWave: 15,
  /** A shockwave's band half-width; a runner whose feet are this high over the terrace is clear of it. */
  waveBand: 0.9,
  waveClear: 0.55,
  /** The sweep's height: feet above this over the terrace clear it. */
  sweepClear: 1.05,
} as const;
/** How far out (m) a slam may land (the arm laid out straight; the crown terrace is 28 m to its edge). */
const MAX_SLAM = 21.6;
/** Mode timings (s). */
const T = {
  intro: 3.4,
  roar: 3.2,
  liftTell: 1.2,
  lift: 1.8,
  down: 2.0,
  riseTell: 1.5,
  rise: 2.4,
  fall: 2.6,
  freeze: 1.4,
  shuffle: 2.6,
  bellBack: 14,
} as const;

// ----- attacks --------------------------------------------------------------------------------------
const attack = (
  id: string,
  tell: number,
  active: number,
  recover: number,
  cooldown: number,
  heavy: boolean,
  shape: AttackDef['shape'],
): AttackDef => ({
  id,
  token: 'melee',
  tell,
  track: 0.6,
  active,
  recover,
  cooldown,
  heavy,
  dash: 0,
  reach: 0,
  arc: 0,
  high: 0,
  knock: 0,
  lift: 0,
  custom: true,
  shape,
});
const stomp = attack('stomp', 1.3, 0.24, 0.9, 1.6, true, {
  shape: 'ring',
  range: GK_REACH.stomp,
  width: GK_REACH.stomp,
});
const sweep = attack('sweep', 1.45, 1.0, 1.0, 2.0, false, {
  shape: 'arc',
  range: GK_REACH.sweepOut,
  width: 2.4,
});
// (its recovery is the rest on the terrace, set per difficulty when it lands)
const slam = attack('slam', 1.55, 0.3, 6, 2.4, true, {
  shape: 'ring',
  range: GK_REACH.slam,
  width: GK_REACH.slam,
});

// ----- per-enemy state ----------------------------------------------------------------------------
type Mode = 'statue' | 'intro' | 'fight' | 'rest' | 'roar' | 'stagger' | 'shuffle' | 'fall' | 'fallen';

interface Wave {
  x: number;
  z: number;
  r0: number;
  r1: number;
  t: number;
  dur: number;
  hit: boolean;
}

interface Target {
  tag: string;
  x: number;
  y: number;
  z: number;
  open: boolean;
  done: boolean;
}

interface GkState {
  body: BossBody;
  pose: GkPose;
  /** Pose vectors: now, last tick, and the one being eased toward. */
  j: Float64Array;
  prev: Float64Array;
  goal: Float64Array;
  mode: Mode;
  modeT: number;
  modeDur: number;
  phase: number;
  /** Hits each seal still needs (0: cut). */
  hp: Record<string, number>;
  /** The stance's facing (model yaw of the feet) and the torso's. */
  stance: number;
  turn: number;
  /** How long the runner has stood outside the arc it can turn to. */
  behind: number;
  /** The arm or foot the current attack uses (+1 right, -1 left), and where a slam lands (model). */
  side: number;
  aimX: number;
  aimZ: number;
  /** How far out the slam lands, so that the arm lies out straight on it (a ramp of one slope); -1: to fit. */
  restPy: number;
  /** Shuffle: stance before and after. */
  from: number;
  to: number;
  waves: Wave[];
  /** Bell ropes: world tie-off points, and seconds until each is back (0: hanging, ready). */
  ropes: V3[];
  bell: number[];
  /** Which way it kneels (its back to the runner, so the way up is right there). */
  kneel: number;
  /** The bell whose fall staggered it (-1: none) and seconds since. */
  rung: number;
  rungT: number;
  /** Published. */
  readonly targets: Target[];
  readonly boss: { -readonly [K in keyof BossState]: BossState[K] };
  finishing: boolean;
  /** The wardens' fight (phase two), if the zone has one. */
  wardens: Fight | null;
  /**
   * ch1-polish: a phase changed while the runner was up on the body (the seal on the shoulder was
   * just cut): nothing of it is solid until they are back down, so a limb rising through them
   * cannot fling them off the Tower; they drop.
   */
  rider: boolean;
}

const states = new WeakMap<Enemy, GkState>();
/** One body per fight per combat simulation (kept across the fight's resets). */
const bodies = new WeakMap<CombatSim, Map<string, BossBody>>();

/** For tests and the autopilot: the Gatekeeper's script state. */
export function gatekeeperState(e: Enemy) {
  return states.get(e) ?? null;
}

// ----- helpers ------------------------------------------------------------------------------------
const _v: V3 = { x: 0, y: 0, z: 0 };
const _w: V3 = { x: 0, y: 0, z: 0 };
const ease = (k: number) => {
  const t = clamp(k, 0, 1);
  return t * t * (3 - 2 * t);
};
const easeIn = (k: number) => clamp(k, 0, 1) ** 2.2;

/** World point → model space of the enemy (its yaw is its stance's frame of reference). */
function toModel(e: Enemy, x: number, z: number, out: { x: number; z: number }) {
  const dx = x - e.pos.x,
    dz = z - e.pos.z;
  const c = Math.cos(e.yaw),
    s = Math.sin(e.yaw);
  // model → world is rotation by +yaw about Y: world = (c·mx + s·mz, −s·mx + c·mz)
  out.x = c * dx - s * dz;
  out.z = s * dx + c * dz;
  return out;
}
function toWorld(e: Enemy, mx: number, my: number, mz: number, out: V3): V3 {
  const c = Math.cos(e.yaw),
    s = Math.sin(e.yaw);
  out.x = e.pos.x + c * mx + s * mz;
  out.y = e.pos.y + my;
  out.z = e.pos.z - s * mx + c * mz;
  return out;
}
/** Model-space point at distance r in direction `yaw` (yaw 0 = -Z). */
const dirX = (yaw: number) => -Math.sin(yaw);
const dirZ = (yaw: number) => -Math.cos(yaw);
/** A point given in a frame facing `yaw` (x to its right, z forward negative as ever) → model. */
function rot(yaw: number, x: number, z: number, o: { x: number; z: number }) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  o.x = c * x + s * z;
  o.z = -s * x + c * z;
  return o;
}
const _r = { x: 0, z: 0 };
const _m = { x: 0, z: 0 };

/** Ease the pose toward its goal at `rate` (1/s); angles take the short way round. */
function approach(st: GkState, dt: number, rate: number) {
  const k = 1 - Math.exp(-rate * dt);
  for (let i = 0; i < GK_J; i++) {
    const d =
      i === J.yaw || i === J.cyaw || i === J.fyawR || i === J.fyawL
        ? angleDelta(st.j[i], st.goal[i])
        : st.goal[i] - st.j[i];
    st.j[i] += d * k;
  }
}

/** Write the standing stance (feet planted at the stance) with the torso turned to `turn`. */
function stance(st: GkState, g: Float64Array, turn: number) {
  standPose(g, turn);
  const sy = st.stance;
  // the feet stay where the stance put them, facing its way
  rot(sy, GK.stanceX, 0, _r);
  g[J.arx] = _r.x;
  g[J.arz] = _r.z;
  rot(sy, -GK.stanceX, 0, _r);
  g[J.alx] = _r.x;
  g[J.alz] = _r.z;
  g[J.fyawR] = g[J.fyawL] = sy;
  // the pelvis turns at most so far over its feet; the chest takes the rest
  const over = angleDelta(sy, turn);
  const p = clamp(over, -0.8, 0.8);
  g[J.yaw] = sy + p;
  g[J.cyaw] = clamp(over - p, -0.7, 0.7);
  g[J.light] = 1;
}

// ----- the kind ------------------------------------------------------------------------------------
export const gatekeeper: EnemyKindDef = {
  kind: 'gatekeeper',
  health: 14,
  eliteHealth: 14,
  radius: 3,
  height: 30,
  // the body zone is never struck (it sits under the terrace): only seals and ropes can be cut
  hitY: -60,
  hitR: 0.01,
  mover: 'air',
  walk: 0,
  run: 0,
  accel: 0,
  turn: 0,
  sight: 80,
  fov: Math.PI,
  hearing: 40,
  alertTime: 0.5,
  wakeTime: T.intro,
  spawnTime: 0.5,
  poise: 1e9,
  staggerTime: 0,
  heavyStagger: 0,
  mass: 1e9,
  attacks: { stomp, sweep, slam },

  onSpawn(e, w) {
    const f = e.owner;
    let map = bodies.get(w);
    if (!map) bodies.set(w, (map = new Map()));
    let body = map.get(f.id);
    if (!body) map.set(f.id, (body = new BossBody(w.sim.physics, GK_BOXES, GK_BONES.length)));
    const phase = f.memory.get('gk.phase') ?? 0;
    const cut = f.memory.get('gk.cut') ?? 0;
    const hp: Record<string, number> = {};
    let gone = 0;
    GK_SEALS.forEach((s, i) => {
      hp[s.tag] = cut & (1 << i) ? 0 : SEAL_HP[s.tag];
      if (!hp[s.tag]) gone += SEAL_HP[s.tag];
    });
    e.health = e.maxHealth - gone;
    const ropes: V3[] = [];
    for (const p of e.spawn.line ?? []) if (p[3] === 'rope') ropes.push({ x: p[0], y: p[1], z: p[2] });
    const st: GkState = {
      body,
      pose: newGkPose(),
      j: new Float64Array(GK_J),
      prev: new Float64Array(GK_J),
      goal: new Float64Array(GK_J),
      mode: 'statue',
      modeT: 0,
      modeDur: 0,
      phase,
      hp,
      stance: 0,
      turn: 0,
      behind: 0,
      side: 1,
      aimX: 0,
      aimZ: -12,
      restPy: 8.8,
      from: 0,
      to: 0,
      waves: [],
      ropes,
      bell: ropes.map(() => 0),
      rung: -1,
      rungT: 0,
      kneel: 0,
      targets: [],
      boss: {
        name: 'The Gatekeeper',
        mode: 'statue',
        modeT: 0,
        phase,
        phases: 3,
        progress: 0,
        total: 0,
        next: '',
        targets: [],
        chase: null,
        joints: [],
        prevJoints: [],
      },
      finishing: false,
      wardens: null,
      rider: false,
    };
    for (const s of GK_SEALS)
      st.targets.push({ tag: s.tag, x: 0, y: 0, z: 0, open: false, done: hp[s.tag] === 0 });
    ropes.forEach((_, i) => st.targets.push({ tag: 'rope' + i, x: 0, y: 0, z: 0, open: false, done: false }));
    st.boss.targets = st.targets;
    // the fight named '<id>-wardens' in the same zone drops in during phase two
    st.wardens = w.fight(f.id + '-wardens') ?? null;
    states.set(e, st);
    // a statue, head bowed
    stance(st, st.goal, 0);
    statuePose(st.goal);
    st.j.set(st.goal);
    st.prev.set(st.goal);
    // hit zones: the seals, then the ropes (positions are set every tick)
    for (const s of GK_SEALS) e.addZone(s.tag, 0, -500, 0, s.r);
    for (let i = 0; i < ropes.length; i++) e.addZone('rope' + i, 0, -500, 0, 0.9);
    e.boss = st.boss;
    solveGk(st.j, st.pose);
    body.pose(st.pose.p, st.pose.q, e.pos, e.yaw, true);
    body.clear();
    publish(e, st, w);
  },

  passive(e) {
    const st = states.get(e);
    return !st || st.mode === 'statue' || st.mode === 'fall' || st.mode === 'fallen';
  },

  guardUp() {
    return false;
  },

  think(e, w, dt) {
    const st = states.get(e);
    if (!st || st.mode !== 'fight') return;
    const pl = w.player;
    toModel(e, pl.pos.x, pl.pos.z, _m);
    const ang = Math.atan2(-_m.x, -_m.z);
    const dist = Math.hypot(_m.x, _m.z);
    // the torso follows the runner (within what its stance allows)
    const reachable = Math.abs(angleDelta(st.stance, ang)) < 1.45;
    const want = reachable ? ang : st.stance + Math.sign(angleDelta(st.stance, ang)) * 1.45;
    const d = angleDelta(st.turn, want);
    const m = TURN[w.difficulty] * dt;
    st.turn += clamp(d, -m, m);
    st.behind = reachable ? 0 : st.behind + dt;
    if (st.behind > 1.6) {
      // it turns its stance toward the runner: a quarter turn, foot by foot
      startShuffle(e, st, w, Math.sign(angleDelta(st.stance, ang)));
      return;
    }
    if (e.attackCd > 0) return;
    const front = Math.abs(angleDelta(st.turn, ang)) < 1.15;
    // which foot is near (model positions of the ankles)
    const fr = Math.hypot(_m.x - st.j[J.arx], _m.z - st.j[J.arz]),
      fl = Math.hypot(_m.x - st.j[J.alx], _m.z - st.j[J.alz]);
    const near = Math.min(fr, fl);
    let pick = '';
    if (near < GK_REACH.stomp + 2.2) pick = 'stomp';
    else if (st.phase >= 1 && front && dist > 9 && dist < 21)
      pick = e.rng() < (st.phase === 1 ? 0.8 : 0.3) ? 'slam' : 'sweep';
    else if (front && dist > GK_REACH.sweepIn - 0.5 && dist < GK_REACH.sweepOut + 1) pick = 'sweep';
    if (!pick || !w.takeToken(e, 'melee')) return;
    if (pick === 'stomp') st.side = fr <= fl ? 1 : -1;
    else {
      // the arm on the runner's side of the torso
      const rel = angleDelta(st.turn, ang);
      st.side = rel > 0 ? -1 : 1;
    }
    if (pick === 'slam') aimSlam(e, st, w);
    w.beginAttack(e, pick);
  },

  resolve(e, b, r, w) {
    const st = states.get(e);
    r.damage = 0;
    r.blocked = true;
    if (!st) return;
    if (st.finishing) {
      r.damage = e.health;
      r.blocked = false;
      return;
    }
    const z = e.zones[b.zone];
    const tg = z ? st.targets.find((t) => t.tag === z.tag) : undefined;
    if (!tg || !tg.open) return;
    r.blocked = false;
    if (tg.tag.startsWith('rope')) {
      ringBell(e, st, w, Number(tg.tag.slice(4)));
      return;
    }
    st.hp[tg.tag]--;
    if (tg.tag === 'crown') {
      // the crown takes its cuts without bringing the body down until the last
      if (st.hp.crown <= 0) {
        st.hp.crown = 0;
        startFall(e, st, w);
      }
      r.damage = st.hp.crown > 0 ? 1 : 0;
      return;
    }
    r.damage = 1;
    if (st.hp[tg.tag] <= 0) {
      st.hp[tg.tag] = 0;
      w.sim.fire(`boss:${e.owner.id}:seal`);
      if (tg.tag === 'shoulderL') {
        // the left shoulder's seal holds the shard: it comes out into the runner's hand
        const sh = w.sim.data.campaign?.shard;
        if (sh && !sh.taken) {
          const p = w.player.pos;
          sh.p[0] = p.x;
          sh.p[1] = p.y + w.player.height / 2;
          sh.p[2] = p.z;
        }
      }
      if (st.phase === 0 && ANKLES.every((t) => st.hp[t] === 0)) nextPhase(e, st, w, 1);
      else if (st.phase === 1 && (tg.tag === 'shoulderR' || tg.tag === 'shoulderL')) nextPhase(e, st, w, 2);
    }
  },

  onTick(e, w, dt) {
    const st = states.get(e);
    if (!st) return;
    st.prev.set(st.j);
    st.modeT += dt;
    if (e.attack === 'slam') {
      // the slam follows the runner for the first part of its wind-up, then its aim is fixed
      if (e.phase === 'windup' && e.phaseT < e.phaseDur * slam.track) {
        aimSlam(e, st, w);
        st.restPy = -1;
      } else if (st.restPy < 0) fitRest(st);
      // its recovery is the rest on the terrace, then the push back up
      if (e.phase === 'recover' && e.phaseT <= dt + 1e-9)
        e.phaseDur = restFor(st, w.difficulty) + T.liftTell + T.lift;
    } else if (st.mode === 'rest') st.mode = 'fight';
    tickMode(e, st, w, dt);
    // shockwaves, bells
    tickWaves(e, st, w, dt);
    for (let i = 0; i < st.bell.length; i++) if (st.bell[i] > 0) st.bell[i] = Math.max(0, st.bell[i] - dt);
    if (st.rung >= 0) st.rungT += dt;
    // the body follows the pose
    solveGk(st.j, st.pose);
    st.body.pose(st.pose.p, st.pose.q, e.pos, e.yaw);
    colliders(e, st, w);
    st.body.sync(w.sim.dead ? null : w.player);
    publish(e, st, w);
  },
};

// ----- modes ------------------------------------------------------------------------------------------
function setMode(st: GkState, mode: Mode, dur = 0) {
  st.mode = mode;
  st.modeT = 0;
  st.modeDur = dur;
}

function tickMode(e: Enemy, st: GkState, w: CombatSim, dt: number) {
  const g = st.goal;
  switch (st.mode) {
    case 'statue': {
      stance(st, g, st.stance);
      statuePose(g);
      approach(st, dt, 6);
      if (e.phase === 'alert') {
        // a fight already begun (a phase restarted) wakes quickly
        const again = e.owner.memory.has('gk.seen');
        setMode(st, 'intro', again ? 1.1 : T.intro);
        e.owner.memory.set('gk.seen', 1);
        w.setPhase(e, 'recover', st.modeDur);
        w.sim.fire(`boss:${e.owner.id}:${again ? 'again' : 'wake'}`);
      }
      return;
    }
    case 'intro': {
      // it lifts its head, the light comes up in its eyes and seams, and it stands
      const k = st.modeT / st.modeDur;
      stance(st, g, st.turn);
      statuePose(g);
      const up = ease((k - 0.25) / 0.6);
      g[J.hpitch] = 0.55 * (1 - up) - 0.25 * Math.sin(Math.PI * up);
      g[J.pitch] = 0.18 * (1 - up) + 0.06 * up;
      g[J.py] = GK.standY - 0.8 * (1 - up);
      g[J.light] = ease(k / 0.5);
      // arms open a little, as a gate does
      g[J.wrx] += 1.6 * up;
      g[J.wlx] -= 1.6 * up;
      approach(st, dt, 4);
      if (st.modeT >= st.modeDur) beginPhase(e, st, w);
      return;
    }
    case 'roar': {
      const k = st.modeT / st.modeDur;
      stance(st, g, st.turn);
      const up = Math.sin(Math.PI * clamp(k * 1.2, 0, 1));
      g[J.pitch] = -0.22 * up;
      g[J.hpitch] = -0.5 * up;
      rot(st.turn, 12, -2, _r);
      g[J.wrx] = _r.x;
      g[J.wrz] = _r.z;
      g[J.wry] = 4 + 14 * up;
      rot(st.turn, -12, -2, _r);
      g[J.wlx] = _r.x;
      g[J.wlz] = _r.z;
      g[J.wly] = 4 + 14 * up;
      g[J.elbowR] = g[J.elbowL] = 1;
      approach(st, dt, 3);
      if (st.modeT >= st.modeDur) beginPhase(e, st, w);
      return;
    }
    case 'shuffle': {
      const k = st.modeT / st.modeDur;
      const a = st.from + (st.to - st.from) * ease(k);
      // first the foot on the side it turns toward, then the other
      stance(st, g, a);
      const first = st.side > 0 ? 'L' : 'R';
      for (const foot of ['R', 'L'] as const) {
        const ph = foot === first ? clamp(k / 0.5, 0, 1) : clamp((k - 0.5) / 0.5, 0, 1);
        const sx = foot === 'R' ? 1 : -1;
        const fa = st.from + (st.to - st.from) * ease(ph);
        rot(fa, sx * GK.stanceX, 0, _r);
        g[foot === 'R' ? J.arx : J.alx] = _r.x;
        g[foot === 'R' ? J.arz : J.alz] = _r.z;
        g[foot === 'R' ? J.ary : J.aly] = GK.ankle + 3.2 * Math.sin(Math.PI * ph);
        g[foot === 'R' ? J.fyawR : J.fyawL] = fa;
      }
      st.turn = a;
      approach(st, dt, 10);
      if (st.modeT >= st.modeDur) {
        st.stance = st.to;
        st.behind = 0;
        setMode(st, 'fight');
        w.setPhase(e, 'pursue');
      }
      return;
    }
    case 'stagger': {
      tickStagger(e, st, w, dt);
      return;
    }
    case 'fall': {
      const k = st.modeT / st.modeDur;
      fallPose(st, g, ease(k));
      approach(st, dt, 5);
      if (st.modeT >= st.modeDur) {
        setMode(st, 'fallen', T.freeze);
        w.sim.fire(`boss:${e.owner.id}:stall`);
      }
      return;
    }
    case 'fallen': {
      // held still as the Stall takes it; the light runs out and the stone comes in
      const k = st.modeT / st.modeDur;
      st.j[J.stone] = ease(k);
      st.j[J.light] = 1 - ease(k);
      if (st.modeT >= st.modeDur && !st.finishing) {
        st.finishing = true;
        const b = newBlow();
        b.by = 'edge';
        b.damage = e.health;
        b.heavy = true;
        b.pierce = true;
        b.zone = 0;
        b.fx = e.pos.x;
        b.fy = e.pos.y;
        b.fz = e.pos.z + 1;
        w.strike(e, b);
      }
      return;
    }
    case 'rest':
    case 'fight':
      fightPose(e, st, w, dt);
      return;
  }
}

/** The phase begins (after the intro, a roar, or a restart). */
function beginPhase(e: Enemy, st: GkState, w: CombatSim) {
  setMode(st, 'fight');
  w.setPhase(e, 'pursue');
  e.attackCd = 0.8;
  w.sim.fire(`boss:${e.owner.id}:phase${st.phase + 1}`);
  // phase two: the wardens drop in (again, after a lost attempt)
  const wd = st.wardens;
  if (st.phase === 1 && wd) {
    if (wd.state === 'clear') wd.restart();
    wd.start();
  }
}

function nextPhase(e: Enemy, st: GkState, w: CombatSim, phase: number) {
  st.phase = phase;
  // what is beaten stays beaten: the seals cut so far are kept across a lost attempt
  let cut = 0;
  GK_SEALS.forEach((s, i) => {
    if (st.hp[s.tag] === 0) cut |= 1 << i;
  });
  e.owner.memory.set('gk.phase', phase);
  e.owner.memory.set('gk.cut', cut);
  w.dropToken(e);
  e.attack = '';
  st.waves.length = 0;
  setMode(st, 'roar', T.roar);
  w.setPhase(e, 'recover', T.roar + 0.1);
  // ch1-polish: whoever is up on it drops straight down (their run along the arm is stopped)
  const pl = w.player;
  if (pl.pos.y - e.pos.y > 1.5) {
    st.rider = true;
    pl.launch(pl.vel.x * 0.15, Math.min(0, pl.vel.y), pl.vel.z * 0.15, false);
  }
}

function startShuffle(e: Enemy, st: GkState, w: CombatSim, dir: number) {
  st.from = st.stance;
  st.to = st.stance + dir * (Math.PI / 2);
  st.side = dir;
  setMode(st, 'shuffle', T.shuffle);
  w.setPhase(e, 'recover', T.shuffle + 0.1);
}

function ringBell(e: Enemy, st: GkState, w: CombatSim, i: number) {
  if (st.bell[i] > 0 || st.mode === 'stagger' || st.phase !== 2) return;
  if (st.mode === 'rest') st.mode = 'fight';
  st.bell[i] = T.bellBack;
  st.rung = i;
  st.rungT = 0;
  // it goes down facing away from the runner: its rear leg and back toward them
  toModel(e, w.player.pos.x, w.player.pos.z, _m);
  st.kneel = Math.atan2(-_m.x, -_m.z) + Math.PI;
  w.sim.fire(`boss:${e.owner.id}:bell`);
  // whatever it was doing, it is staggered: down to its knees, facing the bell that fell
  w.dropToken(e);
  e.attack = '';
  st.waves.length = 0;
  const total = T.down + STAGGER[w.difficulty] + T.riseTell + T.rise;
  setMode(st, 'stagger', total);
  w.setPhase(e, 'recover', total + 0.1);
}

function startFall(e: Enemy, st: GkState, w: CombatSim) {
  // it throws its head back: whoever cut the crown is thrown clear, down onto the terrace behind it
  const pl = w.player;
  if (pl.pos.y - e.pos.y > 2) {
    rot(st.kneel, 0, 13, _r);
    toWorld(e, _r.x, 0, _r.z, _v);
    const dx = _v.x - pl.pos.x,
      dz = _v.z - pl.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const sp = Math.min(13, d / 1.1);
    pl.launch((dx / d) * sp, 8, (dz / d) * sp, false);
  }
  w.dropToken(e);
  e.attack = '';
  st.waves.length = 0;
  setMode(st, 'fall', T.fall);
  w.setPhase(e, 'recover', T.fall + T.freeze + 5);
  w.sim.fire(`boss:${e.owner.id}:fall`);
}

function aimSlam(e: Enemy, st: GkState, w: CombatSim) {
  const pl = w.player;
  // where the runner will be by the time the arm comes down, held to where an arm can rest
  const k = 0.45 * w.tune.lead;
  toModel(e, pl.pos.x + pl.vel.x * k, pl.pos.z + pl.vel.z * k, _m);
  let a = Math.atan2(-_m.x, -_m.z);
  a = st.turn + clamp(angleDelta(st.turn, a), -0.9, 0.9);
  const r = clamp(Math.hypot(_m.x, _m.z), 12, 18.5);
  st.aimX = dirX(a) * r;
  st.aimZ = dirZ(a) * r;
}

// ----- poses --------------------------------------------------------------------------------------------
function statuePose(g: Float64Array) {
  g[J.hpitch] = 0.55;
  g[J.pitch] = 0.18;
  g[J.py] = GK.standY - 0.8;
  g[J.light] = 0;
}

/** Standing, attacking, resting on an arm: the fight's poses, driven by the attack being made. */
function fightPose(e: Enemy, st: GkState, w: CombatSim, dt: number) {
  const g = st.goal;
  stance(st, g, st.turn);
  let rate = 3.2;
  const s = st.side;
  if (e.attack === 'stomp') {
    const ph = e.phase;
    const k = e.phaseDur > 0 ? e.phaseT / e.phaseDur : 1;
    const foot = s > 0 ? 'R' : 'L';
    // weight onto the other foot, the stomping foot drawn high, then driven down
    g[J.px] = -s * 1.8;
    g[J.roll] = s * 0.08;
    g[J.py] = GK.standY - 0.8;
    const lift = ph === 'windup' ? ease(k / 0.7) : ph === 'attack' ? 1 - easeIn(k) : 0;
    const ay = GK.ankle + 7.2 * lift;
    if (ph === 'windup' || ph === 'attack') {
      st.goal[foot === 'R' ? J.ary : J.aly] = ay;
      // (the foot itself moves exactly: what is drawn is where it lands)
      st.j[foot === 'R' ? J.ary : J.aly] = ay;
      g[foot === 'R' ? J.fpitchR : J.fpitchL] = 0.25 * lift;
    }
    rate = 5;
  } else if (e.attack === 'sweep') {
    const ph = e.phase;
    const k = e.phaseDur > 0 ? e.phaseT / e.phaseDur : 1;
    // the arm drawn back across to its own side, then swept round in front at knee height
    const a0 = st.turn - s * 1.7,
      a1 = st.turn + s * 0.75;
    const sw = ph === 'windup' ? 0 : ph === 'attack' ? ease(k) : 1;
    const a = a0 + (a1 - a0) * sw;
    const r = 14.5;
    const reach = ph === 'windup' ? ease(k / 0.6) : ph === 'attack' ? 1 : 1 - ease(e.phaseT / 0.8);
    g[J.py] = GK.standY - 2.4 * reach;
    g[J.pitch] = 0.06 + 0.42 * reach;
    g[J.cyaw] = clamp(angleDelta(g[J.yaw], a) * 0.5, -0.7, 0.7) * reach;
    const wx = dirX(a) * r,
      wz = dirZ(a) * r;
    const W = s > 0 ? J.wrx : J.wlx;
    const tx = g[W] + (wx - g[W]) * reach,
      tz = g[W + 2] + (wz - g[W + 2]) * reach,
      ty = g[W + 1] + (1.7 - g[W + 1]) * reach;
    g[W] = tx;
    g[W + 1] = ty;
    g[W + 2] = tz;
    if (ph === 'attack') {
      st.j[W] = tx;
      st.j[W + 1] = ty;
      st.j[W + 2] = tz;
    }
    g[s > 0 ? J.elbowR : J.elbowL] = 1;
    rate = 4.5;
  } else if (e.attack === 'slam') {
    const ph = e.phase;
    const k = e.phaseDur > 0 ? e.phaseT / e.phaseDur : 1;
    const a = Math.atan2(-st.aimX, -st.aimZ);
    const W = s > 0 ? J.wrx : J.wlx;
    if (ph === 'windup') {
      // the arm raised high over its shoulder, the body rearing back
      const up = ease(k / 0.55);
      g[J.pitch] = -0.12 * up;
      g[J.yaw] = a + s * 0.25;
      g[J.cyaw] = 0;
      rot(a, s * 9, 2.5, _r);
      g[W] = _r.x;
      g[W + 1] = 4 + 26 * up;
      g[W + 2] = _r.z;
      g[s > 0 ? J.elbowR : J.elbowL] = 0.6;
      rate = 3.5;
    } else {
      // down on the aim, and resting there
      restPose(st, g, a, s);
      if (ph === 'attack') {
        const d = easeIn(k);
        st.j[W] = st.prev[W] + (g[W] - st.prev[W]) * d;
        st.j[W + 1] = st.prev[W + 1] + (g[W + 1] - st.prev[W + 1]) * d;
        st.j[W + 2] = st.prev[W + 2] + (g[W + 2] - st.prev[W + 2]) * d;
        rate = 9;
      } else {
        // the rest: still; then a shudder; then it pushes itself back up
        const rest = restFor(st, w.difficulty);
        const t = e.phaseT;
        st.mode = t < rest + T.liftTell + T.lift ? 'rest' : 'fight';
        if (t < rest) rate = 6;
        else if (t < rest + T.liftTell) {
          // the tell: it gathers itself, shoulders rising a little (away from the ground: nothing
          // under the arm is pressed down), its light swelling
          rate = 6;
          const q = (t - rest) / T.liftTell;
          g[J.py] += 0.45 * ease(q);
          g[J.cpitch] -= 0.05 * ease(q);
        } else {
          const q = (t - rest - T.liftTell) / T.lift;
          stance(st, g, st.turn);
          rate = 1.2 + 3 * q;
        }
      }
    }
  }
  approach(st, dt, rate);
}

/** Leaning on one arm, its hand flat on the terrace at the aim. */
function restPose(st: GkState, g: Float64Array, a: number, s: number) {
  rot(a, s * 1.2, -1.2, _r);
  g[J.px] = _r.x;
  g[J.pz] = _r.z;
  g[J.py] = 7.4;
  g[J.yaw] = a + s * 0.12;
  g[J.pitch] = 0.95;
  g[J.roll] = -s * 0.1;
  g[J.cpitch] = 0.15;
  g[J.cyaw] = -s * 0.15;
  g[J.hpitch] = -0.35;
  const W = s > 0 ? J.wrx : J.wlx,
    O = s > 0 ? J.wlx : J.wrx;
  const r = Math.hypot(st.aimX, st.aimZ) || 1;
  // the wrist a little short of the aim, so the hand's palm lies on it (low: a stride and a vault
  // onto the back of the hand)
  g[W] = st.aimX - (st.aimX / r) * 1.2;
  g[W + 1] = 0.75;
  g[W + 2] = st.aimZ - (st.aimZ / r) * 1.2;
  g[s > 0 ? J.palmR : J.palmL] = 1;
  g[s > 0 ? J.elbowR : J.elbowL] = 2;
  rot(a, -s * 8.5, -5, _r);
  g[O] = _r.x;
  g[O + 1] = 5.5;
  g[O + 2] = _r.z;
}

const _fit = new Float64Array(GK_J);
const _fitPose = newGkPose();
/**
 * How far out along its aim the slam must land for the arm to lie out nearly straight from the
 * shoulder: one even slope to run up, its top face flat across. The slam keeps the direction it
 * was aimed in and lands at that distance (the arm's whole length comes down across the terrace,
 * and its marker shows it). Once per slam, when its aim is fixed.
 */
function fitRest(st: GkState) {
  const a = Math.atan2(-st.aimX, -st.aimZ);
  const s = st.side;
  const L = (GK.upper + GK.fore) * 0.99;
  let lo = 8,
    hi = 26;
  for (let i = 0; i < 14; i++) {
    const r = (lo + hi) / 2;
    st.aimX = dirX(a) * r;
    st.aimZ = dirZ(a) * r;
    stance(st, _fit, st.turn);
    restPose(st, _fit, a, s);
    solveGk(_fit, _fitPose);
    const sh = _fitPose.p[s > 0 ? B.upR : B.upL];
    const W = s > 0 ? J.wrx : J.wlx;
    const d = Math.hypot(_fit[W] - sh.x, _fit[W + 1] - sh.y, _fit[W + 2] - sh.z);
    if (d < L) lo = r;
    else hi = r;
  }
  // (never further out than the terrace allows a runner to come at the hand from beyond it)
  const r = Math.min((lo + hi) / 2, MAX_SLAM);
  st.aimX = dirX(a) * r;
  st.aimZ = dirZ(a) * r;
  st.restPy = r;
}

/** Down on one knee, bowed forward over braced arms: its rear thigh and back a ramp to its head. */
export function kneelPose(g: Float64Array | number[], a: number) {
  // facing a; the right leg forward, the left knee down behind
  const set = (ix: number, iz: number, x: number, z: number) => {
    rot(a, x, z, _r);
    g[ix] = _r.x;
    g[iz] = _r.z;
  };
  set(J.px, J.pz, 0, 2.6);
  g[J.py] = 5.0;
  g[J.yaw] = a;
  g[J.pitch] = 1.05;
  g[J.roll] = 0;
  g[J.cpitch] = 0.1;
  g[J.cyaw] = 0;
  g[J.hpitch] = -0.4;
  g[J.hyaw] = 0;
  set(J.arx, J.arz, 5.8, -4.5);
  g[J.ary] = GK.ankle;
  // (the rear leg stretched out straight behind: from its heel up to the hip, one gentle ramp)
  set(J.alx, J.alz, -5.0, 15.5);
  g[J.aly] = 0.9;
  g[J.kneelR] = 0;
  g[J.kneelL] = 1;
  g[J.fyawR] = a;
  g[J.fyawL] = a + Math.PI;
  g[J.fpitchR] = 0;
  g[J.fpitchL] = 0;
  set(J.wrx, J.wrz, 8.5, -12.5);
  g[J.wry] = 0.75;
  set(J.wlx, J.wlz, -8.5, -12.5);
  g[J.wly] = 0.75;
  g[J.palmR] = g[J.palmL] = 1;
  g[J.elbowR] = g[J.elbowL] = 2;
}

function tickStagger(e: Enemy, st: GkState, w: CombatSim, dt: number) {
  const g = st.goal;
  const t = st.modeT;
  const hold = STAGGER[w.difficulty];
  const a = st.kneel;
  if (t < T.down) {
    stance(st, g, st.turn);
    kneelPose(g, a);
    approach(st, dt, 2.2);
  } else if (t < T.down + hold + T.riseTell) {
    kneelPose(g, a);
    // the tell before it rises: it lifts a little off its knees (up, away from anyone under it)
    if (t > T.down + hold) g[J.py] += 0.5 * ease((t - T.down - hold) / T.riseTell);
    approach(st, dt, 7);
  } else {
    stance(st, g, st.turn);
    const q = (t - T.down - hold - T.riseTell) / T.rise;
    approach(st, dt, 0.8 + 3 * q);
  }
  if (t >= st.modeDur) {
    setMode(st, 'fight');
    // it rises into the stance it knelt in
    st.stance = st.kneel;
    st.turn = st.stance;
    w.setPhase(e, 'pursue');
    e.attackCd = 1;
  }
}

/** Rearing up and back off its knees, toppling: k 0..1 (frozen at 1). */
export function fallPose(st: { kneel: number }, g: Float64Array | number[], k: number) {
  const a = st.kneel;
  const set = (ix: number, iz: number, x: number, z: number) => {
    rot(a, x, z, _r);
    g[ix] = _r.x;
    g[iz] = _r.z;
  };
  set(J.px, J.pz, 0, 2.6 + 3.4 * k);
  g[J.py] = 5 + 6.4 * k;
  g[J.yaw] = a + 0.18 * k;
  g[J.pitch] = 1.05 - 1.6 * k;
  g[J.roll] = 0.14 * k;
  g[J.cpitch] = 0.1 - 0.35 * k;
  g[J.cyaw] = -0.2 * k;
  g[J.hpitch] = -0.4 - 0.5 * k;
  // arms flung up and out
  set(J.wrx, J.wrz, 8.5 + 6 * k, -12.5 + 14 * k);
  g[J.wry] = 1.35 + 22 * k;
  set(J.wlx, J.wlz, -8.5 - 7 * k, -12.5 + 11 * k);
  g[J.wly] = 1.35 + 18 * k;
  g[J.palmR] = g[J.palmL] = 1 - k;
  // the front foot slips, the rear knee buckles under it
  set(J.arx, J.arz, 5.8 + 0.8 * k, -4.5 + 3 * k);
  g[J.ary] = GK.ankle + 2.4 * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - k * 0.6);
  set(J.alx, J.alz, -5.2, 12.5 - 2 * k);
  g[J.aly] = 0.9;
  g[J.kneelL] = 1 - 0.4 * k;
}

// ----- damage ---------------------------------------------------------------------------------------------
const _p = { x: 0, z: 0 };

/** The runner's feet over the terrace (m). */
const lift = (e: Enemy, w: CombatSim) => w.player.pos.y - e.pos.y;

/** During an attack's delivery: the strike itself, as the sweep passes or as a stomp or slam lands. */
function strikeTick(e: Enemy, w: CombatSim) {
  const st = states.get(e);
  const pl = w.player;
  if (st && e.attack && !e.hitDone && !w.sim.dead) {
    toModel(e, pl.pos.x, pl.pos.z, _p);
    const up = lift(e, w);
    if (e.attack === 'sweep') {
      const s = st.side;
      const a0 = st.turn - s * 1.7,
        a1 = st.turn + s * 0.75;
      const k = ease(e.phaseT / e.phaseDur);
      const a = a0 + (a1 - a0) * k;
      const pa = Math.atan2(-_p.x, -_p.z),
        r = Math.hypot(_p.x, _p.z);
      // the hand's edge passing the runner's bearing, the runner inside the band and low enough
      const off = angleDelta(a, pa) * s;
      if (
        r > GK_REACH.sweepIn &&
        r < GK_REACH.sweepOut &&
        off < 0.06 &&
        off > -0.22 &&
        up < GK_REACH.sweepClear
      ) {
        e.hitDone = true;
        const fx = pl.pos.x - (pl.pos.z - e.pos.z) * s * 0.1;
        w.hurtRunner(false, fx, pl.pos.y + 1, pl.pos.z + (pl.pos.x - e.pos.x) * s * 0.1, 9, 4);
      }
    } else if (e.phaseT >= e.phaseDur - 1e-6) {
      const stompR = e.attack === 'stomp';
      const fx = stompR ? (st.side > 0 ? st.j[J.arx] : st.j[J.alx]) : st.aimX;
      const fz = stompR ? (st.side > 0 ? st.j[J.arz] : st.j[J.alz]) : st.aimZ;
      const R = stompR ? GK_REACH.stomp : GK_REACH.slam;
      e.hitDone = true;
      toWorld(e, fx, 0, fz, _v);
      if (Math.hypot(_p.x - fx, _p.z - fz) < R + 0.35 && up < 3) w.hurtRunner(true, _v.x, _v.y, _v.z, 12, 6);
      st.waves.push({
        x: fx,
        z: fz,
        r0: R,
        r1: stompR ? GK_REACH.stompWave : GK_REACH.slamWave,
        t: 0,
        dur: stompR ? 0.55 : 0.65,
        hit: false,
      });
      w.sim.fire(`boss:${e.owner.id}:quake`);
    }
  }
}
stomp.during = sweep.during = slam.during = (e, w) => strikeTick(e, w);

function tickWaves(e: Enemy, st: GkState, w: CombatSim, dt: number) {
  const pl = w.player;
  // shockwave rings: a runner on the ground in the passing band is struck (a jump clears it)
  for (let i = st.waves.length - 1; i >= 0; i--) {
    const wv = st.waves[i];
    wv.t += dt;
    if (wv.t >= wv.dur) {
      st.waves.splice(i, 1);
      continue;
    }
    if (wv.hit || w.sim.dead) continue;
    const r = wv.r0 + (wv.r1 - wv.r0) * (wv.t / wv.dur);
    toModel(e, pl.pos.x, pl.pos.z, _p);
    const d = Math.hypot(_p.x - wv.x, _p.z - wv.z);
    if (Math.abs(d - r) < GK_REACH.waveBand && lift(e, w) < GK_REACH.waveClear) {
      wv.hit = true;
      toWorld(e, wv.x, 0, wv.z, _w);
      w.hurtRunner(false, _w.x, _w.y, _w.z, 6, 3);
    }
  }
}

// ----- the body as terrain ---------------------------------------------------------------------------
/** Which boxes are solid now: limbs at rest are, limbs that are attacking or moving fast are not. */
function colliders(e: Enemy, st: GkState, w: CombatSim) {
  const want = st.body.want;
  // by bone; boxes are one per bone, in bone order
  const on = (bone: number, v: boolean) => {
    for (let i = 0; i < GK_BOXES.length; i++) if (GK_BOXES[i].bone === bone) want[i] = v;
  };
  const all = (v: boolean) => want.fill(v);
  const legs = (v: boolean) => {
    for (const b of [B.thighR, B.shinR, B.footR, B.thighL, B.shinL, B.footL]) on(b, v);
  };
  const arm = (s: number, v: boolean) => {
    for (const b of s > 0 ? [B.upR, B.foreR, B.handR] : [B.upL, B.foreL, B.handL]) on(b, v);
  };
  const trunk = (v: boolean) => {
    on(B.pelvis, v);
    on(B.chest, v);
    on(B.head, v);
  };
  all(false);
  if (!e.alive) {
    // fallen and frozen: stone
    all(true);
    return;
  }
  // ch1-polish: a runner it carried when the phase changed: nothing solid until they are down
  if (st.rider) {
    if (w.player.pos.y - e.pos.y > 1.2 && st.mode === 'roar') return;
    st.rider = false;
  }
  switch (st.mode) {
    case 'statue':
    case 'intro':
    case 'roar':
      legs(true);
      return;
    case 'shuffle':
      // only the planted foot's leg (the other is in the air)
      legs(true);
      if (st.modeT / st.modeDur < 0.5 === st.side > 0)
        for (const b of [B.thighL, B.shinL, B.footL]) on(b, false);
      else for (const b of [B.thighR, B.shinR, B.footR]) on(b, false);
      return;
    case 'stagger': {
      const t = st.modeT;
      if (t >= T.down - 0.15 && t < st.modeDur - T.rise) {
        // kneeling, until it begins to rise (then whoever is on it drops off, not flung): its back,
        // rear leg and arms
        all(true);
      } else legs(true);
      return;
    }
    case 'fall':
      // rearing back (the runner was thrown clear as it began): nothing solid moves through the air
      return;
    case 'fallen':
      all(true);
      return;
    case 'rest':
    case 'fight': {
      legs(true);
      if (e.attack === 'stomp' && (e.phase === 'windup' || e.phase === 'attack')) {
        for (const b of st.side > 0 ? [B.thighR, B.shinR, B.footR] : [B.thighL, B.shinL, B.footL])
          on(b, false);
      }
      if (e.attack === 'slam' && e.phase === 'recover') {
        // the arm on the terrace is a way up, and so is the leaning body (until it is fully up again)
        // (it does not carry anyone up as it pushes itself upright: once it starts to lift, whoever
        // is still on the arm drops to the terrace rather than being flung off the Tower)
        const rest = restFor(st, w.difficulty);
        if (e.phaseT > 0.6 && e.phaseT < rest + T.liftTell) {
          arm(st.side, true);
          trunk(true);
        }
      }
      return;
    }
  }
}

// ----- what presentation reads ----------------------------------------------------------------------
function publish(e: Enemy, st: GkState, w: CombatSim) {
  const b = st.boss;
  b.mode = st.mode;
  b.modeT = st.modeT;
  b.phase = st.phase;
  // seals
  for (let i = 0; i < GK_SEALS.length; i++) {
    const s = GK_SEALS[i],
      t = st.targets[i];
    st.body.point(s.bone, s.c[0], s.c[1], s.c[2], _v);
    t.x = _v.x;
    t.y = _v.y;
    t.z = _v.z;
    t.done = st.hp[s.tag] === 0;
    const isAnkle = ANKLES.includes(s.tag);
    const isShoulder = s.tag === 'shoulderR' || s.tag === 'shoulderL';
    t.open =
      !t.done &&
      e.alive &&
      ((st.phase === 0 && isAnkle && (st.mode === 'fight' || st.mode === 'rest')) ||
        (st.phase === 1 && isShoulder && st.mode === 'rest' && (s.tag === 'shoulderR') === st.side > 0) ||
        (st.phase === 2 &&
          s.tag === 'crown' &&
          st.mode === 'stagger' &&
          st.modeT > T.down - 0.3 &&
          st.modeT < st.modeDur - T.rise));
    const z = e.zones[1 + i];
    place(e, z, t.open ? _v.x : e.pos.x, t.open ? _v.y : e.pos.y - 500, t.open ? _v.z : e.pos.z);
  }
  // the left shoulder seal carries the shard inside it until it is cut
  const sh = w.sim.data.campaign?.shard;
  if (sh && !sh.taken && st.hp.shoulderL > 0) {
    st.body.point(B.upL, 0.4, -1.6, 0, _w);
    sh.p[0] = _w.x;
    sh.p[1] = _w.y;
    sh.p[2] = _w.z;
  }
  // ropes
  for (let i = 0; i < st.ropes.length; i++) {
    const t = st.targets[GK_SEALS.length + i];
    const rp = st.ropes[i];
    t.x = rp.x;
    t.y = rp.y;
    t.z = rp.z;
    t.done = st.bell[i] > 0;
    t.open = e.alive && st.phase === 2 && (st.mode === 'fight' || st.mode === 'rest') && st.bell[i] <= 0;
    const z = e.zones[1 + GK_SEALS.length + i];
    place(e, z, rp.x, t.open ? rp.y : rp.y - 500, rp.z);
  }
  // the bar: seal cuts in this phase, and over the fight
  const need = (tags: string[]) => tags.reduce((a, t) => a + SEAL_HP[t], 0);
  const left = (tags: string[]) => tags.reduce((a, t) => a + st.hp[t], 0);
  let progress: number;
  if (st.phase === 0) progress = 1 - left(ANKLES) / need(ANKLES);
  else if (st.phase === 1) progress = 1 - Math.min(st.hp.shoulderR, st.hp.shoulderL) / 3;
  else progress = 1 - st.hp.crown / 3;
  b.progress = st.mode === 'roar' ? 0 : progress;
  b.total = (st.phase + (st.mode === 'roar' ? 0 : progress)) / 3;
  if (!e.alive || st.mode === 'fallen') b.total = 1;
  b.next =
    st.mode === 'statue' || st.mode === 'intro'
      ? ''
      : st.mode === 'fall' || st.mode === 'fallen'
        ? ''
        : st.phase === 0
          ? 'Cut the ankle seals'
          : st.phase === 1
            ? st.mode === 'rest'
              ? 'Run up its arm, cut the shoulder seal'
              : 'Bait a slam, then climb the arm'
            : st.mode === 'stagger'
              ? 'Up its back, cut the crown'
              : 'Cut a bell rope';
  b.joints = st.j;
  b.prevJoints = st.prev;
}

/** Put hit zone `z` at a world point (zones are offsets in the enemy's frame). */
function place(e: Enemy, z: Enemy['zones'][number] | undefined, x: number, y: number, wz: number) {
  if (!z) return;
  const c = Math.cos(e.yaw),
    s = Math.sin(e.yaw);
  const dx = x - e.pos.x,
    dz = wz - e.pos.z;
  // placeZones: world = pos + (c·ox − s·oz, oy, −s·ox − c·oz)
  z.ox = c * dx - s * dz;
  z.oz = -s * dx - c * dz;
  z.oy = y - e.pos.y;
}

// ----- what its views read --------------------------------------------------------------------------------
/** A ground marker of where a blow or a shockwave is going to land (world space, on the terrace). */
export interface GkMark {
  /** disc / band: a ring from r0 to r1; sweep: the band r0..r1 across `half` radians each side of `yaw`. */
  shape: 'disc' | 'band' | 'sweep';
  x: number;
  y: number;
  z: number;
  yaw: number;
  r0: number;
  r1: number;
  half: number;
  /** 0..1 through the wind-up (the marker fills as the blow comes). */
  fill: number;
  /** Sweep: which way the hand travels across the marker (+1 toward its right edge). */
  dir: number;
  /** 0..1: 1 for the blow itself, less for what follows it (the wave's reach). */
  strong: number;
  attack: string;
}

export const newGkMark = (): GkMark => ({
  shape: 'disc',
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  r0: 0,
  r1: 0,
  half: Math.PI,
  fill: 0,
  dir: 1,
  strong: 1,
  attack: '',
});

/**
 * The markers for what it is winding up or delivering and for the shockwaves on their way out.
 * Fills `out` (grown as needed) and returns how many. Read-only.
 */
export function gatekeeperMarks(e: Enemy, out: GkMark[]): number {
  const st = states.get(e);
  if (!st || !e.alive) return 0;
  let n = 0;
  const next = () => (out[n] ??= newGkMark());
  const put = (
    m: GkMark,
    shape: GkMark['shape'],
    mx: number,
    mz: number,
    r0: number,
    r1: number,
    fill: number,
    strong: number,
  ) => {
    toWorld(e, mx, 0, mz, _w);
    m.shape = shape;
    m.x = _w.x;
    m.y = e.pos.y;
    m.z = _w.z;
    m.yaw = 0;
    m.r0 = r0;
    m.r1 = r1;
    m.half = Math.PI;
    m.fill = fill;
    m.dir = 1;
    m.strong = strong;
    m.attack = e.attack;
    n++;
  };
  const winding = e.phase === 'windup';
  const striking = e.phase === 'attack';
  if ((winding || striking) && e.attack) {
    const k = winding ? clamp(e.phaseT / Math.max(e.phaseDur, 1e-3), 0, 1) : 1;
    if (e.attack === 'stomp' || e.attack === 'slam') {
      const stompR = e.attack === 'stomp';
      const fx = stompR ? (st.side > 0 ? st.j[J.arx] : st.j[J.alx]) : st.aimX;
      const fz = stompR ? (st.side > 0 ? st.j[J.arz] : st.j[J.alz]) : st.aimZ;
      const R = stompR ? GK_REACH.stomp : GK_REACH.slam;
      put(next(), 'disc', fx, fz, 0, R, k, 1);
      put(next(), 'band', fx, fz, R, stompR ? GK_REACH.stompWave : GK_REACH.slamWave, 0, 0.4);
    } else if (e.attack === 'sweep') {
      const s = st.side;
      const a0 = st.turn - s * 1.7,
        a1 = st.turn + s * 0.75;
      // through the wind-up the whole path; as it passes, only what is still to come
      const from = striking ? a0 + (a1 - a0) * ease(e.phaseT / Math.max(e.phaseDur, 1e-3)) : a0;
      const m = next();
      put(m, 'sweep', 0, 0, GK_REACH.sweepIn, GK_REACH.sweepOut, k, 1);
      m.yaw = (from + a1) / 2 + e.yaw;
      m.half = Math.max(0.05, Math.abs(a1 - from) / 2);
      // model angle grows to the left; the marker's angle grows to its right
      m.dir = -s;
    }
  }
  for (const wv of st.waves) {
    const r = wv.r0 + (wv.r1 - wv.r0) * (wv.t / wv.dur);
    put(next(), 'band', wv.x, wv.z, Math.max(0, r - GK_REACH.waveBand), r + GK_REACH.waveBand, 1, 1);
    out[n - 1].attack = 'wave';
  }
  return n;
}

/** The pose of a Gatekeeper drawn standing still: a statue on the crown, or frozen in its fall. */
export function gatekeeperStillPose(pose: 'statue' | 'fallen', turn: number, out: Float64Array) {
  standPose(out, turn);
  if (pose === 'statue') statuePose(out);
  else {
    kneelPose(out, turn);
    fallPose({ kneel: turn }, out, 1);
    out[J.stone] = 1;
    out[J.light] = 0;
  }
  return out;
}

/** Bell `i`: seconds until it is hauled back up (0: hanging). */
export function gatekeeperBells(e: Enemy): readonly number[] {
  return states.get(e)?.bell ?? [];
}
