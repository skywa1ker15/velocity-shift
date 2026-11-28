/** Pause menu and the end-of-run results screen. */
import { useCallback, useEffect, useState } from 'react';
import { useUi } from '../app/store';
import { formatTime } from '../core/math';
import { getEnv } from '../environment/presets';
import { keyLabel } from '../input/bindings';
import { levelById } from '../levels/registry';
import { isUnlocked, MEDAL_LABELS, nextTarget } from '../progression/Progression';
import { GRADES } from '../progression/Rating';
import { Btn, useGame, useMenuNav } from './App';
import { Stat } from './menus';
import { Arrow, MedalIcon } from './parts';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export function Pause() {
  const game = useGame();
  const set = useUi((s) => s.set);
  const lockHint = useUi((s) => s.lockHint);
  const [confirm, setConfirm] = useState(false);
  const resume = useCallback(() => void game.begin(), [game]);
  const ref = useMenuNav(resume);
  const meta = game.meta;
  return (
    <div className="screen dim pause">
      <div className="panel narrow" ref={ref}>
        <header>
          <span className="kicker">{meta?.name}</span>
          <h2>Paused</h2>
          <p className="uni-line">
            <b>{game.multiverse.here.name}</b>
            {game.multiverse.plan && <span> · run seed {game.multiverse.plan.seed}</span>}
          </p>
        </header>
        <nav>
          <Btn className="primary" data-autofocus onClick={resume}>
            Resume
          </Btn>
          <Btn
            onClick={() => {
              game.restartCheckpoint();
              resume();
            }}
          >
            Restart Checkpoint
          </Btn>
          <Btn onClick={() => game.restartLevel()}>Restart Level</Btn>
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
              <Btn onClick={() => setConfirm(false)}>Stay</Btn>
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
  const ev = r.mode === 'evolve' ? r.evolve : undefined;
  const evBest = ev ? (ev.isRecord ? r.time : (ev.previousBest ?? r.time)) : 0;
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
            {ev ? (
              <>
                {ev.isRecord ? (
                  <div className="record">
                    {ev.previousBest === null ? 'FIRST EVOLVE CLEAR' : 'NEW EVOLVE RECORD'}
                  </div>
                ) : (
                  <div className="vs">
                    <Delta a={r.time} b={ev.previousBest} /> <span>vs Evolve best</span>
                  </div>
                )}
                <div className="pb-line">
                  <span>
                    Evolve best <b className="mono-num">{formatTime(evBest)}</b>
                  </span>
                  {r.previousBest !== null && (
                    <span>
                      Pure best <b className="mono-num">{formatTime(r.previousBest)}</b>
                    </span>
                  )}
                </div>
              </>
            ) : r.isRecord ? (
              <div className="record">{r.previousBest === null ? 'FIRST CLEAR' : 'NEW RECORD'}</div>
            ) : (
              <div className="vs">
                <Delta a={r.time} b={r.previousBest} /> <span>vs best</span>
              </div>
            )}
            {!ev && (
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
            )}
          </div>
          {ev ? (
            <div className={'res-medal evolve' + (stage >= 1 ? ' show' : '')}>
              <div className="badge evo">
                <i aria-hidden className={'evo-stage s' + ev.stage}>
                  {ev.stage}
                </i>
                <div>
                  <strong>Evolve run · stage {ev.stage}</strong>
                  <span className="quiet">Medals and ghosts come from Pure runs</span>
                </div>
              </div>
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
          ) : (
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
                    <li
                      key={k}
                      className={'m' + tier + (got ? ' got' : '') + (r.medal === tier ? ' now' : '')}
                    >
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
          )}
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
                {r.mode === 'evolve' && <div className="quiet">Evolve run (not ranked)</div>}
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
              {ev && <Stat label="Pickups" value={String(ev.pickups)} />}
              {ev && <Stat label="Peak Flow" value={'tier ' + ev.peakTier} />}
              {ev && <Stat label="Longest chain" value={String(ev.peakStreak ?? 0)} />}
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
          <Btn className="primary" data-autofocus={nextOpen ? undefined : true} onClick={retry}>
            Retry <kbd>{keyLabel(game.save.data.bindings.restart[0])}</kbd>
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
              {nextOpen && <kbd>N</kbd>}
            </Btn>
          )}
          <Btn onClick={toLevels}>
            Level Select <kbd>L</kbd>
          </Btn>
          <Btn className="ghost" onClick={menu}>
            Main Menu <kbd>Esc</kbd>
          </Btn>
        </footer>
      </div>
    </div>
  );
}
