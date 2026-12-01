/**
 * Enemy views, feedback and the Keystone shard (src/character/enemies, src/fx/Enemy*,
 * src/render/ShardView): what the layer does with the contract's state and events, run headless
 * against a puppet and against a stand-in simulation.
 */
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { audioHub, AudioEngine } from '../../src/audio/AudioEngine';
import type {
  CampaignSimEvents,
  CombatSimEvents,
  CombatView,
  EnemyState,
  ZoneCampaign,
} from '../../src/campaign/contract';
import { attachEnemies, MAX_VIEWS } from '../../src/character/enemies/EnemyPresentation';
import { EnemyView, type ViewHost } from '../../src/character/enemies/EnemyView';
import { buildEnemy } from '../../src/character/enemies/models';
import { Puppet, Puppets } from '../../src/character/enemies/puppet';
import { Emitter } from '../../src/core/events';
import { SIM_DT } from '../../src/core/loop';
import type { PresentationCtx, PresentationEvents } from '../../src/core/presentation';
import { EnemyFx } from '../../src/fx/EnemyFx';
import { edgeMark, ringMark, ScreenShape, type EdgeMark } from '../../src/fx/ScreenMarks';
import type { Simulation } from '../../src/gameplay/Simulation';
import type { LevelData } from '../../src/levels/types';
import {
  buildMoteGeometry,
  buildShardGeometry,
  chapterOf,
  SHARD_TIMING,
  SHARD_VARIANTS,
  ShardView,
} from '../../src/render/ShardView';
import { motionProfile, type MotionProfile } from '../../src/settings/settings';
import { triangles } from '../../src/character/shapes';

type Spy = ReturnType<typeof vi.fn<(...args: any[]) => void>>;
type SpyHost = { [K in keyof ViewHost]: Spy };
const host = (): SpyHost => ({
  step: vi.fn(),
  wake: vi.fn(),
  land: vi.fn(),
  shed: vi.fn(),
  shieldOff: vi.fn(),
  broke: vi.fn(),
});
const stalker = buildEnemy('stalker', false),
  bulwark = buildEnemy('bulwark', false);

/** Run a view for `seconds` against a puppet, as the game does (ticks, then a frame at 60 Hz). */
function run(view: EnemyView, p: Puppet, seconds: number, calm = false, root?: THREE.Object3D) {
  const ev: CombatSimEvents['enemy'][] = [];
  const frames = Math.round(seconds * 60);
  for (let f = 0; f < frames; f++) {
    p.tick(ev);
    p.tick(ev);
    view.update(p, 1, 1 / 60, calm);
    (root ?? view.group).updateMatrixWorld(true);
  }
  return ev;
}
function setup(model = stalker, phase: EnemyState['phase'] = 'idle') {
  const world = new THREE.Group();
  const h = host();
  const view = new EnemyView(model, world, h);
  world.add(view.group);
  const p = new Puppet(7, model.kind, model.elite);
  p.phase = phase;
  view.begin(p.id);
  return { world, h, view, p };
}

