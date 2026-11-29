/**
 * The weapon interface and the rack that holds the runner's weapons (docs/campaign/04).
 *
 * A weapon is one file: a class implementing `Weapon`, registered with `registerWeapon`. The rack
 * gives the weapon in hand each tick's input and lets the others idle (recharge, remember the
 * runner's path); it owns switching: a quarter of a second, never in the middle of a swing.
 *
 * What a weapon may use (through `WeaponCtx`):
 *  - the runner: `ctx.player` (position, view, velocity, `launch` / `impulse`);
 *  - enemies: `ctx.combat.enemies` and their hit zones, `ctx.combat.strike(enemy, blow)`,
 *    `ctx.combat.damageArea(...)` for rings and blasts;
 *  - breakables: `ctx.sim.targetOf(i)` and `ctx.sim.cutObject(i, 'sword', hit)`;
 *  - the input frame's `attackPressed`, `attackHeld`, `altPressed`, `altHeld`.
 */
import type { CombatSimEvents, WeaponId } from '../campaign/contract';
import { WEAPON_IDS } from '../campaign/contract';
import { SIM_DT } from '../core/loop';
import type { Simulation } from '../gameplay/Simulation';
import type { MovementController } from '../movement/MovementController';
import type { InputFrame } from '../movement/types';
import type { CombatSim } from './Combat';
import { SWITCH_TIME } from './config';

export interface WeaponCtx {
  readonly sim: Simulation;
  readonly player: MovementController;
  readonly combat: CombatSim;
}

export interface Weapon {
  readonly id: WeaponId;
  /** An attack is committed: the rack will not switch away until this clears. */
  readonly busy: boolean;
  /** One tick in hand, with the tick's input. */
  tick(inp: InputFrame, ctx: WeaponCtx): void;
  /** One tick on the rack, not in hand (recharging, tracking the runner's path). */
  idle?(ctx: WeaponCtx): void;
  /** Taken in hand (the switch has finished). */
  equip?(ctx: WeaponCtx): void;
  /** Put away (a switch has begun): drop any pose or charge. */
  holster(ctx: WeaponCtx): void;
  /** Respawn or restart: back to rest. */
  reset(ctx: WeaponCtx): void;
}

const factories = new Map<WeaponId, () => Weapon>();
/** Make a weapon available to every rack. Each weapon file calls this once. */
export function registerWeapon(id: WeaponId, make: () => Weapon) {
  factories.set(id, make);
}
/** Is there an implementation for this weapon yet? */
export const weaponBuilt = (id: WeaponId) => factories.has(id);

export class WeaponRack {
  /** Weapons the runner owns and that exist in this build, in slot order. */
  readonly owned: WeaponId[] = [];
  current: WeaponId;
  /** The weapon being switched to, and the time left; the one asked for while a swing finishes. */
  pending: WeaponId | null = null;
  switchLeft = 0;
  queued: WeaponId | null = null;
  private weapons = new Map<WeaponId, Weapon>();
  private list: Weapon[] = [];
  private first: WeaponId;

  constructor(
    private ctx: WeaponCtx,
    owned: readonly WeaponId[],
    start: WeaponId,
    private emit: (e: CombatSimEvents['weapon']) => void,
  ) {
    // the sword is always there; anything not built yet is simply not on the rack
    for (const id of WEAPON_IDS) {
      if (id !== 'edge' && !owned.includes(id)) continue;
      const make = factories.get(id);
      if (!make) continue;
      this.owned.push(id);
      const w = make();
      this.weapons.set(id, w);
      this.list.push(w);
    }
    if (!this.owned.length) throw new Error('combat: no weapon is registered (import combat/weapons)');
    this.first = this.owned.includes(start) ? start : this.owned[0];
    this.current = this.first;
  }

  get inHand(): Weapon {
    return this.weapons.get(this.current)!;
  }
  /** True while a switch is under way (no weapon can attack). */
  get switching() {
    return this.pending !== null;
  }

  /**
   * Ask for a weapon. Returns false if it is not on the rack or already in hand. The switch starts
   * at once, or as soon as the swing in progress has finished.
   */
  request(id: WeaponId): boolean {
    if (!this.weapons.has(id)) return false;
    if (id === (this.pending ?? this.current)) {
      this.queued = null;
      return false;
    }
    this.queued = id;
    return true;
  }

  tick(inp: InputFrame) {
    const slot = inp.weaponSlot ?? 0;
    if (slot >= 1 && slot <= WEAPON_IDS.length) this.request(WEAPON_IDS[slot - 1]);
    const ctx = this.ctx;
    if (this.queued && !this.pending && !this.inHand.busy) {
      this.pending = this.queued;
      this.queued = null;
      this.switchLeft = SWITCH_TIME;
      this.inHand.holster(ctx);
      this.emit({ type: 'switch', from: this.current, to: this.pending });
    }
    if (this.pending) {
      this.switchLeft -= SIM_DT;
      if (this.switchLeft <= 1e-9) {
        this.current = this.pending;
        this.pending = null;
        this.switchLeft = 0;
        this.inHand.equip?.(ctx);
      }
      for (let i = 0; i < this.list.length; i++) this.list[i].idle?.(ctx);
      return;
    }
    for (let i = 0; i < this.list.length; i++) {
      const w = this.list[i];
      if (w.id === this.current) w.tick(inp, ctx);
      else w.idle?.(ctx);
    }
  }

  // fangs: presentation reads the state of the weapon in hand (its first-person view poses from it)
  /** The rack's instance of a weapon (undefined when it is not on the rack). */
  weaponOf(id: WeaponId): Weapon | undefined {
    return this.weapons.get(id);
  }

  // fangs: tests and debug only: put a built weapon on the rack mid-zone (as if carried in).
  /** Add a built weapon to the rack. Returns false if it is not built or already there. */
  grant(id: WeaponId): boolean {
    if (this.weapons.has(id)) return false;
    const make = factories.get(id);
    if (!make) return false;
    const w = make();
    this.weapons.set(id, w);
    this.list.push(w);
    this.owned.push(id);
    this.owned.sort((a, b) => WEAPON_IDS.indexOf(a) - WEAPON_IDS.indexOf(b));
    return true;
  }

  /**
   * progression: before the level begins (the intro card), change the weapon the runner starts
   * with. No switch animation; every weapon back to rest. False if it is not on the rack.
   */
  startWith(id: WeaponId): boolean {
    if (!this.weapons.has(id)) return false;
    if (id !== this.current) this.inHand.holster(this.ctx);
    this.first = this.current = id;
    this.pending = this.queued = null;
    this.switchLeft = 0;
    for (const w of this.list) w.reset(this.ctx);
    this.inHand.equip?.(this.ctx);
    return true;
  }

  /** Respawn: every weapon back to rest; a switch in progress completes at once. */
  respawn() {
    if (this.pending) {
      this.current = this.pending;
      this.pending = null;
      this.switchLeft = 0;
    }
    this.queued = null;
    for (const w of this.list) w.reset(this.ctx);
  }

  /** A fresh zone: the weapon the runner came in with. */
  restart() {
    this.pending = this.queued = null;
    this.switchLeft = 0;
    this.current = this.first;
    for (const w of this.list) w.reset(this.ctx);
  }
}
