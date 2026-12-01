/**
 * Character layer entry point (owner: character & sword). `app/Game.ts` calls `attachCharacter`
 * once; everything the character and sword do beyond what Body already handles hangs off it:
 *
 *  - sword forms: the `swordForm` event starts the blade's transformation on the first-person
 *    sword (and on the menu runner's);
 *  - attack weight: the `slash` event tells the body how heavy the stroke is;
 *  - `ctx.character` (CharacterView): the form, the transformation's progress and the blade's
 *    line in world space, for the effects layer. This layer draws no particles, never shakes the
 *    camera and never stops time.
 *
 * The body and the runners are constructed by Game.ts; they register themselves in `hub.ts`, so
 * this module needs nothing from Game.ts beyond the context.
 *
 * fangs: in a campaign zone the level hook hands the body the zone's weapon rack, so the body
 * shows whichever weapon is in hand (weapons/WeaponView.ts); weapon power-ups tint the Fangs in
 * their colour (sword forms stay on the sword), and the full-figure runners mirror the weapon.
 *
 * Debug (tests and captures only): `window.__vsChar` shows a model in front of the camera and
 * reports triangle and draw-call counts. See `CharacterDebug`. `grant('fangs')` puts the Fangs on
 * the current campaign zone's rack (and in hand), for testing them in any campaign level.
 */
import * as THREE from 'three';
import type { CharacterView, PresentationCtx, PresentationModule, SwordForm } from '../core/presentation';
import type { EnemyKind, WeaponId } from '../campaign/contract';
import { Fight } from '../combat/Fight';
import type { FangsWeapon } from '../combat/weapons/fangs';
import { POWERS } from '../evolution/powerups';
import type { Simulation } from '../gameplay/Simulation';
import type { PowerKind } from '../levels/types';
import { createCharacterMaterial, PartBuilder } from '../render/ink';
import { buildFangs } from './FangsModel';
import { partGeometry } from '../render/convex';
import { buildGuardian, buildTarget, figureParts, type Figure } from './figures';
import { characterHub } from './hub';
import { Runner } from './Runner';
import { triangles } from './shapes';
import { SwordRig } from './SwordRig';

export interface CharacterDebug {
  /**
   * Put a model in front of the camera (it follows the camera until cleared).
   * `dist` metres ahead, `yaw` / `pitch` / `roll` turn it, `x` / `y` shift it, `scale` sizes it.
   */
  show(
    kind: 'sword' | 'runner' | 'guardian' | 'target' | 'fangs' | 'armoury',
    o?: {
      form?: SwordForm;
      dist?: number;
      yaw?: number;
      pitch?: number;
      roll?: number;
      x?: number;
      y?: number;
      scale?: number;
      /** runner: speed (m/s), vertical speed, sword phase / swing / kind (as Runner.setSword). */
      speed?: number;
      vy?: number;
      sword?: [number, number, number];
      /** runner: seconds of animation to run before it is held still. */
      warm?: number;
      /** sword: progress of a transformation from `from` to `form` to hold at (0..1). */
      from?: SwordForm;
      t?: number;
      /** A plain backdrop of this colour behind the model. */
      backdrop?: number;
      /** runner: show it as the best-run ghost. */
      ghost?: boolean;
      // fangs: the runner holding another weapon, and the Fangs' move: [move, hand, progress 0..1]
      weapon?: WeaponId;
      fangs?: ['idle' | 'cut' | 'flurry' | 'cross', 1 | -1, number];
    },
  ): boolean;
  // fangs:
  /** Put a built weapon on the current campaign zone's rack and take it in hand. */
  grant(id: WeaponId): boolean;
  /**
   * Tests and captures: stand one enemy at (x, y, z) in the current campaign zone, in a fight of its
   * own on a square floor round it, facing `yaw`. Returns its id (0: no combat layer).
   */
  spawn(kind: EnemyKind, x: number, y: number, z: number, yaw?: number, asleep?: boolean): number;
  /** The weapon the first-person body shows, and the Fangs' state as it acts them. */
  weapon(): {
    shown: WeaponId;
    rack: { current: WeaponId; pending: WeaponId | null; owned: WeaponId[] } | null;
    fangs: {
      phase: string;
      hand: number;
      t: number;
      serial: number;
      lines: number[][];
      tint: number | null;
    } | null;
  };
  clear(): void;
  /** Triangles and draw calls of the first-person rig, the runner and the figures, as built. */
  stats(): Record<string, { triangles: number; draws: number }>;
  /** The first-person sword's state. */
  sword(): { form: SwordForm; transformT: number; shown: boolean; base: number[]; tip: number[] } | null;
  /** Hide the first-person body (to photograph a showcased model on its own). */
  hideBody(hidden: boolean): void;
}