describe('enemy view', () => {
  it('is one skinned mesh: one draw call, the model’s triangles, shared geometry', () => {
    const { view } = setup();
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.length).toBe(1);
    expect(meshes[0]).toBeInstanceOf(THREE.SkinnedMesh);
    expect(meshes[0].geometry).toBe(stalker.geometry);
    expect(triangles(meshes[0].geometry)).toBe(stalker.triangles);
  });

  it('interpolates its position between the last two ticks', () => {
    const { view, p } = setup();
    p.prevPos.x = 10;
    p.pos.x = 10.06;
    view.update(p, 0, 1 / 60, false);
    expect(view.group.position.x).toBeCloseTo(10, 6);
    view.update(p, 0.5, 1 / 60, false);
    expect(view.group.position.x).toBeCloseTo(10.03, 6);
    view.update(p, 1, 1 / 60, false);
    expect(view.group.position.x).toBeCloseTo(10.06, 6);
  });

  it('keeps a standing foot on the ground in every grounded phase', () => {
    for (const model of [stalker, bulwark])
      for (const phase of ['idle', 'alert', 'circle', 'windup', 'recover', 'stagger'] as const) {
        const { view, p, world } = setup(model, phase);
        p.phaseDur = 0.6;
        p.attack = model.kind === 'stalker' ? 'lunge' : 'bash';
        run(view, p, 0.5, false, world);
        const d = view.debug();
        const ankle = model.bones[model.index.footL].p[1];
        expect(Math.min(d.footL[1], d.footR[1]), `${model.kind} ${phase}`).toBeGreaterThan(ankle - 0.07);
        expect(Math.min(d.footL[1], d.footR[1]), `${model.kind} ${phase}`).toBeLessThan(ankle + 0.07);
      }
  });

  it('steps in time with the ground it covers, and stops stepping when it stops', () => {
    const { view, p, h, world } = setup();
    p.script = [{ phase: 'pursue', dur: 0, move: [6, 0] }];
    run(view, p, 2, false, world);
    const d = view.debug();
    expect(d.speed).toBeGreaterThan(5.5);
    expect(d.speed).toBeLessThan(6.5);
    // 12 m at 6 m/s is about 12 / 2.46 strides: two footfalls each
    const steps = h.step.mock.calls.length;
    expect(steps).toBeGreaterThanOrEqual(8);
    expect(steps).toBeLessThanOrEqual(11);
    p.script = [{ phase: 'pursue', dur: 0 }];
    p.at = -1;
    run(view, p, 1, false, world);
    const stride = view.debug().stride;
    run(view, p, 1, false, world);
    expect(view.debug().stride).toBe(stride);
    expect(h.step.mock.calls.length).toBeLessThanOrEqual(steps + 1);
  });

  it('a teleport is not a sprint: no stride, no speed, no interpolation across it', () => {
    const { view, p, world } = setup();
    run(view, p, 0.2, false, world);
    p.prevPos.x = 0;
    p.pos.x = 40;
    view.update(p, 0.5, 1 / 60, false);
    expect(view.group.position.x).toBe(40);
    expect(view.debug().speed).toBeLessThan(0.01);
    expect(view.debug().stride).toBe(0);
  });

  it('sleeps as stone with its lights out, and wakes once: stone fades, the lights come on', () => {
    const { view, p, h, world } = setup(stalker, 'asleep');
    run(view, p, 0.5, false, world);
    expect(view.debug().stone).toBe(1);
    expect(view.debug().glow).toBeLessThan(0.01);
    const still = JSON.stringify(view.debug().head);
    run(view, p, 0.5, false, world);
    expect(JSON.stringify(view.debug().head)).toBe(still); // a statue does not breathe
    p.script = [{ phase: 'alert', dur: 0.8 }, { phase: 'circle' }];
    run(view, p, 0.1, false, world);
    expect(h.wake).toHaveBeenCalledTimes(1);
    expect(view.debug().stone).toBeLessThan(1);
    expect(view.debug().stone).toBeGreaterThan(0.5);
    run(view, p, 1.2, false, world);
    expect(view.debug().stone).toBe(0);
    expect(view.debug().glow).toBeGreaterThan(0.8);
    expect(h.wake).toHaveBeenCalledTimes(1);
  });

  it('the wind-up glow only ever rises through the warning (no blinking), and is lower when calm', () => {
    const peak = (calm: boolean) => {
      const { view, p, world } = setup(stalker, 'circle');
      run(view, p, 0.3, calm, world);
      p.script = [{ phase: 'windup', attack: 'lunge', dur: 0.6 }];
      p.at = -1;
      let last = view.debug().glow,
        top = 0;
      for (let f = 0; f < 36; f++) {
        run(view, p, 1 / 60, calm, world);
        const g = view.debug().glow;
        expect(g).toBeGreaterThanOrEqual(last - 1e-4);
        last = g;
        top = Math.max(top, g);
      }
      return top;
    };
    const normal = peak(false),
      calm = peak(true);
    expect(normal).toBeGreaterThan(2);
    expect(calm).toBeLessThan(normal);
    expect(calm).toBeGreaterThan(1.3);
  });

  it('answers a hit with a tint that fades; rapid hits do not strobe; calm is far gentler', () => {
    const { view, p, world } = setup();
    run(view, p, 0.2, false, world);
    view.hit(0, 1, false, false, 1.0);
    view.update(p, 1, 1 / 240, false);
    const first = view.debug().flash;
    expect(first).toBeGreaterThan(0.6);
    // a second blow a tenth of a second later gets only a small answer
    run(view, p, 0.1, false, world);
    expect(view.debug().flash).toBeLessThan(0.2);
    view.hit(0, 1, false, false, 1.1);
    view.update(p, 1, 1 / 240, false);
    expect(view.debug().flash).toBeLessThan(first * 0.5);
    run(view, p, 0.6, false, world);
    expect(view.debug().flash).toBe(0);
    // a blocked hit is paler than a landed one; Reduce Motion is a soft tint
    view.hit(0, 1, true, false, 3);
    view.update(p, 1, 1 / 240, false);
    expect(view.debug().flash).toBeLessThan(first);
    run(view, p, 0.6, false, world);
    view.hit(0, 1, false, true, 5);
    view.update(p, 1, 1 / 240, true);
    expect(view.debug().flash).toBeLessThan(0.3);
  });

  it('drops the shield when the guard reaches zero, once, and fights on without it', () => {
    const { view, p, h, world } = setup(bulwark, 'circle');
    run(view, p, 0.3, false, world);
    expect(view.debug().shield).toBe(true);
    expect(view.pieces).toBe(0);
    p.guard = 0;
    run(view, p, 0.1, false, world);
    expect(h.shieldOff).toHaveBeenCalledTimes(1);
    expect(view.debug().shield).toBe(false);
    expect(view.pieces).toBe(3);
    expect(view.dead).toBe(false);
    // the slabs fall, lie, and are gone within a few seconds; the figure is still there
    run(view, p, 4, false, world);
    expect(view.pieces).toBe(0);
    expect(h.land).toHaveBeenCalled();
    expect(h.shieldOff).toHaveBeenCalledTimes(1);
    expect(view.done).toBe(false);
  });

  it('an enemy first seen without its guard simply has no shield (no pieces thrown)', () => {
    const { view, p, h, world } = setup(bulwark, 'circle');
    p.guard = 0;
    run(view, p, 0.2, false, world);
    expect(view.debug().shield).toBe(false);
    expect(view.pieces).toBe(0);
    expect(h.shieldOff).not.toHaveBeenCalled();
  });

  it('sheds a plate at half health and another at a quarter', () => {
    const { view, p, h, world } = setup();
    run(view, p, 0.2, false, world);
    p.health = p.maxHealth * 0.5;
    run(view, p, 0.1, false, world);
    expect(view.debug().shed).toBe(1);
    expect(h.shed).toHaveBeenCalledTimes(1);
    p.health = p.maxHealth * 0.2;
    run(view, p, 0.1, false, world);
    expect(view.debug().shed).toBe(2);
  });

  it('breaks into its own plates on defeat, every bone a fragment, and is reusable afterwards', () => {
    const { view, p, h, world } = setup(stalker, 'circle');
    run(view, p, 0.3, false, world);
    p.script = [{ phase: 'dead' }];
    p.at = -1;
    run(view, p, 0.05, false, world);
    expect(view.dead).toBe(true);
    expect(h.broke).toHaveBeenCalledTimes(1);
    expect(view.pieces).toBe(stalker.bones.length - 1);
    // the pieces fly apart: half a second on they are spread over more than the figure's height
    run(view, p, 0.5, false, world);
    let lo = Infinity,
      hi = -Infinity;
    world.traverse((o) => {
      if (!(o as THREE.Bone).isBone || o.parent !== world) return;
      lo = Math.min(lo, o.position.x);
      hi = Math.max(hi, o.position.x);
    });
    expect(hi - lo).toBeGreaterThan(1.5);
    // they land, shrink away, and the view reports it is finished
    run(view, p, 4, false, world);
    expect(view.pieces).toBe(0);
    expect(view.done).toBe(true);
    // back to the pool and out again: the skeleton is whole and under the figure
    view.release();
    view.begin(8);
    let loose = 0;
    world.traverse((o) => (o as THREE.Bone).isBone && o.parent === world && loose++);
    expect(loose).toBe(0);
    const q = new Puppet(8, 'stalker', false);
    run(view, q, 0.3, false, world);
    expect(view.dead).toBe(false);
    expect(view.debug().head[1]).toBeGreaterThan(1.2);
  });
});

