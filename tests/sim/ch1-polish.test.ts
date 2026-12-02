/**
 * Chapter 1 combat polish: the difficulty table's rules, the Fangs' cuts in the statistics, the
 * 1-8 hall's traps set again for each wave, the pieces the hazard and stallholder views take over
 * from the level view, loose pieces and break dust kept out of the eye, and the defended target's
 * bar rows.
 */
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/campaign/contract';
import { buildZone, zoneMeta } from '../../src/campaign/runtime';
import { DIFFICULTY, MIN_TELL, TOKENS } from '../../src/combat/config';
import { keepOut } from '../../src/character/enemies/EnemyView';
import { clearOfEye } from '../../src/fx/EnemyFx';
import { hazardFxOf, holderFigures, isLightRay, lightShafts } from '../../src/fx/hazardKinds';
import { Simulation } from '../../src/gameplay/Simulation';
import type { LevelData, MoverDef } from '../../src/levels/types';
import { sourceZones as zonesOf } from './source-levels';
import { emptyInput } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { defendLabel, defendRows } from '../../src/ui/campaign/DefendBar';
import { makeArena, place, FWD } from './combat-arena';

beforeAll(async () => {
  await initPhysics();
}, 60_000);

const zone = async (level: string, z: number) => buildZone(zonesOf(level)[z]);
const movers = (d: LevelData) => d.entities.filter((e): e is MoverDef => e.type === 'mover');

describe('the difficulty table', () => {
  const D: Difficulty[] = ['story', 'standard', 'hard'];
  it('never more than two melee attackers, and no wind-up under the floor', () => {
    for (const d of D) {
      expect(DIFFICULTY[d].melee).toBeGreaterThanOrEqual(1);
      expect(DIFFICULTY[d].melee).toBeLessThanOrEqual(TOKENS.melee);
      expect(MIN_TELL).toBeGreaterThanOrEqual(0.4);
    }
  });
  it('story eases every pressure, hard adds to it; standard keeps the sword-tested pace', () => {
    const [s, m, h] = D.map((d) => DIFFICULTY[d]);
    expect(s.melee).toBeLessThan(m.melee);
    for (const k of ['cooldown', 'engage', 'recover', 'tokenGap'] as const) {
      expect(s[k], k).toBeGreaterThan(m[k]);
      expect(h[k], k).toBeLessThanOrEqual(m[k]);
    }
    expect(s.rush).toBeLessThan(m.rush);
    expect(h.rush).toBeGreaterThan(m.rush);
    // standard rushes are as authored (the view's reach table and the sidestep rule are measured there)
    expect(m.rush).toBe(1);
    // progression: Standard commits a little sooner than the sword-tested pace, never faster than Hard
    expect(m.engage).toBeLessThanOrEqual(1);
    expect(m.engage).toBeGreaterThan(h.engage);
    // a hard rush is still no faster than a view can follow (16 m/s at most for a Stalker's 15)
    expect(15 * h.rush).toBeLessThan(16 + 0.09 * 120);
    // nothing takes a full runner to zero in one hit
    for (const d of D) expect(Math.max(DIFFICULTY[d].light, DIFFICULTY[d].heavy)).toBeLessThan(5);
  });
});

describe('statistics', () => {
  it("the Fangs' cuts on objects are counted as the Fangs', not as sword cuts", async () => {
    const a = await makeArena({
      fights: [],
      options: { weapons: ['edge', 'fangs'], weapon: 'fangs' },
      build: (b) => {
        b.breakable('crate', -0.6, 0, 1.2);
        b.breakable('window', 0, 0, 1.4, { yaw: 0 });
      },
    });
    place(a, 0, 0, FWD);
    a.d.inp.pitch = -0.25;
    a.d.inp.attackHeld = true;
    a.d.tick({ attack: true });
    a.d.run(0.8);
    a.d.inp.attackHeld = false;
    const st = a.d.sim.stats;
    expect(st.weaponCuts).toBeGreaterThanOrEqual(1);
    expect(st.cuts).toBe(0);
  });
});

describe("1-8's hall: its traps are set again for each wave", () => {
  it('a chain cut in one wave is back, and its column down, when the next wave starts', async () => {
    const entries = zonesOf('c1-08');
    let zi = -1,
      data: LevelData | null = null;
    for (let z = 0; z < entries.length; z++) {
      const d = await buildZone(entries[z]);
      if (d.campaign?.fights?.some((f) => f.id === 'c1-08-w2')) {
        zi = z;
        data = d;
        break;
      }
    }
    expect(data).not.toBeNull();
    const sim = new Simulation(zoneMeta('c1-08', zi, entries[zi], data!), data!, {
      evolve: { seed: 7, slots: [] },
      campaign: { difficulty: 'standard', weapons: ['edge'], weapon: 'edge' },
    });
    const cb = sim.combat!;
    const w1 = cb.fight('c1-08-w1')!.def;
    const trap = w1.traps!.find((t) => t.kind === 'steam')!;
    const chain = data!.breakables.findIndex((b) => b.fires === trap.event);
    expect(chain).toBeGreaterThanOrEqual(0);
    const column = sim.entities.find((e) => e.def.on === trap.event)!;
    // cut before the wave starts: the trap landing starts the wave, and does not undo itself
    sim.cutObject(chain, 'sword');
    expect(sim.broken[chain]).toBe(true);
    expect(column.active).toBe(true);
    for (let i = 0; i < 120 * 3; i++) sim.tick(emptyInput());
    cb.startFight('c1-08-w1');
    expect(column.active).toBe(true);
    expect(sim.broken[chain]).toBe(true);
    // the next wave (once this one is over): the chain is back, the column down, and cutting it
    // sets the trap again
    (cb.fight('c1-08-w1') as unknown as { state: string }).state = 'clear';
    cb.startFight('c1-08-w2');
    expect(sim.broken[chain]).toBe(false);
    expect(column.active).toBe(false);
    sim.cutObject(chain, 'sword');
    expect(column.active).toBe(true);
    sim.dispose();
  }, 120_000);
});

