/**
 * What a set piece looks, sounds and feels like (endless/setpieces.ts lays them). Presentation only:
 * it reads where the runner is and where the tower's storeys are, and nothing here is read back.
 *
 *  - The tower is drawn with the level. Here it cracks, comes down in dust, and breaks up behind.
 *  - The train is drawn here: it rolls in under the run-up, and once the runner is aboard the world
 *    streams past it (one instanced mesh of track, posts and arches) until it pulls in at the far end.
 *  - The slide is drawn with the level. Here it roars, sheds stone off its hoops and throws the runner.
 */
import * as THREE from 'three';
import type { AudioEngine } from '../audio/AudioEngine';
import type { CameraRig } from '../camera/CameraRig';
import { clamp01, damp } from '../core/math';
import { Structure, type Entity } from '../entities/Entities';
import type { EnvPreset } from '../environment/presets';
import type { FxKit } from '../fx/FxKit';
import { Sprite } from '../fx/Fx';
import type { SimEvents, Simulation } from '../gameplay/Simulation';
import { ROLE, RoleColor } from '../multiverse/uniforms';
import { GeoBuilder } from '../render/geometry';
import { createWorldMaterial } from '../render/WorldMaterial';
import type { MotionProfile } from '../settings/settings';
import { fromPiece, SET_PIECES, toPiece, type SetPiece } from './setpieces';

/** One length of what streams past the train (m), and where it starts and stops being drawn. */
const MODULE = 24;
const BEHIND = -30;
const BEYOND = 22;
/** How fast it streams at full pace (m/s, on top of the runner's own). */
const PACE = 40;
/** The run-up over which the train rolls in, and its longest (s). */
const ARRIVE = { from: -34, by: -1, seconds: 3 } as const;

const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();

export interface SetPieceStage {
  audio: AudioEngine;
  rig: CameraRig;
  fx: FxKit;
  accent: THREE.Color;
  dust: THREE.Color;
  motion: () => MotionProfile;
  /** Say it on the HUD. */
  call: (label: string, sub: string) => void;
  /** Throw `count` pieces of this world's rubble out of a box. */
  debris: (at: THREE.Vector3, size: [number, number, number], count: number) => void;
}

export class SetPieceView {
  readonly group = new THREE.Group();
  /** The runner is at it, or nearly: its own call stands in for the Fade's. */
  near = false;
  private piece: SetPiece | null = null;
  private storeys: Structure[] = [];
  private train: THREE.Mesh | null = null;
  private stream: THREE.InstancedMesh | null = null;
  private modules = 0;
  private called = false;
  private landed = false;
  private launched = false;
  private braked = false;
  /** 0..1 how far the train has rolled in. */
  private rolled = 0;
  private speed = 0;
  private shift = 0;
  private clack = 0;
  private hoop = 0;
  private windT = 0;

  constructor(private readonly on: SetPieceStage) {}

  /** A sector is loaded. */
  enter(piece: SetPiece | null, sim: Simulation, env: EnvPreset) {
    this.clear();
    this.piece = piece;
    if (!piece) return;
    this.group.position.set(...piece.origin);
    this.group.rotation.y = piece.yaw;
    if (piece.id === 'towerFall')
      this.storeys = sim.entities.filter((e): e is Structure => e instanceof Structure && !!e.def.lead);
    if (piece.id === 'trainRoof') this.buildTrain(piece, env);
    this.rewind();
  }

  /** The sector or the run is over. */
  clear() {
    this.piece = null;
    this.near = false;
    this.storeys = [];
    for (const m of [this.train, this.stream])
      if (m) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    this.stream?.dispose();
    this.train = this.stream = null;
    this.group.clear();
    this.group.removeFromParent();
    this.on.audio.setPieceRoar(0, 0);
  }

  /** Back before it: it all happens again. */
  private rewind() {
    this.called = this.landed = this.launched = this.braked = false;
    this.rolled = this.speed = this.hoop = 0;
  }

