/**
 * Timed power-ups on screen (Evolve): each kind has its own silhouette and colour so it reads
 * without text (a blade, a crescent, a spiked star, a forward arrow, an up arrow), a tall beam in
 * its colour, and Forward Waves in flight are drawn as a bright crescent crossing the lane.
 * Instanced: two draw calls per kind in use, one for beams, one for waves. Nothing blinks.
 */
import * as THREE from 'three';
import type { Evolution } from '../evolution/Evolution';
import { POWERS, POWER_KINDS } from '../evolution/powerups';
import type { PowerKind } from '../levels/types';

function geometry(k: PowerKind): THREE.BufferGeometry {
  switch (k) {
    case 'blade':
      return new THREE.OctahedronGeometry(0.5, 0).scale(0.22, 1.9, 0.07);
    case 'wave':
      return new THREE.TorusGeometry(0.62, 0.11, 6, 16, Math.PI).rotateZ(0);
    case 'burst':
      return new THREE.IcosahedronGeometry(0.5, 0).scale(1, 1, 1);
    case 'haste':
      return new THREE.ConeGeometry(0.42, 1.0, 3).rotateX(Math.PI / 2);
    case 'sky':
      return new THREE.ConeGeometry(0.45, 0.9, 4);
  }
}

const MAX_WAVES = 4;
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _p = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

export class PowerView {
  readonly group = new THREE.Group();
  private pools: {
    kind: PowerKind;
    mesh: THREE.InstancedMesh;
    shell: THREE.InstancedMesh;
    items: number[];
  }[] = [];
  private beams: THREE.InstancedMesh | null = null;
  private waves: THREE.InstancedMesh;
  private disposables: { dispose(): void }[] = [];
  private builtFor: unknown = null;
  private ink = new THREE.MeshBasicMaterial({ color: 0x0b0d14, side: THREE.BackSide, fog: false });
  private glow = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });

  constructor(private evo: Evolution) {
    const g = new THREE.TorusGeometry(2.6, 0.16, 5, 20, Math.PI * 0.9)
      .rotateZ(Math.PI * 0.05)
      .rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(POWERS.wave.color).multiplyScalar(2.2),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.waves = new THREE.InstancedMesh(g, mat, MAX_WAVES);
    this.waves.frustumCulled = false;
    this.waves.renderOrder = 4;
    this.waves.count = 0;
    this.group.add(this.waves);
    this.disposables.push(g, mat, this.ink, this.glow);
  }

  private build() {
    for (const p of this.pools) this.group.remove(p.mesh, p.shell);
    if (this.beams) this.group.remove(this.beams);
    this.pools = [];
    const items = this.evo.powerItems;
    this.builtFor = items;
    if (!items.length) return;
    const beamGeo = new THREE.CylinderGeometry(0.07, 0.22, 11, 6, 1, true).translate(0, 6.2, 0);
    this.disposables.push(beamGeo);
    this.beams = new THREE.InstancedMesh(beamGeo, this.glow, items.length);
    this.beams.frustumCulled = false;
    this.beams.renderOrder = 3;
    items.forEach((it, j) => this.beams!.setColorAt(j, new THREE.Color(POWERS[it.kind].color)));
    this.group.add(this.beams);
    for (const kind of POWER_KINDS) {
      const idx: number[] = [];
      items.forEach((it, i) => it.kind === kind && idx.push(i));
      if (!idx.length) continue;
      const geo = geometry(kind);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(POWERS[kind].color).multiplyScalar(2.4),
        fog: false,
      });
      this.disposables.push(geo, mat);
      const mesh = new THREE.InstancedMesh(geo, mat, idx.length);
      const shell = new THREE.InstancedMesh(geo, this.ink, idx.length);
      mesh.frustumCulled = shell.frustumCulled = false;
      mesh.name = 'power-' + kind;
      this.group.add(shell, mesh);
      this.pools.push({ kind, mesh, shell, items: idx });
    }
  }

  update(time: number) {
    const evo = this.evo;
    if (this.builtFor !== evo.powerItems) this.build();
    const items = evo.powerItems;
    for (const pool of this.pools) {
      for (let j = 0; j < pool.items.length; j++) {
        const i = pool.items[j],
          it = items[i];
        const sc = it.taken ? 0 : 1.25 + Math.sin(time * 2 + i) * 0.08;
        // Haste points the way you run; the others turn slowly so their outline reads from any side
        _q.setFromAxisAngle(Y, pool.kind === 'haste' ? 0 : time * 1.4 + i);
        _p.set(it.p[0], it.p[1] + Math.sin(time * 1.7 + i) * 0.12, it.p[2]);
        _s.setScalar(sc);
        _m.compose(_p, _q, _s);
        pool.mesh.setMatrixAt(j, _m);
        _s.setScalar(sc * 1.14);
        _m.compose(_p, _q, _s);
        pool.shell.setMatrixAt(j, _m);
      }
      pool.mesh.instanceMatrix.needsUpdate = true;
      pool.shell.instanceMatrix.needsUpdate = true;
    }
    if (this.beams) {
      for (let j = 0; j < items.length; j++) {
        const it = items[j];
        _p.set(it.p[0], it.p[1] - 0.9, it.p[2]);
        _q.identity();
        _s.setScalar(it.taken ? 0 : 1);
        _m.compose(_p, _q, _s);
        this.beams.setMatrixAt(j, _m);
      }
      this.beams.instanceMatrix.needsUpdate = true;
    }
    // waves in flight: a crescent facing the way it travels, growing a little as it goes
    const ws = evo.waves;
    const n = Math.min(MAX_WAVES, ws.length);
    for (let j = 0; j < n; j++) {
      const w = ws[j];
      _p.set(w.x, w.y - 0.3, w.z);
      _q.setFromAxisAngle(Y, Math.atan2(w.dx, w.dz));
      _q2.setFromAxisAngle(Y, 0);
      _s.setScalar(1.15 - w.left * 0.4);
      _m.compose(_p, _q.multiply(_q2), _s);
      this.waves.setMatrixAt(j, _m);
    }
    this.waves.count = n;
    this.waves.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.group.clear();
  }
}
