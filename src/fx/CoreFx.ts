/**
 * A defended target's view and sounds (owner: Chapter 1 combat polish): 1-8's junction core, or
 * anything a zone gives enemies to go for (ZoneCampaign.targets).
 *
 *   health ring  a flat ring round the target's foot whose lit arc is its health (teal; amber under
 *                the share the optional goal asks for; red at the last tenth). It shows while one of
 *                its fights runs and eases to each new value (no flicker, no repeat)
 *   struck       sparks and chips off the casing where the blow landed, a red jolt round the ring,
 *                a clang whose hum dips lower the less is left
 *   repaired     a teal halo rising up the target and glints climbing with it, coolant's hiss
 *   put back     (a wave starting over) a soft halo; lost: a burst, smoke, the hum dying
 *
 * Reads the simulation's `target` events and `combat.defended`; never changes anything. Courses
 * and zones without a defended target build nothing.
 */
import * as THREE from 'three';
import { audioHub } from '../audio/AudioEngine';
import type { DefendTargetDef } from '../campaign/contract';
import type { Simulation } from '../gameplay/Simulation';
import type { LevelData } from '../levels/types';
import { Sprite } from './Fx';
import type { FxKit } from './FxKit';

const TEAL = new THREE.Color(0x5fe0d2);
const AMBER = new THREE.Color(0xffb35c);
const RED = new THREE.Color(0xff4a32);
const SPARK = new THREE.Color(0xfff0b0);
const CHIP = new THREE.Color(0x6a7178);
const SMOKE = new THREE.Color(0x3c3a3a);
const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
/** Seconds a ring stays after its fights are over. */
const LINGER = 2;

interface Core {
  def: DefendTargetDef;
  ring: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  /** Health shown (eased), the target's now, and a red jolt fading after a blow. */
  shown: number;
  frac: number;
  jolt: number;
  heal: number;
  linger: number;
}

export class CoreFx {
  private sim: Simulation | null = null;
  private cores: Core[] = [];
  private off: (() => void) | null = null;
  private readonly group = new THREE.Group();
  private geo: THREE.RingGeometry | null = null;
  readonly dbg = { cores: 0, hits: 0, repairs: 0, restores: 0, lost: 0, shown: [] as number[] };

  constructor(
    private readonly kit: FxKit,
    scene: THREE.Scene,
    private readonly eye: THREE.Vector3,
  ) {
    this.group.name = 'core-fx';
    scene.add(this.group);
  }

  level(sim: Simulation, data: LevelData, menu: boolean) {
    this.clear();
    const defs = data.campaign?.targets;
    if (menu || !defs?.length || !sim.combat) return;
    this.sim = sim;
    this.geo = new THREE.RingGeometry(0.78, 1, 96, 1);
    for (const def of defs) {
      const mat = ringMaterial();
      const ring = new THREE.Mesh(this.geo, mat);
      ring.rotation.x = -Math.PI / 2;
      const r = def.r + 0.55;
      ring.scale.set(r, r, 1);
      ring.position.set(def.p[0], def.p[1] + 0.04, def.p[2]);
      ring.renderOrder = 2;
      ring.visible = false;
      this.group.add(ring);
      this.cores.push({ def, ring, mat, shown: 1, frac: 1, jolt: 0, heal: 0, linger: 0 });
    }
    this.dbg.cores = this.cores.length;
    this.off = sim.events.on('target', (e) => this.onTarget(e.type, e.id, e.health, e.max, e.at));
  }

  clear() {
    this.off?.();
    this.off = null;
    this.sim = null;
    for (const c of this.cores) c.mat.dispose();
    this.cores.length = 0;
    this.group.clear();
    this.geo?.dispose();
    this.geo = null;
    this.dbg.cores = this.dbg.hits = this.dbg.repairs = this.dbg.restores = this.dbg.lost = 0;
    this.dbg.shown.length = 0;
  }

