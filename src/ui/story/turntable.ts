/**
 * The assembly's in-engine shot: the real Twin Fangs model (character/FangsModel, the game's ink
 * material) on a turntable, and the ten Keystone shards rising from their socket, orbiting and
 * locking together into it. Its own small three.js renderer on its own canvas, built when the
 * assembly opens and disposed when it closes; nothing in the running game is touched.
 *
 * The shot is a fixed timeline (no randomness): `seek(seconds)` puts it anywhere, so the comic
 * panels over it can jump it to their beat. Beats (seconds): rise [0, a), orbit [a, b), lock [b, c),
 * reveal from c. With Reduce Motion the shards do not wheel round and the turntable turns slowly.
 * Nothing flashes: the light that grows as the shards lock is a steady swell, never a strobe.
 */
import * as THREE from 'three';
import { buildFangs } from '../../character/FangsModel';
import { createCharacterMaterial } from '../../render/ink';

export interface Beats {
  rise: number;
  orbit: number;
  lock: number;
}

const N = 10;
const R = 0.62;
const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

export class Turntable {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.05, 20);
  private readonly fangs = new THREE.Group();
  private readonly shards: THREE.Group[] = [];
  private readonly glow: THREE.Sprite;
  private readonly disposables: { dispose(): void }[] = [];
  private raf = 0;
  private t = 0;
  private last = 0;
  private running = false;
  /** When it ends: the three beats' ends, in seconds from the start. */
  readonly ends: [number, number, number];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    beats: Beats,
    private readonly still: boolean,
  ) {
    this.ends = [beats.rise, beats.rise + beats.orbit, beats.rise + beats.orbit + beats.lock];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0x000000, 0);
    this.camera.position.set(0, 0.62, 2.15);
    this.camera.lookAt(0, 0.34, 0);

    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x283050, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(1.5, 2.5, 2);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffc94d, 1.4);
    rim.position.set(-2, 1, -1.5);
    this.scene.add(rim);

    // the socket: a stone ring with ten notches
    const stone = new THREE.MeshToonMaterial({ color: 0x8a8f9c });
    const dark = new THREE.MeshToonMaterial({ color: 0x2c3142 });
    const ringGeo = new THREE.TorusGeometry(R + 0.08, 0.05, 8, 48);
    const ring = new THREE.Mesh(ringGeo, stone);
    ring.rotation.x = Math.PI / 2;
    this.scene.add(ring);
    const notchGeo = new THREE.BoxGeometry(0.07, 0.05, 0.05);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const m = new THREE.Mesh(notchGeo, dark);
      m.position.set(Math.cos(a) * (R + 0.08), 0.04, Math.sin(a) * (R + 0.08));
      m.rotation.y = -a;
      this.scene.add(m);
    }
    const ink = new THREE.MeshBasicMaterial({ color: 0x14171f, side: THREE.BackSide });
    const ringInk = new THREE.Mesh(new THREE.TorusGeometry(R + 0.08, 0.062, 8, 48), ink);
    ringInk.rotation.x = Math.PI / 2;
    this.scene.add(ringInk);

    // the shards: faceted splinters with an inked hull
    const shardGeo = new THREE.OctahedronGeometry(0.06, 0);
    shardGeo.scale(0.75, 1.9, 0.6);
    const hullGeo = shardGeo.clone().scale(1.18, 1.1, 1.22);
    const gold = new THREE.MeshToonMaterial({ color: 0xffc94d, emissive: 0x6a4a10 });
    for (let i = 0; i < N; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(shardGeo, gold), new THREE.Mesh(hullGeo, ink));
      this.shards.push(g);
      this.scene.add(g);
    }

    // a steady glow where they meet
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g2 = c.getContext('2d');
    if (g2) {
      const grad = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,246,208,1)');
      grad.addColorStop(0.35, 'rgba(255,214,110,0.55)');
      grad.addColorStop(1, 'rgba(255,201,77,0)');
      g2.fillStyle = grad;
      g2.fillRect(0, 0, 128, 128);
    }
    const glowTex = new THREE.CanvasTexture(c);
    const glowMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.glow = new THREE.Sprite(glowMat);
    this.glow.position.set(0, 0.45, 0);
    this.scene.add(this.glow);

    // the real weapon, crossed as one X
    const mat = createCharacterMaterial();
    const [right, left] = buildFangs(0.0042);
    const r = new THREE.Mesh(right, mat);
    const l = new THREE.Mesh(left, mat);
    r.rotation.z = -0.62;
    l.rotation.z = 0.62;
    r.position.set(0.07, -0.16, 0.012);
    l.position.set(-0.07, -0.16, -0.012);
    this.fangs.add(r, l);
    this.fangs.scale.setScalar(1.35);
    this.fangs.position.set(0, 0.42, 0);
    this.scene.add(this.fangs);

    this.disposables.push(
      stone,
      dark,
      ringGeo,
      notchGeo,
      ink,
      ringInk.geometry,
      shardGeo,
      hullGeo,
      gold,
      glowMat,
      this.glow.geometry,
      mat,
      right,
      left,
      this.renderer,
    );
    this.resize();
    this.seek(0);
  }

  resize() {
    const w = this.canvas.clientWidth || 1280;
    const h = this.canvas.clientHeight || 720;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Put the shot at `t` seconds from its start. */
  seek(t: number) {
    this.t = Math.max(0, t);
    this.pose();
    this.renderer.render(this.scene, this.camera);
  }

  get time() {
    return this.t;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = () => {
      if (!this.running) return;
      const now = performance.now();
      this.t += Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.pose();
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Everything in place for time `t` (pure function of t). */
  private pose() {
    const t = this.t;
    const [a, b, c] = this.ends;
    const spin = this.still ? 0.18 : 0.55;
    for (let i = 0; i < N; i++) {
      const s = this.shards[i];
      const home = (i / N) * Math.PI * 2;
      // rise: one after another out of their notches
      const rise = smooth((t - i * (a / (N + 4))) / (a * 0.45));
      // orbit: wheel round the socket, drawing in a little
      const ot = Math.max(0, Math.min(t, c) - a);
      const ang = home + (this.still ? 0 : ot * 1.1 + ot * ot * 0.12);
      // lock: draw in to the middle and shrink into the weapon
      const lock = smooth((t - b) / (c - b));
      const rad = R * (1 - 0.25 * smooth((t - a) / (b - a))) * (1 - lock);
      const y = 0.04 + rise * 0.42 + (this.still ? 0 : Math.sin(t * 2 + i) * 0.015 * (1 - lock));
      s.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
      s.rotation.set(0.3 * Math.sin(home), t * (this.still ? 0.3 : 1.2) + home, 0);
      const k = (0.4 + 0.6 * rise) * (1 - lock * 0.95);
      s.scale.setScalar(Math.max(0.001, k));
      s.visible = t < c + 0.2;
    }
    const reveal = smooth((t - b - (c - b) * 0.6) / ((c - b) * 0.6));
    this.fangs.scale.setScalar(Math.max(0.001, 1.35 * reveal));
    this.fangs.rotation.y = Math.max(0, t - b) * spin;
    this.fangs.position.y = 0.42 + (this.still ? 0 : Math.sin(t * 1.3) * 0.01);
    const swell = smooth((t - a) / (c - a)) * (1 - smooth((t - c) / 1.6) * 0.75);
    this.glow.material.opacity = 0.8 * swell;
    this.glow.scale.setScalar(0.5 + swell * 0.9);
  }

  dispose() {
    this.stop();
    for (const d of this.disposables) d.dispose();
    this.renderer.forceContextLoss?.();
  }
}
