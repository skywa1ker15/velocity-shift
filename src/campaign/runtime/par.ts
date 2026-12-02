/**
 * Par for each built campaign level (docs/campaign/05: "against a par set per level from an
 * automated reference run").
 *
 * The reference run is the campaign autopilot on the main line at standard difficulty, through
 * the real simulation with real fights (tests/sim/campaign-levels.test.ts measures it and fails
 * when a level's run drifts more than a tenth away from the number here, so a changed level must
 * have its par measured again). Par is that time rounded up to whole seconds: the autopilot never
 * hesitates, so a player at par has played very well, and the time curve (campaign/scoring.ts) is
 * gentle beyond it. Levels not listed here fall back to `defaultPar` (campaign/levels.ts).
 */
import { campaignLevel, defaultPar, sourceLevelsOf } from '../levels';

// length: c1-02, c1-04..c1-07, c1-09 and c1-10 measured again after the length pass (2026-11-29)
export const MEASURED_PAR: Readonly<Record<string, number>> = {
  'c1-01': 184,
  'c1-02': 210,
  // levels-ch1a: measured 2026-11-29 (tests/sim/campaign-levels.test.ts)
  'c1-03': 148,
  'c1-04': 252,
  'c1-05': 225,
  'c1-06': 195,
  'c1-08': 112, // re-measured 2026-12-02: the junction hall is no longer held (no tasks)
  'c1-09': 258, // ch1b:
  // bosses:
  'c1-07': 163,
  'c1-10': 201, // progression: re-measured after the encounter pass (2026-11-29)
  // chapter 2 (maren)
  'c2-01': 115,
  'c2-02': 133,
  'c2-03': 128,
  'c2-04': 123,
  'c2-05': 120,
  'c2-06': 163,
  'c2-07': 113,
  'c2-08': 115,
  'c2-09': 138,
  'c2-10': 157,
  // chapter 3 (emberlock)
  'c3-01': 102,
  'c3-02': 111,
  'c3-03': 106,
  'c3-04': 114,
  'c3-05': 102,
  'c3-06': 137,
  'c3-07': 90,
  'c3-08': 102,
  'c3-09': 128,
  // overhaul phase 7: re-measured after Regent Anvil's phase-3 combos and openings (2026-12-02)
  'c3-10': 162,
};

/** Par in seconds for a level: measured when it is built, the starting estimate otherwise. */
export function levelPar(levelId: string): number {
  // a five-level run is two of the measured original levels back to back
  const src = /^c\d-\d\d$/.test(levelId) ? sourceLevelsOf(levelId) : null;
  if (src && MEASURED_PAR[src[0]] && MEASURED_PAR[src[1]]) return MEASURED_PAR[src[0]] + MEASURED_PAR[src[1]];
  const gen = GENERATED_PAR[levelId];
  if (gen) return gen;
  const meta = campaignLevel(levelId);
  return meta ? defaultPar(meta) : 0;
}

/**
 * Par for the generated runs (chapters 4 to 6): the autopilot's main-line time, measured after the
 * overhaul's phase 4 route rework, re-measured in phase 7 after the fight sizes and shard ledges
 * changed (2026-12-02, tests/sim/campaign-levels.test.ts re-checks it).
 */
export const GENERATED_PAR: Record<string, number> = {
  'c4-01': 281,
  'c4-02': 365,
  'c4-03': 355,
  'c4-04': 440,
  'c4-05': 458,
  'c5-01': 238,
  'c5-02': 244,
  'c5-03': 269,
  'c5-04': 325,
  'c5-05': 353,
  'c6-01': 294,
  'c6-02': 371,
  'c6-03': 356,
  'c6-04': 480,
  'c6-05': 424,
};
