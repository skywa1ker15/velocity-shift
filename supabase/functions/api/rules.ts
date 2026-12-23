/**
 * The rules of the online service: what a request must look like, what a run may claim, and what is
 * kept. Pure apart from the `Store` it is handed: index.ts gives it the database, the tests a plain
 * object in memory. It imports nothing, so Deno, Node and the test runner all read it as it is.
 *
 * Every answer the game is meant to get has status 200, refusals too ({ ok: false, why }): a browser
 * prints any other status in its console, and a refused run is not a fault of the page.
 *
 * What the checks stop: made-up numbers typed into a request, a run claimed in no time, the same run
 * sent twice, a run on an old route or another day's. What they do not stop: someone who waits as
 * long as the run would take and then claims a distance the game could really give, or who drives
 * the real game with a program. The game runs on the player's own machine, so nobody can rule that
 * out from here.
 */

/** The route generation in play (src/endless/sector.ts). Deploy this again whenever that is raised. */
export const ROUTE_GEN = 4;

/** How the day's route is drawn; the same sum as dailySeed in src/endless/EndlessRun.ts. */
export const dailySeed = (day: number) => (Math.imul(day ^ 0x5bd1e995, 2654435761) >>> 0) % 0x7fffffff;
export const dayOf = (ms: number) => {
  const d = new Date(ms);
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
};
/** The Monday (UTC) of the week `ms` is in. */
export const weekOf = (ms: number) => dayOf(ms - ((new Date(ms).getUTCDay() + 6) % 7) * 86_400_000);

/**
 * What a run can really do, from the upgraded autopilot over 111 sectors (15 seeds, both doors):
 * sectors of 510 to 1,280 m, 14.5 m/s at most over a run and 18.2 in one sector, 10.5 points of
 * style a metre over a run and 23 in one sector. People find quicker lines than the autopilot does,
 * so each limit is well clear of that.
 */
export const LIMITS = {
  pace: 22,
  /** Metres any run may have on top of that (a dash off the line). */
  head: 150,
  sectorMin: 100,
  sectorMax: 2200,
  stylePerMetre: 40,
  styleHead: 2000,
  /** Three lives end a run; each sector finished gives back one at most. */
  lives: 3,
  /** The clocks: seconds a run may claim beyond those that passed (the token may come a moment late). */
  slack: 20,
  /** A token is good for this long, pauses and all (ms). */
  tokenAge: 24 * 3600_000,
  /** Around midnight a daily run may begin on the day just over, or the one about to come (ms). */
  midnight: 10 * 60_000,
  sectors: 300,
} as const;

/** Names are three numbers in one: which words (src/online/names.ts) and a figure of two digits. */
export const NAME = { first: 64, second: 64, from: 10, to: 99 } as const;
const NAMES = NAME.first * NAME.second * (NAME.to - NAME.from + 1);

export const SAVE_MAX = 24_000;
const BODY_MAX = 40_000;
const TOP = 10;

/** Requests allowed in ten minutes: from one player, and from one network (a school shares one). */
const RATE = { player: 90, net: 600, submitNet: 300, backup: 40, restore: 20 } as const;

export interface RunClaim {
  distance: number;
  style: number;
  sector: number;
  seconds: number;
  falls: number;
  doors: string[];
}

const whole = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const real = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Why a claimed run is refused, or null. `passed`: seconds on the server's clock since it began. */
export function refuse(run: RunClaim, passed: number): string | null {
  const { distance, style, sector, seconds, falls, doors } = run;
  if (
    !whole(distance, 1, 5_000_000) ||
    !whole(style, 0, 100_000_000) ||
    !whole(sector, 1, LIMITS.sectors) ||
    !real(seconds, 0, 86_400) ||
    !whole(falls, 0, 1000) ||
    !Array.isArray(doors)
  )
    return 'shape';
  if (seconds > passed + LIMITS.slack) return 'clock';
  if (distance > LIMITS.head + LIMITS.pace * seconds) return 'pace';
  if (distance < (sector - 1) * LIMITS.sectorMin || distance > sector * LIMITS.sectorMax) return 'sector';
  if (doors.length !== sector || doors[0] !== 'safe' || doors.some((d) => d !== 'safe' && d !== 'risky'))
    return 'doors';
  if (style > LIMITS.styleHead + LIMITS.stylePerMetre * distance) return 'style';
  if (falls < LIMITS.lives || falls > LIMITS.lives + sector - 1) return 'falls';
  return null;
}

