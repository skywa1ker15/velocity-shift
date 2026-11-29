/**
 * The campaign's moving mechanisms (entities/campaignEntities.ts), through the real simulation:
 * a staged mover goes where its latest stage event sends it and keeps its stage over a respawn;
 * a surge waits, telegraphs, then shoves a runner sideways; a carried key is picked up and fires
 * its event in its socket; a stasis pocket holds the runner slow until its anchor's event.
 * Courses never use these fields, so ordinary entities are made exactly as before.
 */
import { describe, expect, test } from 'vitest';
import {
  Carried,
  createCampaignEntity,
  StagedMover,
  StasisPocket,
  Surge,
} from '../../src/entities/campaignEntities';
import { Mover, TELEGRAPH_TIME } from '../../src/entities/Entities';
import { makeSim } from './harness';

describe('campaign mechanisms', () => {
  test('ordinary definitions are not campaign mechanisms', () => {
    expect(createCampaignEntity({ type: 'mover', s: [1, 1, 1], path: [[0, 0, 0]], speed: 1 })).toBeNull();
    expect(createCampaignEntity({ type: 'gravity', p: [0, 0, 0], s: [1, 1, 1], scale: 0.5 })).toBeNull();
  });

  test('a staged mover goes to the stage its latest event names, and keeps it over a respawn', async () => {
    const d = await makeSim((b) => {
      b.plat(0, 0, 0, 10, 10);
      b.entity({
        type: 'mover',
        s: [4, 1, 4],
        path: [
          [8, -3, 0],
          [8, 0, 0],
          [8, 3, 0],
        ],
        speed: 3,
        telegraph: true,
        stages: [
          { on: 'up1', at: 1 },
          { on: 'up2', at: 2 },
          { on: 'down', at: 0 },
        ],
      });
    });
    const e = d.sim.entities[0] as StagedMover;
    expect(e).toBeInstanceOf(StagedMover);
    expect(e).toBeInstanceOf(Mover);
    d.run(0.5);
    expect(e.p.y).toBeCloseTo(-3, 5);
    d.sim.fire('up1');
    d.run(2);
    expect(e.p.y).toBeCloseTo(0, 5);
    d.sim.fire('up2');
    d.run(0.5);
    expect(e.moving).toBe(true);
    expect(e.warn).toBe(1);
    d.run(1.5);
    expect(e.p.y).toBeCloseTo(3, 5);
    // a respawn keeps the stage reached
    d.sim.restartFromCheckpoint();
    d.run(0.5);
    expect(e.p.y).toBeCloseTo(3, 5);
    d.sim.fire('down');
    d.run(3);
    expect(e.p.y).toBeCloseTo(-3, 5);
    // `add` steps on from where it is heading, whatever order the events come in
    e.def.stages!.push({ on: 'step', add: 1 });
    d.sim.fire('step');
    d.run(1.5);
    expect(e.p.y).toBeCloseTo(0, 5);
    // a whole restart puts it back
    d.sim.fire('up2');
    d.run(1);
    d.sim.restart();
    d.run(0.2);
    expect(e.p.y).toBeCloseTo(-3, 5);
  });

  test('a surge rests, telegraphs for at least 0.75 s, then shoves a runner along its travel', async () => {
    const d = await makeSim((b) => {
      b.plat(0, 0, 0, 20, 20);
      b.entity({
        type: 'mover',
        s: [0.9, 1.6, 4],
        path: [
          [-5, 0.8, 0],
          [5, 0.8, 0],
        ],
        speed: 6,
        rest: 3,
        ghost: true,
        telegraph: true,
        surge: { push: 9 },
      });
    });
    const e = d.sim.entities[0] as Surge;
    expect(e).toBeInstanceOf(Surge);
    d.run(1);
    expect(e.atRest).toBe(true);
    expect(e.warn).toBe(0);
    d.run(3 - 1 - TELEGRAPH_TIME + 0.1);
    expect(e.atRest).toBe(true);
    expect(e.warn).toBeGreaterThan(0);
    // stand still in its path: it sweeps through and carries the runner toward +X
    const x0 = d.pl.pos.x;
    d.run(0.8);
    expect(e.atRest).toBe(false);
    d.run(1.1);
    expect(d.pl.pos.x - x0).toBeGreaterThan(1.5);
    expect(Math.abs(d.pl.pos.z)).toBeLessThan(0.5);
    // and it is the same every time: a pure function of the clock
    const c = e.cycle;
    expect(c).toBeCloseTo(3 + 10 / 6, 5);
  });

  test('a carried key is picked up, carried, set in its socket, and fires its event', async () => {
    const d = await makeSim((b) => {
      b.plat(0, 0, 10, 6, 30);
      b.entity({
        type: 'mover',
        s: [0.8, 0.8, 0.3],
        path: [[0, 1, 4]],
        speed: 1,
        ghost: true,
        carry: { socket: [0, 1, 16], fires: 'key-set' },
      });
      // a gate that opens when the key is set
      b.entity({
        type: 'mover',
        on: 'key-set',
        s: [6, 3, 0.4],
        path: [
          [0, 1.5, 22],
          [0, 6, 22],
        ],
        speed: 6,
        mode: 'once',
      });
    });
    const k = d.sim.entities[0] as Carried;
    const gate = d.sim.entities[1] as Mover;
    expect(k).toBeInstanceOf(Carried);
    d.run(0.6, { moveZ: 1 });
    expect(k.state).toBe(1);
    expect(k.p.y).toBeGreaterThan(d.pl.pos.y + 1.5);
    d.run(2.2, { moveZ: 1 });
    expect(k.state).toBe(2);
    expect(k.p.z).toBeCloseTo(16, 5);
    d.run(1.5);
    expect(gate.p.y).toBeGreaterThan(4);
  });

  test('a stasis pocket holds the runner slow until its anchor event, then it is gone', async () => {
    const run = async (clear: boolean) => {
      const d = await makeSim((b) => {
        b.plat(0, 0, 20, 8, 50);
        b.entity({ type: 'gravity', p: [0, 2, 20], s: [8, 4, 30], scale: 0.7, slow: 3.5, until: 'anchor' });
      });
      if (clear) d.sim.fire('anchor');
      d.run(4, { moveZ: 1, sprint: true });
      return { z: d.pl.pos.z, e: d.sim.entities[0] as StasisPocket };
    };
    const slow = await run(false);
    const free = await run(true);
    expect(slow.e).toBeInstanceOf(StasisPocket);
    expect(free.e.cleared).toBe(true);
    expect(free.e.visible).toBe(false);
    // inside it the runner covers far less ground
    expect(free.z - slow.z).toBeGreaterThan(8);
    expect(slow.z).toBeLessThan(5 + 3.6 * 4);
  });
});
