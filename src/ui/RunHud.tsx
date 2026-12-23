/**
 * What an endless run puts on screen around its start: the line over the live scene until the runner
 * moves, and the screen that takes the mouse back when the browser let go of it.
 */
import { useCallback, useEffect } from 'react';
import { useUi } from '../app/store';
import type { Action } from '../input/bindings';
import { Btn, useGame, useMenuNav } from './App';
import { Key, usePad } from './keys';
import { MissionList } from './Missions';

/** Until the first step: how to go, and one quiet line about the run. The Fade waits as well. */
export function StartLine() {
  const game = useGame();
  const pad = usePad();
  const touch = useUi((s) => s.touch);
  const kind = useUi((s) => (s.endless?.sector === 1 ? s.endless.kind : null));
  const started = useUi((s) => s.hud.started);
  if (!kind || started) return null;
  const e = game.save.data.endless;
  const open = game.missionRows().filter((r) => !r.done);
  const about =
    kind === 'daily'
      ? e.day === game.endless?.day && e.dayBest > 0
        ? `Today’s route. Your best, ${e.dayBest.toLocaleString('en-GB')} m, runs beside you`
        : 'Today’s route, the same for everyone'
      : kind === 'race'
        ? `Your best route. Your ghost made ${e.ghostBest.toLocaleString('en-GB')} m`
        : kind === 'challenge' && game.challenge
          ? `To beat: ${game.challenge.distance.toLocaleString('en-GB')} m. A violet ribbon marks the place`
          : game.ghostTry > 0
            ? `The same route. Your last try, ${game.ghostTry.toLocaleString('en-GB')} m, runs beside you`
            : null;
  return (
    <div className="start-line" role="status">
      <p>
        <Key a="forward" /> Move to start
      </p>
      {about ? (
        <small>{about}</small>
      ) : e.runs > 0 ? (
        open.length > 0 && (
          <small className="missions-line">Missions: {open.map((r) => r.text).join(' · ')}</small>
        )
      ) : (
        <small>
          {touch
            ? 'Go as far as you can'
            : `Look with the ${pad ? 'right stick' : 'mouse'}. Go as far as you can`}
        </small>
      )}
    </div>
  );
}

/**
 * The run is laid out but the browser would not capture the mouse (Esc, or a click too long ago). A
 * click anywhere, or any key of the game, takes it back and starts.
 */
export function RunAsk() {
  const game = useGame();
  const lockHint = useUi((s) => s.lockHint);
  const begin = useCallback(() => void game.begin(), [game]);
  const back = useCallback(() => game.quitToMenu(), [game]);
  const ref = useMenuNav(back);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const b = game.save.data.bindings;
      const a = (Object.keys(b) as Action[]).find((x) => b[x].includes(e.code));
      // (Space and Enter press the button that has the focus)
      if (!e.repeat && a && a !== 'pause' && e.code !== 'Space') begin();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [game, begin]);
  return (
    <div className="screen run-ask" onClick={begin}>
      <div ref={ref}>
        <Btn className="primary" data-autofocus>
          Click to play
        </Btn>
        <Btn
          className="ghost"
          onClick={(e) => {
            e.stopPropagation();
            back();
          }}
        >
          Menu
        </Btn>
        {lockHint && <p className="fine">Your browser needs a click before it can use the mouse.</p>}
      </div>
    </div>
  );
}

/** The menu's missions: the three that are open, the rank, and today's swap. */
export function MissionsMenu() {
  const game = useGame();
  useUi((s) => s.saveRev);
  const can = game.canSwapMission;
  return (
    <>
      <MissionList rows={game.missionRows()} swap={can} />
      <p className="fine">
        {can ? 'You can swap one a day.' : 'Swapped for today.'} Finishing missions raises your rank and
        unlocks looks.
      </p>
    </>
  );
}
