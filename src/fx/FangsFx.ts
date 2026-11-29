/**
 * The Twin Fangs' effects: what the fight looks and sounds like while they are in hand.
 * Attached by the combat effects layer (CombatFx) and driven by it each frame; it reads the
 * simulation's Fangs (their cut and Crossfall state) and the `enemy` and `glance` simulation
 * events, and draws nothing while another weapon is held.
 *
 *  - trails: one thin, light stroke per cut, laid along that hand's blade tip (`fangDir` through
 *    `fangHilt`, the same path the body poses the blade on) and revealed with the cut's own clock;
 *    two hands, two trails, own profile (`FANG_PROFILE`): shorter, thinner and quicker to fade
 *    than any sword stroke;
 *  - the X-cut: as a Crossfall strikes, two strokes crossed over the target on screen, drawn one
 *    after the other, and a scatter of glints;
 *  - hits: a few quick glints and a nick, nothing heavier;
 *  - glances (a raised shield, armour, stone, metal): a spray of bright sparks, a ring, a thin
 *    metallic sound, a small knock of the view the other way;
 *  - sound: paired swishes (one per hand, panned), the Crossfall's rush, the hip sheaths on a switch;
 *  - the camera: the lightest kicks in the game (a sword's light swing is the floor they stay under);
 *  - power-ups: while a weapon power-up runs, its aura (the sword form's, in its colours) runs
 *    along both blades.
 *
 * Nothing re-rolls per frame (all variation is from the cut's serial); comfort settings scale the
 * camera through CameraFx. Pooled: eight strokes, two auras, no allocation per frame.
 */
import * as THREE from 'three';
import { effectLook, trailLook } from './cosmetics';
import { audioHub } from '../audio/AudioEngine';
import type { ComicDirector } from '../comic/ComicDirector';
import { ComicLayer } from '../comic/ComicLayer';
import type { CombatSimEvents } from '../campaign/contract';
import type { FangsWeapon } from '../combat/weapons/fangs';
import { fangDir } from '../combat/weapons/fangs';
import {
  POWER_FORM,
  type PresentationCtx,
  type PresentationEvents,
  type SwordForm,
} from '../core/presentation';
import type { Simulation } from '../gameplay/Simulation';
import { BladeAura } from './BladeAura';
import { fangHilt } from './fangPath';
import { feelWeight, type Feel } from './feel';
import { crossFeel, fangHitFeel, fangSwingFeel, glanceFeel, xCutFeel } from './fangsFeel';
import { paletteOf } from './forms';
import { Sprite } from './Fx';
import type { FxKit } from './FxKit';
import type { ImpactFx } from './ImpactFx';
import { envelope, FANG_LINGER, FANG_PROFILE } from './slashProfiles';

const N = 24;
const POOL = 8;
/** The hands camera's field of view (degrees), and how long each stroke of the X takes to draw. */
const VIEW_FOV = 68;
const X_DRAW = 0.05;

