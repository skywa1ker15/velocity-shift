/**
 * Chapters 4 to 6 (the generated runs): their openings, their bosses' introductions, their endings
 * and their weapons' assemblies, drawn with the panels the earlier chapters made.
 */
import type { ChapterId, WeaponId } from '../contract';
import type { ChapterStory, Cinematic } from './types';

const W: Record<4 | 5 | 6, WeaponId> = { 4: 'lash', 5: 'gauntlets', 6: 'line' };
const NAME: Record<4 | 5 | 6, string> = { 4: 'Glass Wilds', 5: 'The Still', 6: 'First Line' };
const BOSS: Record<4 | 5 | 6, string> = { 4: 'The Chorus', 5: 'Warden-Prime', 6: 'The Curator' };
const OPEN: Record<4 | 5 | 6, [string, string, string]> = {
  4: [
    'Vireo: no streets, no straight lines, and the ground sings when you cross it.',
    'Here the world turns over without warning. Down is a suggestion.',
    'Kite ran on, and the canyon changed colour under every step.',
  ],
  5: [
    "The Gallery: every stopped world, hung on the Curator's white walls.",
    'Inside the plates, gravity forgets itself and the floors drift.',
    'Kite stepped into the first frame and the paint was still wet.',
  ],
  6: [
    'The Tear: pieces of all five worlds, drifting and colliding at the edge of the Weave.',
    'Nothing here holds still. Not the ground, not the sky, not the rules.',
    'Kite took the First Line one more time, and this time it moved with her.',
  ],
};

function story(c: 4 | 5 | 6): ChapterStory {
  const first = `c${c}-01`,
    last = `c${c}-05`;
  const cinematics: Cinematic[] = [
    {
      id: `c${c}-open`,
      chapter: c as ChapterId,
      kind: 'opening',
      title: `${NAME[c]} · Opening`,
      level: first,
      panels: [
        { art: 'c3-open-coast', caption: OPEN[c][0], camera: { from: [-3, 1, 1.1], to: [3, -1, 1.02] } },
        { art: 'c2-open-shift', caption: OPEN[c][1], camera: { from: [0, -2, 1.02], to: [0, 1, 1.1] } },
        {
          art: 'c3-open-gate',
          caption: OPEN[c][2],
          camera: { from: [2, 0, 1.08], to: [-2, 0, 1.02] },
          seconds: 5,
        },
      ],
    },
    {
      id: `c${c}-boss`,
      chapter: c as ChapterId,
      kind: 'boss',
      title: `${BOSS[c]} · Introduction`,
      level: last,
      panels: [
        { art: 'c3-ra-forge', caption: 'At the end of the run, something vast was waiting.', seconds: 4.5 },
        { art: 'c3-ra-maul', caption: `${BOSS[c]}.`, seconds: 4.5 },
      ],
    },
    {
      id: `c${c}-end`,
      chapter: c as ChapterId,
      kind: 'ending',
      title: `${NAME[c]} · Ending`,
      level: last,
      panels: [
        { art: 'c3-end-cool', caption: 'The world went quiet, and stayed where it was put.' },
        { art: 'c3-end-relay', caption: 'Another Keystone, warm in her hand.', seconds: 5 },
      ],
    },
    {
      id: `assembly:${W[c]}`,
      chapter: c as ChapterId,
      kind: 'assembly',
      title: `${W[c] === 'lash' ? 'Lash' : W[c] === 'gauntlets' ? 'Gauntlets' : 'Line'} · Assembly`,
      weapon: W[c],
      panels: [
        { art: 'asm-rise', caption: 'The shards rise from her pack, ringing.', seconds: 3.2 },
        { art: 'asm-orbit', caption: 'They find each other in the air.', seconds: 3.2 },
        { art: 'asm-lock', caption: 'A new way to move. A new way to fight.', seconds: 3 },
      ],
    },
  ];
  return {
    chapter: c as ChapterId,
    comms: {},
    pages: [],
    cinematics,
    sofar: [OPEN[c][0], `Kite brought down ${BOSS[c]} and the Keystone became the ${W[c]}.`],
  };
}

export const CH4 = story(4);
export const CH5 = story(5);
export const CH6 = story(6);
