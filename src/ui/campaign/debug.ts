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
 *   states(chapter)              the ten level states of a chapter, as the screens see them
 *   hud(info?, combat?)          start the campaign HUD over whatever is running, through the real
 *                                bridge and a stand-in simulation; hud(null) removes it
 *   emit(type, payload)          send a simulation event to that stand-in ('integrity', 'campaign',
 *                                'weapon', 'fight', 'respawn')
 *   show(screen, levelId?)       put the interface on a screen as it stands (for capturing the
 *                                campaign loading and intro cards without a level runtime)
 *   lists                        the sample names
 */
import type { Game } from '../../app/Game';
import { ui, type Screen } from '../../app/store';
import type { ChapterId, CombatView, Difficulty, LevelResult, WeaponId } from '../../campaign/contract';
import { chapterLevels } from '../../campaign/levels';
import { levelState } from '../../campaign/progress';
import type { LevelOutcome } from '../../campaign/rewards';
import { Emitter } from '../../core/events';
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
} from './connect';
import { bridgeCampaignHud, clearCampaignHud, type HudBridge, type HudZoneInfo } from './hudBridge';
import {
  BUILT_SAMPLES,
  finishOn,
  OUTCOME_SAMPLES,
  sampleBuilt,
  sampleOutcome,
  sampleSave,
  SAVE_SAMPLES,
  type BuiltSample,
  type OutcomeSample,
  type RunQuality,
  type SaveSample,
} from './samples';

interface StandIn {
  events: Emitter<SimEvents>;
  combat: (CombatView & { integrity: number; weapon: WeaponId }) | null;
}

export interface UiDebug {
  campaign(on: boolean | null): void;
  preview(p: { save?: SaveSample | null; built?: BuiltSample | string[] | null } | null): void;
  chapters(): void;
  chapter(chapter: ChapterId, level?: string): void;
  outcome(name: OutcomeSample, difficulty?: Difficulty): LevelOutcome;
  finish(id: string, quality?: RunQuality, over?: Partial<LevelResult>): LevelOutcome;
  states(chapter: ChapterId): Record<string, string>;
  hud(
    info?: Partial<HudZoneInfo> | null,
    combat?: { integrity?: number; max?: number; weapon?: WeaponId } | null,
  ): void;
  emit<K extends keyof SimEvents>(type: K, payload: SimEvents[K]): void;
  show(screen: Screen, levelId?: string | null): void;
  lists: { saves: readonly string[]; built: readonly string[]; outcomes: readonly string[] };
}

export function installUiDebug(game: Game): () => void {
  let sim: StandIn | null = null;
  let bridge: HudBridge | null = null;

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
    states: (chapter) =>
      Object.fromEntries(
        chapterLevels(chapter).map((l) => [l.id, levelState(campaignData(game), l.id, campaignBuilt())]),
      ),
    hud(info, combat) {
      bridge?.dispose();
      bridge = null;
      if (info === null) {
        sim = null;
        setHudPreviewOnCourse(false);
        clearCampaignHud();
        return;
      }
      const max = combat?.max ?? 5;
      sim = {
        events: new Emitter<SimEvents>(),
        combat:
          combat === null
            ? null
            : {
                integrity: combat?.integrity ?? max,
                maxIntegrity: max,
                enemies: [],
                weapon: combat?.weapon ?? 'edge',
                fightState: () => 'idle',
                defeated: { standard: 0, elite: 0 },
                damageTaken: 0,
              },
      };
      setHudPreviewOnCourse(true);
      if (!info?.zone || info.zone <= 1) clearCampaignHud();
      bridge = bridgeCampaignHud(sim, { levelId: 'c1-02', zone: 1, zones: 4, ...info });
    },
    emit(type, payload) {
      if (!sim) return;
      // the stand-in's combat view follows the events, as the real one would
      if (sim.combat && type === 'integrity') sim.combat.integrity = (payload as SimEvents['integrity']).pips;
      if (sim.combat && type === 'weapon') sim.combat.weapon = (payload as SimEvents['weapon']).to;
      sim.events.emit(type, payload);
    },
    show(screen, levelId) {
      ui.getState().set(levelId === undefined ? { screen } : { screen, levelId });
    },
    lists: { saves: SAVE_SAMPLES, built: BUILT_SAMPLES, outcomes: OUTCOME_SAMPLES },
  };

  (window as unknown as { __vsUi?: UiDebug }).__vsUi = api;
  return () => {
    bridge?.dispose();
    const w = window as unknown as { __vsUi?: UiDebug };
    if (w.__vsUi === api) delete w.__vsUi;
    // leave no sample behind
    setCampaignPreview({ save: null, built: null });
    if (ui.getState().campaignHud) clearCampaignHud();
  };
}
