/**
 * Combat effects layer entry point (owner: VFX & comic). Subscribes to the presentation bus and
 * turns its events into everything the fight looks like beyond the meshes:
 *
 *   slash      the stroke for the attack (fx/SlashFx + slashProfiles), the form's trail along it,
 *              a kick of the camera along the cut, and, if it meets nothing, sometimes a word
 *   hit        the blow by target and material (fx/ImpactFx), the form's burst (fx/FormFx), the
 *              camera's answer (fx/feel) and the slash lettering laid along the cut
 *   destroy    dust, chips, shockwaves, the explosion of an explosive group; cascades are budgeted
 *   collapse   the cloud a falling piece of the level raises
 *   power      the moment a power-up is caught, in its sword form's own terms
 *   swordForm  a flourish along the blade as it takes or loses a form
 *   comic      a finished cascade leaves one cloud to settle
 *
 * and, every frame, the blade's aura (fx/BladeAura) with the particles it sheds.
 *
 * Heavy and special attacks are stronger than light ones in every channel at once: a bigger stroke
 * with echoes, a wider and hotter trail, a harder kick, a held beat on the connect, a colour
 * fringe on specials, larger lettering. Nothing shakes constantly; every impulse is single and
 * the comfort settings scale or remove it. Everything here expires on its own and `clear()` drops
 * it at once.
 */
import * as THREE from 'three';
import type { ComicDirector } from '../comic/ComicDirector';
import { ComicLayer, type LetterPlace } from '../comic/ComicLayer';
import type { SlashLetter } from '../comic/slashWords';
import {
  POWER_FORM,
  type PresentationCtx,
  type PresentationEvents,
  type PresentationModule,
  type Strength,
  type SwordForm,
} from '../core/presentation';
import { POWERS } from '../evolution/powerups';
import type { Simulation } from '../gameplay/Simulation';
import { bladeDir, SLASHES, SwordPhase, windupOf, type AttackPose } from '../gameplay/Sword';
import { BladeAura } from './BladeAura';
import { effectLook, trailLook, type TrailLook } from './cosmetics';
import { bladeLines, makeBladeLines } from './blade';
import { feelWeight, hitFeel, swingFeel, type Feel } from './feel';
import { FormFx } from './FormFx';
import { paletteOf, type FormName, type FormPalette } from './forms';
import { Sprite } from './Fx';
import type { FxKit } from './FxKit';
import { ImpactFx, type Detail } from './ImpactFx';
import { CoreFx } from './CoreFx'; // ch1-polish:
import { HazardFx } from './HazardFx'; // ch1-polish:
import { FangsFx } from './FangsFx';
import { CasterFx } from './CasterFx';
import { BreakerFx } from './BreakerFx'; // chapter 3 (emberlock)
import { swingHilt } from './SlashFx';

/** What the effects layer needs beyond the presentation context. */
export interface CombatFxDeps {
  kit: FxKit;
  /** The comic director of the loaded course (slash lettering shares its governance). */
  director: () => ComicDirector | null;
}

/** What the layer did lately (tests and captures). */
export interface CombatFxDebug {
  swings: number;
  hits: number;
  destroys: number;
  /** Detail given to the last break, and how many breaks got each level. */
  lastDetail: Detail;
  details: Record<Detail, number>;
  /** The camera response to the last swing and the last blow, as one weight each. */
  swingWeight: number;
  hitWeight: number;
  lastFeel: Feel | null;
  /** Slash words shown, newest last. */
  letters: { word: string; tier: number; form: string; kind: string; treatment: string }[];
  /** Words the director let through that the layer could not show (lettering off, a callout up). */
  lettersDropped: number;
  aura: string;
  auraStrength: number;
  strokes: { serial: number; echo: boolean; form: number }[];
  sprites: number;
  form: SwordForm;
}

const UP = new THREE.Vector3(0, 1, 0);
const _bd: [number, number, number] = [0, 0, 0];
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _blade = makeBladeLines();
const _vel = new THREE.Vector3();
const _feet = new THREE.Vector3();
const _col = new THREE.Color();
/** A hit event with its strength corrected (see the hit handler). */
const _hit = {} as PresentationEvents['hit'];

