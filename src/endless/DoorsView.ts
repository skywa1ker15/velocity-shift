/**
 * The two doors at the end of a sector, seen. Each opening shows the world it leads to: a small
 * painted view (its sky, sun, light and stone, with a road running on into it) worked out per pixel
 * from where the eye is, so it has depth as the runner comes up. The scene is never drawn twice.
 *
 * The doors are told apart three ways, so colour is never needed: the safe one is a round arch under
 * a shield, the risky one a pointed arch under a triangle, and each is named. The risky one is amber,
 * never red. Nothing here collides, and nothing blinks.
 */
import * as THREE from 'three';
import { getEnv } from '../environment/presets';
import type { DoorsDef } from '../levels/types';
import { getUniverse, homeOf } from '../multiverse/universes';
import type { Fx } from '../render/geometry';
import { DOOR_COLOR, DOOR_SIDE } from './doors';
import type { Risk } from './kinds';

/** Half an opening's width, and the height its sides go straight up (m). */
const HALF = 2.4;
const SIDE: Record<Risk, number> = { safe: 2.8, risky: 3.1 };
/** The pointed arch's tip. */
const TIP = 5.8;
/** How far before the doors the two lanes on the floor begin (m). */
const LANE = 30;

const paneVert = /* glsl */ `
varying vec3 vP;
varying vec3 vEye;
void main() {
  vP = position;
  vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Local space: the runner comes from +z, the floor is y = 0 and the world lies beyond, toward -z. */
const paneFrag = /* glsl */ `
varying vec3 vP;
varying vec3 vEye;
uniform vec3 uTop, uHorizon, uBottom, uSun, uFog, uStone, uDark, uGlow, uMark;
uniform vec3 uSunTo;
uniform float uSide;
uniform float uPoint;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vP - vEye);
  vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.42, d.y));
  col = mix(col, uBottom, 1.0 - smoothstep(-0.35, 0.0, d.y));
  float s = max(dot(d, uSunTo), 0.0);
  col += uSun * (smoothstep(0.9975, 0.9985, s) * 0.9 + pow(s, 24.0) * 0.35);
  float go = max(-d.z, 0.001);
  // three ranks of towers either side of the way, the far ones sunk in haze
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float far = 95.0 - fi * 38.0;
    vec3 h = vP + d * (far / go);
    float w = 13.0 - fi * 3.5;
    float cell = floor(h.x / w);
    float f = abs(fract(h.x / w) - 0.5);
    float r = hash(vec2(cell, 3.0 + fi));
    float top = 5.0 + r * r * (34.0 - fi * 7.0);
    float px = fwidth(h.y) + 0.001;
    float on = (1.0 - smoothstep(top - px, top + px, h.y)) * step(f, 0.2 + r * 0.2) * step(3.2, abs(h.x));
    vec3 body = mix(mix(uStone, uDark, 0.35 + 0.4 * step(0.0, h.x)), uFog, 0.72 - fi * 0.26);
    col = mix(col, body, on);
    float lit = step(abs(fract(h.x / w) - 0.5), 0.02 + 0.02 * r) * step(0.55, r);
    col = mix(col, uGlow, on * lit * (0.3 + 0.25 * fi));
  }
  // the road on: bright edges, and lighter toward the haze it runs into
  if (d.y < 0.0) {
    float t = vP.y / -d.y;
    vec3 h = vP + d * t;
    float haze = 1.0 - exp(h.z * 0.017);
    float px = fwidth(h.x) + 0.001;
    float road = 1.0 - smoothstep(3.0 - px, 3.0 + px, abs(h.x));
    float edge = road * smoothstep(2.62 - px, 2.62 + px, abs(h.x));
    float slab = smoothstep(0.0, 0.05, abs(fract(h.z / 9.0) - 0.5) - 0.012);
    vec3 stone = mix(uStone * mix(0.78, 1.0, slab), uGlow, edge * 0.85);
    col = mix(col, mix(stone, uFog, haze), road);
  }
  // a place that opens in the dark still has to be read from the run-up
  col = col * 1.12 + uHorizon * 0.07 + uGlow * 0.015;
  // the opening's own edge, in the door's colour
  float a = abs(vP.x);
  float rim = uPoint > 0.5
    ? min(${HALF.toFixed(2)} - a, (${TIP.toFixed(2)} - vP.y - a * ${((TIP - SIDE.risky) / HALF).toFixed(4)}) * ${(HALF / Math.hypot(HALF, TIP - SIDE.risky)).toFixed(4)})
    : (vP.y > uSide ? ${HALF.toFixed(2)} - length(vec2(a, vP.y - uSide)) : ${HALF.toFixed(2)} - a);
  col = mix(col, uMark, exp(-max(rim, 0.0) * 5.0) * 0.8);
  gl_FragColor = vec4(col, 1.0);
}`;

const laneVert = /* glsl */ `
varying vec2 vP;
void main() {
  vP = vec2(position.x, uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/** The floor before the doors: each half washed in its door's colour, a clear line between them. */
const laneFrag = /* glsl */ `
varying vec2 vP;
uniform vec3 uLeft, uRight;
void main() {
  float near = smoothstep(0.0, 0.9, vP.y);
  float x = abs(vP.x);
  float px = fwidth(vP.x) + 0.001;
  float mid = 1.0 - smoothstep(0.07, 0.07 + px, x);
  float wash = smoothstep(0.3, 1.2, x) * (1.0 - smoothstep(5.2, 6.4, x));
  vec3 c = mix(vP.x < 0.0 ? uLeft : uRight, vec3(1.0), mid);
  gl_FragColor = vec4(c, max(mid * 0.85 * smoothstep(0.0, 0.2, vP.y), wash * 0.42 * near));
}`;

/** The sign over a door: a dark plate with the door's shape and its name. */
function sign(risk: Risk): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const c = cv.getContext('2d')!;
  const col = '#' + DOOR_COLOR[risk].toString(16).padStart(6, '0');
  const shape = () => {
    c.beginPath();
    if (risk === 'safe') {
      c.moveTo(128, 12);
      c.quadraticCurveTo(168, 40, 212, 40);
      c.quadraticCurveTo(216, 134, 128, 176);
      c.quadraticCurveTo(40, 134, 44, 40);
      c.quadraticCurveTo(88, 40, 128, 12);
    } else {
      c.moveTo(128, 8);
      c.lineTo(226, 172);
      c.lineTo(30, 172);
    }
    c.closePath();
  };
  c.lineJoin = 'round';
  shape();
  c.lineWidth = 20;
  c.strokeStyle = '#0b0d14';
  c.stroke();
  c.fillStyle = col;
  c.fill();
  c.strokeStyle = c.fillStyle = '#0b0d14';
  if (risk === 'safe') {
    c.lineWidth = 20;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(92, 92);
    c.lineTo(118, 118);
    c.lineTo(166, 66);
    c.stroke();
  } else {
    c.beginPath();
    c.moveTo(114, 62);
    c.lineTo(142, 62);
    c.lineTo(136, 122);
    c.lineTo(120, 122);
    c.fill();
    c.beginPath();
    c.arc(128, 144, 12, 0, 7);
    c.fill();
  }
  c.fillRect(18, 188, 220, 62);
  c.fillStyle = '#fff';
  c.font = '900 50px "Arial Black", Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(risk === 'safe' ? 'SAFE' : 'RISKY', 128, 221, 204);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

type Paint = Record<'frame' | 'dark' | 'accent', THREE.Color>;
type Put = (
  piece: THREE.BufferGeometry | [number, number, number],
  local: THREE.Matrix4,
  color: THREE.Color,
  fx: Fx,
) => void;

export class DoorsView {
  readonly group = new THREE.Group();
  /** From the doors' own space (+x the runner's right, +z back toward them) to the world. */
  readonly base: THREE.Matrix4;
  private disposables: { dispose(): void }[] = [];

  constructor(private def: DoorsDef) {
    const [fx, fz] = def.f;
    this.base = new THREE.Matrix4().makeRotationY(Math.atan2(-fx, -fz)).setPosition(...def.p);
    this.group.applyMatrix4(this.base);
    for (const risk of ['safe', 'risky'] as const) this.door(risk);

    const geo = new THREE.PlaneGeometry(14, LANE);
    geo.rotateX(-Math.PI / 2);
    const right = new THREE.Color(DOOR_COLOR[def.risky === 1 ? 'risky' : 'safe']);
    const left = new THREE.Color(DOOR_COLOR[def.risky === 1 ? 'safe' : 'risky']);
    const mat = new THREE.ShaderMaterial({
      vertexShader: laneVert,
      fragmentShader: laneFrag,
      uniforms: { uLeft: { value: left }, uRight: { value: right } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const lane = new THREE.Mesh(geo, mat);
    // (uv.y is 1 at the far edge of a plane laid flat: the doors' side)
    lane.position.set(0, 0.03, LANE / 2);
    lane.renderOrder = 1;
    this.group.add(lane);
    this.disposables.push(geo, mat);
  }

  /** A door's middle, to the runner's right (+) or left (-) of the way's. */
  private x(risk: Risk) {
    return (risk === 'risky' ? this.def.risky : -this.def.risky) * DOOR_SIDE;
  }

  private door(risk: Risk) {
    const to = this.def.to[risk];
    // the colours the place opens in
    const env = getUniverse(homeOf(to.look)).env(getEnv(to.env));
    const u = (hex: number) => ({ value: new THREE.Color(hex) });
    // a sector starts out facing +z: turn its sun into the doors' space, where that is -z
    const [sx, sy, sz] = env.sky.sunDir;
    const shape = new THREE.Shape();
    const h = SIDE[risk];
    shape.moveTo(-HALF, 0);
    shape.lineTo(HALF, 0);
    shape.lineTo(HALF, h);
    if (risk === 'safe') shape.absarc(0, h, HALF, 0, Math.PI, false);
    else shape.lineTo(0, TIP);
    shape.lineTo(-HALF, h);
    const geo = new THREE.ShapeGeometry(shape, 14);
    const mat = new THREE.ShaderMaterial({
      vertexShader: paneVert,
      fragmentShader: paneFrag,
      uniforms: {
        uTop: u(env.sky.top),
        uHorizon: u(env.sky.horizon),
        uBottom: u(env.sky.bottom),
        uSun: u(env.sky.sun),
        uFog: u(env.fog.color),
        uStone: u(env.palette.base),
        uDark: u(env.palette.dark),
        uGlow: u(env.palette.accent),
        uMark: u(DOOR_COLOR[risk]),
        uSunTo: { value: new THREE.Vector3(-sx, sy, -sz).normalize() },
        uSide: { value: h },
        uPoint: { value: risk === 'risky' ? 1 : 0 },
      },
      side: THREE.DoubleSide,
    });
    const pane = new THREE.Mesh(geo, mat);
    pane.position.x = this.x(risk);

    const tex = sign(risk);
    const signGeo = new THREE.PlaneGeometry(4.4, 4.4);
    const signMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false });
    const over = new THREE.Mesh(signGeo, signMat);
    over.position.set(this.x(risk), 8.6, 0.6);
    this.group.add(pane, over);
    this.disposables.push(geo, mat, tex, signGeo, signMat);
  }

  /** The solid frames, added to the route markers' one mesh. */
  frames(put: Put, c: Paint) {
    const solid: Fx = [0, 0, 0],
      lit: Fx = [0, 1, 0];
    const at = (x: number, y: number, turn = 0) =>
      new THREE.Matrix4().makeRotationZ(turn).setPosition(x, y, 0);
    for (const risk of ['safe', 'risky'] as const) {
      const x = this.x(risk),
        h = SIDE[risk];
      for (const s of [-1, 1]) {
        put([0.4, h, 0.9], at(x + s * (HALF + 0.2), h / 2), c.frame, solid);
        put([0.52, 0.36, 1.1], at(x + s * (HALF + 0.2), 0.18), c.dark, solid);
      }
      if (risk === 'safe') {
        const n = 9;
        for (let i = 0; i < n; i++) {
          const a = ((i + 0.5) / n) * Math.PI,
            r = HALF + 0.24;
          put([0.48, 1.0, 0.9], at(x + Math.cos(a) * r, h + Math.sin(a) * r, a), c.frame, solid);
        }
      } else {
        const lean = Math.atan2(TIP - h, HALF),
          len = Math.hypot(TIP - h, HALF) + 0.5;
        for (const s of [-1, 1]) {
          const mx = x + s * (HALF / 2 + Math.sin(lean) * 0.22),
            my = (h + TIP) / 2 + Math.cos(lean) * 0.22;
          put([len, 0.44, 0.9], at(mx, my, -s * lean), c.frame, solid);
          // two fins on each slope, so its outline is jagged from far off
          for (const k of [-0.22, 0.24])
            put(
              new THREE.CylinderGeometry(0.02, 0.3, 1.1, 4),
              at(
                mx - s * Math.cos(lean) * len * k + s * Math.sin(lean) * 0.6,
                my + Math.sin(lean) * len * k + Math.cos(lean) * 0.6,
                -s * (Math.PI / 2 - lean) * 0.7,
              ),
              c.dark,
              solid,
            );
        }
      }
      // short stems hold the sign up
      put([0.18, 1.1, 0.18], at(x, 6.1), c.dark, solid);
    }
    // the post between them: a slim lit edge to steer either side of
    put([0.12, 3.4, 0.3], at(0, 1.7), c.accent, lit);
  }

  dispose() {
    this.group.removeFromParent();
    for (const d of this.disposables) d.dispose();
  }
}
