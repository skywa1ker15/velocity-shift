/**
 * The route's landmarks: the shift gate at the end of a course and the checkpoint arches along it.
 *
 * The solid parts are one mesh in the world material, painted with the level's own palette, so every
 * universe restyles them like the rest of the architecture. The light is separate: a slow lens in
 * the gate, which clears as the runner comes near, and a thin sheet across the next checkpoint only,
 * so there is always one lit thing to run at. It opens outward when it is passed. Both are smooth
 * gradients that turn slowly: nothing blinks, steps or scrolls.
 *
 * Presentation only: no collision, and the simulation never reads it.
 */
import * as THREE from 'three';
import type { EnvPreset } from '../environment/presets';
import { DoorsView } from '../endless/DoorsView';
import type { LevelData } from '../levels/types';
import { ROLE, RoleColor } from '../multiverse/uniforms';
import { GeoBuilder, type Fx } from './geometry';
import { createWorldMaterial, worldUniforms } from './WorldMaterial';

const LENS_R = 3.35;
const PASS_TIME = 0.45;

const vert = /* glsl */ `
varying vec2 vP;
void main() {
  vP = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Arms of light winding into the middle: brightest at the rim, almost clear at the heart. */
const lensFrag = /* glsl */ `
varying vec2 vP;
uniform vec3 uAccent;
uniform float uTime, uNear;
void main() {
  float r = length(vP);
  if (r > 1.0) discard;
  float a = atan(vP.y, vP.x);
  float arms = 0.5 + 0.5 * sin(a * 5.0 + r * 7.0 - uTime * 0.9);
  float veil = 0.5 + 0.5 * sin(a * 2.0 - r * 11.0 + uTime * 0.6);
  float rim = smoothstep(0.72, 1.0, r);
  float glow = rim * 1.2 + arms * arms * 0.45 * smoothstep(0.08, 0.7, r) + veil * 0.12;
  float open = 1.0 - uNear * 0.75 * (1.0 - rim);
  gl_FragColor = vec4(mix(uAccent, vec3(1.0), rim * 0.35 + arms * 0.12) * (0.7 + glow), glow * 0.62 * open);
}`;

/** The checkpoint sheet: a lit foot and edges, fading upward. uPass 0..1 opens it from the middle. */
const sheetFrag = /* glsl */ `
varying vec2 vP;
uniform vec3 uAccent;
uniform float uPass;
void main() {
  float side = smoothstep(0.72, 1.0, abs(vP.x));
  float foot = exp(-(vP.y + 1.0) * 1.7);
  float hole = uPass > 0.0 ? smoothstep(uPass * 1.7 - 0.35, uPass * 1.7, length(vP * vec2(1.0, 0.8))) : 1.0;
  float a = (foot * 0.34 + side * 0.3 * (1.0 - smoothstep(0.2, 1.0, vP.y))) * hole * (1.0 - uPass);
  gl_FragColor = vec4(uAccent * 1.5, a);
}`;

const _m = new THREE.Matrix4(),
  _r = new THREE.Matrix4(),
  _t = new THREE.Matrix4(),
  _p = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3();

export class RouteMarkers {
  readonly group = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  private lens: THREE.Mesh;
  private sheet: THREE.Mesh;
  private near = { value: 0 };
  private pass = { value: 0 };
  /** The checkpoint the sheet stands at (0: none left). */
  private at = -1;
  private passT = -1;
  /** An endless sector ends in two doors instead of the one gate. */
  private doors: DoorsView | null = null;

  constructor(
    private data: LevelData,
    env: EnvPreset,
  ) {
    const paint = {
      frame: new RoleColor(env.look.structure).withRole(ROLE.structure),
      dark: new RoleColor(env.palette.dark).withRole(ROLE.dark),
      accent: new RoleColor(env.palette.accent).withRole(ROLE.accent),
    };
    const b = new GeoBuilder();
    const f = data.finish;
    const fin = this.finishYaw();
    if (data.doors) {
      this.doors = new DoorsView(data.doors);
      this.doors.frames(this.placer(b, this.doors.base), paint);
      this.group.add(this.doors.group);
      this.disposables.push(this.doors);
    } else if (f.p[1] > -9999) this.gate(b, paint, f.p, fin);
    data.checkpoints.forEach((c, i) => i > 0 && this.arch(b, paint, c));
    const mat = createWorldMaterial();
    this.disposables.push(mat);
    if (b.vertexCount) {
      const geo = b.build();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.disposables.push(geo);
    }

    const light = (
      geo: THREE.BufferGeometry,
      fragmentShader: string,
      uniforms: THREE.ShaderMaterialParameters['uniforms'],
    ) => {
      const m = new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader,
        uniforms: { uAccent: worldUniforms.uAccent, uTime: worldUniforms.uTime, ...uniforms },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geo, m);
      mesh.renderOrder = 3;
      this.disposables.push(geo, m);
      this.group.add(mesh);
      return mesh;
    };
    this.lens = light(new THREE.CircleGeometry(LENS_R, 48), lensFrag, { uNear: this.near });
    this.lens.position.set(f.p[0], f.p[1] + 0.2, f.p[2]);
    this.lens.rotation.y = fin;
    this.lens.visible = !data.doors && f.p[1] > -9999;
    this.sheet = light(new THREE.PlaneGeometry(1, 1), sheetFrag, { uPass: this.pass });
    this.sheet.visible = false;
  }

  /** Adds one piece at a place local to `base`. Boxes ([w, h, d]) keep their inked edges. */
  private placer(b: GeoBuilder, base: THREE.Matrix4) {
    return (
      piece: THREE.BufferGeometry | [number, number, number],
      local: THREE.Matrix4,
      color: THREE.Color,
      fx: Fx,
    ) => {
      const m = local.clone().premultiply(base);
      if (Array.isArray(piece)) {
        m.decompose(_p, _q, _s);
        b.addBox(_p.x, _p.y, _p.z, piece[0], piece[1], piece[2], _q, color, fx);
      } else {
        b.addGeometry(piece, m, color, fx);
        piece.dispose();
      }
    };
  }

  /** The gate faces along the thin side of the finish volume. */
  private finishYaw() {
    const s = this.data.finish.s;
    return s[0] >= s[2] ? 0 : Math.PI / 2;
  }

  /** A ring of eight armoured segments held between two finned pylons, on a stepped sill. */
  private gate(
    b: GeoBuilder,
    c: Record<'frame' | 'dark' | 'accent', THREE.Color>,
    p: readonly number[],
    yaw: number,
  ) {
    const solid: Fx = [0, 0, 0],
      lit: Fx = [0, 1, 0];
    const base = _m
      .makeRotationY(yaw)
      .setPosition(p[0], p[1] + 0.2, p[2])
      .clone();
    const put = this.placer(b, base);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      const seg = (r: number, w: number, h: number, d: number) =>
        [
          [w, h, d] as [number, number, number],
          _r
            .makeRotationZ(a)
            .multiply(_t.makeTranslation(r, 0, 0))
            .clone(),
        ] as const;
      // (the two lowest segments are left out: that is where the runner goes through)
      const low = Math.sin(a) < -0.85;
      if (!low) {
        put(...seg(3.95, 0.72, 2.7, 1.1), c.frame, solid);
        put(...seg(4.38, 0.3, 1.5, 1.4), c.dark, solid);
      }
      put(...seg(3.52, 0.1, low ? 2.4 : 2.5, 0.5), c.accent, lit);
    }
    for (const s of [-1, 1]) {
      put([1.1, 7.6, 1.5], _t.makeTranslation(s * 5.1, 0.6, 0), c.frame, solid);
      put([1.7, 0.7, 2.2], _t.makeTranslation(s * 5.1, -2.85, 0), c.dark, solid);
      put(new THREE.CylinderGeometry(0.1, 0.75, 2.6, 4), _t.makeTranslation(s * 5.1, 5.7, 0), c.dark, solid);
      put([0.12, 5.6, 0.3], _t.makeTranslation(s * 4.5, 0.6, 0), c.accent, lit);
      for (const y of [1.2, 2.9])
        put(
          [1.8, 0.22, 0.7],
          _r.makeTranslation(s * 6.1, y, 0).multiply(_t.makeRotationZ(s * 0.5)),
          c.dark,
          solid,
        );
    }
  }

  /** A checkpoint: two plinthed posts, their heads swept in toward each other over the way through. */
  private arch(
    b: GeoBuilder,
    c: Record<'frame' | 'dark' | 'accent', THREE.Color>,
    cp: LevelData['checkpoints'][number],
  ) {
    const solid: Fx = [0, 0, 0],
      lit: Fx = [0, 1, 0];
    const { half, yaw } = this.span(cp);
    const base = _m.makeRotationY(yaw).setPosition(cp.p[0], cp.p[1], cp.p[2]).clone();
    const put = this.placer(b, base);
    for (const s of [-1, 1]) {
      const x = s * (half + 0.12);
      put(new THREE.CylinderGeometry(0.26, 0.42, 0.36, 6), _t.makeTranslation(x, 0.18, 0), c.dark, solid);
      put([0.22, 3.1, 0.42], _t.makeTranslation(x + s * 0.12, 1.75, 0), c.frame, solid);
      put(
        [1.25, 0.2, 0.36],
        _r.makeTranslation(x - s * 0.36, 3.55, 0).multiply(_t.makeRotationZ(-s * 0.42)),
        c.frame,
        solid,
      );
      put(
        [0.9, 0.06, 0.12],
        _r.makeTranslation(x - s * 0.44, 3.44, 0).multiply(_t.makeRotationZ(-s * 0.42)),
        c.accent,
        lit,
      );
    }
  }

  private span(cp: LevelData['checkpoints'][number]) {
    const s = cp.s ?? [7, 6, 3];
    return s[0] >= s[2] ? { half: s[0] / 2 - 0.3, yaw: 0 } : { half: s[2] / 2 - 0.3, yaw: Math.PI / 2 };
  }

  /** `checkpoint`: the last one reached. `eye`: the camera, for the gate's lens. */
  update(dt: number, checkpoint: number, eye: THREE.Vector3) {
    const d = this.lens.position.distanceTo(eye);
    this.near.value = 1 - Math.min(1, Math.max(0, (d - 5) / 22));

    const next = checkpoint + 1 < this.data.checkpoints.length ? checkpoint + 1 : 0;
    if (this.at !== next) {
      if (this.at > 0 && this.at === checkpoint && this.passT < 0) this.passT = 0;
      else if (this.passT < 0) this.place(next);
    }
    if (this.passT >= 0) {
      this.passT += dt;
      this.pass.value = Math.min(1, this.passT / PASS_TIME);
      if (this.passT >= PASS_TIME) {
        this.passT = -1;
        this.place(next);
      }
    }
  }

  private place(i: number) {
    this.at = i;
    this.pass.value = 0;
    this.sheet.visible = i > 0;
    if (!i) return;
    const cp = this.data.checkpoints[i];
    const { half, yaw } = this.span(cp);
    this.sheet.position.set(cp.p[0], cp.p[1] + 1.6, cp.p[2]);
    this.sheet.rotation.y = yaw;
    this.sheet.scale.set(half * 2, 3.2, 1);
  }

  dispose() {
    this.group.removeFromParent();
    for (const d of this.disposables) d.dispose();
    this.group.clear();
  }
}
