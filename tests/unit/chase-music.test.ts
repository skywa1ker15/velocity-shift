import { describe, expect, it } from 'vitest';
import {
  ChaseMix,
  ENTER,
  HOME_BEATS,
  LEAVE,
  LUNGE_BEATS,
  homeChord,
  leadLine,
  warnLine,
  type ChaseInput,
  type ChaseLayers,
} from '../../src/audio/chase';
import type { SurgePhase } from '../../src/endless/EndlessRun';

const at = (speed: number, near = 0, surge: SurgePhase = 'calm'): ChaseInput => ({ speed, near, surge });
/** One beat per input, several frames in each. */
function play(mix: ChaseMix, inputs: ChaseInput[], from = 0): ChaseLayers[] {
  return inputs.map((c, i) => {
    for (let f = 0; f < 8; f++) mix.feed(c);
    return mix.beat((from + i) % 4);
  });
}
const times = <T>(n: number, v: T): T[] => Array.from({ length: n }, () => v);

describe('chase music: layers', () => {
  it('is neutral at rest, and at once', () => {
    const mix = new ChaseMix();
    const silent = { arp: 0, drums: 0, tension: 0, part: null, beats: 0 };
    expect(mix.beat(0)).toEqual(silent);
    play(mix, times(8, at(14, 1, 'hunt')));
    mix.feed('rest');
    expect(mix.beat(0)).toEqual(silent);
  });

  it('builds with speed: arpeggio first, then drums, both louder the faster', () => {
    const last = (v: number) => play(new ChaseMix(), times(12, at(v))).at(-1)!;
    expect(last(3)).toMatchObject({ arp: 0, drums: 0 });
    expect(last(7).arp).toBeGreaterThan(0);
    expect(last(7).drums).toBe(0);
    expect(last(11).drums).toBeGreaterThan(0);
    expect(last(16).arp).toBeGreaterThan(last(11).arp);
    expect(last(16).drums).toBeGreaterThan(last(11).drums);
  });

  it('brings the drums in on a bar only', () => {
    const got = play(new ChaseMix(), times(12, at(14)), 1);
    const first = got.findIndex((l) => l.drums > 0);
    expect((first + 1) % 4).toBe(0);
  });

  it('does not chatter when speed or distance hovers at a threshold', () => {
    const mix = new ChaseMix();
    play(mix, times(8, at(ENTER.drums + 1, ENTER.tension + 0.05)));
    const got = play(
      mix,
      Array.from({ length: 40 }, (_, i) =>
        at(
          i % 2 ? ENTER.drums + 0.5 : LEAVE.drums + 0.3,
          i % 2 ? ENTER.tension + 0.02 : LEAVE.tension + 0.02,
        ),
      ),
    );
    expect(got.every((l) => l.drums > 0 && l.tension > 0 && l.arp > 0)).toBe(true);
  });

  it('grows more tense as the Fade closes in, and stays within 0..1 whatever it is fed', () => {
    const t = [0, 0.3, 0.5, 0.7].map((n) => play(new ChaseMix(), times(4, at(10, n))).at(-1)!.tension);
    expect(t).toEqual([...t].sort((a, b) => a - b));
    expect(t[0]).toBe(0);
    const l = play(new ChaseMix(), times(20, at(90, 7))).at(-1)!;
    for (const v of [l.arp, l.drums, l.tension]) expect(v).toBeLessThanOrEqual(1);
  });
});

describe('chase music: surges', () => {
  const parts = (ls: ChaseLayers[]) => ls.map((l) => l.part);

  it('plays warning, lunge, hunt, then a release that comes home on a strong beat', () => {
    const got = play(new ChaseMix(), [
      ...times(2, at(12)),
      ...times(3, at(12, 0.3, 'warn')),
      ...times(3, at(12, 0.5, 'lunge')),
      ...times(5, at(12, 0.6, 'hunt')),
      ...times(9, at(12, 0.4)),
    ]);
    const p = parts(got);
    expect(p.slice(0, 13)).toEqual([
      ...[null, null],
      ...times(3, 'warn'),
      ...times(3, 'lunge'),
      ...times(5, 'hunt'),
    ]);
    const home = p.indexOf('home');
    expect(p.slice(13, home).every((x) => x === 'lead')).toBe(true);
    expect(home).toBeGreaterThan(13);
    expect(home % 2).toBe(0);
    expect(p.filter((x) => x === 'home')).toHaveLength(HOME_BEATS);
    expect(p.at(-1)).toBeNull();
  });

  it('is heard to lunge even when the lunge is over between two beats', () => {
    for (const seen of [true, false]) {
      const mix = new ChaseMix();
      play(mix, times(2, at(12, 0.3, 'warn')));
      if (seen) mix.feed(at(12, 0.5, 'lunge'));
      const p = parts(play(mix, times(6, at(12, 0.5, 'hunt'))));
      expect(p.filter((x) => x === 'lunge')).toHaveLength(LUNGE_BEATS);
      expect(p.at(-1)).toBe('hunt');
    }
  });

  it('has no release when the surge ended in a fall', () => {
    const mix = new ChaseMix();
    play(mix, times(6, at(12, 0.8, 'hunt')));
    const p = parts(play(mix, ['rest', ...times(6, at(12, 0.3))]));
    expect(p.every((x) => x === null)).toBe(true);
  });
});

describe('chase music: notes', () => {
  // the scales the endless looks use (PRESETS in AudioEngine)
  const scales = [
    [0, 2, 4, 7, 9],
    [0, 2, 4, 7, 9, 11],
    [0, 2, 3, 7, 8, 10],
    [0, 3, 5, 7, 10],
  ];
  it('stays in key and comes home to the key note', () => {
    for (const s of scales) {
      const inKey = (n: number) => s.includes(((n % 12) + 12) % 12);
      const notes = [...homeChord(s), ...leadLine(s), ...[0, 1, 2, 3, 4, 5, 9].map((i) => warnLine(s, i))];
      expect(notes.every(inKey)).toBe(true);
      expect(homeChord(s)[0]).toBe(0);
      expect(homeChord(s).some((n) => n % 12 === 3 || n % 12 === 4)).toBe(true);
      for (let i = 1; i < 6; i++) expect(warnLine(s, i)).toBeGreaterThanOrEqual(warnLine(s, i - 1));
    }
  });
});