  /** A signal of the simulation. True when it belongs to the set piece and has been answered here. */
  signal(kind: SimEvents['signal']['kind'], entity: Entity): boolean {
    if (this.piece?.id === 'longSlide' && kind === 'jumppad' && !this.launched && this.near) {
      this.launched = true;
      this.on.audio.setPiece('slideLaunch');
      this.shake(0.35);
      return false; // (it is a bounce pad too)
    }
    const s = this.storeys.indexOf(entity as Structure);
    if (s < 0) return false;
    if (kind === 'fall') {
      const { audio, fx, dust, debris } = this.on;
      const part = this.middle(this.storeys[s], _p);
      audio.setPiece('towerBreak');
      this.shake(0.14);
      debris(_p, [part[0], 2, part[1]], fx.some(9, 0.4));
      _p.y += 2.4;
      fx.puffs(_p, 6, 5, 1.7);
      fx.sparks.emit(_p, UP, fx.count(14), dust, { speed: 5, spread: 1.3, life: 0.9, size: 0.1, gravity: 9 });
    }
    return true;
  }

  /** The middle of a storey where it is now. Returns its breadth and length. */
  private middle(s: Structure, out: THREE.Vector3): [number, number] {
    const part = s.def.parts[0];
    out.set(...part.p).applyQuaternion(_q.set(s.q.x, s.q.y, s.q.z, s.q.w));
    out.x += s.p.x;
    out.y += s.p.y;
    out.z += s.p.z;
    return [part.s[0], part.s[1]];
  }

  private shake(amount: number) {
    this.on.rig.shake(amount * this.on.motion().shake);
  }
  /** A point of the set piece's frame, in the world. */
  private at(x: number, y: number, z: number, out: THREE.Vector3) {
    return out.set(...fromPiece(this.piece!, [x, y, z]));
  }

  /** Every frame. `playing` false holds it still (paused, menus, down). */
  frame(sim: Simulation, playing: boolean, dt: number) {
    const s = this.piece;
    if (!s) return;
    const r = toPiece(s, sim.player.pos);
    if (r.z < -50 && this.called) this.rewind(); // (sent back to the checkpoint before it)
    this.near = r.z > -62 && r.z < s.end + 6 && Math.abs(r.x) < 14;
    if (!playing || dt <= 0) {
      this.on.audio.setPieceRoar(0, 0);
      return;
    }
    if (!this.called && this.near && r.z > (s.id === 'towerFall' ? -44 : s.id === 'trainRoof' ? -32 : -24)) {
      this.called = true;
      const { label, sub } = SET_PIECES[s.id];
      this.on.call(label, sub);
      if (s.id === 'towerFall') {
        this.on.audio.setPiece('towerCrack');
        this.shake(0.3);
      } else if (s.id === 'trainRoof') this.on.audio.setPiece('trainHorn');
    }
    if (s.id === 'towerFall') this.tower();
    else if (s.id === 'trainRoof') this.ride(s, r, dt);
    else this.slide(s, r, dt);
  }

  // ----- the tower ----------------------------------------------------------------------------
  private tower() {
    const first = this.storeys[0];
    if (!first) return;
    const { fx, audio, debris, accent } = this.on;
    if (first.stage === 1 && fx.next() < 0.25) {
      // it cracks: dust and chips off its whole height
      this.middle(this.storeys[Math.floor(fx.next() * this.storeys.length)], _p);
      debris(_p, [7, 5, 5], 2);
      fx.puffs(_p, 2, 4, 2);
    }
    if (this.landed || !first.arrived) return;
    this.landed = true;
    audio.setPiece('towerLand');
    this.shake(0.75);
    for (const s of this.storeys) {
      const [w, len] = this.middle(s, _p);
      _p.y -= 1;
      // out from under both its sides, never up in front of the runner
      const yaw = s.def.r?.[1] ?? 0;
      for (const side of [-1, 1]) {
        _d.set(Math.cos(yaw) * side, 0.12, -Math.sin(yaw) * side);
        _s.copy(_p).addScaledVector(_d, w / 2 + 0.6);
        fx.puffs(_s, 4, 7, 2.2, _d);
        debris(_s, [1, 1.5, len], fx.some(3, 0.4));
      }
    }
    // where its top comes down: a ring along the floor, and a burst beyond the edge
    this.at(0, 0.08, -0.5, _p);
    fx.stickers.spawn(_p, accent, {
      sprite: Sprite.ring,
      frames: 2,
      size: 3,
      grow: 2.6,
      life: 0.5,
      normal: UP,
    });
    fx.shock(_p, 2.8, this.on.dust, 2.4, 0.05);
  }

