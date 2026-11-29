/**
 * The campaign's achievements, as the Achievements & Collection screen's first tab: grouped by
 * category, each with its tier's medal, its Credits, and one of three clear states:
 *   locked   its chapter is not open yet (a padlock; the description is held back)
 *   open     available: a counter shows its bar, anything else says what to do
 *   done     earned: the medal is lit and the date it was earned is shown
 * A secret achievement shows as "???" until it is earned.
 */
import { useMemo, useState } from 'react';
import {
  ACH_CATEGORIES,
  ACH_CREDITS,
  achievementState,
  campaignAchievements,
  type AchCategory,
  type CampaignAchievementDef,
} from '../../campaign/achievements-all';
import { chapterMeta } from '../../campaign/levels';
import { useUi } from '../../app/store';
import { Btn, useGame } from '../App';
import { campaignData } from './connect';
import { CreditIcon } from './parts';
import './progression.css';

const TIER_LABEL = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' } as const;

export function Medal({ tier, state }: { tier: CampaignAchievementDef['tier']; state: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`ach-medal tier-${tier} ${state}`} aria-hidden>
      <path className="ribbon" d="M10 1h5l3 9h-5zM22 1h-5l-3 9h5z" />
      <circle className="disc" cx="16" cy="19" r="10" />
      {state === 'locked' ? (
        <path className="glyph" d="M12.5 19h7v6h-7zM13.8 19v-2.2a2.2 2.2 0 0 1 4.4 0V19" />
      ) : (
        <path className="glyph" d="M16 12.6l2 4.1 4.5.6-3.3 3.2.8 4.4-4-2.1-4 2.1.8-4.4-3.3-3.2 4.5-.6z" />
      )}
    </svg>
  );
}

export function CampaignAchievements() {
  const game = useGame();
  useUi((s) => s.saveRev);
  const save = campaignData(game) as ReturnType<typeof campaignData> & {
    achievements: Record<string, number>;
  };
  const [cat, setCat] = useState<AchCategory | 'all'>('all');
  const defs = campaignAchievements();
  const views = useMemo(() => defs.map((d) => ({ d, v: achievementState(save, d) })), [defs, save]);
  const done = views.filter((x) => x.v.state === 'done');
  const earned = done.reduce((n, x) => n + ACH_CREDITS[x.d.tier], 0);
  const shown = views.filter((x) => cat === 'all' || x.d.category === cat);
  // earned first within each category, then the ones in reach, then the locked
  const order = { done: 0, open: 1, locked: 2 } as const;
  shown.sort((a, b) => order[a.v.state] - order[b.v.state]);

  return (
    <div className="cach">
      <div className="cach-head">
        <div className="cach-count">
          <b className="mono-num">{done.length}</b>
          <span>/ {defs.length} earned</span>
        </div>
        <i className="cach-bar" aria-hidden>
          <b style={{ transform: `scaleX(${defs.length ? done.length / defs.length : 0})` }} />
        </i>
        <div className="cach-paid" title="Credits these achievements have paid">
          <CreditIcon />
          <b className="mono-num">{earned.toLocaleString('en-GB')}</b>
        </div>
      </div>
      <div className="cach-cats" role="tablist">
        {[{ id: 'all' as const, label: 'All' }, ...ACH_CATEGORIES].map((c) => {
          const n = views.filter(
            (x) => (c.id === 'all' || x.d.category === c.id) && x.v.state === 'done',
          ).length;
          const of = views.filter((x) => c.id === 'all' || x.d.category === c.id).length;
          return (
            <Btn key={c.id} className={'cach-cat' + (cat === c.id ? ' on' : '')} onClick={() => setCat(c.id)}>
              {c.label}{' '}
              <em className="mono-num">
                {n}/{of}
              </em>
            </Btn>
          );
        })}
      </div>
      <ul className="cach-list">
        {shown.map(({ d, v }) => {
          const hidden = d.secret && v.state !== 'done';
          return (
            <li
              key={d.id}
              className={`cach-item ${v.state} tier-${d.tier}`}
              data-ach={d.id}
              data-state={v.state}
            >
              <Medal tier={d.tier} state={v.state} />
              <div className="cach-text">
                <strong>{hidden ? '???' : d.name}</strong>
                <span>
                  {v.state === 'locked'
                    ? `Opens with Chapter ${d.chapter} · ${chapterMeta(d.chapter!).name}`
                    : hidden
                      ? 'A secret. Something hard, done well.'
                      : d.desc}
                </span>
                {v.state === 'open' && v.goal > 1 && (
                  <span className="cach-prog">
                    <i aria-hidden>
                      <b style={{ transform: `scaleX(${v.progress / v.goal})` }} />
                    </i>
                    <em className="mono-num">
                      {v.progress.toLocaleString('en-GB')} / {v.goal.toLocaleString('en-GB')}
                    </em>
                  </span>
                )}
                {v.state === 'done' && v.earnedAt && (
                  <span className="cach-when">Earned {new Date(v.earnedAt).toLocaleDateString('en-GB')}</span>
                )}
              </div>
              <div className="cach-side">
                <span className="cach-tier">{TIER_LABEL[d.tier]}</span>
                <span className={'cach-reward' + (v.state === 'done' ? ' paid' : '')}>
                  <CreditIcon />
                  <b className="mono-num">{ACH_CREDITS[d.tier].toLocaleString('en-GB')}</b>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
