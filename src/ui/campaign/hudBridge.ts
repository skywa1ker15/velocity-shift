/**
 * The campaign HUD's bridge: one function fills one store slice (`campaignHud`) from a zone's
 * simulation. The HUD components read that slice and nothing else.
 *
 *   bridgeCampaignHud(sim, info)  call when a zone's Simulation exists; returns { sync, dispose }
 *   clearCampaignHud()            call when the level is left (the HUD additions disappear)
 *
 * What it listens to (simulation events, campaign/contract.ts):
 *   integrity   pips and maximum; the HUD animates the change once
 *   campaign    shard found, goal progress, goals done, story captions
 *   weapon      the weapon in hand
 *   fight       a fight starting holds captions back for its first seconds (docs/campaign/01)
 *   respawn     re-reads Integrity and the weapon from `sim.combat`
 * and what it reads directly: `sim.combat` (Integrity, maximum, weapon), which may be null: a zone
 * without fights, or a build without the combat simulation. Then Integrity is what the zone was
 * entered with and stays there, and the weapon is the one named in `info`.
 *
 * Captions follow document 01: at most eight a level, twenty words a line, none in a fight's
 * first seconds, and never two at once (they queue; CampaignHud shows the first).
 *
 * Nothing here feeds back into the simulation, and nothing here runs for a course: a course has no
 * campaign block, so nobody calls the bridge for it.
 */
import { ui, type CampaignCaption, type CampaignHudState } from '../../app/store';
import type { CombatView, CommsCue, GoalDef, WeaponId } from '../../campaign/contract';
import { campaignLevel } from '../../campaign/levels';
import type { Emitter } from '../../core/events';
import type { SimEvents } from '../../gameplay/Simulation';

/** Document 01's budget. */
export const CAPTION_LIMIT = 8;
export const CAPTION_WORDS = 20;
/** No caption starts in the first seconds of a fight. */
export const FIGHT_QUIET_MS = 4000;
const DEFAULT_INTEGRITY = 5;

/** The part of a Simulation the bridge uses. */
export interface HudSim {
  events: Emitter<SimEvents>;
  combat: CombatView | null;
}

export interface HudZoneInfo {
  levelId: string;
  /** This zone (from 1) of how many the level has. */
  zone: number;
  zones: number;
  /** The zone's goals (`LevelData.campaign.goals`). */
  goals?: readonly GoalDef[];
  /** The level's shard is already in the save. */
  shardHeld?: boolean;
  /** Integrity carried in, when there is no `sim.combat` to say. */
  integrity?: number;
  /** The weapon in hand, when there is no `sim.combat` to say. */
  weapon?: WeaponId;
}

export interface HudBridge {
  /** Re-read Integrity and the weapon from `sim.combat`. Optional: events already carry every change. */
  sync(): void;
  /** Stop listening. The slice stays, so the next zone of the same level carries on from it. */
  dispose(): void;
}

let nextCaption = 1;
let integritySerial = 0;

const patch = (p: Partial<CampaignHudState>) => {
  const s = ui.getState();
  if (s.campaignHud) s.set({ campaignHud: { ...s.campaignHud, ...p } });
};

/** At most twenty words: a longer line is cut at the twentieth and closed with an ellipsis. */
export function clampWords(text: string, max = CAPTION_WORDS): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length <= max ? words.join(' ') : words.slice(0, max).join(' ') + '…';
}

const goalOf = (g: GoalDef): number =>
  g.kind === 'destroy'
    ? Math.max(1, g.count)
    : g.kind === 'switches'
      ? Math.max(1, g.ids.length)
      : g.kind === 'survive'
        ? Math.max(1, g.seconds)
        : 1;

