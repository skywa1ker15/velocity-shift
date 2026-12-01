/**
 * Level select inside one chapter: its five levels in a list, the selected level in full beside
 * it, and the chapter's weapon panel beneath.
 *
 * A level is in one of four states, from campaign/progress.levelState:
 *   locked   the level before it is not finished        unbuilt  not in this build ("not yet available")
 *   open     playable, not yet finished                  done     finished, and playable again
 * The first open level is the next one and is marked so. Starting a level (open or done) goes
 * through connect.startCampaignLevel, which calls the game's `startCampaignLevel(id)`.
 *
 * Selecting and starting: arrow keys move through the list and select as they go; Enter starts the
 * selected level. With the mouse, the first click selects a level and the Start button (or a second
 * click on the same row) starts it.
 */
import { useCallback, useEffect } from 'react';
import { useUi } from '../../app/store';
import { chapterLevels, chapterMeta, levelAfter, type CampaignLevelMeta } from '../../campaign/levels';
import {
  chapterProgress,
  levelRecord,
  levelState,
  nextLevel,
  weaponAssembly,
  type LevelState,
} from '../../campaign/progress';
import { weaponMeta } from '../../campaign/weapons';
import { Btn, useGame } from '../App';
import { Arrow, LockIcon } from '../parts';
import { ChapterArt } from './art';
import './campaign.css';
import { chapterStyle } from './ChapterSelect';
import { campaignBuilt, campaignData, openChapters, selectLevel, startCampaignLevel } from './connect';
import { earnTotal, stillToEarn } from './earn';
import {
  CheckIcon,
  clock,
  CreditIcon,
  CreditsBadge,
  DifficultyBar,
  levelCode,
  num,
  PlanIcon,
  RankPlate,
  ShardIcon,
  Ticks,
  useSpatialNav,
  useStill,
  WeaponGlyph,
} from './parts';

const STATE_LABEL: Record<LevelState, string> = {
  locked: 'Locked',
  unbuilt: 'Not yet available',
  open: 'Open',
  done: 'Done',
};

function StateMark({ state }: { state: LevelState }) {
  if (state === 'locked') return <LockIcon />;
  if (state === 'unbuilt') return <PlanIcon />;
  if (state === 'done') return <CheckIcon />;
  return <Arrow />;
}

/** The level that must be finished before this one opens (the one before it in the campaign). */
function levelBefore(level: CampaignLevelMeta): CampaignLevelMeta | null {
  if (level.index > 1) return chapterLevels(level.chapter)[level.index - 2];
  if (level.chapter > 1) return chapterLevels((level.chapter - 1) as CampaignLevelMeta['chapter'])[9];
  return null;
}

function LevelRow({
  level,
  state,
  next,
  selected,
  onStart,
}: {
  level: CampaignLevelMeta;
  state: LevelState;
  next: boolean;
  selected: boolean;
  onStart: (id: string) => void;
}) {
  const game = useGame();
  const rec = levelRecord(campaignData(game), level.id);
  const playable = state === 'open' || state === 'done';
  return (
    <Btn
      className={`lvr s-${state}` + (next ? ' is-next' : '') + (selected ? ' is-sel' : '')}
      data-level={level.id}
      data-state={state}
      data-autofocus={selected ? true : undefined}
      aria-current={selected ? 'true' : undefined}
      aria-label={`${levelCode(level.id)} ${level.name}, ${level.kindLabel}: ${next ? 'next level' : STATE_LABEL[state]}`}
      // keyboard focus selects as it moves; a mouse press selects through onClick instead
      // (the capture form, because Btn keeps onFocus for its own hover sound)
      onFocusCapture={(e) => {
        if (e.currentTarget.matches(':focus-visible')) selectLevel(level.id);
      }}
      onClick={() => {
        if (selected && playable) onStart(level.id);
        else selectLevel(level.id);
      }}
    >
      <span className="lvr-num mono-num">{levelCode(level.id)}</span>
      <span className="lvr-name">
        <strong>{level.name}</strong>
        <span>{level.kindLabel}</span>
      </span>
      <span className="lvr-time mono-num">
        {state === 'done' && rec.bestTime !== null
          ? clock(rec.bestTime)
          : `${level.minutes[0]}–${level.minutes[1]} min`}
      </span>
      <span className="lvr-rank">{state === 'done' ? <RankPlate rank={rec.bestRank} /> : null}</span>
      <span
        className="lvr-shard"
        title={
          rec.shard
            ? rec.seeker
              ? 'Keystone shard held, found where it hid'
              : 'Keystone shard held; its hiding place is still to find'
            : 'Keystone shard: unlocks when the level is finished'
        }
      >
        <ShardIcon held={rec.shard} />
      </span>
      <span className={`lvr-state st-${state}`}>
        <StateMark state={state} />
        <span>{next ? 'Next' : STATE_LABEL[state]}</span>
      </span>
    </Btn>
  );
}

