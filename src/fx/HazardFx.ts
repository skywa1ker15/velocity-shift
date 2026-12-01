/**
 * Hazard effects (owner: Chapter 1 combat polish): the campaign zones' steam, blasts, vents, water
 * surges, sparking panels and shafts of light, drawn as cel effects in the game's style instead of
 * the flat boxes and rods the level kit leaves for them (fx/hazardKinds.ts says which pieces).
 *
 *   steam / vents   a column of cel steam clouds that boils up through the grate while its mover
 *                   stands up, thins as it sinks, and a puff ring at the grate when it first goes
 *   blast           the drum going up: flash, fireball, tongues of flame, a ground ring, embers and
 *                   a column of dark smoke that hangs a moment (once per firing)
 *   surge           a curling crest of water with a foam lip (an inked, two-tone sheet) that swells
 *                   at the sluice mouth while it warns and sweeps across with spray behind it
 *   sparking panel  while it rises: embers at its seams; while live: small arcs that jump across the
 *                   plate, sparks thrown off its edges (each a short-lived drawn spark, never a strobe)
 *   light shaft     a soft beam: bright at the grate, fading toward the floor and toward its edges
 *
 * Reads the simulation only (entity positions and states); never changes it. Courses have no
 * campaign block: nothing is built for them and frame() returns at once. Counts follow the effects
 * kit's density; the sprites come from its shared pool; the meshes are a handful per zone and are
 * disposed when the level goes.
 */
import * as THREE from 'three';
import type { Entity, Mover } from '../entities/Entities';
import type { Simulation } from '../gameplay/Simulation';
import type { LevelData, MoverDef } from '../levels/types';
import { TickAlpha } from '../character/enemies/tickAlpha';
import { Sprite } from './Fx';
import type { FxKit } from './FxKit';
import { hazardFxOf, lightShafts, type LightShaft } from './hazardKinds';

const STEAM = new THREE.Color(0xeef6f7);
const STEAM_SHADE = new THREE.Color(0xb9cbd0);
const FIRE = new THREE.Color(0xff8a2a);
const FIRE_HOT = new THREE.Color(0xffe07a);
const SMOKE = new THREE.Color(0x4a403c);
const ZAP_HOT = new THREE.Color(0xfff0a8);
// (a deep electric blue reads on the copper plate where a pale one is lost)
const ZAP_ARC = new THREE.Color(0x3d8bff);
const EMBER = new THREE.Color(0xffa24a);
const FOAM = new THREE.Color(0xf4fcff);
const WATER_DEEP = new THREE.Color(0x1c7f8c);
const WATER = new THREE.Color(0x4cc6cc);
const SUN = new THREE.Color(0xfff0c8);

const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();

/** A column (steam grate, vent corner, blast drum) and its state. */
interface Column {
  kind: 'steam' | 'blast';
  e: Mover;
  x: number;
  z: number;
  /** The grate's height (where the column's foot stands when it is up), and its footprint. */
  y: number;
  w: number;
  d: number;
  h: number;
  y0: number;
  y1: number;
  emit: number;
  /** It has gone up since it was last down (one ring, one blast per firing). */
  fired: boolean;
  smokeT: number;
}

interface Panel {
  e: Entity;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  top: number;
  bottom: number;
  zapT: number;
  emberT: number;
  n: number;
  // chapter 2 (maren): a lightning rod: its tip's height (the strike comes down from the sky to it)
  rod?: number;
}

interface Wave {
  e: Mover;
  mesh: THREE.Group;
  dirX: number;
  dirZ: number;
  width: number;
  sprayT: number;
  sweeping: boolean;
}

export class HazardFx {
  private sim: Simulation | null = null;
  private columns: Column[] = [];
  private panels: Panel[] = [];
  private waves: Wave[] = [];
  private beams: THREE.Mesh[] = [];
  private readonly group = new THREE.Group();
  private readonly owned: { dispose(): void }[] = [];
  private readonly alpha = new TickAlpha();
  private waveGeo: THREE.BufferGeometry | null = null;
  private waveInk: THREE.BufferGeometry | null = null;
  private waveMat: THREE.Material | null = null;
  private inkMat: THREE.LineBasicMaterial | null = null;
  private beamMat: THREE.ShaderMaterial | null = null;
  /** Tests and captures: what it is drawing. */
  readonly dbg = { columns: 0, panels: 0, waves: 0, beams: 0, steam: 0, blasts: 0, zaps: 0, spray: 0 };