describe('puppets', () => {
  it('advance in fixed ticks through a script and announce what the simulation would', () => {
    const seen: string[] = [];
    const ps = new Puppets((e) => seen.push(e.type + (e.attack ? ':' + e.attack : '')));
    const p = ps.place('stalker', false, 0, 0, 0, 0, 'asleep');
    ps.play(p.id, [
      { phase: 'alert', dur: 0.1 },
      { phase: 'windup', attack: 'lunge', dur: 0.4 },
      { phase: 'attack', attack: 'lunge', dur: 0.2, move: [10, 0] },
      { phase: 'stagger', dur: 0.2 },
      { phase: 'dead' },
    ]);
    for (let i = 0; i < 70; i++) ps.advance(1 / 60);
    expect(seen).toEqual(['spawn', 'wake', 'alert', 'tell:lunge', 'attack:lunge', 'stagger', 'death']);
    expect(p.alive).toBe(false);
    // the lunge covered 10 m/s for 0.2 s along its facing (yaw 0 looks down -Z)
    expect(p.pos.z).toBeCloseTo(-2, 1);
    expect(ps.alpha).toBeGreaterThanOrEqual(0);
    expect(ps.alpha).toBeLessThan(1);
    // prevPos trails pos by exactly one tick while it moves
    const q = ps.place('bulwark', false, 0, 0, 0, Math.PI / 2, 'idle');
    ps.play(q.id, [{ phase: 'pursue', dur: 0, move: [3, 0] }]);
    ps.advance(0.5);
    expect(q.prevPos.x - q.pos.x).toBeCloseTo(3 * SIM_DT, 6);
  });
});

