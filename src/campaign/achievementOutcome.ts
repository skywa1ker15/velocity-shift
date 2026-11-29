/**
 * Folding achievements earned at the end of a level into that level's outcome, so the results
 * screen lists them and counts their Credits with the rest. Pure.
 */
import type { Earned } from './achievements';
import type { LevelOutcome } from './rewards';

export function withAchievements(o: LevelOutcome, earned: readonly Earned[]): LevelOutcome {
  if (!earned.length) return o;
  // one line on the Credits list (the results list the achievements themselves under Unlocked)
  const total = earned.reduce((n, e) => n + e.credits, 0);
  const lines = [
    {
      kind: 'achievement' as const,
      label: earned.length > 1 ? `Achievements × ${earned.length}` : `Achievement: ${earned[0].def.name}`,
      credits: total,
    },
  ];
  const extra = lines.reduce((n, l) => n + l.credits, 0);
  return {
    ...o,
    rewards: [...o.rewards, ...lines],
    credits: o.credits + extra,
    balance: o.balance + extra,
    achievements: earned.map((e) => ({
      id: e.def.id,
      name: e.def.name,
      desc: e.def.desc,
      tier: e.def.tier,
      credits: e.credits,
    })),
  };
}
