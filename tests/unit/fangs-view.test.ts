/**
 * The weapon view pattern and the Twin Fangs in first person: the body shows the weapon in hand,
 * plays a switch as stow then draw inside the rack's quarter second, carries the Fangs low in the
 * two lower corners, poses each blade exactly where the simulation's stroke says, and acts the
 * cuts with anticipation and follow-through. The sword alone (no rack) is covered, unchanged, by
 * sword-acting.test.ts and body-anim.test.ts.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { WeaponId } from '../../src/campaign/contract';
import { Body } from '../../src/character/Body';
import { buildFang, FANG } from '../../src/character/FangsModel';
import { Gait } from '../../src/character/Gait';
import { triangles } from '../../src/character/shapes';
import { X_CUT } from '../../src/character/weapons/FangsView';
import { SWITCH_TIME } from '../../src/combat/config';
import type { WeaponRack } from '../../src/combat/Weapon';
import { FANG_STROKES, fangDir, FangsWeapon } from '../../src/combat/weapons/fangs';
import { Sword, SwordPhase } from '../../src/gameplay/Sword';
import { MoveState } from '../../src/movement/types';

const DT = 1 / 120;

/** A stand-in rack: what the body reads of the real one. */
function rackOf(current: WeaponId) {
  const fangs = new FangsWeapon();
  return {
    current,
    pending: null as WeaponId | null,
    switchLeft: 0,
    fangs,
    weaponOf: (id: WeaponId) => (id === 'fangs' ? fangs : undefined),
  };
}

function rig(current: WeaponId = 'fangs') {
  const body = new Body(new THREE.Scene(), new THREE.Scene());
  const gait = new Gait();
  const sword = new Sword();
  body.setSword(sword);
  const rack = rackOf(current);
  body.setRack(rack as unknown as WeaponRack);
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
  const inner = body as unknown as { armRoot: THREE.Group; twist: { p: THREE.Vector3 } };
  const frame = () => {
    gait.update(pl as never, DT, 0);
    body.update(pl as never, feet, gait, DT, 0, 0, 0);
  };
  const frames = (n: number) => {
    for (let i = 0; i < n; i++) frame();
  };
  return { body, rack, sword, pl, inner, frame, frames };
}

/** Where a fang's tip is on screen (normalised device x, y for a 68° view). */
function tipOnScreen(r: ReturnType<typeof rig>, i: 0 | 1) {
  const m = r.body.fangsView.meshOf(i);
  r.inner.armRoot.updateMatrixWorld(true);
  const tip = new THREE.Vector3(0, FANG.bladeLength, 0).applyMatrix4(m.matrixWorld);
  const k = Math.tan((68 * Math.PI) / 360);
  return { x: tip.x / (-tip.z * k * (16 / 9)), y: tip.y / (-tip.z * k) };
}

describe('the weapon in hand', () => {
  it('shows the Fangs in both hands, and nothing of the sword', () => {
    const r = rig('fangs');
    r.frames(30);
    expect(r.body.weapon).toBe('fangs');
    expect(r.body.fangsView.shown).toBe(true);
    expect(r.body.swordShown).toBe(false);
    expect(r.body.fangsView.grips.every((g) => g.held)).toBe(true);
    const b = new THREE.Vector3(),
      t = new THREE.Vector3();
    expect(r.body.weaponLineView(0, b, t)).toBe(true);
    expect(r.body.weaponLineView(1, b, t)).toBe(true);
  });

  it('carries them low in the two lower corners, out of the middle of the view', () => {
    const r = rig('fangs');
    r.frames(60);
    const right = tipOnScreen(r, 0),
      left = tipOnScreen(r, 1);
    expect(right.x).toBeGreaterThan(0.2);
    expect(left.x).toBeLessThan(-0.2);
    expect(right.y).toBeLessThan(0);
    expect(left.y).toBeLessThan(0);
    // and running does not bring them in
    r.pl.state = MoveState.Sprint;
    r.pl.speed = 10;
    r.pl.vel.z = -10;
    for (let i = 0; i < 90; i++) {
      r.frame();
      expect(tipOnScreen(r, 0).x).toBeGreaterThan(0.12);
      expect(tipOnScreen(r, 1).x).toBeLessThan(-0.12);
    }
  });

  it('switching plays stow, then draw, inside the quarter second', () => {
    const r = rig('edge');
    // the sword drawn and in the guard
    r.sword.phase = SwordPhase.Ready;
    r.frames(40);
    expect(r.body.weapon).toBe('edge');
    expect(r.body.swordShown).toBe(true);
    // the rack starts a switch to the Fangs (the sword is put back, as the rack does)
    r.rack.pending = 'fangs';
    r.sword.reset();
    const ticks = Math.round(SWITCH_TIME * 120);
    const seen: string[] = [];
    for (let i = 0; i < ticks; i++) {
      r.rack.switchLeft = SWITCH_TIME - (i + 1) * DT;
      r.frame();
      const now = r.body.swordShown ? 'sword' : r.body.fangsView.shown ? 'fangs' : 'none';
      if (seen[seen.length - 1] !== now) seen.push(now);
      if (i < ticks / 2 - 1) expect(r.body.weapon).toBe('edge');
      if (i > ticks / 2 + 1) expect(r.body.weapon).toBe('fangs');
    }
    // the sword goes away first, then (after a moment with nothing in hand) the Fangs come out
    expect(seen[0]).toBe('sword');
    expect(seen[seen.length - 1]).toBe('fangs');
    expect(seen.indexOf('fangs')).toBeGreaterThan(seen.indexOf('sword'));
    r.rack.current = 'fangs';
    r.rack.pending = null;
    r.rack.switchLeft = 0;
    r.frames(20);
    expect(r.body.fangsView.shown).toBe(true);
  });
});