  constructor(
    private readonly kit: FxKit,
    scene: THREE.Scene,
  ) {
    this.group.name = 'hazard-fx';
    scene.add(this.group);
  }

  level(sim: Simulation, data: LevelData, menu: boolean) {
    this.clear();
    if (menu || !data.campaign) return;
    this.sim = sim;
    this.alpha.reset();
    const sparkIds = new Map((data.campaign.sparks ?? []).map((s) => [s.entity, s]));
    for (const e of sim.entities) {
      if (e.def.type !== 'mover') continue;
      const d = e.def as MoverDef;
      const spark = d.id ? sparkIds.get(d.id) : undefined;
      if (spark) {
        let top = -Infinity,
          bottom = Infinity;
        for (const q of d.path) {
          top = Math.max(top, q[1]);
          bottom = Math.min(bottom, q[1]);
        }
        this.panels.push({
          e,
          x: spark.p[0],
          y: top + d.s[1] / 2,
          z: spark.p[2],
          w: spark.s[0],
          d: spark.s[2],
          top,
          bottom,
          zapT: 0,
          emberT: 0,
          n: 0,
          rod: spark.look === 'rod' ? (spark.top ?? spark.p[1] + 4) : undefined, // chapter 2 (maren)
        });
        continue;
      }
      const kind = hazardFxOf(data, d);
      if (!kind) continue;
      if (kind === 'surge') {
        this.waves.push(this.buildWave(e as Mover, d));
        continue;
      }
      const [a, b] = d.path;
      this.columns.push({
        kind,
        e: e as Mover,
        x: a[0],
        z: a[2],
        y: b[1] - d.s[1] / 2,
        w: d.s[0],
        d: d.s[2],
        h: d.s[1],
        y0: a[1],
        y1: b[1],
        emit: 0,
        fired: false,
        smokeT: 0,
      });
    }
    for (const s of lightShafts(data)) this.beams.push(this.buildBeam(s));
    this.dbg.columns = this.columns.length;
    this.dbg.panels = this.panels.length;
    this.dbg.waves = this.waves.length;
    this.dbg.beams = this.beams.length;
  }

  clear() {
    this.sim = null;
    this.columns.length = 0;
    this.panels.length = 0;
    this.waves.length = 0;
    this.beams.length = 0;
    this.group.clear();
    for (const o of this.owned) o.dispose();
    this.owned.length = 0;
    this.waveGeo = this.waveInk = null;
    this.waveMat = this.inkMat = this.beamMat = null;
    for (const k of Object.keys(this.dbg) as (keyof typeof this.dbg)[]) this.dbg[k] = 0;
  }

  frame(dt: number) {
    const sim = this.sim;
    if (!sim) return;
    const a = this.alpha.update(sim.time, sim.dt, dt);
    if (dt <= 0) {
      // paused: the meshes hold where they are; nothing new is thrown
      return;
    }
    for (const c of this.columns) this.column(c, dt);
    for (const p of this.panels) this.panel(p, dt);
    for (const w of this.waves) this.wave(w, a, dt);
  }

