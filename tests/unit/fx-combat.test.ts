/** Combat effects: slash profiles, the camera's response, the destruction budget, and the kit's cleanup. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { PresentationEvents, Strength } from '../../src/core/presentation';
import { feelWeight, hitFeel, swingFeel } from '../../src/fx/feel';
import { FORM_NAMES, FORM_PALETTES, paletteOf } from '../../src/fx/forms';
import { Sprite } from '../../src/fx/Fx';
import { FxKit } from '../../src/fx/FxKit';
import { DESTRUCTION_BUDGET, destroyDetail, ImpactFx } from '../../src/fx/ImpactFx';
import { SlashFx } from '../../src/fx/SlashFx';
import { envelope, SLASH_KINDS, SLASH_PROFILES, slashShape } from '../../src/fx/slashProfiles';
import { SWORD_FORM_LOOKS } from '../../src/character/SwordForms';

describe('slash profiles', () => {
  it('each attack has its own shape: a wide sweep, a narrow cut, a long draw-cut, a ring', () => {
    const P = SLASH_PROFILES;
    // horizontal is the widest stroke, vertical the narrowest and the hottest
    for (const k of SLASH_KINDS) {
      expect(P.horizontal.width).toBeGreaterThanOrEqual(P[k].width);
      expect(P.vertical.width).toBeLessThanOrEqual(P[k].width);
    }
    expect(P.vertical.hot).toBe(1);
    // the running slash is the longest: it starts before the blade and runs on after it
    for (const k of SLASH_KINDS) {
      expect(P.running.lead + P.running.follow).toBeGreaterThanOrEqual(P[k].lead + P[k].follow);
      expect(P.running.reach).toBeGreaterThanOrEqual(P[k].reach);
    }
    // only the aerial sweep closes into a ring, most of a full turn
    expect(SLASH_KINDS.filter((k) => P[k].ring > 0)).toEqual(['aerial']);
    expect(P.aerial.ring).toBeGreaterThan(0.75);
    // the diagonal is a wedge: its belly sits early
    expect(P.diagonal.belly).toBeLessThan(0.4);
    // no two attacks share a silhouette
    const sig = SLASH_KINDS.map((k) =>
      [P[k].width, P[k].belly, P[k].taper, P[k].follow, P[k].ring].join('/'),
    );
    expect(new Set(sig).size).toBe(5);
  });

  it('the thickness envelope is pointed at both ends and full at the belly', () => {
    for (const k of SLASH_KINDS) {
      const p = SLASH_PROFILES[k];
      expect(envelope(0, p)).toBeCloseTo(0, 5);
      expect(envelope(1, p)).toBeCloseTo(0, 5);
      expect(envelope(p.belly, p)).toBeCloseTo(1, 5);
    }
  });

  it('strength scales the stroke: light is clean, heavy adds an echo and a brighter edge, special is the form', () => {
    for (let kind = 0; kind < 5; kind++) {
      const l = slashShape(kind, 1, 'base'),
        h = slashShape(kind, 2, 'base'),
        s = slashShape(kind, 3, 'void');
      expect([l.echoes, h.echoes, s.echoes]).toEqual([0, 1, 2]);
      expect(h.scale).toBeGreaterThan(l.scale * 1.2);
      expect(s.scale).toBeGreaterThan(h.scale);
      expect(h.edge).toBeGreaterThan(l.edge);
      expect(s.edge).toBeGreaterThanOrEqual(h.edge);
      expect(h.linger).toBeGreaterThan(l.linger);
      expect(h.tail).toBeLessThan(l.tail);
      expect([l.form, s.form]).toEqual([0, 2]);
    }
    // extra reach draws a longer stroke; the Lightning special is the long Energy Blade
    expect(slashShape(0, 1, 'base', 3).scale).toBeGreaterThan(slashShape(0, 1, 'base', 0).scale);
    expect(slashShape(0, 3, 'lightning').scale).toBeGreaterThan(slashShape(0, 3, 'inferno').scale);
  });

  it('the trail draws one stroke for a light swing, echoes for heavier ones, and stays inside the view', () => {
    const fx = new SlashFx();
    const arcs = (fx as unknown as { arcs: { pos: Float32Array; live: boolean }[] }).arcs;
    let serial = 0;
    for (let kind = 0; kind < 5; kind++)
      for (const strength of [1, 2, 3] as Strength[]) {
        fx.clear();
        const form = strength === 3 ? 'frost' : 'base';
        const shape = fx.spawn({
          pose: { kind, mirror: kind % 2 ? -1 : 1, low: false, fromSheath: false } as never,
          serial: ++serial,
          strength,
          form,
          reach: 0,
          colors: strength === 3 ? FORM_PALETTES.frost.hex : null,
        });
        expect(shape).not.toBeNull();
        const live = fx.debugLive();
        expect(live.length).toBe(strength);
        expect(live.filter((a) => a.echo).length).toBe(strength - 1);
        // echoes run behind the stroke
        expect(Math.max(...live.map((a) => a.delay))).toBe(
          strength === 1 ? 0 : (strength - 1) * shape!.echoDelay,
        );
        expect(live.find((a) => !a.echo)!.form).toBe(strength === 3 ? 4 : 0);
        for (const arc of arcs.filter((a) => a.live))
          for (let i = 0; i < arc.pos.length; i += 3) {
            expect(Math.abs(arc.pos[i]), `kind ${kind} x`).toBeLessThan(1.45);
            expect(Math.abs(arc.pos[i + 1]), `kind ${kind} y`).toBeLessThan(1.0);
          }
        // a second spawn for the same swing is ignored
        expect(
          fx.spawn({
            pose: { kind, mirror: 1, low: false, fromSheath: false } as never,
            serial,
            strength,
            form,
            reach: 0,
          }),
        ).toBeNull();
      }
    // strokes expire on their own
    fx.update(2, -1, -1);
    fx.update(2, -1, -1);
    expect(fx.liveCount).toBe(0);
  });

  it('the aerial stroke circles the middle of the view and leaves it clear', () => {
    const fx = new SlashFx();
    fx.spawn({
      pose: { kind: 4, mirror: 1, low: false, fromSheath: false } as never,
      serial: 1,
      strength: 2,
      form: 'base',
      reach: 0,
    });
    const arc = (fx as unknown as { arcs: { pos: Float32Array }[] }).arcs[0];
    let min = Infinity;
    for (let i = 0; i < arc.pos.length; i += 3)
      min = Math.min(min, Math.hypot(arc.pos[i], arc.pos[i + 1] - 0.06));
    expect(min).toBeGreaterThan(0.12);
    // light and special rings too
    for (const strength of [1, 3] as Strength[]) {
      const f = new SlashFx();
      f.spawn({
        pose: { kind: 4, mirror: -1, low: false, fromSheath: false } as never,
        serial: 1,
        strength,
        form: 'base',
        reach: 0,
      });
      const a = (f as unknown as { arcs: { pos: Float32Array }[] }).arcs[0];
      let m = Infinity;
      for (let i = 0; i < a.pos.length; i += 3) m = Math.min(m, Math.hypot(a.pos[i], a.pos[i + 1] - 0.06));
      expect(m, `strength ${strength}`).toBeGreaterThan(0.12);
    }
  });
});

describe('sword form palettes', () => {
  it('every form draws in the colours the blade wears, and the plain blade in the accent', () => {
    for (const f of FORM_NAMES) {
      expect(FORM_PALETTES[f].body.getHex()).toBe(SWORD_FORM_LOOKS[f].body);
      expect(FORM_PALETTES[f].hex).toEqual({
        core: SWORD_FORM_LOOKS[f].core,
        body: SWORD_FORM_LOOKS[f].body,
        deep: SWORD_FORM_LOOKS[f].deep,
        ink: SWORD_FORM_LOOKS[f].ink,
      });
    }
    expect(new Set(FORM_NAMES.map((f) => FORM_PALETTES[f].body.getHex())).size).toBe(5);
    const accent = new THREE.Color(0x3366cc);
    expect(paletteOf('base', accent).body.getHex()).toBe(0x3366cc);
    expect(paletteOf('void', accent)).toBe(FORM_PALETTES.void);
  });
});

describe('camera response', () => {
  it('heavy and special swings are clearly stronger than light ones, along the cut', () => {
    const l = swingFeel(1, 1, 0),
      h = swingFeel(2, 1, 0),
      s = swingFeel(3, 1, 0);
    expect(feelWeight(h)).toBeGreaterThan(feelWeight(l) * 3);
    expect(feelWeight(s)).toBeGreaterThan(feelWeight(h) * 1.3);
    // a light swing barely moves the view and never punches the lens
    expect(l.fov).toBe(0);
    expect(Math.abs(l.dutch)).toBeLessThan(0.15);
    // the kick follows the cut: a sideways cut tips the horizon, a downward one nods down
    expect(Math.sign(swingFeel(2, 1, 0).dutch)).toBe(-Math.sign(swingFeel(2, -1, 0).dutch));
    expect(swingFeel(2, 0, -1).nod).toBeLessThan(0);
    expect(swingFeel(2, 0, -1).dutch).toBeCloseTo(0, 6);
    // only a special carries a colour fringe
    expect([l.fringe, h.fringe]).toEqual([0, 0]);
    expect(s.fringe).toBeGreaterThan(0);
    // a swing alone never stops time or shakes
    for (const f of [l, h, s]) expect([f.stop, f.shake, f.frame]).toEqual([0, 0, 0]);
  });

  it('hit-stop only on heavy connects; chain reactions never move the camera', () => {
    const hit = (strength: Strength, by: 'sword' | 'body' | 'chain' = 'sword', role = 'prop' as const) =>
      hitFeel({ strength, role, by, power: 0.6, dx: 1, dy: 0 });
    expect(hit(1).stop).toBe(0);
    expect(hit(1).shake).toBe(0);
    expect(hit(2).stop).toBeGreaterThan(0);
    expect(hit(3).stop).toBeGreaterThan(hit(2).stop);
    expect(hit(3).stop).toBeLessThanOrEqual(0.08);
    expect(hit(1, 'body').stop).toBe(0);
    expect(hit(1, 'body').shake).toBe(0);
    expect(feelWeight(hit(1, 'body'))).toBeLessThan(feelWeight(hit(1)));
    expect(feelWeight(hit(1, 'chain'))).toBe(0);
    expect(feelWeight(hit(2))).toBeGreaterThan(feelWeight(hit(1)) * 2);
    expect(feelWeight(hit(3))).toBeGreaterThan(feelWeight(hit(2)));
    // only specials fringe; shake is a single small impulse, never large
    expect([hit(1).fringe, hit(2).fringe]).toEqual([0, 0]);
    expect(hit(3).fringe).toBeGreaterThan(0);
    for (const s of [1, 2, 3] as Strength[]) expect(hit(s).shake).toBeLessThanOrEqual(0.25);
    // a guardian answers harder than a prop
    const g = hitFeel({ strength: 2, role: 'guardian', by: 'sword', power: 0.6, dx: 1, dy: 0 });
    expect(feelWeight(g)).toBeGreaterThan(feelWeight(hit(2)));
    expect(g.frame).toBeGreaterThan(0);
  });
});

// ----- the destruction budget, against a kit that only counts ------------------------------------------
function countingKit() {
  const spawned: number[] = [];
  let particles = 0;
  const stickers = {
    spawn: (_p: unknown, _c: unknown, o: { sprite: number }) => spawned.push(o.sprite),
    clear: () => (spawned.length = 0),
  };
  const sparks = {
    emit: (_p: unknown, _d: unknown, n: number) => (particles += n),
    clear: () => (particles = 0),
  };
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 0);
  camera.updateMatrixWorld();
  const kit = new FxKit({
    stickers: stickers as never,
    sparks: sparks as never,
    slash: new SlashFx(),
    camera,
    post: {} as never,
    density: () => 1,
    eyeDist: (at) => at.distanceTo(camera.position),
    dust: new THREE.Color(0xf6f2e6),
    carry: new THREE.Vector3(),
  });
  return { kit, spawned, particles: () => particles };
}
const destroyEvent = (o: Partial<PresentationEvents['destroy']>): PresentationEvents['destroy'] => ({
  index: 0,
  kind: 'column',
  role: 'structure',
  mat: 'stone',
  behaviour: 'collapse',
  profile: null,
  group: 0,
  at: new THREE.Vector3(0, 1, -8),
  along: new THREE.Vector3(1, 0, 0),
  by: 'sword',
  power: 0.6,
  form: 'base',
  opensPath: false,
  dist: 8,
  ...o,
});

describe('destruction effects', () => {
  it('detail falls with distance and inside a cascade', () => {
    expect(destroyDetail('sword', 5, 0)).toBe('full');
    expect(destroyDetail('body', 50, 0)).toBe('medium');
    expect(destroyDetail('sword', 90, 0)).toBe('none');
    expect(destroyDetail('chain', 5, 1)).toBe('medium');
    expect(destroyDetail('chain', 5, 2)).toBe('cheap');
    expect(destroyDetail('chain', 5, 4)).toBe('medium');
    expect(destroyDetail('chain', 50, 1)).toBe('cheap');
  });

  it('a cascade of ten pieces does not fire ten full effects', () => {
    const { kit, spawned } = countingKit();
    const fx = new ImpactFx(kit);
    const pal = paletteOf('base', new THREE.Color(0xff9a3c));
    const accent = new THREE.Color(0xff9a3c);
    // the piece the blade breaks gets the full effect
    expect(fx.destroy(destroyEvent({}), pal, accent)).toBe('full');
    const one = spawned.length;
    expect(one).toBeGreaterThan(12);
    expect(one).toBeLessThanOrEqual(DESTRUCTION_BUDGET.sprites.full);
    // nine more come down as a chain, a few hundredths of a second apart
    const levels: string[] = [];
    let chain = 0;
    for (let i = 0; i < 9; i++) {
      fx.now += 0.075;
      const before = spawned.length;
      const d = fx.destroy(destroyEvent({ by: 'chain', at: new THREE.Vector3(i - 4, 1, -8) }), pal, accent);
      levels.push(d);
      const n = spawned.length - before;
      expect(n, `piece ${i} (${d})`).toBeLessThanOrEqual(DESTRUCTION_BUDGET.sprites[d]);
      chain += n;
    }
    expect(levels.filter((d) => d === 'full')).toHaveLength(0);
    expect(levels.filter((d) => d === 'medium').length).toBeLessThanOrEqual(3);
    expect(levels.filter((d) => d === 'cheap').length).toBeGreaterThanOrEqual(6);
    // all nine together cost a fraction of the nine full effects they would otherwise have been
    expect(chain).toBeLessThan(one * 9 * 0.25);
    expect(chain).toBeLessThanOrEqual(
      3 * DESTRUCTION_BUDGET.sprites.medium + 6 * DESTRUCTION_BUDGET.sprites.cheap,
    );
    // a new cascade later starts its count again
    fx.now += 2;
    expect(fx.destroy(destroyEvent({ by: 'chain' }), pal, accent)).toBe('medium');
  });

  it('a wall breach throws explosions, a shock, flame, a dust sheet and settling dust; an explosive group detonates', () => {
    const { kit, spawned } = countingKit();
    const fx = new ImpactFx(kit);
    const pal = paletteOf('base', new THREE.Color(0xff9a3c));
    const accent = new THREE.Color(0xff9a3c);
    fx.destroy(
      destroyEvent({
        kind: 'wall',
        opensPath: true,
        behaviour: null,
        at: new THREE.Vector3(0, 1.6, -3),
        dist: 3,
      }),
      pal,
      accent,
    );
    const of = (s: number) => spawned.filter((x) => x === s).length;
    expect(of(Sprite.burst)).toBeGreaterThanOrEqual(3);
    expect(of(Sprite.shock)).toBeGreaterThanOrEqual(1);
    expect(of(Sprite.flame)).toBeGreaterThanOrEqual(3);
    expect(of(Sprite.dustwall)).toBeGreaterThanOrEqual(2);
    expect(of(Sprite.settle)).toBeGreaterThanOrEqual(2);
    expect(of(Sprite.chunk)).toBeGreaterThanOrEqual(3);
    // far away an opening wall is still seen, cheaply
    spawned.length = 0;
    expect(fx.destroy(destroyEvent({ kind: 'wall', opensPath: true, dist: 90 }), pal, accent)).toBe('cheap');
    expect(spawned.length).toBeLessThanOrEqual(DESTRUCTION_BUDGET.sprites.cheap);
    // the explosion of an explosive group: fire, two shocks, rising smoke
    spawned.length = 0;
    fx.destroy(
      destroyEvent({ kind: 'blastBarrel', role: 'prop', mat: 'wood', behaviour: 'explode', by: 'body' }),
      pal,
      accent,
    );
    expect(of(Sprite.burst)).toBeGreaterThanOrEqual(2);
    expect(of(Sprite.shock)).toBe(2);
    expect(of(Sprite.flame)).toBeGreaterThanOrEqual(6);
    expect(of(Sprite.settle)).toBe(3);
    expect(ImpactFx.explosive(destroyEvent({ kind: 'blastBarrel' }))).toBe(true);
    expect(ImpactFx.explosive(destroyEvent({ behaviour: 'burst' }))).toBe(false);
    // a charge (the world layer's blast barrel) detonates in full even when a chain sets it off
    spawned.length = 0;
    fx.now += 5;
    fx.destroy(destroyEvent({ by: 'chain' }), pal, accent);
    fx.now += 0.05;
    const charge = destroyEvent({
      kind: 'blastBarrel' as never,
      role: 'prop',
      mat: 'metal',
      behaviour: null,
      by: 'chain',
    });
    expect(fx.destroy(charge, pal, accent)).toBe('full');
    expect(of(Sprite.burst)).toBeGreaterThanOrEqual(2);
    expect(of(Sprite.shock)).toBe(2);
    expect(ImpactFx.explosive(charge)).toBe(true);
  });

  it('each material throws its own debris', () => {
    const { kit, spawned } = countingKit();
    const fx = new ImpactFx(kit);
    const pal = paletteOf('base', new THREE.Color(0xff9a3c));
    const accent = new THREE.Color(0xff9a3c);
    const own = {
      wood: Sprite.splinter,
      glass: Sprite.pane,
      stone: Sprite.chunk,
      metal: Sprite.scrap,
      energy: Sprite.zap,
    } as const;
    for (const mat of ['wood', 'glass', 'stone', 'metal', 'energy'] as const) {
      spawned.length = 0;
      fx.destroy(destroyEvent({ kind: 'crate', role: 'prop', mat, behaviour: null }), pal, accent);
      expect(spawned, mat).toContain(own[mat]);
      for (const other of Object.values(own))
        if (other !== own[mat]) expect(spawned, mat).not.toContain(other);
    }
  });

  it('a guardian hit is directional, staggers, and rings the ground only when heavy', () => {
    const { kit, spawned } = countingKit();
    const fx = new ImpactFx(kit);
    const pal = paletteOf('base', new THREE.Color(0xff9a3c));
    const accent = new THREE.Color(0xff9a3c);
    const hit = (
      strength: Strength,
      o: Partial<PresentationEvents['hit']> = {},
    ): PresentationEvents['hit'] => ({
      index: 0,
      target: 'sentinel',
      role: 'guardian',
      mat: 'stone',
      at: new THREE.Vector3(0, 1.1, -2.6),
      normal: new THREE.Vector3(0, 1, 0),
      along: new THREE.Vector3(-1, 0, 0),
      power: 0.6,
      strength,
      form: 'base',
      by: 'sword',
      bullseye: false,
      ...o,
    });
    fx.hit(hit(1), pal, accent);
    expect(spawned).toContain(Sprite.speed);
    expect(spawned).toContain(Sprite.stagger);
    expect(spawned).not.toContain(Sprite.gring);
    const light = spawned.length;
    spawned.length = 0;
    fx.hit(hit(2), pal, accent);
    expect(spawned).toContain(Sprite.gring);
    expect(spawned).toContain(Sprite.crack);
    expect(spawned).toContain(Sprite.cutmark);
    expect(spawned).toContain(Sprite.halftone);
    expect(spawned.length).toBeGreaterThan(light);
    // a prop stays light; a chain reaction has no blow at all
    spawned.length = 0;
    fx.hit(hit(1, { target: 'crate', role: 'prop', mat: 'wood' }), pal, accent);
    expect(spawned.length).toBeLessThanOrEqual(3);
    spawned.length = 0;
    fx.hit(hit(1, { by: 'chain' }), pal, accent);
    expect(spawned.length).toBe(0);
  });
});

describe('effects kit', () => {
  it('counts scale with density and variation is a fixed sequence', () => {
    const a = countingKit().kit,
      b = countingKit().kit;
    expect(a.count(10)).toBe(10);
    expect(a.count(0.2)).toBe(1);
    const seq = [a.next(), a.next(), a.next()];
    expect([b.next(), b.next(), b.next()]).toEqual(seq);
    expect(new Set(seq).size).toBe(3);
  });

  it('nothing is drawn against the lens: an explosion beside the eye is skipped, a near one is small', () => {
    const { kit, spawned } = countingKit();
    kit.burst(new THREE.Vector3(0, 1.6, -0.5), 3, new THREE.Color(1, 1, 1));
    expect(spawned.length).toBe(0);
    kit.burst(new THREE.Vector3(0, 1.6, -4), 3, new THREE.Color(1, 1, 1), true);
    expect(spawned).toEqual([Sprite.burst, Sprite.spikes]);
  });
});