/** Steps of form trail laid along one swing, by strength. */
const TRAIL_STEPS = [0, 4, 6, 8];
/** Seconds between particles shed by the aura. */
const SHED_EVERY = 0.07;
/** Seconds between a Forward Wave's trail marks. */
const WAVE_EVERY = 0.045;

export function attachCombatFx(ctx: PresentationCtx, deps?: CombatFxDeps): PresentationModule {
  // without the kit (a headless test, or another layer's worktree) the layer has nothing to draw with
  if (!deps) return {};
  const kit = deps.kit;
  const forms = new FormFx(kit);
  const impact = new ImpactFx(kit);
  const aura = new BladeAura();
  ctx.viewScene.add(aura.mesh);
  // fangs: the Twin Fangs' trails, X-cut, hits, glances, sounds and power aura (fx/FangsFx.ts)
  const fangs = new FangsFx(ctx, kit, impact, deps.director);
  // chapter 2 (maren): the Arc Caster's bolts and arcs (fx/CasterFx.ts)
  const caster = new CasterFx(ctx);
  // chapter 3 (emberlock): the Breaker's swings, slams and uppercuts (fx/BreakerFx.ts)
  const breaker = new BreakerFx(ctx);
  // ch1-polish: campaign hazards drawn as cel effects (fx/HazardFx.ts) and a defended target's view
  // and sounds (fx/CoreFx.ts)
  const hazards = new HazardFx(kit, ctx.scene);
  const cores = new CoreFx(kit, ctx.scene, ctx.eye);

  let sim: Simulation | null = null;
  let menu = false;
  let now = 0;
  let shedT = 0;
  let lastTrail: TrailLook | null = null;
  let waveT = 0;
  let waveN = 0;
  let bodyFeltAt = -9;
  /** The swing in progress: followed frame by frame so the trail, the kick and the word land on time. */
  const swing = {
    live: false,
    serial: -1,
    pose: null as AttackPose | null,
    strength: 1 as Strength,
    form: 'base' as SwordForm,
    t: 0,
    windup: 0,
    dur: 0.1,
    reach: 1.9,
    steps: 0,
    done: 0,
    kicked: false,
    ended: false,
    /** The cut's direction on screen (unit, +x right, +y up). */
    dx: 1,
    dy: 0,
  };
  /**
   * What the blade has done on the swing in hand, by the sword's own serial (a Blade Burst cuts as
   * the swing starts, before its slash event arrives): one camera answer and one word per swing.
   */
  const blow = { serial: -1, felt: false, lettered: false };
  const dbg: CombatFxDebug = {
    swings: 0,
    hits: 0,
    destroys: 0,
    lastDetail: 'none',
    details: { full: 0, medium: 0, cheap: 0, none: 0 },
    swingWeight: 0,
    hitWeight: 0,
    lastFeel: null,
    letters: [],
    lettersDropped: 0,
    aura: '',
    auraStrength: 0,
    strokes: [],
    sprites: 0,
    form: 'base',
  };

  const palette = (form: SwordForm): FormPalette => paletteOf(form, ctx.accent);

  /** Apply a camera response: kicks through CameraFx, the fringe through the screen effect. */
  const feel = (f: Feel) => {
    const cam = ctx.cameraFx;
    if (f.dutch) cam.kick('dutch', f.dutch);
    if (f.nod) cam.kick('nod', f.nod);
    if (f.fov) cam.kick('fov', f.fov);
    if (f.lurch) cam.kick('lurch', f.lurch);
    if (f.shake) cam.shake(f.shake);
    if (f.stop || f.frame) cam.beat({ stop: f.stop, frame: f.frame });
    const m = ctx.motion();
    if (f.fringe && m.screenFx) kit.post.fringePulse(f.fringe * Math.min(1, m.intensity));
    dbg.lastFeel = f;
  };

  /** World point on the blade tip's path, `u` (0..1) through the cutting window. */
  const pathPoint = (u: number, out: THREE.Vector3) => {
    const pose = swing.pose!;
    bladeDir(pose, swing.windup + swing.dur * u, _bd);
    swingHilt(_bd, out);
    out.x += _bd[0] * swing.reach;
    out.y += _bd[1] * swing.reach;
    out.z += _bd[2] * swing.reach - 0.9;
    return out.applyMatrix4(ctx.camera.matrixWorld);
  };

  /** A slash word, if the shared governance lets it through and the layer can show it. */
  const letter = (
    kind: 'swing' | 'hit',
    strength: Strength,
    form: SwordForm,
    place: LetterPlace,
    what?: { mat: PresentationEvents['hit']['mat']; role: PresentationEvents['hit']['role'] },
  ) => {
    const d = deps.director();
    const layer = ComicLayer.current;
    if (!d || !layer || menu) return;
    const l: SlashLetter | null = d.slashWord({ kind, strength, form, mat: what?.mat, role: what?.role });
    if (!l) return;
    if (!layer.slash(l, place)) {
      dbg.lettersDropped++;
      return;
    }
    dbg.letters.push({ word: l.word, tier: l.tier, form: l.form, kind: l.kind, treatment: l.treatment });
    if (dbg.letters.length > 24) dbg.letters.shift();
  };

  // ===== the bus =========================================================================================
  ctx.bus.on('slash', (e) => {
    dbg.swings++;
    const pal = palette(e.form);
    kit.slash.setAccent(ctx.accent);
    kit.slash.spawn({
      pose: e.pose,
      serial: e.serial,
      strength: e.strength,
      form: e.form,
      reach: e.reach,
      colors: e.form === 'base' ? null : pal.hex,
    });
    const s = SLASHES[e.pose.kind];
    swing.live = true;
    swing.serial = e.serial;
    swing.pose = e.pose;
    swing.strength = e.strength;
    swing.form = e.form;
    // (the event arrives as the cutting window opens)
    swing.windup = windupOf(e.pose);
    swing.t = swing.windup;
    swing.dur = s.active;
    // the trail is laid as far out as the blade cuts (the Lightning special is the long Energy Blade)
    swing.reach = 1.5 + (e.strength === 3 && e.form === 'lightning' ? e.reach * 0.75 : 0.4);
    swing.steps = TRAIL_STEPS[e.strength];
    swing.done = 0;
    swing.kicked = swing.ended = false;
    // the cut's direction on screen, from where the blade's tip starts and ends its cut
    bladeDir(e.pose, swing.windup, _bd);
    const ax = _bd[0],
      ay = _bd[1];
    bladeDir(e.pose, swing.windup + swing.dur, _bd);
    const dx = _bd[0] - ax,
      dy = _bd[1] - ay;
    const l = Math.hypot(dx, dy) || 1;
    swing.dx = dx / l;
    swing.dy = dy / l;
  });

  ctx.bus.on('hit', (e) => {
    dbg.hits++;
    const pal = palette(e.form);
    // fangs: a cut made with the Fangs in hand is theirs to show (lighter than a sword's)
    if (fangs.takeHit(e, pal)) return;
    if (e.by !== 'sword') {
      impact.hit(e, pal, ctx.accent);
      // (smashes come in runs: the view answers at most a few times a second)
      if (e.by === 'body' && now - bodyFeltAt > 0.25) {
        bodyFeltAt = now;
        feel(hitFeel({ strength: 1, role: e.role, by: 'body', power: e.power, dx: 0, dy: 0 }));
      }
      return;
    }
    // any cut while a sword power-up runs is a special (the event's own strength can lag a swing
    // behind for cuts that land as the swing starts)
    const strength: Strength = special() ? 3 : e.strength;
    impact.hit(Object.assign(_hit, e, { strength }), pal, ctx.accent);
    if (e.form !== 'base') forms.hit(e.form, e.at, e.along, strength);
    // the cut on screen: the blade's travel as the camera sees it
    const m = ctx.camera.matrixWorld;
    _a.setFromMatrixColumn(m, 0);
    _b.setFromMatrixColumn(m, 1);
    const dx = e.along.dot(_a),
      dy = e.along.dot(_b);
    const l = Math.hypot(dx, dy) || 1;
    const serial = sim?.sword.serial ?? swing.serial;
    if (serial !== blow.serial) {
      blow.serial = serial;
      blow.felt = blow.lettered = false;
    }
    // one answer from the camera and one word per swing, however many things the blade passes through
    if (!blow.felt) {
      blow.felt = true;
      const f = hitFeel({ strength, role: e.role, by: 'sword', power: e.power, dx: dx / l, dy: dy / l });
      dbg.hitWeight = feelWeight(f);
      feel(f);
    }
    if (!blow.lettered) {
      blow.lettered = true;
      // the layer keeps it off the crosshair and the HUD
      letter(
        'hit',
        strength,
        e.form,
        {
          anchor: [e.at.x, e.at.y, e.at.z],
          screen: [dx >= 0 ? 0.64 : 0.36, 0.4],
          angle: Math.atan2(dy, dx),
          // off the end of the cut, the way the blade went, and a little above the blow
          offset: [(dx / l) * 0.2, -(dy / l) * 0.2 - 0.09],
        },
        e,
      );
    }
  });

  ctx.bus.on('destroy', (e) => {
    dbg.destroys++;
    const pal = palette(e.form);
    const detail = impact.destroy(e, pal, ctx.accent);
    dbg.lastDetail = detail;
    dbg.details[detail]++;
    if (detail !== 'full') return;
    // the biggest breaks get a held beat, and the largest a print frame
    const big = e.kind === 'wall' || e.kind === 'pillar';
    if (e.role === 'structure' && (big || e.kind === 'container' || e.kind === 'column') && e.dist < 30) {
      ctx.cameraFx.beat({
        stop: e.kind === 'wall' ? 0.075 : 0.055,
        frame: big ? (e.kind === 'wall' ? 0.9 : 0.6) : 0,
      });
      ctx.cameraFx.shake(Math.max(0, (big ? 0.34 : 0.2) - e.dist * 0.012));
    }
    if (ImpactFx.explosive(e)) {
      // an explosion shakes by how close it is, once
      const k = Math.max(0, 1 - e.dist / 28);
      ctx.cameraFx.shake(0.5 * k);
      ctx.cameraFx.kick('fov', 40 * k);
      if (ctx.motion().screenFx) kit.post.flash = Math.max(kit.post.flash, 0.3 * k);
    }
  });

  ctx.bus.on('collapse', (e) => impact.collapse(e));

  ctx.bus.on('power', (e) => {
    const form = POWER_FORM[e.kind] as FormName | undefined;
    const m = ctx.motion();
    if (m.screenFx) kit.post.flash = Math.max(kit.post.flash, 0.4);
    ctx.cameraFx.shake(0.25);
    if (!e.extended) ctx.cameraFx.beat({ stop: 0.05, frame: 0.55 });
    feetOf(_feet);
    if (form) {
      // the way the runner faces, flat
      _dir.setFromMatrixColumn(ctx.camera.matrixWorld, 2).negate();
      _dir.y = 0;
      if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, -1);
      forms.pickup(form, _feet, _dir.normalize());
      return;
    }
    // any other power-up: it catches in its own colour, a ring of flame round you and a hexagon on the floor
    const col = _col.set(POWERS[e.kind].color);
    kit.glints(e.at, kit.count(14), 5, 0.5, col, 1);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + 0.35;
      _c.set(_feet.x + Math.cos(a) * 2.6, _feet.y + 0.3, _feet.z + Math.sin(a) * 2.6);
      kit.flames(_c, UP, 1, 5.5, 0.6, col, 0.25);
    }
    _c.set(e.at.x, _feet.y + 0.04, e.at.z);
    kit.stickers.spawn(_c, col, { sprite: Sprite.hex, size: 1.4, grow: 4.2, life: 0.6, normal: UP });
    kit.stickers.spawn(_c, col, {
      sprite: Sprite.hex,
      size: 0.8,
      grow: 3,
      life: 0.42,
      normal: UP,
      rot: 0.52,
    });
  });

  ctx.bus.on('swordForm', (e) => {
    dbg.form = e.to;
    if (!sim || menu) return;
    if (!bladeLines(ctx.character, sim.sword, ctx.camera, _blade)) return;
    runnerVel(_vel);
    forms.flourish(
      e.from === 'base' ? null : e.from,
      e.to === 'base' ? null : e.to,
      _blade.base,
      _blade.tip,
      _vel,
    );
    // the blade takes a form with a small breath of the lens; losing one is quiet
    if (e.to !== 'base' && e.cause !== 'equip') ctx.cameraFx.kick('fov', 14);
  });

  ctx.bus.on('comic', (ev) => {
    // a finished cascade leaves one cloud over where it came down (the pieces themselves were cheap)
    if (ev.category !== 'cascade' || !ev.anchor) return;
    _c.set(ev.anchor[0], ev.anchor[1], ev.anchor[2]);
    impact.collapse({ kind: 'collapse', at: _c, dist: kit.eyeDist(_c) });
  });

  kit.menuBreak = (info) => impact.menuBreak(info, ctx.accent);
  kit.debug = () => {
    dbg.strokes = kit.slash.debugLive();
    dbg.sprites = kit.stickers.liveCount;
    return Object.assign(dbg, { fangs: fangs.dbg, hazards: hazards.dbg, cores: cores.dbg }); // fangs: ch1-polish:
  };

  // ===== helpers that read the simulation (presentation only) ================================================
  /** A sword power-up is running: every cut is a special. */
  function special() {
    const pw = sim?.evo?.power;
    return !!pw && (pw.blade > 0 || pw.wave > 0 || pw.burst > 0);
  }
  function runnerVel(out: THREE.Vector3) {
    const v = sim?.player.vel;
    return v ? out.set(v.x, v.y, v.z) : out.set(0, 0, 0);
  }
  function feetOf(out: THREE.Vector3) {
    const p = sim?.player.pos;
    return p ? out.set(p.x, p.y, p.z) : out.copy(ctx.eye).addScaledVector(UP, -1.6);
  }

  /** Follow the swing in progress: the kick as the cut opens, the trail as the blade passes, a word if it meets nothing. */
  function followSwing(dt: number) {
    if (!swing.live || !swing.pose) return;
    const sw = sim?.sword;
    // the sword's own clock while this swing is the one in hand; our own once it has moved on
    if (sw && sw.serial === swing.serial && sw.phase === SwordPhase.Attack) swing.t = sw.t;
    else swing.t += dt;
    const p = (swing.t - swing.windup) / swing.dur;
    if (p < 0) return;
    if (!swing.kicked) {
      swing.kicked = true;
      const f = swingFeel(swing.strength, swing.dx, swing.dy);
      dbg.swingWeight = feelWeight(f);
      feel(f);
    }
    const pal = palette(swing.form);
    while (swing.done < swing.steps && p >= (swing.done + 0.5) / swing.steps) {
      const i = swing.done++;
      const u = (i + 0.5) / swing.steps;
      pathPoint(u, _a);
      pathPoint(Math.min(1, u + 0.08), _dir).sub(_a);
      if (_dir.lengthSq() < 1e-8) continue;
      _dir.normalize();
      forms.trail(swing.form, pal, _a, _dir, swing.strength, i, i === swing.steps - 1);
    }
    if (p >= 1 && !swing.ended) {
      swing.ended = true;
      if (blow.serial !== swing.serial) {
        // the blade met nothing: a word for the swing itself, now and then
        blow.serial = swing.serial;
        blow.felt = false;
        blow.lettered = true;
        // where the stroke ran out, on the side the blade was travelling to
        pathPoint(0.8, _a).project(ctx.camera);
        const x = Math.min(0.86, Math.max(0.14, 0.5 + _a.x * 0.5));
        const y = Math.min(0.72, Math.max(0.26, 0.5 - _a.y * 0.5));
        letter('swing', swing.strength, swing.form, {
          anchor: null,
          screen: [x, y],
          angle: Math.atan2(swing.dy, swing.dx),
        });
      }
    }
    if (p > 2.2) swing.live = false;
  }

  return {
    level(s, data, isMenu) {
      sim = s;
      menu = isMenu;
      swing.live = false;
      impact.clear();
      fangs.level(s, isMenu); // fangs:
      caster.level(s, isMenu); // chapter 2 (maren)
      breaker.level(s, isMenu); // chapter 3 (emberlock)
      hazards.level(s, data, isMenu); // ch1-polish:
      cores.level(s, data, isMenu); // ch1-polish:
    },
    clear() {
      sim = null;
      swing.live = false;
      fangs.clear(); // fangs:
      caster.clear(); // chapter 2 (maren)
      breaker.clear(); // chapter 3 (emberlock)
      hazards.clear(); // ch1-polish:
      cores.clear(); // ch1-polish:
      aura.clear();
      impact.clear();
      kit.clear();
      ComicLayer.current?.clear();
    },
    frame(dt, time) {
      now += dt;
      impact.now = now;
      followSwing(dt);
      fangs.frame(dt, time); // fangs:
      caster.frame(dt); // chapter 2 (maren)
      breaker.frame(); // chapter 3 (emberlock)
      hazards.frame(dt); // ch1-polish:
      cores.frame(dt); // ch1-polish:
      // ----- the blade's aura -----
      const form = menu ? 'base' : ctx.form();
      // progression: in its own form the weapon may wear a shop effect (gentler than a form's aura)
      const worn = !menu && form === 'base' ? effectLook(ctx.cosmetic?.()?.effect) : null;
      const has =
        !menu &&
        !!sim &&
        (form !== 'base' || !!worn) &&
        bladeLines(ctx.character, sim.sword, ctx.camera, _blade);
      const swinging = swing.live && swing.t >= swing.windup && swing.t <= swing.windup + swing.dur;
      const m = ctx.motion();
      // the aura settles in with the blade's transformation when the character layer reports one
      const settle = ctx.character ? 0.35 + 0.65 * ctx.character.transformT : 1;
      if (worn)
        aura.update(
          dt,
          time,
          'cosmetic:' + ctx.cosmetic!()!.effect,
          worn.palette,
          has,
          _blade.viewBase,
          _blade.viewTip,
          worn.amount * (m.screenFx ? 1 : 0.85),
          swinging,
          worn.style,
        );
      else
        aura.update(
          dt,
          time,
          form,
          form === 'base' ? null : palette(form),
          has,
          _blade.viewBase,
          _blade.viewTip,
          settle * (m.screenFx ? 1 : 0.85),
          swinging,
        );
      // trail: a shop trail colours the plain blade's strokes (a form's own trail still wins)
      const trail = trailLook(ctx.cosmetic?.()?.trail);
      if (trail !== lastTrail) {
        lastTrail = trail;
        kit.slash.setCosmetic(trail);
      }
      if (has && !worn && dt > 0) {
        shedT += dt * Math.min(1.5, Math.max(0.35, kit.scale)) * (swinging ? 2.2 : 1);
        if (shedT >= SHED_EVERY) {
          shedT = Math.min(shedT - SHED_EVERY, SHED_EVERY);
          runnerVel(_vel);
          forms.shed(form as FormName, _blade.base, _blade.tip, _vel, swinging);
        }
      }
      // ----- a Forward Wave in flight drags a rift behind it -----
      const waves = sim?.evo?.waves;
      if (waves && waves.length && !menu && dt > 0) {
        waveT += dt;
        if (waveT > WAVE_EVERY) {
          waveT = 0;
          waveN++;
          for (const w of waves) {
            _a.set(w.x, w.y - 0.2, w.z);
            _b.set(-w.dx, 0.2, -w.dz);
            forms.wave(_a, _b, waveN);
          }
        }
      }
      dbg.aura = aura.shown;
      dbg.auraStrength = aura.strength;
    },
    dispose() {
      aura.dispose();
      fangs.dispose(); // fangs:
      caster.dispose(); // chapter 2 (maren)
      breaker.dispose(); // chapter 3 (emberlock)
    },
  };
}
