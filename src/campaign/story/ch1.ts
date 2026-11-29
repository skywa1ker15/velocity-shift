/**
 * Chapter 1 · Dead Air (Halcyon): every word the chapter says.
 *
 * Tone (docs/campaign/01): warm, dry, unsentimental. Dess jokes; the Curator never does. No villain
 * speeches. Every line must survive being read at 20 metres per second: at most eight comms a level,
 * twenty words a line.
 *
 * The arc, and where each mystery is planted:
 *   1-1  an ordinary dawn run; the signal dies; a route guardian moves (why do they wake?); the
 *        first shard hums on Dess's board (what are the shards?). Postbox notes: the guardians are
 *        Relay property.
 *   1-2  the guardians are all awake; Dess, back on the line, talks Kite through a fight.
 *   1-3  the aqueduct; the second shard ("I am starting to think they matter").
 *   1-4  under the city: the mural of a runner holding a city still (who is the Curator?).
 *   1-5  the Still's anchors freeze streets and people; shards are placed "as if someone chose".
 *   1-6  the call for help goes out. Nobody answers.
 *   1-7  someone else is shifting: Sable (whose side is she on? the statues let her pass).
 *   1-8  the junction that powers the Tower.
 *   1-9  the archive: a century of ledgers; the First Runner's name, the Relay paying for guardians,
 *        Kite's own undelivered parcel.
 *   1-10 the Gatekeeper; Sable: "Every step you take tears it further" (why is this happening?);
 *        the Curator's first line; Halcyon plates as Kite shifts out.
 *
 * Comms cue ids are the ones the level files place (src/levels/campaign/c1-*); the text a level
 * file still carries is only its author's draft and is replaced by the lines here when the zone is
 * built (story/index.ts applyStory). Page ids likewise.
 */
import type { ChapterStory } from './types';

