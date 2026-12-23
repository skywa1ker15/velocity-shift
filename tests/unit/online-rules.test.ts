/** The online service's rules (supabase/functions/api/rules.ts), over a store in memory. */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  allowedOrigin,
  boardOf,
  cleanBatch,
  dailySeed,
  dayOf,
  handle,
  LIMITS,
  makeToken,
  NAME,
  readToken,
  refuse,
  refuseRoute,
  ROUTE_GEN,
  SAVE_MAX,
  weekOf,
  type RunClaim,
} from '../../supabase/functions/api/rules';
import * as game from '../../src/endless/EndlessRun';
import * as sector from '../../src/endless/sector';
import { NAME_COUNT, NAME_WORDS, nameOf } from '../../src/online/names';
import { defaultSave, encodeSaveCode } from '../../src/save/SaveSystem';
import { MemoryStore } from './online-store';

const NOON = Date.UTC(2026, 11, 23, 12);
const ORIGIN = 'https://velocity-shift.vercel.app';
const player = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const key = (n: number) => String(n % 10).repeat(64);
const good: RunClaim = {
  distance: 1500,
  style: 4000,
  sector: 2,
  seconds: 120,
  falls: 3,
  doors: ['safe', 'risky'],
};

let store: MemoryStore;
beforeEach(() => (store = new MemoryStore()));

const post = async (what: string, body: unknown, now = NOON, headers: Record<string, string> = {}) => {
  const r = await handle(
    new Request(`http://x/functions/v1/api/${what}`, {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { origin: ORIGIN, 'x-forwarded-for': '203.0.113.9', ...headers },
    }),
    store,
    now,
  );
  return { status: r.status, headers: r.headers, ...(JSON.parse((await r.text()) || '{}') as any) };
};
const route = { gen: ROUTE_GEN, seed: 77, day: 0 };
/** Start and hand in a run `after` seconds later. */
const play = async (n: number, run: Partial<RunClaim> = {}, after = 130, r = route, now = NOON) => {
  const { token } = await post('start', { ...r, player: player(n) }, now);
  const body = { player: player(n), key: key(n), name: n, token, run: { ...good, ...run } };
  return { body, r: await post('submit', body, now + after * 1000) };
};

describe('what the service and the game must agree on', () => {
  it('the route generation, the day, and the day’s route', () => {
    expect(ROUTE_GEN).toBe(sector.ROUTE_GEN);
    for (let d = 0; d < 400; d += 13) {
      const at = NOON + d * 86_400_000,
        day = dayOf(at);
      expect(day).toBe(game.dayKey(new Date(at)));
      expect(dailySeed(day)).toBe(game.dailySeed(day));
    }
    expect(LIMITS.lives).toBe(game.MAX_LIVES);
  });
  it('the names: as many as the service takes, each different, no word twice', () => {
    expect(NAME_WORDS.map((l) => l.length)).toEqual([NAME.first, NAME.second]);
    expect(NAME_COUNT).toBe(NAME.first * NAME.second * (NAME.to - NAME.from + 1));
    const words = NAME_WORDS.flat();
    expect(new Set(words).size).toBe(words.length);
    for (const w of words) expect(w).toMatch(/^[A-Z][a-z]{2,9}$/);
    expect(nameOf(0)).toBe('Quiet Heron 10');
    expect(nameOf(NAME_COUNT - 1)).toBe('Polar Tiger 99');
    expect(nameOf(NAME_COUNT)).toBe('Runner');
  });
  it('a save fits in a backup, with room to grow', () => {
    expect(encodeSaveCode(defaultSave()).length).toBeLessThan(SAVE_MAX / 3);
  });
  it('weeks begin on Monday', () => {
    expect(weekOf(NOON)).toBe(20261221); // (a Wednesday)
    expect(weekOf(Date.UTC(2026, 11, 27, 23, 59))).toBe(20261221);
    expect(weekOf(Date.UTC(2026, 11, 28))).toBe(20261228);
  });
});

describe('what a run may claim', () => {
  it('a real run passes', () => expect(refuse(good, 125)).toBeNull());
  const bad: [string, Partial<RunClaim>, number][] = [
    ['clock', { seconds: 200 }, 125],
    ['pace', { distance: 4000, sector: 3, doors: ['safe', 'safe', 'safe'] }, 125],
    ['sector', { sector: 20, doors: Array(20).fill('safe'), falls: 3 }, 125],
    ['sector', { sector: 1, distance: 2300, seconds: 120, doors: ['safe'] }, 125],
    ['doors', { doors: ['safe'] }, 125],
    ['doors', { doors: ['risky', 'safe'] }, 125],
    ['doors', { doors: ['safe', 'back'] }, 125],
    ['style', { style: 90_000 }, 125],
    ['falls', { falls: 2 }, 125],
    ['falls', { falls: 9 }, 125],
    ['shape', { distance: 1500.5 }, 125],
    ['shape', { distance: -4 }, 125],
    ['shape', { seconds: NaN }, 125],
    ['shape', { doors: 'safe' as any }, 125],
  ];
  it.each(bad)('refused for %s: %j', (why, change, passed) =>
    expect(refuse({ ...good, ...change }, passed)).toBe(why),
  );
  it('pausing only leaves more time on the clock', () => expect(refuse(good, 7200)).toBeNull());
});

