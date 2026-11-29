/**
 * Chapter select: the six chapters as illustrated cards.
 *
 * A card is in one of four conditions, all worked out by campaign/progress.ts:
 *   open      the rules have opened it and it has levels in this build
 *   complete  all ten levels done
 *   coming    the rules have opened it, but none of its levels is in this build: it says so, and
 *             can still be opened to read what is planned
 *   locked    the rules have not opened it: a silhouette of its own illustration, a lock, and what
 *             opens it (or, when it is not built either, that it comes in a later update)
 */
import { useCallback, type CSSProperties } from 'react';
import { useUi } from '../../app/store';
import type { ChapterId } from '../../campaign/contract';
import { CHAPTERS, chapterMeta, type ChapterMeta } from '../../campaign/levels';
import { campaignProgress, chapterProgress, nextLevel, weaponAssembly } from '../../campaign/progress';
import { weaponMeta } from '../../campaign/weapons';
import { Btn, useGame } from '../App';
import { Arrow, LockIcon } from '../parts';
import { CHAPTER_TONE, ChapterArt } from './art';
import './campaign.css';
import { campaignBuilt, campaignData, openChapter } from './connect';
import { openArchive } from '../story/flow';
import {
  CheckIcon,
  CreditsBadge,
  levelCode,
  ShardIcon,
  Ticks,
  useSpatialNav,
  useStill,
  WeaponGlyph,
} from './parts';

export const chapterStyle = (chapter: ChapterId): CSSProperties =>
  ({
    '--ch': CHAPTER_TONE[chapter].c,
    '--ch2': CHAPTER_TONE[chapter].c2,
    '--ch-ink': CHAPTER_TONE[chapter].ink,
  }) as CSSProperties;

type CardState = 'open' | 'complete' | 'coming' | 'locked';

function ChapterCard({ meta, autofocus }: { meta: ChapterMeta; autofocus: boolean }) {
  const game = useGame();
  const save = campaignData(game);
  const built = campaignBuilt();
  const p = chapterProgress(save, meta.id, built);
  const w = weaponAssembly(save, meta.id);
  const weapon = weaponMeta(meta.weapon);
  const state: CardState = !p.open ? 'locked' : p.built === 0 ? 'coming' : p.complete ? 'complete' : 'open';
  const prev = meta.id > 1 ? chapterMeta((meta.id - 1) as ChapterId) : null;
  const partBuilt = p.built > 0 && p.built < p.levelsTotal;

  const status =
    state === 'locked'
      ? 'Locked'
      : state === 'coming'
        ? 'Not yet available'
        : state === 'complete'
          ? 'Complete'
          : p.levelsDone > 0
            ? 'In progress'
            : 'Open';
  const why =
    state === 'locked'
      ? p.built === 0
        ? 'Not in this build yet. It arrives in a later update.'
        : `Finish Chapter ${prev!.id} · ${prev!.name} to open.`
      : state === 'coming'
        ? 'This chapter’s levels are not in this build yet. You can read what is planned.'
        : partBuilt
          ? `${p.built} of ${p.levelsTotal} levels are in this build; the rest arrive in a later update.`
          : null;

  return (
    <Btn
      className={`ch-card is-${state}`}
      disabled={state === 'locked'}
      data-autofocus={autofocus ? true : undefined}
      data-chapter={meta.id}
      data-state={state}
      aria-label={`Chapter ${meta.id}, ${meta.name}: ${status}`}
      onClick={() => openChapter(meta.id)}
      style={chapterStyle(meta.id)}
    >
      <span className="ch-art-box" aria-hidden>
        <ChapterArt chapter={meta.id} />
        {state === 'locked' && <i className="ch-veil" />}
      </span>
      <span className="ch-top">
        <span className="ch-num">{String(meta.id).padStart(2, '0')}</span>
        <span className="ch-top-r">
          <span className={`ch-status st-${state}`}>
            {state === 'locked' && <LockIcon />}
            {state === 'complete' && <CheckIcon />}
            {status}
          </span>
          {state !== 'locked' && state !== 'coming' && (
            <span className="pct" title="Completion">
              <b className="mono-num">{p.percent}</b>
              <i>%</i>
            </span>
          )}
        </span>
      </span>
      {state === 'locked' && (
        <span className="ch-lock" aria-hidden>
          <i className="ring" />
          <LockIcon />
        </span>
      )}
      <span className="ch-body">
        <strong className={'ch-name' + (meta.name.length > 14 ? ' long' : '')}>{meta.name}</strong>
        <span className="ch-place">{meta.placeTitle}</span>
        <em className="ch-tag">{meta.tagline}</em>
        {state === 'locked' ? (
          <span className="ch-why">{why}</span>
        ) : (
          <>
            <span className="ch-desc">{meta.description}</span>
            {why && <span className="ch-why">{why}</span>}
          </>
        )}
        <span className="ch-meters">
          {state !== 'locked' && (
            <>
              <span className="m" title="Levels completed">
                <span className="lbl">Levels</span>
                <b className="mono-num">
                  {p.levelsDone}/{p.levelsTotal}
                </b>
                <Ticks have={p.levelsDone} of={p.levelsTotal} kind="level" />
              </span>
              <span className="m" title="Keystone shards held">
                <span className="lbl">Shards</span>
                <b className="mono-num">
                  {p.shards}/{p.shardsTotal}
                </b>
                <Ticks have={p.shards} of={p.shardsTotal} kind="shard" />
              </span>
            </>
          )}
          <span
            className={`ch-weapon w-${w.state}`}
            title={
              w.state === 'waiting'
                ? `Keystone weapon: ${weapon.name}. Shards missing in ${w.missing.map(levelCode).join(', ')}`
                : `Keystone weapon: ${weapon.name}`
            }
          >
            <WeaponGlyph id={meta.weapon} />
            <span>
              <span className="lbl">
                {w.state === 'assembled'
                  ? 'Assembled'
                  : w.state === 'waiting'
                    ? 'Shards missing'
                    : w.state === 'ready'
                      ? 'Ready to assemble'
                      : 'Weapon'}
              </span>
              <b>{weapon.name}</b>
            </span>
          </span>
        </span>
      </span>
    </Btn>
  );
}

