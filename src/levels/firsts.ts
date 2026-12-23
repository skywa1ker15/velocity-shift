/**
 * The first moves of an endless run: one jump, one slide, one wall-run, each on its own.
 *
 * Laid through a `Course` like any section and to the same rules (levels/sections.ts), with one more:
 * nothing here can end in a fall. Under every gap the floor slopes back up to the far side, so a
 * runner who misses the move, or never makes it, loses a moment and runs on. The slope is hidden in the
 * drop: from the edge it still reads as a gap to clear.
 */
import type { Lay } from './rides';

type Rng = () => number;

/** The floor under a gap: down `drop` m at its near edge, up to `dy` at its far one. */
export function net(l: Lay, z0: number, z1: number, drop: number, w: number, dy = 0) {
  l.b.ramp([l.x, l.y - drop, z0], [l.x, l.y + dy, z1], w, { h: 0.6, mat: 'dark' });
}

/** A lit line across the floor at `z`: go from here. */
const line = (l: Lay, z: number, w: number, y = l.y) =>
  l.b.strip([l.x, y + 0.03, z], [w - 1.2, 0.05, 0.3], 1);

/** One gap, or one low rail, with a long floor on both sides. Returns where it ends, and its height. */
export function layFirstJump(l: Lay, r: Rng): [number, number] {
  const { b, x, y } = l;
  l.cp(l.z + 3);
  if (r() < 0.3) {
    // a rail across the way: run into it and the runner vaults it anyway
    const at = l.z + 12 + r() * 2;
    const end = l.z + 26;
    b.plat(x, y, (l.z + end) / 2, 11, end - l.z, { mat: l.base });
    b.solid({ p: [x, y + 0.35, at], s: [10.4, 0.7, 0.6], mat: l.alt });
    b.strip([x, y + 0.72, at], [10, 0.05, 0.12], 1);
    l.pt(0, 0, at - 1.8, 'j', 0.6);
    l.pt(0, 0, end - 2);
    return [end, y];
  }
  const edge = l.z + 10;
  const gap = 3 + r() * 1.4;
  // (level, or down onto a lower floor: both are easier than up)
  const dy = r() < 0.5 ? 0 : -0.8;
  const far = edge + gap;
  b.plat(x, y, l.z + 5, 11, 10, { mat: l.base });
  net(l, edge, far, 1.5, 11, dy);
  b.plat(x, y + dy, far + 6, 12, 12, { mat: l.base });
  line(l, edge - 0.4, 11);
  line(l, far + 0.4, 12, y + dy);
  l.pt(0, 0, edge - 1.4, 'j', 0.6);
  l.pt(0, dy, far + 10);
  return [far + 12, y + dy];
}

/** One arch to slide under. */
export function layFirstSlide(l: Lay, r: Rng): number {
  const { b, x, y } = l;
  const deep = 1.2 + r() * 1.4;
  const at = l.z + 11 + r() * 2;
  const end = l.z + 26;
  l.cp(l.z + 3);
  b.plat(x, y, (l.z + end) / 2, 9, end - l.z, { mat: l.base });
  b.solid({ p: [x, y + 1.05 + 0.8, at], s: [9, 1.6, deep], mat: l.alt });
  b.strip([x, y + 1.02, at - deep / 2 - 0.02], [8.4, 0.06, 0.06], 1);
  for (const s of [-1, 1]) b.decor('box', [x + s * 4.9, y + 2.4, at], [0.8, 4.8, deep + 0.6], 'dark');
  b.decor('box', [x, y + 3.2, at], [10.6, 0.5, deep + 0.3], 'dark');
  l.pt(0, 0, at - 2.6, 's');
  l.pt(0, 0, at + 3.6, 'u');
  l.pt(0, 0, end - 2);
  return end;
}

/** One wall to run along over a wide gap, on either side. */
export function layFirstWall(l: Lay, r: Rng): number {
  const { b, x, y } = l;
  const s = r() < 0.5 ? 1 : -1;
  const edge = l.z + 12;
  const gap = 10.5 + r() * 2.5;
  const far = edge + gap;
  l.cp(l.z + 3);
  b.plat(x, y, l.z + 6, 10, 12, { mat: l.base });
  net(l, edge, far, 2.6, 10);
  b.wall(x + s * 3, y - 2, (edge - 4 + far + 1) / 2, 0.8, 8, gap + 5);
  // a lit band along the wall at the height of the run, and the line to it on the floor
  b.strip([x + s * 2.58, y + 1.9, (edge + far) / 2], [0.05, 0.12, gap + 2], 1);
  b.strip([x + s * 1.7, y + 0.03, edge - 3.6], [0.25, 0.05, 6], 1);
  b.plat(x, y, far + 7, 12, 14, { mat: l.base });
  line(l, far + 0.4, 12);
  l.pt(s * 1.7, 0, edge - 4);
  l.pt(s * 1.7, 0, edge - 1.1, 'j', 0.8);
  l.pt(s * 2.2, 1, edge + 3);
  l.pt(s * 2.2, 1, far - 1, undefined, 2);
  l.pt(0, 0, far + 12);
  return far + 14;
}
