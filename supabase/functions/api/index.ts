/**
 * The online service (a Supabase Edge Function). The rules are in rules.ts; this gives them the
 * database. The tables cannot be reached from outside: only the service role, which this function
 * alone holds, may call the functions of the migration.
 *
 * Deploy with JWT checking off: players have no accounts, and rules.ts does its own checks.
 */
import { handle, type Store } from './rules.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

async function rpc(name: string, args: Record<string, unknown>): Promise<any> {
  const r = await fetch(`${url}/rest/v1/rpc/vs_${name}`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(6000),
  });
  const text = await r.text();
  if (!r.ok) {
    // (seen only in the function's log; no request data in it)
    console.error(`vs_${name}: ${r.status} ${text.slice(0, 200)}`);
    throw new Error(name);
  }
  return text ? JSON.parse(text) : null;
}

let secret: Promise<string> | null = null;

const store: Store = {
  secret: () => (secret ??= rpc('signing', {}).catch((e) => ((secret = null), Promise.reject(e)))),
  hit: (p_keys, p_limits) => rpc('hit', { p_keys, p_limits }),
  submit: (s) =>
    rpc('submit', {
      p_token: s.token,
      p_player: s.player,
      p_hash: s.hash,
      p_name: s.name,
      p_boards: s.boards,
      p_distance: s.distance,
      p_style: s.style,
      p_sector: s.sector,
      p_seconds: s.seconds,
      p_top: s.top,
    }),
  board: (p_board, p_player, p_top) => rpc('board', { p_board, p_player, p_top }),
  rename: (p_player, p_hash, p_name) => rpc('rename', { p_player, p_hash, p_name }),
  count: (v, p_country, p_events) =>
    rpc('count', {
      p_visit: v.id,
      p_device: v.device,
      p_country,
      p_age: v.age,
      p_first: v.first,
      p_events,
    }),
  putSave: (p_hash, p_save, p_was, p_stamp) => rpc('save_put', { p_hash, p_save, p_was, p_stamp }),
  getSave: (p_hash) => rpc('save_get', { p_hash }),
  dropSave: (p_hash) => rpc('save_drop', { p_hash }),
};

Deno.serve((req) => handle(req, store));
