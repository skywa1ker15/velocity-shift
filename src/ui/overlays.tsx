/** Pause menu and the end-of-run results screen. */
import { RUN_NAMES } from './menus';
import { useCallback, useEffect, useState } from 'react';
import { useUi } from '../app/store';
import { formatTime } from '../core/math';
import { causeText, causeTip, tallyFalls } from '../endless/causes';
import { getEnv } from '../environment/presets';
import { levelById } from '../levels/registry';
import { isUnlocked, MEDAL_LABELS, nextTarget } from '../progression/Progression';
import { GRADES } from '../progression/Rating';
import { Btn, useGame, useMenuNav } from './App';
import { Key, usePad } from './keys';
import { Stat } from './menus';
import { OpenMissions, RunMissions } from './Missions';
import { Arrow, MedalIcon } from './parts';
import { lookName, RunStrip } from './RunStrip';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export function Pause() {
  const game = useGame();
  const set = useUi((s) => s.set);
  const lockHint = useUi((s) => s.lockHint);
  const lost = useUi((s) => s.pad.lost);
  const [confirm, setConfirm] = useState(false);
  const resume = useCallback(() => void game.begin(), [game]);
  const ref = useMenuNav(resume);
  const meta = game.meta;
  const endless = useUi((s) => s.endless);
  return (
    <div className="screen dim pause">
      <div className="panel narrow" ref={ref}>
        <header>
          <span className="kicker">{endless ? `Endless Run · sector ${endless.sector}` : meta?.name}</span>
          <h2>Paused</h2>
          {lost && (
            <p className="pad-lost" role="status">
              The gamepad was unplugged. Plug it back in, or carry on with the keyboard and mouse.
            </p>
          )}
          <p className="uni-line">
            <b>{game.multiverse.here.name}</b>
            {game.multiverse.plan && !endless && <span> · run seed {game.multiverse.plan.seed}</span>}
          </p>
        </header>
        {endless && <OpenMissions />}
        <nav>
          <Btn className="primary" data-autofocus onClick={resume}>
            Resume
          </Btn>
          {!endless && (
            <Btn
              onClick={() => {
                game.restartCheckpoint();
                resume();
              }}
            >
              Restart Checkpoint
            </Btn>
          )}
          <Btn onClick={() => game.restartLevel()}>{endless ? 'New Run' : 'Restart Level'}</Btn>
          <Btn onClick={() => set({ overlay: 'settings' })}>Settings</Btn>
          <Btn onClick={() => set({ overlay: 'controls' })}>Controls</Btn>
          {!confirm ? (
            <Btn onClick={() => setConfirm(true)}>Return to Main Menu</Btn>
          ) : (
            <div className="confirm">
              <span>Leave this run?</span>
              <Btn className="danger" onClick={() => game.quitToMenu()}>
                Yes, leave
              </Btn>
              <Btn data-cancel onClick={() => setConfirm(false)}>
                Stay
              </Btn>
            </div>
          )}
        </nav>
        {lockHint && (
          <p className="fine warn">
            The browser needs a moment before it can capture the mouse again — click Resume once more.
          </p>
        )}
      </div>
    </div>
  );
}

/** +/- seconds against a reference time, coloured good (ahead) / bad (behind). */
function Delta({ a, b }: { a: number; b: number | null | undefined }) {
  if (b === null || b === undefined) return null;
  const d = a - b;
  return (
    <span className={'delta mono-num ' + (d <= 0 ? 'ahead' : 'behind')}>
      {d <= 0 ? '−' : '+'}
      {Math.abs(d).toFixed(2)}
    </span>
  );
}

const TIER_KEYS = ['bronze', 'silver', 'gold', 'platinum'] as const;

const metres = (n: number) => n.toLocaleString('en-GB') + ' m';
/** A distance against another: "120 m past your ghost". */
const against = (d: number, other: number, what: string) =>
  d === other
    ? `Level with ${what}`
    : d > other
      ? `${metres(d - other)} past ${what}`
      : `${metres(other - d)} short of ${what}`;