export interface Route {
  gen: number;
  seed: number;
  day: number;
}
/** Why a route cannot be started, or null. */
export function refuseRoute(r: Route, now: number): string | null {
  if (!whole(r.gen, 1, 9999) || !whole(r.seed, 0, 0xffffffff) || !whole(r.day, 0, 99999999)) return 'shape';
  if (r.gen !== ROUTE_GEN) return 'gen';
  if (!r.day) return null;
  if (![0, -1, 1].some((k) => dayOf(now + k * LIMITS.midnight) === r.day)) return 'day';
  return r.seed === dailySeed(r.day) ? null : 'day';
}

/** The boards. A day's run has the day's own; any other has its route's. */
export const boardOf = (r: Route) => (r.day ? `d:${r.day}` : `r:${r.gen}:${r.seed}`);
export const ALL_TIME = 'a';
export const weekBoard = (now: number) => `w:${weekOf(now)}`;

// ----- what is counted -----------------------------------------------------------------------------
const EVENTS = [
  'visit',
  'play',
  'first_move',
  'first_fall',
  'sector',
  'run_end',
  'run_again',
  'share',
  'challenge_open',
  'error',
] as const;
/** The only things an event may carry. Anything else is dropped. */
const FIELDS = new Set([
  ...['kind', 'sector', 'cause', 'distance', 'seconds', 's', 'falls', 'quit', 'same', 'daily', 'risk'],
  ...['how', 'where', 'result', 'placed', 'type', 'line'],
]);
const WORD = /^[A-Za-z][A-Za-z0-9_-]{0,23}$/;

export interface Counted {
  name: string;
  data: Record<string, string | number | boolean>;
}
export interface Visit {
  id: string;
  device: 'desktop' | 'phone' | 'tablet';
  /** Days since this device first played, and whether this is its first visit. */
  age: number;
  first: boolean;
}

/** A batch as sent, with everything not on the lists above taken out. Null: not a batch at all. */
export function cleanBatch(raw: any): { visit: Visit; events: Counted[] } | null {
  if (!raw || typeof raw !== 'object' || !UUID.test(raw.visit) || !Array.isArray(raw.events)) return null;
  const events: Counted[] = [];
  for (const e of raw.events.slice(0, 60)) {
    if (!Array.isArray(e) || !EVENTS.includes(e[0])) continue;
    const data: Counted['data'] = {};
    for (const [k, v] of Object.entries(e[1] && typeof e[1] === 'object' ? e[1] : {})) {
      if (!FIELDS.has(k)) continue;
      // (a sector names a row of the day's totals, so it must be one that could be)
      if (k === 'sector' && !whole(v, 1, LIMITS.sectors)) continue;
      if (typeof v === 'boolean') data[k] = v;
      else if (real(v, -1e7, 1e7)) data[k] = Math.round(v * 10) / 10;
      else if (typeof v === 'string' && WORD.test(v)) data[k] = v;
    }
    if (e[0] !== 'sector' || data.sector) events.push({ name: e[0], data });
  }
  return {
    visit: {
      id: raw.visit.toLowerCase(),
      device: raw.device === 'phone' || raw.device === 'tablet' ? raw.device : 'desktop',
      age: whole(raw.age, 0, 100_000) ? Math.min(400, raw.age) : 0,
      first: raw.first === true,
    },
    events,
  };
}

// ----- the store -----------------------------------------------------------------------------------
/** rank, name, distance, style, is it you. */
export type Row = [number, number, number, number, boolean];
export interface BoardAnswer {
  rows: Row[];
  you: Row | null;
  total: number;
}
export interface Submission {
  token: string;
  player: string;
  hash: string;
  name: number;
  /** The run's own board first. */
  boards: string[];
  distance: number;
  style: number;
  sector: number;
  seconds: number;
  top: number;
}
export type Put = 'ok' | 'changed' | 'full';
export interface Store {
  /** The signing secret (hex). It is made in the database and never leaves the server. */
  secret(): Promise<string>;
  /** Count a request under each key, in ten-minute slots. False once one is past its limit. */
  hit(keys: string[], limits: number[]): Promise<boolean>;
  /** Keep a run where it beats what is there, once per token. Null: that id has another secret. */
  submit(s: Submission): Promise<BoardAnswer[] | null>;
  board(board: string, player: string | null, top: number): Promise<BoardAnswer>;
  rename(player: string, hash: string, name: number): Promise<boolean>;
  count(visit: Visit, country: string | null, events: Counted[]): Promise<void>;
  /** `was`: the versions the sender may be replacing; anything else there means someone else wrote. */
  putSave(hash: string, save: string, was: string[], stamp: string): Promise<Put>;
  getSave(hash: string): Promise<{ save: string; stamp: string; at: number } | null>;
  dropSave(hash: string): Promise<void>;
}

