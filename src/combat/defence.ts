/**
 * ch1b: what a zone adds to its fights beyond enemies that hunt the runner (docs/campaign/03, 1-8
 * Lockdown and 1-9 The Long Stair):
 *
 *  - **Defended targets** (ZoneCampaign.targets): an object with health that enemies attack. An
 *    enemy spawned with `siege` walks to it, winds up its own attack at it (the same tells the
 *    runner sees) and strikes it. It turns on the runner for good when the runner comes within
 *    arm's reach or strikes it. A target at zero health puts the runner down: the running wave
 *    starts over and the target is back at the health it had when that wave began. Level events
 *    (cutting a coolant line) repair it; `held` fires a level event when its fights are over and it
 *    never fell below a share of its health.
 *  - **Patrols** (EnemySpawn.patrol): an unaware enemy walks its points in a loop instead of
 *    standing at its post; its senses work as ever, so it can be passed unseen.
 *  - **Sparking panels** (ZoneCampaign.sparks): live while their mover stands at the top of its
 *    travel. A live panel costs a runner standing on it a pip (once per spark) and stings each enemy
 *    on it once per spark.
 *
 * Deterministic and allocation-free per tick. Courses have no campaign block, so none of this ever
 * exists for them; zones without these fields pay nothing but an empty loop.
 */
import type { DefendTargetDef, SparkDef, ZoneCampaign } from '../campaign/contract';
import type { Entity } from '../entities/Entities';
import type { CombatSim } from './Combat';
import { MIN_TELL } from './config';
import type { Enemy } from './Enemy';
import type { Fight } from './Fight';

/** The runner this close to a besieging enemy (flat, m, beyond the two bodies) turns it on them. */
export const SIEGE_ENGAGE = 3.2;
/** Health an attack on a target takes: a light one, a heavy one. */
export const SIEGE_DAMAGE = { light: 1, heavy: 2 } as const;
/** How far short of a target's rim a besieger stands to strike (m). */
const SIEGE_GAP = 0.25;
/** A besieger's wind-up, as a multiple of the attack's own (it is in no hurry: a chance to catch it). */
const SIEGE_TELL = 1.25;
/** A patrol counts a point reached within this distance (m), and walks at this share of its walk. */
const PATROL_R = 0.45;
const PATROL_PACE = 0.8;

export class TargetState {
  health: number;
  readonly max: number;
  /** The lowest it has been in this attempt at its fights (for `held`). */
  lowest: number;
  /** Health when each of its fights last started (put back if that fight starts over). */
  readonly atStart = new Map<Fight, number>();
  heldFired = false;
  constructor(
    readonly def: DefendTargetDef,
    readonly index: number,
  ) {
    this.health = this.max = def.health;
    this.lowest = def.health;
  }
  get id() {
    return this.def.id;
  }
  /** Fraction of health left. */
  get frac() {
    return this.max > 0 ? this.health / this.max : 0;
  }
}

interface SparkState {
  def: SparkDef;
  entity: Entity | null;
  /** The panel's live height (the top of its mover's travel). */
  top: number;
  live: boolean;
  /** Sparks so far (each live period is one), and the spark each enemy / the runner was last stung in. */
  n: number;
  runnerAt: number;
  stung: Map<number, number>;
}

const _g = { x: 0, z: 0 };

export class Defence {
  readonly targets: TargetState[] = [];
  private readonly sparks: SparkState[] = [];
  private readonly off: (() => void)[] = [];

  constructor(
    private readonly w: CombatSim,
    zone: ZoneCampaign,
  ) {
    (zone.targets ?? []).forEach((d, i) => this.targets.push(new TargetState(d, i)));
    const sim = w.sim;
    for (const d of zone.sparks ?? []) {
      const ent = sim.entities.find((e) => e.def.id === d.entity) ?? null;
      let top = -Infinity;
      if (ent && ent.def.type === 'mover') for (const q of ent.def.path) top = Math.max(top, q[1]);
      this.sparks.push({ def: d, entity: ent, top, live: false, n: 0, runnerAt: -1, stung: new Map() });
    }
    if (this.targets.some((t) => t.def.repair?.length))
      this.off.push(sim.events.on('event', ({ name }) => this.onEvent(name)));
  }