  private onTarget(
    type: 'hit' | 'repair' | 'restore' | 'lost',
    id: string,
    health: number,
    max: number,
    at?: { x: number; y: number; z: number },
  ) {
    const c = this.cores.find((q) => q.def.id === id);
    if (!c) return;
    const kit = this.kit,
      d = c.def;
    c.frac = max > 0 ? Math.max(0, Math.min(1, health / max)) : 0;
    c.linger = LINGER;
    const dist = Math.hypot(d.p[0] - this.eye.x, d.p[1] - this.eye.y, d.p[2] - this.eye.z);
    const near = Math.max(0, 1 - dist / 48);
    const pan = 0;
    if (type === 'hit') {
      this.dbg.hits++;
      c.jolt = 1;
      // where the blow landed on the casing (or its middle, facing the eye)
      if (at) _p.set(at.x, at.y, at.z);
      else _p.set(d.p[0], d.p[1] + d.h * 0.5, d.p[2]);
      _v.set(_p.x - d.p[0], 0, _p.z - d.p[2]);
      if (_v.lengthSq() < 1e-4) _v.set(this.eye.x - d.p[0], 0, this.eye.z - d.p[2]);
      _v.normalize();
      kit.stickers.spawn(_p, SPARK, {
        sprite: Sprite.zap,
        size: 0.7,
        grow: 1.4,
        life: 0.16,
        rot: kit.next() * 6.28,
      });
      kit.glints(_p, kit.some(5), 4, 0.32, SPARK, 1);
      for (let i = 0; i < kit.some(4); i++) {
        const r = kit.next();
        const vel = _w.copy(_v).multiplyScalar(2.5 + r * 2);
        vel.y += 2 + r * 2;
        kit.stickers.spawn(_p, CHIP, {
          sprite: Sprite.scrap,
          size: 0.22 + r * 0.12,
          life: 0.6,
          vel,
          gravity: 12,
          drag: 0.4,
          rot: r * 6.28,
          spin: (r - 0.5) * 12,
        });
      }
      audioHub.engine?.coreSound('hit', near, pan, c.frac);
    } else if (type === 'repair' || type === 'restore') {
      if (type === 'repair') this.dbg.repairs++;
      else this.dbg.restores++;
      c.heal = 1;
      const n = type === 'repair' ? 3 : 1;
      for (let i = 0; i < n; i++) {
        _p.set(d.p[0], d.p[1] + 0.1 + i * (d.h / 3), d.p[2]);
        _v.set(0, 1.6, 0);
        kit.stickers.spawn(_p, TEAL, {
          sprite: Sprite.halo,
          frames: 2,
          size: d.r * 2.4,
          grow: 1.4,
          life: 0.7,
          normal: UP,
          vel: _v,
          delay: i * 0.12,
        });
      }
      if (type === 'repair') {
        _p.set(d.p[0], d.p[1] + d.h * 0.3, d.p[2]);
        kit.glints(_p, kit.some(6), 1.2, 0.3, TEAL, 1);
      }
      audioHub.engine?.coreSound(type, near, pan, c.frac);
    } else {
      this.dbg.lost++;
      c.jolt = 1;
      _p.set(d.p[0], d.p[1] + d.h * 0.6, d.p[2]);
      kit.burst(_p, 3.4, RED, true);
      kit.puffs(_p, 8, 2.2, 1.1);
      for (let i = 0; i < 4; i++) {
        _v.set(0, 1.8, 0);
        kit.stickers.spawn(_p, SMOKE, {
          sprite: Sprite.settle,
          frames: 3,
          size: 1.3,
          grow: 2,
          life: 1.2,
          vel: _v,
          delay: 0.1 + i * 0.15,
          alpha: 0.8,
        });
      }
      audioHub.engine?.coreSound('lost', near, pan, 0);
    }
  }

  frame(dt: number) {
    const sim = this.sim;
    if (!sim) return;
    const cb = sim.combat;
    this.dbg.shown.length = 0;
    for (const c of this.cores) {
      const t = cb?.defended.find((q) => q.def.id === c.def.id);
      if (t) c.frac = t.max > 0 ? Math.max(0, Math.min(1, t.health / t.max)) : 0;
      const fights = c.def.held?.fights ?? cb?.fights.map((f) => f.id) ?? [];
      const live = !!cb && fights.some((f) => cb.fightState(f) === 'active');
      if (live) c.linger = LINGER;
      else if (dt > 0) c.linger = Math.max(0, c.linger - dt);
      c.ring.visible = live || c.linger > 0;
      if (dt > 0) {
        // eased: a step in health reads as one smooth drop or climb
        c.shown += (c.frac - c.shown) * Math.min(1, dt * 6);
        c.jolt = Math.max(0, c.jolt - dt * 2.2);
        c.heal = Math.max(0, c.heal - dt * 1.6);
      }
      const hold = c.def.held?.frac ?? 0;
      const col = c.frac <= 0.1 ? RED : hold > 0 && c.frac < hold ? AMBER : TEAL;
      const u = c.mat.uniforms;
      u.frac.value = c.shown;
      (u.color.value as THREE.Color).copy(col);
      u.jolt.value = c.jolt;
      u.heal.value = c.heal;
      u.hold.value = hold;
      this.dbg.shown.push(Math.round(c.shown * 100) / 100);
    }
  }
}

/** The ring: the lit arc (clockwise from the front) is the health; a jolt tints it red, a heal brightens it. */
function ringMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      frac: { value: 1 },
      color: { value: TEAL.clone() },
      jolt: { value: 0 },
      heal: { value: 0 },
      hold: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() {
        vP = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float frac;
      uniform vec3 color;
      uniform float jolt;
      uniform float heal;
      uniform float hold;
      varying vec2 vP;
      void main() {
        float a = fract(atan(vP.x, vP.y) / 6.2831853 + 1.0);
        float r = length(vP);
        // ink at both rims
        float ink = 1.0 - smoothstep(0.80, 0.83, r) * (1.0 - smoothstep(0.95, 0.98, r));
        bool lit = a < frac;
        vec3 c = lit ? color * (1.0 + 0.6 * heal) : vec3(0.06, 0.08, 0.1);
        c = mix(c, vec3(1.0, 0.29, 0.2), jolt * 0.7);
        // the hold mark: a pale notch at the share the optional goal asks for
        float notch = hold > 0.0 ? 1.0 - smoothstep(0.0, 0.004, abs(a - hold)) : 0.0;
        c = mix(c, vec3(1.0, 0.95, 0.77), notch);
        c = mix(c, vec3(0.02), ink);
        gl_FragColor = vec4(c, lit ? 0.92 : 0.7);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