// ----- hashes and tokens -----------------------------------------------------------------------------
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^[0-9a-f]{64}$/;
/** Letters and digits nobody mixes up (no I, L, O or U). Twelve of them: 60 bits. */
const RECOVERY = /^[0-9A-HJKMNP-TV-Z]{12}$/;
const STAMP = /^[0-9a-f]{16}$/;
const SAVE = /^VS\d{1,3}\.[0-9a-f]{8}\.[A-Za-z0-9_-]+$/;

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) =>
  Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
export const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

const hmacKey = (secret: string) =>
  crypto.subtle.importKey('raw', unhex(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const sign = async (secret: string, text: string) =>
  hex(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(text)));

interface Start extends Route {
  id: string;
  player: string;
  at: number;
}
/** "id.player.gen.seed.day.time.signature": plain to read, and useless once changed. */
export async function makeToken(secret: string, s: Start) {
  const text = [s.id, s.player, s.gen, s.seed, s.day, s.at].join('.');
  return `${text}.${await sign(secret, 'start.' + text)}`;
}
export async function readToken(secret: string, token: unknown): Promise<Start | null> {
  if (typeof token !== 'string' || token.length > 300) return null;
  const p = token.split('.');
  if (p.length !== 7 || !KEY.test(p[6])) return null;
  const good = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret),
    unhex(p[6]),
    enc.encode('start.' + p.slice(0, 6).join('.')),
  );
  return good
    ? { id: p[0], player: p[1], gen: Number(p[2]), seed: Number(p[3]), day: Number(p[4]), at: Number(p[5]) }
    : null;
}

// ----- requests --------------------------------------------------------------------------------------
/** The game itself, this project's previews, and a developer's own machine. */
export const allowedOrigin = (o: string | null): o is string =>
  !!o &&
  (/^https:\/\/velocity-shift(-[a-z0-9-]+)?\.vercel\.app$/.test(o) ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(o));

type Reply = Record<string, unknown>;
const no = (why: string): Reply => ({ ok: false, why });

export async function handle(req: Request, store: Store, now = Date.now()): Promise<Response> {
  const origin = req.headers.get('origin');
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  const answer = (status: number, body: Reply | null) =>
    new Response(body && JSON.stringify(body), { status, headers });
  if (!allowedOrigin(origin)) return answer(403, no('origin'));
  headers['access-control-allow-origin'] = origin;
  headers.vary = 'origin';
  if (req.method === 'OPTIONS') {
    headers['access-control-allow-methods'] = 'POST';
    headers['access-control-allow-headers'] = 'content-type';
    headers['access-control-max-age'] = '86400';
    return answer(204, null);
  }
  if (req.method !== 'POST') return answer(405, no('method'));
  if (Number(req.headers.get('content-length')) > BODY_MAX) return answer(200, no('size'));
  const text = await req.text();
  if (text.length > BODY_MAX) return answer(200, no('size'));
  let body: any;
  try {
    body = JSON.parse(text);
  } catch {
    return answer(200, no('shape'));
  }
  if (!body || typeof body !== 'object') return answer(200, no('shape'));
  const what = new URL(req.url).pathname.split('/').pop() ?? '';
  if (!Object.hasOwn(DO, what)) return answer(404, no('path'));
  try {
    const secret = await store.secret();
    // the address is only ever seen here: what is kept is a hash that changes every day
    const from = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'none';
    const net = (await sign(secret, `net.${dayOf(now)}.${from}`)).slice(0, 20);
    const country = /^[A-Z]{2}$/.exec(req.headers.get('cf-ipcountry') ?? '')?.[0] ?? null;
    const c: Call = { body, store, secret, net, now };
    // any request may carry a batch of counts along; it must never spoil what it came with
    const batch = cleanBatch(body.batch);
    const counted = batch?.events.length
      ? store.hit([`n:${net}`], [RATE.net]).then((ok) => {
          if (ok) return store.count(batch.visit, country === 'XX' ? null : country, batch.events);
        })
      : null;
    const [reply] = await Promise.all([DO[what](c), counted?.catch(() => {})]);
    return answer(200, reply);
  } catch {
    return answer(503, no('down'));
  }
}

