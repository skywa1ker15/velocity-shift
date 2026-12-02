/**
 * Chapters 4 to 6 (the generated runs): their openings, their bosses' introductions, their endings
 * and their weapons' assemblies, drawn with the panels the earlier chapters made.
 */
import type { ChapterId, WeaponId } from '../contract';
import type { ChapterStory, Cinematic, LevelComms, StoryLine } from './types';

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

/** What the boss is, in three beats: the intro's three panels. */
const BOSS_INTRO: Record<4 | 5 | 6, [string, string, string]> = {
  4: [
    'At the bottom of the canyon the singing stopped being wind.',
    'Crystal rose out of the floor in rings, every shard a voice.',
    'The Chorus. It sings the ground out from under you.',
  ],
  5: [
    'The last frame held no painting. It held a guard.',
    'A lance of white light, a body built to stand very still.',
    'Warden-Prime. It keeps the Gallery the way it is.',
  ],
  6: [
    'Where the worlds tore apart, someone was waiting to sew them shut.',
    'A robe of frames. A lens where a face should be.',
    'The Curator. He has catalogued every runner. He means to file her.',
  ],
};
const ENDING: Record<4 | 5 | 6, [string, string, string]> = {
  4: [
    'The last ring cracked and the canyon fell silent.',
    'In the quiet, a Keystone lay in the dust, still humming.',
    'Kite took it. Ahead, the walls of a gallery.',
  ],
  5: [
    'Warden-Prime knelt, and the frames along the walls went dark.',
    'Every stopped world exhaled at once.',
    'One more Keystone. One more door, and it was torn.',
  ],
  6: [
    'The lens shattered, and the Curator let go of every world he held.',
    'The Tear closed slowly, like a wound that had decided to heal.',
    'Kite stood on the First Line, and for once it held still for her.',
  ],
};

/**
 * Each run's comms, by zone: a zone-start line for each of the four zones of a run, and for the
 * boss run three openers and a line for each phase. The Curator speaks once a chapter, always calm.
 */
