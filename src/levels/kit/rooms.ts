/**
 * Rooms: connected rooms and corridors on one or more floors, for exploration and puzzles.
 *
 * A room is an inner rectangle with a floor, four walls and (usually) a ceiling. Rooms are placed
 * from the zone's cursor (x across, z along, y up from the cursor's floor) and joined by openings
 * through their walls: an open doorway, a cracked wall only the blade opens (side rooms, secrets),
 * a timber door that breaks, or a gate a level event raises. Rooms on an upper floor sit on the
 * walls of the ones below; a `hole` in a floor is a stairwell, climbed by a `ramp`.
 *
 * Each room builds its own walls just outside its inner rectangle, so two rooms side by side have
 * a double wall between them and no collider ever shares a face with another. An opening between
 * two rooms is cut through both walls by `connect`.
 */
import type { MatId } from '../types';
import { crackedWall, CRACK, gate, wallX, wallZ, type Opening } from './parts';
import type { Zone } from './zone';

export type Side = 's' | 'n' | 'l' | 'r';
export type DoorKind = 'open' | 'cracked' | 'door' | 'gate';

export interface RoomSpec {
  id: string;
  /** Centre of the inner rectangle from the cursor (x across, z along), inner width and depth. */
  x: number;
  z: number;
  w: number;
  d: number;
  /** Floor height above the cursor's floor (default 0) and ceiling height (default 4). */
  y?: number;
  h?: number;
  /** false: open to the sky (a yard). */
  roof?: boolean;
  /** A stairwell cut in the floor: centre from the room's centre, and size. */
  hole?: { x: number; z: number; w: number; d: number };
  /** false: no floor of its own (it stands on something else). */
  floor?: boolean;
  floorMat?: MatId;
  wallMat?: MatId;
  /** Walls the runner can run along (the long sides of a corridor, say). */
  wallrun?: Side[];
}

export interface DoorSpec {
  room: string;
  side: Side;
  /** Offset along the wall from the room's centre (default 0). */
  at?: number;
  w?: number;
  h?: number;
  kind?: DoorKind;
  /** For a gate: the level event that raises it. */
  event?: string;
}

export interface ConnectSpec extends Omit<DoorSpec, 'room'> {
  /** The room the opening is described from (`side`, `at`), and the room on its other side. */
  a: string;
  b: string;
}

export interface RoomsOpts {
  rooms: RoomSpec[];
  /** Openings to the outside. */
  doors?: DoorSpec[];
  /** Openings between two rooms. */
  connect?: ConnectSpec[];
  /** Wall thickness (default 0.5). */
  t?: number;
}

export interface BuiltRoom {
  spec: RoomSpec;
  /** Centre of the inner rectangle and floor height (unrolled). */
  x: number;
  y: number;
  z: number;
  /** A point in the room, from its centre. */
  at(x: number, z: number, up?: number): [number, number, number];
  /** The middle of one of its walls' openings on the given side, on the floor, `out` metres outside the room. */
  door(side: Side, at?: number, out?: number): [number, number, number];
}

export interface Rooms {
  room(id: string): BuiltRoom;
  /** Events fired by the cracked walls, by "room:side". */
  cracks: Record<string, string>;
}

const OPP: Record<Side, Side> = { s: 'n', n: 's', l: 'r', r: 'l' };

