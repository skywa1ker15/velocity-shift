/**
 * The Keystone shard unlocking, as the first beat of a level's results: the shard rises out of the
 * level's light, turns, flares once (a steady swell, never a strobe), and flies into its slot in the
 * chapter's Keystone, which fills in front of the player. It says which shard it is and how many of
 * the chapter's ten are now held. It plays only when this run unlocked the shard; any key or click
 * skips it along with the rest of the reveal. With Reduce Motion it is shown still.
 */
import type { CSSProperties } from 'react';
import { chapterLevels, type CampaignLevelMeta } from '../../campaign/levels';
import { levelCode } from './parts';
import type { CampaignBlocks } from '../../campaign/saveBlocks';

/** How long the beat lasts (ms); the results reveal starts after it. */
export const STONE_MS = 2600;

export function StoneReveal({
  level,
  save,
  t,
  seeker,
}: {
  level: CampaignLevelMeta;
  save: CampaignBlocks;
  /** ms since the screen opened. */
  t: number;
  seeker: boolean;
}) {
  const levels = chapterLevels(level.chapter);
  const held = levels.filter((l) => save.campaign.levels[l.id]?.shard).length;
  const k = Math.max(0, Math.min(1, t / STONE_MS));
  const slot = levels.findIndex((l) => l.id === level.id);
  return (
    <div
      className="stone-reveal"
      style={{ '--k': k } as CSSProperties}
      data-phase={k < 0.45 ? 'rise' : k < 0.72 ? 'fly' : 'set'}
      aria-live="polite"
    >
      <div className="sr-stage">
        <i className="sr-rays" aria-hidden />
        <svg className="sr-gem" viewBox="0 0 64 88" aria-hidden>
          <path className="body" d="M36 2L56 30 44 86 18 62 8 24Z" />
          <path className="facet" d="M36 2L32 40 44 86M32 40L8 24M32 40L56 30M32 40L18 62" />
          <path className="shine" d="M34 10L28 34 14 26Z" />
        </svg>
        <i className="sr-ring" aria-hidden />
      </div>
      <div className="sr-text">
        <span className="kicker">Keystone shard unlocked</span>
        <strong>
          {levelCode(level.id)} · {level.name}
        </strong>
        <span className="sr-sub">
          {seeker ? 'Found where it hid · Seeker bonus' : 'Earned by finishing the level'}
        </span>
      </div>
      <div className="sr-socket" aria-label={`Keystone: ${held} of ${levels.length} shards`}>
        {levels.map((l, i) => {
          const on = !!save.campaign.levels[l.id]?.shard;
          return (
            <span
              key={l.id}
              className={'sr-slot' + (on ? ' on' : '') + (i === slot ? ' new' : '')}
              title={`${levelCode(l.id)} · ${l.name}`}
            />
          );
        })}
        <b className="mono-num">
          {held}/{levels.length}
        </b>
      </div>
    </div>
  );
}
