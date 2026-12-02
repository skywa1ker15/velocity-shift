/**
 * Levels are combat and parkour, with no tasks (player requests, 2026-12-02): only a boss has to
 * be beaten. Everything else a zone asked for (anchors to destroy, switches, keys, a core to hold,
 * places to reach) is optional, and whatever waited on it is open from the start.
 *
 * A zone's ordinary fights used to gate it. Their "clear" goals were required, their barriers
 * shut the runner into the arena, and the gates beyond them waited for the clear. This pass,
 * applied to every built campaign zone, keeps the fights as they are (the enemies still come for
 * the runner, and beating them still counts) but:
 *  - makes their "clear" goals optional, so the exit opens without them;
 *  - drops their barriers, so the runner can always leave the arena;
 *  - opens whatever waited on the clear (an arena's exit gate, a bridge) as the fight starts.
 *
 * A fight with a boss in it (the Gatekeeper, Sable, the Tidemother, Regent Anvil, the Chorus,
 * Warden-Prime, the Curator) is left alone: the boss must be beaten to finish. So is a fight that
 * is a hold-out objective (defend a core, survive the waves).
 */
import type { LevelData } from '../types';

export const BOSS_KINDS: ReadonlySet<string> = new Set([
  'gatekeeper',
  'sable',
  'tidemother',
  'anvil',
  'chorus',
  'prime',
  'curator',
]);

const isBoss = (f: { waves: { spawns: { kind: string }[] }[] }) =>
  f.waves.some((w) => w.spawns.some((s) => BOSS_KINDS.has(s.kind)));

export function openFights(d: LevelData): LevelData {
  const c = d.campaign;
  if (!c) return d;
  const fights = c.fights ?? [];
  const bossZone = fights.some(isBoss);
  // a zone that holds a core against waves: its waves still follow one another (each starts on the
  // one before clearing); only the holding stops being a task
  const holdOut = (c.goals ?? []).some((g) => g.kind === 'defend');
  const remap = new Map<string, string>();
  const open = new Set(fights.filter((f) => !isBoss(f)).map((f) => f.id));
  for (const f of fights) if (open.has(f.id) && f.barriers) f.barriers = [];
  if (!holdOut) for (const id of open) remap.set(`fight:${id}:clear`, `fight:${id}:start`);
  if (bossZone) {
    // a boss's zone keeps its goals (the targets that bring the boss down); only its ordinary
    // fights stop holding the way on
    for (const g of c.goals ?? [])
      if (g.kind === 'clear' && open.has(g.fight)) {
        g.optional = true;
        remap.set(`goal:${g.id}`, `fight:${g.fight}:start`);
      }
  } else {
    // (player request, 2026-12-02: no tasks, just combat and parkour) every goal of an ordinary
    // zone is optional; a held core is not a goal at all (losing it no longer restarts the zone);
    // whatever waited on a goal (a door, a gate, the exit) opens when the zone starts
    c.goals = (c.goals ?? []).filter((g) => g.kind !== 'defend');
    // (and nothing to hold: no defended core to lose, so enemies come for the runner alone)
    if (c.targets?.length) {
      // (with it goes any goal about holding it, 1-8's "keep the core above half")
      const heldBy = new Set(c.targets.flatMap((t) => (t.held ? [t.held.event.replace(/^done:/, '')] : [])));
      c.goals = c.goals.filter((g) => !heldBy.has(g.id));
      c.targets = [];
      for (const f of fights)
        for (const w of f.waves) for (const sp of w.spawns) delete (sp as { siege?: string }).siege;
    }
    for (const g of c.goals)
      if (!g.optional) {
        g.optional = true;
        remap.set(`goal:${g.id}`, 'goals-done');
      }
  }
  for (const e of d.entities as { on?: string }[]) {
    const to = e.on !== undefined ? remap.get(e.on) : undefined;
    if (to) e.on = to;
  }
  return d;
}