describe('effects the level view leaves to the hazard and stallholder views', () => {
  it('finds the steam, blasts, vents and surges, light shafts and the frozen stallholders', async () => {
    const counts = { steam: 0, blast: 0, surge: 0, shafts: 0, holders: 0 };
    for (const level of ['c1-03', 'c1-04', 'c1-05', 'c1-08']) {
      for (let z = 0; z < zonesOf(level).length; z++) {
        const d = await zone(level, z);
        for (const m of movers(d)) {
          const k = hazardFxOf(d, m);
          if (k) counts[k]++;
        }
        counts.shafts += lightShafts(d).length;
        const hs = holderFigures(d);
        counts.holders += hs.length;
        // every rod of light is in a shaft, and a stallholder's figure is all of its parts
        if (d.decor.some((x) => isLightRay(d, x))) expect(lightShafts(d).length).toBeGreaterThan(0);
        for (const h of hs) expect(h.decor.length).toBe(7);
      }
    }
    expect(counts.steam).toBeGreaterThan(0);
    expect(counts.blast).toBeGreaterThan(0);
    expect(counts.surge).toBeGreaterThan(0);
    expect(counts.shafts).toBeGreaterThan(0);
    expect(counts.holders).toBe(3);
  }, 300_000);

  it('answers nothing for a course (no campaign block)', () => {
    const m: MoverDef = {
      type: 'mover',
      s: [1, 4, 1],
      path: [
        [0, -2, 0],
        [0, 2, 0],
      ],
      speed: 4,
      ghost: true,
      on: 'x',
      rest: 9999,
      mat: 'glass',
    } as MoverDef;
    expect(hazardFxOf({ campaign: undefined }, m)).toBeNull();
    expect(hazardFxOf({ campaign: {} as LevelData['campaign'] }, m)).toBe('steam');
  });
});

describe('the eye', () => {
  it('a loose piece flying at the eye is pushed aside and stops coming', () => {
    const eye = { x: 0, y: 1.6, z: 0 };
    const ctr = [0.1, 1.7, 0.2],
      vel = [-3, 0, -6];
    keepOut(eye, ctr, vel, 0, 0.8, true);
    expect(Math.hypot(ctr[0] - eye.x, ctr[1] - eye.y, ctr[2] - eye.z)).toBeCloseTo(0.8, 5);
    const n = [ctr[0] - eye.x, ctr[1] - eye.y, ctr[2] - eye.z].map((v) => v / 0.8);
    expect(vel[0] * n[0] + vel[1] * n[1] + vel[2] * n[2]).toBeGreaterThanOrEqual(-1e-9);
    // one on the floor is moved along the floor only
    const lie = [0.05, 1.3, 0.05];
    keepOut(eye, lie, [0, 0, 0], 0, 0.8, false);
    expect(lie[1]).toBe(1.3);
    expect(Math.hypot(lie[0], lie[2])).toBeGreaterThan(0.6);
    // far away: untouched
    const far = [3, 1, 3];
    keepOut(eye, far, [0, 0, 0], 0, 0.8, true);
    expect(far).toEqual([3, 1, 3]);
  });
  it('break dust is never thrown inside the lens', () => {
    const eye = new THREE.Vector3(0, 1.6, 0);
    const out = new THREE.Vector3();
    const p = clearOfEye(new THREE.Vector3(0.2, 1.5, 0.3), eye, 1.6, out);
    expect(p.distanceTo(eye)).toBeCloseTo(1.6, 5);
    const q = new THREE.Vector3(4, 1, 0);
    expect(clearOfEye(q, eye, 1.6, out)).toBe(q);
  });
});

describe("the defended target's bar", () => {
  it('rows: health share, the lowest, the hold mark, and whether its fights run', () => {
    const def = {
      id: 'c1-08-hall-core',
      p: [0, 0, 0],
      r: 1,
      h: 3,
      health: 40,
      held: { frac: 0.5, event: 'e', fights: ['w1', 'w2'] },
    };
    const rows = defendRows(
      [{ def: def as never, health: 30, max: 40, lowest: 18 }],
      (id) => (id === 'w2' ? 'active' : 'clear'),
      ['w1', 'w2'],
    );
    expect(rows).toEqual([
      {
        id: 'c1-08-hall-core',
        label: 'Junction core',
        frac: 0.75,
        lowest: 0.45,
        hold: 0.5,
        live: true,
        health: 30,
        max: 40,
      },
    ]);
    expect(defendLabel('c1-09-lift')).toBe('Lift');
  });
});
