/**
 * Boss presentation (owner: Chapter 1 bosses). Draws the Gatekeeper and Sable from what the combat
 * simulation publishes about them, and everything round them a boss needs:
 *
 *   figures    the colossus posed from its own rig (the same pose the simulation's colliders take,
 *              interpolated between ticks), Sable posed from what she is doing, and any boss a
 *              zone shows standing still (`campaign.still`: the statue on the crown, the fallen
 *              colossus in the Stall)
 *   tells      ground markers at boss scale: the foot or hand coming down, the shockwave it sends
 *              out, the sweep's path; Sable's line and reach
 *   targets    a marker over every seal or rope that can be cut right now
 *   the crown  four bells that drop when their rope is cut and are hauled back up; the ropes
 *   moments    the intro (a name card and a push of the lens, under four seconds, skippable), the
 *              phase changes, the defeat (the fall, the freeze, the stone coming in), and sounds
 *   the bar    `ui.boss`, which src/ui/campaign/BossBar.tsx draws
 *
 * Reads only; it never changes the simulation. Courses have no campaign block: for them nothing is
 * built and frame() returns at once. Camera effects go only through `ctx.cameraFx` (which applies
 * the comfort settings).
 *
 * Budgets: the colossus is one skinned draw call (two with shadows), Sable one, all markers one,
 * all target markers one, the ropes one, each bell one.
 */
import * as THREE from 'three';
import { useUi, type BossUi } from '../../app/store';
import { audioHub, type BossSound } from '../../audio/AudioEngine';
import type { CombatSimEvents } from '../../campaign/contract';
import { GK_J, GK_SEALS } from '../../combat/bosses/gatekeeperRig';
import type { Enemy } from '../../combat/Enemy';
import {
  gatekeeperBells,
  gatekeeperMarks,
  gatekeeperStillPose,
  newGkMark,
  type GkMark,
} from '../../combat/kinds/gatekeeper';
import { sableAct } from '../../combat/kinds/sable';
import { clamp, clamp01 } from '../../core/math';
import type { PresentationCtx, PresentationModule } from '../../core/presentation';
import { fxHub } from '../../fx/FxKit';
import type { Simulation } from '../../gameplay/Simulation';
import type { LevelData } from '../../levels/types';
import { PartBuilder, xf } from '../../render/ink';
import { applyPalette, createEnemyMaterial, type EnemyMaterial } from '../enemies/enemyMaterial';
import { nearness } from '../enemies/spec';
import { TickAlpha } from '../enemies/tickAlpha';
import { BossMarks } from './BossMarks';
import { BellView, GatekeeperView, SableView, type GkDrive, type SableFrame } from './BossViews';
// chapter 2 (maren): the Tidemother's figure and its beam's line
import { LineTellFx, newLineTell, type LineTell } from '../../fx/LineTellFx';
import { TidemotherView } from './tidemotherView';
import { AnvilView, PHASE_BOSS_LOOK } from './anvilView'; // chapter 3 (emberlock): Regent Anvil
import { makePhaseBossView, type PhaseBossFigure } from './phaseBossViews'; // chapters 4 to 6
import { PHASE_BOSS_KINDS } from '../../combat/kinds/anvil';

const TITLES: Record<string, string> = {
  gatekeeper: 'Warden of the Signal Tower',
  sable: 'Shiftrunner of the Still',
  tidemother: 'The Engine That Drowned Maren', // chapter 2 (maren)
  anvil: 'Overseer of the Foundry', // chapter 3 (emberlock)
  chorus: 'The Mind of the Wilds',
  prime: 'First of the Wardens',
  curator: 'Keeper of Every Stopped World',
};
/** The colours of their tells: the colossus's blows a hot red (it reads on the dusk-lit stone), its waves a pale gold, Sable's violet. */
const EMBER = new THREE.Color(0xff3048);
const WAVE = new THREE.Color(0xffe08a);
const VIOLET = new THREE.Color(0xc39bff);
const TARGET = new THREE.Color(0xfff1c4);
/** chapter 2 (maren): the Tidemother's beam, sodium amber. */
const TIDE_LIGHT = new THREE.Color(0xffb347);
/** chapter 3 (emberlock): Regent Anvil's shockwave, furnace orange. */
const ANVIL_LIGHT = new THREE.Color(0xff8a2a);
/** Overhaul phase 3: each phase boss's light, for its floor marks and shocks. */
const PHASE_LIGHT: Record<string, THREE.Color> = {
  anvil: ANVIL_LIGHT,
  chorus: new THREE.Color(0x7fffe0),
  prime: new THREE.Color(0x5ab8ff),
  curator: new THREE.Color(0xff4a64),
};
/** Marked floor to get off (not a wave to jump): one colour for every boss. */
const MOVE_LIGHT = new THREE.Color(0xffe14a);
/** The bells: hanging this far under their yoke, and how far they drop. */
const FRAME_H = 6.5;
const YOKE = FRAME_H + 6.6;
const BELL_HANG = YOKE - 2.0;
const BELL_DROP = 2.6;
const INTRO = 3.2;

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _u = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

type SealLook = 'open' | 'shut' | 'cut';

interface GkSlot {
  view: GatekeeperView;
  seals: SealLook[];
  bells: BellView[];
  ropeCut: number[];
  tell: string;
  warm: number;
  seen: number;
  /** Overhaul phase 5: the hit flash when a seal is cut, and the fight's progress last frame. */
  hit: number;
  total: number;
}
interface SableSlot {
  view: SableView;
  px: number;
  py: number;
  pz: number;
  speed: number;
  vy: number;
  tell: string;
  drops: THREE.Mesh[];
  dropT: number[];
  seen: number;
}