export const CH1: ChapterStory = {
  chapter: 1,

  // ----- comms ---------------------------------------------------------------------------------
  comms: {
    'c1-01': {
      lines: {
        'c1-01-start': {
          who: 'dess',
          text: "Morning, Kite. One parcel, Relay office, before the bells. Try not to land in anyone's washing.",
        },
        'c1-01-crack': {
          who: 'dess',
          text: 'That brick is cracked right through. Old Halcyon hid cellars behind walls like that. Bakers, mostly.',
        },
        'c1-01-shard': {
          who: 'dess',
          text: 'What is that? It is humming on my board. Bring it along, I want a look.',
        },
        'c1-01-viaduct': {
          who: 'dess',
          text: 'Trams have stopped. All of them, mid-line. Take the viaduct on foot.',
        },
        'c1-01-static': {
          who: 'dess',
          text: 'Kite, the sky just stuttered. Are you seeing this? Your signal is breaking up. Kite?',
        },
        'c1-01-alone': { who: 'kite', text: 'Dess? Nothing. Dead air. Keep moving.' },
        // the run's quietest stretch stays quiet: Kite has said enough by now
        'c1-01-quarter': null,
        // the statue's first move is shown, not said; Kite answers it once it is down
        'c1-01-statue': null,
        'c1-01-statue-down': {
          who: 'kite',
          text: 'It moved. Route guardians do not move. Get inside.',
        },
        'c1-01-desk': {
          who: 'kite',
          text: 'Parcel for the Relay. Hello? Nobody at the desk. Nobody anywhere.',
        },
      },
    },

    'c1-02': {
      lines: {
        'c1-02-start': {
          who: 'dess',
          text: 'Kite? There you are. Signal is back, just. The route guardians are moving. All of them.',
        },
        'c1-02-two': {
          who: 'dess',
          text: 'Two. Watch for the crouch: that is the lunge. Step aside, then cut.',
        },
        'c1-02-two-down': {
          who: 'dess',
          text: 'Good. Breathe. A century standing by the lines, and they wake up angry.',
        },
        'c1-02-roof': {
          who: 'dess',
          text: 'Take the arcade roof, not the square. It is old. Do not stop on it.',
        },
        'c1-02-three': {
          who: 'dess',
          text: 'Three. The lamp over the middle hangs on one chain. Cut it, and stand clear.',
        },
        'c1-02-three-down': {
          who: 'dess',
          text: 'Clear. That clock stopped when the signal did. To the second. I checked.',
        },
        // the gate line at the end says it better
        'c1-02-last': null,
        'c1-02-five': {
          who: 'dess',
          text: 'Three, and two more waking. Use the columns. Bring one down on them.',
        },
        'c1-02-gate': {
          who: 'dess',
          text: 'All three courts clear. The aqueduct gate is lifting. Go, before it changes its mind.',
        },
      },
    },

    'c1-03': {
      lines: {
        'c1-03-start': {
          who: 'dess',
          text: 'The aqueduct is the last line open to the upper city. It is older than me. Keep moving.',
        },
        'c1-03-surge': {
          who: 'dess',
          text: 'When a sluice glows, it is about to burst. Wait for it, then run.',
        },
        'c1-03-gantry': {
          who: 'dess',
          text: 'Three statues on the gantry. Mind the edge. It is a long way to the valley.',
        },
        'c1-03-mid': {
          who: 'dess',
          text: 'Halfway. The piers are numbered. Past the third, the old overflow pipes run dry.',
        },
        'c1-03-shard': {
          who: 'dess',
          text: 'Another one. Same hum. Keep it safe. I am starting to think they matter.',
        },
        'c1-03-run': {
          who: 'dess',
          text: 'The span is falling behind you. Do not stop. Do not look down. Do look ahead.',
        },
        'c1-03-gantry-2': { who: 'dess', text: 'More of them. Back to the pier, and let them come to you.' },
        'c1-03-end': {
          who: 'dess',
          text: 'You made the sluice. The upper city is ahead. It is very quiet up there.',
        },
      },
    },

    'c1-04': {
      lines: {
        'c1-04-start': {
          who: 'dess',
          text: 'The streets up top are frozen solid. Go under. The old cisterns run beneath the whole hill.',
        },
        'c1-04-dark': {
          who: 'dess',
          text: 'Something moved between the columns. Statues do not hide, Kite. These ones do.',
        },
        'c1-04-mural': {
          who: 'dess',
          text: 'A runner, holding a whole city still. That paint is older than the Relay. Who is that?',
        },
        'c1-04-bulwark': {
          who: 'dess',
          text: 'That one carries a shield. Do not hit the shield. Go round it, or slide past and cut.',
        },
        'c1-04-hub': {
          who: 'dess',
          text: 'The hub cistern. Four counterweights. Drop them and the water carries you up.',
        },
        'c1-04-keeper': {
          who: 'dess',
          text: 'A shield and two more. Get behind it. Statues are slow to turn.',
        },
        'c1-04-up': { who: 'dess', text: 'That is the last weight. Hold on to something. You are going up.' },
        'c1-04-shard': {
          who: 'dess',
          text: 'Sealed in under the water. Someone hid that one on purpose, Kite.',
        },
      },
    },

    'c1-05': {
      lines: {
        'c1-05-start': {
          who: 'dess',
          text: 'Those crystals in the squares are stasis anchors. Each one holds a street still. Break them.',
        },
        'c1-05-square': {
          who: 'dess',
          text: 'The air round an anchor is stopped. You will be slow in it. Clear them first.',
        },
        'c1-05-court': {
          who: 'dess',
          text: 'A shield on the gallery, by the anchor. Linger, and more of them come.',
        },
        'c1-05-rows': {
          who: 'dess',
          text: 'The spice rows have stopped, people and all. Free whoever you can.',
        },
        'c1-05-hall': {
          who: 'dess',
          text: 'Lamp oil barrels by the walls. Cut one near them, then be somewhere else.',
        },
        'c1-05-last': {
          who: 'dess',
          text: 'One anchor left, in the Lantern Square. Then this whole hill can breathe again.',
        },
        'c1-05-lantern-fight': {
          who: 'dess',
          text: 'They keep coming while it stands. Break the anchor, Kite. Then the rest.',
        },
        'c1-05-shard': {
          who: 'dess',
          text: 'In the lantern, of all places. Always high, always hidden. As if someone chose.',
        },
      },
    },

    'c1-06': {
      lines: {
        'c1-06-start': {
          who: 'dess',
          text: 'The spire can still call for help, if someone resets three junctions by hand. Someone. You.',
        },
        'c1-06-wind': {
          who: 'dess',
          text: 'The vents breathe out every few seconds. When the pennants stir, wait.',
        },
        'c1-06-j1': { who: 'dess', text: 'One junction. I can hear the array humming. Two more, higher up.' },
        'c1-06-dish': { who: 'dess', text: 'The dish arms still turn. Wait for one and ride it over.' },
        'c1-06-j2': {
          who: 'dess',
          text: 'Second junction. The array is half awake. The last one is under the crown.',
        },
        'c1-06-top': { who: 'dess', text: 'Last stretch. Do not look down. I looked down for you. Do not.' },
        'c1-06-shard': {
          who: 'dess',
          text: 'You rode a dish for that? Hold on to it. Hold on to the rail, too.',
        },
        'c1-06-end': { who: 'dess', text: 'Calling now. Halcyon to the Relay. Anyone. We are still moving.' },
      },
    },

    'c1-07': {
      lines: {
        'c1-07-start': {
          who: 'dess',
          text: 'Nobody answered the call. But something is running the cathedral roofs. Too fast for a statue.',
        },
        'c1-07-seen': {
          who: 'dess',
          text: 'There. A runner, on the cathedral. The Relay has nobody out there. Nobody.',
        },
        'c1-07-run': { who: 'sable', text: 'The Relay sent a courier? Keep up, then.' },
        'c1-07-bridge': { who: 'dess', text: 'She cut the plank behind her. Take the wall.' },
        'c1-07-shift': { who: 'dess', text: 'She shifted. Only Relay runners shift, Kite. Go after her.' },
        'c1-07-duel': { who: 'sable', text: 'You run well, for a courier. Let us see you fight.' },
        'c1-07-yield': {
          who: 'sable',
          text: 'Enough. Go home, runner. While there is still a home to go to.',
        },
        'c1-07-gone': {
          who: 'dess',
          text: 'Gone. Whoever she is, she is not Relay. And the statues let her pass.',
        },
      },
    },

    'c1-08': {
      lines: {
        'c1-08-start': {
          who: 'dess',
          text: 'The junction under the pump quarter feeds the Tower. Get there before the statues do.',
        },
        'c1-08-drum': {
          who: 'dess',
          text: 'Fuel drums. Remember those. The junction is full of them. Down the sluice stair.',
        },
        'c1-08-junction': {
          who: 'dess',
          text: 'That is the core. Four minutes to reboot. Everything that wakes will come for it.',
        },
        'c1-08-room': {
          who: 'dess',
          text: 'Drums by the side doors, a crane over the north. Cut a coolant line if it runs hot.',
        },
        'c1-08-vent': {
          who: 'dess',
          text: 'It is venting. Whatever is under that floor plate, be quick about it.',
        },
        'c1-08-last': { who: 'dess', text: 'Last push. Hold it, Kite. I am counting for both of us.' },
        'c1-08-up': { who: 'dess', text: 'Junction is up. The Tower has power. North tunnel, go.' },
        'c1-08-feeder': {
          who: 'dess',
          text: 'Power is running up the feeder line. Follow it to the Tower. Mind the panels.',
        },
      },
    },

    'c1-09': {
      lines: {
        'c1-09-start': {
          who: 'dess',
          text: 'The Tower archive. A century of delivery ledgers, and three seal-keys to the crown door.',
        },
        'c1-09-key1': {
          who: 'dess',
          text: 'That is one key. The other two are higher up. So is everything, today.',
        },
        'c1-09-stacks': {
          who: 'dess',
          text: 'The stacks still move on their own. Do not be between two of them when they meet.',
        },
        'c1-09-pairs': {
          who: 'dess',
          text: 'Pairs on patrol. Stay behind the stacks and they never need to know.',
        },
        'c1-09-loft': { who: 'dess', text: 'Nearly there. The crown stair is through the next door.' },
        'c1-09-guard': { who: 'dess', text: 'A shield on the crown door. Of course there is.' },
        'c1-09-crown': {
          who: 'dess',
          text: 'Three keys. The crown door is open. The signal tower is right at the top.',
        },
      },
      extra: [
        {
          zone: 'c1-09-d',
          id: 'c1-09-ledgers-read',
          on: 'goal:c1-09-ledgers',
          line: {
            who: 'dess',
            text: 'The Relay paid for those statues every year. A century of it. I never knew.',
          },
        },
      ],
    },

    'c1-10': {
      lines: {
        'c1-10-start': {
          who: 'dess',
          text: 'The signal tower, Kite. Restart it from the crown and Halcyon can call for help again.',
        },
        'c1-10-statue': {
          who: 'dess',
          text: 'Look up. The gate guardian. A hundred years it has stood there. Mind it.',
        },
        'c1-10-crown': {
          who: 'dess',
          text: 'The crown. Kite, its head is turning. A hundred years and it has never turned.',
        },
        'c1-10-arm': {
          who: 'dess',
          text: 'When its arm comes down and rests, run up it. The shoulder seal!',
        },
        'c1-10-bells': { who: 'dess', text: 'The bells, Kite. Cut a rope. Let it hear them.' },
        'c1-10-sable': { who: 'sable', text: 'Stop running. Every step you take tears it further.' },
        'c1-10-curator': {
          who: 'curator',
          text: 'There. Hold still now, Halcyon. You will keep exactly as you are.',
        },
        'c1-10-out': {
          who: 'dess',
          text: 'Kite, the signal went out. Shift, now, before it takes you too.',
        },
      },
    },
  },

  // ----- pages ---------------------------------------------------------------------------------
  pages: [
    {
      id: 'c1-01-page-1',
      level: 'c1-01',
      kind: 'postbox',
      title: 'Postbox note, Laundry Terraces',
      text: 'To whoever runs the dawn line: the stone fellow by the third terrace has turned to face the sea again. Please tell the Relay, from flat 14.',
    },
    {
      id: 'c1-01-page-2',
      level: 'c1-01',
      kind: 'postbox',
      title: 'Unclaimed slip, Tram Viaduct',
      text: 'Contents: one mantel clock, stopped. Sender writes: it keeps stopping at the same minute, and I would like it mended or explained.',
    },
    {
      id: 'c1-01-page-3',
      level: 'c1-01',
      kind: 'notice',
      title: 'Relay notice, Relay Quarter',
      text: 'Runners are reminded that route guardians are Relay property and are not to be climbed, chalked or dressed for festivals.',
    },
    {
      id: 'c1-03-page-cache',
      level: 'c1-03',
      kind: 'tag',
      title: 'Maintenance tag, lower gantry',
      text: 'Piers three to seven shimmed, again. The stone keeps settling as if it were tired; a full survey is recommended, again.',
    },
    {
      id: 'c1-06-log',
      level: 'c1-06',
      kind: 'log',
      title: 'Maintenance log, the crown junction',
      text: 'Array realigned for the forty-first time this year. The dish keeps drifting to the old First Line bearing, which nobody has used in living memory.',
    },
    {
      id: 'c1-09-page-1',
      level: 'c1-09',
      kind: 'ledger',
      title: 'Delivery ledger, year one',
      text: 'One parcel, Halcyon to Maren, runner Voss. Delivered in four minutes, which the clerk has underlined twice.',
    },
    {
      id: 'c1-09-page-2',
      level: 'c1-09',
      kind: 'ledger',
      title: 'Delivery ledger, year sixty-one',
      text: 'Guardian upkeep, Halcyon line: paid in full by the Relay. The same entry appears every year, and nobody has written down what for.',
    },
    {
      id: 'c1-09-page-3',
      level: 'c1-09',
      kind: 'ledger',
      title: 'Delivery ledger, the last page',
      text: 'Dawn parcel, Halcyon, runner Kite: not yet delivered. The ink is still wet.',
    },
  ],

  // ----- panel cinematics ----------------------------------------------------------------------
  cinematics: [
    {
      id: 'c1-open',
      chapter: 1,
      kind: 'opening',
      title: 'Dead Air · Opening',
      level: 'c1-01',
      panels: [
        {
          art: 'c1-open-dawn',
          caption: 'Halcyon, the Relay City. Every morning, the lines carry it.',
          camera: { from: [-4, 2, 1.12], to: [3, 0, 1.04] },
        },
        {
          art: 'c1-open-dispatch',
          caption: 'The Relay keeps the Strata talking. Dess keeps the Relay talking.',
          line: { who: 'dess', text: 'One parcel, Kite. Try the door this time, not the window.' },
          camera: { from: [0, 0, 1.02], to: [-2, -1, 1.1] },
        },
        {
          art: 'c1-open-kite',
          caption: 'Kite. Junior Shiftrunner. Fast, quiet, mostly on time.',
          camera: { from: [2, 3, 1.14], to: [0, 0, 1.03] },
        },
        {
          art: 'c1-open-guardian',
          caption: 'Stone guardians have stood beside every line for a century. Nobody remembers why.',
          camera: { from: [0, -3, 1.04], to: [0, 2, 1.12] },
        },
        {
          art: 'c1-open-leap',
          caption: 'It was the last ordinary morning.',
          camera: { from: [-3, 0, 1.1], to: [3, -1, 1.02] },
          seconds: 4.5,
        },
      ],
    },
    {
      id: 'c1-boss-sable',
      chapter: 1,
      kind: 'boss',
      title: 'Sable · Introduction',
      level: 'c1-07',
      panels: [
        {
          art: 'c1-sable-roofs',
          caption: 'Dusk. Nobody answered the call.',
          camera: { from: [3, 0, 1.03], to: [-3, 0, 1.1] },
          seconds: 4.5,
        },
        {
          art: 'c1-sable-close',
          caption: 'But someone else was still moving.',
          camera: { from: [0, 2, 1.12], to: [0, -1, 1.03] },
          seconds: 4.5,
        },
        {
          art: 'c1-sable-shift',
          caption: 'And she could shift.',
          camera: { from: [-2, 0, 1.02], to: [2, 0, 1.1] },
          seconds: 4,
        },
      ],
    },
    {
      id: 'c1-boss-gatekeeper',
      chapter: 1,
      kind: 'boss',
      title: 'The Gatekeeper · Introduction',
      level: 'c1-10',
      panels: [
        {
          art: 'c1-gk-gate',
          caption: "For a hundred years it watched over Halcyon's gate.",
          camera: { from: [0, 4, 1.12], to: [0, -2, 1.02] },
          seconds: 4.5,
        },
        {
          art: 'c1-gk-face',
          caption: 'It had never once looked down.',
          camera: { from: [0, 0, 1.02], to: [0, 0, 1.12] },
          seconds: 4,
        },
        {
          art: 'c1-gk-turn',
          caption: 'Tonight, it did.',
          camera: { from: [2, 0, 1.1], to: [-2, 1, 1.02] },
          seconds: 4,
        },
      ],
    },
    {
      id: 'c1-end',
      chapter: 1,
      kind: 'ending',
      title: 'Dead Air · Ending',
      level: 'c1-10',
      panels: [
        {
          art: 'c1-end-fallen',
          caption: 'The Gatekeeper fell. It never reached the ground.',
          camera: { from: [-2, 2, 1.1], to: [2, -1, 1.02] },
        },
        {
          art: 'c1-end-plate',
          caption: 'Halcyon stopped. Every roof, every bell, every bird, held at one instant.',
          camera: { from: [0, 0, 1.02], to: [0, 0, 1.1] },
        },
        {
          art: 'c1-end-sable',
          line: { who: 'sable', text: 'I told you. Every step tears it further. Stop running.' },
          camera: { from: [3, 0, 1.08], to: [-1, 0, 1.02] },
        },
        {
          art: 'c1-end-shift',
          caption: 'Kite did not stop.',
          line: { who: 'dess', text: 'Kite? Kite, answer me.' },
          camera: { from: [0, 0, 1.12], to: [0, 0, 1.02] },
          seconds: 5,
        },
        {
          art: 'c1-end-curator',
          caption: 'Somewhere very quiet, a new plate was hung.',
          line: { who: 'curator', text: 'There. Nothing in Halcyon will ever be lost again.' },
          camera: { from: [-2, 0, 1.02], to: [1, 0, 1.08] },
          seconds: 6,
        },
      ],
    },
    {
      id: 'assembly:fangs',
      chapter: 1,
      kind: 'assembly',
      title: 'Twin Fangs · Assembly',
      weapon: 'fangs',
      panels: [
        {
          art: 'asm-rise',
          caption: 'Ten shards from ten corners of Halcyon, all humming the same note.',
          seconds: 3.2,
        },
        {
          art: 'asm-orbit',
          caption: 'They remember the shape they were.',
          seconds: 3.2,
        },
        {
          art: 'asm-lock',
          caption: 'And they choose a new one.',
          seconds: 3,
        },
      ],
    },
  ],

  // ----- the Archive's story so far ----------------------------------------------------------
  sofar: [
    'On an ordinary dawn delivery, the signal died and Halcyon began to stop. The stone guardians that had stood beside the lines for a century woke and turned on anyone still moving.',
    'Kite fought up through the frozen city to restart the signal tower. Nobody answered the call for help, but a runner called Sable did: she could shift, and the guardians let her pass.',
    'At the crown, Kite brought down the Gatekeeper. Sable warned that every step tears something further; a calm voice told Halcyon to hold still, and it did. Kite shifted out as the city became a plate.',
  ],
};
