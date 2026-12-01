/**
 * The results screen for a campaign level (docs/campaign/05, "End-of-level results"), drawn from
 * the LevelOutcome that campaign/rewards.completeLevel returns. Nothing is worked out here: the
 * rank, the Credits and the unlocks are shown as they come.
 *
 * In order: level and chapter; time against par and best; the rank with its five parts as bars
 * and one tip; enemies and objects; the Keystone shard (found, already held, or missed with its
 * hint); optional objectives and secrets; Credits itemised, counting up to the new balance; what
 * the run unlocked; then Next level, Replay, Chapter and Shop.
 *
 * The reveal plays once, off a single clock, and any key or click finishes it at once. The buttons
 * work from the first moment. With Reduce Motion on, nothing animates.
 *
 * The existing course results screen (overlays.tsx) is separate and unchanged.
 */
import { useCallback, useEffect, useState } from 'react';
import { useUi } from '../../app/store';
import type { ChapterId } from '../../campaign/contract';
import { campaignLevel, chapterMeta } from '../../campaign/levels';
import type { LevelOutcome } from '../../campaign/rewards';
import { weaponAssembly } from '../../campaign/progress';
import { RANK_AT } from '../../campaign/scoring';
import { weaponMeta } from '../../campaign/weapons';
import { keyLabel } from '../../input/bindings';
import { Btn, useGame } from '../App';
import { Arrow } from '../parts';
import './campaign.css';
import './progression.css';
import { STONE_MS, StoneReveal } from './StoneReveal';
import { Medal } from './Achievements';
import { chapterStyle } from './ChapterSelect';
import { campaignBuilt, campaignData, leaveToChapter, startCampaignLevel } from './connect';
import {
  CheckIcon,
  clock,
  CreditIcon,
  levelCode,
  num,
  PlanIcon,
  RankPlate,
  ShardIcon,
  useSpatialNav,
  useStill,
  WeaponGlyph,
} from './parts';

/** When each part of the reveal starts, in milliseconds from the screen opening. */
const AT = { rank: 350, bars: 650, run: 1150, credits: 1700, line: 240, count: 420, balance: 800 };
const ease = (k: number) => 1 - (1 - k) * (1 - k) * (1 - k);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

const DIFFICULTY_NAME = { story: 'Story', standard: 'Standard', hard: 'Hard' } as const;

/** One clock for the whole reveal: milliseconds since the screen opened, Infinity once finished or skipped. */
function useReveal(length: number, still: boolean): number {
  const [t, setT] = useState(still ? Infinity : 0);
  useEffect(() => {
    if (still) {
      setT(Infinity);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const dt = now - t0;
      if (dt >= length) {
        setT(Infinity);
        return;
      }
      setT((cur) => (cur === Infinity ? cur : dt));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const skip = () => {
      cancelAnimationFrame(raf);
      setT(Infinity);
    };
    window.addEventListener('keydown', skip);
    window.addEventListener('mousedown', skip);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', skip);
      window.removeEventListener('mousedown', skip);
    };
  }, [length, still]);
  return t;
}

