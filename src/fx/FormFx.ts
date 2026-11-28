/**
 * The sword forms' effect packages: what each form sheds from the blade, leaves along a swing,
 * does where it lands, how it arrives when its power-up is caught, and the flourish as the blade
 * takes or loses it. Each form is built from its own sprites and its own motion, so it reads at a
 * glance without the colour:
 *
 *   inferno    tongues of flame and embers that rise; a fireball where it lands
 *   void       rifts with a bright rim, dark motes drawn inward; an implosion where it lands
 *   lightning  forked arcs redrawn frame to frame, hard sparks; arcs radiate where it lands
 *   frost      shards thrown and tumbling, flakes that fall; a crystal of frost left on the spot
 *   celestial  fine streaks of gold and rings that open and keep opening
 *
 * Everything is drawn from the shared sprite pool through the kit, sized to its distance from the
 * eye, counted by the graphics tier, and placed by fixed sequences (no Math.random, no clock).
 */
import * as THREE from 'three';
import type { Strength, SwordForm } from '../core/presentation';
import { Sprite } from './Fx';
import type { FxKit } from './FxKit';
import { FORM_PALETTES, type FormName, type FormPalette } from './forms';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();
const _n = new THREE.Vector3();
const SMOKE = new THREE.Color(0x2a2226);

/** Size multiplier by strength: light, heavy, special. */
const BY_STRENGTH = [0, 0.72, 1, 1.32];

export class FormFx {
  private shedN = 0;
  constructor(private kit: FxKit) {}

  /** Camera right and up (into _r, _u). */
  private basis() {
    const m = this.kit.camera.matrixWorld;
    _r.setFromMatrixColumn(m, 0);
    _u.setFromMatrixColumn(m, 1);
  }

  /** A size that never fills the view: capped to a share of the distance from the eye. */
  private fit(size: number, at: THREE.Vector3, share = 0.3) {
    return Math.min(size, Math.max(0.12, this.kit.eyeDist(at) * share));
  }

  // ----- the aura's particles -----------------------------------------------------------------------
  /**
   * One particle shed by the blade (call at a steady cadence while the form is worn). `vel` is
   * the runner's velocity, so what the blade sheds stays with it for its short life.
   */
  shed(form: FormName, base: THREE.Vector3, tip: THREE.Vector3, vel: THREE.Vector3, swinging: boolean) {
    const kit = this.kit,
      st = kit.stickers,
      pal = FORM_PALETTES[form];
    const n = ++this.shedN;
    const u = 0.15 + 0.85 * kit.next();
    _p.lerpVectors(base, tip, u);
    this.basis();
    // across the blade as seen from the eye
    _d.subVectors(tip, base).normalize();
    _n.copy(kit.camera.position).sub(_p).normalize();
    _q.crossVectors(_d, _n).normalize();
    const side = n % 2 ? 1 : -1;
    const k = swinging ? 1.5 : 1;
    switch (form) {
      case 'inferno':
        _p.addScaledVector(_q, side * 0.03);
        _v.copy(vel)
          .addScaledVector(UP, 0.7 * k)
          .addScaledVector(_q, side * 0.35);
        if (n % 3 === 0)
          st.spawn(_p, pal.body, {
            sprite: Sprite.flame,
            frames: 3,
            size: 0.1 * k,
            grow: 1.4,
            life: 0.26,
            vel: _v,
            rot: kit.screenRot(UP),
          });
        else
          st.spawn(_p, n % 2 ? pal.core : pal.body, {
            sprite: Sprite.ember,
            size: 0.05 * k,
            grow: 0.4,
            life: 0.34,
            vel: _v,
            gravity: -1.6,
            rot: kit.screenRot(UP),
          });
        break;
      case 'void':
        // dark motes start off the blade and are drawn in to it
        _p.addScaledVector(_q, side * 0.2).addScaledVector(_u, 0.06);
        _v.copy(vel).addScaledVector(_q, -side * 0.6);
        st.spawn(_p, n % 3 === 0 ? pal.body : pal.ink, {
          sprite: Sprite.mote,
          size: 0.055 * k,
          grow: 0.35,
          life: 0.32,
          vel: _v,
        });
        break;
      case 'lightning':
        _p.addScaledVector(_q, side * 0.05);
        if (n % 3 === 0)
          st.spawn(_p, pal.body, {
            sprite: Sprite.bolt,
            frames: 3,
            size: 0.2 * k,
            life: 0.16,
            vel,
            rot: kit.screenRot(_q) + (side > 0 ? 0 : Math.PI) + (kit.next() - 0.5),
          });
        else
          st.spawn(_p, pal.core, {
            sprite: Sprite.zap,
            size: 0.07 * k,
            grow: 1.5,
            life: 0.1,
            vel,
            rot: kit.next() * 6.283,
          });
        break;
      case 'frost':
        _p.addScaledVector(_q, side * 0.05);
        _v.copy(vel)
          .addScaledVector(DOWN, 0.5)
          .addScaledVector(_q, side * 0.25);
        st.spawn(_p, n % 2 ? pal.core : pal.body, {
          sprite: Sprite.flake,
          size: 0.05 * k,
          life: 0.55,
          vel: _v,
          gravity: 1.4,
          spin: side * 2.2,
        });
        break;
      case 'celestial':
        _p.addScaledVector(_q, side * 0.04);
        _v.copy(vel)
          .addScaledVector(UP, 0.4 * k)
          .addScaledVector(_q, side * 0.2);
        st.spawn(_p, n % 3 === 0 ? pal.core : pal.body, {
          sprite: Sprite.glint,
          size: 0.075 * k,
          grow: 0.3,
          life: 0.46,
          vel: _v,
          rot: kit.next() * 1.5,
        });
        break;
    }
  }

