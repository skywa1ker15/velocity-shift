/**
 * `window.__vsUi`: a debug hook for the browser tests and the captures. It feeds the campaign
 * screens sample progress and sample outcomes, and drives the campaign HUD through the real
 * bridge with a stand-in simulation. Never called by the game.
 *
 * Sample progress is a preview: the screens read it in place of the player's save, and nothing is
 * written to storage. `preview(null)` returns to the real save.
 *
 *   campaign(on)                 turn the campaign entry on or off (null: back to the flag)
 *   preview({ save, built })     sample progress ('fresh' | 'early' | 'waiting' | 'assembled' | 'late' |
 *                                'complete') and which levels count as built ('all' | 'chapter1' |
 *                                'slice' | 'two-chapters' | a list of ids); preview(null) clears both
 *   chapters() / chapter(n, id?) open chapter select, or one chapter's level select
 *   outcome(name, difficulty?)   show the results screen with a sample outcome (see samples.ts)
 *   finish(id, quality, over?)   finish a level on the previewed progress and show its results
 *   endLevel(id, quality)        end the running campaign level as Game does after its last zone,
 *                                with a sample run: scored into the save, `campaign.outcome` set,
 *                                screen 'campaignResults' (the autopilot cannot finish every level)
 *   states(chapter)              the ten level states of a chapter, as the screens see them
 *   hud(info?, combat?)          start the campaign HUD over whatever is running: a stand-in for the
 *                                level runtime's `campaign` slice, read by the real bridge;
 *                                hud(null) removes it (combat null: a zone without a combat layer)
 *   emit(type, payload)          apply a simulation event to that stand-in as the runtime would
 *                                ('integrity', 'campaign', 'weapon'; 'fight' start holds captions)
 *   show(screen, levelId?)       put the interface on a screen as it stands (for capturing the
 *                                campaign loading and intro cards without a level runtime)
 *   lists                        the sample names
 */
import type { Game } from '../../app/Game';
import { ui, type CampaignUi, type Screen } from '../../app/store';
import type { ChapterId, Difficulty, GoalDef, LevelResult, WeaponId } from '../../campaign/contract';
import { campaignLevel, chapterLevels } from '../../campaign/levels';
import { levelState } from '../../campaign/progress';
import { completeLevel, type LevelOutcome } from '../../campaign/rewards';
import { checkCampaignAchievements, recordRunStats } from '../../campaign/achievements-all';
import { withAchievements } from '../../campaign/achievementOutcome';
import type { SimEvents } from '../../gameplay/Simulation';
import { setHudPreviewOnCourse } from './CampaignHud';
import {
  campaignBuilt,
  campaignData,
  openChapter,
  openChapters,
  setCampaignAvailable,
  setCampaignPreview,
  showCampaignResults,
  writeSave,
} from './connect';
import { FIGHT_QUIET_MS, holdCaptions } from './hudBridge';
import {
  BUILT_SAMPLES,
  finishOn,
  OUTCOME_SAMPLES,
  sampleBuilt,
  sampleOutcome,
  sampleResult,
  sampleSave,
  SAVE_SAMPLES,
  type BuiltSample,
  type OutcomeSample,
  type RunQuality,
  type SaveSample,
} from './samples';

/** The debug HUD's stand-in for the level runtime's slice: the zone it pretends to be in. */
export interface DebugHudInfo {
  levelId: string;
  /** This zone (from 1) of how many. */
  zone: number;
  zones: number;
  goals: readonly GoalDef[];
}

export interface UiDebug {
  campaign(on: boolean | null): void;
  preview(p: { save?: SaveSample | null; built?: BuiltSample | string[] | null } | null): void;
  chapters(): void;
  chapter(chapter: ChapterId, level?: string): void;
  outcome(name: OutcomeSample, difficulty?: Difficulty): LevelOutcome;
  finish(id: string, quality?: RunQuality, over?: Partial<LevelResult>): LevelOutcome;
  endLevel(id: string, quality?: RunQuality): void;
  states(chapter: ChapterId): Record<string, string>;
  hud(
    info?: Partial<DebugHudInfo> | null,
    combat?: { integrity?: number; max?: number; weapon?: WeaponId } | null,
  ): void;
  emit<K extends keyof SimEvents>(type: K, payload: SimEvents[K]): void;
  show(screen: Screen, levelId?: string | null): void;
  lists: { saves: readonly string[]; built: readonly string[]; outcomes: readonly string[] };
}

