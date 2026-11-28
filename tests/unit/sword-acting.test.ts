/**
 * Sword strokes as acted by the first-person body: anticipation, a committed cut with the
 * shoulders and torso in it, follow-through and recovery; heavier strokes read heavier; and the
 * blade itself always points exactly where the simulation says it does.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Body } from '../../src/character/Body';
import { Gait } from '../../src/character/Gait';
import { bladeDir, Slash, slashNames, SLASHES, Sword, SwordPhase, windupOf } from '../../src/gameplay/Sword';
import { MoveState } from '../../src/movement/types';

const DT = 1 / 120;

function rig(dt = DT) {
  const body = new Body(new THREE.Scene(), new THREE.Scene());
  const gait = new Gait();
  const sword = new Sword();
  body.setSword(sword);
  const pl = {
    state: MoveState.Idle as MoveState,
    speed: 0,
    grounded: true,
    vel: { x: 0, y: 0, z: 0 },
    airTime: 0,
    wallSide: 1 as 1 | -1,
    vaultT: 0,
    yaw: 0,
    pitch: 0,
    pos: { x: 0, y: 0, z: 0 },
    height: 1.8,
  };
  const feet = new THREE.Vector3();
  const inner = body as unknown as {
    arms: { spring: { p: THREE.Vector3 } }[];
    armRoot: THREE.Group;
    twist: { p: THREE.Vector3 };
    push: { p: THREE.Vector3 };
  };
  const frame = (o: { attack?: boolean; sword?: boolean } = {}) => {
    sword.tick(
      { attackPressed: !!o.attack, swordPressed: !!o.sword } as never,
      pl as never,
      dt,
      [],
      () => {},
    );
    gait.update(pl as never, dt, 0);
    body.update(pl as never, feet, gait, dt, 0, 0, 0);
  };
  const frames = (n: number) => {
    for (let i = 0; i < n; i++) frame();
  };
  return { body, inner, sword, pl, frame, frames };
}
type Rig = ReturnType<typeof rig>;

/** Bring the rig to the start of a stroke of the given kind (the attack has just been pressed). */
function begin(kind: Slash, r: Rig = rig()): Rig {
  if (kind === Slash.Running) {
    r.pl.state = MoveState.Sprint;
    r.pl.speed = 10;
    r.pl.vel.z = -10;
    r.frames(30);
    r.frame({ attack: true }); // straight out of the sheath at a run
  } else {
    r.frame({ sword: true });
    r.frames(60);
    if (kind === Slash.Aerial) {
      r.pl.state = MoveState.Air;
      r.pl.grounded = false;
      r.frames(20);
    }
    r.frame({ attack: true });
    // the ground combo: horizontal, then diagonal, then vertical
    const chain = kind === Slash.Diagonal ? 1 : kind === Slash.Vertical ? 2 : 0;
    for (let c = 0; c < chain; c++) {
      r.frame({ attack: true }); // buffer the next stroke
      const serial = r.sword.serial;
      for (let i = 0; i < 200 && r.sword.serial === serial; i++) r.frame();
    }
  }
  expect(r.sword.phase).toBe(SwordPhase.Attack);
  expect(r.sword.pose.kind).toBe(kind);
  return r;
}

/** Play a stroke to its end and note what the body did. */
function play(r: Rig) {
  const p = r.sword.pose;
  const sl = SLASHES[p.kind];
  const wu = windupOf(p);
  const d: [number, number, number] = [0, 0, 0];
  const up = new THREE.Vector3();
  const want = new THREE.Vector3();
  const serial = r.sword.serial;
  let bladeErr = 0;
  let maxTurn = 0;
  let maxOff = 0;
  let prevQ = r.inner.armRoot.quaternion.clone();
  let prevOff = r.inner.arms[1].spring.p.clone();
  const coiled = new THREE.Vector3();
  const peak = new THREE.Vector3();
  let dip = 0;
  let settled = -1;
  for (let i = 0; i < 240; i++) {
    if (i > 0) r.frame();
    const attacking = r.sword.phase === SwordPhase.Attack && r.sword.serial === serial;
    const q = r.inner.armRoot.quaternion;
    if (attacking && r.body.swordShown) {
      bladeDir(r.sword.pose, r.sword.t, d);
      up.set(0, 1, 0).applyQuaternion(r.body.swordRig.group.quaternion).applyQuaternion(q);
      bladeErr = Math.max(bladeErr, up.angleTo(want.set(d[0], d[1], d[2])));
    }
    maxTurn = Math.max(maxTurn, q.angleTo(prevQ));
    prevQ = q.clone();
    const off = r.inner.arms[1].spring.p;
    maxOff = Math.max(maxOff, off.distanceTo(prevOff));
    prevOff = off.clone();
    const tw = r.inner.twist.p;
    if (attacking && r.sword.t <= wu) coiled.copy(tw);
    if (tw.length() > peak.length()) peak.copy(tw);
    dip = Math.min(dip, r.inner.push.p.y);
    const t = i * DT;
    if (t > wu + sl.active && settled < 0 && tw.length() < peak.length() * 0.15) settled = t;
  }
  return { bladeErr, maxTurn, maxOff, coiled, peak, dip, settled, rest: r.inner.twist.p.length() };
}

