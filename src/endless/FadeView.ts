/**
 * The Fade, seen: a tall curved front standing across the route behind the runner, where the world
 * stops. Its face is dark, its edge is lit in the danger colour, and pieces of the route hang in
 * front of it, turning slowly as they are drawn in.
 *
 * It stands where the run's own Fade is (EndlessRun.fadePose) and only follows it. The edge drifts on
 * smooth noise; nothing in it blinks or steps.
 */
import * as THREE from 'three';
import { damp } from '../core/math';
import { worldUniforms } from '../render/WorldMaterial';

const RADIUS = 46;
const HEIGHT = 74;
const ARC = 1.5;
const SHARDS = 64;

const vert = /* glsl */ `
varying vec2 vUv;
varying vec3 vW;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const frag = /* glsl */ `
varying vec2 vUv;
varying vec3 vW;
uniform vec3 uHazard, uInk;
uniform float uTime, uShow;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 q = vUv * vec2(15.0, 13.0);
  float drift = n(q + vec2(0.0, -uTime * 0.22)) * 0.65 + n(q * 2.7 + vec2(uTime * 0.12, -uTime * 0.3)) * 0.35;
  // how solid it is here: whole at the foot and the middle, torn away toward the top and the sides
  float reach = 1.0 - smoothstep(0.42, 1.0, vUv.y);
  reach *= smoothstep(0.0, 0.24, vUv.x) * (1.0 - smoothstep(0.76, 1.0, vUv.x));
  float body = reach * 1.35 - drift;
  float px = fwidth(body) + 0.001;
  float solid = smoothstep(0.0, px, body);
  // drawn like everything else: a white-hot line, a band of danger, then ink with fine cracks in it
  float line = 1.0 - smoothstep(0.03, 0.03 + px, body);
  float band = 1.0 - smoothstep(0.1, 0.1 + px, body);
  float cw = fwidth(drift) * 0.8 + 0.006;
  float crack = (1.0 - smoothstep(cw, cw * 2.0, abs(drift - 0.56))) * 0.38;
  vec3 hot = mix(uHazard, vec3(1.0), 0.75);
  vec3 c = mix(uInk * 0.7, uHazard, max(band, crack));
  c = mix(c, hot * 1.5, line);
  gl_FragColor = vec4(c, solid * 0.96 * uShow);
}`;

const _p = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _e = new THREE.Euler(),
  _m = new THREE.Matrix4();

export class FadeView {
  readonly group = new THREE.Group();
  private show = { value: 0 };
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;
  private shardGeo = new THREE.OctahedronGeometry(1, 0);
  private shardMat: THREE.MeshBasicMaterial;
  private shards: THREE.InstancedMesh;
  private placed = false;
  private yaw = 0;
  /** 0..1: a surge is on (eased). Torn pieces are then pulled in from much further ahead. */
  private pull = 0;

  constructor() {
    // part of an upright cylinder, hollow side forward, its deepest point at the group's origin
    this.geo = new THREE.CylinderGeometry(RADIUS, RADIUS, HEIGHT, 40, 1, true, -ARC / 2, ARC);
    this.geo.translate(0, HEIGHT * 0.5 - 26, -RADIUS);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms: {
        uHazard: worldUniforms.uHazard,
        uInk: worldUniforms.uInk,
        uTime: worldUniforms.uTime,
        uShow: this.show,
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const wall = new THREE.Mesh(this.geo, this.mat);
    wall.renderOrder = 2;
    this.shardMat = new THREE.MeshBasicMaterial({ color: worldUniforms.uInk.value.clone(), fog: false });
    this.shards = new THREE.InstancedMesh(this.shardGeo, this.shardMat, SHARDS);
    this.group.add(wall, this.shards);
    // (it stands far outside its own bounds' centre, and is one draw call each)
    wall.frustumCulled = this.shards.frustumCulled = false;
    this.group.visible = false;
  }

  /** Forget where it was: a new sector or a respawn puts it somewhere else at once. */
  jump() {
    this.placed = false;
  }

  /** `at`: where the Fade is; `yaw`: the way the route runs there; `on`: is there one to show? */
  update(
    dt: number,
    time: number,
    at: { x: number; y: number; z: number; yaw: number },
    on: boolean,
    surging = false,
  ) {
    this.show.value = damp(this.show.value, on ? 1 : 0, 5, dt);
    this.group.visible = this.show.value > 0.02;
    this.pull = damp(this.pull, surging ? 1 : 0, surging ? 3 : 1.2, dt);
    worldUniforms.uFade.value.z = this.group.visible ? this.show.value : 0;
    if (!this.group.visible) return;
    const g = this.group;
    // it falls back in one step after a fall: snap for that, glide for everything else
    if (!this.placed || Math.hypot(at.x - g.position.x, at.z - g.position.z) > 20) {
      g.position.set(at.x, at.y, at.z);
      this.yaw = at.yaw;
      this.placed = true;
    } else {
      g.position.set(
        damp(g.position.x, at.x, 12, dt),
        damp(g.position.y, at.y, 4, dt),
        damp(g.position.z, at.z, 12, dt),
      );
      const d = Math.atan2(Math.sin(at.yaw - this.yaw), Math.cos(at.yaw - this.yaw));
      this.yaw += d * (1 - Math.exp(-3 * dt));
    }
    // (the group's own -Z looks along the route, like the camera's)
    g.rotation.y = this.yaw;
    // the world's own surfaces drain, crack and come apart round the same front
    worldUniforms.uFade.value.set(g.position.x, g.position.z, this.show.value);
    worldUniforms.uFadeDir.value.set(-Math.sin(this.yaw), -Math.cos(this.yaw));
    const reach = 13 + 20 * this.pull;
    this.shardMat.color.copy(worldUniforms.uInk.value);
    for (let i = 0; i < SHARDS; i++) {
      const a = i * 2.39996,
        r = 5 + ((i * 0.618034) % 1) * 21;
      const drawn = (i * 0.414214 + time * 0.055) % 1; // 0: ahead of the front, 1: swallowed
      _p.set(
        Math.cos(a) * r,
        2 + ((i * 0.7548) % 1) * 20 + Math.sin(time * 0.5 + i) * 0.5,
        -reach * (1 - drawn),
      );
      _q.setFromEuler(_e.set(time * 0.35 + i, time * 0.25 + i * 2, 0));
      const k = Math.sin(Math.PI * drawn) * (0.35 + ((i * 0.57) % 1) * 0.95);
      _s.set(k * 0.55, k, k * 0.4);
      this.shards.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    this.shards.instanceMatrix.needsUpdate = true;
  }

  /** The run is over: take it out of the scene and give the world back. */
  clear() {
    this.group.removeFromParent();
    this.group.visible = false;
    this.show.value = this.pull = 0;
    this.placed = false;
    worldUniforms.uFade.value.z = 0;
  }

  dispose() {
    this.clear();
    this.geo.dispose();
    this.mat.dispose();
    this.shardGeo.dispose();
    this.shardMat.dispose();
    this.shards.dispose();
  }
}
