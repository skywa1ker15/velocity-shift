/**
 * The campaign HUD's bridge: one function keeps one store slice (`campaignHud`) in step with the
 * level runtime's slice (`campaign`, written by Game from the campaign session). The HUD
 * components read `campaignHud` and nothing else.
 *
 *   connectCampaignHud(game)   subscribe once (App does this); returns the unsubscribe
 *   deriveCampaignHud(...)     the pure step from one runtime snapshot to the HUD slice (tests)
 *
 * What it adds to the runtime's snapshot, and why the HUD does not read `campaign` directly:
 *   - Integrity changes are recorded once each (from, kind, serial), so the pips animate once.
 *     `campaign.integrity` null (no combat layer) keeps what the level last showed, else a full row.
 *   - Story cues (`campaign.comms`, a new serial each time) become a caption queue: at most eight
 *     a level, twenty words a line, never two at once, none in a fight's first seconds
 *     (document 01). The fight hold comes from the running simulation's `fight` events.
 *   - The Keystone shard: found on this run (`campaign.shard`), or held from an earlier run (the
 *     save), or not yet.
 *   - The objective line: the runtime's current goal; with no goal left, the level's own
 *     objective, marked "Exit open" once the zone's required goals are done (a zone with none
 *     just shows the objective). A survive goal counts down in seconds.
 *
 * Nothing here feeds back into the game, and nothing here runs for a course: on a course
 * `campaign` is null, so `campaignHud` is null too.
 */
import { ui, type CampaignCaption, type CampaignHudState, type CampaignUi } from '../../app/store';
import type { CommsCue, GoalDef } from '../../campaign/contract';
import { campaignLevel } from '../../campaign/levels';
import type { CampaignBlocks } from '../../campaign/saveBlocks';
import type { Emitter } from '../../core/events';
import type { SimEvents } from '../../gameplay/Simulation';

/** Document 01's budget. */
export const CAPTION_LIMIT = 8;
export const CAPTION_WORDS = 20;
/** No caption starts in the first seconds of a fight. */
export const FIGHT_QUIET_MS = 4000;
const DEFAULT_INTEGRITY = 5;

/** The part of Game the bridge reads: the running simulation (for fights and goal kinds) and the save. */
export interface HudGame {
  sim: { events: Emitter<SimEvents>; data: { campaign?: { goals?: readonly GoalDef[] } } } | null;
  save: { data: CampaignBlocks };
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

export interface DeriveContext {
  /** The level's shard is already in the save (found on an earlier run). */
  shardInSave: boolean;
  /** The kind of a goal of the running zone, when known (a survive goal counts in seconds). */
  goalKind?: (id: string) => GoalDef['kind'] | undefined;
}

/**
 * One step: the HUD slice for a runtime snapshot, given the slice before it. Pure apart from the
 * serials it hands out; captions are added by the caller (they depend on the comms serial).
 */
export function deriveCampaignHud(
  prev: CampaignHudState | null,
  snap: CampaignUi,
  ctx: DeriveContext,
): CampaignHudState {
  const same = prev && prev.levelId === snap.levelId ? prev : null;
  // no combat layer (null): what the level last showed, else a full row
  const max = Math.max(1, snap.maxIntegrity ?? same?.maxIntegrity ?? DEFAULT_INTEGRITY);
  const integrity = Math.max(0, Math.min(max, snap.integrity ?? same?.integrity ?? max));
  let integrityFx = same?.integrityFx ?? null;
  if (same && integrity !== same.integrity) {
    const kind = integrity === 0 ? 'down' : integrity < same.integrity ? 'damage' : 'heal';
    integrityFx = { serial: ++integritySerial, kind, from: same.integrity };
  }
  const level = campaignLevel(snap.levelId);
  const o = snap.objective;
  const objective: CampaignHudState['objective'] = o
    ? {
        id: o.id,
        label: o.label,
        done: o.done,
        of: Math.max(1, o.of),
        unit: ctx.goalKind?.(o.id) === 'survive' ? 'seconds' : 'count',
      }
    : level
      ? { id: '', label: 'Reach the exit', done: 0, of: 1, unit: 'count' }
      : null;
  return {
    levelId: snap.levelId,
    zone: snap.zone + 1,
    zones: Math.max(1, snap.zones),
    integrity,
    maxIntegrity: max,
    integrityFx,
    objective,
    // announced only when the zone had required goals to finish (a zone without any just runs on)
    exitOpen: snap.exitOpen && snap.goals.some((g) => !g.optional),
    shard: snap.shard ? 'found' : ctx.shardInSave ? 'held' : 'none',
    weapon: snap.weapon,
    cell: snap.cell ?? null, // chapter 2 (maren)
    slam: snap.slam ?? null, // chapter 3 (emberlock)
    captions: same?.captions ?? [],
    captionCount: same?.captionCount ?? 0,
    captionHoldUntil: same?.captionHoldUntil ?? 0,
  };
}

/** Queue a story caption, within the level's budget. */
function addCaption(hud: CampaignHudState, cue: CommsCue): CampaignHudState {
  if (hud.captionCount >= CAPTION_LIMIT) return hud; // over the level's budget: dropped
  const line: CampaignCaption = { id: nextCaption++, who: cue.who, text: clampWords(cue.text) };
  return { ...hud, captions: [...hud.captions, line], captionCount: hud.captionCount + 1 };
}

/**
 * Keep `campaignHud` in step with `campaign` for as long as the game runs. Call once; returns the
 * unsubscribe. `now` is for tests.
 */
export function connectCampaignHud(game: HudGame, now: () => number = () => performance.now()): () => void {
  let seen: CampaignUi | null = null;
  let commsSerial = 0;
  let fightSim: HudGame['sim'] = null;
  let fightOff: (() => void) | null = null;

  const watchFights = () => {
    const sim = game.sim;
    if (sim === fightSim) return;
    fightOff?.();
    fightSim = sim;
    fightOff = sim
      ? sim.events.on('fight', (e) => {
          if (e.type === 'start') holdCaptions(FIGHT_QUIET_MS, now);
        })
      : null;
  };

  const step = (snap: CampaignUi | null) => {
    if (snap === seen) return;
    const before = seen;
    seen = snap;
    const s = ui.getState();
    if (!snap) {
      commsSerial = 0;
      fightOff?.();
      fightOff = null;
      fightSim = null;
      if (s.campaignHud) s.set({ campaignHud: null });
      return;
    }
    if (!before || before.levelId !== snap.levelId) commsSerial = 0;
    watchFights();
    const goals = game.sim?.data.campaign?.goals;
    let hud = deriveCampaignHud(s.campaignHud, snap, {
      shardInSave: !!game.save.data.campaign.levels[snap.levelId]?.shard,
      goalKind: (id) => goals?.find((g) => g.id === id)?.kind,
    });
    if (snap.comms && snap.comms.serial !== commsSerial) {
      commsSerial = snap.comms.serial;
      hud = addCaption(hud, snap.comms.cue);
    }
    s.set({ campaignHud: hud });
  };

  step(ui.getState().campaign);
  const off = ui.subscribe((s) => step(s.campaign));
  return () => {
    off();
    fightOff?.();
  };
}

/** No caption starts for the next `ms` (a fight's first seconds). */
export function holdCaptions(ms: number, now: () => number = () => performance.now()) {
  patch({ captionHoldUntil: now() + ms });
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
