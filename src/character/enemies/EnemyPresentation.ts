/**
 * Enemy presentation entry point (owner: enemy and pickup presentation). Draws and animates the
 * enemies the combat simulation publishes (`sim.combat.enemies`), their tells, hits and defeats,
 * and the Keystone shard. Reads only; it never changes the simulation.
 *
 * How it hangs together:
 *   level()   on a campaign zone: subscribes to the simulation's 'enemy', 'integrity', 'fight'
 *             and 'campaign' events, builds the views the zone's fights will need (so their
 *             shader is compiled with the level) and places the zone's shard
 *   frame()   reads `sim.combat?.enemies`, gives each enemy a pooled EnemyView and updates it,
 *             interpolated between simulation ticks; draws the tells; runs the shard
 *   clear()   unsubscribes and disposes everything the level made
 *
 * Courses have no `campaign` block and no `sim.combat`: for them nothing is subscribed, nothing
 * is built and frame() returns at once.
 *
 * Budgets: one draw call per enemy (two with shadows), at most `MAX_VIEWS` figures at a time and
 * `MAX_BROKEN` broken ones still falling (the oldest is hurried away), one draw call for all
 * ground markers, one for all screen marks, three for the shard.
 *
 * Debug (tests and captures only): `window.__vsEnemies`, a puppet harness that places enemies in
 * front of the camera and drives them through any phases, and places and collects a shard. It
 * adds nothing to the scene until it is called. See `EnemyHarness`.
 */
import * as THREE from 'three';
import type {
  CampaignSimEvents,
  ChapterId,
  CombatSimEvents,
  EnemyPhase,
  EnemyState,
  WeaponId,
} from '../../campaign/contract';
import { clamp01 } from '../../core/math';
import type { PresentationCtx, PresentationModule } from '../../core/presentation';
import { EnemyFx, Tell } from '../../fx/EnemyFx';
import { LineTellFx, newLineTell, type LineTell } from '../../fx/LineTellFx';
import { Sprite } from '../../fx/Fx';
import { fxHub } from '../../fx/FxKit';
import type { Simulation } from '../../gameplay/Simulation';
import type { LevelData } from '../../levels/types';
import { chapterOf, ShardView } from '../../render/ShardView';
import { audioHub } from '../../audio/AudioEngine';
import { EnemyView, type ViewHost } from './EnemyView';
import { buildEnemy } from './models';
import { Puppets, type PuppetStep } from './puppet';
import type { EnemyModel } from './rig';
import { isViewKind, KIND_SPECS, reachOf, type ViewKind } from './spec';
import { TickAlpha } from './tickAlpha';
import { HolderViews } from './HolderView'; // ch1-polish:

/** Figures on screen at once (the simulation thinks for 8, 12 in swarms), and broken ones still falling. */
export const MAX_VIEWS = 16;
export const MAX_BROKEN = 5;
/** Beyond this distance from the eye a figure is not drawn. */
const CULL = 150;
/** Where the shard flies when no HUD element is marked: the top right corner (NDC). */
const SHARD_HUD_DEFAULT = { x: 0.86, y: 0.82 };
/** The HUD marks its shard counter with this attribute so the line of light can find it. */
export const SHARD_HUD_SELECTOR = '[data-vs-shard-counter]';

type EnemyEvent = CombatSimEvents['enemy'];
type IntegrityEvent = CombatSimEvents['integrity'];

