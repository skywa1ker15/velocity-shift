/** Run missions wherever they show: the ready card, the pause screen, a HUD line and the end screen. */
import { useEffect, useRef, useState } from 'react';
import { useUi } from '../app/store';
import type { CosmeticDef, RunRewards } from '../progression/Progression';
import type { MissionRow } from '../progression/missions';
import { Btn, useGame } from './App';
import { LookArt } from './Looks';

const count = (n: number) => n.toLocaleString('en-GB');
const Figure = ({ r }: { r: MissionRow }) =>
  r.done ? (
    <em className="done">Done</em>
  ) : (
    <em className="mono-num">{r.part > 0 && r.target > 1 ? `${count(r.now)} / ${count(r.target)}` : ''}</em>
  );

/** The three open missions, each with how far it is. `swap`: offer today's swap. */
export function MissionList({ rows, swap }: { rows: MissionRow[]; swap?: boolean }) {
  const game = useGame();
  return (
    <ul className="missions" aria-label="Missions">
      {rows.map((r) => (
        <li key={r.id} className={r.done ? 'done' : ''} data-mission={r.id}>
          <span>{r.text}</span>
          <Figure r={r} />
          {swap && (
            <Btn
              className="swap"
              aria-label={`Swap: ${r.text}`}
              title="Swap for another (one a day)"
              onClick={() => game.swapMission(r.id)}
            >
              Swap
            </Btn>
          )}
          <i aria-hidden>
            <b style={{ width: r.part * 100 + '%' }} />
          </i>
        </li>
      ))}
    </ul>
  );
}

/** The missions of the run under way (the ready card, the pause screen). */
export function OpenMissions({ swap }: { swap?: boolean }) {
  const game = useGame();
  useUi((s) => s.saveRev);
  const can = !!swap && game.canSwapMission;
  return (
    <section className="open-missions">
      <h3>Missions</h3>
      {swap && <small>{can ? 'You can swap one a day.' : 'Swapped for today.'}</small>}
      <MissionList rows={game.missionRows()} swap={can} />
    </section>
  );
}

/**
 * In play: one quiet line when a mission comes a step nearer or is done. It keeps its place when empty.
 * While a door is being chosen it waits: what was done is shown after it, a mere step is let go.
 */
export function MissionLine() {
  const news = useUi((s) => s.missionNews);
  const [shown, setShown] = useState(news);
  const [on, setOn] = useState(false);
  const hold = useUi((s) => !!s.endless?.doors);
  const held = useRef<typeof news>(null);
  const seen = useRef(news);
  const doneUntil = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const fresh = news !== seen.current ? news : null;
    seen.current = news;
    if (hold) {
      if (fresh?.done) held.current = fresh;
      clearTimeout(timer.current);
      setOn(false);
      return;
    }
    const next = held.current ?? fresh;
    held.current = null;
    // a mere step of another mission does not push aside one that is shown as done
    if (!next || (!next.done && performance.now() < doneUntil.current)) return;
    const ms = next.done ? 3400 : 2400;
    if (next.done) doneUntil.current = performance.now() + ms;
    clearTimeout(timer.current);
    setShown(next);
    setOn(true);
    timer.current = setTimeout(() => setOn(false), ms);
  }, [news, hold]);
  return (
    <div className={'mission-line' + (on && shown ? ' on' : '') + (shown?.done ? ' done' : '')} role="status">
      {shown ? (
        <>
          <span>{shown.done ? 'Mission done' : 'Mission'}</span>
          <b>
            {shown.text}
            {!shown.done && (
              <em className="mono-num">
                {' '}
                {count(shown.now)}/{count(shown.target)}
              </em>
            )}
          </b>
        </>
      ) : null}
    </div>
  );
}

const Unlock = ({ c }: { c: CosmeticDef }) => (
  <span className="unlock" data-unlock={c.id}>
    <LookArt c={c} />
    <span>
      Unlocked <b>{c.name}</b>
    </span>
  </span>
);

/** What the run did for its missions, the rank, and anything new to wear (the end screen). */
export function RunMissions({ r }: { r: RunRewards }) {
  const left = r.rankNext - r.finished;
  return (
    <section className="run-missions" data-endless="missions">
      <MissionList rows={r.rows} />
      <div className={'run-rank' + (r.rankUp ? ' up' : '')}>
        <span className="rank">
          Rank <b className="mono-num">{r.rank}</b>
          <i aria-hidden>
            <b style={{ width: ((r.finished - r.rankFrom) / (r.rankNext - r.rankFrom)) * 100 + '%' }} />
          </i>
        </span>
        {r.unlocks.length > 0 ? (
          r.unlocks.slice(0, 2).map((c) => <Unlock key={c.category + c.id} c={c} />)
        ) : (
          <span className="next">
            {left} more {left > 1 ? 'missions' : 'mission'} to rank {r.rank + 1}
            {r.next && r.next.rank === r.rank + 1 && (
              <>
                {' '}
                and <b>{r.next.name}</b>
              </>
            )}
          </span>
        )}
      </div>
    </section>
  );
}