  // ----- columns: steam and blasts ---------------------------------------------------------------
  private column(c: Column, dt: number) {
    const e = c.e;
    const k = e.present && e.active ? (e.p.y - c.y0) / Math.max(0.01, c.y1 - c.y0) : 0;
    if (k <= 0.02) {
      c.fired = false;
      c.smokeT = 0;
      return;
    }
    const kit = this.kit;
    if (c.kind === 'blast') {
      if (!c.fired && k > 0.08) {
        c.fired = true;
        c.smokeT = 1.4;
        this.dbg.blasts++;
        _p.set(c.x, c.y + 0.9, c.z);
        kit.burst(_p, 4.2, FIRE, true);
        _d.set(0, 1, 0);
        kit.flames(_p, _d, 9, 7, 1.3, FIRE, 1.1);
        _p.y = c.y + 0.08;
        kit.shock(_p, 5.5, SMOKE, 2.4, 0.05);
        _p.y = c.y + 0.4;
        kit.puffs(_p, 8, 3.2, 1.3);
        kit.glints(_p, kit.some(8), 6, 0.35, FIRE_HOT, 1);
      }
      // the smoke it leaves: a dark column for a moment
      if (c.smokeT > 0) {
        c.smokeT -= dt;
        c.emit += dt * 14 * Math.min(1.2, kit.scale + 0.3);
        while (c.emit >= 1) {
          c.emit--;
          const r = kit.next(),
            r2 = kit.next();
          _p.set(c.x + (r - 0.5) * c.w * 0.8, c.y + 0.6 + r2 * 1.5, c.z + (r2 - 0.5) * c.d * 0.8);
          _v.set((r - 0.5) * 0.8, 2.4 + r2 * 1.2, (r2 - 0.5) * 0.8);
          kit.stickers.spawn(_p, SMOKE, {
            sprite: Sprite.settle,
            frames: 3,
            size: 1.1 + r * 0.7,
            grow: 2.2,
            life: 1.1 + r2 * 0.4,
            vel: _v,
            drag: 0.9,
            alpha: 0.8,
            rot: r * 6.28,
          });
        }
      }
      return;
    }
    // steam: a ring of puffs at the grate as it first blows, then the column while it stands up
    if (!c.fired && k > 0.15) {
      c.fired = true;
      _p.set(c.x, c.y + 0.1, c.z);
      kit.shock(_p, Math.max(c.w, c.d) * 1.3, STEAM_SHADE, 2, 0);
      kit.puffs(_p, 6, 2.6, Math.max(0.6, Math.min(c.w, c.d) * 0.55));
    }
    const area = Math.max(0.5, c.w * c.d);
    const rate = (6 + 5 * Math.sqrt(area)) * k * Math.min(1.25, kit.scale + 0.25);
    c.emit += dt * rate;
    const rise = c.h * 1.15;
    while (c.emit >= 1) {
      c.emit--;
      this.dbg.steam++;
      const r = kit.next(),
        r2 = kit.next(),
        r3 = kit.next();
      _p.set(c.x + (r - 0.5) * c.w * 0.75, c.y + 0.15 + r3 * 0.4, c.z + (r2 - 0.5) * c.d * 0.75);
      const life = 0.75 + r3 * 0.35;
      _v.set((r - 0.5) * 0.9, rise / life, (r2 - 0.5) * 0.9);
      kit.stickers.spawn(_p, r3 < 0.3 ? STEAM_SHADE : STEAM, {
        sprite: r3 < 0.55 ? Sprite.puff : Sprite.settle,
        frames: r3 < 0.55 ? 4 : 3,
        size: Math.max(0.55, Math.min(c.w, c.d) * 0.5) * (0.8 + r * 0.5),
        grow: 2.6,
        life,
        vel: _v,
        drag: 0.6,
        gravity: -0.4,
        alpha: 0.82,
        rot: r2 * 6.28,
        spin: (r - 0.5) * 1.2,
      });
    }
  }

