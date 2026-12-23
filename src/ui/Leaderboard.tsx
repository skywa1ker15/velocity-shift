/** The leaderboards: today's daily run, this week, all time, and the route of the last run. */
import { useCallback, useEffect, useState } from 'react';
import { useUi } from '../app/store';
import { dailySeed, dayKey } from '../endless/EndlessRun';
import { ROUTE_GEN } from '../endless/sector';
import type { Board, BoardRow } from '../online/contract';
import { online } from '../online/online';
import { streakOn, streakText } from '../online/streak';
import { useNet } from '../online/watch';
import { Btn, Panel, useGame } from './App';

type Tab = 'day' | 'week' | 'all' | 'route';
const TABS: Record<Tab, string> = { day: 'Today', week: 'This week', all: 'All time', route: 'Last route' };
const ABOUT: Record<Tab, string> = {
  day: 'Today’s daily run: the same route for everyone, a new one each day (UTC).',
  week: 'The furthest endless run of each runner since Monday (UTC).',
  all: 'The furthest endless run of each runner.',
  route: 'Everyone who has run the route you ran last.',
};
const EMPTY: Record<Tab, string> = {
  day: 'No runs yet today. Be the first.',
  week: 'No runs yet this week. Be the first.',
  all: 'No runs yet. Be the first.',
  route: 'No runs on this route yet.',
};
const num = (n: number) => n.toLocaleString('en-GB');

export function Leaderboard() {
  const game = useGame();
  const set = useUi((s) => s.set);
  const last = useNet((s) => s.route);
  const back = useCallback(() => set({ screen: 'menu' }), [set]);
  const [tab, setTab] = useState<Tab>('day');
  const [name, setName] = useState(online.runnerName);
  const [ask, setAsk] = useState(0);
  /** What came back, for which question: 'none' if nobody answered. */
  const [got, setGot] = useState<{ for: string; board: Board | 'none' } | null>(null);
  const question = `${tab}.${ask}`;
  useEffect(() => {
    let live = true;
    const day = dayKey();
    const board =
      tab === 'day'
        ? online.board({ gen: ROUTE_GEN, seed: dailySeed(day), day })
        : tab === 'route'
          ? online.board(last!)
          : online.best(tab);
    void board.then((b) => live && setGot({ for: question, board: b ?? 'none' }));
    return () => {
      live = false;
    };
  }, [question, tab, last]);
  const board = got?.for === question ? got.board : null;
  const days = streakOn(game.save.data.streak, dayKey());
  const run = () => void (tab === 'day' ? game.startDaily() : game.startEndless());

  return (
    <Panel title="Leaderboard" wide onBack={back}>
      <div className="tabs">
        {(['day', 'week', 'all', ...(last && !last.day ? ['route'] : [])] as Tab[]).map((t) => (
          <Btn key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)} data-board={t}>
            {TABS[t]}
          </Btn>
        ))}
      </div>
      <div className="board-name">
        <span>
          You run as <b data-board="name">{name}</b>
        </span>
        <Btn onClick={() => setName(online.newName())} data-action="new-name">
          New name
        </Btn>
      </div>
      <p className="board-about">
        {ABOUT[tab]}
        {tab === 'day' && days > 0 && (
          <> You are on {streakText(days)} in a row. One missed day a week does not end it.</>
        )}
      </p>
      <div className="board" data-state={!board ? 'wait' : board === 'none' ? 'none' : 'here'}>
        {!board && <p className="board-say">Asking…</p>}
        {board === 'none' && (
          <div className="board-say">
            <p>The leaderboard cannot be reached right now. Your own records are kept in this browser.</p>
            <Btn onClick={() => setAsk((n) => n + 1)}>Try again</Btn>
          </div>
        )}
        {board &&
          board !== 'none' &&
          (board.rows.length ? (
            <Rows board={board} name={name} />
          ) : (
            <p className="board-say">{EMPTY[tab]}</p>
          ))}
        {board && board !== 'none' && !board.you && tab !== 'route' && (
          <Btn className="primary" onClick={run}>
            {tab === 'day' ? 'Start today’s run' : 'Start a run'}
          </Btn>
        )}
      </div>
    </Panel>
  );
}

function Rows({ board, name }: { board: Board; name: string }) {
  const { rows, you, total } = board;
  const far = you && !rows.some((r) => r.you) ? you : null;
  const line = (r: BoardRow) => (
    <tr key={r.rank} className={r.you ? 'you' : ''} data-rank={r.rank}>
      <td className="mono-num">{num(r.rank)}</td>
      <th scope="row">
        {r.you ? name : r.name}
        {r.you && <em>You</em>}
      </th>
      <td className="mono-num">{num(r.distance)} m</td>
      <td className="mono-num style">{num(r.style)}</td>
    </tr>
  );
  return (
    <>
      <table>
        <thead>
          <tr>
            <th scope="col" aria-label="Place">
              #
            </th>
            <th scope="col">Runner</th>
            <th scope="col">Distance</th>
            <th scope="col" className="style">
              Style
            </th>
          </tr>
        </thead>
        <tbody>{rows.map(line)}</tbody>
        {far && <tbody className="far">{line(far)}</tbody>}
      </table>
      <p className="board-total">
        {num(total)} {total === 1 ? 'runner' : 'runners'}
      </p>
    </>
  );
}