export function bridgeCampaignHud(
  sim: HudSim,
  info: HudZoneInfo,
  now: () => number = () => performance.now(),
): HudBridge {
  const store = ui.getState();
  const before = store.campaignHud && store.campaignHud.levelId === info.levelId ? store.campaignHud : null;
  const goals = (info.goals ?? []).filter((g) => !g.optional);
  const progress = new Map<string, { done: number; of: number }>();
  for (const g of goals) progress.set(g.id, { done: 0, of: goalOf(g) });
  const fallback = campaignLevel(info.levelId)?.objective ?? null;

  const objective = (): CampaignHudState['objective'] => {
    const g = goals.find((x) => {
      const p = progress.get(x.id)!;
      return p.done < p.of;
    });
    if (g) {
      const p = progress.get(g.id)!;
      return { id: g.id, label: g.label, ...p, unit: g.kind === 'survive' ? 'seconds' : 'count' };
    }
    // no goal left (or the zone never had one): the level's own objective line
    return fallback ? { id: '', label: fallback, done: 0, of: 1, unit: 'count' } : null;
  };

  const combat = sim.combat;
  const max = combat?.maxIntegrity ?? before?.maxIntegrity ?? DEFAULT_INTEGRITY;
  store.set({
    campaignHud: {
      levelId: info.levelId,
      zone: Math.max(1, info.zone),
      zones: Math.max(1, info.zones),
      integrity: Math.min(max, combat?.integrity ?? info.integrity ?? before?.integrity ?? max),
      maxIntegrity: max,
      integrityFx: null,
      objective: objective(),
      exitOpen: goals.length === 0,
      // a shard found in an earlier zone of this run stays found
      shard: info.shardHeld ? 'held' : before?.shard === 'found' ? 'found' : 'none',
      weapon: combat?.weapon ?? info.weapon ?? before?.weapon ?? 'edge',
      captions: before?.captions ?? [],
      captionCount: before?.captionCount ?? 0,
      captionHoldUntil: before?.captionHoldUntil ?? 0,
    },
  });

  const setIntegrity = (pips: number, maxPips: number, kind: 'damage' | 'heal' | 'down' | null) => {
    const cur = ui.getState().campaignHud;
    if (!cur) return;
    const next = Math.max(0, Math.min(maxPips, pips));
    if (next === cur.integrity && maxPips === cur.maxIntegrity) return;
    const how = kind ?? (next < cur.integrity ? 'damage' : 'heal');
    patch({
      integrity: next,
      maxIntegrity: maxPips,
      integrityFx:
        next === cur.integrity
          ? cur.integrityFx
          : { serial: ++integritySerial, kind: how, from: cur.integrity },
    });
  };

  const sync = () => {
    const c = sim.combat;
    if (!c) return;
    setIntegrity(c.integrity, c.maxIntegrity, null);
    if (ui.getState().campaignHud?.weapon !== c.weapon) patch({ weapon: c.weapon });
  };

  const caption = (cue: CommsCue) => {
    const cur = ui.getState().campaignHud;
    if (!cur || cur.captionCount >= CAPTION_LIMIT) return; // over the level's budget: dropped
    const line: CampaignCaption = { id: nextCaption++, who: cue.who, text: clampWords(cue.text) };
    patch({ captions: [...cur.captions, line], captionCount: cur.captionCount + 1 });
  };

  const off = [
    sim.events.on('integrity', (e) => setIntegrity(e.pips, e.max, e.type)),
    sim.events.on('weapon', (e) => patch({ weapon: e.to })),
    sim.events.on('fight', (e) => {
      if (e.type === 'start') patch({ captionHoldUntil: now() + FIGHT_QUIET_MS });
    }),
    sim.events.on('respawn', sync),
    sim.events.on('campaign', (e) => {
      switch (e.type) {
        case 'shard':
          patch({ shard: 'found' });
          break;
        case 'goal': {
          const p = progress.get(e.id);
          if (!p) break; // an optional goal, or one this zone does not list
          p.of = Math.max(1, e.of);
          p.done = Math.max(0, Math.min(p.of, e.done));
          patch({ objective: objective() });
          break;
        }
        case 'goals-done':
          for (const p of progress.values()) p.done = p.of;
          patch({ objective: objective(), exitOpen: true });
          break;
        case 'comms':
          caption(e.cue);
          break;
        default:
          break; // secrets and pages are not on the HUD
      }
    }),
  ];

  return { sync, dispose: () => off.forEach((f) => f()) };
}

/** The level was left: remove the campaign HUD. */
export function clearCampaignHud() {
  if (ui.getState().campaignHud) ui.getState().set({ campaignHud: null });
}

/** The caption on screen has had its time: bring on the next. */
export function popCaption(id: number) {
  const cur = ui.getState().campaignHud;
  if (cur && cur.captions[0]?.id === id) patch({ captions: cur.captions.slice(1) });
}

/** How long a caption stays: time to read it at speed, by its length. */
export const captionMs = (text: string): number =>
  Math.max(2600, Math.min(6500, 1500 + text.split(/\s+/).length * 260));

/** Seconds as m:ss, rounded up: a survive goal's countdown on the objective line. */
export function mmss(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