describe('the Fangs acted', () => {
  /** Start a cut by `hand` on the stand-in weapon and run it frame by frame. */
  function cut(r: ReturnType<typeof rig>, hand: 1 | -1, stroke = FANG_STROKES[0]) {
    const w = r.rack.fangs;
    w.phase = 'cut';
    w.cut.serial++;
    w.cut.hand = hand;
    w.cut.stroke = stroke;
    w.cut.flurry = false;
    w.cut.t = 0;
    const i = hand > 0 ? 0 : 1;
    const want = new THREE.Vector3(),
      up = new THREE.Vector3();
    const d: [number, number, number] = [0, 0, 0];
    let err = 0;
    const hand0 = new THREE.Vector3();
    const tw: number[] = [];
    const total = stroke.windup + stroke.active + stroke.recover;
    const n = Math.round(total / DT);
    for (let k = 0; k < n; k++) {
      w.cut.t = k * DT;
      r.frame();
      fangDir(stroke, hand, w.cut.t, d);
      const m = r.body.fangsView.meshOf(i as 0 | 1);
      up.set(0, 1, 0).applyQuaternion(m.quaternion).applyQuaternion(r.inner.armRoot.quaternion);
      err = Math.max(err, up.angleTo(want.set(d[0], d[1], d[2])));
      if (k === 0) hand0.copy(m.position);
      tw.push(r.inner.twist.p.y);
    }
    w.phase = 'idle';
    return { err, tw };
  }

  it('each blade points exactly where the simulation says, for either hand', () => {
    const r = rig('fangs');
    r.frames(40);
    for (const s of FANG_STROKES) {
      expect(cut(r, 1, s).err).toBeLessThan(0.01);
      r.frames(10);
      expect(cut(r, -1, s).err).toBeLessThan(0.01);
      r.frames(10);
    }
  });

  it('a cut coils the shoulders against it first, then turns through it, and settles', () => {
    const r = rig('fangs');
    r.frames(40);
    // the right hand's falling cut runs right to left: the shoulders first turn right, then left
    const { tw } = cut(r, 1);
    const w = Math.round(FANG_STROKES[0].windup / DT);
    const coil = Math.min(...tw.slice(0, w + 1));
    const through = Math.max(...tw);
    expect(coil).toBeLessThan(0);
    expect(through).toBeGreaterThan(0);
    // lighter than the sword: a light sword cut turns the shoulders by ~0.15 rad
    expect(through).toBeLessThan(0.12);
    r.frames(60);
    expect(r.inner.twist.p.length()).toBeLessThan(0.01);
  });

  it('a Crossfall crosses both blades, then shears them apart', () => {
    const r = rig('fangs');
    r.frames(40);
    const w = r.rack.fangs;
    w.phase = 'cross';
    w.cross.serial++;
    w.cross.passT = 0.2;
    w.cross.dur = 0.3;
    const xs: number[][] = [];
    for (let t = 0; t <= 0.3; t += DT) {
      w.cross.t = t;
      r.frame();
      xs.push([tipOnScreen(r, 0).x, tipOnScreen(r, 1).x]);
    }
    // held crossed before the pass: the right blade's tip left of the left blade's
    const held = xs[Math.round(0.13 / DT)];
    expect(held[0]).toBeLessThan(held[1]);
    // after the shear: wide apart again
    const after = xs[xs.length - 1];
    expect(after[0]).toBeGreaterThan(after[1] + 0.3);
    expect(X_CUT.windup).toBeGreaterThan(0);
  });
});

describe('the model', () => {
  it('a pair inside the budget', () => {
    const r = buildFang(1, 0.0026),
      l = buildFang(-1, 0.0026);
    expect(triangles(r) + triangles(l)).toBeLessThan(1800);
    r.computeBoundingBox();
    // a third of the sword's length, blade up +Y, grip down -Y
    expect(r.boundingBox!.max.y).toBeCloseTo(FANG.bladeLength + 0.003, 2);
    expect(r.boundingBox!.min.y).toBeLessThan(-0.15);
  });
});
