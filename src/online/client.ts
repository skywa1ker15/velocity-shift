/**
 * The game's side of the online service (supabase/functions/api). Everything here may fail, and
 * nothing here says so: each question is answered or comes back null, in seconds at most. After a few
 * failures in a row it stops asking for some minutes, so a player who is offline, or behind a filter,
 * is left alone. No request is ever waited for by the game.
 *
 * What the browser gives (fetch, storage, clock) comes in through `OnlineEnv`, so tests bring their own.
 */
import type { Board, BoardRow, EventData, Online, PlayEvent, RouteRef, RunReport } from './contract';
import { NAME_COUNT, nameOf } from './names';

export interface OnlineEnv {
  /** Where the service is; null: there is none here, and every call does nothing. */
  url: string | null;
  fetch(url: string, init: RequestInit): Promise<Response>;
  /** Used where a page cannot send while it closes in any other way. */
  beacon?(url: string, body: string): boolean;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  now(): number;
  wait(ms: number): Promise<void>;
  random(bytes: number): Uint8Array;
  online(): boolean;
  /** The browser asks sites not to track (Global Privacy Control, Do Not Track). */
  untracked: boolean;
  device: 'desktop' | 'phone' | 'tablet';
}

/** What this device keeps for the service, apart from the save, so a save code never carries it. */
interface Kept {
  player?: string;
  key?: string;
  name?: number;
  /** The day (days since 1970) this device first played: kept only while statistics are on. */
  firstDay?: number;
  backup?: Backup;
}
interface Backup {
  code: string;
  /** Versions that may be up there from this device: the last known, and those sent since. */
  was: string[];
  /** The save last sent (a short hash of it) and when. */
  sum: string;
  at: number;
  /** Another device has written to it since. */
  changed?: boolean;
}
export interface Placed {
  board: Board;
  /** The runner's place among everyone this week. */
  week: { rank: number; total: number } | null;
}
export interface FoundSave {
  save: string;
  /** When it was put there (ms). */
  at: number;
  stamp: string;
}

const STORE = 'velocity-shift.online';
const DAY = 86_400_000;
const TIMEOUT = 8000;
const RETRY_AFTER = 1500;
/** Failures in a row before it goes quiet, and for how long (ms). */
const PATIENCE = 3;
const REST = 5 * 60_000;
/** Counts are sent with a run's own requests, on leaving, or when this many or this old. */
const BATCH = 30;
const BATCH_AGE = 4 * 60_000;
const QUEUE_MAX = 60;
/** A board seen this recently is shown again without asking. */
const FRESH = 20_000;
/** A backup in use is brought up to date at most this often while playing. */
const BACKUP_EVERY = 10 * 60_000;

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const uuid = (b: Uint8Array) => hex(b).replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** Read a recovery code as typed: any case, any spacing, and the letters people mix up. */
export const readCode = (s: string) => {
  const c = s
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return /^[0-9A-HJKMNP-TV-Z]{12}$/.test(c) ? c : null;
};
export const showCode = (c: string) => c.replace(/(.{4})(?=.)/g, '$1-');

const count = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
/** A row or a board as the service sends it; null for anything else. */
function readRow(r: any): BoardRow | null {
  return Array.isArray(r) && count(r[0]) && count(r[1]) && count(r[2]) && count(r[3])
    ? { rank: r[0], name: nameOf(r[1]), distance: r[2], style: r[3], you: r[4] === true }
    : null;
}
export function readBoard(b: any): Board | null {
  if (!b || !Array.isArray(b.rows) || !count(b.total)) return null;
  return { rows: b.rows.map(readRow).filter(Boolean) as BoardRow[], you: readRow(b.you), total: b.total };
}

export class OnlineService implements Online {
  private kept: Kept;
  private readonly visitId: string;
  private queue: [PlayEvent, EventData][] = [];
  private queuedAt = 0;
  private failures = 0;
  private restUntil = 0;
  private start: { route: string; token: Promise<string | null> } | null = null;
  private boards = new Map<string, { at: number; board: Board }>();
  private age = 0;
  private firstVisit = false;
  private listening: ((p: Placed, run: RunReport) => void)[] = [];
  /** Is the player happy to be counted? The game sets this from its setting. */
  statsOn = () => true;

