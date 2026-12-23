-- The online service: leaderboards, play counts and save backups.
--
-- Nothing here can be read or written from outside. Every table has row-level security on with no
-- policy, every grant to the public roles is taken back, and the functions run only for the service
-- role, which the edge function `api` alone holds. What may be stored is decided in its rules.ts;
-- the limits below are the second lock.
--
-- Room (the free plan holds 500 MB): see supabase/README.md for the sums. vs_tidy() keeps it bounded.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- one row: the signing secret, made here and nowhere else, and when the tables were last tidied
create table public.vs_own (
  one boolean primary key default true check (one),
  signing bytea not null default extensions.gen_random_bytes(32) check (length(signing) = 32),
  tidied timestamptz not null default now()
);
insert into public.vs_own default values;

-- a runner: a random id made on the device, a hash of its secret, and a made-up name (a number)
create table public.vs_players (
  id uuid primary key,
  key_hash text not null check (length(key_hash) = 64),
  name integer not null check (name between 0 and 368639),
  seen date not null default current_date
);

-- one row per runner and board. Boards: 'd:<day>', 'w:<monday>', 'a' (all time), 'r:<gen>:<seed>'
create table public.vs_scores (
  board text not null check (length(board) <= 24),
  player uuid not null references public.vs_players (id) on delete cascade,
  distance integer not null check (distance between 1 and 5000000),
  style integer not null check (style between 0 and 100000000),
  sector smallint not null check (sector between 1 and 300),
  seconds integer not null check (seconds between 0 and 86400),
  at timestamptz not null default now(),
  primary key (board, player)
);
create index vs_scores_order on public.vs_scores (board, distance desc, style desc, at, player);
create index vs_scores_player on public.vs_scores (player);

-- start tokens that have been spent (kept two days; a token lasts one)
create table public.vs_spent (
  token text primary key check (length(token) = 24),
  at timestamptz not null default now()
);

-- requests in each ten minutes. A key holds a runner's id or a hash of the address that changes daily
create unlogged table public.vs_rate (
  key text not null check (length(key) <= 48),
  slot timestamptz not null,
  n integer not null,
  primary key (key, slot)
);

-- a visit, under a random id used for that visit alone. `hour`: never anything finer
create table public.vs_visits (
  id uuid primary key,
  hour timestamptz not null,
  device text not null check (device in ('desktop', 'phone', 'tablet')),
  country text check (country ~ '^[A-Z]{2}$'),
  age smallint not null check (age between 0 and 400), -- days since the device first played
  first boolean not null,
  events smallint not null default 0
);
create index vs_visits_hour on public.vs_visits (hour);

create table public.vs_events (
  visit uuid not null,
  hour timestamptz not null,
  name text not null check (length(name) <= 16),
  data jsonb not null check (length(data::text) <= 400)
);
create index vs_events_hour on public.vs_events using brin (hour);

-- how often each thing happened each day, in full even when the rows above are capped
create table public.vs_days (
  day date not null,
  name text not null check (length(name) <= 24),
  n integer not null,
  primary key (day, name)
);

create table public.vs_saves (
  hash text primary key check (length(hash) = 64),
  save text not null check (length(save) <= 24000),
  stamp text not null check (length(stamp) = 16),
  at timestamptz not null default now()
);

-- ----- functions ----------------------------------------------------------------------------------

create function public.vs_signing() returns text
language sql stable set search_path = ''
as $$ select encode(signing, 'hex') from public.vs_own $$;

-- count a request under each key; false once any is past its limit
create function public.vs_hit(p_keys text[], p_limits integer[]) returns boolean
language sql volatile set search_path = ''
as $$
  with k as (
    select u.key, u.lim from unnest(p_keys, p_limits) as u(key, lim) order by u.key
  ), put as (
    insert into public.vs_rate as r (key, slot, n)
    select k.key, date_bin('10 minutes', now(), 'epoch'), 1 from k
    on conflict (key, slot) do update set n = r.n + 1
    returning r.key, r.n
  )
  select coalesce(bool_and(put.n <= k.lim), true) from put join k using (key)
$$;

-- a board: its top, the asker's own row wherever it is, and how many runners
create function public.vs_board(p_board text, p_player uuid, p_top integer) returns jsonb
language sql stable set search_path = ''
as $$
  with me as (
    select s.*, p.name from public.vs_scores s join public.vs_players p on p.id = s.player
    where s.board = p_board and s.player = p_player
  ), top as (
    select row_number() over (order by s.distance desc, s.style desc, s.at, s.player) as rank,
      s.player, s.distance, s.style
    from public.vs_scores s where s.board = p_board
    order by s.distance desc, s.style desc, s.at, s.player
    limit least(p_top, 50)
  )
  select jsonb_build_object(
    'total', (select count(*) from public.vs_scores s where s.board = p_board),
    'rows', coalesce((
      select jsonb_agg(
        jsonb_build_array(t.rank, p.name, t.distance, t.style, coalesce(t.player = p_player, false))
        order by t.rank)
      from top t join public.vs_players p on p.id = t.player), '[]'::jsonb),
    'you', (
      select jsonb_build_array(
        1 + (select count(*) from public.vs_scores s
             where s.board = p_board and s.distance >= me.distance
               and (s.distance > me.distance or s.style > me.style
                 or (s.style = me.style and (s.at, s.player) < (me.at, me.player)))),
        me.name, me.distance, me.style, true)
      from me)
  )
