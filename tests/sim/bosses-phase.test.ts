/**
 * Overhaul phase 3: the phase bosses (Regent Anvil, the Chorus, Warden-Prime, the Curator).
 * Each has its own attacks in combos; its targets give only in the opening after a combo; it has
 * no leash (it keeps attacking across its pit); and the autopilot, dodging what each boss marks on
 * the floor, brings every one of them down without going down itself.
 */
import { describe, expect, test } from 'vitest';
import { MOVES } from '../../src/combat/kinds/anvil';
import { zonesOf } from '../../src/levels/campaign';
import { runLevel } from './campaign-run';

describe('phase bosses', () => {
  test('each boss has its own attacks, and every phase a combo', () => {
    const sets = Object.entries(MOVES).map(([k, phases]) => [k, new Set(phases.flat())] as const);
    for (const [k, set] of sets) {
      expect(set.size, k).toBeGreaterThanOrEqual(2);
      for (const [o, other] of sets)
        if (o !== k) for (const a of set) expect(other.has(a), `${k}/${o} ${a}`).toBe(false);
    }
    for (const phases of Object.values(MOVES)) {
      expect(phases).toHaveLength(3);
      for (const p of phases) expect(p.length).toBeGreaterThanOrEqual(3);
    }
  });

  test.each([
    ['c3-05', 4],
    ['c4-05', 3],
    ['c5-05', 3],
    ['c6-05', 3],
  ] as const)(
    '%s: every phase is survived and won, and takes at least a full combo',
    async (id, from) => {
      const r = await runLevel(id, zonesOf(id).slice(from), 'main', 300);
      const fights = r.zones.filter((z) => z.fights.length);
      expect(fights.length).toBe(3);
      for (const z of fights) {
        expect(z.finished, z.id).toBe(true);
        expect(z.deaths, z.id).toBe(0);
        expect(z.goalsDone, z.id).toBe(true);
        // the targets are guarded until an opening: a phase cannot be run straight through (it
        // takes at least a full combo and its opening; run straight through, a phase took 10-16 s)
        expect(z.time, z.id).toBeGreaterThan(15);
      }
    },
    600_000,
  );
});
