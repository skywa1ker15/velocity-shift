/**
 * What happened on an endless run, and where: the sectors it passed through, each with the metres
 * made good in it, and the moments worth marking on a picture of it (falls, surges outrun).
 *
 * EndlessRun tells it as the run goes; the end screen draws it. It only listens: nothing in the
 * simulation reads it.
 */
import type { Risk } from './kinds';

export interface StorySector {
  n: number;
  /** The course whose place it was set in. */
  look: string;
  /** The door that led here. */
  risk: Risk;
  /** Metres to its gate, and the metres the runner made good. */
  length: number;
  ran: number;
}
export interface StoryMark {
  sector: number;
  /** Metres into that sector. */
  at: number;
}
export interface StoryFall extends StoryMark {
  /** The death reason. */
  cause: string;
}

export class RunStory {
  readonly sectors: StorySector[] = [];
  readonly falls: StoryFall[] = [];
  /** Where each surge was outrun. */
  readonly outrun: StoryMark[] = [];

  private get last() {
    return this.sectors[this.sectors.length - 1];
  }
  enter(s: { n: number; look: string; risk: Risk }, length: number) {
    this.sectors.push({ n: s.n, look: s.look, risk: s.risk, length, ran: 0 });
  }
  /** The runner is `along` metres into the sector (only the furthest counts). */
  reach(along: number) {
    const s = this.last;
    if (along > s.ran) s.ran = along;
    // (a route's line can run a little past its gate)
    if (s.ran > s.length) s.length = s.ran;
  }
  fall(along: number, cause: string) {
    this.falls.push({ sector: this.last.n, at: Math.max(0, along), cause });
  }
  outran(along: number) {
    this.outrun.push({ sector: this.last.n, at: Math.max(0, along) });
  }
}

/** A story laid out as a strip. Every position is a fraction of its length, 0..1. */
export interface Strip {
  segments: { n: number; look: string; from: number; to: number }[];
  /** How far along the strip the run got: past it is the rest of its last sector. */
  end: number;
  /** In order; the last is where the run ended. */
  falls: number[];
  outrun: number[];
  /** The sectors a risky door led into. */
  risky: number[];
  /** `distance` (m into the run) as a fraction of the strip. */
  at(distance: number): number;
}

export function layStrip(story: Pick<RunStory, 'sectors' | 'falls' | 'outrun'>): Strip {
  const starts = new Map<number, number>();
  const last = story.sectors.length - 1;
  let ran = 0,
    total = 0;
  const spans = story.sectors.map((s, i) => {
    const from = total;
    starts.set(s.n, from);
    ran += s.ran;
    // a finished sector is as long as the metres it gave; the last one also shows what was left
    total += i === last ? s.length : s.ran;
    return { n: s.n, look: s.look, from, to: total };
  });
  const at = (d: number) => (total > 0 ? Math.min(1, Math.max(0, d / total)) : 0);
  const mark = (m: StoryMark) => at((starts.get(m.sector) ?? 0) + m.at);
  return {
    segments: spans.map((s) => ({ ...s, from: at(s.from), to: at(s.to) })),
    end: at(ran),
    falls: story.falls.map(mark),
    outrun: story.outrun.map(mark),
    risky: story.sectors.filter((s) => s.risk === 'risky').map((s) => at(starts.get(s.n)!)),
    at,
  };
}