$$;

-- keep a run on each of its boards where it is the runner's best, once per token
create function public.vs_submit(
  p_token text, p_player uuid, p_hash text, p_name integer, p_boards text[],
  p_distance integer, p_style integer, p_sector integer, p_seconds integer, p_top integer
) returns jsonb
language plpgsql volatile set search_path = ''
as $$
declare
  held text;
begin
  insert into public.vs_players (id, key_hash, name) values (p_player, p_hash, p_name)
    on conflict (id) do nothing;
  select key_hash into held from public.vs_players where id = p_player;
  if held is distinct from p_hash then
    return null;
  end if;
  update public.vs_players set name = p_name, seen = current_date
    where id = p_player and (name <> p_name or seen <> current_date);
  insert into public.vs_spent (token) values (p_token) on conflict do nothing;
  -- (a token already spent is most likely an answer that got lost: give it again, keep nothing)
  if found then
    insert into public.vs_scores as s (board, player, distance, style, sector, seconds)
      select b, p_player, p_distance, p_style, p_sector, p_seconds from unnest(p_boards) b
      on conflict (board, player) do update
        set distance = excluded.distance, style = excluded.style, sector = excluded.sector,
          seconds = excluded.seconds, at = excluded.at
        where (excluded.distance, excluded.style) > (s.distance, s.style);
  end if;
  return (
    select jsonb_agg(public.vs_board(b, p_player, case when i = 1 then p_top else 0 end) order by i)
    from unnest(p_boards) with ordinality as u(b, i));
end
$$;

create function public.vs_rename(p_player uuid, p_hash text, p_name integer) returns boolean
language plpgsql volatile set search_path = ''
as $$
begin
  update public.vs_players set name = p_name where id = p_player and key_hash = p_hash;
  return found;
end
$$;

-- delete what is past its time. Called now and then by vs_count, so nothing needs a schedule
create function public.vs_tidy() returns void
language sql volatile set search_path = ''
as $$
  delete from public.vs_events where hour < now() - interval '90 days';
  delete from public.vs_visits where hour < now() - interval '90 days';
  delete from public.vs_days where day < current_date - 90;
  delete from public.vs_rate where slot < now() - interval '1 day';
  delete from public.vs_spent where at < now() - interval '2 days';
  -- a route only its first runner ever ran is dropped after two weeks, one that was shared after six
  delete from public.vs_scores s where s.board like 'r:%' and s.at < now() - interval '14 days'
    and (s.at < now() - interval '42 days' or not exists (
      select 1 from public.vs_scores o where o.board = s.board and o.player <> s.player));
  delete from public.vs_scores where board like 'd:%' and at < now() - interval '30 days';
  delete from public.vs_scores where board like 'w:%' and at < now() - interval '60 days';
  -- runners not seen for half a year, unless they are among the best hundred of all time
  delete from public.vs_players p where p.seen < current_date - 180 and p.id not in (
    select s.player from public.vs_scores s where s.board = 'a'
    order by s.distance desc, s.style desc, s.at limit 100);
  delete from public.vs_saves where at < now() - interval '1 year';
$$;

-- count what happened. Totals are always kept; the detail only for the first 40 visits of each hour,
-- spread over the day so that no part of the world is left out, and 80 events of a visit at most
create function public.vs_count(
  p_visit uuid, p_device text, p_country text, p_age integer, p_first boolean, p_events jsonb
) returns void
language plpgsql volatile set search_path = ''
as $$
declare
  h timestamptz := date_trunc('hour', now());
  room integer;