/** An endless run is over: how far it went, against the best, and the story of how. */
export function EndlessResults() {
  const game = useGame();
  const r = useUi((s) => s.endlessResult);
  const menu = useCallback(() => game.quitToMenu(), [game]);
  const ref = useMenuNav(menu, true, true);
  if (!r) return null;
  const last = r.story.sectors[r.story.sectors.length - 1];
  const cause = r.causes[r.causes.length - 1];
  const tip = causeTip(cause);
  const toGate = Math.round(last.length - last.ran);
  // (the ghost of a race is nearly always the best run: then one line says both)
  const ghostIsBest = r.kind === 'race' && r.rival === r.best;
  return (
    <div className="screen dim endless-results">
      <div className="panel run-card" ref={ref}>
        <header>
          <div className="run-far">
            <span className="kicker">
              {RUN_NAMES[r.kind]} · sector {r.sector}
            </span>
            <h2 className="mono-num" data-endless="result">
              {r.distance.toLocaleString('en-GB')}
              <small> m</small>
            </h2>
            <div className="run-vs">
              {r.record && <p className="record">{r.was > 0 ? 'New best' : 'First run'}</p>}
              {r.record && r.was > 0 && (
                <p className="vs">{metres(r.distance - r.was)} further than before</p>
              )}
              {!r.record && r.best > 0 && !ghostIsBest && (
                <p className="vs">
                  {against(r.distance, r.best, 'your best')} ({metres(r.best)})
                </p>
              )}
              {r.kind === 'race' && r.rival > 0 && (
                <p className="vs" data-endless="ghost">
                  {against(r.distance, r.rival, 'your ghost')} ({metres(r.rival)})
                </p>
              )}
              {r.kind === 'daily' && (
                <p className="vs" data-endless="day">
                  {r.dayRecord
                    ? 'Your best today. It is the ghost to beat next time.'
                    : `${against(r.distance, r.dayBest, 'today’s best')} (${metres(r.dayBest)})`}
                </p>
              )}
            </div>
          </div>
          {cause && (
            <div className="run-end">
              <strong>{causeText(cause)}</strong>
              <span>
                Sector {last.n}, {lookName(last.look)}
                {toGate > 0 && <> · {metres(toGate)} from its gate</>}
              </span>
              {tip && <p>{tip}</p>}
            </div>
          )}
        </header>
        <RunStrip story={r.story} best={r.bestMoment?.distance ?? null} />
        <div className="run-facts">
          {r.story.falls.length > 0 && (
            <div className="run-lives">
              <span>What cost each life</span>
              <ul>
                {tallyFalls(r.story.falls).map((t) => (
                  <li key={t.text}>
                    <b>
                      {t.text}
                      {t.count > 1 && ` ×${t.count}`}
                    </b>{' '}
                    {t.sectors.length > 1 ? 'sectors' : 'sector'} {t.sectors.join(', ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(r.style > 0 || r.bestMoment) && (
            <div className="run-style">
              {r.style > 0 && (
                <div>
                  <span>Style</span>
                  <strong className="mono-num" data-endless="style">
                    {r.style.toLocaleString('en-GB')}
                  </strong>
                  {r.styleRecord ? (
                    <em className="new">Best yet</em>
                  ) : (
                    r.bestStyle > 0 && <em>Best {r.bestStyle.toLocaleString('en-GB')}</em>
                  )}
                </div>
              )}
              {r.bestMoment && (
                <div>
                  <span>Best moment</span>
                  <strong data-endless="moment">{r.bestMoment.label}</strong>
                  <em>
                    +{r.bestMoment.points.toLocaleString('en-GB')} · sector {r.bestMoment.sector}
                  </em>
                </div>
              )}
            </div>
          )}
          <div className="stats-grid">
            <Stat label="Time" value={formatTime(r.seconds)} />
            <Stat label="Pace" value={(r.seconds > 0 ? r.distance / r.seconds : 0).toFixed(1) + ' m/s'} />
            <Stat label="Falls" value={String(r.falls)} />
          </div>
        </div>
        <RunMissions r={r.missions} />
        <nav>
          <Btn className="primary" data-autofocus onClick={() => game.runAgain(r.kind)}>
            Run Again
          </Btn>
          {r.kind === 'run' && game.canRace && (
            <Btn onClick={() => void game.startRace()}>Race Your Ghost</Btn>
          )}
          <Btn onClick={menu}>Main Menu</Btn>
        </nav>
      </div>
    </div>
  );
}

export function Results() {
  const game = useGame();
  const r = useUi((s) => s.results);
  const retry = useCallback(() => game.restartLevel(), [game]);
  const menu = useCallback(() => game.quitToMenu(), [game]);
  const toLevels = useCallback(() => {
    game.quitToMenu();
    useUi.getState().set({ screen: 'levels' });
  }, [game]);
  const nextId = r?.nextLevelId ?? null;
  const canNext = !!nextId && isUnlocked(game.save.data, nextId);
  const next = useCallback(() => {
    if (nextId && canNext) void game.loadLevel(nextId);
  }, [game, nextId, canNext]);
  const ref = useMenuNav(menu, true, true);
  const pad = usePad();
  const [stage, setStage] = useState(0);

  // staged reveal: time → medal → details. Any key skips straight to the end.
  useEffect(() => {
    const t1 = setTimeout(() => setStage((s) => Math.max(s, 1)), 450);
    const t2 = setTimeout(() => setStage((s) => Math.max(s, 2)), 1000);
    const skip = () => setStage(2);
    window.addEventListener('keydown', skip);
    window.addEventListener('mousedown', skip);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('keydown', skip);
      window.removeEventListener('mousedown', skip);
    };
  }, []);
  // R retries instantly
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (game.save.data.bindings.restart.includes(e.code)) retry();
      else if (e.code === 'KeyN') next();
      else if (e.code === 'KeyL') toLevels();
      else if (e.code === 'KeyM') menu();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [game, retry, next, toLevels, menu]);

  if (!r) return null;
  const entry = levelById(r.levelId)!;
  const m = entry.meta;
  const st = r.stats;
  const best = r.isRecord ? r.time : (r.previousBest ?? r.time);
  const top = Math.max(r.medal, r.previousMedal);
  const target = nextTarget(top, m.medals);
  const nextOpen = r.nextLevelId && isUnlocked(game.save.data, r.nextLevelId);
  const nextName = r.nextLevelId ? levelById(r.nextLevelId)?.meta.name : null;
  const avg = st.speedSum / Math.max(1, st.ticks);
  const splits = r.splits
    .map((t, i) => ({ t, i }))
    .filter((x): x is { t: number; i: number } => x.t !== undefined && x.t !== null);
  const fresh = r.newAchievements.length + r.newCosmetics.length;
  const medalNew = r.medal > r.previousMedal;
  const shiftHidden = top < 3;
  const ev = r.evolve;
  return (
    <div className="screen dim results" style={{ ['--lv' as any]: hex(getEnv(m.env).palette.accent) }}>
      <div className="res-card" ref={ref}>
        <header className="res-head">
          <div className="res-id">
            <span className="kicker">
              {m.subtitle} · {m.name}
            </span>
            <h2>Complete</h2>
          </div>
          <div className="res-time">
            <div className="big-time mono-num">{formatTime(r.time)}</div>
            {r.isRecord ? (
              <div className="record">{r.previousBest === null ? 'FIRST CLEAR' : 'NEW RECORD'}</div>
            ) : (
              <div className="vs">
                <Delta a={r.time} b={r.previousBest} /> <span>vs best</span>
              </div>
            )}
            <div className="pb-line">
              {r.isRecord && r.previousBest !== null && (
                <span>
                  Previous best <b className="mono-num">{formatTime(r.previousBest)}</b>
                </span>
              )}
              <span>
                Personal best <b className="mono-num">{formatTime(best)}</b>
              </span>
            </div>
          </div>
          <div className={'res-medal' + (stage >= 1 ? ' show' : '')}>
            <div className={'badge m' + r.medal}>
              <MedalIcon tier={r.medal} />
              <div>
                <strong>{r.medal ? MEDAL_LABELS[r.medal] + ' medal' : 'No medal yet'}</strong>
                {medalNew && <em>New</em>}
              </div>
            </div>
            <ol className="ladder" aria-label="Medal times">
              {TIER_KEYS.map((k, i) => {
                const tier = i + 1;
                const got = top >= tier;
                const hide = tier === 4 && shiftHidden;
                return (
                  <li key={k} className={'m' + tier + (got ? ' got' : '') + (r.medal === tier ? ' now' : '')}>
                    <MedalIcon tier={got ? tier : 0} />
                    <span>{MEDAL_LABELS[tier]}</span>
                    <b className="mono-num">{hide ? '??:??.???' : formatTime(m.medals[k])}</b>
                  </li>
                );
              })}
            </ol>
            {target && (target.tier < 4 || top >= 3) && (
              <p className="next-medal">
                Next: <b>{MEDAL_LABELS[target.tier]}</b> at{' '}
                <span className="mono-num">{formatTime(target.time)}</span>
                {r.time > target.time && (
                  <span className="mono-num behind"> · {(r.time - target.time).toFixed(2)} s off</span>
                )}
              </p>
            )}
          </div>
        </header>

        <div className={'res-body' + (stage >= 2 ? ' show' : '')}>
          <section className="rating">
            <h3>Rating</h3>
            <div className="grade-row">
              <span className={'grade g' + r.rating.grade} aria-label={'Grade ' + GRADES[r.rating.grade]}>
                {GRADES[r.rating.grade]}
              </span>
              <div>
                <b className="mono-num">{r.rating.score}</b>
                <span className="quiet"> / 1000</span>
                {r.isBestScore && <em> new best</em>}
              </div>
            </div>
            <ul className="parts">
              {r.rating.parts.map((p) => (
                <li key={p.id}>
                  <span>{p.label}</span>
                  <i aria-hidden>
                    <b style={{ width: Math.round(p.value * 100) + '%' }} />
                  </i>
                  <span className="mono-num">{Math.round(p.value * p.weight)}</span>
                </li>
              ))}
            </ul>
            {r.rating.tips.length > 0 ? (
              <ul className="tips">
                {r.rating.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            ) : (
              <p className="tips">Nothing left to fix. That is a flawless run.</p>
            )}
            <p className="quiet">
              Blade: {st.cutPoints} pts · best combo {st.bestCombo} · {st.airCuts} air · {st.wallCuts} wall
            </p>
          </section>
          <section>
            <h3>Movement</h3>
            <div className="stats-grid">
              <Stat label="Top speed" value={st.topSpeed.toFixed(1) + ' m/s'} />
              <Stat label="Average speed" value={avg.toFixed(1) + ' m/s'} />
              <Stat label="Distance" value={Math.round(st.distance) + ' m'} />
              <Stat label="Airborne" value={st.airTime.toFixed(1) + ' s'} />
              <Stat label="Dashes" value={String(st.dashes)} />
              <Stat label="Wall-runs" value={`${st.wallRuns} · ${st.wallTime.toFixed(1)} s`} />
              <Stat label="Slides" value={`${st.slides} · ${Math.round(st.slideDistance)} m`} />
              <Stat label="Double jumps" value={String(st.doubleJumps)} />
              <Stat label="Sword cuts" value={`${st.cuts ?? 0} · ${st.slashes ?? 0} swings`} />
              <Stat label="Deaths" value={String(st.deaths)} />
              <Stat label="Pickups" value={String(ev.pickups)} />
              <Stat label="Peak Flow" value={'tier ' + ev.peakTier} />
              <Stat label="Longest chain" value={String(ev.peakStreak ?? 0)} />
            </div>
          </section>
          <section>
            <h3>Objectives</h3>
            <ul className="objectives">
              {r.objectives.map((o) => (
                <li key={o.label} className={o.done ? 'done' : o.ever ? 'ever' : ''}>
                  {o.label}
                  {o.newly && <em> new</em>}
                </li>
              ))}
              <li className={r.collectiblesOwned >= r.collectiblesTotal ? 'done' : ''}>
                Shards {r.collectiblesOwned} / {r.collectiblesTotal}
              </li>
            </ul>
            <div className="evo-build" aria-label="What the run became">
              <h3>
                Build <span className="quiet">· stage {ev.stage}</span>
              </h3>
              <ul className="evo-sum">
                {ev.abilities.length ? (
                  ev.abilities.map((a) => (
                    <li key={a.name}>
                      {a.name} <b className="mono-num">{a.level}</b>
                      <span>/{a.max}</span>
                    </li>
                  ))
                ) : (
                  <li>No abilities this run</li>
                )}
              </ul>
              {ev.synergies.length > 0 && <p className="evo-syn">Synergies: {ev.synergies.join(' · ')}</p>}
            </div>
            {fresh > 0 && (
              <div className="fresh">
                <h3>New this run</h3>
                {r.newAchievements.map((a) => (
                  <div key={a.id} className="fresh-item ach">
                    <i aria-hidden>★</i>
                    <div>
                      <strong>{a.name}</strong>
                      <span>{a.desc}</span>
                    </div>
                  </div>
                ))}
                {r.newCosmetics.map((c) => (
                  <div key={c.id} className="fresh-item cos">
                    <i aria-hidden>◆</i>
                    <div>
                      <strong>Unlocked: {c.name}</strong>
                      <span>{c.how}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="splits-sec">
            <h3>
              Splits <span className="quiet">· {splits.length} checkpoints</span>
            </h3>
            <ol className="split-chips">
              {splits.map(({ t, i }) => (
                <li key={i}>
                  <span>CP {i}</span>
                  <b className="mono-num">{formatTime(t)}</b>
                  <Delta a={t} b={r.bestSplits[i]} />
                </li>
              ))}
              <li className="total">
                <span>Finish</span>
                <b className="mono-num">{formatTime(r.time)}</b>
                <Delta a={r.time} b={r.previousBest} />
              </li>
            </ol>
          </section>
        </div>

        <footer className="res-foot">
          <Btn
            className="primary"
            data-autofocus={nextOpen ? undefined : true}
            data-pad="restart"
            onClick={retry}
          >
            Retry <Key a="restart" />
          </Btn>
          {r.nextLevelId && (
            <Btn
              className={nextOpen ? 'next' : ''}
              disabled={!nextOpen}
              data-autofocus={nextOpen ? true : undefined}
              onClick={next}
            >
              Next · {nextName}
              <Arrow />
              {nextOpen && !pad && <kbd>N</kbd>}
            </Btn>
          )}
          <Btn onClick={toLevels}>Level Select {!pad && <kbd>L</kbd>}</Btn>
          <Btn className="ghost" onClick={menu}>
            Main Menu {!pad && <kbd>Esc</kbd>}
          </Btn>
        </footer>
      </div>
    </div>
  );
}
