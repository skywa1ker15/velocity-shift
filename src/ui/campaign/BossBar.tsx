/**
 * The boss's bar and its name card (owner: Chapter 1 bosses). Reads one store slice, `ui.boss`,
 * which the boss presentation layer (character/bosses/BossPresentation) keeps in step with the
 * boss's published state; on a course, or with no boss up, it is null and nothing is drawn.
 *
 *   the bar        top centre, under the timer: the name, a pip per phase, how far through this
 *                  phase, and one line saying what to do next. In a chase it is the distance to
 *                  her instead, warming as the gap nears the most allowed.
 *   the name card  when a boss is met: the name and its title over a thin letterbox, for a little
 *                  over three seconds or until any key or click. It never holds the game.
 *
 * Quiet by design: a change eases once and settles; nothing blinks. With Reduce Motion on the card
 * and bar appear and go without moving.
 */
import { useEffect, useState } from 'react';
import { useUi, type BossUi } from '../../app/store';
import { useGame } from '../App';
import './bossbar.css';

/** How long the name card stays (seconds); the intro under it is shorter than four. */
export const CARD_SECONDS = 3.2;

function useCard(boss: BossUi | null) {
  const serial = boss?.intro ?? 0;
  const [shown, setShown] = useState(0);
  const [gone, setGone] = useState(0);
  useEffect(() => {
    if (!serial || serial === gone) return;
    setShown(serial);
    const skip = () => setGone(serial);
    const t = setTimeout(skip, CARD_SECONDS * 1000);
    // any key or click skips it (the game itself goes on regardless)
    const opts = { capture: true } as const;
    const k = window.setTimeout(() => {
      window.addEventListener('keydown', skip, opts);
      window.addEventListener('mousedown', skip, opts);
    }, 250);
    return () => {
      clearTimeout(t);
      clearTimeout(k);
      window.removeEventListener('keydown', skip, opts);
      window.removeEventListener('mousedown', skip, opts);
    };
  }, [serial, gone]);
  return shown !== 0 && shown === serial && gone !== serial;
}

export function BossBar() {
  const boss = useUi((s) => s.boss);
  const game = useGame();
  const card = useCard(boss);
  if (!boss) return null;
  const calm = game.settings.reduceMotion;
  const chase = boss.chase;
  const cls = 'boss-bar' + (calm ? ' calm' : '') + (boss.done ? ' done' : '') + ` boss-${boss.kind}`;
  return (
    <>
      <div
        className={cls}
        role="status"
        aria-label={`${boss.name}: phase ${boss.phase + 1} of ${boss.phases}`}
      >
        <div className="boss-head">
          <b className="boss-name">{boss.name}</b>
          {boss.phases > 1 && !chase && (
            <span className="boss-phases" aria-hidden>
              {Array.from({ length: boss.phases }, (_, i) => (
                <i key={i} className={i < boss.phase || boss.done ? 'past' : i === boss.phase ? 'now' : ''} />
              ))}
            </span>
          )}
        </div>
        {chase ? (
          <div
            className={'boss-meter chase' + (chase.gap >= chase.warn ? ' warn' : '')}
            role="meter"
            aria-label="Distance behind her"
            aria-valuemin={0}
            aria-valuemax={chase.max}
            aria-valuenow={chase.gap}
          >
            <i style={{ transform: `scaleX(${Math.min(1, chase.gap / chase.max)})` }} />
            <span className="mono-num">{chase.gap} m</span>
          </div>
        ) : (
          <div className="boss-meter" aria-hidden>
            <i style={{ transform: `scaleX(${boss.done ? 1 : boss.progress})` }} />
          </div>
        )}
        {!boss.done && boss.next && <div className="boss-next">{boss.next}</div>}
        {boss.done && <div className="boss-next">{boss.kind === 'sable' ? 'She has gone' : 'Stilled'}</div>}
      </div>
      {card && (
        <div className={'boss-card' + (calm ? ' calm' : '')} aria-live="polite">
          <i className="boss-letter top" aria-hidden />
          <i className="boss-letter bottom" aria-hidden />
          <div className="boss-card-text">
            <small>{boss.title}</small>
            <b>{boss.name}</b>
          </div>
        </div>
      )}
    </>
  );
}