export interface EnemyHarness {
  /**
   * Place a puppet enemy `dist` metres in front of the camera (default 6) and `side` metres to
   * its right, standing on the runner's floor, facing the camera (plus `turn` radians). Or give
   * `at` and `yaw` outright. Returns its id.
   */
  place(
    kind: ViewKind,
    o?: {
      elite?: boolean;
      dist?: number;
      side?: number;
      turn?: number;
      phase?: EnemyPhase;
      at?: [number, number, number];
      yaw?: number;
    },
  ): number;
  /** Run a puppet through a script of phases (see PuppetStep). `loop` repeats it. */
  play(id: number, steps: PuppetStep[], loop?: boolean): boolean;
  /** Set a puppet's state fields directly (phase, phaseT, phaseDur, attack, guard, health, pos, yaw). */
  set(id: number, patch: Record<string, unknown>): boolean;
  /** A blow on a puppet, announced as the simulation would. `dir` defaults to the camera's view. */
  hit(
    id: number,
    o?: {
      by?: WeaponId | 'env' | 'body';
      blocked?: boolean;
      damage?: number;
      dir?: [number, number, number];
    },
  ): void;
  /** Defeat a puppet. */
  kill(id: number, o?: { by?: WeaponId | 'env' | 'body'; dir?: [number, number, number] }): void;
  /** The runner's Integrity changes. `from` is where the blow came from (world). */
  integrity(
    type: 'damage' | 'heal' | 'down',
    o?: { pips?: number; max?: number; from?: [number, number, number] },
  ): void;
  /** Place a shard `dist` metres ahead at chest height (or at `at`). */
  shard(o?: {
    dist?: number;
    side?: number;
    up?: number;
    at?: [number, number, number];
    chapter?: ChapterId;
  }): void;
  /** Take the shard (as the 'shard' campaign event does). */
  collectShard(): boolean;
  /** Freeze or release the puppets' clocks (the views still follow the frame). */
  hold(on: boolean): void;
  remove(id: number): void;
  /** Remove every puppet, the harness shard and the backdrop. */
  clear(): void;
  /** A plain card and floor behind and under a point `dist` metres ahead (captures); null removes it. */
  backdrop(color: number | null, o?: { dist?: number; floor?: number }): void;
  /** What is being drawn and what it costs. */
  stats(): {
    views: number;
    broken: number;
    pooled: number;
    draws: number;
    triangles: number;
    marks: number;
    screen: number;
    models: Record<string, { triangles: number; bones: number }>;
    shard: ReturnType<ShardView['debug']> | null;
    fx: ReturnType<EnemyFx['debug']>;
    attached: boolean;
  };
  /** Each shown enemy's view state (positions of hips, head and feet, look, pieces). */
  views(): ReturnType<EnemyView['debug']>[];
  /** Triangles and bones of every model, built fresh (budget checks). */
  budgets(): Record<string, { triangles: number; bones: number }>;
}

interface Slot {
  /** Null once a broken figure has finished and its view has gone back to the pool. */
  view: EnemyView | null;
  tell: Tell;
  seen: number;
  // chapter 2 (maren): the painted line or dive line of a Lancer or a Skimmer
  line: LineTell;
}

const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _e = new THREE.Vector3();
const HOSTILE = new THREE.Color(KIND_SPECS.stalker.palette.light);