  // ----- the train ----------------------------------------------------------------------------
  private ride(s: SetPiece, r: { x: number; y: number; z: number }, dt: number) {
    const { audio, fx } = this.on;
    const motion = this.on.motion();
    const cars = s.cars!,
      last = cars[cars.length - 1];
    // it rolls in under the run-up and slows to meet the runner: always there before they can land
    if (this.called && this.rolled < 1) {
      const near = clamp01((r.z - ARRIVE.from) / (ARRIVE.by - ARRIVE.from));
      this.rolled = Math.min(1, Math.max(this.rolled + dt / ARRIVE.seconds, near));
    }
    const left = 1 - this.rolled;
    this.train!.position.z = -(last.z1 + 30) * left * left;
    this.train!.visible = this.rolled > 0;
    // aboard: up to full pace over the first car, down again along the last
    const aboard = this.near && r.z > 1 && r.y < s.roof! + 6;
    const pace =
      !aboard || r.z > last.z1 ? 0 : 1 - Math.pow(clamp01((r.z - last.z0) / (last.z1 - last.z0)), 1.5);
    this.speed = damp(
      this.speed,
      pace * PACE * (0.65 + 0.35 * Math.min(1, motion.intensity)),
      pace ? 3.2 : 6,
      dt,
    );
    if (aboard && r.z > last.z0 + 1 && !this.braked) {
      this.braked = true;
      audio.setPiece('trainBrake');
    }
    this.shift = (this.shift + this.speed * dt) % MODULE;
    this.placeModules(s);

    const k = this.speed / PACE;
    audio.setPieceRoar(Math.max(k, this.called && this.rolled < 1 ? 0.6 * this.rolled : 0), k);
    this.clack += this.speed * dt;
    if (this.clack > 17) {
      this.clack = 0;
      if (k > 0.3) {
        audio.setPiece('trainClack');
        this.shake(0.045 * k);
      }
    }
    // the wind over the roofs: long thin streaks down both sides, never across the middle
    this.windT -= dt * k * motion.speedLines;
    if (k > 0.3 && this.windT < 0) {
      this.windT = 0.028;
      const side = fx.next() < 0.5 ? -1 : 1;
      this.at(side * (3.4 + fx.next() * 3), s.roof! + 0.2 + fx.next() * 4.4, r.z + 16 + fx.next() * 10, _p);
      _d.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
      fx.stickers.spawn(_p, this.on.dust, {
        sprite: Sprite.streak,
        size: 0.28,
        stretch: 14,
        life: 0.42,
        alpha: 0.5,
        normal: UP,
        along: _d,
        vel: _s.copy(_d).multiplyScalar(this.speed),
      });
    }
  }

  private placeModules(s: SetPiece) {
    const m = this.stream!;
    const from = BEHIND,
      to = s.end + BEYOND;
    for (let i = 0; i < this.modules; i++) {
      const z = to - (((this.modules - i) * MODULE + this.shift) % (this.modules * MODULE));
      // it rises out of the drop at the far end and sinks back into it behind
      const k = Math.min(1, Math.max(0.001, Math.min((to - z) / 26, (z - from) / 14)));
      const e = k * k * (3 - 2 * k);
      _m.compose(_p.set(0, s.roof! - 5 - 26 * (1 - e), z), _q.identity(), _s.set(1, 1, 1));
      m.setMatrixAt(i, _m);
    }
    m.instanceMatrix.needsUpdate = true;
  }