describe('screen marks', () => {
  const e: EdgeMark = { on: false, x: 0, y: 0, angle: 0 };
  const TAN = Math.tan((80 * Math.PI) / 360),
    ASPECT = 16 / 9;
  it('needs no marker for a point in view', () => {
    expect(edgeMark(0.5, 0.2, -6, TAN, ASPECT, e).on).toBe(true);
  });
  it('marks a point off to one side on that edge, pointing that way', () => {
    edgeMark(9, 0, -1, TAN, ASPECT, e);
    expect(e.on).toBe(false);
    expect(e.x).toBeCloseTo(0.88, 5);
    expect(Math.abs(e.y)).toBeLessThan(0.05);
    expect(Math.cos(e.angle)).toBeGreaterThan(0.99);
    edgeMark(-9, 0, -1, TAN, ASPECT, e);
    expect(e.x).toBeCloseTo(-0.88, 5);
    expect(Math.cos(e.angle)).toBeLessThan(-0.99);
  });
  it('marks a point behind the runner at the bottom, leaning to its side', () => {
    edgeMark(0, 0, 5, TAN, ASPECT, e);
    expect(e.on).toBe(false);
    expect(e.y).toBeCloseTo(-0.8, 5);
    expect(Math.abs(e.x)).toBeLessThan(0.01);
    edgeMark(3, 0, 5, TAN, ASPECT, e);
    expect(e.x).toBeGreaterThan(0.2);
    expect(e.y).toBeCloseTo(-0.8, 5);
  });
  it('always keeps the marker inside the frame', () => {
    for (let i = 0; i < 200; i++) {
      const a = i * 0.7,
        b = i * 0.31;
      edgeMark(Math.cos(a) * 20, Math.sin(b) * 8, Math.sin(a) * 20, TAN, ASPECT, e);
      expect(Math.abs(e.x)).toBeLessThanOrEqual(0.93);
      expect(Math.abs(e.y)).toBeLessThanOrEqual(0.93);
    }
  });
  it('lays the direction of a blow on a ring: ahead at the top, behind at the bottom', () => {
    expect(ringMark(0, 0.4, ASPECT, e).y).toBeCloseTo(0.4, 6);
    expect(ringMark(Math.PI, 0.4, ASPECT, e).y).toBeCloseTo(-0.4, 6);
    expect(ringMark(Math.PI / 2, 0.4, ASPECT, e).x).toBeCloseTo(0.4 / ASPECT, 6);
  });
});