  // ----- the trail's particles ------------------------------------------------------------------------
  /**
   * One step of a swing: what the form leaves at a point the blade's tip has just passed. `dir`
   * is the tip's travel there; `i` counts the steps, `last` marks the end of the cut.
   */
  trail(
    form: SwordForm,
    pal: FormPalette,
    at: THREE.Vector3,
    dir: THREE.Vector3,
    strength: Strength,
    i: number,
    last: boolean,
  ) {
    const kit = this.kit,
      st = kit.stickers;
    const s = BY_STRENGTH[strength];
    const rot = kit.screenRot(dir);
    const flip = i % 2 ? 1 : -1;
    this.basis();
    switch (form) {
      case 'base':
        // the plain blade is clean: a heavy cut throws a few bright flecks off its edge
        if (strength >= 2 && i % 2 === 0) {
          _v.copy(dir).multiplyScalar(3).add(kit.carry);
          st.spawn(at, i % 4 ? pal.body : pal.core, {
            sprite: Sprite.glint,
            size: this.fit(0.22 * s, at, 0.12),
            grow: 0.3,
            life: 0.26,
            vel: _v,
            drag: 3,
            rot: rot,
          });
        }
        break;
      case 'inferno':
        kit.flames(at, dir, 1, 3.5, 0.5 * s, i % 3 === 2 ? pal.deep : pal.body, 0.25);
        if (strength >= 2)
          kit.sparks.emit(at, dir, kit.count(3), pal.core, {
            speed: 5,
            spread: 0.9,
            life: 0.4,
            size: 0.045,
            gravity: -2,
          });
        if (last && strength === 3) kit.flames(at, dir, 3, 5.5, 0.7, pal.body, 0.8);
        break;
      case 'void':
        _v.copy(kit.carry);
        st.spawn(at, pal.body, {
          sprite: Sprite.tear,
          frames: 2,
          size: this.fit(0.95 * s, at, 0.34),
          stretch: 1.25,
          grow: 1.15,
          life: 0.3,
          vel: _v,
          rot,
        });
        // a dark mote off to one side, drawn into the rift
        _p.copy(at)
          .addScaledVector(_u, flip * 0.45)
          .addScaledVector(_r, -flip * 0.2);
        _v.subVectors(at, _p).multiplyScalar(3.2).add(kit.carry);
        st.spawn(_p, i % 3 ? pal.ink : pal.deep, {
          sprite: Sprite.mote,
          size: this.fit(0.16 * s, at, 0.07),
          grow: 0.3,
          life: 0.28,
          vel: _v,
        });
        if (last && strength === 3)
          st.spawn(at, pal.body, {
            sprite: Sprite.implode,
            size: this.fit(1.5, at, 0.4),
            grow: 0.3,
            life: 0.24,
            vel: kit.carry,
            delay: 0.04,
          });
        break;
      case 'lightning':
        _v.copy(kit.carry);
        st.spawn(at, pal.body, {
          sprite: Sprite.bolt,
          frames: 3,
          size: this.fit(0.8 * s, at, 0.3),
          life: 0.17,
          vel: _v,
          rot: rot + flip * (0.5 + kit.next() * 0.5),
        });
        if (i % 2 === 0)
          st.spawn(at, pal.core, {
            sprite: Sprite.zap,
            size: this.fit(0.3 * s, at, 0.12),
            grow: 1.5,
            life: 0.11,
            vel: _v,
            rot: kit.next() * 6.283,
          });
        if (strength >= 2)
          kit.sparks.emit(at, dir, kit.count(3), pal.core, {
            speed: 9,
            spread: 1.2,
            life: 0.22,
            size: 0.04,
            gravity: 1,
          });
        break;
      case 'frost':
        // a shard thrown off the cut, tumbling; a flake left to fall
        _v.copy(dir)
          .multiplyScalar(3.4 + kit.next() * 2)
          .addScaledVector(_u, 1.2 * flip)
          .add(kit.carry);
        st.spawn(at, i % 3 === 0 ? pal.core : pal.body, {
          sprite: Sprite.shard,
          size: this.fit(0.42 * s, at, 0.17),
          life: 0.42,
          vel: _v,
          drag: 1.6,
          gravity: 5,
          rot: rot,
          spin: flip * 5,
        });
        _v.copy(kit.carry).multiplyScalar(0.6);
        st.spawn(at, pal.core, {
          sprite: Sprite.flake,
          size: this.fit(0.14 * s, at, 0.06),
          life: 0.6,
          vel: _v,
          gravity: 1.2,
          spin: -flip * 2,
        });
        break;
      case 'celestial':
        _v.copy(dir).multiplyScalar(1.6).add(kit.carry);
        st.spawn(at, i % 3 === 0 ? pal.core : pal.body, {
          sprite: Sprite.ray,
          size: this.fit(0.75 * s, at, 0.28),
          stretch: 1.5,
          life: 0.3,
          vel: _v,
          drag: 2,
          rot,
        });
        if (last || (strength === 3 && i % 3 === 1)) {
          // a ring opens where the cut ends (and along a special)
          for (let k = 0; k < (last && strength >= 2 ? 2 : 1); k++)
            st.spawn(at, k ? pal.core : pal.body, {
              sprite: Sprite.halo,
              frames: 2,
              size: this.fit(0.4 * s, at, 0.14),
              grow: 2.8 + k,
              life: 0.4,
              vel: kit.carry,
              delay: k * 0.09,
            });
        }
        break;
    }
  }