  private buildTrain(s: SetPiece, env: EnvPreset) {
    const role = (c: number, r: number) => new RoleColor(c).withRole(r);
    const P = env.palette;
    const body = role(P.alt, ROLE.alt),
      base = role(P.base, ROLE.base),
      dark = role(P.dark, ROLE.dark),
      accent = role(P.accent, ROLE.accent),
      glass = role(P.glass, ROLE.glass);
    const roof = s.roof!,
      cars = s.cars!;
    // ----- the cars: their roofs and frames are exactly the simulation's
    const b = new GeoBuilder();
    const box = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: THREE.Color,
      glow = 0,
    ) => b.addBox(x, y, z, w, h, d, null, c, [0, glow, 0]);
    cars.forEach((c, i) => {
      const len = c.z1 - c.z0,
        mid = (c.z0 + c.z1) / 2,
        engine = i === cars.length - 1;
      box(0, roof - 0.15, mid, c.w, 0.3, len, body);
      box(0, roof - 1.65, mid, c.w - 0.1, 2.7, len, engine ? dark : base);
      // ribs and a walkway: a roof, not one more floor
      for (let z = c.z0 + 1.6; z < c.z1 - 5; z += 2.4) box(0, roof + 0.01, z, c.w - 0.5, 0.04, 0.16, dark);
      box(0, roof + 0.012, mid - 2, 1.1, 0.044, len - 6.4, dark);
      box(0, roof - 3.5, mid, c.w - 0.9, 1, len - 1.2, dark);
      // lit edges to run between, and a bar to jump from
      for (const k of [-1, 1]) {
        box(k * (c.w / 2 - 0.12), roof + 0.02, mid, 0.12, 0.05, len - 0.6, accent, 1);
        box(k * (c.w / 2 + 0.01), roof - 1.3, mid, 0.08, 0.9, len - 3, glass, 0.8);
        box(k * (c.w / 2 + 0.01), roof - 2.7, mid, 0.1, 0.16, len - 1, accent, 0.6);
        for (const z of [c.z0 + 3, c.z1 - 3]) box(k * (c.w / 2 - 0.7), roof - 4.1, z, 0.5, 1.1, 3.4, dark);
      }
      box(0, roof + 0.02, c.z1 - 0.3, c.w - 0.6, 0.06, 0.3, accent, 1);
      box(0, roof + 0.02, c.z0 + 0.3, c.w - 0.6, 0.06, 0.3, accent, 1);
      for (const z of [2.4, 3.9]) box(0, roof + 0.02, c.z1 - z, c.w * 0.4, 0.05, 0.22, accent, 1);
      if (i) box(0, roof - 3.2, c.z0 - 2, 0.6, 0.5, 7, dark); // the coupling
      if (engine) {
        box(0, roof - 1.2, c.z1 + 0.05, c.w - 0.8, 1.1, 0.12, glass, 1);
        for (const k of [-1, 1])
          box(k * (c.w / 2 - 0.8), roof - 2.6, c.z1 + 0.08, 0.6, 0.4, 0.12, accent, 1.6);
      }
      if (c.gantry !== undefined) {
        // (its opening is as high as any arch to slide under, its beam as deep as the solid one)
        box(0, roof + 1.7, c.gantry, c.w, 1.3, 1.6, body);
        box(0, roof + 1.12, c.gantry - 0.82, c.w - 0.3, 0.14, 0.08, accent, 1.2);
        box(0, roof + 2.2, c.gantry - 0.82, c.w - 0.3, 0.14, 0.08, accent, 1.2);
        for (const k of [-1, 1]) box(k * (c.w / 2 - 0.09), roof + 0.52, c.gantry, 0.18, 1.06, 1.4, dark);
      }
    });
    this.train = new THREE.Mesh(b.build(), createWorldMaterial());
    this.train.castShadow = true;
    this.train.receiveShadow = true;
    this.train.frustumCulled = false;
    this.group.add(this.train);