  dispose() {
    for (const f of this.off) f();
    this.off.length = 0;
  }

  target(id: string): TargetState | undefined {
    for (const t of this.targets) if (t.def.id === id) return t;
    return undefined;
  }

  /** The index of a target by id (-1: none). */
  indexOf(id: string | undefined): number {
    if (!id) return -1;
    for (let i = 0; i < this.targets.length; i++) if (this.targets[i].def.id === id) return i;
    return -1;
  }

  // ----- lifecycle ------------------------------------------------------------------------------
  /** A full level restart. */
  restart() {
    for (const t of this.targets) {
      t.health = t.lowest = t.max;
      t.atStart.clear();
      t.heldFired = false;
    }
    for (const s of this.sparks) {
      s.live = false;
      s.n = 0;
      s.runnerAt = -1;
      s.stung.clear();
    }
  }

  /** A fight began: remember each target's health, to put it back if this attempt is lost. */
  fightStarted(f: Fight) {
    for (const t of this.targets) t.atStart.set(f, t.health);
  }

  /** A running fight starts over (the runner went down): its targets are as they were when it began. */
  fightReset(f: Fight) {
    for (const t of this.targets) {
      const h = t.atStart.get(f);
      if (h === undefined) continue;
      t.atStart.delete(f);
      if (h === t.health) continue;
      t.health = h;
      t.lowest = Math.min(t.lowest, h);
      this.emit('restore', t);
    }
  }

  private onEvent(name: string) {
    for (const t of this.targets)
      for (const r of t.def.repair ?? []) {
        if (r.event !== name || t.health <= 0) continue;
        const before = t.health;
        t.health = Math.min(t.max, t.health + r.amount);
        if (t.health !== before) this.emit('repair', t);
      }
  }

  // ----- per tick -------------------------------------------------------------------------------
  tick() {
    const w = this.w;
    for (const t of this.targets) {
      const h = t.def.held;
      if (!h || t.heldFired) continue;
      if (!h.fights.every((id) => w.fightState(id) === 'clear')) continue;
      t.heldFired = true;
      if (t.lowest >= h.frac * t.max - 1e-9) w.sim.fire(h.event);
    }
    if (this.sparks.length) this.tickSparks();
  }

  private tickSparks() {
    const w = this.w,
      sim = w.sim,
      pl = sim.player,
      p = pl.pos;
    for (const s of this.sparks) {
      const e = s.entity;
      const live = !!e && e.present && e.p.y >= s.top - 0.004;
      if (live && !s.live) s.n++;
      s.live = live;
      if (!live) continue;
      const b = s.def;
      const hx = b.s[0] / 2,
        hz = b.s[2] / 2,
        y0 = b.p[1] - b.s[1] / 2,
        y1 = b.p[1] + b.s[1] / 2;
      // the runner standing (or running) on it, not passing over it in the air
      if (
        s.runnerAt !== s.n &&
        !sim.dead &&
        Math.abs(p.x - b.p[0]) < hx &&
        Math.abs(p.z - b.p[2]) < hz &&
        p.y > y0 - 0.1 &&
        p.y < y1 + 0.35
      ) {
        if (w.hurtRunner(false, p.x, b.p[1], p.z, 2.5, 0)) s.runnerAt = s.n;
      }
      for (const en of w.enemies) {
        if (!en.alive || en.hop > 0 || s.stung.get(en.id) === s.n) continue;
        if (Math.abs(en.pos.x - b.p[0]) > hx || Math.abs(en.pos.z - b.p[2]) > hz) continue;
        if (en.pos.y < y0 - 0.2 || en.pos.y > y1 + 0.4) continue;
        s.stung.set(en.id, s.n);
        w.damageArea(en.pos.x, en.pos.y + en.def.hitY, en.pos.z, 0.05, {
          damage: 1,
          heavy: false,
          only: (o) => o === en,
        });
      }
    }
  }

