/**
 * The loading card and the intro ("ready") card for a campaign level. menus.tsx shows them in
 * place of the course cards when the store's `levelId` is a campaign level id ('c1-01' … 'c6-10');
 * for a course nothing changes.
 *
 * The intro card's Start is the click that locks the pointer, exactly as on a course
 * (connect.beginCampaignLevel, which calls the game's `begin`). Back leaves to the level's chapter.
 */
import { useCallback } from 'react';
import { useUi } from '../../app/store';
import { chapterMeta, type CampaignLevelMeta } from '../../campaign/levels';
import { hasWeapon, levelRecord, ownedWeapons } from '../../campaign/progress';
import { weaponMeta } from '../../campaign/weapons';
import { Btn, useGame, useMenuNav } from '../App';
import './campaign.css';
import './progression.css';
import { chapterStyle } from './ChapterSelect';
import { beginCampaignLevel, campaignData, chooseStartWeapon, leaveToChapter } from './connect';
import { CheckIcon, clock, DifficultyBar, levelCode, RankPlate, ShardIcon, WeaponGlyph } from './parts';

const DIFFICULTY_NAME = { story: 'Story', standard: 'Standard', hard: 'Hard' } as const;

export function CampaignLoading({ level }: { level: CampaignLevelMeta }) {
  const p = useUi((s) => s.loadProgress);
  const label = useUi((s) => s.loadLabel);
  const ch = chapterMeta(level.chapter);
  return (
    <div className="screen loading c-loading" style={chapterStyle(level.chapter)}>
      <div className="loading-card">
        <span className="kicker">
          Chapter {ch.id} · {ch.name} · {levelCode(level.id)}
        </span>
        <h2>{level.name}</h2>
        <div
          className="progress"
          role="progressbar"
          aria-valuenow={Math.round(p * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: `${Math.round(p * 100)}%` }} />
        </div>
        <p>{label}</p>
      </div>
    </div>
  );
}

export function CampaignReady({ level }: { level: CampaignLevelMeta }) {
  const game = useGame();
  useUi((s) => s.saveRev);
  const lockHint = useUi((s) => s.lockHint);
  const begin = useCallback(() => beginCampaignLevel(game), [game]);
  const back = useCallback(() => leaveToChapter(game, level.chapter, level.id), [game, level]);
  const ref = useMenuNav(back);
  const save = campaignData(game);
  const rec = levelRecord(save, level.id);
  const ch = chapterMeta(level.chapter);
  // progression: with more than one weapon, choose the one in hand at the start
  const owned = ownedWeapons(save);
  const inHand = hasWeapon(save, save.campaign.lastWeapon) ? save.campaign.lastWeapon : 'edge';
  return (
    <div
      className="screen ready c-ready"
      style={{ ...chapterStyle(level.chapter), ['--lv' as any]: 'var(--ch)' }}
    >
      <div className="ready-card" ref={ref} data-level={level.id}>
        <span className="kicker">
          Chapter {ch.id} · {ch.name} · {levelCode(level.id)} · {level.kindLabel}
        </span>
        <h2>{level.name}</h2>
        <p className="desc">{level.description}</p>
        <div className="c-ready-obj">
          <span>Objective</span>
          <p>{level.objective}</p>
        </div>
        <div className="c-ready-facts">
          <div>
            <span>Estimated time</span>
            <b className="mono-num">
              {level.minutes[0]}–{level.minutes[1]} min
            </b>
          </div>
          <div>
            <span>Difficulty</span>
            <b>
              <DifficultyBar value={level.difficulty} />
            </b>
          </div>
          <div>
            <span>Best</span>
            <b className="mono-num">
              {rec.bestTime !== null ? clock(rec.bestTime) : '--:--.--'}
              {rec.bestRank && <RankPlate rank={rec.bestRank} />}
            </b>
          </div>
          <div>
            <span>Setting</span>
            <b>{DIFFICULTY_NAME[save.campaign.difficulty]}</b>
          </div>
        </div>
        <ul className="objectives c-ready-list">
          <li className={rec.shard ? 'done' : ''}>
            <ShardIcon held={rec.shard} />{' '}
            {rec.shard
              ? rec.seeker
                ? 'Keystone shard held · found where it hid'
                : 'Keystone shard held · it still hides here (Seeker bonus)'
              : 'Keystone shard: yours when you finish, or find where it hides'}
          </li>
          {level.optional.map((o) => (
            <li key={o.id} className={rec.objectives.includes(o.id) ? 'done' : ''}>
              {rec.objectives.includes(o.id) && <CheckIcon />}
              {o.label}
            </li>
          ))}
        </ul>
        {owned.length > 1 && (
          <div className="c-ready-weapon" role="radiogroup" aria-label="Start with">
            <span>Start with</span>
            {owned.map((id) => (
              <Btn
                key={id}
                className={'c-wpn' + (id === inHand ? ' on' : '')}
                data-weapon={id}
                aria-checked={id === inHand}
                role="radio"
                onClick={() => chooseStartWeapon(game, id)}
              >
                <WeaponGlyph id={id} /> {weaponMeta(id).name}
              </Btn>
            ))}
          </div>
        )}
        <div className="row">
          <Btn className="primary" data-autofocus onClick={begin}>
            {rec.done ? 'Replay' : 'Start'}
          </Btn>
          <Btn className="ghost" onClick={back}>
            Back
          </Btn>
        </div>
        {lockHint && <p className="fine warn">The browser did not capture the mouse — click Start again.</p>}
      </div>
    </div>
  );
}