    // ----- one length of the way it runs along: viaduct, sleepers, posts, an arch, blocks
    const g = new GeoBuilder();
    const put = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: THREE.Color,
      glow = 0,
    ) => g.addBox(x, y, z, w, h, d, null, c, [0, glow, 0]);
    put(0, -1.1, 0, 9, 1.2, MODULE + 0.02, dark);
    for (let z = -MODULE / 2 + 1.5; z < MODULE / 2; z += 3) put(0, -0.42, z, 6.4, 0.18, 0.9, base);
    for (const k of [-1, 1]) {
      put(k * 1.9, -0.24, 0, 0.22, 0.24, MODULE + 0.02, accent, 0.4);
      put(k * 4.3, 0.1, 0, 0.3, 1.2, MODULE + 0.02, body);
      put(k * 3, -11, -4, 2, 19, 3, dark);
      // posts either side, wide of the decks at both ends
      put(k * 9.4, 3, 0, 0.7, 26, 0.9, dark);
      put(k * 9.4, 9.6, -MODULE / 2 + 1, 0.4, 0.3, MODULE, dark);
      put(k * 9.02, 7, 0, 0.1, 3.2, 0.5, accent, 1.2);
      put(k * 9.4, 0, MODULE / 2, 0.4, 14, 0.5, body);
    }
    put(0, 15.6, 0, 20, 1.1, 1.3, dark);
    put(0, 14.96, 0, 14, 0.12, 0.4, accent, 1.2);
    put(-14.5, -1, 5, 5, 15, 9, body);
    put(-14.5, 6.7, 5, 5.3, 0.4, 9.3, base);
    put(15, 1, -6, 5, 21, 7, base);
    put(15, 11.7, -6, 5.3, 0.4, 7.3, body);
    put(12.4, 4, -6, 0.1, 9, 1.2, glass, 0.9);
    put(-11.9, 1, 5, 0.1, 7, 1.4, glass, 0.9);
    // (enough lengths to fill the way, and one more to hide the wrap)
    this.modules = Math.ceil((s.end + BEYOND - BEHIND) / MODULE) + 1;
    this.stream = new THREE.InstancedMesh(g.build(), createWorldMaterial(), this.modules);
    this.stream.frustumCulled = false;
    this.stream.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.stream);
    this.shift = 0;
    this.placeModules(s);
  }

  // ----- the slide ----------------------------------------------------------------------------
  private slide(s: SetPiece, r: { x: number; y: number; z: number }, dt: number) {
    const { audio, fx, debris, dust } = this.on;
    const on = this.near && r.z > 0 && r.z < s.end && !this.launched;
    if (on && this.hoop === 0) {
      this.hoop = 1;
      audio.setPiece('slideDrop');
      this.shake(0.2);
    }
    audio.setPieceRoar(on ? 0.5 + 0.4 * clamp01(r.z / 40) : 0, clamp01(r.z / 60));
    if (!on) return;
    // (its hoops stand every 12 m from 4: each sheds stone as the runner goes under)
    if (r.z > 4 + (this.hoop - 1) * 12 - 9) {
      const z = 4 + (this.hoop - 1) * 12;
      this.hoop++;
      for (const k of [-1, 1]) {
        this.at(r.x + k * 5.5, r.y + 5.5, z + 3, _p);
        debris(_p, [2, 0.6, 1.2], fx.some(3, 0.4));
      }
      this.shake(0.07);
    }
    this.windT -= dt;
    if (this.windT < 0) {
      // spray off both banks, low in the corners of the view
      this.windT = 0.07;
      for (const k of [-1, 1]) {
        this.at(r.x + k * 2.6, r.y + 0.1, r.z + 5, _p);
        this.at(r.x + k * 5, r.y + 1.4, r.z + 7, _d);
        _d.sub(_p).normalize();
        fx.sparks.emit(_p, _d, fx.count(3), dust, {
          speed: 6,
          spread: 0.4,
          life: 0.4,
          size: 0.07,
          gravity: 8,
        });
      }
    }
  }
}