const RUN_LINES: Record<4 | 5 | 6, string[][]> = {
  4: [
    [
      'Dess: Vireo has no streets. Follow the colour of the crystal and the ground stays put.',
      'Dess: The floor here hums before it moves. When you hear it, jump.',
      'Kite: The whole canyon is turning. I can feel it in my knees.',
      'Dess: Glass bridges ahead. They hold weight, not hesitation.',
    ],
    [
      'Dess: Three paths split off the ridge. They meet again lower down. Pick one and commit.',
      'Kite: Something below is singing back at me.',
      'Dess: Low gravity in the hollows. Use it to cross, not to sightsee.',
      'Curator: You run as if the ground owes you something. Here it does not.',
    ],
    [
      'Dess: The tunnels are crystal all the way through. Watch your own reflection, not the enemies in it.',
      'Kite: Tunnels again. Fine. Tunnels I understand.',
      'Dess: The canyon flips past this point. Up is wherever you land.',
      'Dess: Almost out of the dark. The light ahead is real.',
    ],
    [
      'Dess: The spires are moving apart. Get across before the gap is too wide.',
      'Kite: These rocks were not here a minute ago.',
      'Dess: Signal from the canyon floor. Something big, and it is listening.',
      'Dess: Last stretch before the floor. Breathe while you can.',
    ],
    [
      'Dess: The floor of the canyon. Every crystal here is pointed at you.',
      'Kite: I can hear it. It is all one voice.',
      'Dess: There. The rings. That is where the singing comes from.',
      'Dess: Break the rings that hold it up. When it falls silent, hit it.',
      'Dess: It is out of tune now. Again.',
      'Dess: One voice left. Finish the song.',
    ],
  ],
  5: [
    [
      'Dess: The Gallery. Every frame on these walls is a world someone stopped.',
      'Dess: Gravity forgets itself inside the plates. Keep your eyes on the next floor.',
      'Kite: The paint is still wet. Somebody is still working in here.',
      'Dess: The floors drift between frames. Time the jumps to the drift.',
    ],
    [
      'Dess: A long hall, and every painting in it is watching the door.',
      'Curator: Mind the frames. They took a long time to fill.',
      'Kite: Breaking something old. Feels good, actually.',
      'Dess: The hall splits around a sculpture garden. Both ways come out at the stair.',
    ],
    [
      'Dess: Upside down from here. The ceiling is your floor until it is not.',
      'Kite: Every room is someone I could have saved.',
      'Dess: The wardens patrol in pairs. Break one and the other comes running.',
      'Dess: Climb. The archive is above the gallery, not behind it.',
    ],
    [
      'Dess: The Still. Nothing moves here unless you move it.',
      'Kite: It is so quiet I can hear the paint dry.',
      'Dess: The final frame is at the top of the hall. Something stands in front of it.',
      'Dess: Last floor before the frame. Check your weapons.',
    ],
    [
      'Dess: That is the final frame. Do not look into it for long.',
      'Kite: Something is standing very, very still.',
      'Dess: It guards the frame. Draw it away from the walls.',
      'Dess: Break the pillars it anchors to. When it staggers, strike.',
      'Dess: It is slower. Keep it moving.',
      'Dess: It cannot hold its post. End it.',
    ],
  ],
  6: [
    [
      'Dess: The Tear. Pieces of every world, all colliding. Find the line through.',
      'Kite: That was Halcyon. And Maren. Stuck together.',
      'Dess: The ground ahead belongs to three different worlds. Each has its own gravity.',
      'Dess: Islands drifting into each other. Cross before they hit.',
    ],
    [
      'Dess: The pieces are getting bigger. So is the gap between them.',
      'Kite: The forge is floating. The forge is floating upside down.',
      'Curator: Every runner ends up in a frame. You are only the most recent.',
      'Dess: Ignore him. The line ahead is clean.',
    ],
    [
      'Dess: The worlds overlap here. Two floors, same place. Pick the one that holds.',
      'Kite: I have run every one of these streets. Just never all at once.',
      'Dess: The Weave is thin. If you fall, keep falling forward.',
      'Dess: Getting close to the centre. The pull is getting stronger.',
    ],
    [
      'Dess: The edge of the Weave. After this there is only him.',
      'Kite: Whatever he wants, he wants it badly.',
      'Dess: Every frame he ever filled is out here, drifting.',
      'Dess: One more run. Then we bring him down.',
    ],
    [
      'Dess: The centre of the Tear. He has been waiting here a long time.',
      'Curator: There you are. The last empty frame.',
      'Dess: The frames orbiting him are his shield. Shatter them.',
      'Dess: His lens cracks when the frames go. Hit it then.',
      'Dess: He is slipping. Keep the frames down.',
      'Dess: Last frame. End this.',
    ],
  ],
};

function line(raw: string): StoryLine {
  const [name, text] = raw.split(/:\s(.+)/);
  const who = name.toLowerCase() as StoryLine['who'];
  return { who, text };
}

function runComms(c: 4 | 5 | 6): Record<string, LevelComms> {
  const out: Record<string, LevelComms> = {};
  RUN_LINES[c].forEach((lines, i) => {
    const id = `c${c}-0${i + 1}`;
    const boss = i === 4;
    const cues = boss
      ? ['a-start', 'b-start', 'c-start', 'd-phase', 'e-phase', 'f-phase']
      : ['a-start', 'b-start', 'c-start', 'd-start'];
    out[id] = { lines: Object.fromEntries(cues.map((k, j) => [`${id}-${k}`, line(lines[j])])) };
  });
  return out;
}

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
        { art: 'c3-ra-forge', caption: BOSS_INTRO[c][0], seconds: 4 },
        { art: 'c3-ra-rise', caption: BOSS_INTRO[c][1], seconds: 4 },
        { art: 'c3-ra-maul', caption: BOSS_INTRO[c][2], seconds: 4.5 },
      ],
    },
    {
      id: `c${c}-end`,
      chapter: c as ChapterId,
      kind: 'ending',
      title: `${NAME[c]} · Ending`,
      level: last,
      panels: [
        { art: 'c3-end-cool', caption: ENDING[c][0] },
        { art: 'c3-end-relay', caption: ENDING[c][1] },
        { art: 'c3-open-gate', caption: ENDING[c][2], seconds: 5 },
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
    comms: runComms(c),
    pages: [],
    cinematics,
    sofar: [OPEN[c][0], `Kite brought down ${BOSS[c]} and the Keystone became the ${W[c]}.`],
  };
}

export const CH4 = story(4);
export const CH5 = story(5);
export const CH6 = story(6);
