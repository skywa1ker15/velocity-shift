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
 * Debug (tests and captures only): `window.__vsChar` shows a model in front of the camera and
 * reports triangle and draw-call counts. See `CharacterDebug`.
 */
import * as THREE from 'three';
import type { CharacterView, PresentationCtx, PresentationModule, SwordForm } from '../core/presentation';
import { createCharacterMaterial, PartBuilder } from '../render/ink';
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
    kind: 'sword' | 'runner' | 'guardian' | 'target',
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
    },
  ): boolean;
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
  };
  ctx.character = view;

  const off = [
    ctx.bus.on('swordForm', (e) => {
      hub.body?.setSwordForm(e.to, true);
      hub.body?.setPowered(e.cause !== 'equip' && e.cause !== 'expire');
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
      } else if (kind === 'runner') {
        const r = new Runner(!!o.ghost);
        hub.runners.delete(r);
        r.setAccent(ctx.accent.getHex());
        if (hub.body) r.setPalette(hub.body.palette());
        r.setSwordForm(o.form ?? 'base', false);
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
        const a = count(b.armRoot),
          l = count(b.bodyRoot);
        out.firstPerson = { triangles: a.triangles + l.triangles, draws: a.draws + l.draws };
        out.arms = { triangles: a.triangles - triangles(body.swordRig.mesh.geometry), draws: a.draws - 1 };
        out.lowerBody = l;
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
  };
  if (typeof window !== 'undefined') (window as unknown as { __vsChar?: CharacterDebug }).__vsChar = debug;

  return {
    level() {
      // every form is built while the level loads, and the blade starts in the form it should
      // have (levels begin without a transformation)
      hub.body?.prewarm();
      hub.body?.setSwordForm(ctx.form(), false);
      hub.body?.setPowered(false);
      for (const r of hub.runners) r.setSwordForm(ctx.form(), false);
    },
    clear() {
      clearShown();
    },
    frame() {
      // a form change with no event (a level torn down mid power-up) is still followed
      const body = hub.body;
      if (body && body.swordForm !== ctx.form()) body.setSwordForm(ctx.form(), true);
      place();
    },
    dispose() {
      for (const f of off) f();
      clearShown();
      ctx.character = null;
    },
  };
}