function LevelDetail({
  level,
  state,
  next,
  onStart,
}: {
  level: CampaignLevelMeta;
  state: LevelState;
  next: boolean;
  onStart: (id: string) => void;
}) {
  const game = useGame();
  const save = campaignData(game);
  const rec = levelRecord(save, level.id);
  const earn = stillToEarn(save, level);
  const before = levelBefore(level);
  const playable = state === 'open' || state === 'done';
  const secrets = Math.min(level.secrets, rec.secrets.length);
  return (
    <section className={`lvd s-${state}`} aria-label={`${level.name}: details`} data-level={level.id}>
      <div className="lvd-art" aria-hidden>
        <ChapterArt chapter={level.chapter} slot="d" />
        <span className="lvd-code">{levelCode(level.id)}</span>
      </div>
      <div className="lvd-body">
        <div className="lvd-head">
          <span className={`lvd-state st-${state}` + (next ? ' is-next' : '')}>
            <StateMark state={state} />
            {next ? 'Next level' : STATE_LABEL[state]}
          </span>
          <span className="lvd-kind">{level.kindLabel}</span>
        </div>
        <h3 className="lvd-name">{level.name}</h3>
        <p className="lvd-desc">{level.description}</p>
        <div className="lvd-obj">
          <span className="lbl">Objective</span>
          <p>{level.objective}</p>
        </div>
        <dl className="lvd-facts">
          <div>
            <dt>Estimated time</dt>
            <dd className="mono-num">
              {level.minutes[0]}–{level.minutes[1]} min
            </dd>
          </div>
          <div>
            <dt>Difficulty</dt>
            <dd>
              <DifficultyBar value={level.difficulty} />
              <b className="mono-num">{level.difficulty}/10</b>
            </dd>
          </div>
          <div>
            <dt>Best time</dt>
            <dd className="mono-num">{rec.bestTime !== null ? clock(rec.bestTime) : '--:--.--'}</dd>
          </div>
          <div>
            <dt>Best rank</dt>
            <dd>
              <RankPlate rank={rec.bestRank} />
              {rec.bestRank && <b className="mono-num">{rec.bestScore}</b>}
            </dd>
          </div>
        </dl>
        <ul className="lvd-checks">
          <li className={rec.shard ? 'on shard' : 'shard'}>
            <ShardIcon held={rec.shard} />
            <span>Keystone shard</span>
            <b>{rec.shard ? 'Held' : 'Missing'}</b>
          </li>
          <li className={rec.seeker ? 'on shard' : 'shard'}>
            <ShardIcon held={rec.seeker} />
            <span>Seeker: find it where it hides</span>
            <b>{rec.seeker ? 'Found' : rec.done ? 'Still hidden' : 'Not yet'}</b>
          </li>
          {level.optional.map((o) => {
            const done = rec.objectives.includes(o.id);
            return (
              <li key={o.id} className={done ? 'on' : ''}>
                <i className="box" aria-hidden>
                  {done && <CheckIcon />}
                </i>
                <span>{o.label}</span>
                <b>{done ? 'Done' : 'Optional'}</b>
              </li>
            );
          })}
          {level.secrets > 0 && (
            <li className={secrets >= level.secrets ? 'on' : ''}>
              <i className="box" aria-hidden>
                {secrets >= level.secrets && <CheckIcon />}
              </i>
              <span>Secret areas</span>
              <b className="mono-num">
                {secrets}/{level.secrets}
              </b>
            </li>
          )}
        </ul>
        <div className="lvd-earn">
          <span className="lbl">Still to earn</span>
          {earn.length ? (
            <>
              <b className="total mono-num">
                <CreditIcon />
                {num(earnTotal(earn))}
              </b>
              <ul>
                {earn.map((e) => (
                  <li key={e.kind + e.label}>
                    <span>{e.label}</span>
                    <b className="mono-num">+{num(e.credits)}</b>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="all">Everything here is earned. Replays still pay a little.</p>
          )}
        </div>
      </div>
      <div className="lvd-go">
        {playable ? (
          <Btn
            className="primary lvd-start"
            data-start={level.id}
            data-nav-left=".lvr.is-sel"
            onClick={() => onStart(level.id)}
          >
            {state === 'done' ? 'Replay' : 'Start'}
            <Arrow />
          </Btn>
        ) : (
          <p className={`lvd-why st-${state}`}>
            <StateMark state={state} />
            {state === 'unbuilt'
              ? 'Not yet available. This level is not in this build; it arrives in a later update.'
              : before
                ? `Locked. Finish ${levelCode(before.id)} · ${before.name} to open it.`
                : 'Locked.'}
          </p>
        )}
      </div>
    </section>
  );
}

/** The chapter's weapon: assembled or not, and which levels still hold its missing shards. */
export function WeaponPanel({
  chapter,
  onPick,
}: {
  chapter: CampaignLevelMeta['chapter'];
  onPick: (id: string) => void;
}) {
  const game = useGame();
  const save = campaignData(game);
  const a = weaponAssembly(save, chapter);
  const w = weaponMeta(a.weapon);
  const levels = chapterLevels(chapter);
  const final = levels[levels.length - 1];
  const codes = a.missing.map(levelCode);
  const where =
    codes.length <= 4
      ? `in ${codes.length > 1 ? codes.slice(0, -1).join(', ') + ' and ' + codes[codes.length - 1] : codes[0]}`
      : `in ${codes.length} levels (the dashed slots)`;
  const line =
    a.state === 'assembled'
      ? 'Assembled. It is yours to carry into any level.'
      : // story: all five shards and the final level: the assembly plays next (src/ui/story)
        a.state === 'ready'
        ? 'All five shards held. The Keystone is ready to assemble.'
        : a.state === 'waiting'
          ? `${final.name} is done, but the Keystone is incomplete. ${a.missing.length === 1 ? 'One shard is' : `${a.missing.length} shards are`} still out there, ${where}.`
          : a.missing.length
            ? `Needs all five shards and ${levelCode(final.id)} · ${final.name} finished. Shards still to find ${where}.`
            : `All five shards held. Finish ${levelCode(final.id)} · ${final.name} to assemble it.`;
  return (
    <section
      className={`wpn w-${a.state}`}
      aria-label={`Keystone weapon: ${w.name}`}
      data-weapon={a.weapon}
      data-state={a.state}
    >
      <div className="wpn-glyph" aria-hidden>
        <WeaponGlyph id={a.weapon} />
      </div>
      <div className="wpn-text">
        <span className="lbl">
          Keystone weapon ·{' '}
          <b className="wpn-state">
            {a.state === 'assembled'
              ? 'Assembled'
              : a.state === 'ready'
                ? 'Ready to assemble'
                : a.state === 'waiting'
                  ? 'Waiting on shards'
                  : 'Not yet assembled'}
          </b>
        </span>
        <strong>{w.name}</strong>
        <span className="wpn-form">
          {w.form} · {w.style}
        </span>
        <p>{line}</p>
      </div>
      <div className="wpn-socket" aria-label={`Keystone: ${a.shards} of ${levels.length} shards`}>
        <span className="lbl">
          Keystone{' '}
          <b className="mono-num">
            {a.shards}/{levels.length}
          </b>
        </span>
        <div className="slots">
          {levels.map((l) => {
            const missing = a.missing.includes(l.id);
            return missing ? (
              <Btn
                key={l.id}
                className="slot missing"
                data-missing={l.id}
                title={`${levelCode(l.id)} · ${l.name}: shard not found`}
                aria-label={`Shard missing in ${levelCode(l.id)} ${l.name}. Select that level.`}
                onClick={() => onPick(l.id)}
              >
                <ShardIcon held={false} />
                <i>{l.index}</i>
              </Btn>
            ) : (
              <span key={l.id} className="slot held" title={`${levelCode(l.id)} · ${l.name}: shard held`}>
                <ShardIcon held />
                <i>{l.index}</i>
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function ChapterLevels() {
  const game = useGame();
  useUi((s) => s.saveRev);
  const chapter = useUi((s) => s.campaignUi.chapter);
  const picked = useUi((s) => s.campaignUi.level);
  const back = useCallback(() => openChapters(), []);
  const ref = useSpatialNav(back);
  const still = useStill();
  const save = campaignData(game);
  const built = campaignBuilt();
  const meta = chapterMeta(chapter);
  const levels = chapterLevels(chapter);
  const states = levels.map((l) => levelState(save, l.id, built));
  const upNext = nextLevel(save, built);
  const nextId = upNext && upNext.chapter === chapter ? upNext.id : null;
  const p = chapterProgress(save, chapter, built);
  // what is selected: what was asked for, else the next level, else the first level
  const selectedId = levels.some((l) => l.id === picked) ? picked! : (nextId ?? levels[0].id);
  const selected = levels.find((l) => l.id === selectedId)!;
  const selectedState = states[selected.index - 1];
  useEffect(() => {
    if (picked !== selectedId) selectLevel(selectedId);
  }, [picked, selectedId]);
  const start = useCallback((id: string) => startCampaignLevel(game, id), [game]);
  const pick = useCallback(
    (id: string) => {
      selectLevel(id);
      ref.current?.querySelector<HTMLElement>(`.lvr[data-level="${id}"]`)?.focus();
    },
    [ref],
  );
  const after = levelAfter(levels[levels.length - 1].id);
  return (
    <div className={'screen dim cs cs-levels' + (still ? ' cs-still' : '')} style={chapterStyle(chapter)}>
      <div className="cs-frame" ref={ref}>
        <header className="cs-head">
          <Btn className="ghost cs-back" onClick={back} aria-label="Back to chapter select">
            ← Chapters
          </Btn>
          <div className="cs-title">
            <span className="kicker">
              Chapter {chapter} · {meta.placeTitle}
            </span>
            <h2>{meta.name}</h2>
          </div>
          <div className="cs-total" aria-label="Chapter progress">
            <span className="m">
              <span className="lbl">Levels</span>
              <b className="mono-num">
                {p.levelsDone}/{p.levelsTotal}
              </b>
              <Ticks have={p.levelsDone} of={p.levelsTotal} kind="level" />
            </span>
            <span className="m">
              <span className="lbl">Shards</span>
              <b className="mono-num">
                {p.shards}/{p.shardsTotal}
              </b>
              <Ticks have={p.shards} of={p.shardsTotal} kind="shard" />
            </span>
            <span className="m">
              <span className="lbl">Complete</span>
              <b className="mono-num">{p.percent}%</b>
            </span>
          </div>
          <CreditsBadge />
        </header>
        <div className="lv-cols">
          <div className="lv-left">
            <div className="lvr-list" role="list" aria-label={`Levels of ${meta.name}`}>
              {levels.map((l, i) => (
                <LevelRow
                  key={l.id}
                  level={l}
                  state={states[i]}
                  next={l.id === nextId}
                  selected={l.id === selectedId}
                  onStart={start}
                />
              ))}
            </div>
            {p.built === 0 ? (
              <p className="lv-note">
                <PlanIcon />
                None of this chapter’s levels is in this build yet. They arrive in a later update.
              </p>
            ) : p.complete ? (
              <p className="lv-note done">
                <CheckIcon />
                Chapter complete.{' '}
                {!after
                  ? 'The campaign is finished.'
                  : built(after.id)
                    ? `Chapter ${after.chapter} · ${chapterMeta(after.chapter).name} is open.`
                    : `Chapter ${after.chapter} is not in this build yet.`}
              </p>
            ) : null}
            <WeaponPanel chapter={chapter} onPick={pick} />
          </div>
          <LevelDetail level={selected} state={selectedState} next={selected.id === nextId} onStart={start} />
        </div>
      </div>
    </div>
  );
}
