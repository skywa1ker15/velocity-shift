/**
 * Where the run in a challenge link ended, seen in the world: a ribbon across the way under a sign
 * with its distance, which gives way as the runner goes past.
 *
 * It stands where this run's own distance reaches the other's, so going past it is beating it. That is
 * the very spot the other run ended when the same doors were taken; behind other doors the place is
 * another one, and the metres are what counts. Presentation only: it stops nobody and nothing blinks.
 */
import * as THREE from 'three';
import type { EndlessRun } from './EndlessRun';

/** White on ink with a violet edge: no door, checkpoint or danger has that colour. */
const EDGE = '#b99cff';
const HALF = 4.4;
const HEIGHT = 5;
const OPEN = 0.9;
const _at = { x: 0, y: 0, z: 0, yaw: 0 };

export class RivalMark {
  readonly group = new THREE.Group();
  /** The ribbon's two halves, hung from the posts. */
  private halves: THREE.Group[] = [];
  private mats: THREE.MeshBasicMaterial[] = [];
  private disposables: { dispose(): void }[] = [];
  /** Seconds since it was passed (-1: not yet). */
  private t = -1;

  /** A sector is loaded: stand in it if this is where the other run ended. */
  enter(run: EndlessRun, distance: number) {
    this.clear();
    const at = distance - run.before;
    // (a sector's metres can differ by one or two from the other run's: then it is just past the gate)
    if (at < 0 || at > run.gateAt) return;
    run.route.pose(Math.max(6, at), _at);
    this.group.position.set(_at.x, _at.y, _at.z);
    this.group.rotation.y = _at.yaw;

    const mat = (o: THREE.MeshBasicMaterialParameters) => {
      const m = new THREE.MeshBasicMaterial({ fog: false, transparent: true, ...o });
      this.mats.push(m);
      this.disposables.push(m);
      return m;
    };
    const box = (w: number, h: number, d: number) => {
      const g = new THREE.BoxGeometry(w, h, d);
      this.disposables.push(g);
      return g;
    };
    const ink = mat({ color: 0x0b0d14 }),
      edge = mat({ color: EDGE }),
      post = box(0.26, HEIGHT + 1.4, 0.26),
      stripe = box(0.34, 0.5, 0.34),
      tape = box(HALF, 0.2, 0.03);
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(post, ink);
      p.position.set(side * HALF, (HEIGHT - 1.4) / 2, 0);
      const s = new THREE.Mesh(stripe, edge);
      s.position.set(side * HALF, 1.15, 0);
      const half = new THREE.Group();
      half.position.set(side * HALF, 1.15, 0);
      const r = new THREE.Mesh(tape, edge);
      r.position.x = (-side * HALF) / 2;
      half.add(r);
      this.halves.push(half);
      this.group.add(p, s, half);
    }
    const map = this.sign(distance);
    const plate = new THREE.PlaneGeometry(6.4, 1.6);
    this.disposables.push(map, plate);
    const sign = new THREE.Mesh(plate, mat({ map }));
    sign.position.set(0, HEIGHT - 0.8, 0.15);
    this.group.add(sign);
  }

  private sign(distance: number) {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 256;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#0b0d14';
    c.fillRect(0, 0, 1024, 256);
    c.lineWidth = 14;
    c.strokeStyle = EDGE;
    c.strokeRect(7, 7, 1010, 242);
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.font = '800 128px Unbounded, "Arial Black", sans-serif';
    c.fillText(distance.toLocaleString('en-GB') + ' m', 512, 148, 940);
    c.fillStyle = EDGE;
    c.font = '600 56px "Chakra Petch", Arial, sans-serif';
    c.fillText('THEIR RUN ENDED HERE', 512, 214, 940);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  /** The runner is past it. */
  pass() {
    if (this.t < 0) this.t = 0;
  }

  /** Per frame: the ribbon swings open and the whole of it fades behind the runner. */
  update(dt: number) {
    if (this.t < 0 || !this.group.visible) return;
    this.t += dt;
    const k = Math.min(1, this.t / OPEN);
    const swing = 1 - (1 - k) * (1 - k);
    this.halves.forEach((h, i) => (h.rotation.y = (i ? 1 : -1) * swing * 1.9));
    for (const m of this.mats) m.opacity = 1 - k * k;
    if (k === 1) this.group.visible = false;
  }

  clear() {
    this.t = -1;
    this.group.visible = true;
    this.group.clear();
    this.group.removeFromParent();
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.halves = [];
    this.mats = [];
  }
}
