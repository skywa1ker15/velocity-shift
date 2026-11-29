/**
 * The weapon rack: owned weapons, the weapon in hand, and the quarter-second switch that waits for
 * a swing to finish. Uses stand-in weapons, so it also shows what a new weapon file has to provide.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { CombatSimEvents, WeaponId } from '../../src/campaign/contract';
import { SWITCH_TIME } from '../../src/combat/config';
import {
  registerWeapon,
  weaponBuilt,
  WeaponRack,
  type Weapon,
  type WeaponCtx,
} from '../../src/combat/Weapon';
import { emptyInput, type InputFrame } from '../../src/movement/types';

class Stub implements Weapon {
  busy = false;
  ticks = 0;
  idles = 0;
  attacks = 0;
  log: string[] = [];
  constructor(readonly id: WeaponId) {}
  tick(inp: InputFrame) {
    this.ticks++;
    if (inp.attackPressed) this.attacks++;
  }
  idle() {
    this.idles++;
  }
  equip() {
    this.log.push('equip');
  }
  holster() {
    this.log.push('holster');
    this.busy = false;
  }
  reset() {
    this.log.push('reset');
    this.busy = false;
  }
}

const made = new Map<WeaponId, Stub>();
const stub = (id: WeaponId) => () => {
  const s = new Stub(id);
  made.set(id, s);
  return s;
};
// 'edge', 'fangs' and 'caster' exist in this test; the other four are not built
registerWeapon('edge', stub('edge'));
registerWeapon('fangs', stub('fangs'));
registerWeapon('caster', stub('caster'));

const ctx = {} as WeaponCtx;
const TICKS = Math.round(SWITCH_TIME * 120);
let events: CombatSimEvents['weapon'][] = [];
const rackOf = (owned: WeaponId[], start: WeaponId) =>
  new WeaponRack(ctx, owned, start, (e) => events.push(e));
const frame = (over: Partial<InputFrame> = {}): InputFrame => ({ ...emptyInput(), ...over });

beforeEach(() => {
  events = [];
  made.clear();
});

describe('weapon rack', () => {
  it('holds the sword plus the owned weapons that exist, and starts with the one carried in', () => {
    const r = rackOf(['fangs', 'breaker', 'line'], 'fangs');
    expect(weaponBuilt('breaker')).toBe(false);
    expect(r.owned).toEqual(['edge', 'fangs']); // the sword is always there; unbuilt ones are not
    expect(r.current).toBe('fangs');
    // carried in with a weapon that is not built: the first on the rack
    expect(rackOf(['breaker'], 'breaker').current).toBe('edge');
    // a built weapon the runner does not own is not on the rack
    expect(rackOf([], 'edge').request('caster')).toBe(false);
  });

  it('gives the tick to the weapon in hand and lets the others idle', () => {
    const r = rackOf(['fangs'], 'edge');
    r.tick(frame({ attackPressed: true }));
    r.tick(frame());
    expect(made.get('edge')!.ticks).toBe(2);
    expect(made.get('edge')!.attacks).toBe(1);
    expect(made.get('fangs')!.ticks).toBe(0);
    expect(made.get('fangs')!.idles).toBe(2);
  });

  it('switches in a quarter of a second, with no weapon attacking meanwhile', () => {
    const r = rackOf(['fangs'], 'edge');
    r.tick(frame({ weaponSlot: 2 }));
    expect(events).toEqual([{ type: 'switch', from: 'edge', to: 'fangs' }]);
    expect(r.switching).toBe(true);
    expect(r.current).toBe('edge');
    expect(made.get('edge')!.log).toEqual(['holster']);
    for (let i = 1; i < TICKS - 1; i++) r.tick(frame({ attackPressed: true }));
    expect(r.current).toBe('edge');
    expect(r.switching).toBe(true);
    r.tick(frame({ attackPressed: true }));
    expect(r.current).toBe('fangs');
    expect(r.switching).toBe(false);
    expect(made.get('fangs')!.log).toEqual(['equip']);
    // nothing attacked during the switch
    expect(made.get('edge')!.attacks + made.get('fangs')!.attacks).toBe(0);
    r.tick(frame({ attackPressed: true }));
    expect(made.get('fangs')!.attacks).toBe(1);
    expect(TICKS).toBe(30);
  });

  it('cannot interrupt a swing: the switch waits until the weapon is no longer busy', () => {
    const r = rackOf(['fangs'], 'edge');
    r.tick(frame());
    const edge = made.get('edge')!;
    edge.busy = true;
    r.tick(frame({ weaponSlot: 2 }));
    for (let i = 0; i < 60; i++) r.tick(frame());
    expect(r.switching).toBe(false);
    expect(r.current).toBe('edge');
    expect(events).toEqual([]);
    expect(edge.ticks).toBe(62); // it kept swinging
    edge.busy = false;
    r.tick(frame());
    expect(r.switching).toBe(true);
    expect(events).toHaveLength(1);
    for (let i = 0; i < TICKS; i++) r.tick(frame());
    expect(r.current).toBe('fangs');
  });

  it('ignores a request for the weapon in hand, an unowned one or an empty slot', () => {
    const r = rackOf(['fangs'], 'edge');
    expect(r.request('edge')).toBe(false);
    expect(r.request('caster')).toBe(false);
    expect(r.request('line')).toBe(false);
    r.tick(frame({ weaponSlot: 7 }));
    r.tick(frame({ weaponSlot: 0 }));
    r.tick(frame({ weaponSlot: 9 }));
    expect(r.switching).toBe(false);
    expect(events).toEqual([]);
    // asking for the one in hand cancels a queued change
    made.get('edge')!.busy = true;
    r.request('fangs');
    r.request('edge');
    made.get('edge')!.busy = false;
    r.tick(frame());
    expect(r.switching).toBe(false);
  });

  it('a respawn rests every weapon and finishes a switch in progress; a restart returns the first weapon', () => {
    const r = rackOf(['fangs', 'caster'], 'edge');
    r.tick(frame({ weaponSlot: 3 }));
    r.respawn();
    expect(r.current).toBe('caster');
    expect(r.switching).toBe(false);
    expect(made.get('caster')!.log).toContain('reset');
    r.restart();
    expect(r.current).toBe('edge');
  });
});