// ----- a stand-in for the game round the layer ---------------------------------------------------
function makeCtx(reduceMotion = false) {
  const camera = new THREE.PerspectiveCamera(80, 16 / 9, 0.1, 500);
  camera.position.set(0, 1.6, 0);
  camera.updateMatrixWorld(true);
  const fx = { kick: vi.fn(), shake: vi.fn(), beat: vi.fn() };
  const motion: MotionProfile = motionProfile({
    motionIntensity: 1,
    reduceMotion,
    cameraRoll: 1,
    speedFov: 1,
    speedLines: 1,
    armSway: 1,
    headBob: 1,
    cameraShake: 1,
  } as Parameters<typeof motionProfile>[0]);
  const ctx: PresentationCtx = {
    bus: new Emitter<PresentationEvents>(),
    scene: new THREE.Scene(),
    viewScene: new THREE.Scene(),
    camera,
    eye: camera.position,
    cameraFx: fx,
    motion: () => motion,
    density: () => 1,
    accent: new THREE.Color(0xff9a3c),
    character: null,
    destructibles: null,
    form: () => 'base',
  };
  return { ctx, fx };
}
const sounds = () => {
  const names = [
    'enemyStep',
    'enemyWake',
    'enemyAlert',
    'enemyTell',
    'enemyAttack',
    'enemyHit',
    'guardBreak',
    'enemyDefeat',
    'runnerHit',
    'integrityPip',
    'shardCollect',
  ] as const;
  const spy = Object.fromEntries(names.map((n) => [n, vi.fn()])) as Record<
    (typeof names)[number],
    ReturnType<typeof vi.fn>
  >;
  audioHub.engine = spy as unknown as AudioEngine;
  return spy;
};
function makeSim(enemies: EnemyState[]) {
  const events = new Emitter<CombatSimEvents & CampaignSimEvents>();
  const combat: CombatView = {
    integrity: 5,
    maxIntegrity: 5,
    enemies,
    weapon: 'edge',
    fightState: () => 'active',
    defeated: { standard: 0, elite: 0 },
    damageTaken: 0,
  };
  const sim = {
    events,
    combat,
    time: 0,
    dt: SIM_DT,
    meta: { id: 'c1-01' },
    player: { pos: { x: 0, y: 0, z: 0 } },
  };
  return { sim: sim as unknown as Simulation, events, raw: sim };
}
const zone = (campaign?: ZoneCampaign) => ({ campaign }) as unknown as LevelData;
/** Meshes that would be drawn (hidden parents hide their children). */
const count = (root: THREE.Object3D) => {
  let n = 0;
  root.traverseVisible((o) => (o as THREE.Mesh).isMesh && n++);
  return n;
};