export function rooms(zn: Zone, o: RoomsOpts): Rooms {
  const b = zn.b,
    t = o.t ?? 0.5;
  const ox = zn.x,
    oy = zn.y,
    oz = zn.z;
  const built = new Map<string, BuiltRoom>();
  for (const r of o.rooms) {
    const x = ox + r.x,
      y = oy + (r.y ?? 0),
      z = oz + r.z;
    built.set(r.id, {
      spec: r,
      x,
      y,
      z,
      at: (px, pz, up = 0) => [x + px, y + up, z + pz],
      door: (side, at = 0, out = 0) => {
        const along = side === 's' || side === 'n';
        const sgn = side === 'n' || side === 'l' ? 1 : -1;
        return along ? [x + at, y, z + sgn * (r.d / 2 + out)] : [x + sgn * (r.w / 2 + out), y, z + at];
      },
    });
  }
  const get = (id: string) => {
    const r = built.get(id);
    if (!r) throw new Error(`rooms: no room '${id}'`);
    return r;
  };
  // rooms must not share space: side by side they need a double wall (2t) between their inner
  // rectangles, and a room above another stands on its walls (the lower one has no roof)
  const list = [...built.values()];
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i],
        c = list[j];
      const ox =
          Math.min(a.x + a.spec.w / 2, c.x + c.spec.w / 2) -
          Math.max(a.x - a.spec.w / 2, c.x - c.spec.w / 2) +
          2 * t,
        oz =
          Math.min(a.z + a.spec.d / 2, c.z + c.spec.d / 2) -
          Math.max(a.z - a.spec.d / 2, c.z - c.spec.d / 2) +
          2 * t;
      if (ox <= 0.01 || oz <= 0.01) continue;
      const top = (r: BuiltRoom) => r.y + (r.spec.h ?? 4) + (r.spec.roof !== false ? 0.4 : 0),
        bot = (r: BuiltRoom) => r.y - (r.spec.floor !== false ? 0.5 : 0);
      if (Math.min(top(a), top(c)) - Math.max(bot(a), bot(c)) > 0.01)
        throw new Error(`rooms: '${a.spec.id}' and '${c.spec.id}' share space`);
    }

  // every opening, per room and side (a connection cuts both rooms' walls at the same place)
  const doors: DoorSpec[] = [...(o.doors ?? [])];
  for (const c of o.connect ?? []) {
    const a = get(c.a),
      bb = get(c.b);
    const along = c.side === 's' || c.side === 'n';
    // where the opening is in the world, then the same place seen from the other room
    const world = along ? a.x + (c.at ?? 0) : a.z + (c.at ?? 0);
    const other = along ? world - bb.x : world - bb.z;
    const cw = c.kind === 'cracked' ? CRACK.w : c.w,
      ch = c.kind === 'cracked' ? CRACK.h : c.h;
    doors.push({ room: c.a, side: c.side, at: c.at, w: cw, h: ch, kind: c.kind, event: c.event });
    // the far wall is only ever an open hole: the door itself stands in the near wall
    doors.push({ room: c.b, side: OPP[c.side], at: other, w: cw, h: ch, kind: 'open' });
  }
  const cracks: Record<string, string> = {};

  for (const br of built.values()) {
    const r = br.spec,
      { x, y, z } = br;
    const H = r.h ?? 4;
    const fm = r.floorMat ?? 'base',
      wm = r.wallMat ?? 'base';
    const x0 = x - r.w / 2,
      x1 = x + r.w / 2,
      z0 = z - r.d / 2,
      z1 = z + r.d / 2;
    // floor: one slab under the room and its walls, or four round a stairwell
    if (r.floor !== false) {
      const fx0 = x0 - t,
        fx1 = x1 + t,
        fz0 = z0 - t,
        fz1 = z1 + t;
      const slab = (ax0: number, ax1: number, az0: number, az1: number) => {
        if (ax1 - ax0 < 0.05 || az1 - az0 < 0.05) return;
        b.plat((ax0 + ax1) / 2, y, (az0 + az1) / 2, ax1 - ax0, az1 - az0, { h: 0.5, mat: fm });
      };
      if (!r.hole) slab(fx0, fx1, fz0, fz1);
      else {
        const hx0 = x + r.hole.x - r.hole.w / 2,
          hx1 = x + r.hole.x + r.hole.w / 2,
          hz0 = z + r.hole.z - r.hole.d / 2,
          hz1 = z + r.hole.z + r.hole.d / 2;
        slab(fx0, fx1, fz0, hz0);
        slab(fx0, fx1, hz1, fz1);
        slab(fx0, hx0, hz0, hz1);
        slab(hx1, fx1, hz0, hz1);
      }
    }
    if (r.roof !== false) b.solid({ p: [x, y + H + 0.2, z], s: [r.w + 2 * t, 0.4, r.d + 2 * t], mat: wm });

    const mine = doors.filter((d) => d.room === r.id);
    for (const side of ['s', 'n', 'l', 'r'] as Side[]) {
      const along = side === 's' || side === 'n';
      const sgn = side === 'n' || side === 'l' ? 1 : -1;
      const ops: Opening[] = mine
        .filter((d) => d.side === side)
        .map((d) => {
          const kind = d.kind ?? 'open';
          const w = kind === 'cracked' ? CRACK.w : (d.w ?? 3),
            h = kind === 'cracked' ? CRACK.h : (d.h ?? 3.2);
          return { c: (along ? x : z) + (d.at ?? 0), w, h: Math.min(h, H) };
        });
      const wr = r.wallrun?.includes(side) ?? false;
      if (along)
        wallX(zn, x0 - t, x1 + t, sgn > 0 ? z1 + t / 2 : z0 - t / 2, y, H, t, ops, { mat: wm, wallrun: wr });
      else wallZ(zn, sgn > 0 ? x1 + t / 2 : x0 - t / 2, z0, z1, y, H, t, ops, { mat: wm, wallrun: wr });
      // what stands in each opening
      for (const d of mine.filter((q) => q.side === side)) {
        const kind = d.kind ?? 'open';
        const c = (along ? x : z) + (d.at ?? 0);
        const wallAt = along ? (sgn > 0 ? z1 + t / 2 : z0 - t / 2) : sgn > 0 ? x1 + t / 2 : x0 - t / 2;
        const px = along ? c : wallAt,
          pz = along ? wallAt : c;
        const w = d.w ?? 3,
          h = Math.min(d.h ?? 3.2, H);
        if (kind === 'cracked') {
          // (described from the room it is hidden from: the runner cuts it going outward)
          cracks[`${r.id}:${side}`] = crackedWall(zn, px, y, pz, along ? 'z' : 'x', sgn as 1 | -1);
          // a lit frame marks it for anyone looking
          for (const e of [-1, 1])
            b.decor(
              'box',
              along
                ? [px + e * (CRACK.w / 2 + 0.1), y + CRACK.h / 2, pz]
                : [px, y + CRACK.h / 2, pz + e * (CRACK.w / 2 + 0.1)],
              along ? [0.1, CRACK.h, t + 0.06] : [t + 0.06, CRACK.h, 0.1],
              'accent',
              { glow: 0.5 },
            );
        } else if (kind === 'gate' && d.event) gate(zn, px, y, pz, w, h, along ? 'z' : 'x', d.event);
        else if (kind === 'door')
          b.breakable('door', px, y, pz, {
            ground: y,
            yaw: along ? 0 : Math.PI / 2,
            scale: Math.min(1.6, w / 1.15),
          });
      }
    }
  }
  return { room: get, cracks };
}

/**
 * A ramp between two floors: from point `a` up (or down) to point `b`, `w` wide. Both are
 * positions on the walking surface in unrolled space.
 */
export function ramp(
  zn: Zone,
  a: [number, number, number],
  b: [number, number, number],
  w: number,
  mat: MatId = 'alt',
) {
  zn.b.ramp(a, b, w, { h: 0.4, mat });
}
