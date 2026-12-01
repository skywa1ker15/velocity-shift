/**
 * Rain (Chapter 2, Maren): thin streaks falling through a box that follows the camera, and a soft
 * far lightning glow.
 *
 * Each drop is one line segment. Its place in the box is fixed (a hash of its index); it falls
 * continuously with the world clock and wraps, so nothing is re-rolled from frame to frame and the
 * pattern never steps (tests/unit/no-flicker.test.ts). Streaks fade with distance and near the
 * eye so the rain reads as a curtain, not as lines across the screen.
 *
 * Lightning is a slow swell of light in the sky and fog, never a strobe: a fixed schedule
 * (`lightningAt`), 0.35 s up and 1.8 s down, its strength scaled by the comfort settings.
 */
import * as THREE from 'three';
import { worldUniforms } from '../render/WorldMaterial';

export interface RainPreset {
  /** Drops at full particle settings. */
  count: number;
  color: number;
  /** Fall speed (m/s) and streak length (m). */
  speed: number;
  length: number;
  /** Wind: horizontal drift per metre of fall, x and z. */
  slant: [number, number];
  /** 0 … 1: how strong the far lightning swells are (0 = none). */
  lightning?: number;
}

const BOX = new THREE.Vector3(44, 30, 44);

export class Rain {
  readonly lines: THREE.LineSegments;
  private mat: THREE.ShaderMaterial;

  constructor(count: number, p: RainPreset) {
    const n = Math.max(1, count);
    const pos = new Float32Array(n * 2 * 3);
    const end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        const h = Math.sin((i * 3 + k) * 12.9898 + 78.233) * 43758.5453;
        const u = h - Math.floor(h);
        pos[i * 6 + k] = u;
        pos[i * 6 + 3 + k] = u;
      }
      end[i * 2] = 0;
      end[i * 2 + 1] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: worldUniforms.uTime,
        uColor: { value: new THREE.Color(p.color) },
        uSpeed: { value: p.speed },
        uLen: { value: p.length },
        uSlant: { value: new THREE.Vector2(p.slant[0], p.slant[1]) },
        uBox: { value: BOX.clone() },
      },
      vertexShader: /* glsl */ `
        uniform float uTime, uSpeed, uLen;
        uniform vec2 uSlant;
        uniform vec3 uBox;
        attribute float aEnd;
        varying float vA;
        void main() {
          vec3 p = position * uBox;
          // each drop falls at its own pace (0.85 … 1.15 of the speed); continuous, then wraps
          float fall = uTime * uSpeed * (0.85 + 0.3 * position.y);
          p.y -= fall;
          p.xz += uSlant * fall;
          // the tail trails up and against the wind
          p.y += aEnd * uLen;
          p.xz -= uSlant * aEnd * uLen;
          vec3 head = position * uBox;
          head.y -= fall;
          head.xz += uSlant * fall;
          // wrap by the head so a streak never tears in two at the box edge
          vec3 wrapped = mod(head - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5 + cameraPosition;
          p += wrapped - head;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          vA = smoothstep(21.0, 9.0, d) * smoothstep(0.8, 3.0, d) * mix(0.9, 0.15, aEnd);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vA;
        void main() {
          if (vA < 0.01) discard;
          gl_FragColor = vec4(uColor, vA * 0.42);
        }`,
    });
    this.lines = new THREE.LineSegments(geo, this.mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 2;
  }

  dispose() {
    this.lines.geometry.dispose();
    this.mat.dispose();
    this.lines.removeFromParent();
  }
}

/**
 * The far lightning: 0 … 1 at time `t` (seconds of play). A fixed schedule, one swell every
 * 9 … 17 s, each 0.35 s up and 1.8 s down; a second, weaker swell follows some of them.
 * Pure: the same time always gives the same light.
 */
export function lightningAt(t: number): number {
  if (t < 0) return 0;
  // walk the schedule: gaps from a fixed hash of the index
  let at = 4;
  for (let i = 0; i < 4096; i++) {
    const h = Math.sin(i * 91.345 + 3.7) * 43758.5453;
    const u = h - Math.floor(h);
    const gap = 9 + u * 8;
    if (t < at + gap) {
      const e = swell(t - at) + (u > 0.55 ? 0.55 * swell(t - at - 0.9) : 0);
      return Math.min(1, e);
    }
    at += gap;
  }
  return 0;
}

function swell(dt: number): number {
  if (dt < 0) return 0;
  if (dt < 0.35) return dt / 0.35;
  const k = 1 - (dt - 0.35) / 1.8;
  return k > 0 ? k * k : 0;
}