  // ----- sparking panels -------------------------------------------------------------------------
  private panel(p: Panel, dt: number) {
    const e = p.e;
    if (!e.present) return;
    const kit = this.kit;
    const up = e.p.y;
    const live = up >= p.top - 0.004;
    const rising = !live && up > p.bottom + (p.top - p.bottom) * 0.35;
    const y = up + (p.y - p.top) + 0.02;
    // chapter 2 (maren): a lightning rod warns at its tip, then the strike comes down onto it
    if (p.rod !== undefined) {
      if (rising) {
        p.emberT -= dt;
        if (p.emberT <= 0) {
          p.emberT = 0.08;
          const r = kit.next();
          _p.set(p.x + (r - 0.5) * 0.3, p.rod + 0.1, p.z + (kit.next() - 0.5) * 0.3);
          _v.set((kit.next() - 0.5) * 0.4, 0.8 + r, (kit.next() - 0.5) * 0.4);
          kit.stickers.spawn(_p, ZAP_HOT, {
            sprite: Sprite.ember,
            size: 0.18,
            life: 0.4,
            vel: _v,
            drag: 1.5,
            gravity: -0.5,
          });
        }
        return;
      }
      if (live) {
        p.zapT -= dt;
        if (p.zapT > 0) return;
        p.zapT = 0.08;
        const n = p.n++;
        const r = kit.next();
        // the bolt: from high over the rod down to its tip (drawn, short-lived, never a strobe)
        if (n % 2 === 0) {
          _p.set(p.x, p.rod + 9, p.z);
          _d.set((r - 0.5) * 0.2, 1, 0).normalize();
          kit.stickers.spawn(_p, ZAP_ARC, {
            sprite: Sprite.bolt,
            frames: 3,
            size: 18,
            stretch: 1,
            life: 0.16,
            along: _d,
          });
        }
        // and the charge across the ground round its foot (the danger)
        _p.set(p.x + (r - 0.5) * p.w * 0.8, y, p.z + (kit.next() - 0.5) * p.d * 0.8);
        kit.stickers.spawn(_p, n % 2 ? ZAP_ARC : ZAP_HOT, {
          sprite: Sprite.zap,
          size: 0.7,
          grow: 1.3,
          life: 0.16,
          rot: r * 6.28,
        });
        if (n % 4 === 0) {
          _p.set(p.x, y, p.z);
          kit.stickers.spawn(_p, ZAP_ARC, {
            sprite: Sprite.halo,
            frames: 2,
            size: Math.max(p.w, p.d),
            grow: 1.2,
            life: 0.3,
            normal: UP,
            alpha: 0.7,
          });
        }
      }
      return;
    }
    if (rising) {
      // the warning: embers at its seams, a few at a time
      p.emberT -= dt;
      if (p.emberT <= 0) {
        p.emberT = 0.09;
        const r = kit.next(),
          side = (p.n++ & 3) as 0 | 1 | 2 | 3;
        this.edgePoint(p, side, r, y, _p);
        _v.set((kit.next() - 0.5) * 0.6, 1.2 + r, (kit.next() - 0.5) * 0.6);
        kit.stickers.spawn(_p, EMBER, {
          sprite: Sprite.ember,
          size: 0.16,
          life: 0.45,
          vel: _v,
          drag: 1.5,
          gravity: 1.5,
        });
      }
      return;
    }
    if (!live) return;
    p.zapT -= dt;
    if (p.zapT > 0) return;
    p.zapT = 0.07;
    this.dbg.zaps++;
    const n = p.n++;
    const r = kit.next(),
      r2 = kit.next();
    // an arc that jumps across the plate (a drawn bolt along +X, laid on the plate)
    _p.set(p.x + (r - 0.5) * p.w * 0.7, y, p.z + (r2 - 0.5) * p.d * 0.7);
    if (n % 2 === 0) {
      _d.set(Math.cos(r * 6.28), 0, Math.sin(r * 6.28));
      kit.stickers.spawn(_p, ZAP_ARC, {
        sprite: Sprite.bolt,
        frames: 3,
        size: Math.min(p.w, p.d) * 0.85,
        stretch: 1.4,
        life: 0.18,
        normal: UP,
        along: _d,
      });
    }
    kit.stickers.spawn(_p, n % 2 ? ZAP_ARC : ZAP_HOT, {
      sprite: Sprite.zap,
      size: 0.55 + r2 * 0.3,
      grow: 1.3,
      life: 0.14 + r * 0.08,
      rot: r2 * 6.28,
    });
    // the plate's glow while it is live: a flat ring of light under the arcs, now and then
    if (n % 5 === 0) {
      _p.set(p.x, y, p.z);
      kit.stickers.spawn(_p, ZAP_ARC, {
        sprite: Sprite.halo,
        frames: 2,
        size: Math.max(p.w, p.d) * 0.9,
        grow: 1.2,
        life: 0.3,
        normal: UP,
        alpha: 0.7,
      });
    }
    // and a spark or two thrown off an edge
    if (n % 2 === 0) {
      this.edgePoint(p, ((n >> 1) & 3) as 0 | 1 | 2 | 3, r2, y, _p);
      _v.set((r - 0.5) * 3, 2.2 + r2 * 2, (r2 - 0.5) * 3);
      kit.stickers.spawn(_p, ZAP_HOT, {
        sprite: Sprite.ember,
        size: 0.12,
        stretch: 2.2,
        life: 0.35,
        vel: _v,
        drag: 0.8,
        gravity: 9,
        rot: Math.atan2(_v.y, _v.x),
      });
    }
  }

  private edgePoint(p: Panel, side: 0 | 1 | 2 | 3, t: number, y: number, out: THREE.Vector3) {
    const hx = p.w / 2,
      hz = p.d / 2;
    const u = (t - 0.5) * 2;
    if (side === 0) out.set(p.x - hx, y, p.z + u * hz);
    else if (side === 1) out.set(p.x + hx, y, p.z + u * hz);
    else if (side === 2) out.set(p.x + u * hx, y, p.z - hz);
    else out.set(p.x + u * hx, y, p.z + hz);
  }