describe('the enemy layer', () => {
  it('does nothing at all on a course: no subscriptions, nothing in the scene, nothing per frame', () => {
    const { ctx } = makeCtx();
    const layer = attachEnemies(ctx);
    const { sim, events } = makeSim([]);
    const on = vi.spyOn(events, 'on');
    layer.level!(sim, zone(), false);
    for (let i = 0; i < 5; i++) layer.frame!(1 / 60, i / 60);
    expect(on).not.toHaveBeenCalled();
    expect(ctx.scene.children.length).toBe(0);
    expect(ctx.viewScene.children.length).toBe(0);
    // nor for the menu backdrop, even if its data carried a campaign block
    layer.level!(sim, zone({ shard: { p: [0, 1, 0] } }), true);
    expect(ctx.scene.children.length).toBe(0);
    layer.clear!();
    layer.dispose!();
  });

  it('shows what the simulation publishes, needing only `sim.combat`, and clears it all away', () => {
    const spy = sounds();
    const { ctx } = makeCtx();
    const layer = attachEnemies(ctx);
    const a = new Puppet(1, 'stalker', false),
      b = new Puppet(2, 'bulwark', true),
      c = new Puppet(3, 'stalker', false);
    a.pos.z = a.prevPos.z = -6;
    b.pos.z = b.prevPos.z = -8;
    c.pos.z = c.prevPos.z = 5; // behind the camera
    const enemies: EnemyState[] = [a, b, c, { ...a, id: 9, kind: 'forgehand' } as EnemyState];
    const { sim, events, raw } = makeSim(enemies);
    layer.level!(
      sim,
      zone({
        fights: [
          {
            id: 'court',
            floors: [],
            waves: [
              {
                spawns: [
                  { kind: 'stalker', p: [0, 0, 0] },
                  { kind: 'stalker', p: [1, 0, 0] },
                  { kind: 'bulwark', p: [2, 0, 0], elite: true },
                ],
              },
            ],
          },
        ],
        shard: { p: [3, 1.2, -4] },
      }),
      false,
    );
    // the fights' views are built with the level (so they compile with it) but drawn only when used
    expect(ctx.scene.children.length).toBe(2); // the layer's group and the ground markers
    expect(count(ctx.scene)).toBe(3); // just the shard
    const ev: CombatSimEvents['enemy'][] = [];
    const frame = () => {
      for (const p of [a, b, c]) p.tick(ev);
      raw.time += SIM_DT;
      layer.frame!(SIM_DT, raw.time);
      ctx.scene.updateMatrixWorld(true);
    };
    frame();
    // three figures (the kind with no model yet is skipped), one draw each, plus the shard's three
    expect(count(ctx.scene)).toBe(3 + 3);
    // a wind-up out of view: a ground marker and a mark on the edge of the screen; in view: no edge mark
    c.script = [{ phase: 'windup', attack: 'lunge', dur: 0.6 }];
    a.script = [{ phase: 'windup', attack: 'lunge', dur: 0.6 }];
    for (let i = 0; i < 30; i++) {
      frame();
      for (const e of ev.splice(0)) events.emit('enemy', e);
    }
    expect(spy.enemyTell).toHaveBeenCalledTimes(2);
    expect(spy.enemyTell.mock.calls[0][0]).toBe('lunge');
    const marks = ctx.scene.children[1] as THREE.Mesh,
      screen = ctx.viewScene.children[0] as THREE.Mesh;
    expect((marks.geometry as THREE.InstancedBufferGeometry).instanceCount).toBe(2);
    expect((screen.geometry as THREE.InstancedBufferGeometry).instanceCount).toBe(1);
    // hits: blocked and landed sound different; a blocked flag absent, zero damage reads as blocked
    events.emit('enemy', {
      type: 'hit',
      id: 2,
      kind: 'bulwark',
      at: { ...b.pos },
      by: 'edge',
      damage: 0,
      dir: { x: 0, y: 0, z: -1 },
    });
    events.emit('enemy', {
      type: 'hit',
      id: 1,
      kind: 'stalker',
      at: { ...a.pos },
      by: 'fangs',
      damage: 1,
      dir: { x: 0, y: 0, z: -1 },
    });
    expect(spy.enemyHit.mock.calls.map((x) => [x[0], x[1]])).toEqual([
      ['edge', true],
      ['fangs', false],
    ]);
    // the runner is struck, then mends
    events.emit('integrity', { type: 'damage', pips: 4, max: 5, from: { x: 5, y: 1, z: 0 } });
    events.emit('integrity', { type: 'heal', pips: 5, max: 5 });
    expect(spy.runnerHit).toHaveBeenCalledWith(false);
    expect(spy.integrityPip).toHaveBeenCalledTimes(1);
    // a defeat: the figure breaks up and its pieces fall on after the enemy leaves the list
    events.emit('enemy', {
      type: 'death',
      id: 1,
      kind: 'stalker',
      at: { ...a.pos },
      dir: { x: 0, y: 0, z: -1 },
    });
    expect(spy.enemyDefeat).toHaveBeenCalledTimes(1);
    enemies.splice(0, 1);
    for (let i = 0; i < 20; i++) frame();
    // still drawn, in pieces: three figures, the shard's three, the ground markers
    expect(count(ctx.scene)).toBe(3 + 3 + 1);
    for (let i = 0; i < 500; i++) frame();
    expect(count(ctx.scene)).toBe(2 + 3 + 1); // the pieces have gone
    // the shard is taken: its own sound, a held beat, and it is gone when the line arrives
    events.emit('campaign', { type: 'shard' });
    expect(spy.shardCollect).toHaveBeenCalledWith(1);
    expect(ctx.cameraFx.beat).toHaveBeenCalledWith({ stop: 0.07 });
    for (let i = 0; i < 130; i++) frame();
    expect(count(ctx.scene)).toBe(2 + 1);
    // an encounter reset takes its enemies away at once: no pieces, no markers left behind
    enemies.length = 0;
    events.emit('fight', { type: 'reset', id: 'court' });
    frame();
    expect(count(ctx.scene)).toBe(0);
    // leaving the level removes everything and stops listening
    layer.clear!();
    expect(ctx.scene.children.length).toBe(0);
    expect(ctx.viewScene.children.length).toBe(0);
    const before = spy.enemyHit.mock.calls.length;
    events.emit('enemy', { type: 'hit', id: 2, kind: 'bulwark', at: { ...b.pos } });
    expect(spy.enemyHit.mock.calls.length).toBe(before);
    layer.dispose!();
    audioHub.engine = null;
  });

  it('does not draw a shard that is already owned, and never more figures than its budget', () => {
    const { ctx } = makeCtx();
    const layer = attachEnemies(ctx);
    const enemies: EnemyState[] = [];
    for (let i = 0; i < MAX_VIEWS + 6; i++) {
      const p = new Puppet(i + 1, 'stalker', false);
      p.pos.x = p.prevPos.x = i;
      p.pos.z = p.prevPos.z = -10;
      enemies.push(p);
    }
    const { sim, raw } = makeSim(enemies);
    layer.level!(sim, zone({ shard: { p: [0, 1, 0], taken: true } }), false);
    expect(ctx.scene.children.length).toBe(0);
    raw.time += SIM_DT;
    layer.frame!(SIM_DT, 0);
    expect(count(ctx.scene)).toBe(MAX_VIEWS);
    layer.clear!();
    layer.dispose!();
  });
});

