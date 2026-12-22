/**
 * The two doors a sector ends in, side by side: one safe, one risky. The runner takes one by running
 * through it. Headless: where they stand, which one a place belongs to, and the autopilot's way
 * through each. They are drawn by DoorsView.
 *
 * Nothing between or around them collides, so a late choice, or none, never stops the runner. Right
 * on the post between them counts as the safe door.
 */
import type { DoorsDef, LevelData } from '../levels/types';
import type { Risk } from './kinds';

/** The middle of each door, this far to the side of the middle of the way (m). */
export const DOOR_SIDE = 3.1;
/** Half the width of the post between them (m). */
const POST = 0.25;
/** The HUD names the doors from this far (m). */
export const DOORS_SEEN = 48;

/** Amber means more risk for more reward. Never red: that only means "this kills you". */
export const DOOR_COLOR: Record<Risk, number> = { safe: 0x4fe3cf, risky: 0xffb020 };

interface Point {
  x: number;
  y: number;
  z: number;
}

/** Metres to the runner's right of the middle, and metres still to go. */
const across = (d: DoorsDef, p: Point) => (p.x - d.p[0]) * -d.f[1] + (p.z - d.p[2]) * d.f[0];
const toGo = (d: DoorsDef, p: Point) => (d.p[0] - p.x) * d.f[0] + (d.p[2] - p.z) * d.f[1];

/** The door at `p`'s side of the way. */
export function doorAt(d: DoorsDef | undefined, p: Point): Risk {
  return d && across(d, p) * d.risky > POST ? 'risky' : 'safe';
}

/** The middle of a door, at floor height. */
export function doorCentre(d: DoorsDef, door: Risk): [number, number, number] {
  const s = (door === 'risky' ? d.risky : -d.risky) * DOOR_SIDE;
  return [d.p[0] - d.f[1] * s, d.p[1], d.p[2] + d.f[0] * s];
}

export interface DoorsAhead {
  /** The door on the left (the other is on the right). */
  left: Risk;
  /** The door the runner would take from where they are now. */
  aim: Risk;
  /** The place behind each. */
  names: Record<Risk, string>;
}

/** What the HUD says about the doors: null until they are near, and once they are passed. */
export function doorsAhead(d: DoorsDef | undefined, p: Point): DoorsAhead | null {
  if (!d) return null;
  const to = toGo(d, p);
  if (to < 0 || to > DOORS_SEEN || Math.abs(across(d, p)) > 10 || Math.abs(p.y - d.p[1]) > 8) return null;
  return {
    left: d.risky === -1 ? 'risky' : 'safe',
    aim: doorAt(d, p),
    names: { safe: d.to.safe.name, risky: d.to.risky.name },
  };
}

/**
 * Turn the finish of a sector just laid into two doors, and lead the autopilot's line (which is the
 * route the Fade follows too) through the safe one. Every point after the choice also carries its
 * place on the way to the risky door.
 */
export function layDoors(data: LevelData, risky: 1 | -1, to: DoorsDef['to']) {
  const [x, y, z] = data.finish.p;
  // the line's last point is straight on from the finish, whichever way the course has turned
  const end = data.bot.pop()!.p;
  const l = Math.hypot(end[0] - x, end[2] - z);
  const f: [number, number] = [(end[0] - x) / l, (end[2] - z) / l];
  const d: DoorsDef = { p: [x, y - data.finish.s[1] / 2, z], f, risky, to };
  data.doors = d;
  const at = (door: Risk, along: number): [number, number, number] => {
    const c = doorCentre(d, door);
    return [c[0] + f[0] * along, c[1], c[2] + f[1] * along];
  };
  data.bot.push({ p: [x - f[0] * 34, d.p[1], z - f[1] * 34] });
  for (const along of [-9, l]) data.bot.push({ p: at('safe', along), risky: at('risky', along) });
}
