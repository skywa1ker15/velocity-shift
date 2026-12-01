/**
 * The composed world at run time: destruction cascades and comic events for one loaded course.
 *
 * Game.ts owns one of these and calls it from a few marked lines (`// world-variety:`): attach on
 * load, tick after every simulation tick, frame every rendered frame, detach on unload. Everything
 * else (subscriptions, scoring, the lettering layer) lives here, so the shared hub stays small.
 *
 * Tick side (deterministic): the cascade breaks scheduled pieces through `sim.cutObject`, and the
 * comic director scores what happened on the simulation clock. Frame side: the lettering layer.
 */
import type * as THREE from 'three';
import { ComicDirector, type ComicEvent, type ComicCategory, type Tier } from '../../comic/ComicDirector';
import { ComicLayer } from '../../comic/ComicLayer';
import { breakableCentre } from '../../gameplay/breakables';
import type { Simulation } from '../../gameplay/Simulation';
import { MoveState } from '../../movement/types';
import type { LevelData } from '../types';
import { DestructionCascade } from './cascade';
import { worldOf, type WorldPlan } from './compose';
import type { PropGroup } from './props';

/** Sword cuts within this many seconds of each other form a chain (the simulation's combo window). */
const CUT_CHAIN = 1.6;

const RUNTIMES = new WeakMap<Simulation, WorldRuntime>();
/** The runtime attached to a simulation (the destruction layer reads cascade state through it). */
export const worldRuntimeFor = (sim: Simulation): WorldRuntime | null => RUNTIMES.get(sim) ?? null;

export class WorldRuntime {
  director = new ComicDirector();
  private fired = 0;
  private layer: ComicLayer | null = null;
  private sim: Simulation | null = null;
  private data: LevelData | null = null;
  private plan: WorldPlan | undefined;
  private cascade: DestructionCascade | null = null;
  private off: (() => void)[] = [];
  private chaining = false;
  private cutChain = 0;
  private lastCut = -1e9;
  private motionKey = '';
  /** Comic events for whoever else wants them (VFX: impact frames, hit-stop, in-world sprites). */
  onComic: ((ev: ComicEvent) => void) | null = null;
  /** The run pass: a world-flip volume was entered (the camera turns the world over). */
  onFlip: ((dir: 1 | -1) => void) | null = null;
  /** Which run-pass words and flips have gone off in this zone (each goes off once). */
  private marksDone = new Set<string>();

  /** Start for a freshly built simulation. `parent` hosts the lettering layer. */
  attach(sim: Simulation, data: LevelData, seed: number, parent: HTMLElement | null) {
    this.detach();
    this.sim = sim;
    RUNTIMES.set(sim, this);
    this.data = data;
    this.plan = worldOf(data);
    this.cascade = this.plan ? new DestructionCascade(this.plan.groups, data.breakables.length) : null;
    this.director = new ComicDirector(seed);
    if (parent && !this.layer) this.layer = new ComicLayer(parent);
    this.layer?.clear();
    this.off.push(
      this.director.events.on('comic', (ev) => {
        this.layer?.show(ev);
        this.onComic?.(ev);
      }),
    );
    const pl = sim.player,
      ev = pl.events;
    const at = (): [number, number, number] => [pl.pos.x, pl.pos.y, pl.pos.z];
    const d = this.director;
    this.off.push(
      ev.on('jump', () => d.move('jump', at())),
      ev.on('doubleJump', () => d.move('doubleJump', at())),
      ev.on('dash', () => d.move('dash', at())),
      ev.on('wallRunStart', () => d.move('wallRun', at())),
      ev.on('wallJump', () => d.move('wallJump', at())),
      ev.on('slideStart', () => d.move('slide', at())),
      ev.on('vault', () => d.move('vault', at())),
      ev.on('land', ({ speed }) => d.landed(at(), speed)),
      sim.events.on('break', ({ index, by }) => this.onBreak(index, by)),
    );
  }

  private onBreak(index: number, by: 'sword' | 'body') {
    const sim = this.sim!,
      pl = sim.player;
    const def = sim.data.breakables[index];
    if (!def) return;
    const c = breakableCentre(def);
    const t = sim.stats.ticks / 120;
    const hv = Math.hypot(pl.vel.x, pl.vel.z);
    const dir: [number, number] = hv > 0.5 ? [pl.vel.x / hv, pl.vel.z / hv] : [0, 1];
    this.cascade?.onBreak(index, sim.stats.ticks, dir);
    if (by === 'sword') {
      this.cutChain = t - this.lastCut <= CUT_CHAIN ? this.cutChain + 1 : 1;
      this.lastCut = t;
    }
    this.director.broke({
      by: this.chaining ? 'chain' : by,
      pos: [c.x, c.y, c.z],
      combo: this.cutChain,
      air: !pl.grounded && pl.state !== MoveState.WallRun,
      wall: pl.state === MoveState.WallRun,
      dir,
    });
  }

  /** True while the cascade is breaking a follower (the break event being emitted is a chain break). */
  get chainBreak() {
    return this.chaining;
  }
  /** The prop group breakable `i` belongs to (null: a single object). */
  groupOf(i: number) {
    return this.cascade?.groupAt(i) ?? null;
  }
  /** Breakables the cascade is about to break (they show cracks until then). */
  waiting(): number[] {
    return this.cascade?.waitingIndices() ?? [];
  }
  /** The explosive charge whose blast broke (or is about to break) breakable `i`; -1: none. */
  blastSource(i: number): number {
    return this.cascade?.blastSource(i) ?? -1;
  }

