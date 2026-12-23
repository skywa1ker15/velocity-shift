import type { Air, Move } from './Coach';

/** What cost a life, in the player's words. The keys are the reasons Simulation.kill is given. */
const CAUSES: Record<string, { text: string; tip?: string }> = {
  fade: {
    text: 'Caught by the Fade',
    tip: 'A surge closes in fast, but its rush never catches a runner who keeps moving.',
  },
  void: { text: 'Fell', tip: 'A second jump in mid-air saves a leap that falls short.' },
  // in an endless run every lethal box is a laser (tests/unit/run-story.test.ts holds it to that)
  lethal: {
    text: 'Hit a laser',
    tip: 'Cut the conduit just before a laser gate and the gate stays down.',
  },
  hazard: {
    text: 'Hit a laser',
    tip: 'Take rails and arches at full pace: one leap or slide clears the laser behind them too.',
  },
  train: { text: 'Fell off the train', tip: 'Jump close to the end of each car, and stay on its middle.' },
  tower: { text: 'Fell off the tower', tip: 'It breaks where it landed: jump from the lit edge.' },
  crushed: { text: 'Crushed' },
};

export const causeText = (reason: string) => CAUSES[reason]?.text ?? 'Lost a life';
/** One true thing that helps against it, or undefined. */
export const causeTip = (reason: string) => CAUSES[reason]?.tip;

/** Three or four words, as a life goes: what would have helped, from where it was and what was tried. */
export function fallTip(reason: string, at: Move | null, air: Air): string {
  switch (reason) {
    case 'fade':
      return 'Keep moving forward';
    case 'lethal':
    case 'hazard':
      return at === 'gate'
        ? 'Wait for the gate'
        : at === 'slide'
          ? 'Slide under the laser'
          : 'Jump over the laser';
    case 'train':
      return 'Jump between the cars';
    case 'tower':
      return 'Jump the broken part';
    case 'crushed':
      return 'Move through faster';
  }
  if (at === 'wall') return air.wall ? 'Jump off the wall' : 'Jump at the wall';
  if (!air.jump && !air.double) return 'Jump before the edge';
  if (!air.double) return 'Jump again in mid-air';
  return air.dash ? 'Jump nearer the edge' : 'Dash in mid-air';
}

/** The falls of a run gathered by cause, in the order each first came, with the sectors they were in. */
export function tallyFalls(falls: readonly { sector: number; cause: string }[]) {
  const out: { text: string; count: number; sectors: number[] }[] = [];
  for (const f of falls) {
    const text = causeText(f.cause);
    let t = out.find((x) => x.text === text);
    if (!t) out.push((t = { text, count: 0, sectors: [] }));
    t.count++;
    if (!t.sectors.includes(f.sector)) t.sectors.push(f.sector);
  }
  return out;
}