describe('sword strokes, acted', () => {
  it('never bends the blade: it points where the simulation says, in every kind of stroke', () => {
    for (const kind of [Slash.Horizontal, Slash.Vertical, Slash.Diagonal, Slash.Running, Slash.Aerial]) {
      const r = rig();
      r.body.setPowered(true); // the heaviest acting
      const res = play(begin(kind, r));
      // (at a run the whole upper body also leans and sways with the stride, a few degrees, as
      // it always has; the stroke's own turn adds nothing to that)
      expect(res.bladeErr, slashNames[kind]).toBeLessThan(kind === Slash.Running ? 0.06 : 0.01);
    }
  });

  it('coils against the cut first, then turns through it (anticipation, then the swing)', () => {
    for (const kind of [Slash.Horizontal, Slash.Vertical, Slash.Diagonal, Slash.Running, Slash.Aerial]) {
      const res = play(begin(kind));
      // by the end of the wind-up the shoulders have turned the other way from where they end up
      expect(res.coiled.dot(res.peak), slashNames[kind]).toBeLessThan(0);
      expect(res.coiled.length(), slashNames[kind]).toBeGreaterThan(0.02);
      expect(res.peak.length(), slashNames[kind]).toBeGreaterThan(0.08);
    }
  });

  it('the shoulders turn the way the blade travels: left for a right-to-left cut, forward for a chop', () => {
    const h = play(begin(Slash.Horizontal));
    expect(h.peak.y).toBeGreaterThan(0.08); // yaw to the left
    expect(Math.abs(h.peak.x)).toBeLessThan(0.03);
    const v = play(begin(Slash.Vertical));
    expect(v.peak.x).toBeLessThan(-0.06); // pitch forward
    expect(v.dip).toBeLessThan(-0.008); // and the body drops into it
  });

  it('heavier strokes read heavier: a bigger turn, a deeper drop, a slower recovery', () => {
    const light = play(begin(Slash.Horizontal));
    const r = rig();
    r.body.setPowered(true);
    const special = play(begin(Slash.Horizontal, r));
    expect(special.peak.length()).toBeGreaterThan(light.peak.length() * 1.5);
    expect(special.dip).toBeLessThan(light.dip * 1.4);
    expect(special.settled).toBeGreaterThan(light.settled + 0.04);
    // the `slash` event has the last word on strength
    const r2 = rig();
    begin(Slash.Horizontal, r2);
    r2.body.onSlash(r2.sword.serial, 3);
    expect(play(r2).peak.length()).toBeGreaterThan(light.peak.length() * 1.3);
  });

  it('blends without pops and comes back to rest', () => {
    for (const kind of [Slash.Horizontal, Slash.Vertical, Slash.Diagonal, Slash.Running, Slash.Aerial]) {
      const r = rig();
      r.body.setPowered(true);
      const res = play(begin(kind, r));
      // per 120 Hz frame: the upper body never turns more than ~3.5 degrees, the free hand never
      // moves more than 2.5 cm
      expect(res.maxTurn, slashNames[kind]).toBeLessThan(0.06);
      expect(res.maxOff, slashNames[kind]).toBeLessThan(0.025);
      expect(res.rest, slashNames[kind]).toBeLessThan(0.004);
    }
  });

  it('respects the comfort settings: Reduce Motion leaves a fraction of the turn', () => {
    const full = play(begin(Slash.Horizontal));
    const r = rig();
    r.body.setMotion({
      headBob: 0,
      roll: 0.25,
      shake: 0,
      speedFov: 0.3,
      speedLines: 0.3,
      screenFx: false,
      armSway: 0.35,
      landing: 0.4,
      intensity: 0.4,
    });
    const calm = play(begin(Slash.Horizontal, r));
    expect(calm.peak.length()).toBeLessThan(full.peak.length() * 0.5);
    expect(calm.bladeErr).toBeLessThan(0.01);
  });

  it('draws and sheathes without the hand jumping, and reports the blade line only while drawn', () => {
    const cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 100);
    const a = new THREE.Vector3(),
      b = new THREE.Vector3();
    // the furthest the sword hand moves in one frame over a draw and a sheathe
    const run = (dt: number) => {
      const r = rig(dt);
      const n = Math.round(1 / dt);
      r.frames(10);
      expect(r.body.bladeWorld(cam, a, b)).toBe(false);
      const hand = () => r.inner.arms[0].spring.p;
      let prev = hand().clone();
      let worst = 0;
      const watch = () => {
        for (let i = 0; i < n; i++) {
          r.frame();
          worst = Math.max(worst, hand().distanceTo(prev));
          prev = hand().clone();
        }
      };
      r.frame({ sword: true });
      watch();
      expect(r.sword.phase).toBe(SwordPhase.Ready);
      expect(r.body.bladeWorld(cam, a, b)).toBe(true);
      // base to tip is the blade's length, and it lies in front of the camera
      expect(a.distanceTo(b)).toBeGreaterThan(0.7);
      expect(a.distanceTo(b)).toBeLessThan(0.95);
      expect(a.z).toBeLessThan(0);
      r.frame({ sword: true });
      watch();
      expect(r.sword.phase).toBe(SwordPhase.Sheathed);
      expect(r.body.bladeWorld(cam, a, b)).toBe(false);
      return worst;
    };
    const at120 = run(1 / 120);
    const at240 = run(1 / 240);
    expect(at120).toBeLessThan(0.06); // metres per frame: fast, but a hand's speed
    // motion, not a jump: at twice the frame rate each step is about half as long
    expect(at240).toBeLessThan(at120 * 0.65);
  });
});
