/**
 * Challenge links: a finished run, small enough to send to someone who then runs the same route.
 *
 * The link carries what makes the route (seed, route generation), the doors taken, and how far and
 * how well the run went. No name and no text: nothing in it is ever shown as words, only as numbers.
 *
 * A link can come from anywhere, so nothing in it is trusted. The code must have the right shape and
 * checksum, every number is held to its range, and what the game says about it says that nobody
 * checked it. (The checksum catches a link cut short or mistyped; it is no proof of anything.)
 *
 * The code is these bytes in base64url, about 20 characters:
 *   format · route generation · seed · number of doors · a bit for each risky door · distance ·
 *   style · checksum (2 bytes). Numbers are seven bits to a byte, lowest first.
 */
import type { Risk } from '../endless/kinds';
import { ROUTE_GEN } from '../endless/sector';
import { LINK_PARAM as PARAM } from './param';

/** Where the game lives: links and pictures always name it, wherever they were made. */
export const SITE = 'https://velocity-shift.vercel.app';
export const SITE_NAME = 'velocity-shift.vercel.app';

export interface Challenge {
  gen: number;
  seed: number;
  /** The door taken into each sector; the first is always 'safe'. Its length is the sector reached. */
  doors: Risk[];
  /** Metres, and the style score. */
  distance: number;
  style: number;
}

const FORMAT = 1;
export const LIMITS = {
  seed: 0x7fffffff,
  gen: 0xffff,
  doors: 400,
  /** Metres to a sector: more than any sector gives. */
  perSector: 2000,
  style: 50_000_000,
  /** Characters: the longest code this file writes is well under it. */
  code: 160,
} as const;

/** What a link turned out to be. `old` and `new`: made under an earlier or later route generation. */
export type LinkRead = { state: 'ok'; challenge: Challenge } | { state: 'old' | 'new' | 'bad' };

const whole = (n: number, lo: number, hi: number) =>
  Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.floor(n))) : lo;

/** Every field in its range (both ways: a link is never written that would not be read). */
export function tidy(c: Challenge): Challenge {
  const doors = c.doors.slice(0, LIMITS.doors).map((d): Risk => (d === 'risky' ? 'risky' : 'safe'));
  if (doors.length) doors[0] = 'safe';
  else doors.push('safe');
  return {
    gen: whole(c.gen, 0, LIMITS.gen),
    seed: whole(c.seed, 0, LIMITS.seed),
    doors,
    distance: whole(c.distance, 1, doors.length * LIMITS.perSector),
    style: whole(c.style, 0, LIMITS.style),
  };
}

function sum(bytes: readonly number[]): [number, number] {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  h = (h ^ (h >>> 16)) & 0xffff;
  return [h >> 8, h & 255];
}

export function encodeChallenge(run: Challenge): string {
  const c = tidy(run);
  const out: number[] = [FORMAT];
  const num = (n: number) => {
    for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128);
    out.push(n);
  };
  num(c.gen);
  num(c.seed);
  num(c.doors.length);
  for (let i = 0; i < c.doors.length; i += 8)
    out.push(c.doors.slice(i, i + 8).reduce((b, d, k) => b | (d === 'risky' ? 1 << k : 0), 0));
  num(c.distance);
  num(c.style);
  out.push(...sum(out));
  return btoa(String.fromCharCode(...out))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function decodeChallenge(code: string): LinkRead {
  const bad: LinkRead = { state: 'bad' };
  if (code.length > LIMITS.code || !/^[A-Za-z0-9_-]+$/.test(code)) return bad;
  let raw: string;
  try {
    raw = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  } catch {
    return bad;
  }
  const bytes = Array.from(raw, (x) => x.charCodeAt(0));
  const body = bytes.slice(0, -2);
  const [a, b] = sum(body);
  if (body.length < 7 || a !== bytes[body.length] || b !== bytes[body.length + 1]) return bad;
  if (body[0] !== FORMAT) return { state: body[0] > FORMAT ? 'new' : 'bad' };

  let at = 1;
  /** NaN once the bytes run out, or for a number longer than any of ours. */
  const num = () => {
    let n = 0;
    for (let k = 0, unit = 1; k < 5; k++, unit *= 128) {
      if (at >= body.length) return NaN;
      const x = body[at++];
      n += (x & 127) * unit;
      if (x < 128) return n;
    }
    return NaN;
  };
  const gen = num();
  if (Number.isNaN(gen)) return bad;
  // (another generation may well have written the rest differently: read no further)
  if (gen !== ROUTE_GEN) return { state: gen < ROUTE_GEN ? 'old' : 'new' };
  const seed = num(),
    count = num();
  if (!(seed <= LIMITS.seed) || !(count >= 1 && count <= LIMITS.doors)) return bad;
  const doors: Risk[] = [];
  for (let i = 0; i < count; i++) {
    if (at + (i >> 3) >= body.length) return bad;
    doors.push(body[at + (i >> 3)] & (1 << (i & 7)) ? 'risky' : 'safe');
  }
  at += Math.ceil(count / 8);
  const distance = num(),
    style = num();
  if (Number.isNaN(distance) || Number.isNaN(style) || at !== body.length) return bad;
  return { state: 'ok', challenge: tidy({ gen, seed, doors, distance, style }) };
}

export const challengeLink = (run: Challenge) => `${SITE}/?${PARAM}=${encodeChallenge(run)}`;

/** The challenge in a page address (its `?…` part), or null when it holds none. */
export function readLink(search: string): LinkRead | null {
  const code = new URLSearchParams(search).get(PARAM);
  return code === null ? null : decodeChallenge(code);
}

const metres = (n: number) => n.toLocaleString('en-GB') + ' m';

/** The one line a challenge opens on. */
export const challengeLine = (c: Challenge) => `Someone ran ${metres(c.distance)} on this route. Beat it.`;

/** How a run did against the link it was started from. */
export function challengeOutcome(distance: number, c: Challenge): { beaten: boolean; text: string } {
  const d = distance - c.distance;
  return {
    beaten: d > 0,
    text:
      d > 0
        ? `You beat it: ${metres(d)} past their ${metres(c.distance)}`
        : d === 0
          ? `Level with their ${metres(c.distance)}`
          : `${metres(-d)} short of their ${metres(c.distance)}`,
  };
}

/** Why a link cannot be played, plainly. */
export const LINK_TROUBLE: Record<'old' | 'new' | 'bad', { title: string; text: string }> = {
  old: {
    title: 'This link is for an older version',
    text: 'The routes have changed since it was made, so the one it names cannot be run any more.',
  },
  new: {
    title: 'This link is for a newer version',
    text: 'Reload this page to get the latest version of the game, then open the link again.',
  },
  bad: {
    title: 'This link does not work',
    text: 'Part of it is missing or was changed on the way. Ask for it again, or start a run of your own.',
  },
};

/**
 * After a run on a route of its own: is another go at that route the likelier wish than a new one?
 * A short run ended on something the player has just seen and can now beat. Being caught by the Fade
 * is about pace, not the place; and after a long run, getting back to where it ended takes minutes.
 */
export const retryFirst = (r: { sector: number; causes: readonly string[] }) =>
  r.sector <= 2 && r.causes.length > 0 && r.causes[r.causes.length - 1] !== 'fade';
