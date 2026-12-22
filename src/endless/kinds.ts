/** Names shared by the parts of an endless run (sector generator, rules, score, HUD, results). */

/** The door taken at a gate: it decides which version of the next sector is laid. */
export type Risk = 'safe' | 'risky';

/** A rule or condition that changes one sector (from sector 5 on). */
export type TwistId = 'lowGravity' | 'night' | 'crumble';

/** Something worth points: a roll, a near miss, a wall chain, a surge outrun. */
export interface StyleMoment {
  /** Short, for the player: "Near miss", "Wall chain ×4". */
  label: string;
  /** Points it paid, multiplier included. */
  points: number;
  sector: number;
  /** The run's distance when it happened (m). */
  distance: number;
}

/** One big moment built into a sector: a tower that comes down, a train roof, a long slide. */
export type SetPieceId = 'towerFall' | 'trainRoof' | 'longSlide';