function count(root: THREE.Object3D) {
  let tris = 0,
    draws = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m.material as THREE.Material).colorWrite === false) return;
    tris += triangles(m.geometry);
    draws++;
  });
  return { triangles: tris, draws };
}

/** A figure (see figures.ts) as one inked mesh, for the showcase. */
function figureMesh(fig: Figure, mat: THREE.Material): THREE.Mesh {
  const b = new PartBuilder();
  for (const part of figureParts(fig)) b.add(partGeometry(part), null, part.color, part.opts);
  return new THREE.Mesh(b.build(0.012), mat);
}

export function attachCharacter(ctx: PresentationCtx): PresentationModule {
  const hub = characterHub;
  const view: CharacterView = {
    get swordForm() {
      return hub.body ? hub.body.swordForm : ctx.form();
    },
    get transformT() {
      return hub.body ? hub.body.transformT : 1;
    },
    bladeLine(base, tip) {
      return hub.body ? hub.body.bladeWorld(ctx.camera, base, tip) : false;
    },
    bladeLineView(base, tip) {
      return hub.body ? hub.body.bladeView(base, tip) : false;
    },
    get weapon() {
      return hub.body ? hub.body.weapon : 'edge';
    },
    weaponLineView(i, base, tip) {
      return hub.body ? hub.body.weaponLineView(i, base, tip) : false;
    },
  };
  let sim: Simulation | null = null;
  let finishKey = '';
  /** The colour of the weapon power-up running (the Fangs glow in it), or null. */
  const tintOf = (cause: string): number | null =>
    cause in POWERS && cause !== 'equip' && cause !== 'expire' ? POWERS[cause as PowerKind].color : null;
  ctx.character = view;

  const off = [
    ctx.bus.on('swordForm', (e) => {
      hub.body?.setSwordForm(e.to, true);
      hub.body?.setPowered(e.cause !== 'equip' && e.cause !== 'expire');
      // fangs: weapon power-ups apply to whatever is held: the Fangs take the power-up's colour
      hub.body?.fangsView.setTint(e.to === 'base' ? null : tintOf(e.cause));
      for (const r of hub.runners) r.setSwordForm(e.to, true);
    }),
    ctx.bus.on('slash', (e) => hub.body?.onSlash(e.serial, e.strength)),
  ];

  // ----- debug showcase ----------------------------------------------------------------------
  let shown: {
    root: THREE.Group;
    dispose(): void;
    dist: number;
    x: number;
    y: number;
    q: THREE.Quaternion;
  } | null = null;
  const _f = new THREE.Vector3();
  const _r = new THREE.Vector3();
  const _u = new THREE.Vector3();
  const place = () => {
    if (!shown) return;
    const cam = ctx.camera;
    cam.updateMatrixWorld();
    cam.matrixWorld.extractBasis(_r, _u, _f);
    shown.root.position
      .copy(cam.position)
      .addScaledVector(_f, -shown.dist)
      .addScaledVector(_r, shown.x)
      .addScaledVector(_u, shown.y);
    shown.root.quaternion.copy(cam.quaternion).multiply(shown.q);
  };
  const clearShown = () => {
    if (!shown) return;
    shown.root.removeFromParent();
    shown.dispose();
    shown = null;
  };
  const debug: CharacterDebug = {
    show(kind, o = {}) {
      clearShown();
      const root = new THREE.Group();
      let dispose: () => void;
      if (kind === 'sword') {
        const rig = new SwordRig({ ink: 0.0028 });
        rig.setAccent(ctx.accent.getHex());
        if (o.from && o.t !== undefined) {
          rig.setForm(o.from, false);
          rig.setForm(o.form ?? 'base', true);
          rig.update(o.t * 0.5);
        } else {
          rig.setForm(o.form ?? 'base', false);
          rig.update(0);
        }
        root.add(rig.group);
        dispose = () => rig.dispose();
      } else if (kind === 'fangs' || kind === 'armoury') {
        // the pair side by side (blades up, edges forward), and in the armoury the sword beside them
        const mat = createCharacterMaterial();
        mat.userData.accent.value.copy(ctx.accent);
        if (hub.body) {
          const p = hub.body.palette();
          mat.userData.trim.value.set(p.trim);
        }
        const geos = buildFangs(0.0028);
        geos.forEach((g, i) => {
          const m = new THREE.Mesh(g, mat);
          m.position.set(kind === 'armoury' ? 0.12 + i * 0.12 : i === 0 ? 0.06 : -0.06, 0, 0);
          if (kind === 'fangs') m.rotation.z = i === 0 ? -0.08 : 0.08;
          root.add(m);
        });
        let rig: SwordRig | null = null;
        if (kind === 'armoury') {
          rig = new SwordRig({ ink: 0.0028 });
          rig.setAccent(ctx.accent.getHex());
          rig.setForm('base', false);
          rig.update(0);
          rig.group.position.set(-0.14, -0.2, 0);
          root.add(rig.group);
        }
        dispose = () => {
          for (const g of geos) g.dispose();
          mat.dispose();
          rig?.dispose();
        };
      } else if (kind === 'runner') {
        const r = new Runner(!!o.ghost);
        hub.runners.delete(r);
        r.setAccent(ctx.accent.getHex());
        if (hub.body) r.setPalette(hub.body.palette());
        r.setSwordForm(o.form ?? 'base', false);
        if (o.weapon) r.setWeapon(o.weapon);
        if (o.fangs) r.setFangs({ move: o.fangs[0], hand: o.fangs[1], p: o.fangs[2] });
        if (o.sword) r.setSword(o.sword[0], o.sword[1], o.sword[2]);
        const n = Math.round((o.warm ?? 0.6) * 60);
        for (let i = 0; i < n; i++) r.update(1 / 60, o.speed ?? 0, o.vy ?? 0);
        root.add(r.group);
        dispose = () => r.dispose();
      } else {
        const mat = createCharacterMaterial();
        mat.userData.accent.value.copy(ctx.accent);
        const mesh = figureMesh(kind === 'guardian' ? buildGuardian() : buildTarget(), mat);
        root.add(mesh);
        dispose = () => {
          mesh.geometry.dispose();
          mat.dispose();
        };
      }
      root.scale.setScalar(o.scale ?? 1);
      if (o.backdrop !== undefined) {
        // a plain card behind the model (it follows the camera with it)
        const card = new THREE.Mesh(
          new THREE.PlaneGeometry(60, 60),
          new THREE.MeshBasicMaterial({ color: o.backdrop, fog: false }),
        );
        const q = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, 'YXZ'),
        );
        card.quaternion.copy(q).invert();
        card.position.set(0, 0, -4).applyQuaternion(card.quaternion);
        card.scale.setScalar(1 / (o.scale ?? 1));
        root.add(card);
        const prev = dispose;
        dispose = () => {
          prev();
          card.geometry.dispose();
          (card.material as THREE.Material).dispose();
        };
      }
      shown = {
        root,
        dispose,
        dist: o.dist ?? 1.2,
        x: o.x ?? 0,
        y: o.y ?? 0,
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, 'YXZ')),
      };
      ctx.scene.add(root);
      place();
      return true;
    },
    clear: clearShown,
    stats() {
      const out: Record<string, { triangles: number; draws: number }> = {};
      const body = hub.body;
      if (body) {
        const b = body as unknown as { armRoot: THREE.Object3D; bodyRoot: THREE.Object3D };
        // fangs: the first-person rig as it is with the sword (the other weapons' views, hidden
        // while the sword is held, are counted on their own below)
        const fv = body.fangsView.group;
        const f = count(fv);
        // chapter 3 (emberlock): the Breaker's view, likewise hidden while the sword is held
        const bk = count(body.breakerView.group);
        const a0 = count(b.armRoot),
          l = count(b.bodyRoot);
        const a = {
          triangles: a0.triangles - f.triangles - bk.triangles,
          draws: a0.draws - f.draws - bk.draws,
        };
        out.firstPerson = { triangles: a.triangles + l.triangles, draws: a.draws + l.draws };
        out.arms = { triangles: a.triangles - triangles(body.swordRig.mesh.geometry), draws: a.draws - 1 };
        out.lowerBody = l;
        out.fangs = f;
        out.breaker = bk; // chapter 3 (emberlock)
        out.firstPersonFangs = {
          triangles: out.arms.triangles + l.triangles + f.triangles,
          draws: out.arms.draws + l.draws + f.draws,
        };
      }
      for (const f of ['base', 'inferno', 'void', 'lightning', 'frost', 'celestial'] as const) {
        const rig = new SwordRig({ ink: 0.0028 });
        rig.setForm(f, false);
        out['sword:' + f] = count(rig.group);
        rig.dispose();
      }
      for (const ghost of [false, true]) {
        const r = new Runner(ghost);
        hub.runners.delete(r);
        out[ghost ? 'runnerGhost' : 'runner'] = count(r.group);
        // fangs: the figure once it has held the Fangs (their set is built on first use)
        r.setWeapon('fangs');
        out[ghost ? 'runnerGhostFangs' : 'runnerFangs'] = count(r.group);
        r.dispose();
      }
      const mat = new THREE.MeshBasicMaterial();
      for (const [name, fig] of [
        ['guardian', buildGuardian()],
        ['target', buildTarget()],
      ] as const) {
        const m = figureMesh(fig, mat);
        out[name] = { triangles: triangles(m.geometry), draws: 1 };
        m.geometry.dispose();
      }
      mat.dispose();
      return out;
    },
    sword() {
      const body = hub.body;
      if (!body) return null;
      const base = new THREE.Vector3(),
        tip = new THREE.Vector3();
      const shownNow = body.bladeWorld(ctx.camera, base, tip);
      return {
        form: body.swordForm,
        transformT: body.transformT,
        shown: shownNow,
        base: base.toArray(),
        tip: tip.toArray(),
      };
    },
    hideBody(hidden) {
      hub.body?.setVisible(!hidden);
    },
    grant(id) {
      const rack = sim?.combat?.rack;
      if (!rack) return false;
      rack.grant(id);
      if (rack.current !== id) rack.request(id);
      return rack.owned.includes(id);
    },
    spawn(kind, x, y, z, yaw = 0, asleep = true) {
      const combat = sim?.combat;
      if (!combat) return 0;
      const h = 6;
      const f = new Fight(
        combat,
        {
          id: `debug-${combat.fights.length}`,
          floors: [
            {
              id: 'f',
              y,
              poly: [
                [x - h, z - h],
                [x + h, z - h],
                [x + h, z + h],
                [x - h, z + h],
              ],
            },
          ],
          waves: [{ spawns: [{ kind, p: [x, y, z], yaw, asleep, wake: 0.5 }] }],
        },
        combat.fights.length,
      );
      combat.fights.push(f);
      combat.spawnWave(f, 0, true);
      return combat.enemies[combat.enemies.length - 1]?.id ?? 0;
    },
    weapon() {
      const body = hub.body;
      const rack = sim?.combat?.rack ?? null;
      const fw = (rack?.weaponOf('fangs') as FangsWeapon | undefined) ?? null;
      const fv = body?.fangsView;
      const lines: number[][] = [];
      if (body)
        for (const i of [0, 1] as const) {
          const b = new THREE.Vector3(),
            t = new THREE.Vector3();
          if (body.weaponLineView(i, b, t)) lines.push([...b.toArray(), ...t.toArray()]);
        }
      return {
        shown: body ? body.weapon : 'edge',
        rack: rack ? { current: rack.current, pending: rack.pending, owned: [...rack.owned] } : null,
        fangs: fw
          ? {
              phase: fw.phase,
              hand: fw.cut.hand,
              t: fw.phase === 'cross' ? fw.cross.t : fw.cut.t,
              serial: fw.cut.serial + fw.cross.serial * 1000,
              lines,
              tint: fv ? fv.tintedBy : null,
            }
          : null,
      };
    },
  };
  if (typeof window !== 'undefined') (window as unknown as { __vsChar?: CharacterDebug }).__vsChar = debug;

  /** The figures mirror the weapon in hand (and what the Fangs are doing) in a campaign zone. */
  const mirror = () => {
    const rack = sim?.combat?.rack;
    if (!rack) return;
    const fw = rack.weaponOf('fangs') as FangsWeapon | undefined;
    for (const r of hub.runners) {
      r.setWeapon(rack.current);
      if (!fw || rack.current !== 'fangs') continue;
      if (fw.phase === 'cut') {
        const s = fw.cut.stroke;
        r.setFangs({
          move: fw.cut.flurry ? 'flurry' : 'cut',
          hand: fw.cut.hand,
          p: Math.min(1, fw.cut.t / (s.windup + s.active + s.recover)),
        });
      } else if (fw.phase === 'cross')
        r.setFangs({ move: 'cross', hand: 1, p: Math.min(1, fw.cross.t / fw.cross.dur) });
      else r.setFangs({ move: 'idle', hand: 1, p: 0 });
    }
  };

  return {
    level(s, _data, isMenu) {
      // fangs: the zone's weapon rack (none on the courses or the menu: the sword alone)
      sim = isMenu ? null : s;
      hub.body?.setRack(sim?.combat?.rack ?? null);
      hub.body?.fangsView.setTint(null);
      // every form is built while the level loads, and the blade starts in the form it should
      // have (levels begin without a transformation)
      hub.body?.prewarm();
      hub.body?.setSwordForm(ctx.form(), false);
      hub.body?.setPowered(false);
      for (const r of hub.runners) r.setSwordForm(ctx.form(), false);
    },
    clear() {
      clearShown();
      sim = null;
      hub.body?.setRack(null);
      for (const r of hub.runners) r.setWeapon('edge');
    },
    frame() {
      // a form change with no event (a level torn down mid power-up) is still followed
      const body = hub.body;
      if (body && body.swordForm !== ctx.form()) body.setSwordForm(ctx.form(), true);
      // progression: the shop finishes, followed when the loadout changes (rebuilt once, not per frame)
      if (body && ctx.cosmetic) {
        const f = ctx.cosmetic()?.finish;
        const key = f ? `${f.edge}|${f.fangs}` : '|';
        if (key !== finishKey) {
          finishKey = key;
          body.setFinishes(f ?? { edge: null, fangs: null });
        }
      }
      mirror();
      place();
    },
    dispose() {
      for (const f of off) f();
      clearShown();
      ctx.character = null;
    },
  };
}