  constructor(private readonly env: OnlineEnv) {
    this.kept = this.read();
    this.visitId = uuid(env.random(16));
  }

  /** Is there a service at all? (It may still not answer.) */
  get on() {
    return !!this.env.url;
  }
  get untracked() {
    return this.env.untracked;
  }

  // ----- what the device keeps -----
  private read(): Kept {
    let raw: any = null;
    try {
      raw = JSON.parse(this.env.storage?.getItem(STORE) ?? 'null');
    } catch {
      // unreadable: a new runner
    }
    const k: Kept = {};
    if (!raw || typeof raw !== 'object') return k;
    if (/^[0-9a-f-]{36}$/.test(raw.player) && /^[0-9a-f]{64}$/.test(raw.key)) {
      k.player = raw.player;
      k.key = raw.key;
    }
    if (Number.isInteger(raw.name) && raw.name >= 0 && raw.name < NAME_COUNT) k.name = raw.name;
    if (Number.isInteger(raw.firstDay) && raw.firstDay > 0) k.firstDay = raw.firstDay;
    const b = raw.backup;
    if (b && typeof b === 'object' && readCode(String(b.code)) === b.code)
      k.backup = {
        code: b.code,
        was: Array.isArray(b.was) ? b.was.filter((x: unknown) => typeof x === 'string').slice(-5) : [],
        sum: String(b.sum ?? ''),
        at: count(b.at) ? b.at : 0,
        ...(b.changed === true ? { changed: true } : {}),
      };
    return k;
  }
  private write() {
    try {
      this.env.storage?.setItem(STORE, JSON.stringify(this.kept));
    } catch {
      // no storage: a new runner next time
    }
  }
  /** The runner this device plays as; made the first time one is needed. */
  private who() {
    const k = this.kept;
    if (!k.player || !k.key) {
      k.player = uuid(this.env.random(16));
      k.key = hex(this.env.random(32));
      this.name(); // (written with it)
      this.write();
    }
    return { player: k.player, key: k.key, name: this.name() };
  }
  private draw() {
    const b = this.env.random(4);
    return ((b[0] | (b[1] << 8) | (b[2] << 16)) + b[3] * 0x1000000) % NAME_COUNT;
  }
  private name() {
    if (this.kept.name === undefined) {
      this.kept.name = this.draw();
      this.write();
    }
    return this.kept.name;
  }
  get runnerName() {
    return nameOf(this.name());
  }
  /** Another made-up name, here at once and on the boards when the service hears of it. */
  newName() {
    this.kept.name = this.draw();
    this.write();
    this.boards.clear();
    if (this.kept.player) void this.ask('name', this.who());
    return this.runnerName;
  }