const vert = /* glsl */ `
attribute vec2 aUV;
varying vec2 vUV;
void main() {
  vUV = aUV;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// a thin brush stroke: ink border, the accent body broken by a few dry streaks, a white-hot edge;
// it is revealed up to uHead and thins away behind it
const frag = /* glsl */ `
varying vec2 vUV;
uniform float uHead, uFade, uHot, uSeed, uStreak, uAge;
uniform vec3 uAccent, uCore, uInk;
float h1(float x) { return fract(sin(x * 91.7) * 43758.5453); }
void main() {
  float u = vUV.x, v = vUV.y;
  if (u > uHead) discard;
  float age = (uHead - u) * uAge;
  // the body thins from the inner side as the stroke ages
  float inner = clamp(age * 2.2, 0.0, 0.85);
  if (v < inner) discard;
  float k = (v - inner) / max(1.0 - inner, 1e-3);
  float lane = floor(k * 6.0);
  float streak = step(0.4 + 0.4 * h1(lane + uSeed), fract(u * (5.0 + h1(lane) * 8.0) + h1(lane + 7.0)));
  float body = mix(1.0, streak, uStreak * (1.0 - smoothstep(0.5, 0.75, k)));
  vec3 col = mix(uAccent, uCore, smoothstep(0.62, 0.8, k) * uHot);
  float aa = fwidth(k) * 1.5 + 0.02;
  // ink on both borders
  float ink = max(1.0 - smoothstep(0.0, 0.12 + aa, k), smoothstep(0.9 - aa, 1.0, k));
  col = mix(col, uInk, ink * 0.9);
  float a = body * exp(-age * 2.4) * uFade;
  if (a < 0.02) discard;
  gl_FragColor = vec4(col, a);
}`;

interface Stroke {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  pos: Float32Array;
  /** The cut it belongs to (-1: an X mark, revealed on its own clock), and its time window. */
  serial: number;
  t0: number;
  dur: number;
  life: number;
  /** Seconds it takes to fade once drawn. */
  linger: number;
  live: boolean;
}

/** Keep a projected point inside the frame: values near the edge ease toward it. */
const soft = (x: number, lim: number) => lim * Math.tanh(x / lim);
type V = [number, number, number];
const _b: V = [0, 0, 0];
const _h = new THREE.Vector3();
const _sx = new Float32Array(N),
  _sy = new Float32Array(N),
  _hx = new Float32Array(N),
  _hy = new Float32Array(N);
const _a = new THREE.Vector3();
const _c = new THREE.Vector3();
const _base = new THREE.Vector3();
const _tip = new THREE.Vector3();
const _col = new THREE.Color();
const _spark = new THREE.Color(0xfff2c8);

/** What the Fangs' effects did lately (tests and captures). */
export interface FangsFxDebug {
  trails: number;
  xmarks: number;
  hits: number;
  glances: number;
  swingWeight: number;
  hitWeight: number;
  live: number;
  aura: string;
}

export class FangsFx {
  readonly group = new THREE.Group();
  private strokes: Stroke[] = [];
  private next = 0;
  private auras: [BladeAura, BladeAura];
  private sim: Simulation | null = null;
  private menu = false;
  private off: (() => void)[] = [];
  private cutSerial = -1;
  private crossSerial = -1;
  private struckSerial = -1;
  private feltSerial = -1;
  private ink = new THREE.Color(0x0b0d14);
  readonly dbg: FangsFxDebug = {
    trails: 0,
    xmarks: 0,
    hits: 0,
    glances: 0,
    swingWeight: 0,
    hitWeight: 0,
    live: 0,
    aura: '',
  };

  constructor(
    private ctx: PresentationCtx,
    private kit: FxKit,
    private impact: ImpactFx,
    private director: () => ComicDirector | null,
  ) {
    for (let i = 0; i < POOL; i++) {
      const pos = new Float32Array(N * 2 * 3);
      const uv = new Float32Array(N * 2 * 2);
      const idx: number[] = [];
      for (let j = 0; j < N; j++) {
        uv[j * 4] = j / (N - 1);
        uv[j * 4 + 1] = 0;
        uv[j * 4 + 2] = j / (N - 1);
        uv[j * 4 + 3] = 1;
        if (j < N - 1) {
          const a = j * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        uniforms: {
          uHead: { value: 0 },
          uFade: { value: 1 },
          uHot: { value: 1 },
          uSeed: { value: 0 },
          uStreak: { value: FANG_PROFILE.streak },
          uAge: { value: 1 },
          uAccent: { value: new THREE.Color() },
          uCore: { value: new THREE.Color(1, 1, 1) },
          uInk: { value: new THREE.Color() },
        },
      });
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      mesh.visible = false;
      this.group.add(mesh);
      this.strokes.push({
        mesh,
        mat,
        pos,
        serial: -1,
        t0: 0,
        dur: 0.1,
        life: 0,
        linger: FANG_LINGER,
        live: false,
      });
    }
    this.auras = [new BladeAura(), new BladeAura()];
    ctx.viewScene.add(this.group, this.auras[0].mesh, this.auras[1].mesh);
  }

  /** The Fangs are what the body holds (or is drawing). */
  private get held() {
    return !this.menu && this.ctx.character?.weapon === 'fangs';
  }
  private fangs(): FangsWeapon | null {
    return (this.sim?.combat?.rack.weaponOf('fangs') as FangsWeapon | undefined) ?? null;
  }

  level(sim: Simulation, menu: boolean) {
    this.clear();
    this.sim = sim;
    this.menu = menu;
    if (menu || !sim.combat) return;
    this.off.push(
      sim.events.on('enemy', (e) => this.onEnemy(e)),
      sim.events.on('glance', (e) => this.onGlance(e)),
      sim.events.on('weapon', (e) => this.onSwitch(e)),
    );
  }

  clear() {
    for (const f of this.off) f();
    this.off.length = 0;
    this.sim = null;
    for (const s of this.strokes) {
      s.live = false;
      s.mesh.visible = false;
    }
    this.auras[0].clear();
    this.auras[1].clear();
    this.cutSerial = this.crossSerial = this.struckSerial = this.feltSerial = -1;
  }

  /**
   * A blade hit on a breakable while the Fangs are in hand (the bus reports it as a sword cut):
   * the light version, and the Fangs' own word. Returns false when the Fangs are not held.
   */
  takeHit(e: PresentationEvents['hit'], pal: Parameters<ImpactFx['hit']>[1]): boolean {
    if (e.by !== 'sword' || !this.held) return false;
    const strength = e.strength === 3 ? 3 : 1;
    this.impact.hit(Object.assign(_hit, e, { strength }), pal, this.ctx.accent);
    this.feelHit();
    this.letter('hit', 1, e.at, e.mat);
    return true;
  }

  // ----- per frame ------------------------------------------------------------------------------
  frame(dt: number, time: number) {
    const w = this.fangs();
    const on = this.held && !!w;
    if (w && on) {
      if (w.phase === 'cut' && w.cut.serial !== this.cutSerial) {
        this.cutSerial = w.cut.serial;
        this.onCut(w);
      }
      if (w.phase === 'cross' && w.cross.serial !== this.crossSerial) {
        this.crossSerial = w.cross.serial;
        this.onCross();
      }
      if (w.cross.struck && w.cross.serial !== this.struckSerial) {
        this.struckSerial = w.cross.serial;
        this.onXCut(w);
      }
    }
    // reveal the strokes with their cut's clock
    let live = 0;
    for (const s of this.strokes) {
      if (!s.live) continue;
      live++;
      s.life += dt;
      const clock =
        w && w.phase === 'cut' && s.serial === w.cut.serial ? w.cut.t - s.t0 : Math.max(0, s.life);
      const head = clock / s.dur;
      const u = s.mat.uniforms;
      u.uHead.value = Math.min(1.6, Math.max(0, head));
      const done = s.dur + 0.05;
      u.uFade.value = 1 - Math.min(1, Math.max(0, (s.life - done) / s.linger));
      if (s.life > done + s.linger + 0.05) {
        s.live = false;
        s.mesh.visible = false;
      }
    }
    this.dbg.live = live;
    // a weapon power-up's aura along both blades
    const form = on ? this.powerForm() : 'base';
    const m = this.ctx.motion();
    const pal = form === 'base' ? null : paletteOf(form, this.ctx.accent);
    const ch = this.ctx.character;
    // progression: in their own form the Fangs may wear a shop effect
    const eid = on && form === 'base' ? (this.ctx.cosmetic?.()?.effect ?? null) : null;
    const worn = effectLook(eid);
    for (let i = 0; i < 2; i++) {
      const has =
        (form !== 'base' || !!worn) && !!ch?.weaponLineView && ch.weaponLineView(i as 0 | 1, _base, _tip);
      const swinging = !!w && w.phase === 'cut' && w.cutting && (w.cut.hand > 0 ? 0 : 1) === i;
      const k = (m.screenFx ? 1 : 0.85) * 0.85;
      if (worn)
        this.auras[i].update(
          dt,
          time,
          'cosmetic:' + eid,
          worn.palette,
          has,
          _base,
          _tip,
          k * worn.amount,
          swinging,
          worn.style,
        );
      else this.auras[i].update(dt, time, form, pal, has, _base, _tip, k, swinging);
    }
    this.dbg.aura = this.auras[0].shown;
  }

  /** The weapon power-up running now (the newest wins), as the sword form whose aura it wears. */
  private powerForm(): SwordForm {
    const pw = this.sim?.evo?.power;
    if (!pw) return 'base';
    let best = 0,
      form: SwordForm = 'base';
    for (const k of ['burst', 'wave', 'blade'] as const)
      if (pw[k] > best && POWER_FORM[k]) {
        best = pw[k];
        form = POWER_FORM[k]!;
      }
    return form;
  }

  // ----- the moves --------------------------------------------------------------------------------
  private onCut(w: FangsWeapon) {
    const c = w.cut;
    const s = c.stroke;
    const side = c.hand;
    const t0 = s.windup - s.active * FANG_PROFILE.lead;
    const t1 = s.windup + s.active * (1 + FANG_PROFILE.follow);
    const stroke = this.layStroke(
      c.serial,
      side,
      (t) => fangDir(s, side, t, _b),
      t0,
      t1,
      c.flurry ? 0.75 : 1,
    );
    if (stroke) this.colour(stroke, c.serial);
    this.dbg.trails++;
    audioHub.engine?.fangSwish(side, c.flurry);
    // the lightest kick in the game: a light sword swing tilts by 0.1 and nods by 0.012
    fangDir(s, side, s.windup, _b);
    const ax = _b[0],
      ay = _b[1];
    fangDir(s, side, s.windup + s.active, _b);
    const dx = _b[0] - ax,
      dy = _b[1] - ay;
    const l = Math.hypot(dx, dy) || 1;
    const f = fangSwingFeel(dx / l, dy / l, c.flurry);
    this.feel(f);
    this.dbg.swingWeight = feelWeight(f);
    // now and then a word for the swing itself
    if (!c.flurry || c.n % 4 === 0) this.letter('swing', 1, null);
  }

  private onCross() {
    audioHub.engine?.crossfall();
    this.feel(crossFeel());
  }

  /** The X-cut landed: two crossed strokes over it on screen, glints, and its word. */
  private onXCut(w: FangsWeapon) {
    this.dbg.xmarks++;
    const sim = this.sim!;
    // where it struck: the target (or just ahead of where the runner passed)
    const e = sim.combat?.enemies.find((x) => x.id === w.cross.target);
    if (e) _a.set(e.pos.x, e.pos.y + e.def.hitY, e.pos.z);
    else {
      const p = sim.player.pos;
      _a.set(p.x + w.cross.dx * 1.2, p.y + 1.1, p.z + w.cross.dz * 1.2);
    }
    // the X on screen, over it: two strokes crossed, the right hand's falling to the right
    const cam = this.ctx.camera;
    _c.copy(_a).project(cam);
    // (the runner is passing through it: when it is that close the X is laid over the middle)
    const near = this.kit.eyeDist(_a) < 3;
    const inFront = !near && _c.z < 1 && Math.abs(_c.x) < 1.2 && Math.abs(_c.y) < 1.2;
    const half = Math.tan((VIEW_FOV * Math.PI) / 360);
    const cx = inFront ? Math.max(-0.5, Math.min(0.5, _c.x * half * cam.aspect)) : 0;
    const cy = inFront ? Math.max(-0.3, Math.min(0.3, _c.y * half)) : 0;
    for (const side of [1, -1] as const) {
      const st = this.layLine(cx - side * 0.26, cy + 0.2, cx + side * 0.26, cy - 0.2, side > 0 ? 0 : 0.03);
      if (st) this.colour(st, w.cross.serial * 3 + (side > 0 ? 1 : 2));
    }
    // (no marks in the world: the eye is inside the target as it lands, they would fill the view)
    this.kit.glints(_a, this.kit.count(6), 3.5, 0.12, this.trailColour(), 0.6);
    const f = xCutFeel();
    this.feel(f);
    this.dbg.hitWeight = feelWeight(f);
    this.letter('hit', 2, _a);
  }

  // ----- events from the simulation ------------------------------------------------------------------
  private onEnemy(e: CombatSimEvents['enemy']) {
    if (e.type !== 'hit' || e.by !== 'fangs' || e.blocked || !this.held) return;
    this.dbg.hits++;
    _c.set(e.at.x, e.at.y + 1, e.at.z);
    const col = this.trailColour();
    this.kit.glints(_c, this.kit.count(4), 2.2, 0.09, col, 0.5);
    _a.set(e.dir?.x ?? 0, e.dir?.y ?? 0, e.dir?.z ?? 0);
    this.kit.stickers.spawn(_c, col, { sprite: Sprite.tick, size: 0.5, grow: 1.4, life: 0.18, along: _a });
    this.feelHit();
    this.letter('hit', 1, _c);
  }

  private onGlance(g: CombatSimEvents['glance']) {
    if (g.weapon !== 'fangs' || this.menu) return;
    this.dbg.glances++;
    _c.set(g.at.x, g.at.y, g.at.z);
    // sparks thrown back the way the blade came, a ring where it struck
    this.kit.glints(_c, this.kit.count(7), 4.5, 0.13, _spark, 1);
    this.kit.stickers.spawn(_c, _spark, { sprite: Sprite.ring, frames: 2, size: 0.35, grow: 2.2, life: 0.2 });
    this.kit.stickers.spawn(_c, _spark, {
      sprite: Sprite.star,
      frames: 4,
      size: 0.45,
      grow: 1.2,
      life: 0.16,
    });
    const pan = this.panOf(_c);
    audioHub.engine?.fangGlance(g.on, pan);
    // the blade is turned aside: the view knocks back the other way (a little)
    this.feel(glanceFeel(g.dir.x));
    this.letter('hit', 1, _c, undefined, true);
  }

  private onSwitch(e: CombatSimEvents['weapon']) {
    if (this.menu) return;
    const au = audioHub.engine;
    if (e.from === 'fangs') au?.fangsStow();
    if (e.to === 'fangs') au?.fangsDraw();
  }

  // ----- helpers -------------------------------------------------------------------------------------
  private feelHit() {
    const s = this.fangs()?.cut.serial ?? 0;
    if (s === this.feltSerial) return;
    this.feltSerial = s;
    const f = fangHitFeel();
    this.feel(f);
    this.dbg.hitWeight = feelWeight(f);
  }

  private feel(f: Feel) {
    const cam = this.ctx.cameraFx;
    if (f.dutch) cam.kick('dutch', f.dutch);
    if (f.nod) cam.kick('nod', f.nod);
    if (f.fov) cam.kick('fov', f.fov);
    if (f.lurch) cam.kick('lurch', f.lurch);
  }

  private letter(
    kind: 'swing' | 'hit',
    tier: 1 | 2,
    at: THREE.Vector3 | null,
    mat?: PresentationEvents['hit']['mat'],
    glance = false,
  ) {
    const d = this.director();
    const layer = ComicLayer.current;
    if (!d || !layer || this.menu) return;
    const l = d.slashWord({ kind, strength: tier, form: 'base', mat, weapon: 'fangs', glance });
    if (!l) return;
    layer.slash(l, {
      anchor: at ? [at.x, at.y, at.z] : null,
      screen: [0.62, 0.42],
      angle: -0.3,
      offset: [0.12, -0.08],
    });
  }

  private panOf(at: THREE.Vector3) {
    _h.copy(at).applyMatrix4(this.ctx.camera.matrixWorldInverse);
    return Math.max(-1, Math.min(1, _h.x / Math.max(1, -_h.z)));
  }

  private trailColour(): THREE.Color {
    const form = this.powerForm();
    if (form !== 'base') return _col.copy(paletteOf(form, this.ctx.accent).body);
    // progression: a shop trail worn on the Fangs colours their strokes
    const worn = trailLook(this.ctx.cosmetic?.()?.trail);
    if (worn) return _col.copy(worn.body);
    return _col.copy(this.ctx.accent);
  }

  private colour(s: Stroke, seed: number) {
    const u = s.mat.uniforms;
    (u.uAccent.value as THREE.Color).copy(this.trailColour());
    (u.uInk.value as THREE.Color).copy(this.ink);
    u.uSeed.value = seed * 7.31;
    u.uHot.value = FANG_PROFILE.hot;
  }

  /**
   * Lay one stroke along a blade tip's path, `dir(t)` for t in [t0, t1], the way the sword's arcs
   * are laid (a stroke face-on to the camera whose spine is the tip's path on screen, swelling
   * toward the hilt). `scale` sizes it.
   */
  private layStroke(
    serial: number,
    side: 1 | -1,
    dir: (t: number) => V,
    t0: number,
    t1: number,
    scale: number,
  ): Stroke | null {
    if (this.menu) return null;
    const s = this.strokes[this.next];
    this.next = (this.next + 1) % this.strokes.length;
    const P = FANG_PROFILE;
    const reach = P.reach * scale;
    for (let j = 0; j < N; j++) {
      const t = t0 + ((t1 - t0) * j) / (N - 1);
      const b = dir(t);
      fangHilt(side, b, _h);
      const tx = _h.x + b[0] * reach,
        ty = _h.y + b[1] * reach,
        tz = _h.z + b[2] * reach;
      _sx[j] = soft((Math.atan2(tx, -tz) / (Math.PI / 2)) * 1.15, 0.95);
      _sy[j] = soft((Math.atan2(ty, Math.hypot(tx, tz)) / (Math.PI / 2)) * 1.3 + 0.1, 0.5);
      const hz = Math.min(-0.2, _h.z);
      _hx[j] = soft((Math.atan2(_h.x, -hz) / (Math.PI / 2)) * 1.15, 0.95);
      _hy[j] = soft((Math.atan2(_h.y, Math.hypot(_h.x, hz)) / (Math.PI / 2)) * 1.3 + 0.1, 0.5);
    }
    const W = 0.09 * scale * P.width * 2.2;
    for (let j = 0; j < N; j++) {
      const a0 = Math.max(0, j - 1),
        a1 = Math.min(N - 1, j + 1);
      let tx = _sx[a1] - _sx[a0],
        ty = _sy[a1] - _sy[a0];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      let nx = -ty,
        ny = tx;
      if (nx * (_hx[j] - _sx[j]) + ny * (_hy[j] - _sy[j]) < 0) {
        nx = -nx;
        ny = -ny;
      }
      const u = j / (N - 1);
      const th = W * (0.15 + 0.85 * envelope(u, P));
      const k = j * 6;
      // inner edge (toward the hilt) first, then the cutting edge on the tip's path
      s.pos[k] = _sx[j] + nx * th;
      s.pos[k + 1] = _sy[j] + ny * th;
      s.pos[k + 2] = -1;
      s.pos[k + 3] = _sx[j];
      s.pos[k + 4] = _sy[j];
      s.pos[k + 5] = -1;
    }
    const attr = s.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    s.mesh.geometry.computeBoundingSphere();
    s.serial = serial;
    s.t0 = t0;
    s.dur = t1 - t0;
    s.life = 0;
    s.linger = FANG_LINGER;
    s.mat.uniforms.uAge.value = 1;
    s.mat.uniforms.uStreak.value = FANG_PROFILE.streak;
    s.live = true;
    s.mesh.visible = true;
    s.mat.uniforms.uHead.value = 0;
    s.mat.uniforms.uFade.value = 1;
    return s;
  }

  /** A straight stroke on the view plane (the X mark), revealed over `X_DRAW` seconds after `delay`. */
  private layLine(x0: number, y0: number, x1: number, y1: number, delay: number): Stroke | null {
    if (this.menu) return null;
    const s = this.strokes[this.next];
    this.next = (this.next + 1) % this.strokes.length;
    const P = FANG_PROFILE;
    const W = 0.1;
    let nx = -(y1 - y0),
      ny = x1 - x0;
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    for (let j = 0; j < N; j++) {
      const u = j / (N - 1);
      const x = x0 + (x1 - x0) * u,
        y = y0 + (y1 - y0) * u;
      const th = W * (0.15 + 0.85 * envelope(u, P));
      const k = j * 6;
      s.pos[k] = x + nx * th;
      s.pos[k + 1] = y + ny * th;
      s.pos[k + 2] = -1;
      s.pos[k + 3] = x;
      s.pos[k + 4] = y;
      s.pos[k + 5] = -1;
    }
    (s.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    s.mesh.geometry.computeBoundingSphere();
    s.serial = -1;
    s.t0 = 0;
    s.dur = X_DRAW;
    s.life = -delay;
    s.linger = 0.3;
    // the X is held whole while it lingers (a cut's trail thins away behind the blade)
    s.mat.uniforms.uAge.value = 0.2;
    s.mat.uniforms.uStreak.value = 0.15;
    s.live = true;
    s.mesh.visible = true;
    s.mat.uniforms.uHead.value = 0;
    s.mat.uniforms.uFade.value = 1;
    return s;
  }

  /** The run's ink colour (the universe's look). */
  setInk(hex: number) {
    this.ink.set(hex);
  }

  dispose() {
    this.clear();
    for (const s of this.strokes) {
      s.mesh.geometry.dispose();
      s.mat.dispose();
    }
    this.auras[0].dispose();
    this.auras[1].dispose();
    this.group.removeFromParent();
  }
}

const _hit = {} as PresentationEvents['hit'];
