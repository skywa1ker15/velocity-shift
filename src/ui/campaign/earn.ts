/**
 * "Still to earn" on a level: the one-off rewards its saved record has not been paid yet.
 *
 * Presentation only. Amounts come from the reward table that campaign/rewards.ts exports (CREDITS,
 * chapterMultiplier), and "paid" is read from the level's record exactly as completeLevel reads it,
 * so this list and what a perfect run then pays cannot drift apart
 * (tests/unit/campaign-ui.test.ts holds the two together).
 *
 * Per-run rewards (replays, enemies, destruction) are not listed: they are always there.
 */
import { RANKS, type Rank } from '../../campaign/contract';
import type { CampaignLevelMeta } from '../../campaign/levels';
import { levelRecord } from '../../campaign/progress';
import { CREDITS, chapterMultiplier } from '../../campaign/rewards';
import type { CampaignBlocks } from '../../campaign/saveBlocks';

export interface EarnLine {
  kind: 'completion' | 'boss' | 'shard' | 'seeker' | 'objective' | 'secret' | 'rank';
  label: string;
  credits: number;
}

const TOP_RANK: Rank = RANKS[RANKS.length - 1];

export function stillToEarn(save: CampaignBlocks, level: CampaignLevelMeta): EarnLine[] {
  const rec = levelRecord(save, level.id);
  const out: EarnLine[] = [];
  if (!rec.done) {
    out.push({
      kind: 'completion',
      label: 'First completion',
      credits: Math.round(CREDITS.firstCompletion * chapterMultiplier(level.chapter)),
    });
    if (level.kind === 'boss') out.push({ kind: 'boss', label: 'Boss defeated', credits: CREDITS.boss });
  }
  if (!rec.shard) out.push({ kind: 'shard', label: 'Keystone shard', credits: CREDITS.shard });
  if (!rec.seeker)
    out.push({ kind: 'seeker', label: 'Seeker: find it where it hides', credits: CREDITS.seeker });
  const objectivesLeft = level.optional.filter((o) => !rec.objectives.includes(o.id)).length;
  if (objectivesLeft > 0)
    out.push({
      kind: 'objective',
      label: objectivesLeft > 1 ? `Optional objectives × ${objectivesLeft}` : 'Optional objective',
      credits: objectivesLeft * CREDITS.objective,
    });
  const secretsLeft = level.secrets - Math.min(level.secrets, rec.secrets.length);
  if (secretsLeft > 0)
    out.push({
      kind: 'secret',
      label: secretsLeft > 1 ? `Secret areas × ${secretsLeft}` : 'Secret area',
      credits: secretsLeft * CREDITS.secret,
    });
  const rankGain = CREDITS.rank[TOP_RANK] - (rec.bestRank ? CREDITS.rank[rec.bestRank] : 0);
  if (rankGain > 0)
    out.push({
      kind: 'rank',
      label: rec.bestRank ? `Rank above ${rec.bestRank}, up to ${TOP_RANK}` : `Rank, up to ${TOP_RANK}`,
      credits: rankGain,
    });
  return out;
}

export const earnTotal = (lines: readonly EarnLine[]): number => lines.reduce((n, l) => n + l.credits, 0);