export function ChapterSelect() {
  const game = useGame();
  const set = useUi((s) => s.set);
  useUi((s) => s.saveRev);
  const back = useCallback(() => set({ screen: 'menu' }), [set]);
  const ref = useSpatialNav(back);
  const still = useStill();
  const save = campaignData(game);
  const built = campaignBuilt();
  const total = campaignProgress(save);
  const next = nextLevel(save, built);
  // the card to start on: the chapter of the next level, else the last chapter the rules have opened
  const current =
    next?.chapter ??
    ([...CHAPTERS].reverse().find((c) => chapterProgress(save, c.id, built).open)?.id as
      ChapterId | undefined) ??
    1;
  return (
    <div className={'screen dim cs cs-chapters' + (still ? ' cs-still' : '')}>
      <div className="cs-frame" ref={ref}>
        <header className="cs-head">
          <Btn className="ghost cs-back" onClick={back} aria-label="Back to the main menu">
            ← Menu
          </Btn>
          <div className="cs-title">
            <span className="kicker">Campaign · six chapters · sixty levels</span>
            <h2>Choose a chapter</h2>
          </div>
          <div className="cs-total" aria-label="Campaign progress">
            <span className="m">
              <span className="lbl">Levels</span>
              <b className="mono-num">
                {total.levelsDone}/{total.levelsTotal}
              </b>
            </span>
            <span className="m">
              <span className="lbl">Shards</span>
              <b className="mono-num">
                <ShardIcon held />
                {total.shards}/{total.shardsTotal}
              </b>
            </span>
            <span className="m">
              <span className="lbl">Complete</span>
              <b className="mono-num">{total.percent}%</b>
            </span>
          </div>
          {/* story: the Archive (pages, sequences, the story so far) */}
          <Btn
            className="ghost cs-archive"
            onClick={() => openArchive(current)}
            aria-label="Open the Archive"
          >
            Archive
          </Btn>
          <CreditsBadge />
          {next && (
            <Btn className="primary cs-continue" onClick={() => openChapter(next.chapter, next.id)}>
              <span>
                <small>{total.levelsDone > 0 ? 'Continue' : 'Begin'}</small>
                {levelCode(next.id)} · {next.name}
              </span>
              <Arrow />
            </Btn>
          )}
        </header>
        <div className="ch-grid">
          {CHAPTERS.map((c) => (
            <ChapterCard key={c.id} meta={c} autofocus={c.id === current} />
          ))}
        </div>
      </div>
    </div>
  );
}