describe('routes', () => {
  const at = (h: number, m: number) => Date.UTC(2026, 11, 23, h, m);
  const daily = (day: number) => ({ gen: ROUTE_GEN, seed: dailySeed(day), day });
  it('today’s only, with ten minutes’ grace either side of midnight', () => {
    expect(refuseRoute(daily(20261223), NOON)).toBeNull();
    expect(refuseRoute(daily(20261222), NOON)).toBe('day');
    expect(refuseRoute(daily(20261222), at(0, 5))).toBeNull();
    expect(refuseRoute(daily(20261222), at(0, 15))).toBe('day');
    expect(refuseRoute(daily(20261224), at(23, 55))).toBeNull();
    expect(refuseRoute({ ...daily(20261223), seed: 5 }, NOON)).toBe('day');
  });
  it('the current generation only', () => {
    expect(refuseRoute({ ...route, gen: ROUTE_GEN - 1 }, NOON)).toBe('gen');
    expect(refuseRoute({ ...route, seed: 1.5 }, NOON)).toBe('shape');
  });
  it('a daily run that crosses midnight counts for the day it began', async () => {
    const late = at(23, 58);
    const { r } = await play(1, {}, 600, daily(20261223), late);
    expect(r).toMatchObject({ ok: true, board: { total: 1 } });
    expect([...store.boards.keys()]).toEqual(['d:20261223', 'w:20261221', 'a']);
  });
});

describe('tokens', () => {
  it('are read back whole, and refused once touched', async () => {
    const s = { id: 'x', player: player(1), gen: 4, seed: 9, day: 0, at: NOON };
    const t = await makeToken('ab'.repeat(32), s);
    expect(await readToken('ab'.repeat(32), t)).toEqual(s);
    expect(await readToken('cd'.repeat(32), t)).toBeNull();
    expect(await readToken('ab'.repeat(32), t.replace('.9.', '.8.'))).toBeNull();
    expect(await readToken('ab'.repeat(32), 'nonsense')).toBeNull();
    expect(await readToken('ab'.repeat(32), 7)).toBeNull();
  });
  it('count once: the same answer again, and nothing more kept', async () => {
    const { body, r } = await play(1);
    expect(r.board.you).toEqual([1, 1, 1500, 4000, true]);
    const again = await post('submit', { ...body, run: { ...good, distance: 1900 } }, NOON + 140_000);
    expect(again.board).toEqual(r.board);
  });
  it('belong to one runner, and last a day', async () => {
    const { token } = await post('start', { ...route, player: player(1) });
    const theirs = { player: player(2), key: key(2), name: 0, token, run: good };
    expect(await post('submit', theirs, NOON + 130_000)).toMatchObject({ ok: false, why: 'token' });
    expect((await play(1, {}, 90_000)).r).toMatchObject({ ok: false, why: 'old' });
  });
  it('a run claimed too soon is refused', async () => {
    expect((await play(1, {}, 30)).r).toMatchObject({ ok: false, why: 'clock' });
    expect(store.boards.size).toBe(0);
  });
});

describe('boards', () => {
  it('ranks by distance, then style, then who was first; your own place comes from any depth', async () => {
    for (let n = 1; n <= 14; n++) await play(n, { distance: 1000 + n * 20 });
    const { r } = await play(20, { distance: 900 });
    expect(r.board.rows).toHaveLength(10);
    expect(r.board.rows[0].slice(0, 3)).toEqual([1, 14, 1280]);
    expect(r.board.you).toEqual([15, 20, 900, 4000, true]);
    expect(r.board.total).toBe(15);
    expect(r.week).toMatchObject({ total: 15 });
  });
  it('a worse run changes nothing; a better one replaces', async () => {
    await play(1, { distance: 1500 });
    expect((await play(1, { distance: 1200 })).r.board.you[2]).toBe(1500);
    expect((await play(1, { distance: 1700 })).r.board).toMatchObject({ total: 1 });
    expect((await post('board', { which: 'all' })).board.rows[0][2]).toBe(1700);
  });
  it('nobody can post, or take a name, for a runner without its secret', async () => {
    await play(1);
    const { token } = await post('start', { ...route, player: player(1) });
    const forged = { player: player(1), key: key(5), name: 3, token, run: good };
    expect(await post('submit', forged, NOON + 130_000)).toMatchObject({ ok: false, why: 'player' });
    expect((await post('name', { player: player(1), key: key(5), name: 3 })).ok).toBe(false);
    expect((await post('name', { player: player(1), key: key(1), name: 3 })).ok).toBe(true);
    // what is kept is not the secret
    expect(JSON.stringify([...store.players])).not.toContain(key(1));
  });
  it('an empty one is empty', async () => {
    expect(await post('board', { gen: 4, seed: 1, day: 0 })).toMatchObject({
      ok: true,
      board: { rows: [], you: null, total: 0 },
    });
    expect(boardOf({ gen: 4, seed: 4294967295, day: 0 }).length).toBeLessThanOrEqual(24);
  });
});