export function installUiDebug(game: Game): () => void {
  let snap: CampaignUi | null = null;
  let commsSerial = 0;
  /** Write the stand-in snapshot as the runtime would, with the current goal as the objective. */
  const push = () => {
    if (!snap) return;
    const g = snap.goals.find((x) => !x.optional && !x.done);
    snap = { ...snap, objective: g ? { id: g.id, label: g.label, done: g.progress, of: g.of } : null };
    ui.getState().set({ campaign: snap });
  };

  const api: UiDebug = {
    campaign: (on) => setCampaignAvailable(on),
    preview(p) {
      if (p === null) return setCampaignPreview({ save: null, built: null });
      setCampaignPreview({
        save: p.save === undefined ? undefined : p.save === null ? null : sampleSave(p.save),
        built: p.built === undefined ? undefined : p.built === null ? null : sampleBuilt(p.built),
      });
    },
    chapters: () => openChapters(),
    chapter: (chapter, level) => openChapter(chapter, level ?? null),
    outcome(name, difficulty) {
      const o = sampleOutcome(name, difficulty);
      showCampaignResults(o);
      return o;
    },
    finish(id, quality = 'good', over = {}) {
      const { outcome, save } = finishOn(campaignData(game), id, quality, over, campaignBuilt());
      setCampaignPreview({ save });
      showCampaignResults(outcome);
      return outcome;
    },
    endLevel(id, quality = 'good') {
      // what Game does after a level's last zone: score the run into the save, put the outcome
      // on the runtime's slice, show 'campaignResults'
      const level = campaignLevel(id);
      const cur = ui.getState().campaign;
      if (!level || !cur || cur.levelId !== id) return;
      const result = sampleResult(level, quality);
      // story: as Game does, the chapter's weapon waits for its assembly
      const scored = completeLevel(game.save.data, id, result, { holdWeapon: true });
      // progression: as Game does, the run's counters and the achievements it earned
      recordRunStats(game.save.data, result);
      const outcome = withAchievements(
        scored,
        checkCampaignAchievements(game.save.data, { level, result, outcome: scored }),
      );
      writeSave(game);
      ui.getState().set({
        campaign: { ...cur, result, outcome },
        screen: 'campaignResults',
        prompt: null,
        saveRev: ui.getState().saveRev + 1,
      });
    },
    states: (chapter) =>
      Object.fromEntries(
        chapterLevels(chapter).map((l) => [l.id, levelState(campaignData(game), l.id, campaignBuilt())]),
      ),
    hud(info, combat) {
      if (info === null) {
        snap = null;
        setHudPreviewOnCourse(false);
        ui.getState().set({ campaign: null });
        return;
      }
      const i: DebugHudInfo = { levelId: 'c1-02', zone: 1, zones: 4, goals: [], ...info };
      const required = i.goals.filter((g) => !g.optional);
      const max = combat?.max ?? 5;
      snap = {
        levelId: i.levelId,
        zone: i.zone - 1,
        zones: i.zones,
        zoneId: `${i.levelId}-z${i.zone}`,
        zoneTitle: `Zone ${i.zone}`,
        seconds: 0,
        objective: null,
        goals: i.goals.map((g) => ({
          id: g.id,
          label: g.label,
          optional: !!g.optional,
          done: false,
          failed: false,
          progress: 0,
          of:
            g.kind === 'destroy'
              ? g.count
              : g.kind === 'switches'
                ? g.ids.length
                : g.kind === 'survive'
                  ? g.seconds
                  : 1,
        })),
        exitOpen: required.length === 0,
        shard: false,
        secrets: [],
        pages: [],
        // null: a zone without a combat layer
        integrity: combat === null ? null : (combat?.integrity ?? max),
        maxIntegrity: combat === null ? null : max,
        weapon: combat?.weapon ?? 'edge',
        deaths: 0,
        falls: 0,
        damageTaken: 0,
        shifting: false,
        comms: null,
        result: null,
        outcome: null,
      };
      setHudPreviewOnCourse(true);
      if (i.zone <= 1) ui.getState().set({ campaign: null }); // a fresh level: no caption carried over
      push();
    },
    emit(type, payload) {
      if (!snap) return;
      const p = payload as never;
      if (type === 'integrity') {
        const e = p as SimEvents['integrity'];
        snap = { ...snap, integrity: e.pips, maxIntegrity: e.max };
      } else if (type === 'weapon') snap = { ...snap, weapon: (p as SimEvents['weapon']).to };
      else if (type === 'fight') {
        if ((p as SimEvents['fight']).type === 'start') holdCaptions(FIGHT_QUIET_MS);
        return;
      } else if (type === 'campaign') {
        const e = p as SimEvents['campaign'];
        if (e.type === 'shard') snap = { ...snap, shard: true };
        else if (e.type === 'goal')
          snap = {
            ...snap,
            goals: snap.goals.map((g) =>
              g.id === e.id ? { ...g, progress: e.done, of: e.of, done: e.done >= e.of } : g,
            ),
          };
        else if (e.type === 'goals-done')
          snap = {
            ...snap,
            goals: snap.goals.map((g) => ({ ...g, done: true, progress: g.of })),
            exitOpen: true,
          };
        else if (e.type === 'comms') snap = { ...snap, comms: { serial: ++commsSerial, cue: e.cue } };
        // story: a page picked up (the story layer's "page found" note reads `pages`)
        else if (e.type === 'page') snap = { ...snap, pages: [...snap.pages, e.id] };
      }
      push();
    },
    show(screen, levelId) {
      ui.getState().set(levelId === undefined ? { screen } : { screen, levelId });
    },
    lists: { saves: SAVE_SAMPLES, built: BUILT_SAMPLES, outcomes: OUTCOME_SAMPLES },
  };

  (window as unknown as { __vsUi?: UiDebug }).__vsUi = api;
  return () => {
    const w = window as unknown as { __vsUi?: UiDebug };
    if (w.__vsUi === api) delete w.__vsUi;
    // leave no sample behind
    setCampaignPreview({ save: null, built: null });
    if (snap) ui.getState().set({ campaign: null });
  };
}