begin
  insert into public.vs_days as d (day, name, n)
    select current_date, case when e.name = 'sector' then 'sector_' || coalesce(e.data->>'sector', '')
      else e.name end as what, count(*)
    from jsonb_to_recordset(p_events) as e(name text, data jsonb) group by what order by what
    on conflict (day, name) do update set n = d.n + excluded.n;
  if p_events @> '[{"name": "visit"}]'
    and (select count(*) from public.vs_visits v where v.hour = h) < 40 then
    insert into public.vs_visits (id, hour, device, country, age, first)
      values (p_visit, h, p_device, p_country, p_age, p_first) on conflict do nothing;
  end if;
  select 80 - v.events into room from public.vs_visits v where v.id = p_visit;
  if room > 0 then
    with kept as (
      insert into public.vs_events (visit, hour, name, data)
      select p_visit, h, e.name, coalesce(e.data, '{}'::jsonb)
      from jsonb_to_recordset(p_events) as e(name text, data jsonb)
      -- (the visit has its own row, and sectors reached are in the totals and in each run's end)
      where e.name not in ('visit', 'sector') limit room
      returning 1)
    update public.vs_visits v set events = v.events + (select count(*) from kept) where v.id = p_visit;
  end if;
  update public.vs_own set tidied = now() where one and tidied < now() - interval '6 hours';
  if found then
    perform public.vs_tidy();
  end if;
end
$$;

create function public.vs_save_put(p_hash text, p_save text, p_was text[], p_stamp text) returns text
language plpgsql volatile set search_path = ''
as $$
declare
  held text;
begin
  select stamp into held from public.vs_saves where hash = p_hash for update;
  if found then
    if held <> all (p_was) then
      return 'changed';
    end if;
    update public.vs_saves set save = p_save, stamp = p_stamp, at = now() where hash = p_hash;
    return 'ok';
  end if;
  if (select count(*) from public.vs_saves) >= 5000 then
    return 'full';
  end if;
  insert into public.vs_saves (hash, save, stamp) values (p_hash, p_save, p_stamp);
  return 'ok';
end
$$;

create function public.vs_save_get(p_hash text) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object('save', save, 'stamp', stamp, 'at', floor(extract(epoch from at) * 1000))
  from public.vs_saves where hash = p_hash
$$;

create function public.vs_save_drop(p_hash text) returns void
language sql volatile set search_path = ''
as $$ delete from public.vs_saves where hash = p_hash $$;

-- ----- what the owner reads (SQL editor) -------------------------------------------------------------
-- Shares are of the visits kept in detail. A run starts with 'play' (the first in a visit, or from
-- the menu) or 'run_again' (straight from the end screen).

create view public.vs_stats_daily with (security_invoker = true) as
select v.day, coalesce(t.n, v.kept) as visits, v.kept as visits_in_detail, v.new_devices,
  round(100.0 * v.started / v.kept, 1) as started_pct,
  round(100.0 * v.again / nullif(v.ended, 0), 1) as played_again_pct,
  v.median_first_fall_s
from (
  select (v.hour at time zone 'utc')::date as day, count(*) as kept, count(*) filter (where v.first) as new_devices,
    count(*) filter (where e.started) as started, count(*) filter (where e.ended) as ended,
    count(*) filter (where e.ended and e.again) as again,
    round((percentile_cont(0.5) within group (order by e.fall_s))::numeric, 1) as median_first_fall_s
  from public.vs_visits v left join (
    select visit, bool_or(name = 'first_move') as started, bool_or(name = 'run_end') as ended,
      bool_or(name = 'run_again') as again,
      min((data->>'s')::numeric) filter (where name = 'first_fall') as fall_s
    from public.vs_events group by visit) e on e.visit = v.id
  group by 1) v
left join public.vs_days t on t.day = v.day and t.name = 'visit';

create view public.vs_stats_runs with (security_invoker = true) as
select (hour at time zone 'utc')::date as day, data->>'kind' as kind, count(*) as runs,
  round((percentile_cont(0.5) within group (order by (data->>'seconds')::numeric))::numeric, 1) as median_seconds,
  round((percentile_cont(0.5) within group (order by (data->>'distance')::numeric))::numeric) as median_metres,
  round((percentile_cont(0.9) within group (order by (data->>'distance')::numeric))::numeric) as p90_metres
from public.vs_events where name = 'run_end' group by 1, 2;

-- where runs end, and of what ('quit': left before the last life was gone), over the last 28 days
create view public.vs_stats_ends with (security_invoker = true) as
select (data->>'sector')::numeric::integer as sector, data->>'cause' as cause, count(*) as runs,
  round(100.0 * count(*) / sum(count(*)) over (), 1) as pct
from public.vs_events where name = 'run_end' and hour > now() - interval '28 days' group by 1, 2;

-- next-day return: devices new on a day, and visits the day after from devices then one day old. The
-- device keeps only the day it first played, so one that comes twice on its second day counts twice:
-- read it as "at most".
create view public.vs_stats_return with (security_invoker = true) as
select d.day, d.new_devices, coalesce(b.n, 0) as back_next_day,
  round(100.0 * coalesce(b.n, 0) / d.new_devices, 1) as at_most_pct
from (select (hour at time zone 'utc')::date as day, count(*) as new_devices
      from public.vs_visits where first group by 1) d
left join (select (hour at time zone 'utc')::date - 1 as day, count(*) as n
      from public.vs_visits where age = 1 group by 1) b using (day);

-- ----- locks ----------------------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['vs_own', 'vs_players', 'vs_scores', 'vs_spent', 'vs_rate', 'vs_visits',
    'vs_events', 'vs_days', 'vs_saves'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  foreach t in array array['vs_own', 'vs_players', 'vs_scores', 'vs_spent', 'vs_rate', 'vs_visits',
    'vs_events', 'vs_days', 'vs_saves', 'vs_stats_daily', 'vs_stats_runs', 'vs_stats_ends',
    'vs_stats_return'] loop
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
  for t in select p.oid::regprocedure::text from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'vs\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', t);
    execute format('grant execute on function %s to service_role', t);
  end loop;
end
$$;