describe('who may ask, and how often', () => {
  it('only the game’s own pages', async () => {
    for (const o of [ORIGIN, 'https://velocity-shift-git-x-team.vercel.app', 'http://localhost:4173'])
      expect(allowedOrigin(o)).toBe(true);
    for (const o of [
      null,
      'https://evil.example',
      ORIGIN + '.evil.example',
      'http://velocity-shift.vercel.app',
    ])
      expect(allowedOrigin(o)).toBe(false);
    const r = await post('board', { which: 'all' }, NOON, { origin: 'https://evil.example' });
    expect(r.status).toBe(403);
    expect(r.headers.get('access-control-allow-origin')).toBeNull();
    expect((await post('board', { which: 'all' })).headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });
  it('a flood from one network is turned away, and its address is never kept', async () => {
    let last: any;
    for (let i = 0; i < 25; i++) last = await post('restore', { code: '0123456789AB' });
    expect(last).toMatchObject({ status: 200, ok: false, why: 'rate' });
    expect([...store.rate.keys()].join()).not.toContain('203.0.113');
  });
  it('rubbish is refused, not a fault', async () => {
    for (const b of ['', '{', 'null', '[]', '{"player":{}}', '"x"'])
      for (const what of ['start', 'submit', 'board', 'name', 'backup', 'restore'])
        expect(await post(what, b), what + b).toMatchObject({ status: 200, ok: false });
    expect((await post('nothing', {})).status).toBe(404);
    expect((await post('constructor', {})).status).toBe(404);
    expect(await post('board', { which: 'all', pad: 'x'.repeat(50_000) })).toMatchObject({ why: 'size' });
  });
  it('a database that does not answer is a 503, not a crash', async () => {
    store.down = true;
    expect(await post('board', { which: 'all' })).toMatchObject({ status: 503, ok: false, why: 'down' });
  });
});

describe('play statistics', () => {
  const visit = '11111111-2222-4333-8444-555555555555';
  it('only what is on the lists is kept: no text, no unknown field, no unknown event', () => {
    const b = cleanBatch({
      visit,
      device: 'fridge',
      age: 3,
      first: 'yes',
      name: 'Someone',
      events: [
        ['run_end', { cause: 'void', distance: 812.349, email: 'a@b.c', where: 'a@b.c', quit: false }],
        ['login', { s: 1 }],
        ['play', null],
        'x',
      ],
    });
    expect(b).toEqual({
      visit: { id: visit, device: 'desktop', age: 3, first: false },
      events: [
        { name: 'run_end', data: { cause: 'void', distance: 812.3, quit: false } },
        { name: 'play', data: {} },
      ],
    });
    expect(cleanBatch({ visit: 'me', events: [] })).toBeNull();
  });
  it('travels with another request, and cannot spoil it', async () => {
    store.count = async () => {
      throw new Error('full');
    };
    const r = await post('start', { ...route, player: player(1), batch: { visit, events: [['play', {}]] } });
    expect(r.ok).toBe(true);
  });
  it('the country is kept only where the platform says it', async () => {
    const body = { batch: { visit, events: [['visit', {}]] } };
    await post('events', body);
    await post('events', body, NOON, { 'cf-ipcountry': 'IS' });
    expect(store.visits.map((v) => v.country)).toEqual([null, 'IS']);
  });
});

describe('backups', () => {
  const save = encodeSaveCode(defaultSave());
  const code = '0123456789AB';
  const put = (stamp: string, was: string[] = [], c = code, s = save) =>
    post('backup', { code: c, save: s, was, stamp: stamp.repeat(16) });
  it('come back whole, are kept under a hash, and can be deleted', async () => {
    expect((await put('a')).ok).toBe(true);
    expect(JSON.stringify([...store.saves.keys()])).not.toContain(code);
    expect(await post('restore', { code })).toMatchObject({ ok: true, save, stamp: 'a'.repeat(16) });
    expect(await post('restore', { code: 'ZZZZZZZZZZZZ' })).toMatchObject({ ok: false, why: 'none' });
    await put('b', [], code, '');
    expect(await post('restore', { code })).toMatchObject({ why: 'none' });
  });
  it('an old copy never overwrites what another device has saved since', async () => {
    await put('a');
    expect((await put('b', ['a'.repeat(16)])).ok).toBe(true);
    expect(await put('c', ['a'.repeat(16)])).toMatchObject({ ok: false, why: 'changed' });
    // the same one again (its answer was lost) is fine
    expect((await put('b', ['a'.repeat(16)])).ok).toBe(true);
  });
  it('have a size limit, must be a save, and stop when there is no room', async () => {
    expect(await put('a', [], code, save + 'A'.repeat(SAVE_MAX))).toMatchObject({ why: 'size' });
    expect(await put('a', [], code, 'hello')).toMatchObject({ why: 'shape' });
    expect(await put('a', [], 'ILOU')).toMatchObject({ why: 'code' });
    store.room = 0;
    expect(await put('a')).toMatchObject({ why: 'full' });
  });
});