describe('feedback and comfort', () => {
  it('a blow on the runner moves the camera briefly; under Reduce Motion it does not, and the marks are softer', () => {
    sounds();
    for (const calm of [false, true]) {
      const { ctx, fx } = makeCtx(calm);
      const f = new EnemyFx(ctx);
      expect(f.calm).toBe(calm);
      f.hurt({ x: 4, y: 1.6, z: 0 }, false);
      if (calm) {
        expect(fx.kick).not.toHaveBeenCalled();
        expect(fx.shake).not.toHaveBeenCalled();
      } else {
        expect(fx.kick).toHaveBeenCalled();
        expect(fx.shake).toHaveBeenCalled();
        // the flinch is small: no kick is larger than a dash's
        for (const [, amount] of fx.kick.mock.calls) expect(Math.abs(amount)).toBeLessThan(1);
      }
      // the direction mark rises once and falls once; the frame's edge only fades: never a blink
      const screen = ctx.viewScene.children[0] as THREE.Mesh;
      const alphaOf = (shape: number) => {
        const col = screen.geometry.getAttribute('aCol'),
          look = screen.geometry.getAttribute('aLook');
        for (let i = 0; i < (screen.geometry as THREE.InstancedBufferGeometry).instanceCount; i++)
          if (look.getY(i) === shape) return col.getW(i);
        return 0;
      };
      let top = 0,
        last = 0,
        turns = 0,
        rising = true,
        edge = Infinity;
      for (let i = 0; i < 120; i++) {
        f.begin(1 / 60);
        f.end();
        const a = alphaOf(ScreenShape.wedge);
        top = Math.max(top, a);
        if (rising && a < last - 1e-6) {
          rising = false;
          turns++;
        } else if (!rising && a > last + 1e-6) {
          rising = true;
          turns++;
        }
        last = a;
        const v = alphaOf(ScreenShape.vignette);
        expect(v).toBeLessThanOrEqual(edge + 1e-6);
        expect(v).toBeLessThan(0.45);
        edge = v;
      }
      expect(top).toBeGreaterThan(0.5);
      if (calm) expect(top).toBeLessThan(0.75);
      expect(turns).toBe(1);
      expect(f.busy).toBe(false);
      f.dispose();
    }
    audioHub.engine = null;
  });

  it('the new sounds are safe to call before the audio has started', () => {
    const a = new AudioEngine();
    expect(audioHub.engine).toBe(a);
    a.enemyStep(1, 1, 0.5);
    a.enemyWake(0.3, 1);
    a.enemyAlert(0.3, 1);
    for (const t of ['lunge', 'sweep', 'bash', 'slam', 'other']) a.enemyTell(t, 1, -0.5);
    a.enemyAttack('lunge', 1);
    a.enemyAttack('bash', 1);
    for (const by of ['edge', 'fangs', 'caster', 'breaker', 'lash', 'gauntlets', 'line', 'env', 'body']) {
      a.enemyHit(by, false, 1);
      a.enemyHit(by, true, 1);
    }
    a.guardBreak(1);
    a.enemyDefeat(1, 1);
    a.runnerHit(true);
    a.integrityPip();
    for (let c = 1; c <= 6; c++) a.shardCollect(c);
    audioHub.engine = null;
  });
});