  // ----- surges: a crest of water ------------------------------------------------------------------
  private buildWave(e: Mover, d: MoverDef): Wave {
    const a = d.path[0],
      b = d.path[1] ?? a;
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const dirX = (b[0] - a[0]) / l,
      dirZ = (b[2] - a[2]) / l;
    // the box: thin along its travel, long across it
    const width = Math.abs(dirX) > Math.abs(dirZ) ? d.s[2] : d.s[0];
    if (!this.waveGeo) {
      this.waveGeo = crestGeometry();
      this.waveInk = crestInk();
      this.waveMat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      this.inkMat = new THREE.LineBasicMaterial({ color: 0x0b1418 });
      this.owned.push(this.waveGeo, this.waveInk!, this.waveMat, this.inkMat);
    }
    const g = new THREE.Group();
    const sheet = new THREE.Mesh(this.waveGeo, this.waveMat!);
    const ink = new THREE.LineSegments(this.waveInk!, this.inkMat!);
    g.add(sheet, ink);
    g.scale.set(1, 1, width);
    // local +X is its travel, local Z across it
    g.rotation.y = Math.atan2(-dirZ, dirX);
    g.visible = false;
    g.renderOrder = 2;
    this.group.add(g);
    return { e, mesh: g, dirX, dirZ, width, sprayT: 0, sweeping: false };
  }

  private wave(w: Wave, a: number, dt: number) {
    const e = w.e,
      g = w.mesh;
    if (!e.present) {
      g.visible = false;
      return;
    }
    const moving = e.moving;
    // (back at its sluice after a sweep: no in-between frame from the far end)
    const x = moving ? e.prevP.x + (e.p.x - e.prevP.x) * a : e.p.x;
    const z = moving ? e.prevP.z + (e.p.z - e.prevP.z) * a : e.p.z;
    const y = e.p.y - 0.5;
    g.position.set(x, y, z);
    const kit = this.kit;
    if (!moving) {
      // at rest it is a swell at the sluice mouth, rising while it warns
      const s = 0.15 + 0.55 * e.warn;
      g.visible = e.warn > 0.02;
      g.scale.set(0.45 + 0.4 * e.warn, s, w.width * 0.8);
      w.sweeping = false;
      if (e.warn > 0.2) {
        w.sprayT -= dt;
        if (w.sprayT <= 0) {
          w.sprayT = 0.12;
          const r = kit.next();
          _p.set(x, y + 0.5 * s, z + 0);
          _p.x += -w.dirZ * (r - 0.5) * w.width * 0.8;
          _p.z += w.dirX * (r - 0.5) * w.width * 0.8;
          _v.set(w.dirX * 1.2, 1.4, w.dirZ * 1.2);
          kit.stickers.spawn(_p, FOAM, {
            sprite: Sprite.puff,
            frames: 4,
            size: 0.5,
            grow: 1.6,
            life: 0.4,
            vel: _v,
            drag: 3,
            gravity: 3,
          });
        }
      }
      return;
    }
    if (!w.sweeping) {
      w.sweeping = true;
      // it bursts out of the sluice
      _p.set(x, y + 0.6, z);
      kit.puffs(_p, 5, 2.4, 0.8);
    }
    g.visible = true;
    g.scale.set(1, 1, w.width);
    // spray thrown up behind the lip as it goes
    w.sprayT -= dt;
    if (w.sprayT <= 0) {
      w.sprayT = 0.045 / Math.min(1.25, kit.scale + 0.25);
      this.dbg.spray++;
      const r = kit.next(),
        r2 = kit.next();
      const across = (r - 0.5) * w.width * 0.9;
      _p.set(x - w.dirZ * across + w.dirX * 0.3, y + 0.9 + r2 * 0.3, z + w.dirX * across + w.dirZ * 0.3);
      _v.set(w.dirX * (2 + r2 * 2), 1.5 + r * 1.5, w.dirZ * (2 + r2 * 2));
      kit.stickers.spawn(_p, r2 < 0.5 ? FOAM : WATER, {
        sprite: r2 < 0.5 ? Sprite.puff : Sprite.flake,
        frames: r2 < 0.5 ? 4 : 1,
        size: 0.35 + r * 0.35,
        grow: 1.5,
        life: 0.35 + r2 * 0.2,
        vel: _v,
        drag: 1.5,
        gravity: 7,
        rot: r * 6.28,
      });
    }
  }

  // ----- light shafts: soft beams ------------------------------------------------------------------
  private buildBeam(s: LightShaft): THREE.Mesh {
    if (!this.beamMat) {
      this.beamMat = beamMaterial();
      this.owned.push(this.beamMat);
    }
    const geo = beamGeometry(s);
    this.owned.push(geo);
    const m = new THREE.Mesh(geo, this.beamMat);
    m.renderOrder = 3;
    m.frustumCulled = true;
    this.group.add(m);
    return m;
  }
}

