/** The game's side of the online service: what it sends, and that nothing it meets can hurt the game. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handle } from '../../supabase/functions/api/rules';
import { OnlineService, readBoard, readCode, showCode, type OnlineEnv } from '../../src/online/client';
import type { RunReport } from '../../src/online/contract';
import { online } from '../../src/online/online';
import { placeText } from '../../src/online/watch';
import { defaultSave, encodeSaveCode } from '../../src/save/SaveSystem';
import { ROUTE_GEN } from '../../src/endless/sector';
import { MemoryStore } from './online-store';

let clock: number;
let server: MemoryStore;
let sent: { what: string; body: any; keepalive?: boolean }[];
let answer: (url: string, init: RequestInit) => Promise<Response>;
const real = (url: string, init: RequestInit) =>
  handle(
    new Request(url, {
      method: init.method,
      body: init.body,
      headers: { origin: 'https://velocity-shift.vercel.app' },
    }),
    server,
    clock,
  );
const memory = (start: Record<string, string> = {}) => {
  const m = new Map(Object.entries(start));
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};
const make = (over: Partial<OnlineEnv> = {}) =>
  new OnlineService({
    url: 'http://x/api',
    fetch: (url, init) => {
      sent.push({
        what: url.split('/').pop()!,
        body: JSON.parse(init.body as string),
        keepalive: init.keepalive,
      });
      return answer(url, init);
    },
    storage: memory(),
    now: () => clock,
    wait: async () => {},
    random: (n) => crypto.getRandomValues(new Uint8Array(n)),
    online: () => true,
    untracked: false,
    device: 'desktop',
    ...over,
  });
const route = { gen: ROUTE_GEN, seed: 5, day: 0 };
const report = (over: Partial<RunReport> = {}): RunReport => ({
  ...route,
  kind: 'run',
  distance: 900,
  style: 700,
  sector: 1,
  seconds: 80,
  falls: 3,
  doors: ['safe'],
  ...over,
});
const run = async (o: OnlineService, over: Partial<RunReport> = {}) => {
  o.startRun({ ...route, ...over });
  await Promise.resolve();
  clock += 90_000;
  return o.submitRun(report(over));
};

beforeEach(() => {
  clock = Date.UTC(2026, 11, 23, 12);
  server = new MemoryStore();
  sent = [];
  answer = real;
});

describe('a run', () => {
  it('is handed in and comes back with its place', async () => {
    const a = make(),
      b = make();
    await run(a);
    const placed = vi.fn();
    b.onPlaced(placed);
    const board = await run(b, { distance: 700 });
    expect(board).toMatchObject({ total: 2, you: { rank: 2, distance: 700, name: b.runnerName, you: true } });
    expect(board!.rows[0].name).toBe(a.runnerName);
    expect(placed.mock.calls[0][0].week).toEqual({ rank: 2, total: 2 });
    // seen again without asking again
    const asked = sent.length;
    expect(await b.board(route)).toEqual(board);
    expect(sent.length).toBe(asked);
  });
  it('without a start, or on another route than it started on, is not sent', async () => {
    const o = make();
    expect(await o.submitRun(report())).toBeNull();
    o.startRun(route);
    expect(await o.submitRun(report({ seed: 6 }))).toBeNull();
    expect(sent.map((s) => s.what)).toEqual(['start']);
  });
  it('whose answer was lost is asked again, and counts once', async () => {
    const o = make();
    let lost = true;
    answer = async (url, init) => {
      const r = await real(url, init);
      if (url.endsWith('submit') && lost) {
        lost = false;
        throw new TypeError('network');
      }
      return r;
    };
    expect(await run(o)).toMatchObject({ total: 1 });
    expect(sent.filter((s) => s.what === 'submit')).toHaveLength(2);
  });
});

describe('when the service fails', () => {
  const failures: [string, () => Promise<Response>][] = [
    ['blocked', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a page instead of an answer', async () => new Response('<html>', { status: 200 })],
    ['paused', async () => new Response('{"ok":false}', { status: 540 })],
    ['nonsense', async () => new Response('{"ok":0,"board":{"rows":[[null]]},"token":4}')],
    ['a bare null', async () => new Response('null')],
  ];
  it.each(failures)('%s: every call comes back null, and nothing is thrown or printed', async (_, f) => {
    const loud = vi.spyOn(console, 'error');
    const o = make();
    answer = f;
    expect(await run(o)).toBeNull();
    expect(await o.board(route)).toBeNull();
    expect(await o.best('all')).toBeNull();
    expect(await o.startBackup('VS')).not.toBe('ok');
    expect(await o.findBackup('0123 4567 89AB')).toBeNull();
    o.event('play');
    o.leave();
    o.newName();
    await Promise.resolve();
    expect(loud).not.toHaveBeenCalled();
    loud.mockRestore();
  });
  it('it stops asking for a while, but still tries when the player asks', async () => {
    const o = make();
    answer = failures[0][1];
    for (let i = 0; i < 3; i++) o.startRun(route);
    await vi.waitFor(() => expect(sent).toHaveLength(6));
    await new Promise((r) => setTimeout(r));
    o.startRun(route);
    o.event('play');
    o.leave();
    expect(sent).toHaveLength(6);
    await o.board(route);
    expect(sent).toHaveLength(8);
    clock += 6 * 60_000;
    answer = real;
    expect(await run(o)).not.toBeNull();
  });
  it('one that never answers is given up on', async () => {
    vi.useFakeTimers();
    const o = make();
    answer = (_, init) =>
      new Promise((_, no) => init.signal!.addEventListener('abort', () => no(new Error('stopped'))));
    const b = o.board(route);
    await vi.advanceTimersByTimeAsync(17_000);
    expect(await b).toBeNull();
    vi.useRealTimers();
  });
  it('offline, or with no service, nothing is even tried', async () => {
    const off = make({ online: () => false }),
      none = make({ url: null });
    for (const o of [off, none]) {
      o.visit();
      expect(await run(o)).toBeNull();
      expect(await o.board(route)).toBeNull();
      o.leave();
    }
    expect(sent).toEqual([]);
    // the game's own one, here in a test
    expect(online.on).toBe(false);
  });
  it('storage that is refused, or holds rubbish, is a new runner', () => {
    const refuse = () => {
      throw new Error('denied');
    };
    const o = make({ storage: { getItem: refuse, setItem: refuse, removeItem: refuse } });
    expect(o.runnerName).toMatch(/^\w+ \w+ \d\d$/);
    for (const text of ['{', '7', '{"player":3,"name":-1,"backup":{"code":"no"}}']) {
      const r = make({ storage: memory({ 'velocity-shift.online': text }) });
      expect(r.runnerName).toMatch(/^\w+ \w+ \d\d$/);
      expect(r.backup).toBeNull();
    }
  });
});

describe('counting', () => {
  it('waits, and goes along with the next request, once', async () => {
    const o = make();
    o.visit();
    o.event('play', { kind: 'run' });
    expect(sent).toEqual([]);
    o.startRun(route);
    o.startRun(route);
    expect(sent.map((s) => s.body.batch?.events.length)).toEqual([2, undefined]);
    expect(sent[0].body.batch).toMatchObject({ first: true, age: 0, device: 'desktop' });
  });
  it('the runner and the visit are different numbers', async () => {
    const o = make();
    o.visit();
    o.startRun(route);
    expect(sent[0].body.batch.visit).not.toBe(sent[0].body.player);
  });
  it('what is left goes when the page is left', () => {
    const o = make();
    o.visit();
    o.leave();
    o.leave();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ what: 'events', keepalive: true });
  });
  it('a device that comes back says how many days on', () => {
    const storage = memory();
    make({ storage }).visit();
    clock += 86_400_000;
    const o = make({ storage });
    o.visit();
    o.leave();
    expect(sent[0].body.batch).toMatchObject({ first: false, age: 1 });
  });
  it('nothing is counted or kept when switched off, or when the browser asks not to be tracked', () => {
    const storage = memory();
    const quiet = make({ storage });
    quiet.statsOn = () => false;
    const untracked = make({ storage, untracked: true });
    for (const o of [quiet, untracked]) {
      o.visit();
      o.event('play');
      o.leave();
    }
    expect(sent).toEqual([]);
    expect(storage.m.size).toBe(0);
    // switched off in the middle: what waited is dropped, and the first day forgotten
    const o = make({ storage });
    o.visit();
    o.stopCounting();
    o.leave();
    expect(sent).toEqual([]);
    expect(storage.m.get('velocity-shift.online')).not.toContain('firstDay');
  });
});

describe('the backup', () => {
  const save = encodeSaveCode(defaultSave());
  const better = () => {
    const d = defaultSave();
    d.endless.best = 4321;
    return encodeSaveCode(d);
  };
  it('goes up under a code, follows the save, and comes back on another device', async () => {
    const a = make(),
      b = make();
    expect(await a.startBackup(save)).toBe('ok');
    const code = a.backup!.code;
    expect(code).toMatch(/^\w{4}-\w{4}-\w{4}$/);
    expect(await a.keepBackup(better())).toBe(false); // (too soon)
    clock += 11 * 60_000;
    expect(await a.keepBackup(better())).toBe(true);
    const found = await b.findBackup(code.toLowerCase().replace(/-/g, ' '));
    expect(found).toMatchObject({ save: better() });
    if (!found || typeof found === 'string') throw new Error();
    b.adoptBackup(code, found);
    clock += 11 * 60_000;
    expect(await b.keepBackup(save)).toBe(true);
    // the first device has been overtaken: it stops, and says so
    clock += 11 * 60_000;
    const old = encodeSaveCode({ ...defaultSave(), seenPrompts: ['x'] });
    expect(await a.keepBackup(old)).toBe(false);
    expect(a.backup!.changed).toBe(true);
    expect(await b.findBackup(code)).toMatchObject({ save });
    expect(await b.endBackup()).toBe(true);
    expect(await a.findBackup(code)).toBe('none');
  });
  it('is kept up even after an answer was lost', async () => {
    const a = make();
    await a.startBackup(save);
    clock += 11 * 60_000;
    answer = async (u, i) => {
      await real(u, i);
      throw new TypeError('network');
    };
    expect(await a.keepBackup(better())).toBe(false);
    answer = real;
    expect(await a.keepBackup(better())).toBe(true);
  });
  it('a failed start leaves nothing behind', async () => {
    const a = make();
    answer = () => Promise.reject(new Error());
    expect(await a.startBackup(save)).toBeNull();
    expect(a.backup).toBeNull();
  });
  it('codes are read however they are typed', () => {
    expect(readCode(' o1il-89ab cdef ')).toBe('011189ABCDEF');
    expect(readCode('short')).toBeNull();
    expect(readCode('UUUUUUUUUUUU')).toBeNull();
    expect(showCode('0123456789AB')).toBe('0123-4567-89AB');
  });
});

describe('a place in words', () => {
  const placed = (rank: number, total: number, distance = 900) => ({
    board: {
      rows: [],
      total,
      you: { rank, name: '', distance, style: 0, you: true },
    },
    week: { rank: 34, total: 1210 },
  });
  const daily = { gen: 4, seed: 1, day: 20261223, distance: 900 };
  it('says where, and whose run it was', () => {
    expect(placeText(placed(12, 87), daily)).toBe('12th of 87 today');
    expect(placeText(placed(1, 1), daily)).toBe('1st of 1 today');
    expect(placeText(placed(3, 87, 1200), daily)).toBe('Your best today: 3rd of 87');
    expect(placeText(placed(2, 5), { ...daily, day: 0 })).toBe('2nd of 5 on this route');
    expect(placeText(placed(1, 1), { ...daily, day: 0 })).toBe('Your best this week: 34th of 1,210');
    for (const [n, s] of [
      [11, '11th'],
      [21, '21st'],
      [112, '112th'],
      [1003, '1,003rd'],
    ] as const)
      expect(placeText(placed(n, 2000), daily)).toContain(s);
  });
  it('a board that is not one is none', () => {
    expect(readBoard({ rows: 'x', total: 1 })).toBeNull();
    expect(readBoard({ rows: [[1, 2]], total: 1 })).toEqual({ rows: [], you: null, total: 1 });
  });
});