function Unlocks({ o }: { o: LevelOutcome }) {
  const built = campaignBuilt();
  const u = o.unlocked;
  // story: the Keystone as it stands now (its assembly may have played since the run ended)
  const game = useGame();
  useUi((s) => s.saveRev);
  const keystone = weaponAssembly(campaignData(game), o.level.chapter);
  const rows: {
    key: string;
    kind: string;
    icon: 'arrow' | 'check' | 'plan' | 'weapon' | 'shard';
    title: string;
    text: string;
  }[] = [];
  const next = o.next ? campaignLevel(o.next.id) : undefined;
  if (u.chapterComplete) {
    const c = chapterMeta(u.chapterComplete);
    rows.push({ key: 'ch', kind: 'chapter', icon: 'check', title: `Chapter ${c.id} complete`, text: c.name });
  }
  if (u.chapterOpened) {
    const c = chapterMeta(u.chapterOpened);
    const here = o.next?.state !== 'unbuilt';
    rows.push({
      key: 'open',
      kind: here ? 'chapter' : 'later',
      icon: here ? 'arrow' : 'plan',
      title: here ? `Chapter ${c.id} opened` : `Chapter ${c.id} is not out yet`,
      text: here ? `${c.name} · ${c.place}` : `${c.name} arrives in a later update.`,
    });
  } else if (u.level && next) {
    const here = built(next.id);
    rows.push({
      key: 'next',
      kind: here ? 'level' : 'later',
      icon: here ? 'arrow' : 'plan',
      title: here ? 'Next level open' : 'Next level is not out yet',
      text: `${levelCode(next.id)} · ${next.name}`,
    });
  }
  if (u.weapon) {
    const w = weaponMeta(u.weapon);
    const assembled = keystone.weapon === u.weapon && keystone.state === 'assembled';
    rows.push({
      key: 'w',
      kind: 'weapon',
      icon: 'weapon',
      title: assembled ? `${w.name} assembled` : `${w.name}: ready to assemble`,
      text: assembled
        ? `All five shards held. ${w.form}, in your hands.`
        : `All five shards held. ${w.form}.`,
    });
  }
  // story: while the chapter's final level is done and shards are missing, every result in that
  // chapter says where they are, not only the run that finished the final level
  const waiting = u.weaponWaiting ?? (!u.weapon && keystone.state === 'waiting' ? keystone : null);
  if (waiting) {
    const w = weaponMeta(waiting.weapon);
    const where = waiting.missing.map(levelCode).join(', ');
    rows.push({
      key: 'ww',
      kind: 'waiting',
      icon: 'shard',
      title: `${w.name} waits for its shards`,
      text: `Keystone ${keystone.shards} of 10. Still missing in ${where}.`,
    });
  }
  if (u.allShards)
    rows.push({
      key: 'all',
      kind: 'weapon',
      icon: 'shard',
      title: 'All sixty Keystone shards',
      text: 'The full weave.',
    });
  if (u.campaignComplete)
    rows.push({
      key: 'end',
      kind: 'chapter',
      icon: 'check',
      title: 'The campaign is complete',
      text: 'Every level stays open to replay.',
    });
  if (!rows.length) return <p className="cr-none">Nothing new opened on this run.</p>;
  const weapon = u.weapon ?? waiting?.weapon;
  return (
    // four or more (the campaign's last level): one line each, so the column needs no scrolling
    <ul className={'cr-unlocks' + (rows.length >= 4 ? ' dense' : '')}>
      {rows.map((r) => (
        <li key={r.key} className={`k-${r.kind}`} data-unlock={r.key}>
          <i aria-hidden>
            {r.icon === 'arrow' && <Arrow />}
            {r.icon === 'check' && <CheckIcon />}
            {r.icon === 'plan' && <PlanIcon />}
            {r.icon === 'shard' && <ShardIcon held={r.key === 'all'} />}
            {r.icon === 'weapon' && weapon && <WeaponGlyph id={weapon} />}
          </i>
          <span>
            <strong>{r.title}</strong>
            <span>{r.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A number for each outcome object, so a new outcome plays its own reveal from the start. */
const serials = new WeakMap<LevelOutcome, number>();
let nextSerial = 1;

export function CampaignResults() {
  // a finished level: what Game's completeLevel returned (`campaign.outcome`); otherwise the
  // outcome shown over the menus (the debug hook's samples)
  const fromRun = useUi((s) => (s.campaign ? s.campaign.outcome : undefined));
  const shown = useUi((s) => s.campaignUi.outcome);
  const o = fromRun !== undefined ? fromRun : shown;
  if (!o) return null;
  if (!serials.has(o)) serials.set(o, nextSerial++);
  return <ResultsCard key={serials.get(o)} o={o} />;
}

function ResultsCard({ o }: { o: LevelOutcome }) {
  const game = useGame();
  const still = useStill();
  const lines = o.rewards.length;
  const totalAt = AT.credits + lines * AT.line + 200;
  const unlockAt = totalAt + AT.balance + 150;
  // progression: a shard this run unlocked plays first; the rest of the reveal waits for it
  const stone = o.shard !== 'held';
  const lead = stone ? STONE_MS : 0;
  const tRaw = useReveal(unlockAt + 500 + lead, still);
  const t = tRaw - lead;
  useEffect(() => {
    if (stone && !still) game.audio.shardCollect(o.level.chapter);
  }, [stone, still, game, o.level.chapter]);

  const chapter: ChapterId = o.level.chapter;
  const levelId = o.level.id;
  const nextId = o.next && (o.next.state === 'open' || o.next.state === 'done') ? o.next.id : null;
  const replay = useCallback(() => {
    startCampaignLevel(game, levelId);
  }, [game, levelId]);
  const next = useCallback(() => {
    if (nextId) startCampaignLevel(game, nextId);
  }, [game, nextId]);
  const toChapter = useCallback(
    () => leaveToChapter(game, chapter, nextId ?? levelId),
    [game, chapter, nextId, levelId],
  );
  // progression: the shop, from the results (leaving the level the way the chapter button does)
  const toShop = useCallback(() => {
    leaveToChapter(game, chapter, nextId ?? levelId);
    useUi.getState().set({ screen: 'shop' });
  }, [game, chapter, nextId, levelId]);
  const ref = useSpatialNav(toChapter);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (game.save.data.bindings.restart.includes(e.code)) replay();
      else if (e.code === 'KeyN') next();
      else if (e.code === 'KeyC') toChapter();
      else if (e.code === 'KeyB') toShop();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [game, replay, next, toChapter, toShop]);

  const level = o.level;
  const ch = chapterMeta(level.chapter);
  const nextMeta = o.next ? campaignLevel(o.next.id) : undefined;
  const shown = (at: number) => t >= at;
  const maxWeight = Math.max(...o.score.parts.map((p) => p.weight), 1);
  const barK = ease(clamp01((t - AT.bars) / 700));
  const scoreNow = Math.round(o.score.score * ease(clamp01((t - AT.rank) / 900)));
  const lineNow = (i: number) =>
    Math.round(o.rewards[i].credits * ease(clamp01((t - (AT.credits + i * AT.line)) / AT.count)));
  const earnedNow = t >= totalAt ? o.credits : o.rewards.reduce((n, _r, i) => n + lineNow(i), 0);
  const balanceNow = Math.round(
    o.balance - o.credits + o.credits * ease(clamp01((t - totalAt) / AT.balance)),
  );
  const d = o.time.previousBest !== null ? o.time.seconds - o.time.previousBest : null;
  const nextRank = (Object.keys(RANK_AT) as (keyof typeof RANK_AT)[]).find((r) => RANK_AT[r] > o.score.score);

  return (
    <div
      className={'screen dim cs cs-outcome' + (still ? ' cs-still' : '')}
      style={chapterStyle(level.chapter)}
    >
      <div className={'cr-card' + (t === Infinity ? ' is-done' : '')} ref={ref} data-level={level.id}>
        {stone && tRaw < lead && (
          <StoneReveal level={level} save={campaignData(game)} t={tRaw} seeker={o.seeker === 'found'} />
        )}
        <header className="cr-head">
          <div className="cr-id">
            <span className="kicker">
              Chapter {ch.id} · {ch.name} · {levelCode(level.id)} · {level.kindLabel}
            </span>
            <h2>{level.name}</h2>
          </div>
          <div className="cr-stamp">
            <b>Complete</b>
            <span>
              {o.first ? 'First clear' : 'Replay'} · {DIFFICULTY_NAME[o.difficulty]}
            </span>
          </div>
        </header>

        <div className="cr-cols">
          {/* ----- rank ----- */}
          <section
            className={'cr-rank' + (shown(AT.rank) ? ' show' : '')}
            aria-label={`Rank ${o.rank}, ${o.score.score} of 1000`}
          >
            <h3>Rank</h3>
            <div className="cr-rank-row">
              <RankPlate rank={o.rank} className="big" />
              <div className="cr-score">
                <b className="mono-num">{scoreNow}</b>
                <span>/ 1000</span>
                <em className={o.newBestRank ? 'new' : ''}>
                  {!o.rankRecorded
                    ? 'Story: shown, not recorded'
                    : o.newBestRank
                      ? o.previousRank
                        ? `New best (was ${o.previousRank})`
                        : 'First rank'
                      : `Best stays ${o.previousRank ?? o.rank}`}
                </em>
              </div>
            </div>
            <ul className="cr-parts">
              {o.score.parts.map((p) => (
                <li key={p.id} className={p.weight === 0 ? 'off' : ''} data-part={p.id}>
                  <span className="lbl">{p.label}</span>
                  <i className="track" style={{ width: `${(p.weight / maxWeight) * 100}%` }} aria-hidden>
                    <b style={{ transform: `scaleX(${p.weight ? p.value * barK : 0})` }} />
                  </i>
                  <span className="pts mono-num">
                    {p.weight ? (
                      <>
                        {Math.round(p.points * barK)}
                        <small>/{p.weight}</small>
                      </>
                    ) : (
                      '–'
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <p className="cr-tip">
              <span className="lbl">Tip</span>
              {o.score.tip ?? 'Nothing was lost. That is as good as this level gets.'}
            </p>
            {nextRank && (
              <p className="cr-next-rank mono-num">
                {RANK_AT[nextRank] - o.score.score} more for rank {nextRank}
              </p>
            )}
          </section>

          {/* ----- the run ----- */}
          <section className={'cr-run' + (shown(AT.run) ? ' show' : '')}>
            <h3>The run</h3>
            <div className="cr-time">
              <span className="lbl">Time</span>
              <b className="big mono-num">{clock(o.time.seconds)}</b>
              <div className="cr-time-sub">
                <span>
                  Par <b className="mono-num">{clock(o.time.par)}</b>
                </span>
                <span>
                  Best{' '}
                  <b className="mono-num">
                    {clock(o.time.isBest ? o.time.seconds : (o.time.previousBest ?? o.time.seconds))}
                  </b>
                </span>
                {o.time.isBest ? (
                  <em className="new">{o.time.previousBest === null ? 'First time' : 'New best'}</em>
                ) : (
                  d !== null && <em className="behind mono-num">+{d.toFixed(2)}</em>
                )}
              </div>
            </div>
            <div className="cr-tally">
              <div>
                <span className="lbl">Enemies defeated</span>
                <b className="mono-num">
                  {o.enemies.standard + o.enemies.elite}
                  <small>/{o.enemies.total}</small>
                </b>
                {o.enemies.elite > 0 && <span className="sub">{o.enemies.elite} elite</span>}
              </div>
              <div>
                <span className="lbl">Objects destroyed</span>
                <b className="mono-num">
                  {o.objects.broken}
                  <small>/{o.objects.total}</small>
                </b>
              </div>
            </div>
            <div
              className={`cr-shard is-${o.shard} seek-${o.seeker}`}
              data-shard={o.shard}
              data-seeker={o.seeker}
            >
              <ShardIcon held />
              <div>
                <span className="lbl">Keystone shard</span>
                <b>
                  {o.shard === 'held' ? 'Held' : 'Unlocked'}
                  <span className={'seek' + (o.seeker === 'missed' ? '' : ' on')}>
                    {o.seeker === 'found'
                      ? 'Seeker: found where it hid'
                      : o.seeker === 'held'
                        ? 'Seeker'
                        : ''}
                  </span>
                </b>
                {o.seeker === 'missed' && o.shardHint && <span className="hint">Hint: {o.shardHint}</span>}
              </div>
            </div>
            <ul className="cr-objs" aria-label="Optional objectives and secrets">
              {o.objectives.map((x) => (
                <li key={x.id} className={x.done ? 'on' : x.ever ? 'ever' : ''}>
                  <i className="box" aria-hidden>
                    {(x.done || x.ever) && <CheckIcon />}
                  </i>
                  <span>{x.label}</span>
                  <b>{x.newly ? 'New' : x.done ? 'Done' : x.ever ? 'Done before' : 'Not done'}</b>
                </li>
              ))}
              {o.secrets.total > 0 && (
                <li className={o.secrets.found >= o.secrets.total ? 'on' : ''}>
                  <i className="box" aria-hidden>
                    {o.secrets.found >= o.secrets.total && <CheckIcon />}
                  </i>
                  <span>Secret areas</span>
                  <b className="mono-num">
                    {o.secrets.found}/{o.secrets.total}
                    {o.secrets.newly > 0 && <em> +{o.secrets.newly}</em>}
                  </b>
                </li>
              )}
              {o.newPages.length > 0 && (
                <li className="on">
                  <i className="box" aria-hidden>
                    <CheckIcon />
                  </i>
                  <span>Pages for the Archive</span>
                  <b className="mono-num">+{o.newPages.length}</b>
                </li>
              )}
            </ul>
          </section>

          {/* ----- Credits and unlocks ----- */}
          <section className={'cr-pay' + (shown(AT.credits) ? ' show' : '')}>
            <h3>Credits</h3>
            <ul className={'cr-lines' + (o.rewards.length > 9 ? ' dense' : '')}>
              {o.rewards.map((r, i) => (
                <li
                  key={r.kind + r.label}
                  className={shown(AT.credits + i * AT.line) ? 'show' : ''}
                  data-reward={r.kind}
                >
                  <span>{r.label}</span>
                  <b className="mono-num">+{num(lineNow(i))}</b>
                </li>
              ))}
            </ul>
            <div className="cr-sum">
              <div className="earned">
                <span className="lbl">Earned</span>
                <b className="mono-num">+{num(earnedNow)}</b>
              </div>
              <div className={'balance' + (shown(totalAt) ? ' show' : '')}>
                <span className="lbl">Balance</span>
                <b className="mono-num" data-balance={o.balance}>
                  <CreditIcon />
                  {num(balanceNow)}
                </b>
              </div>
            </div>
            <div className={'cr-new' + (shown(unlockAt) ? ' show' : '')}>
              <h3>Unlocked</h3>
              <Unlocks o={o} />
              {!!o.achievements?.length && (
                <ul className="cr-ach" aria-label="Achievements earned">
                  {o.achievements.map((a) => (
                    <li key={a.id} className={`tier-${a.tier}`} data-ach={a.id}>
                      <Medal tier={a.tier as 'gold'} state="done" />
                      <div>
                        <strong>{a.name}</strong>
                      </div>
                      <b className="mono-num">+{num(a.credits)}</b>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        <footer className="cr-foot">
          {o.next ? (
            <Btn
              className={nextId ? 'primary cr-next' : 'cr-next'}
              disabled={!nextId}
              data-autofocus={nextId ? true : undefined}
              onClick={next}
            >
              {nextId ? 'Next level' : 'Next level · not yet available'}
              {nextMeta && nextId && (
                <span className="sub">
                  {levelCode(nextMeta.id)} · {nextMeta.name}
                </span>
              )}
              {nextId && <Arrow />}
              {nextId && <kbd>N</kbd>}
            </Btn>
          ) : (
            <span className="cr-end">That was the last level.</span>
          )}
          <Btn className="cr-replay" data-autofocus={nextId ? undefined : true} onClick={replay}>
            Replay <kbd>{keyLabel(game.save.data.bindings.restart[0])}</kbd>
          </Btn>
          <Btn className="cr-chapter" onClick={toChapter}>
            Chapter <kbd>C</kbd>
          </Btn>
          <Btn className="ghost cr-shop" onClick={toShop}>
            Shop <kbd>B</kbd>
          </Btn>
        </footer>
      </div>
    </div>
  );
}