/**
 * A crest of water in its own frame (+X its travel, +Y up, Z across it, -0.5..0.5): a sheet that
 * climbs from a low back to a lip curling forward over its face, deep teal at the foot, lighter as
 * it climbs, white foam along the lip.
 */
function crestGeometry(): THREE.BufferGeometry {
  // the profile (x forward, y up), back to front over the top and down the face
  const prof: [number, number, number][] = [
    // x, y, foam 0..1
    [-1.5, 0.0, 0],
    [-1.0, 0.25, 0],
    [-0.55, 0.62, 0.1],
    [-0.15, 0.98, 0.3],
    [0.2, 1.18, 0.7],
    [0.5, 1.12, 1],
    [0.68, 0.92, 1],
    [0.6, 0.72, 0.85],
    [0.36, 0.62, 0.5],
    [0.3, 0.3, 0.2],
    [0.42, 0.0, 0],
  ];
  const SEG = 6;
  const pos: number[] = [],
    col: number[] = [],
    idx: number[] = [];
  const c = new THREE.Color();
  for (let j = 0; j <= SEG; j++) {
    const zz = j / SEG - 0.5;
    // the crest is a little lower and further back toward its ends (it is not a wall)
    const end = 1 - Math.pow(Math.abs(zz) * 2, 3) * 0.35;
    for (let i = 0; i < prof.length; i++) {
      const [x, y, foam] = prof[i];
      pos.push(x * (0.8 + 0.2 * end), y * end, zz);
      const k = Math.min(1, y / 1.1);
      c.copy(WATER_DEEP).lerp(WATER, k);
      c.lerp(FOAM, foam);
      col.push(c.r, c.g, c.b);
    }
  }
  const n = prof.length;
  for (let j = 0; j < SEG; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i,
        b = a + 1,
        d = a + n,
        e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** The crest's ink: the lip's curl and the top line, drawn across its width, and its two ends. */
function crestInk(): THREE.BufferGeometry {
  const pts: number[] = [];
  const line = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
    pts.push(x0, y0, z0, x1, y1, z1);
  const SEG = 6;
  for (let j = 0; j < SEG; j++) {
    const z0 = j / SEG - 0.5,
      z1 = (j + 1) / SEG - 0.5;
    const e0 = 1 - Math.pow(Math.abs(z0) * 2, 3) * 0.35,
      e1 = 1 - Math.pow(Math.abs(z1) * 2, 3) * 0.35;
    // the lip
    line(0.68 * (0.8 + 0.2 * e0), 0.92 * e0, z0, 0.68 * (0.8 + 0.2 * e1), 0.92 * e1, z1);
    line(0.6 * (0.8 + 0.2 * e0), 0.72 * e0, z0, 0.6 * (0.8 + 0.2 * e1), 0.72 * e1, z1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

/**
 * A soft beam from a grate to the floor: a slanting four-sided tube a little wider at its foot.
 * `v` runs 0 at the grate to 1 on the floor; `u` 0..1 round each face (its edges fade out).
 */
function beamGeometry(s: LightShaft): THREE.BufferGeometry {
  const h = s.top - s.bottom;
  const hx = s.w / 2,
    hz = s.d / 2;
  const spread = 1.35;
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  // the four faces, each a quad split in two along its length (so the fade along it is smooth)
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const ROWS = 4;
  for (let f = 0; f < 4; f++) {
    const [ax, az] = corners[f],
      [bx, bz] = corners[(f + 1) % 4];
    const base = pos.length / 3;
    for (let r = 0; r <= ROWS; r++) {
      const v = r / ROWS;
      const y = s.top - v * h;
      const k = 1 + (spread - 1) * v;
      const cx = s.x + (s.top - y) * s.lean;
      pos.push(cx + ax * hx * k, y, s.z + az * hz * k, cx + bx * hx * k, y, s.z + bz * hz * k);
      uv.push(0, v, 1, v);
    }
    for (let r = 0; r < ROWS; r++) {
      const a = base + r * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Additive light: strongest at the grate, gone at the floor, soft at every face's edges. */
function beamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: SUN.clone() }, strength: { value: 0.32 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform float strength;
      varying vec2 vUv;
      void main() {
        float along = pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.08, vUv.y + 0.02);
        float edge = smoothstep(0.0, 0.42, vUv.x) * smoothstep(0.0, 0.42, 1.0 - vUv.x);
        float a = along * edge * strength;
        gl_FragColor = vec4(color * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