  /**
   * ch1-polish: is (x, z) on a panel that is live or rising to it (glowing: its warning), within
   * `margin` m of its edge? What a player sees as ground not to stand on.
   */
  sparkDanger(x: number, z: number, margin = 0.4): boolean {
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i],
        e = s.entity;
      if (!e || !e.present) continue;
      // (a panel more than a hand's width below its live height is sunk and safe)
      if (e.p.y < s.top - 0.2) continue;
      const b = s.def;
      if (Math.abs(x - b.p[0]) < b.s[0] / 2 + margin && Math.abs(z - b.p[2]) < b.s[2] / 2 + margin)
        return true;
    }
    return false;
  }

  /** Is spark panel `id` live right now? (Tests and the debug overlay.) */
  sparkLive(id: string): boolean {
    return this.sparks.find((s) => s.def.id === id)?.live ?? false;
  }

  // ----- patrols --------------------------------------------------------------------------------
  /**
   * An unaware enemy with a patrol walks it. Returns false when it has none (it goes back to its
   * post as usual).
   */
  patrol(e: Enemy, dt: number): boolean {
    const route = e.spawn.patrol;
    if (!route || route.length < 2 || e.def.mover !== 'ground' || e.perched) return false;
    const f = e.owner,
      ar = f.arena;
    if (e.n1 < 0 || e.n1 >= route.length) e.n1 = nearestPoint(route, e.pos.x, e.pos.z);
    let q = route[e.n1];
    if (Math.hypot(q[0] - e.pos.x, q[2] - e.pos.z) < PATROL_R) {
      e.n1 = (e.n1 + 1) % route.length;
      q = route[e.n1];
    }
    e.moveTo(ar, q[0], q[2], ar.locate(q[0], q[1], q[2]), e.def.walk * PATROL_PACE);
    e.face(e.pos.x + e.wishX, e.pos.z + e.wishZ, e.def.turn * 0.6, dt);
    return true;
  }

  // ----- siege ----------------------------------------------------------------------------------
  /**
   * An engaged enemy going for a target instead of the runner. Returns false when it is not (or no
   * longer) besieging: the kind then thinks as ever.
   */
  siegeThink(e: Enemy, dt: number): boolean {
    if (e.siege < 0) return false;
    const t = this.targets[e.siege];
    const w = this.w;
    if (!t || t.health <= 0) {
      e.siege = -1;
      return false;
    }
    // the runner at arm's reach: it turns on them, for good
    const rp = w.player.pos;
    const rd = Math.hypot(rp.x - e.pos.x, rp.z - e.pos.z) - e.def.radius - 0.35;
    if (!w.sim.dead && rd < SIEGE_ENGAGE && Math.abs(rp.y - e.pos.y) < 2) {
      e.siege = -1;
      return false;
    }
    const f = e.owner,
      ar = f.arena,
      def = e.def;
    const tp = t.def.p;
    // where it stands to strike: on the rim, on its own side
    let ox = e.pos.x - tp[0],
      oz = e.pos.z - tp[2];
    const ol = Math.hypot(ox, oz) || 1;
    ox /= ol;
    oz /= ol;
    const stand = t.def.r + def.radius + SIEGE_GAP;
    _g.x = tp[0] + ox * stand;
    _g.z = tp[2] + oz * stand;
    const fl = ar.locate(_g.x, tp[1], _g.z);
    const far = ol - stand;
    if (far > 0.35) {
      e.moveTo(ar, _g.x, _g.z, fl >= 0 ? fl : e.floor, far > 4 ? def.run : def.walk);
      if (e.hop <= 0) e.face(e.pos.x + e.wishX, e.pos.z + e.wishZ, def.turn, dt);
      return true;
    }
    // at the rim: face it and strike when ready
    e.wish(0, 0);
    const left = e.face(tp[0], tp[2], def.turn, dt);
    if (e.attackCd <= 0 && left < 0.35 && e.hop <= 0) this.beginSiege(e);
    return true;
  }

  private beginSiege(e: Enemy) {
    const w = this.w;
    const id = siegeAttackOf(e);
    if (!id) return;
    const a = e.def.attacks[id];
    e.attack = id;
    e.hitDone = false;
    e.siegeAtk = true;
    const tell = Math.max(MIN_TELL, a.tell * w.tune.tell * SIEGE_TELL);
    w.setPhase(e, 'windup', tell);
    const t = this.targets[e.siege];
    e.aim.x = t.def.p[0];
    e.aim.y = e.pos.y;
    e.aim.z = t.def.p[2];
    w.emitEnemyEvent('tell', e, { attack: id, seconds: tell });
  }

  /** The wind-up of an attack on a target. True when it handled the tick. */
  siegeWindup(e: Enemy, dt: number): boolean {
    if (!e.siegeAtk) return false;
    const t = this.targets[e.siege];
    if (t) e.face(t.def.p[0], t.def.p[2], e.def.turn, dt);
    if (e.phaseT < e.phaseDur) return true;
    const a = e.def.attacks[e.attack];
    this.w.setPhase(e, 'attack', a.active);
    this.w.emitEnemyEvent('attack', e, { attack: e.attack });
    return true;
  }

  /** The delivery of an attack on a target: it lands at once (the body does not rush through it). */
  siegeAttack(e: Enemy): boolean {
    if (!e.siegeAtk) return false;
    const w = this.w;
    const a = e.def.attacks[e.attack];
    e.vel.x = e.vel.z = 0;
    const t = e.siege >= 0 ? this.targets[e.siege] : undefined;
    if (!e.hitDone && t && t.health > 0) {
      e.hitDone = true;
      this.damage(t, a.heavy ? SIEGE_DAMAGE.heavy : SIEGE_DAMAGE.light, e);
    }
    if (e.phaseT < e.phaseDur) return true;
    e.siegeAtk = false;
    e.attackCd = a.cooldown * w.tune.cooldown * (0.85 + 0.3 * e.rng());
    w.setPhase(e, 'recover', a.recover);
    return true;
  }

  /** An interrupted siege attack (a stagger, a defeat) is simply over. */
  interrupted(e: Enemy) {
    e.siegeAtk = false;
  }

  /** Take health off a target (enemies' attacks; tests). At zero the runner goes down. */
  damage(t: TargetState, n: number, by?: Enemy) {
    const w = this.w;
    if (t.health <= 0 || n <= 0) return;
    t.health = Math.max(0, t.health - n);
    t.lowest = Math.min(t.lowest, t.health);
    this.emit('hit', t, by);
    if (t.health > 0) return;
    this.emit('lost', t);
    const sim = w.sim;
    sim.kill('core');
    // (something saved the runner: the target holds on by a thread)
    if (!sim.dead) t.health = 1;
  }

  private emit(type: 'hit' | 'repair' | 'restore' | 'lost', t: TargetState, by?: Enemy) {
    this.w.sim.events.emit('target', {
      type,
      id: t.def.id,
      health: t.health,
      max: t.max,
      ...(by ? { at: { x: by.aim.x, y: t.def.p[1] + t.def.h * 0.5, z: by.aim.z } } : {}),
    });
  }
}

/** The attack a kind uses on a target: its first one that is not custom (a lunge, a bash). */
function siegeAttackOf(e: Enemy): string {
  for (const id in e.def.attacks) if (!e.def.attacks[id].custom) return id;
  return '';
}

function nearestPoint(route: readonly (readonly number[])[], x: number, z: number) {
  let k = 0,
    bd = Infinity;
  for (let i = 0; i < route.length; i++) {
    const d = Math.hypot(route[i][0] - x, route[i][2] - z);
    if (d < bd) {
      bd = d;
      k = i;
    }
  }
  return k;
}