interface Call {
  body: any;
  store: Store;
  secret: string;
  net: string;
  now: number;
}
const known = (b: any) => UUID.test(b.player) && KEY.test(b.key);

const DO: Record<string, (c: Call) => Promise<Reply>> = {
  /** Only counts, no question. */
  events: async () => ({ ok: true }),

  /** A run begins: a signed note of who, where and when. Nothing is stored. */
  start: async ({ body, secret, now }) => {
    const { gen, seed, day, player } = body;
    if (!UUID.test(player)) return no('shape');
    const why = refuseRoute({ gen, seed, day }, now);
    if (why) return no(why);
    const id = hex(crypto.getRandomValues(new Uint8Array(12)));
    return { ok: true, token: await makeToken(secret, { id, player, gen, seed, day, at: now }) };
  },

  submit: async ({ body, store, secret, net, now }) => {
    if (!known(body) || !whole(body.name, 0, NAMES - 1)) return no('shape');
    const start = await readToken(secret, body.token);
    if (!start || start.player !== body.player) return no('token');
    if (start.gen !== ROUTE_GEN) return no('gen');
    if (now - start.at > LIMITS.tokenAge) return no('old');
    const run = body.run ?? {};
    const why = refuse(run, (now - start.at) / 1000);
    if (why) return no(why);
    const free = await store.hit([`p:${body.player}`, `s:${net}`], [RATE.player, RATE.submitNet]);
    if (!free) return no('rate');
    const boards = await store.submit({
      token: start.id,
      player: body.player,
      hash: await sha256(body.key),
      name: body.name,
      // (a run belongs to the week it ended in)
      boards: [boardOf(start), weekBoard(now), ALL_TIME],
      distance: run.distance,
      style: run.style,
      sector: run.sector,
      seconds: Math.round(run.seconds),
      top: TOP,
    });
    if (!boards) return no('player');
    const [board, week] = boards;
    return { ok: true, board, week: { you: week.you, total: week.total } };
  },

  /** `board`: a route's (gen, seed, day), or the word 'week' or 'all'. */
  board: async ({ body, store, net, now }) => {
    const { which, gen, seed, day } = body;
    let board: string;
    if (which === 'all') board = ALL_TIME;
    else if (which === 'week') board = weekBoard(now);
    else if (whole(gen, 1, 9999) && whole(seed, 0, 0xffffffff) && whole(day, 0, 99999999))
      board = boardOf({ gen, seed, day });
    else return no('shape');
    if (!(await store.hit([`n:${net}`], [RATE.net]))) return no('rate');
    return { ok: true, board: await store.board(board, UUID.test(body.player) ? body.player : null, TOP) };
  },

  name: async ({ body, store }) => {
    if (!known(body) || !whole(body.name, 0, NAMES - 1)) return no('shape');
    if (!(await store.hit([`p:${body.player}`], [RATE.player]))) return no('rate');
    // (a player with no run handed in yet is not known here, and need not be)
    return { ok: await store.rename(body.player, await sha256(body.key), body.name) };
  },

  /** Keep a save under a recovery code. An empty save deletes it. */
  backup: async ({ body, store, net }) => {
    const { code, save, was, stamp } = body;
    if (!RECOVERY.test(code)) return no('code');
    if (!(await store.hit([`b:${net}`], [RATE.backup]))) return no('rate');
    const hash = await sha256('save.' + code);
    if (save === '') {
      await store.dropSave(hash);
      return { ok: true };
    }
    if (typeof save !== 'string' || !SAVE.test(save) || !STAMP.test(stamp)) return no('shape');
    if (save.length > SAVE_MAX) return no('size');
    const old = (Array.isArray(was) ? was : []).filter((x) => STAMP.test(x)).slice(-6);
    const put = await store.putSave(hash, save, [...old, stamp], stamp);
    return put === 'ok' ? { ok: true } : no(put);
  },

  restore: async ({ body, store, net }) => {
    if (!RECOVERY.test(body.code)) return no('code');
    if (!(await store.hit([`g:${net}`], [RATE.restore]))) return no('rate');
    const found = await store.getSave(await sha256('save.' + body.code));
    return found ? { ok: true, ...found } : no('none');
  },
};