  /** After every simulation tick. */
  tick(sim: Simulation) {
    if (sim !== this.sim) return;
    const pl = sim.player;
    if (this.cascade) {
      const done = this.cascade.tick(
        sim.stats.ticks,
        (i) => sim.broken[i] || !sim.breakPresent[i],
        (i) => {
          this.chaining = true;
          sim.cutObject(i, 'body');
          this.chaining = false;
        },
      );
      for (const g of done) this.reportCascade(g.group, g.count);
    }
    // the run pass: comic words and world flips where the runner reaches them
    const d = this.data;
    if (d && (d.comics || d.flips)) {
      const inside = (p: number[], s: number[]) =>
        Math.abs(pl.pos.x - p[0]) < s[0] / 2 &&
        Math.abs(pl.pos.y + 1 - p[1]) < s[1] / 2 + 1 &&
        Math.abs(pl.pos.z - p[2]) < s[2] / 2;
      d.comics?.forEach((c, i) => {
        const k = 'c' + i;
        if (!this.marksDone.has(k) && inside(c.p, c.s)) {
          this.marksDone.add(k);
          this.onComic?.(this.fire('trick', 3, c.word, [c.p[0], c.p[1] + 1, c.p[2]], false));
        }
      });
      d.flips?.forEach((f, i) => {
        const k = 'f' + i;
        if (!this.marksDone.has(k) && inside(f.p, f.s)) {
          this.marksDone.add(k);
          this.onFlip?.(f.dir);
        }
      });
    }
    this.director.sample({
      tick: sim.stats.ticks,
      grounded: pl.grounded,
      speed: Math.hypot(pl.vel.x, pl.vel.z),
      pos: [pl.pos.x, pl.pos.y, pl.pos.z],
      vel: [pl.vel.x, pl.vel.y, pl.vel.z],
      wallRunning: pl.state === MoveState.WallRun,
      dashing: pl.state === MoveState.Dash,
    });
  }

  private reportCascade(g: PropGroup, count: number) {
    const bs = this.data!.breakables;
    let x = 0,
      y = 0,
      z = 0;
    for (const m of g.members) {
      const c = breakableCentre(bs[m]);
      x += c.x;
      y += c.y;
      z += c.z;
    }
    const n = g.members.length;
    this.director.cascade(count, [x / n, y / n + 0.6, z / n], g.dir);
  }

  /** Every rendered frame. */
  frame(
    dt: number,
    camera: THREE.Camera,
    width: number,
    height: number,
    motion: { intensity: number; screenFx: boolean },
    reduceMotion: boolean,
  ) {
    const L = this.layer;
    if (!L) return;
    const key = `${reduceMotion}|${motion.intensity.toFixed(2)}`;
    if (key !== this.motionKey) {
      this.motionKey = key;
      L.setMotion({ reduceMotion, intensity: motion.intensity });
    }
    L.update(dt, camera, width, height);
  }

  detach() {
    for (const f of this.off) f();
    this.off.length = 0;
    if (this.sim && RUNTIMES.get(this.sim) === this) RUNTIMES.delete(this.sim);
    this.sim = null;
    this.data = null;
    this.plan = undefined;
    this.cascade = null;
    this.cutChain = 0;
    this.lastCut = -1e9;
    this.marksDone.clear();
    this.layer?.clear();
  }

  // ----- debug and tests ---------------------------------------------------------------------------
  /** The composed world's plan and what the comic layer shows. */
  debug() {
    const p = this.plan;
    return {
      plan: p
        ? {
            motif: p.motif,
            stretches: p.stretches.map((s) => ({
              district: s.district,
              d0: Math.round(s.d0),
              d1: Math.round(s.d1),
            })),
            landmarks: p.landmarks,
            setPieces: p.setPieces,
            groups: p.groups.length,
            stats: p.stats,
          }
        : null,
      comic: this.director.history.slice(-12),
      live: this.layer?.live() ?? [],
      cascadeWaiting: this.cascade?.waiting ?? 0,
    };
  }

  /** Show a callout by hand (visual tests): bypasses scoring, not the layer. */
  fire(
    category: ComicCategory,
    tier: Tier,
    word?: string,
    anchor: [number, number, number] | null = null,
    test = true,
  ) {
    const ev: ComicEvent = {
      seq: 1_000_000 + ++this.fired,
      tick: this.sim?.stats.ticks ?? 0,
      category,
      tier,
      word: word ?? category.toUpperCase() + '!',
      sub: test && tier >= 2 ? 'TEST' : undefined,
      anchor,
      dir: [0, 1],
      style: (
        {
          jump: 'soar',
          speed: 'streak',
          smash: 'slam',
          slash: 'slice',
          trick: 'pop',
          cascade: 'quake',
          land: 'slam',
        } as const
      )[category],
      hue: (
        {
          jump: 'cool',
          speed: 'acid',
          smash: 'hot',
          slash: 'ink',
          trick: 'pop',
          cascade: 'hot',
          land: 'ink',
        } as const
      )[category],
      score: 0,
      impactFrame: tier >= 3,
      hitStopMs: 0,
    };
    this.layer?.show(ev);
    return ev;
  }

  /** Where the prop groups stand (visual tests: walk the camera to one). */
  groups() {
    const bs = this.data?.breakables ?? [];
    return (this.plan?.groups ?? []).map((g) => ({
      id: g.id,
      archetype: g.archetype,
      behaviour: g.behaviour,
      setPiece: g.setPiece ?? null,
      members: g.members,
      p: bs[g.members[0]]?.p ?? null,
      dir: g.dir,
    }));
  }
}