  // ----- asking -----
  /** One question. `again`: it may safely be asked twice. `force`: the player is asking, so try. */
  private async ask(
    what: string,
    body: object,
    opt: { again?: boolean; force?: boolean } = {},
  ): Promise<any> {
    const { env } = this;
    if (!env.url || !env.online()) return null;
    if (env.now() < this.restUntil && !opt.force) return null;
    const batch = this.takeBatch();
    for (let go = 0; go < (opt.again ? 2 : 1); go++) {
      if (go) await env.wait(RETRY_AFTER);
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), TIMEOUT);
      try {
        const text = JSON.stringify(go || !batch ? body : { ...body, batch });
        const r = await env.fetch(`${env.url}/${what}`, {
          method: 'POST',
          // (plain text needs no question beforehand from the browser, which would double the requests)
          body: text,
          signal: stop.signal,
          // it arrives even if the page is closed meanwhile (browsers allow 64 KB of this)
          keepalive: text.length < 60_000,
          credentials: 'omit',
          referrerPolicy: 'origin',
        });
        const out = await r.json();
        if (r.ok && out && typeof out === 'object') {
          this.failures = 0;
          this.restUntil = 0;
          return out;
        }
      } catch {
        // offline, blocked, too slow, or not our answer
      } finally {
        clearTimeout(timer);
      }
    }
    if (++this.failures >= PATIENCE) this.restUntil = env.now() + REST;
    return null;
  }

  // ----- counting -----
  /** The visit begins (once the settings are known). */
  visit() {
    if (!this.counting()) return;
    const today = Math.floor(this.env.now() / DAY);
    this.firstVisit = this.kept.firstDay === undefined;
    if (this.firstVisit) {
      this.kept.firstDay = today;
      this.write();
    }
    this.age = Math.max(0, today - this.kept.firstDay!);
    this.event('visit');
  }
  private counting() {
    return this.on && !this.env.untracked && this.statsOn();
  }
  /** Statistics were switched off: forget what was kept for them, sent or not. */
  stopCounting() {
    this.queue = [];
    delete this.kept.firstDay;
    this.write();
  }
  event(name: PlayEvent, data: EventData = {}) {
    if (!this.counting() || this.queue.length >= QUEUE_MAX) return;
    if (!this.queue.length) this.queuedAt = this.env.now();
    this.queue.push([name, data]);
    if (this.queue.length >= BATCH || this.env.now() - this.queuedAt > BATCH_AGE) void this.ask('events', {});
  }
  /** What waits to be sent. It is sent once: a count lost is better than one made twice. */
  private takeBatch() {
    if (!this.queue.length || !this.counting()) return null;
    const events = this.queue;
    this.queue = [];
    return { visit: this.visitId, device: this.env.device, age: this.age, first: this.firstVisit, events };
  }
  /** The page is being left or hidden: send what waits, without waiting for an answer. */
  leave() {
    const { env } = this;
    if (!env.url || !env.online() || env.now() < this.restUntil) return;
    const batch = this.takeBatch();
    if (batch) this.sendOff('events', { batch });
  }
  private sendOff(what: string, body: object) {
    const { env } = this,
      url = `${env.url}/${what}`,
      text = JSON.stringify(body);
    const beacon = () => {
      try {
        env.beacon?.(url, text);
      } catch {
        // then it is not sent
      }
    };
    try {
      env
        .fetch(url, {
          method: 'POST',
          body: text,
          keepalive: true,
          credentials: 'omit',
          referrerPolicy: 'origin',
        })
        .catch(() => {});
    } catch {
      beacon();
    }
  }

  // ----- runs and boards -----
  startRun(route: RouteRef) {
    if (!this.on) return;
    const { player } = this.who();
    const { gen, seed, day } = route;
    const token = this.ask('start', { player, gen, seed, day }, { again: true }).then((r) =>
      r?.ok && typeof r.token === 'string' ? (r.token as string) : null,
    );
    this.start = { route: routeKey(route), token };
  }

  async submitRun(run: RunReport): Promise<Board | null> {
    const start = this.start;
    this.start = null;
    if (!start || start.route !== routeKey(run) || run.distance <= 0) return null;
    const token = await start.token;
    if (!token) return null;
    const { distance, style, sector, seconds, falls, doors } = run;
    const r = await this.ask(
      'submit',
      { ...this.who(), token, run: { distance, style, sector, seconds, falls, doors } },
      { again: true },
    );
    const board = r?.ok ? readBoard(r.board) : null;
    if (!board) return null;
    this.boards.clear();
    this.boards.set(routeKey(run), { at: this.env.now(), board });
    const you = readRow(r.week?.you);
    const week = you && count(r.week.total) ? { rank: you.rank, total: r.week.total as number } : null;
    for (const f of this.listening) f({ board, week }, run);
    return board;
  }
  /** Hear of each place as it comes in. */
  onPlaced(f: (p: Placed, run: RunReport) => void) {
    this.listening.push(f);
  }

  board(route: RouteRef): Promise<Board | null> {
    const { gen, seed, day } = route;
    return this.look(routeKey(route), { gen, seed, day });
  }
  /** The best of this week, or of all time. */
  best(which: 'week' | 'all'): Promise<Board | null> {
    return this.look(which, { which });
  }
  private async look(key: string, body: object): Promise<Board | null> {
    const had = this.boards.get(key);
    if (had && this.env.now() - had.at < FRESH) return had.board;
    const r = await this.ask('board', { ...body, player: this.kept.player }, { again: true, force: true });
    const board = r?.ok ? readBoard(r.board) : null;
    if (board) this.boards.set(key, { at: this.env.now(), board });
    return board;
  }

  // ----- backup -----
  /** The backup in use on this device, or null. */
  get backup(): { code: string; at: number; changed: boolean } | null {
    const b = this.kept.backup;
    return b ? { code: showCode(b.code), at: b.at, changed: !!b.changed } : null;
  }
  /** Begin one: the save goes up under a new code. */
  async startBackup(save: string): Promise<'ok' | 'full' | null> {
    const code = Array.from(this.env.random(12), (x) => LETTERS[x & 31]).join('');
    const b: Backup = { code, was: [], sum: '', at: 0 };
    const r = await this.put(b, save, true);
    if (r?.ok) {
      this.kept.backup = b;
      this.write();
      return 'ok';
    }
    return r?.why === 'full' ? 'full' : null;
  }
  private async put(b: Backup, save: string, force: boolean) {
    const stamp = hex(this.env.random(8));
    const was = b.was;
    // (noted before it goes: if the answer is lost, this version may be up there all the same)
    b.was = [...was, stamp].slice(-5);
    if (this.kept.backup === b) this.write();
    const r = await this.ask('backup', { code: b.code, save, was, stamp }, { again: true, force });
    if (r?.ok) {
      Object.assign(b, { was: [stamp], sum: sumOf(save), at: this.env.now() });
      delete b.changed;
    } else if (r?.why === 'changed') b.changed = true;
    if (this.kept.backup === b) this.write();
    return r;
  }
  /** Bring it up to date if the save has changed, but not often. */
  async keepBackup(save: string, every: number = BACKUP_EVERY, force = false): Promise<boolean> {
    const b = this.kept.backup;
    if (!b || b.changed) return false;
    if (b.sum === sumOf(save)) return true;
    if (this.env.now() - b.at < every) return false;
    return !!(await this.put(b, save, force))?.ok;
  }
  /** Stop, and delete the copy that is up there. */
  async endBackup(): Promise<boolean> {
    const b = this.kept.backup;
    if (!b) return true;
    const r = await this.ask('backup', { code: b.code, save: '' }, { again: true, force: true });
    if (!r?.ok) return false;
    this.forgetBackup();
    return true;
  }
  /** Leave the copy where it is and have nothing more to do with it. */
  forgetBackup() {
    delete this.kept.backup;
    this.write();
  }
  /** The save under a code: 'none' if there is none, null if nobody answered. */
  async findBackup(typed: string): Promise<FoundSave | 'none' | 'busy' | null> {
    const code = readCode(typed);
    if (!code) return 'none';
    const r = await this.ask('restore', { code }, { again: true, force: true });
    if (r?.ok && typeof r.save === 'string' && typeof r.stamp === 'string')
      return { save: r.save, stamp: r.stamp, at: count(r.at) ? r.at : 0 };
    return r ? (r.why === 'rate' ? 'busy' : r.why === 'none' ? 'none' : null) : null;
  }
  /** The save of `code` was taken over here: this device keeps it up to date from now on. */
  adoptBackup(typed: string, found: FoundSave) {
    const code = readCode(typed);
    if (!code) return;
    this.kept.backup = { code, was: [found.stamp], sum: sumOf(found.save), at: this.env.now() };
    this.write();
  }
}

export const routeKey = (r: RouteRef) => (r.day ? `d${r.day}` : `${r.gen}.${r.seed}`);

/** A short hash (FNV-1a) to tell whether a save has changed. */
function sumOf(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16) + '.' + s.length;
}
