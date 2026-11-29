/**
 * The story layer over the game's screens (App mounts it once): panel cinematics, the weapon
 * assembly, the Archive, the trial room's card and banner, and the small "page found" note during
 * play. When things play by themselves is flow.ts; this file watches the screens and draws.
 */
import { useEffect, useRef, useState } from 'react';
import { ui, useUi } from '../../app/store';
import { CHAPTER_WEAPON, type ChapterId } from '../../campaign/contract';
import { afterLevel, cinematic, hasSeen, pendingAssembly, storyPage } from '../../campaign/story';
import { weaponMeta } from '../../campaign/weapons';
import { keyLabel } from '../../input/bindings';
import { useGame } from '../App';
import { campaignAvailable, previewing } from '../campaign/connect';
import { useStill } from '../campaign/parts';
import { Archive } from './Archive';
import { Assembly } from './Assembly';
import { installStoryDebug } from './debug';
import { playAssembly, playCinematic, useStory, type TrialReturn } from './flow';
import { PanelPlayer } from './PanelPlayer';
import './story.css';
import { isTrialId, returnFrom, startTrial } from './trial';

type GameT = ReturnType<typeof useGame>;

/** After an assembly: the trial room, or nothing (the screen underneath carries on). */
function afterAssembly(game: GameT, chapter: ChapterId, back: TrialReturn) {
  return (trial: boolean) => {
    if (trial) void startTrial(game, chapter, back);
  };
}

/**
 * Look at the screen and the save, and start whatever story is due (see flow.ts). Runs on every
 * store change; does nothing while a story screen is up or a sample save is previewed.
 */
function checkDue(game: GameT) {
  const view = useStory.getState().view;
  const s = ui.getState();
  if (view?.kind === 'trial') {
    // the trial was left through the menu: back to where it came from
    if (s.screen === 'menu') returnFrom(game, view.back);
    return;
  }
  if (view || previewing() || !campaignAvailable()) return;
  const save = game.save.data;
  if (s.screen === 'campaignResults') {
    // only a run that was really finished (the runtime's outcome), never a sample shown over the menus
    const o = s.campaign?.outcome;
    if (!o) return;
    const end = afterLevel(o.level.id);
    if (end && !hasSeen(save, end.id)) {
      playCinematic(game, end.id, () => checkDue(game));
      return;
    }
    const ch = pendingAssembly(save);
    if (ch) playAssembly(game, ch, afterAssembly(game, ch, { to: 'results', outcome: o }));
  } else if (s.screen === 'chapter' || s.screen === 'chapters') {
    const ch = pendingAssembly(save);
    if (ch) playAssembly(game, ch, afterAssembly(game, ch, { to: 'chapter', chapter: ch }));
  }
}

/** The trial room's own intro card (the course and campaign cards do not know it). */
function TrialReady({ chapter }: { chapter: ChapterId }) {
  const game = useGame();
  const view = useStory((s) => s.view);
  const w = weaponMeta(CHAPTER_WEAPON[chapter]);
  const b = game.input.bindings;
  return (
    <div className="trial-card" role="dialog" aria-label="Trial room">
      <span className="pp-kicker">Trial room · safe</span>
      <h2>{w.name}</h2>
      <p>Nothing here can hurt you. Cut the crates and targets, then reach the gate.</p>
      <ul className="trial-keys">
        <li>
          <kbd>{keyLabel(b.attack[0])}</kbd> cut, again for a combo
        </li>
        <li>
          <kbd>{keyLabel(b.alt[0])}</kbd> {w.special?.name ?? 'special'}
        </li>
        <li>
          <kbd>{keyLabel(b.weapon1[0])}</kbd>/<kbd>{keyLabel(b.weapon2[0])}</kbd> sword / fangs
        </li>
      </ul>
      <div className="trial-buttons">
        <button className="btn trial-start" autoFocus onClick={() => void game.begin()}>
          Start
        </button>
        <button
          className="btn trial-leave"
          onClick={() => view?.kind === 'trial' && returnFrom(game, view.back)}
        >
          Leave
        </button>
      </div>
    </div>
  );
}

/** During play: a page picked up shows its heading for a moment (it is read in the Archive). */
function PageNote() {
  const pages = useUi((s) => s.campaign?.pages);
  const level = useUi((s) => s.campaign?.levelId);
  const seen = useRef<{ level?: string; n: number }>({ n: 0 });
  const [note, setNote] = useState<{ id: string; key: number } | null>(null);
  useEffect(() => {
    const n = pages?.length ?? 0;
    if (seen.current.level !== level) seen.current = { level, n };
    else if (n > seen.current.n && pages) {
      seen.current.n = n;
      setNote({ id: pages[n - 1], key: Date.now() });
    } else seen.current.n = n;
  }, [pages, level]);
  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), 4200);
    return () => window.clearTimeout(t);
  }, [note]);
  const p = note ? storyPage(note.id) : undefined;
  if (!note || !p) return null;
  return (
    <div className="page-note" key={note.key} role="status" data-page={p.id}>
      <span>Page found</span>
      <b>{p.title}</b>
      <i>In the Archive</i>
    </div>
  );
}

export function StoryLayer() {
  const game = useGame();
  const view = useStory((s) => s.view);
  const screen = useUi((s) => s.screen);
  const levelId = useUi((s) => s.levelId);
  const still = useStill();

  useEffect(() => (game ? installStoryDebug(game) : undefined), [game]);
  useEffect(() => {
    if (!game) return;
    const run = () => queueMicrotask(() => checkDue(game));
    run();
    const off = ui.subscribe(run);
    const off2 = useStory.subscribe(run);
    return () => {
      off();
      off2();
    };
  }, [game]);

  if (!game) return null;
  let body = null;
  if (view?.kind === 'cinematic') {
    const c = cinematic(view.id);
    body = c ? <PanelPlayer key={view.id} c={c} still={still} onEnd={view.then} /> : null;
  } else if (view?.kind === 'assembly')
    body = (
      <Assembly
        key={view.chapter}
        chapter={view.chapter}
        replay={view.replay}
        still={still}
        onEnd={view.then}
      />
    );
  else if (view?.kind === 'archive') body = <Archive chapter={view.chapter} />;
  else if (view?.kind === 'trial' && screen === 'ready' && isTrialId(levelId))
    body = <TrialReady chapter={view.chapter} />;
  else if (view?.kind === 'trial' && (screen === 'playing' || screen === 'paused'))
    body = (
      <div className="trial-banner" role="status">
        <b>Trial room</b> {weaponMeta(CHAPTER_WEAPON[view.chapter]).name} · reach the gate to finish
      </div>
    );
  return (
    <>
      {body}
      {screen === 'playing' && !view && <PageNote />}
    </>
  );
}
