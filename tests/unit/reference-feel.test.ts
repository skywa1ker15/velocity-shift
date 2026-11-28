/**
 * Reference pass (film-style action beats): dutch kicks on explosive moves, the sprint eye-dip, and
 * the loop's time scale used for hit-stop. All presentation only.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '../../src/camera/CameraRig';
import { Gait } from '../../src/character/Gait';
import { FixedLoop } from '../../src/core/loop';
import { movementConfig as cfg } from '../../src/movement/movementConfig';
import { MoveState } from '../../src/movement/types';
import { defaultSettings, motionProfile } from '../../src/settings/settings';

const runner = (o: Record<string, unknown> = {}) => ({
  state: MoveState.Run as MoveState,
  speed: 9,
  grounded: true,
  height: cfg.standHeight,
  pos: new THREE.Vector3(),
  prevPos: new THREE.Vector3(),
  vel: new THREE.Vector3(0, 0, -9),
  airTime: 0,
  wallSide: 1 as 1 | -1,
  vaultT: 0,
  ...o,
});

const rig = (reduce = false, pl = runner()) => {
  const main = new THREE.PerspectiveCamera();
  const cam = new CameraRig(main, new THREE.PerspectiveCamera(68));
  const gait = new Gait();
  const m = motionProfile({ ...defaultSettings, reduceMotion: reduce, headBob: 1 });
  const step = (n: number) => {
    let peak = 0;
    for (let i = 0; i < n; i++) {
      gait.update(pl as never, 1 / 120, 0);
      cam.update(pl as never, 1, 1 / 120, 0, 0, 90, m, gait);
      peak = Math.max(peak, Math.abs(main.rotation.z));
    }
    return peak;
  };
  return { main, cam, step };
};

describe('reference feel: camera', () => {
  it('a dash tips the horizon a few degrees, then it rights itself', () => {
    const { cam, step, main } = rig();
    const base = step(120);
    cam.onDash();
    const peak = step(30);
    expect(peak - base).toBeGreaterThan(1.5 * (Math.PI / 180));
    expect(peak).toBeLessThan(6 * (Math.PI / 180));
    step(240);
    expect(Math.abs(main.rotation.z)).toBeLessThan(base + 0.3 * (Math.PI / 180));
  });

  it('a wall kick tips the view; Reduce Motion keeps it much smaller', () => {
    const full = rig();
    full.step(60);
    full.cam.onWallJump(1);
    const a = full.step(30);
    const calm = rig(true);
    calm.step(60);
    calm.cam.onWallJump(1);
    const b = calm.step(30);
    expect(a).toBeGreaterThan(1.5 * (Math.PI / 180));
    expect(b).toBeLessThan(a * 0.3);
  });

  it('flat out on the ground the eye sits a little lower than at a run', () => {
    const slow = rig(false, runner());
    slow.step(600);
    const fast = rig(false, runner({ speed: 24, vel: new THREE.Vector3(0, 0, -24) }));
    fast.step(600);
    // compare average eye height over a stride (the bob moves it either way)
    const avg = (r: ReturnType<typeof rig>) => {
      let y = 0;
      for (let i = 0; i < 120; i++) {
        r.step(1);
        y += r.main.position.y;
      }
      return y / 120;
    };
    const dy = avg(slow) - avg(fast);
    expect(dy).toBeGreaterThan(0.03);
    expect(dy).toBeLessThan(0.12);
  });
});

describe('reference feel: hit-stop', () => {
  it('a reduced time scale feeds fewer simulation ticks for the same real time', () => {
    let ticks = 0;
    let now = 0;
    const raf: ((t: number) => void)[] = [];
    const g = globalThis as unknown as Record<string, unknown>;
    const saved = { raf: g.requestAnimationFrame, caf: g.cancelAnimationFrame, perf: g.performance };
    g.cancelAnimationFrame = () => {};
    g.requestAnimationFrame = (f: (t: number) => void) => (raf.push(f), raf.length);
    g.performance = { now: () => now };
    try {
      const loop = new FixedLoop(
        () => ticks++,
        () => {},
      );
      loop.start();
      const advance = (ms: number) => {
        now += ms;
        raf.shift()!(now);
      };
      for (let i = 0; i < 60; i++) advance(1000 / 60);
      const normal = ticks;
      ticks = 0;
      loop.timeScale = 0.06;
      for (let i = 0; i < 60; i++) advance(1000 / 60);
      const held = ticks;
      loop.stop();
      expect(normal).toBeGreaterThanOrEqual(119);
      expect(held).toBeLessThanOrEqual(8);
    } finally {
      g.requestAnimationFrame = saved.raf;
      g.cancelAnimationFrame = saved.caf;
      g.performance = saved.perf;
    }
  });
});