export interface BossDebug {
  gatekeepers: number;
  sables: number;
  still: number;
  marks: number;
  targets: number;
  bells: number;
  drops: number;
  intro: number;
  counts: Record<string, number>;
  triangles: number;
}

export function attachBosses(ctx: PresentationCtx): PresentationModule {
  let sim: Simulation | null = null;
  let off: (() => void)[] = [];
  const root = new THREE.Group();
  root.name = 'bosses';
  const marks = new BossMarks();
  root.add(marks.mesh);
  const alpha = new TickAlpha();
  const gks = new Map<number, GkSlot>();
  const sables = new Map<number, SableSlot>();
  // chapter 2 (maren): the Tidemother (one per phase zone) and its beam's line
  const tides = new Map<
    number,
    {
      view: TidemotherView | AnvilView | PhaseBossFigure;
      line: LineTell;
      seen: number;
      stompSerial?: number;
      burst?: number;
      felled?: number;
    }
  >();
  const tideLines = new LineTellFx();
  root.add(tideLines.mesh);
  const still: GatekeeperView[] = [];
  const gkMarks: GkMark[] = [newGkMark(), newGkMark(), newGkMark(), newGkMark()];
  const counts: Record<string, number> = {};
  let attached = false;
  let introSerial = 0;
  let introShown = new Set<string>();
  let introT = -1;
  let hudT = 0;
  let lastHud = '';
  let shakeT = 0;
  let shakeK = 0;
  let bellMat: EnemyMaterial | null = null;
  let crateMat: EnemyMaterial | null = null;
  let ropes: THREE.InstancedMesh | null = null;
  let targets: THREE.InstancedMesh | null = null;
  let ropeMat: THREE.MeshBasicMaterial | null = null;
  let targetMat: THREE.MeshBasicMaterial | null = null;
  let clock = 0;
  let nTargets = 0;
  let frameNo = 0;

  const note = (k: string) => (counts[k] = (counts[k] ?? 0) + 1);
  const attach = () => {
    if (attached) return;
    attached = true;
    ctx.scene.add(root);
  };
  const calm = () => !ctx.motion().screenFx;

  /** A boss sound, heard from where it happens. */
  const sound = (id: BossSound, x: number, y: number, z: number) => {
    note('sound:' + id);
    const a = audioHub.engine;
    if (!a) return;
    _w.set(x, y, z).applyMatrix4(ctx.camera.matrixWorldInverse);
    const d = _w.length();
    a.bossSound(
      id,
      Math.max(nearness(d), id.startsWith('gk') ? 0.35 : 0),
      clamp(_w.x / Math.max(1.5, d), -1, 1),
    );
  };

  // ----- shared pieces (built for a zone that has a boss, kept for the level) --------------------
  const ensureCrown = () => {
    if (!ropes) {
      ropeMat = new THREE.MeshBasicMaterial({ color: 0x2a211c });
      ropes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 5), ropeMat, 8);
      ropes.count = 0;
      ropes.frustumCulled = false;
      root.add(ropes);
    }
    if (!targets) {
      targetMat = new THREE.MeshBasicMaterial({
        color: TARGET,
        transparent: true,
        opacity: 0.92,
        depthTest: false,
        depthWrite: false,
      });
      targets = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.5, 0), targetMat, 16);
      targets.count = 0;
      targets.renderOrder = 6;
      targets.frustumCulled = false;
      root.add(targets);
    }
    if (!bellMat) {
      bellMat = createEnemyMaterial();
      applyPalette(bellMat, {
        plate: 0x8a6a3a,
        trim: 0xb5823f,
        dark: 0x2e2420,
        light: 0xffc27a,
        stone: 0xb9b2a6,
      });
    }
  };

  const makeGk = (): GkSlot => {
    ensureCrown();
    const view = new GatekeeperView();
    root.add(view.group);
    const bells: BellView[] = [];
    for (let i = 0; i < 4; i++) {
      const b = new BellView(bellMat!);
      root.add(b.group);
      bells.push(b);
    }
    return {
      view,
      seals: GK_SEALS.map(() => 'shut'),
      bells,
      ropeCut: [0, 0, 0, 0],
      tell: '',
      warm: 0,
      seen: 0,
      hit: 0,
      total: -1,
    };
  };

  const crateGeo = new Map<string, THREE.BufferGeometry>();
  /** What Sable drops into the lane: a load of slates in crates, `w` wide, `h` high, `d` deep. */
  const crate = (w: number, h: number, d: number) => {
    const key = `${w}:${h}:${d}`;
    let g = crateGeo.get(key);
    if (!g) {
      const n = Math.max(1, Math.round(w / 1.4));
      const cw = w / n;
      const b = new PartBuilder();
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + cw * (i + 0.5);
        // each crate a little askew; the bands across them a darker wood
        const yaw = ((i * 37) % 7) * 0.025 - 0.075;
        b.add(new THREE.BoxGeometry(cw * 0.94, h * 0.96, d * 0.92), xf(x, h * 0.48, 0, 0, yaw), 0x7a5634, {
          tone: 'sleeve',
        });
        for (const by of [0.18, 0.78])
          b.add(new THREE.BoxGeometry(cw * 0.97, h * 0.1, d * 0.95), xf(x, h * by, 0, 0, yaw), 0x3b2a1e, {
            tone: 'glove',
            noInk: true,
          });
      }
      g = b.build(0.035);
      crateGeo.set(key, g);
    }
    if (!crateMat) {
      crateMat = createEnemyMaterial();
      applyPalette(crateMat, {
        plate: 0x7a5634,
        trim: 0x9a7448,
        dark: 0x3b2a1e,
        light: 0xffd08a,
        stone: 0xb9b2a6,
      });
    }
    const m = new THREE.Mesh(g, crateMat);
    m.castShadow = true;
    return m;
  };

  const makeSable = (): SableSlot => {
    const view = new SableView();
    root.add(view.group);
    return { view, px: NaN, py: 0, pz: 0, speed: 0, vy: 0, tell: '', drops: [], dropT: [], seen: 0 };
  };

  // ----- the bar ------------------------------------------------------------------------------------
  const pushHud = (dt: number, force = false) => {
    hudT -= dt;
    if (hudT > 0 && !force) return;
    hudT = 0.1;
    let next: BossUi | null = null;
    const es = sim?.combat?.enemies;
    if (es)
      for (const e of es) {
        const b = e.boss;
        if (
          !b ||
          (e.kind !== 'gatekeeper' &&
            e.kind !== 'sable' &&
            e.kind !== 'tidemother' &&
            !PHASE_BOSS_KINDS.has(e.kind))
        )
          continue;
        // the bar shows once the fight is on (not over a statue, not after she has gone)
        if (b.mode === 'statue' || b.mode === 'wait' || (e.owner.state === 'idle' && b.mode !== 'chase'))
          continue;
        if (!e.alive && e.kind === 'sable') continue;
        next = {
          kind: e.kind,
          name: b.name,
          title: TITLES[e.kind] ?? '',
          mode: b.mode,
          phase: b.phase,
          phases: b.phases,
          progress: Math.round(b.progress * 100) / 100,
          total: Math.round(b.total * 100) / 100,
          next: b.next,
          chase: b.chase ? { gap: Math.round(b.chase.gap), max: b.chase.max, warn: b.chase.warn } : null,
          intro: introSerial,
          done:
            !e.alive ||
            b.mode === 'fallen' ||
            b.mode === 'fall' ||
            b.mode === 'yield' ||
            b.mode === 'leaving' ||
            b.mode === 'under' ||
            b.mode === 'fallen',
        };
        break;
      }
    const key = next ? JSON.stringify(next) : '';
    if (key === lastHud) return;
    lastHud = key;
    useUi.setState({ boss: next });
  };

  // ----- moments --------------------------------------------------------------------------------------
  const intro = (who: string) => {
    if (introShown.has(who)) return;
    introShown.add(who);
    introSerial++;
    introT = 0;
    note('intro');
    // the lens draws in on it and lets go over the card's length (comfort-scaled inside)
    ctx.cameraFx.kick('fov', -55);
    ctx.cameraFx.kick('nod', 0.06);
    hudT = 0;
  };

  const onEvent = ({ name }: { name: string }) => {
    if (!name.startsWith('boss:') || !sim) return;
    const what = name.slice(name.lastIndexOf(':') + 1);
    const fight = name.slice(5, name.lastIndexOf(':'));
    const e = sim.combat?.enemies.find(
      (x) =>
        x.fight === fight &&
        (x.kind === 'gatekeeper' ||
          x.kind === 'sable' ||
          x.kind === 'tidemother' ||
          PHASE_BOSS_KINDS.has(x.kind)),
    );
    const at = e ? e.pos : sim.player.pos;
    note('event:' + what);
    switch (what) {
      case 'wake':
        sound('gkWake', at.x, at.y + 20, at.z);
        intro(fight);
        shake(0.35, 1.6);
        // boss redesign: the stacks light as it wakes
        ventGk(e, 1);
        break;
      case 'again':
        sound('gkWake', at.x, at.y + 20, at.z);
        break;
      case 'run':
        intro(fight.replace(/-duel$/, ''));
        break;
      case 'phase2':
      case 'phase3':
        if (e?.kind === 'gatekeeper' || e?.kind === 'tidemother' || (!!e && PHASE_BOSS_KINDS.has(e.kind))) {
          sound('gkRoar', at.x, at.y + 24, at.z);
          shake(0.4, 1.4);
          ventGk(e, 1);
        } else sound('sableShift', at.x, at.y + 1, at.z);
        break;
      case 'quake':
        sound('gkQuake', at.x, at.y, at.z);
        quake(e);
        ventGk(e, 0.35);
        break;
      case 'seal':
        // boss redesign: the cut answers through its seams
        if (e) gks.get(e.id)?.view.hurt();
        sound('gkSeal', sim.player.pos.x, sim.player.pos.y + 1, sim.player.pos.z);
        ctx.cameraFx.beat({ stop: 0.06 });
        break;
      case 'bell':
        // (the bell's own fall plays its toll when it lands; this is the rope parting)
        sound('bridgeCut', sim.player.pos.x, sim.player.pos.y + 1, sim.player.pos.z);
        break;
      case 'fall':
        sound('gkFall', at.x, at.y + 15, at.z);
        shake(0.5, 2.6);
        ventGk(e, 1.2);
        break;
      case 'stall':
        // the Stall takes it: everything holds for a beat, then the colour runs out of the stone
        sound('gkStall', at.x, at.y + 15, at.z);
        ctx.cameraFx.beat({ stop: 0.12, frame: 0.5 });
        shakeT = 0;
        break;
      case 'bridge':
        sound('bridgeCut', sim.player.pos.x, sim.player.pos.y, sim.player.pos.z - 10);
        break;
      case 'drop':
        if (e) sound('sableDrop', e.pos.x, e.pos.y, e.pos.z);
        break;
      case 'shift':
      case 'leave':
        if (e) sound('sableShift', e.pos.x, e.pos.y + 1, e.pos.z);
        break;
      case 'yield':
        if (e) sound('sableParry', e.pos.x, e.pos.y + 1, e.pos.z);
        break;
    }
  };

  const onEnemy = (ev: CombatSimEvents['enemy']) => {
    if (ev.kind === 'gatekeeper') {
      if (ev.type === 'tell') {
        const id: BossSound =
          ev.attack === 'stomp' ? 'gkTellStomp' : ev.attack === 'sweep' ? 'gkTellSweep' : 'gkTellSlam';
        sound(id, ev.at.x, ev.at.y + 12, ev.at.z);
      } else if (ev.type === 'attack' && ev.attack === 'sweep')
        sound('gkSweep', ev.at.x, ev.at.y + 6, ev.at.z);
    } else if (ev.kind === 'sable') {
      if (ev.type === 'tell') sound('sableTell', ev.at.x, ev.at.y + 1, ev.at.z);
      else if (ev.type === 'attack') sound('sableCut', ev.at.x, ev.at.y + 1, ev.at.z);
      else if (ev.type === 'hit' && (ev.blocked || ev.damage === 0)) {
        sound('sableParry', ev.at.x, ev.at.y + 1.2, ev.at.z);
        const kit = fxHub.kit;
        if (kit) kit.glints(_v.set(ev.at.x, ev.at.y + 1.2, ev.at.z), calm() ? 3 : 6, 3, 0.12, VIOLET, 1);
      }
    }
  };

  /** A held tremor that fades over `dur` seconds (comfort-scaled inside the camera effects). */
  const shake = (k: number, dur: number) => {
    shakeK = k;
    shakeT = dur;
  };

  /** A foot or hand coming down: a jolt by distance, dust and a ring of grit where it struck. */
  const quake = (e: Enemy | undefined) => {
    if (!e || !sim) return;
    const n = gatekeeperMarks(e, gkMarks);
    const p = sim.player.pos;
    let d = 30;
    for (let i = 0; i < n; i++)
      if (gkMarks[i].attack === 'wave') d = Math.min(d, Math.hypot(gkMarks[i].x - p.x, gkMarks[i].z - p.z));
    ctx.cameraFx.shake(clamp(0.55 - d * 0.015, 0.12, 0.55));
    const kit = fxHub.kit;
    if (!kit) return;
    for (let i = 0; i < n; i++) {
      const m = gkMarks[i];
      if (m.attack !== 'wave') continue;
      _v.set(m.x, m.y + 0.4, m.z);
      kit.shock(_v, 3.5, WAVE, 2.6);
      kit.puffs(_v, calm() ? 4 : 10, 4, 1.6);
    }
  };

  const gkDrive: GkDrive = { windup: 0, attack: '', mode: 'statue', phase: 0, calm: false };
  const mouths = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** boss redesign: the stacks vent, with smoke from their mouths. */
  const ventGk = (e: Enemy | undefined, k: number) => {
    if (!e) return;
    const slot = gks.get(e.id);
    if (!slot) return;
    slot.view.vent(k);
    const kit = fxHub.kit;
    if (!kit) return;
    slot.view.group.updateMatrixWorld(true);
    const n = slot.view.mouths(mouths);
    for (let i = 0; i < n; i++) kit.puffs(mouths[i], calm() ? 2 : Math.round(3 + 4 * k), 1.6 + k, 1.8);
  };

  // ----- each frame -------------------------------------------------------------------------------
  const frameGk = (e: Enemy, slot: GkSlot, a: number, dt: number) => {
    const b = e.boss!;
    const t = b.targets;
    for (let i = 0; i < GK_SEALS.length; i++) slot.seals[i] = t[i].done ? 'cut' : t[i].open ? 'open' : 'shut';
    const j = b.joints!,
      pj = b.prevJoints!;
    const x = e.prevPos.x + (e.pos.x - e.prevPos.x) * a,
      y = e.prevPos.y + (e.pos.y - e.prevPos.y) * a,
      z = e.prevPos.z + (e.pos.z - e.prevPos.z) * a;
    // boss redesign: what it is doing drives the talons, the stacks and the lights
    gkDrive.windup = e.phase === 'windup' ? clamp01(e.phaseT / Math.max(e.phaseDur, 0.01)) : 0;
    gkDrive.attack = e.attack;
    gkDrive.mode = b.mode;
    gkDrive.phase = b.phase;
    gkDrive.calm = calm();
    slot.view.update(pj.length === GK_J ? pj : j, j, a, x, y, z, e.yaw, slot.seals, dt, gkDrive);
    // a wind-up warms the stone round its light; eased, never a strobe
    const want = e.phase === 'windup' ? 0.25 + 0.5 * clamp01(e.phaseT / Math.max(e.phaseDur, 0.01)) : 0;
    slot.warm += (want - slot.warm) * (1 - Math.exp(-dt * 8));
    // a seal cut: the stone flashes white, as every boss does when struck (overhaul phase 5)
    if (slot.total >= 0 && b.total > slot.total + 1e-3) slot.hit = 1;
    slot.total = b.total;
    slot.hit = Math.max(0, slot.hit - dt * 1.6);
    if (slot.hit > slot.warm) slot.view.tint(1, 1, 1, slot.hit * slot.hit * 0.7);
    else slot.view.tint(1, 0.5, 0.2, slot.warm * (calm() ? 0.25 : 0.4));
    // the tells
    const n = gatekeeperMarks(e, gkMarks);
    for (let i = 0; i < n; i++) {
      const m = gkMarks[i];
      const col = m.attack === 'wave' ? WAVE : EMBER;
      marks.add(
        m.shape === 'sweep' ? 'sweep' : 'sector',
        m.x,
        m.y,
        m.z,
        m.yaw,
        m.r0,
        m.r1,
        m.half,
        m.fill,
        m.dir,
        m.strong,
        col,
        m.attack === 'wave' ? 0.85 : 0.95,
      );
    }
    // the targets: a marker over each seal and rope that can be cut now
    for (const tg of t)
      if (tg.open)
        addTarget(
          tg.x,
          tg.y + (tg.tag.startsWith('rope') ? 1.3 : 2.4),
          tg.z,
          tg.tag.startsWith('rope') ? 0.8 : 1.6,
        );
    // the bells and their ropes
    const bells = gatekeeperBells(e);
    let r = 0;
    for (let i = 0; i < 4; i++) {
      const tg = t[GK_SEALS.length + i];
      if (!tg) {
        slot.bells[i].group.visible = false;
        continue;
      }
      const sx = Math.sign(tg.x - e.pos.x) || 1,
        sz = Math.sign(tg.z - e.pos.z) || 1;
      const fx = tg.x + sx * 2.8,
        fz = tg.z + sz * 2.8;
      const cut = (bells[i] ?? 0) > 0;
      slot.bells[i].group.visible = true;
      if (slot.bells[i].update(fx, e.pos.y + BELL_HANG, fz, cut, dt, BELL_DROP)) {
        sound('gkBell', fx, e.pos.y + FRAME_H, fz);
        const kit = fxHub.kit;
        if (kit) kit.puffs(_v.set(fx, e.pos.y + FRAME_H + 0.3, fz), calm() ? 3 : 7, 2.5, 1.1);
      }
      // the rope runs from its cleat up to the end of the yoke; cut, what is left whips up to it
      slot.ropeCut[i] = clamp01(slot.ropeCut[i] + (cut ? dt / 0.35 : -dt / 1.2));
      const top = _u.set(fx - sx * 2.3, e.pos.y + YOKE - 0.2, fz);
      const k = 1 - 0.9 * slot.ropeCut[i];
      _v.set(tg.x, tg.y, tg.z).lerp(top, 1 - k);
      setRope(r++, _v, top);
    }
    ropes!.count = r;
    ropes!.instanceMatrix.needsUpdate = true;
  };

  const setRope = (i: number, a: THREE.Vector3, b: THREE.Vector3) => {
    _s.subVectors(b, a);
    const len = Math.max(0.01, _s.length());
    _q.setFromUnitVectors(UP, _s.multiplyScalar(1 / len));
    _w.addVectors(a, b).multiplyScalar(0.5);
    _m.compose(_w, _q, _s.set(1, len, 1));
    ropes!.setMatrixAt(i, _m);
  };

  // the phase bosses' next target: a beam of light from the target into the sky
  let beam: THREE.Mesh | null = null;
  let beamSeen = -1;
  const beacon = (x: number, y: number, z: number) => {
    if (!beam) {
      beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.9, 60, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: TARGET,
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      );
      beam.frustumCulled = false;
      beam.renderOrder = 5;
      root.add(beam);
    }
    beam.position.set(x, y + 30, z);
    (beam.material as THREE.MeshBasicMaterial).opacity = 0.28 + (calm() ? 0 : Math.sin(clock * 3) * 0.06);
    beam.visible = true;
    beamSeen = frameNo;
  };

  const addTarget = (x: number, y: number, z: number, size: number) => {
    if (!targets || nTargets >= 16) return;
    const bob = calm() ? 0 : Math.sin(clock * 2.2 + nTargets) * 0.12 * size;
    _q.setFromAxisAngle(UP, calm() ? 0 : clock * 1.4);
    _m.compose(_w.set(x, y + bob, z), _q, _s.set(size, size * 1.5, size));
    targets.setMatrixAt(nTargets++, _m);
  };

  const frameSable = (e: Enemy, slot: SableSlot, a: number, dt: number) => {
    const b = e.boss!;
    const x = e.prevPos.x + (e.pos.x - e.prevPos.x) * a,
      y = e.prevPos.y + (e.pos.y - e.prevPos.y) * a,
      z = e.prevPos.z + (e.pos.z - e.prevPos.z) * a;
    // her speed from how she moves on screen (smoothed): her chase line moves her directly
    if (dt > 0 && !Number.isNaN(slot.px)) {
      const sp = Math.hypot(x - slot.px, z - slot.pz) / dt;
      const vy = (y - slot.py) / dt;
      const k = 1 - Math.exp(-dt * 12);
      slot.speed += (Math.min(sp, 20) - slot.speed) * k;
      slot.vy += (clamp(vy, -20, 20) - slot.vy) * k;
    }
    slot.px = x;
    slot.py = y;
    slot.pz = z;
    const f = sableFrame;
    f.x = x;
    f.y = y;
    f.z = z;
    f.yaw = e.yaw;
    f.speed = slot.speed;
    f.vy = slot.vy;
    f.act = sableAct(e);
    f.phase = e.phase;
    f.attack = e.attack;
    f.k = e.phaseDur > 0 ? clamp01(e.phaseT / e.phaseDur) : 0;
    f.mode = b.mode;
    f.modeT = b.modeT;
    slot.view.update(f, dt, calm());
    // her tells: the line of a dash, the ring she lands in, the reach of her cuts
    if (e.phase === 'windup' && e.attack) {
      const k = f.k;
      const aim = e.aim;
      const ax = aim ? aim.x : x - Math.sin(e.yaw) * 4,
        az = aim ? aim.z : z - Math.cos(e.yaw) * 4;
      const toYaw = Math.atan2(-(ax - x), -(az - z));
      const dist = Math.hypot(ax - x, az - z);
      switch (e.attack) {
        case 'dash':
          marks.add('lane', x, y, z, toYaw, 1.3, clamp(dist + 1.5, 3, 9), 0, k, 1, 1, VIOLET, 0.9);
          break;
        case 'leap':
          marks.add('sector', ax, y, az, 0, 0, 2.2, Math.PI, k, 1, 1, VIOLET, 0.9);
          break;
        case 'sweep':
          marks.add('sector', x, y, z, 0, 0, 3.0, Math.PI, k, 1, 0.8, VIOLET, 0.85);
          break;
        default:
          marks.add(
            'sector',
            x,
            y,
            z,
            e.yaw,
            0,
            e.attack === 'riposte' || e.attack === 'counter' ? 2.8 : 2.4,
            e.attack === 'riposte' || e.attack === 'counter' ? 1.4 : 1.05,
            k,
            1,
            1,
            VIOLET,
            0.85,
          );
      }
    }
    // what she has dropped behind her: falling, then lying in the lane
    const t = b.targets;
    for (let i = 0; i < t.length; i++) {
      const tg = t[i];
      if (!tg.tag.startsWith('drop:')) continue;
      let m = slot.drops[i];
      if (!m) {
        const [, w, h, d] = tg.tag.split(':').map(Number);
        m = slot.drops[i] = crate(w, h, d);
        slot.dropT[i] = 0;
        root.add(m);
      }
      if (!tg.open) {
        m.visible = false;
        slot.dropT[i] = 0;
        continue;
      }
      m.visible = true;
      slot.dropT[i] = tg.done ? 1 : Math.min(0.97, slot.dropT[i] + dt / 0.45);
      const k = slot.dropT[i];
      m.position.set(tg.x, tg.y + 3.6 * (1 - k * k), tg.z);
      m.rotation.set(0, 0, (1 - k) * 0.35);
      if (tg.done && !m.userData.landed) {
        m.userData.landed = true;
        sound('sableDrop', tg.x, tg.y, tg.z);
        const kit = fxHub.kit;
        if (kit) kit.puffs(_v.set(tg.x, tg.y + 0.3, tg.z), calm() ? 3 : 8, 2.5, 1.2);
      }
      if (!tg.done) m.userData.landed = false;
    }
  };
  const sableFrame: SableFrame = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    vy: 0,
    act: 'stand',
    phase: 'idle',
    attack: '',
    k: 0,
    mode: '',
    modeT: 0,
  };

  const disposeAll = () => {
    for (const s of gks.values()) {
      s.view.dispose();
      for (const b of s.bells) b.group.removeFromParent();
    }
    gks.clear();
    for (const s of sables.values()) {
      s.view.dispose();
      for (const m of s.drops) m.removeFromParent();
    }
    sables.clear();
    for (const s of tides.values()) {
      s.view.dispose();
      s.view.group.removeFromParent();
    }
    tides.clear();
    for (const v of still) v.dispose();
    still.length = 0;
    ropes?.geometry.dispose();
    ropes?.removeFromParent();
    ropes = null;
    ropeMat?.dispose();
    ropeMat = null;
    targets?.geometry.dispose();
    targets?.removeFromParent();
    targets = null;
    targetMat?.dispose();
    targetMat = null;
    bellMat?.dispose();
    bellMat = null;
    crateMat?.dispose();
    crateMat = null;
    for (const g of crateGeo.values()) g.dispose();
    crateGeo.clear();
    marks.begin();
    marks.end();
  };

  const debug = (): BossDebug => {
    let tris = 0;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.visible) return;
      const g = m.geometry;
      const n = g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
      tris += (m as THREE.InstancedMesh).isInstancedMesh ? n * (m as THREE.InstancedMesh).count : n;
    });
    let drops = 0;
    for (const s of sables.values()) drops += s.drops.filter((m) => m.visible).length;
    return {
      gatekeepers: gks.size,
      sables: sables.size,
      still: still.length,
      marks: marks.count,
      targets: nTargets,
      bells: [...gks.values()].reduce((a, s) => a + s.bells.length, 0),
      drops,
      intro: introSerial,
      counts: { ...counts },
      triangles: Math.round(tris),
    };
  };
  // ----- captures only: a posed figure in front of the camera (nothing is added until called) -----
  let puppet: SableView | null = null;
  const harness = {
    /** Sable `dist` m ahead of the camera on the runner's floor, turned `turn` from facing it, posed. */
    sable(o: Partial<SableFrame> & { dist?: number; turn?: number; side?: number; dt?: number } = {}) {
      attach();
      if (!puppet) {
        puppet = new SableView();
        root.add(puppet.group);
      }
      const cam = ctx.camera;
      cam.getWorldDirection(_v).setY(0).normalize();
      const d = o.dist ?? 4;
      const floor = sim ? sim.player.pos.y : cam.position.y - 1.6;
      _w.copy(cam.position).addScaledVector(_v, d);
      _w.x += -_v.z * (o.side ?? 0);
      _w.z += _v.x * (o.side ?? 0);
      const face = Math.atan2(_v.x, _v.z) + (o.turn ?? 0);
      const f: SableFrame = {
        ...sableFrame,
        act: 'stand',
        phase: 'circle',
        attack: '',
        k: 0,
        mode: 'fight',
        modeT: 0,
        speed: 0,
        vy: 0,
        ...o,
        x: _w.x,
        y: floor,
        z: _w.z,
        yaw: face,
      };
      // settle the eased parts of the pose
      for (let i = 0; i < 40; i++) puppet.update(f, (o.dt ?? 1) / 40, true);
      return [_w.x, floor, _w.z];
    },
    clear() {
      puppet?.dispose();
      puppet = null;
    },
    debug,
  };
  if (typeof window !== 'undefined')
    (window as unknown as { __vsBosses?: typeof harness }).__vsBosses = harness;

  return {
    level(s: Simulation, data: LevelData, menu: boolean) {
      const zone = menu ? undefined : data.campaign;
      if (!zone) return;
      const has = (zone.fights ?? []).some((f) =>
        f.waves.some((w) =>
          w.spawns.some(
            (sp) =>
              sp.kind === 'gatekeeper' ||
              sp.kind === 'sable' ||
              sp.kind === 'tidemother' ||
              PHASE_BOSS_KINDS.has(sp.kind),
          ),
        ),
      );
      if (!has && !zone.still?.length) return;
      sim = s;
      alpha.reset();
      introShown = new Set();
      introT = -1;
      lastHud = '';
      attach();
      off = [s.events.on('event', onEvent), s.events.on('enemy', onEnemy)];
      // a boss standing still in this zone (no enemy, no collision): posed once
      for (const st of zone.still ?? []) {
        if (st.kind !== 'gatekeeper') continue;
        const v = new GatekeeperView();
        const j = gatekeeperStillPose(st.pose, st.turn ?? 0, new Float64Array(GK_J));
        v.update(
          j,
          j,
          1,
          st.p[0],
          st.p[1],
          st.p[2],
          st.yaw,
          GK_SEALS.map(() => (st.pose === 'fallen' ? 'cut' : 'shut')),
          1,
        );
        if (st.pose === 'statue') v.mat.userData.stone.value = 0.85;
        root.add(v.group);
        still.push(v);
      }
      // build the figures the zone's fights will need now, so nothing hitches when they wake
      for (const f of zone.fights ?? [])
        for (const w of f.waves)
          for (const sp of w.spawns) {
            if (sp.kind === 'gatekeeper') ensureCrown();
          }
    },
    clear() {
      for (const f of off) f();
      off = [];
      sim = null;
      disposeAll();
      if (attached) {
        root.removeFromParent();
        attached = false;
      }
      lastHud = '';
      if (useUi.getState().boss) useUi.setState({ boss: null });
    },
    frame(dt: number) {
      if (!sim) return;
      clock += dt;
      const es = sim.combat?.enemies;
      const a = alpha.update(sim.time, sim.dt, dt);
      marks.begin();
      tideLines.begin();
      nTargets = 0;
      const stamp = ++frameNo;
      if (es)
        for (const e of es) {
          if (!e.boss) continue;
          if (e.kind === 'gatekeeper') {
            let slot = gks.get(e.id);
            if (!slot) gks.set(e.id, (slot = makeGk()));
            slot.seen = stamp;
            if (e.boss.mode === 'intro') intro(e.fight);
            frameGk(e, slot, a, dt);
          } else if (e.kind === 'sable') {
            let slot = sables.get(e.id);
            if (!slot) sables.set(e.id, (slot = makeSable()));
            slot.seen = stamp;
            if (e.boss.mode === 'intro') intro(e.fight.replace(/-duel$/, ''));
            slot.view.group.visible = true;
            frameSable(e, slot, a, dt);
          } else if (e.kind === 'tidemother' || PHASE_BOSS_KINDS.has(e.kind)) {
            // chapter 2 (maren); chapter 3 (emberlock): Regent Anvil shares the Tidemother's frame
            const isAnvil = PHASE_BOSS_KINDS.has(e.kind);
            const atk = isAnvil ? 'wave' : 'beam';
            let slot = tides.get(e.id);
            if (!slot) {
              slot = {
                view: isAnvil
                  ? (makePhaseBossView(e.kind) ?? new AnvilView(PHASE_BOSS_LOOK[e.kind]))
                  : new TidemotherView(),
                line: newLineTell(),
                seen: 0,
              };
              root.add(slot.view.group);
              tides.set(e.id, slot);
            }
            slot.seen = stamp;
            if (e.boss.mode === 'intro') intro(e.fight);
            const stomping =
              isAnvil && e.alive && e.attack === 'stomp' && (e.phase === 'windup' || e.phase === 'attack');
            // every phase-boss attack winds the figure up and fires it (overhaul phase 3)
            const winding = e.alive && e.phase === 'windup' && (e.attack === atk || isAnvil);
            const firing = e.alive && e.phase === 'attack' && (e.attack === atk || isAnvil);
            {
              // where to go: every target still standing gets a marker, the next one a tall beam
              // of light seen from anywhere on the route (the Tidemother's and the phase bosses')
              let first = true;
              if (e.boss.mode === 'fight')
                for (const tg of e.boss.targets) {
                  if (!tg.open) continue;
                  addTarget(tg.x, tg.y + 2.6, tg.z, first ? 1.6 : 1.1);
                  if (first) beacon(tg.x, tg.y, tg.z);
                  first = false;
                }
            }
            if (isAnvil) {
              // overhaul phase 3: every attack marked on the floor where it will land, in the
              // boss's light; brighter as the wind-up runs out, solid while it is out
              const col = PHASE_LIGHT[e.kind] ?? ANVIL_LIGHT;
              for (const t of e.boss.tells ?? [])
                marks.add(
                  t.shape,
                  t.x,
                  t.y,
                  t.z,
                  t.yaw,
                  t.r0,
                  t.r1,
                  t.half,
                  t.fill,
                  1,
                  t.live ? 1 : 0.6,
                  t.dodge === 'move' ? MOVE_LIGHT : col,
                  t.live ? 0.95 : 0.75,
                );
              // a ring or a stasis lands: a shock runs out and the view shakes a little
              const out =
                e.alive && e.phase === 'attack' && (e.attack === 'resonance' || e.attack === 'stasis');
              if (out && !slot.burst) {
                slot.burst = 1;
                if (e.attack === 'resonance') {
                  _v.set(e.pos.x, e.pos.y + 0.2, e.pos.z);
                  fxHub.kit?.shock(_v, 50, col, 2.6);
                  ctx.cameraFx.shake(0.25);
                } else
                  for (const t of e.boss.tells ?? []) {
                    _v.set(t.x, t.y + 0.2, t.z);
                    fxHub.kit?.shock(_v, 4, MOVE_LIGHT, 1.2);
                  }
              } else if (!out) slot.burst = 0;
              // the finisher: the last target falls and the boss comes down with a great shock
              if (e.boss.mode === 'fall' && !slot.felled) {
                slot.felled = 1;
                _v.set(e.pos.x, e.pos.y + 0.3, e.pos.z);
                fxHub.kit?.shock(_v, 40, col, 3);
                ctx.cameraFx.shake(0.9);
              }
              // the stomp lands: a ring runs out across the floor and the view shakes
              if (stomping && e.phase === 'attack') {
                if (!slot.stompSerial) {
                  slot.stompSerial = 1;
                  _v.set(e.pos.x, e.pos.y + 0.2, e.pos.z);
                  fxHub.kit?.shock(_v, 34, ANVIL_LIGHT, 1.2);
                  ctx.cameraFx.shake(0.4);
                }
              } else slot.stompSerial = 0;
            }
            slot.view.update(
              {
                x: e.pos.x,
                y: e.pos.y,
                z: e.pos.z,
                yaw: e.yaw,
                mode: e.boss.mode,
                modeT: e.boss.modeT,
                windup: winding && e.phaseDur > 0 ? clamp01(e.phaseT / e.phaseDur) : 0,
                firing,
                damage: e.boss.total,
                opening: (e.boss.opening ?? 0) > 0,
              },
              dt,
              calm(),
            );
            _v.set(e.aim.x, e.aim.y, e.aim.z);
            const lined = !isAnvil || e.attack === 'wave';
            tideLines.line(
              slot.line,
              winding && lined,
              winding && lined && e.phaseT > e.phaseDur * 0.4,
              firing && lined,
              true,
              slot.view.mouth,
              _v,
              isAnvil ? ANVIL_LIGHT : TIDE_LIGHT,
              ctx.eye,
              clock,
              dt,
              calm(),
            );
          }
        }
      for (const s of tides.values()) s.view.group.visible = s.seen === stamp;
      if (beam && beamSeen !== frameNo) beam.visible = false;
      // a boss gone from the list (she left; the zone moved on): its figure goes
      for (const s of sables.values())
        if (s.seen !== stamp) {
          s.view.group.visible = false;
          for (const m of s.drops) m.visible = false;
        }
      if (targets) {
        targets.count = nTargets;
        targets.instanceMatrix.needsUpdate = true;
        if (targetMat) targetMat.opacity = 0.75 + (calm() ? 0.15 : 0.15 * Math.sin(clock * 2.2));
      }
      marks.end();
      tideLines.end();
      // the held tremor of a waking or falling colossus
      if (shakeT > 0) {
        shakeT -= dt;
        ctx.cameraFx.shake(shakeK * clamp01(shakeT / 1.2) * dt * 6);
      }
      if (introT >= 0) {
        introT += dt;
        if (introT > INTRO) introT = -1;
      }
      pushHud(dt);
    },
    dispose() {
      for (const f of off) f();
      off = [];
      disposeAll();
      marks.dispose();
      tideLines.dispose(); // chapter 2 (maren)
      root.removeFromParent();
      harness.clear();
      if (typeof window !== 'undefined') delete (window as unknown as { __vsBosses?: unknown }).__vsBosses;
    },
  };
}
