/**
 * The shop's and the armoury's preview: the real weapon model (the same geometry the hands hold,
 * built in the finish being previewed) on a slow turntable, and an effect being previewed drawn by
 * the game's own blade aura along the blade. Its own small three.js renderer on its own canvas,
 * built when the screen opens and disposed when it closes; nothing in the running game is touched.
 * Turns steadily (no flashing); with Reduce Motion it holds a three-quarter view.
 */
import * as THREE from 'three';
import type { WeaponId } from '../../campaign/contract';
import { buildFangs } from '../../character/FangsModel';
import { buildSwordForm } from '../../character/SwordModel';
import { buildCaster } from '../../character/weapons/CasterView';
import { buildBreaker } from '../../character/weapons/BreakerView';
import { finishTint, finishTints } from '../../character/weaponFinish';
import { BladeAura } from '../../fx/BladeAura';
import { effectLook } from '../../fx/cosmetics';
import { createCharacterMaterial } from '../../render/ink';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

export class WeaponPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
  private readonly turn = new THREE.Group();
  private readonly mat = createCharacterMaterial();
  private readonly aura = new BladeAura();
  private meshes: THREE.Mesh[] = [];
  /** Blade lines in the turntable's space: [base, tip] per blade. */
  private lines: [THREE.Vector3, THREE.Vector3][] = [];
  private raf = 0;
  private last = 0;
  private t = 0;
  private weapon: WeaponId | null = null;
  private finish: string | null = null;
  private effect: string | null = null;
  private locked = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly still: boolean,
  ) {
    // the shop shows a finish as it truly is: no universe's palette shading on top (the game
    // applies the current universe in a level; the shop has none)
    const compile = this.mat.onBeforeCompile;
    this.mat.onBeforeCompile = (shader, r) => {
      compile.call(this.mat, shader, r);
      shader.uniforms.uUniA = { value: 0 };
      shader.uniforms.uUniB = { value: 0 };
    };
    this.mat.customProgramCacheKey = () => 'weapon-preview';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0x000000, 0);
    // the weapon sits a little above the middle: the item's name card covers the bottom
    this.camera.position.set(0, -0.12, 2.45);
    this.camera.lookAt(0, -0.12, 0);
    this.scene.add(this.camera);
    this.camera.add(this.aura.mesh);
    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x283050, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.3);
    key.position.set(1.5, 2.5, 2);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffc94d, 1.3);
    rim.position.set(-2, 1, -1.5);
    this.scene.add(rim);
    this.scene.add(this.turn);
    this.resize();
  }

  /** Show a weapon in a finish (null: its own look), with an effect (null: none). */
  show(weapon: WeaponId, finish: string | null, effect: string | null, locked = false) {
    if (weapon !== this.weapon || finish !== this.finish || locked !== this.locked) {
      this.weapon = weapon;
      this.finish = finish;
      this.locked = locked;
      this.rebuild();
    }
    if (effect !== this.effect) {
      this.effect = effect;
      this.aura.clear();
    }
    this.frame(0);
  }

  private rebuild() {
    for (const m of this.meshes) {
      m.geometry.dispose();
      m.removeFromParent();
    }
    this.meshes = [];
    this.lines = [];
    const tint = this.locked ? () => 0x2a2f42 : null;
    if (this.weapon === 'fangs') {
      const [tr, tl] = this.locked ? [tint, tint] : finishTints(this.finish);
      const [right, left] = buildFangs(0.0042, tr ?? undefined, tl ?? undefined);
      const r = new THREE.Mesh(right, this.mat);
      const l = new THREE.Mesh(left, this.mat);
      r.rotation.z = -0.62;
      l.rotation.z = 0.62;
      r.position.set(0.1, -0.26, 0.014);
      l.position.set(-0.1, -0.26, -0.014);
      for (const m of [r, l]) m.scale.setScalar(1.5);
      this.turn.add(r, l);
      this.meshes.push(r, l);
      for (const m of [r, l]) {
        m.updateMatrix();
        this.lines.push([
          new THREE.Vector3(0, 0.02, 0).applyMatrix4(m.matrix),
          new THREE.Vector3(0.035, 0.42, 0).applyMatrix4(m.matrix),
        ]);
      }
    } else if (this.weapon === 'caster' || this.weapon === 'breaker') {
      // each weapon shows its own model (it used to fall through to the sword)
      const g = this.weapon === 'caster' ? buildCaster() : buildBreaker();
      const parts = Object.values(g);
      const lockMat = this.locked ? new THREE.MeshBasicMaterial({ color: 0x2a2f42 }) : null;
      for (const geo of parts) {
        const m = new THREE.Mesh(geo, lockMat ?? this.mat);
        m.rotation.z = this.weapon === 'caster' ? -1.2 : -0.82;
        m.position.set(this.weapon === 'caster' ? -0.05 : -0.2, this.weapon === 'caster' ? -0.1 : -0.45, 0);
        m.scale.setScalar(this.weapon === 'caster' ? 2.4 : 1.15);
        this.turn.add(m);
        this.meshes.push(m);
      }
      const m = this.meshes[0];
      m.updateMatrix();
      this.lines.push([
        new THREE.Vector3(0, 0.03, 0).applyMatrix4(m.matrix),
        new THREE.Vector3(0, this.weapon === 'caster' ? 0.3 : 0.8, 0).applyMatrix4(m.matrix),
      ]);
    } else if (this.weapon !== 'edge') {
      // a weapon not yet forged: its mark, cut from a lit plate, until its model exists
      const shape = new THREE.Shape();
      const sides = this.weapon === 'lash' ? 3 : this.weapon === 'gauntlets' ? 6 : 5;
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2 + Math.PI / 2;
        const r = 0.42;
        if (k === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelSize: 0.02,
        bevelThickness: 0.02,
      });
      geo.translate(0, 0, -0.03);
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color: this.locked ? 0x2a2f42 : 0xffc94d,
          metalness: 0.6,
          roughness: 0.35,
        }),
      );
      m.position.set(0, -0.1, 0);
      this.turn.add(m);
      this.meshes.push(m);
    } else {
      const s = buildSwordForm('base', false, (this.locked ? tint : finishTint(this.finish)) ?? undefined);
      const m = new THREE.Mesh(s.parts.build(0.004), this.mat);
      // laid across the stage on a diagonal, point up and to the right, its flat to the eye
      m.rotation.z = -0.82;
      m.position.set(-0.26, -0.14, 0);
      m.scale.setScalar(1.05);
      this.turn.add(m);
      this.meshes.push(m);
      m.updateMatrix();
      this.lines.push([
        new THREE.Vector3(0, 0.03, 0).applyMatrix4(m.matrix),
        new THREE.Vector3(0.01, 0.82, 0).applyMatrix4(m.matrix),
      ]);
    }
  }

  resize() {
    const w = this.canvas.clientWidth || 480;
    const h = this.canvas.clientHeight || 480;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame(dt: number) {
    this.t += dt;
    // a slow rock either side of facing the eye (a full turn spends half its time edge-on)
    this.turn.rotation.y = this.still ? 0.35 : 0.75 * Math.sin(this.t * 0.55);
    this.turn.rotation.x = 0.06 * Math.sin(this.t * 0.7);
    this.turn.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    // the aura along the first blade, in the camera's space (as the game draws it in the hands)
    const look = this.locked ? null : effectLook(this.effect);
    const line = this.lines[0];
    if (line) {
      _a.copy(line[0]).applyMatrix4(this.turn.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse);
      _b.copy(line[1]).applyMatrix4(this.turn.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse);
    }
    // a swing every few seconds, so the effect's flare is seen too
    const swinging = !this.still && this.t % 3.2 > 2.7;
    this.aura.update(
      dt,
      this.t,
      look ? 'cosmetic:' + this.effect : 'base',
      look ? look.palette : null,
      !!look && !!line,
      _a,
      _b,
      look ? Math.min(1, look.amount * 1.35) : 0,
      swinging,
      look?.style,
    );
    this.renderer.render(this.scene, this.camera);
  }

  start() {
    this.last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    for (const m of this.meshes) m.geometry.dispose();
    this.aura.dispose();
    this.mat.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