export function attachEnemies(ctx: PresentationCtx): PresentationModule {
  // everything this layer draws in the world hangs off one group at the origin
  const root = new THREE.Group();
  root.name = 'enemies';
  const fx = new EnemyFx(ctx);
  // chapter 2 (maren): the Lancer's line and shot, the Skimmer's dive line (one mesh for all)
  const lines = new LineTellFx();
  root.add(lines.mesh);
  const models = new Map<string, EnemyModel>();
  const pool = new Map<string, EnemyView[]>();
  const all: EnemyView[] = [];
  const slots = new Map<number, Slot>();
  const estimate = new TickAlpha();
  let sim: Simulation | null = null;
  let off: (() => void)[] = [];
  let shard: ShardView | null = null;
  let shardHud = { ...SHARD_HUD_DEFAULT };
  let dustT = 0;
  let dustN = 0;
  let stamp = 0;
  let clock = 0;
  let lastPips = -1;
  let attached = false;
  let backdrop: THREE.Group | null = null;

  const attach = () => {
    if (attached) return;
    attached = true;
    ctx.scene.add(root);
  };
  const detach = () => {
    if (!attached) return;
    attached = false;
    root.removeFromParent();
  };

  // ----- views -------------------------------------------------------------------------------
  const key = (kind: ViewKind, elite: boolean) => kind + (elite ? '+' : '');
  const model = (kind: ViewKind, elite: boolean): EnemyModel => {
    const k = key(kind, elite);
    let m = models.get(k);
    if (!m) models.set(k, (m = buildEnemy(kind, elite)));
    return m;
  };
  const host: ViewHost = {
    step: (v, at) => fx.step(at, v.spec),
    wake: (v) => fx.wake(v.group.position, v.markWorld(v.model.marks.eye, _e), v.spec, v.lightColor),
    land: (v, at, size) => fx.land(at, size, v.spec),
    shed: (_v2, at) => fx.shed(at),
    shieldOff: (v, at) => fx.shieldOff(at, v.lightColor),
    broke: (v, at) => {
      fx.broke(at, v.group.position.y, v.spec, v.lightColor, v.elite);
      // too many broken figures lying about: the oldest clears away
      const broken = all.filter((o) => o.id >= 0 && o.dead && !o.done).sort((a, b) => b.age - a.age);
      for (let i = MAX_BROKEN; i < broken.length; i++) broken[i - MAX_BROKEN].hurry();
    },
  };
  const make = (kind: ViewKind, elite: boolean): EnemyView => {
    const v = new EnemyView(model(kind, elite), root, host);
    v.eye = ctx.eye; // ch1-polish: loose pieces keep out of the eye
    root.add(v.group);
    all.push(v);
    return v;
  };
  const take = (kind: ViewKind, elite: boolean): EnemyView | null => {
    const free = pool.get(key(kind, elite));
    if (free?.length) return free.pop()!;
    if (all.length - pooled() >= MAX_VIEWS) return null;
    attach();
    return make(kind, elite);
  };
  const give = (v: EnemyView) => {
    v.release();
    const k = key(v.kind, v.elite);
    let free = pool.get(k);
    if (!free) pool.set(k, (free = []));
    free.push(v);
  };
  const pooled = () => {
    let n = 0;
    for (const f of pool.values()) n += f.length;
    return n;
  };

  /** Show one enemy this frame. */
  const show = (s: EnemyState, alpha: number, dt: number, calm: boolean) => {
    if (!isViewKind(s.kind)) return;
    let slot = slots.get(s.id);
    if (!slot) {
      // an enemy first seen already defeated is not drawn
      if (!s.alive || s.phase === 'dead') return;
      const v = take(s.kind, s.elite);
      if (!v) return;
      v.begin(s.id);
      slots.set(s.id, (slot = { view: v, tell: new Tell(), seen: stamp, line: newLineTell() }));
    }
    slot.seen = stamp;
    const v = slot.view;
    if (!v) return;
    v.update(s, alpha, dt, calm);
    const far = _v.copy(v.group.position).sub(ctx.eye).lengthSq() > CULL * CULL;
    v.group.visible = !far;
    const live = s.alive && !v.dead;
    const p = s.phaseDur > 0 ? clamp01(s.phaseT / s.phaseDur) : 0;
    // chapter 2 (maren): a line in the air instead of a marker on the ground
    const lined =
      (s.kind === 'lancer' && (s.attack === 'shot' || s.attack === 'reshot')) ||
      s.kind === 'skimmer' ||
      (s.kind === 'turret' && s.attack === 'shot'); // chapter 3 (emberlock): the turret's line
    if (lined && s.aim) {
      const lancer = s.kind === 'lancer' || s.kind === 'turret';
      const from = lancer ? v.markWorld(v.model.marks.weapon, _e) : v.chestWorld(_e);
      _d.set(s.aim.x, s.aim.y, s.aim.z);
      // held: past the share of the wind-up during which the line still follows
      const held = s.phase === 'windup' && p > (lancer ? 0.55 : 0.6);
      lines.line(
        slot.line,
        live && s.phase === 'windup',
        held,
        live && s.phase === 'attack',
        lancer,
        from,
        _d,
        v.lightColor,
        ctx.eye,
        clock,
        dt,
        calm,
      );
    }
    fx.tell(
      slot.tell,
      live && s.phase === 'windup',
      live && s.phase === 'attack',
      p,
      v.group.position.x,
      v.group.position.y,
      v.group.position.z,
      v.facing,
      lined ? null : reachOf(s),
      v.chestWorld(_d),
      v.lightColor,
      dt,
    );
    if (v.done) {
      give(v);
      slot.view = null;
    }
  };

  /** Enemies that were not listed this frame: broken ones fall on, the rest are gone. */
  const sweep = (dt: number) => {
    for (const [id, slot] of slots) {
      if (slot.seen === stamp) continue;
      const v = slot.view;
      if (v && v.dead && !v.done) {
        v.coast(dt);
        fx.tell(slot.tell, false, false, 0, 0, 0, 0, 0, null, _d.set(0, 0, 0), v.lightColor, dt);
        continue;
      }
      if (v) give(v);
      slots.delete(id);
    }
  };

  const dropAll = () => {
    for (const slot of slots.values()) if (slot.view) give(slot.view);
    slots.clear();
  };

  // ----- events ------------------------------------------------------------------------------
  const onEnemy = (e: EnemyEvent) => {
    const slot = slots.get(e.id);
    const v = slot?.view ?? null;
    const spec = isViewKind(e.kind) ? KIND_SPECS[e.kind] : KIND_SPECS.stalker;
    const light = v ? v.lightColor : HOSTILE;
    _v.set(e.at.x, e.at.y, e.at.z);
    switch (e.type) {
      case 'alert':
        if (v) fx.alert(v.markWorld(v.model.marks.eye, _e), spec, light);
        break;
      case 'tell':
        fx.tellSound(_v, e.attack ?? '');
        break;
      case 'attack':
        fx.attack(_v, v ? v.facing : 0, e.attack ?? '', spec, light);
        break;
      case 'hit': {
        const blocked = e.blocked ?? (e.damage !== undefined && e.damage <= 0);
        _d.set(e.dir?.x ?? 0, e.dir?.y ?? 0, e.dir?.z ?? 0);
        if (_d.lengthSq() > 1e-8) _d.normalize();
        // an event placed at the feet is lifted to the chest and brought to the near surface of
        // the body (toward where the blow came from): that is where it shows
        if (v && Math.abs(e.at.y - v.group.position.y) < 0.3) {
          _v.y = v.group.position.y + spec.chest;
          _v.x -= _d.x * spec.radius * 0.9;
          _v.z -= _d.z * spec.radius * 0.9;
        }
        v?.hit(_d.x, _d.z, blocked, fx.calm, clock);
        fx.hit(_v, _d, e.by ?? 'edge', blocked, light);
        break;
      }
      case 'stagger':
        _d.set(e.dir?.x ?? 0, e.dir?.y ?? 0, e.dir?.z ?? 0);
        if (v) _v.y = v.group.position.y + spec.chest;
        fx.stagger(_v, _d);
        break;
      case 'death':
        // the view breaks apart along the blow (its own state check would do it without a direction)
        if (v) v.die(e.dir?.x ?? 0, e.dir?.z ?? 0);
        else if (!slot) fx.broke(_v.setY(e.at.y + spec.chest * 0.8), e.at.y, spec, light, false);
        break;
      default:
      // 'spawn', 'wake' and 'guardBreak' are read from the enemy's state (EnemyView), so they
      // show even if the event is missed and never show twice
    }
  };
  const onIntegrity = (e: IntegrityEvent) => {
    if (e.type === 'heal') fx.healed();
    else {
      const lost = lastPips >= 0 ? lastPips - e.pips : 1;
      fx.hurt(e.from ?? null, e.type === 'down' || lost >= 2 || e.pips <= 1);
    }
    lastPips = e.pips;
  };
  const onFight = (e: CombatSimEvents['fight']) => {
    // an encounter that resets takes its enemies away at once: no broken pieces, no tells left over
    if (e.type === 'reset') dropAll();
  };
  const onCampaign = (e: CampaignSimEvents['campaign']) => {
    if (e.type === 'shard') collectShard();
  };

  // ----- the shard ---------------------------------------------------------------------------
  const placeShard = (chapter: ChapterId, x: number, y: number, z: number) => {
    shard?.dispose();
    shard = new ShardView(chapter);
    shard.place(x, y, z);
    shardAt[0] = x; // bosses: where it was placed (a boss may carry it, see frameShard)
    shardAt[1] = y; // bosses:
    shardAt[2] = z; // bosses:
    attach();
    root.add(shard.group, shard.line);
  };
  const hudTarget = () => {
    shardHud = { ...SHARD_HUD_DEFAULT };
    if (typeof document === 'undefined') return;
    const el = document.querySelector(SHARD_HUD_SELECTOR);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const w = window.innerWidth || 1,
      h = window.innerHeight || 1;
    shardHud.x = ((r.left + r.width / 2) / w) * 2 - 1;
    shardHud.y = 1 - ((r.top + r.height / 2) / h) * 2;
  };
  const collectShard = (): boolean => {
    if (!shard || !shard.collect()) return false;
    hudTarget();
    audioHub.engine?.shardCollect(shard.chapter);
    // time holds for an instant (off under Reduce Motion, inside the camera effects)
    ctx.cameraFx.beat({ stop: 0.07 });
    return true;
  };
  const shardAt = [0, 0, 0]; // bosses:
  const frameShard = (dt: number, calm: boolean) => {
    if (!shard) return;
    // bosses: a boss may carry the zone's shard (the Gatekeeper's left shoulder seal): follow it
    const at = !harnessShard && shard.state === 'idle' ? sim?.data?.campaign?.shard?.p : undefined; // bosses:
    const moved = at
      ? Math.abs(at[0] - shardAt[0]) + Math.abs(at[1] - shardAt[1]) + Math.abs(at[2] - shardAt[2])
      : 0; // bosses:
    if (at && moved > 0.02) shard.place((shardAt[0] = at[0]), (shardAt[1] = at[1]), (shardAt[2] = at[2])); // bosses:
    const was = shard.state;
    const r = shard.update(dt, ctx.camera, calm, shardHud.x, shardHud.y);
    if (r === 'arrived') fx.arrive(shardHud.x, shardHud.y, shard.light);
    const kit = fxHub.kit;
    if (r !== 'idle' || was !== 'idle' || !kit || calm) return;
    // a faint pull on the dust nearby: now and then a fleck drifts in to it
    dustT -= dt;
    if (dustT > 0 || kit.eyeDist(shard.group.position) > 28) return;
    dustT = 0.42;
    const a = dustN * 2.399963,
      el = ((dustN * 0.618034) % 1) * 1.6 - 0.8;
    dustN++;
    _d.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
    _v.copy(shard.group.position).addScaledVector(_d, 1.25);
    kit.stickers.spawn(_v, kit.dust, {
      sprite: Sprite.dot,
      size: 0.05,
      grow: 0.5,
      life: 0.95,
      vel: _d.multiplyScalar(-1.2),
      alpha: 0.55,
    });
  };

  // ----- puppets (the debug harness) ---------------------------------------------------------
  const puppets = new Puppets((e) => onEnemy(e));
  let harnessShard = false;
  const ahead = (dist: number, side: number, up: number, out: THREE.Vector3) => {
    const cam = ctx.camera;
    cam.updateMatrixWorld();
    cam.getWorldDirection(_d);
    _d.y = 0;
    if (_d.lengthSq() < 1e-6) _d.set(0, 0, -1);
    _d.normalize();
    // the floor is the runner's own when a level is up, else a body's height under the eye
    const floor = sim ? sim.player.pos.y : cam.position.y - 1.6;
    return out.set(
      cam.position.x + _d.x * dist - _d.z * side,
      floor + up,
      cam.position.z + _d.z * dist + _d.x * side,
    );
  };
  const viewsOnScreen = () => all.filter((v) => v.id >= 0 && v.group.visible);
  const harness: EnemyHarness = {
    place(kind, o = {}) {
      let x: number, y: number, z: number, yaw: number;
      if (o.at) {
        [x, y, z] = o.at;
        yaw = o.yaw ?? 0;
      } else {
        ahead(o.dist ?? 6, o.side ?? 0, 0, _v);
        x = _v.x;
        y = _v.y;
        z = _v.z;
        // facing the camera
        const cam = ctx.camera.position;
        yaw = o.yaw ?? Math.atan2(-(cam.x - x), -(cam.z - z)) + (o.turn ?? 0);
      }
      return puppets.place(kind, !!o.elite, x, y, z, yaw, o.phase ?? 'idle').id;
    },
    play: (id, steps, loop) => puppets.play(id, steps, loop),
    set: (id, patch) => puppets.set(id, patch as Partial<EnemyState>),
    hit(id, o = {}) {
      const p = puppets.get(id);
      if (!p) return;
      const dir = o.dir ?? ctx.camera.getWorldDirection(_d).toArray();
      const blocked = o.blocked ?? false;
      const damage = o.damage ?? (blocked ? 0 : 1);
      if (blocked) p.guard = Math.max(0, p.guard - 0.34);
      else p.health = Math.max(0, p.health - damage);
      onEnemy({
        type: 'hit',
        id,
        kind: p.kind,
        at: { ...p.pos },
        by: o.by ?? 'edge',
        dir: { x: dir[0], y: dir[1], z: dir[2] },
        damage,
        blocked,
      });
    },
    kill(id, o = {}) {
      const p = puppets.get(id);
      if (!p || !p.alive) return;
      const dir = o.dir ?? ctx.camera.getWorldDirection(_d).toArray();
      p.script = [];
      p.at = -1;
      p.alive = false;
      p.health = 0;
      p.phase = 'dead';
      p.phaseT = 0;
      p.phaseDur = 0;
      onEnemy({
        type: 'death',
        id,
        kind: p.kind,
        at: { ...p.pos },
        by: o.by ?? 'edge',
        dir: { x: dir[0], y: dir[1], z: dir[2] },
      });
    },
    integrity(type, o = {}) {
      const max = o.max ?? 5;
      const pips = o.pips ?? (type === 'heal' ? max : type === 'down' ? 0 : max - 1);
      const from = o.from ? { x: o.from[0], y: o.from[1], z: o.from[2] } : undefined;
      onIntegrity({ type, pips, max, from });
    },
    shard(o = {}) {
      if (o.at) _v.set(o.at[0], o.at[1], o.at[2]);
      else ahead(o.dist ?? 4, o.side ?? 0, o.up ?? 1.3, _v);
      placeShard(o.chapter ?? 1, _v.x, _v.y, _v.z);
      harnessShard = true;
    },
    collectShard,
    hold(on) {
      puppets.hold = on;
    },
    remove(id) {
      puppets.remove(id);
    },
    clear() {
      puppets.clear();
      if (harnessShard) {
        shard?.dispose();
        shard = null;
        harnessShard = false;
      }
      harness.backdrop(null);
    },
    backdrop(color, o = {}) {
      if (backdrop) {
        backdrop.traverse((n) => {
          const m = n as THREE.Mesh;
          if (m.isMesh) {
            m.geometry.dispose();
            (m.material as THREE.Material).dispose();
          }
        });
        backdrop.removeFromParent();
        backdrop = null;
      }
      if (color === null) return;
      attach();
      backdrop = new THREE.Group();
      const dist = o.dist ?? 6;
      ahead(dist + 5, 0, 0, _v);
      const card = new THREE.Mesh(
        new THREE.PlaneGeometry(90, 60),
        new THREE.MeshBasicMaterial({ color, fog: false }),
      );
      card.position.copy(_v);
      card.lookAt(ctx.camera.position.x, _v.y, ctx.camera.position.z);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(40, 40),
        new THREE.MeshBasicMaterial({ color: o.floor ?? color, fog: false }),
      );
      ahead(dist, 0, -0.01, _v);
      floor.position.copy(_v);
      floor.rotation.x = -Math.PI / 2;
      backdrop.add(card, floor);
      root.add(backdrop);
    },
    stats() {
      const shown = viewsOnScreen();
      const m: Record<string, { triangles: number; bones: number }> = {};
      for (const [k, v] of models) m[k] = { triangles: v.triangles, bones: v.bones.length };
      const sd = shard ? shard.debug() : null;
      return {
        views: shown.length,
        broken: shown.filter((v) => v.dead && !v.done).length,
        pooled: pooled(),
        // one draw per figure; markers and screen marks one each when anything is in them
        draws: shown.length + (fx.marks.count ? 1 : 0) + (fx.screen.count ? 1 : 0) + (sd ? sd.draws : 0),
        triangles:
          shown.reduce((n, v) => n + v.model.triangles, 0) + (sd && sd.state === 'idle' ? sd.triangles : 0),
        marks: fx.marks.count,
        screen: fx.screen.count,
        models: m,
        shard: sd,
        fx: fx.debug(),
        attached,
      };
    },
    views: () => all.filter((v) => v.id >= 0).map((v) => v.debug()),
    budgets() {
      const out: Record<string, { triangles: number; bones: number }> = {};
      for (const kind of ['stalker', 'bulwark'] as const)
        for (const elite of [false, true]) {
          const m = buildEnemy(kind, elite);
          out[key(kind, elite)] = { triangles: m.triangles, bones: m.bones.length };
          m.geometry.dispose();
        }
      return out;
    },
  };
  if (typeof window !== 'undefined')
    (window as unknown as { __vsEnemies?: EnemyHarness }).__vsEnemies = harness;

  // ----- the module --------------------------------------------------------------------------
  const disposeViews = () => {
    dropAll();
    for (const v of all) v.dispose();
    all.length = 0;
    pool.clear();
    for (const m of models.values()) m.geometry.dispose();
    models.clear();
  };

  // ch1-polish: 1-5's frozen stallholders, and their release when freed
  const holders = new HolderViews(ctx);
  return {
    level(s: Simulation, data: LevelData, menu: boolean) {
      // courses and the menu backdrop have no campaign block: nothing here runs for them
      const zone = menu ? undefined : data.campaign;
      if (!zone) return;
      holders.level(data); // ch1-polish:
      sim = s;
      estimate.reset();
      lastPips = s.combat ? s.combat.integrity : -1;
      off = [
        s.events.on('enemy', onEnemy),
        s.events.on('integrity', onIntegrity),
        s.events.on('fight', onFight),
        s.events.on('campaign', onCampaign),
      ];
      // build what the zone's fights will show, so it is compiled with the level and nothing
      // hitches when the first statue wakes
      const want = new Map<string, { kind: ViewKind; elite: boolean; n: number }>();
      for (const f of zone.fights ?? []) {
        for (const w of f.waves) {
          const per = new Map<string, number>();
          for (const sp of w.spawns) {
            if (!isViewKind(sp.kind)) continue;
            const k = key(sp.kind, !!sp.elite);
            per.set(k, (per.get(k) ?? 0) + 1);
            if (!want.has(k)) want.set(k, { kind: sp.kind, elite: !!sp.elite, n: 0 });
          }
          for (const [k, n] of per) want.get(k)!.n = Math.max(want.get(k)!.n, n);
        }
      }
      let budget = MAX_VIEWS;
      for (const w of want.values()) {
        attach();
        for (let i = 0; i < w.n && budget > 0; i++, budget--) give(make(w.kind, w.elite));
      }
      if (want.size) fx.mount();
      if (zone.shard && !zone.shard.taken) {
        const [x, y, z] = zone.shard.p;
        placeShard(chapterOf(s.meta.id), x, y, z);
      }
    },
    clear() {
      for (const f of off) f();
      off = [];
      sim = null;
      holders.clear(); // ch1-polish:
      puppets.clear();
      harnessShard = false;
      shard?.dispose();
      shard = null;
      harness.backdrop(null);
      disposeViews();
      fx.unmount();
      detach();
    },
    frame(dt: number) {
      holders.frame(dt); // ch1-polish:
      const enemies = sim?.combat?.enemies;
      if (!shard && !puppets.active && !slots.size && !(enemies && enemies.length)) {
        // nothing to draw (every course, most frames): let any last screen cue run out, do nothing else
        if (fx.busy) {
          fx.begin(dt);
          fx.end();
        } else if (attached && !sim && !backdrop) {
          // the harness was used on a course and is finished: take everything out again
          disposeViews();
          fx.unmount();
          detach();
        }
        return;
      }
      clock += dt;
      stamp++;
      const calm = fx.calm;
      fx.begin(dt);
      lines.begin();
      if (enemies && sim) {
        const alpha = estimate.update(sim.time, sim.dt, dt);
        for (let i = 0; i < enemies.length; i++) show(enemies[i], alpha, dt, calm);
      }
      if (puppets.active) {
        puppets.advance(dt);
        for (const p of puppets.list) show(p, puppets.alpha, dt, calm);
      }
      sweep(dt);
      lines.end();
      frameShard(dt, calm);
      fx.end();
    },
    dispose() {
      for (const f of off) f();
      off = [];
      holders.clear(); // ch1-polish:
      shard?.dispose();
      shard = null;
      disposeViews();
      fx.dispose();
      lines.dispose();
      detach();
      if (typeof window !== 'undefined')
        delete (window as unknown as { __vsEnemies?: EnemyHarness }).__vsEnemies;
    },
  };
}