describe('the Keystone shard', () => {
  it('is one family of six small models', () => {
    const names = new Set<string>();
    for (const c of [1, 2, 3, 4, 5, 6] as const) {
      const v = SHARD_VARIANTS[c];
      names.add(v.name);
      const g = buildShardGeometry(v);
      expect(triangles(g)).toBeLessThan(400);
      expect(triangles(g)).toBeGreaterThan(20);
      // a splinter, not a ball: clearly longer than it is wide
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      expect(bb.max.y - bb.min.y).toBeGreaterThan((bb.max.x - bb.min.x) * 1.3);
    }
    expect(names.size).toBe(6);
    expect(SHARD_VARIANTS[1].name).toBe('sandstone gold');
    expect(triangles(buildMoteGeometry())).toBeLessThan(200);
    // built the same way every time
    const a = buildShardGeometry(SHARD_VARIANTS[1]).getAttribute('position').array,
      b = buildShardGeometry(SHARD_VARIANTS[1]).getAttribute('position').array;
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it("is asymmetric: no facet of the crystal's waist mirrors another", () => {
    const g = buildShardGeometry({ ...SHARD_VARIANTS[1], splinters: 0 });
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    expect(Math.abs(bb.max.x + bb.min.x)).toBeGreaterThan(0.01);
    expect(Math.abs(bb.max.z + bb.min.z)).toBeGreaterThan(0.005);
  });

  it('knows its chapter from the level id', () => {
    expect(chapterOf('c1-01')).toBe(1);
    expect(chapterOf('c4-10')).toBe(4);
    expect(chapterOf('awakening')).toBe(1);
    expect(chapterOf(undefined)).toBe(1);
  });

  it('floats where it was placed, then holds, folds and flies to the counter, and is gone', () => {
    for (const calm of [false, true]) {
      const cam = new THREE.PerspectiveCamera(80, 16 / 9, 0.1, 500);
      cam.position.set(0, 1.6, 4);
      cam.updateMatrixWorld(true);
      const s = new ShardView(1);
      s.place(0, 1.4, 0);
      const ys: number[] = [];
      for (let i = 0; i < 240; i++) {
        expect(s.update(1 / 60, cam, calm, 0.86, 0.82)).toBe('idle');
        ys.push(s.group.position.y);
      }
      // it bobs gently about its place and stays put
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.1);
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.3);
      expect(s.group.position.x).toBe(0);
      expect(s.debug().draws).toBe(3);
      expect(s.collect()).toBe(true);
      expect(s.collect()).toBe(false);
      const seen: string[] = [];
      let frames = 0,
        end: THREE.Vector3 | null = null;
      for (; frames < 200; frames++) {
        const r = s.update(1 / 120, cam, calm, 0.86, 0.82);
        if (seen[seen.length - 1] !== r) seen.push(r);
        if (r === 'flying') {
          const p = s.line as THREE.Mesh;
          const a = p.geometry.getAttribute('position');
          end = new THREE.Vector3(a.getX(2), a.getY(2), a.getZ(2));
        }
        if (r === 'arrived') break;
      }
      expect(seen).toEqual(['holding', 'folding', 'flying', 'arrived']);
      expect(frames / 120).toBeCloseTo(SHARD_TIMING.hold + SHARD_TIMING.fold + SHARD_TIMING.fly, 1);
      // the head of the line ended at the counter's place on the screen
      const ndc = end!.project(cam);
      expect(ndc.x).toBeCloseTo(0.86, 1);
      expect(ndc.y).toBeCloseTo(0.82, 1);
      expect(s.update(1 / 60, cam, calm, 0.86, 0.82)).toBe('gone');
      expect(s.group.visible).toBe(false);
      s.dispose();
    }
  });
});