  // ----- where it lands ---------------------------------------------------------------------------------
  /** The form's burst at the point a blade landed. `along` is the blade's travel there. */
  hit(form: FormName, at: THREE.Vector3, along: THREE.Vector3, strength: Strength) {
    const kit = this.kit,
      st = kit.stickers,
      pal = FORM_PALETTES[form];
    const s = BY_STRENGTH[strength];
    const n = kit.some(4 + strength * 2);
    this.basis();
    const rot = kit.screenRot(along);
    switch (form) {
      case 'inferno': {
        kit.burst(at, 1.0 + 0.45 * strength, pal.body, strength >= 2);
        kit.flames(at, along, 2 + strength * 2, 5 + strength, 0.5 * s, pal.body, 0.95);
        kit.sparks.emit(at, UP, kit.count(8 + strength * 6), pal.core, {
          speed: 5,
          spread: 1.6,
          life: 0.6,
          size: 0.05,
          gravity: 3,
        });
        // the smoke it leaves, a beat later
        _v.set(0, 0.9, 0);
        st.spawn(at, SMOKE, {
          sprite: Sprite.settle,
          frames: 3,
          size: this.fit(0.9 * s, at),
          grow: 1.7,
          life: 0.75,
          vel: _v,
          alpha: 0.75,
          delay: 0.16,
          rot: kit.next() * 6.283,
        });
        break;
      }
      case 'void': {
        // implosive: everything is drawn in to a point, which then lets go
        st.spawn(at, pal.body, {
          sprite: Sprite.implode,
          size: this.fit(2.3 * s, at, 0.5),
          grow: 0.22,
          life: 0.24,
          rot: kit.next() * 6.283,
        });
        st.spawn(at, pal.body, {
          sprite: Sprite.tear,
          frames: 2,
          size: this.fit(1.7 * s, at, 0.42),
          stretch: 1.3,
          life: 0.34,
          rot,
        });
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.4;
          const rad = 1.15 * s;
          _p.copy(at)
            .addScaledVector(_r, Math.cos(a) * rad)
            .addScaledVector(_u, Math.sin(a) * rad);
          _v.subVectors(at, _p).multiplyScalar(4.3);
          st.spawn(_p, i % 3 === 0 ? pal.body : pal.ink, {
            sprite: Sprite.mote,
            size: this.fit(0.26 * s, at, 0.09),
            grow: 0.3,
            life: 0.23,
            vel: _v,
          });
        }
        // the point itself, and the ring it gives back
        st.spawn(at, pal.ink, {
          sprite: Sprite.dot,
          size: this.fit(0.55 * s, at, 0.16),
          grow: 0.25,
          life: 0.34,
        });
        st.spawn(at, pal.body, {
          sprite: Sprite.halo,
          frames: 2,
          size: this.fit(0.4 * s, at, 0.12),
          grow: 4.2,
          life: 0.32,
          delay: 0.2,
        });
        break;
      }
      case 'lightning': {
        // arcs radiate from the point of contact; each is rooted on it
        for (let i = 0; i < n; i++) {
          const a = rot + (i / n) * Math.PI * 2 + (kit.next() - 0.5) * 0.5;
          const size = this.fit((1.1 + (i % 3) * 0.3) * s, at, 0.3);
          _p.copy(at)
            .addScaledVector(_r, Math.cos(a) * size * 0.44)
            .addScaledVector(_u, Math.sin(a) * size * 0.44);
          st.spawn(_p, i % 3 === 0 ? pal.core : pal.body, {
            sprite: Sprite.bolt,
            frames: 3,
            size,
            life: 0.18 + (i % 2) * 0.05,
            rot: a,
            delay: (i % 3) * 0.025,
          });
        }
        st.spawn(at, pal.core, {
          sprite: Sprite.zap,
          size: this.fit(1.0 * s, at, 0.3),
          grow: 1.5,
          life: 0.13,
          rot,
        });
        kit.sparks.emit(at, along, kit.count(12 + strength * 6), pal.core, {
          speed: 10,
          spread: 2.2,
          life: 0.3,
          size: 0.05,
          gravity: 2,
        });
        kit.glints(at, 3, 4, this.fit(0.3, at, 0.1), pal.body, 1);
        break;
      }
      case 'frost': {
        // frost takes the spot and stays a moment; shards fly off it and flakes drift down
        st.spawn(at, pal.body, {
          sprite: Sprite.frost,
          frames: 2,
          size: this.fit(0.95 * s, at, 0.3),
          grow: 1.55,
          life: 0.72,
          rot: kit.next() * 1.05,
        });
        st.spawn(at, pal.core, {
          sprite: Sprite.frost,
          size: this.fit(0.5 * s, at, 0.16),
          grow: 1.3,
          life: 0.5,
          rot: 0.5,
          delay: 0.06,
        });
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.3;
          _v.copy(_r)
            .multiplyScalar(Math.cos(a) * 4)
            .addScaledVector(_u, Math.sin(a) * 4 + 1.5)
            .addScaledVector(along, 2.5);
          st.spawn(at, i % 3 === 0 ? pal.core : pal.body, {
            sprite: Sprite.shard,
            size: this.fit((0.4 + (i % 3) * 0.12) * s, at, 0.14),
            life: 0.5,
            vel: _v,
            drag: 1.4,
            gravity: 7,
            rot: a,
            spin: i % 2 ? 6 : -6,
          });
        }
        for (let i = 0; i < kit.some(5); i++) {
          const a = i * 2.4;
          _v.set(Math.cos(a) * 1.2, 0.8, Math.sin(a) * 1.2);
          st.spawn(at, pal.core, {
            sprite: Sprite.flake,
            size: this.fit(0.16, at, 0.05),
            life: 0.8,
            vel: _v,
            drag: 1.5,
            gravity: 1.6,
            spin: i % 2 ? 2 : -2,
            delay: 0.05 * i,
          });
        }
        break;
      }
      case 'celestial': {
        st.spawn(at, pal.body, {
          sprite: Sprite.sunburst,
          size: this.fit(1.3 * s, at, 0.36),
          grow: 1.45,
          life: 0.3,
          rot: kit.next(),
          spin: 0.8,
        });
        // rings open one after another and keep opening
        for (let i = 0; i < 1 + strength; i++)
          st.spawn(at, i % 2 ? pal.core : pal.body, {
            sprite: Sprite.halo,
            frames: 2,
            size: this.fit(0.5 * s, at, 0.14),
            grow: 3.4 + i * 0.8,
            life: 0.46,
            delay: i * 0.085,
          });
        for (let i = 0; i < n; i++) {
          const a = rot + (i / n) * Math.PI * 2;
          _v.copy(_r)
            .multiplyScalar(Math.cos(a) * 5.5)
            .addScaledVector(_u, Math.sin(a) * 5.5);
          st.spawn(at, i % 2 ? pal.body : pal.core, {
            sprite: Sprite.ray,
            size: this.fit(0.7 * s, at, 0.22),
            stretch: 1.4,
            life: 0.28,
            vel: _v,
            drag: 3,
            rot: a,
          });
        }
        kit.glints(at, kit.some(5), 2.5, this.fit(0.32, at, 0.1), pal.body, 1);
        break;
      }
    }
  }

  // ----- catching the power-up --------------------------------------------------------------------------
  /**
   * The moment a sword power-up is caught. You run through a power-up, so it happens ahead of you
   * where you can see it: an arc of the form's own marks a few metres in front (`fwd` is the way
   * you face, flat), and a seal on the floor in the middle of it. Nothing is drawn against the lens.
   */
  pickup(form: FormName, feet: THREE.Vector3, fwd: THREE.Vector3) {
    const kit = this.kit,
      st = kit.stickers,
      pal = FORM_PALETTES[form];
    const yaw = Math.atan2(fwd.x, fwd.z);
    /** A point on the arc in front: `k` -1..1 across it, `rad` metres out, `h` above the floor (into _q). */
    const arc = (k: number, rad: number, h: number) => {
      const a = yaw + k * 1.75;
      return _q.set(feet.x + Math.sin(a) * rad, feet.y + h, feet.z + Math.cos(a) * rad);
    };
    // (fewer marks on the lower graphics tiers, never fewer than five)
    const N = Math.max(5, kit.some(9, 0.4));
    // the seal: on the floor ahead, where the eye falls
    _p.set(feet.x + fwd.x * 3.6, feet.y + 0.04, feet.z + fwd.z * 3.6);
    switch (form) {
      case 'inferno':
        // a wall of flame rises in an arc before you, then a second one behind it
        for (let k = 0; k < N; k++) {
          arc((k / (N - 1) - 0.5) * 2, 3.3, 0.3);
          kit.flames(_q, UP, 1, 5.5, 0.6, k % 3 === 0 ? pal.deep : pal.body, 0.25, k * 0.012);
          arc((k / (N - 1) - 0.5) * 1.8, 4.8, 0.3);
          kit.flames(_q, UP, 1, 6.5, 0.8, k % 2 ? pal.body : pal.core, 0.25, 0.1 + k * 0.012);
        }
        st.spawn(_p, pal.body, { sprite: Sprite.hex, size: 1.4, grow: 4.2, life: 0.6, normal: UP });
        st.spawn(_p, pal.core, { sprite: Sprite.hex, size: 0.8, grow: 3, life: 0.42, normal: UP, rot: 0.52 });
        _p.y += 0.3;
        kit.sparks.emit(_p, UP, kit.count(26), pal.core, {
          speed: 7,
          spread: 2,
          life: 0.8,
          size: 0.06,
          gravity: 2,
        });
        break;
      case 'void':
        // rifts stand open in an arc and fall in on a point ahead; the floor takes a dark seal
        _d.set(_p.x, feet.y + 1.25, _p.z);
        for (let k = 0; k < N - 1; k++) {
          arc((k / (N - 2) - 0.5) * 2, 3.4 + (k % 2) * 0.9, 1.0 + (k % 3) * 0.35);
          _v.subVectors(_d, _q).multiplyScalar(2.6);
          st.spawn(_q, pal.body, {
            sprite: Sprite.tear,
            frames: 2,
            size: 1.25,
            stretch: 1.2,
            life: 0.36,
            vel: _v,
            rot: Math.PI / 2 + (k % 2 ? 0.25 : -0.25),
            delay: k * 0.015,
          });
          _q.y -= 0.5;
          _v.multiplyScalar(1.25);
          st.spawn(_q, k % 2 ? pal.ink : pal.deep, {
            sprite: Sprite.mote,
            size: 0.3,
            grow: 0.3,
            life: 0.32,
            vel: _v,
          });
        }
        st.spawn(_d, pal.body, {
          sprite: Sprite.implode,
          size: this.fit(2.8, _d, 0.5),
          grow: 0.25,
          life: 0.3,
        });
        st.spawn(_d, pal.ink, { sprite: Sprite.dot, size: 0.5, grow: 0.3, life: 0.4, delay: 0.1 });
        st.spawn(_p, pal.deep, { sprite: Sprite.gring, size: 3.8, grow: 0.45, life: 0.44, normal: UP });
        st.spawn(_p, pal.body, {
          sprite: Sprite.halo,
          frames: 2,
          size: 0.8,
          grow: 6,
          life: 0.45,
          normal: UP,
          delay: 0.28,
        });
        break;
      case 'lightning':
        // bolts strike down in an arc before you, one after another; the floor rings
        for (let k = 0; k < N - 2; k++) {
          arc((k / (N - 3) - 0.5) * 2, 3.5 + (k % 2) * 0.8, 1.45);
          st.spawn(_q, k % 3 === 0 ? pal.core : pal.body, {
            sprite: Sprite.bolt,
            frames: 3,
            size: 2.8,
            life: 0.22,
            rot: -Math.PI / 2 + (k % 2 ? 0.14 : -0.14),
            delay: k * 0.03,
          });
          _q.y = feet.y + 0.05;
          st.spawn(_q, pal.core, {
            sprite: Sprite.zap,
            size: 0.8,
            grow: 1.6,
            life: 0.16,
            normal: UP,
            delay: k * 0.03 + 0.05,
          });
        }
        st.spawn(_p, pal.body, { sprite: Sprite.halo, frames: 2, size: 1.2, grow: 5, life: 0.5, normal: UP });
        st.spawn(_p, pal.core, { sprite: Sprite.hex, size: 0.8, grow: 3, life: 0.4, normal: UP, rot: 0.52 });
        _p.y += 0.4;
        kit.sparks.emit(_p, UP, kit.count(26), pal.core, {
          speed: 9,
          spread: 2.4,
          life: 0.4,
          size: 0.05,
          gravity: 3,
        });
        break;
      case 'frost':
        // frost runs out across the floor ahead and flakes hang in the air
        for (let k = 0; k < N - 2; k++) {
          arc((k / (N - 3) - 0.5) * 2, 3.4, 0.04);
          st.spawn(_q, k % 2 ? pal.core : pal.body, {
            sprite: Sprite.frost,
            frames: 2,
            size: 1.1,
            grow: 1.6,
            life: 0.8,
            normal: UP,
            rot: k,
            delay: k * 0.03,
          });
          _q.y += 1.2 + (k % 3) * 0.3;
          _v.set(0, -0.4, 0);
          st.spawn(_q, pal.core, {
            sprite: Sprite.flake,
            size: 0.22,
            life: 0.9,
            vel: _v,
            gravity: 0.8,
            spin: k % 2 ? 2 : -2,
          });
        }
        st.spawn(_p, pal.body, { sprite: Sprite.hex, size: 1.4, grow: 4.2, life: 0.6, normal: UP });
        break;
      case 'celestial':
        // rings rise from the seal, one inside the next, and light stands up round it
        for (let k = 0; k < 4; k++) {
          _q.set(_p.x, feet.y + 0.05 + k * 0.45, _p.z);
          _v.set(0, 1.4, 0);
          st.spawn(_q, k % 2 ? pal.core : pal.body, {
            sprite: Sprite.halo,
            frames: 2,
            size: 1.6,
            grow: 3.2 - k * 0.3,
            life: 0.6,
            normal: UP,
            vel: _v,
            delay: k * 0.07,
          });
        }
        for (let k = 0; k < N - 2; k++) {
          arc((k / (N - 3) - 0.5) * 2, 3.6, 0.9);
          _v.set(0, 3.5, 0);
          st.spawn(_q, k % 2 ? pal.body : pal.core, {
            sprite: Sprite.ray,
            size: 1.3,
            stretch: 1.3,
            life: 0.4,
            vel: _v,
            drag: 2,
            rot: Math.PI / 2,
            delay: k * 0.02,
          });
        }
        break;
    }
  }

  // ----- the blade takes or loses a form --------------------------------------------------------------
  /**
   * A short flourish along the blade as it changes form. `to` is the form it takes (null when it
   * returns to the plain blade, in which case `from` falls away from it).
   */
  flourish(
    from: FormName | null,
    to: FormName | null,
    base: THREE.Vector3,
    tip: THREE.Vector3,
    vel: THREE.Vector3,
  ) {
    const kit = this.kit,
      st = kit.stickers;
    this.basis();
    _d.subVectors(tip, base);
    _n.copy(kit.camera.position).sub(base).normalize();
    _q.crossVectors(_d, _n).normalize();
    if (from && !to) {
      // the old form falls away: its last particles drop off the blade
      const pal = FORM_PALETTES[from];
      for (let i = 0; i < 6; i++) {
        _p.copy(base).addScaledVector(_d, 0.15 + i * 0.15);
        _v.copy(vel)
          .addScaledVector(_q, i % 2 ? 0.5 : -0.5)
          .addScaledVector(UP, 0.3);
        st.spawn(_p, i % 2 ? pal.body : pal.deep, {
          sprite: from === 'frost' ? Sprite.flake : from === 'void' ? Sprite.mote : Sprite.ember,
          size: 0.06,
          grow: 0.4,
          life: 0.5,
          vel: _v,
          gravity: 3,
          delay: i * 0.02,
        });
      }
      return;
    }
    if (!to) return;
    const pal = FORM_PALETTES[to];
    // the form runs up the blade from the guard: one mark per step, alternating sides
    const steps = 7;
    for (let i = 0; i < steps; i++) {
      const u = 0.08 + (i / (steps - 1)) * 0.92;
      const side = i % 2 ? 1 : -1;
      _p.copy(base)
        .addScaledVector(_d, u)
        .addScaledVector(_q, side * 0.03);
      _v.copy(vel).addScaledVector(_q, side * 0.9);
      const delay = i * 0.028;
      const rot = kit.screenRot(_q) + (side > 0 ? 0 : Math.PI);
      switch (to) {
        case 'inferno':
          st.spawn(_p, i % 3 ? pal.body : pal.deep, {
            sprite: Sprite.flame,
            frames: 3,
            size: 0.2,
            grow: 1.4,
            life: 0.3,
            vel: _v,
            rot,
            delay,
          });
          break;
        case 'void':
          _p.addScaledVector(_q, side * 0.24);
          _v.copy(vel).addScaledVector(_q, -side * 0.9);
          st.spawn(_p, i % 2 ? pal.ink : pal.body, {
            sprite: Sprite.mote,
            size: 0.09,
            grow: 0.3,
            life: 0.3,
            vel: _v,
            delay,
          });
          break;
        case 'lightning':
          st.spawn(_p, i % 3 ? pal.body : pal.core, {
            sprite: Sprite.bolt,
            frames: 3,
            size: 0.3,
            life: 0.16,
            vel,
            rot: rot + (kit.next() - 0.5),
            delay,
          });
          break;
        case 'frost':
          st.spawn(_p, i % 2 ? pal.core : pal.body, {
            sprite: Sprite.shard,
            size: 0.16,
            life: 0.36,
            vel: _v,
            drag: 3,
            rot,
            delay,
          });
          break;
        case 'celestial':
          st.spawn(_p, i % 2 ? pal.core : pal.body, {
            sprite: Sprite.ray,
            size: 0.24,
            stretch: 1.3,
            life: 0.3,
            vel: _v,
            drag: 3,
            rot,
            delay,
          });
          break;
      }
    }
    // and a mark of the form at the point of the blade as it settles
    _p.copy(tip);
    st.spawn(_p, pal.body, {
      sprite:
        to === 'frost'
          ? Sprite.frost
          : to === 'void'
            ? Sprite.implode
            : to === 'lightning'
              ? Sprite.zap
              : to === 'celestial'
                ? Sprite.halo
                : Sprite.star,
      frames: to === 'celestial' || to === 'frost' ? 2 : to === 'inferno' ? 4 : 1,
      size: 0.2,
      grow: to === 'void' ? 0.3 : 2.2,
      life: 0.3,
      vel,
      delay: 0.2,
    });
  }

  // ----- a Forward Wave in flight ---------------------------------------------------------------------
  /** The void's wave drags a rift behind it: call at a steady cadence with its position and travel. */
  wave(at: THREE.Vector3, back: THREE.Vector3, step: number) {
    const kit = this.kit,
      st = kit.stickers,
      pal = FORM_PALETTES.void;
    if (kit.eyeDist(at) < 1.2) return;
    st.spawn(at, pal.body, {
      sprite: Sprite.tear,
      frames: 2,
      size: this.fit(1.5, at, 0.3),
      stretch: 1.25,
      life: 0.3,
      rot: kit.screenRot(back) + (step % 2 ? 0.2 : -0.2),
    });
    kit.flames(at, back, 1, 4, 0.9, step % 2 ? pal.body : pal.deep, 1.1);
    this.basis();
    _p.copy(at)
      .addScaledVector(_u, step % 2 ? 0.7 : -0.5)
      .addScaledVector(back, 0.4);
    _v.subVectors(at, _p).multiplyScalar(3.5);
    st.spawn(_p, pal.ink, {
      sprite: Sprite.mote,
      size: this.fit(0.3, at, 0.07),
      grow: 0.3,
      life: 0.26,
      vel: _v,
    });
  }
}
