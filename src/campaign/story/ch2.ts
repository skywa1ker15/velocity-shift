/**
 * Chapter 2 · Undertow (Maren): every word the chapter says.
 *
 * Tone (docs/campaign/01): warm, dry, unsentimental. Bram is gruff and kind and keeps records nobody
 * asked for; Dess is further away than she was in Halcyon; Kite says little. No villain speeches.
 * At most eight comms a level, twenty words a line.
 *
 * The arc, and what it answers:
 *   2-1  Maren in a year of rain; Sable's trail leads to the ferries; Bram.
 *   2-2  the drowned library: the catalogue of everyone who ran the First Line; one name torn out.
 *   2-3  the barges through the blockade.
 *   2-4  inside the frozen wave: people held mid-fall (the first plated people Kite walks among).
 *   2-5  the pump works push stasis into the water.
 *   2-6  down the main drain to the old city.
 *   2-7  the lighthouse beam burns through stasis.
 *   2-8  the held-back flood comes all at once.
 *   2-9  Voss's vault: the First Runner had a name (who is the Curator? answered).
 *   2-10 the Tidemother; the shards are pieces of each world's Keystone (answered); Sable pulls Kite
 *        out of the water and is gone.
 *
 * Comms cue ids are the ones the level files place (src/levels/campaign/c2-*); this file's words
 * replace the level files' drafts when a zone is built (story/index.ts applyStory).
 */
import type { ChapterStory } from './types';

export const CH2: ChapterStory = {
  chapter: 2,

  // ----- comms ---------------------------------------------------------------------------------
  comms: {
    'c2-01': {
      lines: {
        'c2-01-start': {
          who: 'dess',
          text: "Maren. It's rained here for a year, Kite. Sable's trail goes down toward the ferries.",
        },
        'c2-01-rods': {
          who: 'dess',
          text: 'Those rods are the only thing on these roofs the storm likes. Give them room.',
        },
        'c2-01-down': {
          who: 'dess',
          text: 'Wire quarter next. If anything up there points at you, it is not a weathervane.',
        },
        'c2-01-lancers': {
          who: 'dess',
          text: 'Lancers on the balconies. A line on you means a shot. Get off it, or behind something.',
        },
        'c2-01-quay': {
          who: 'dess',
          text: 'Ferry quay at the bottom. Bram runs the boats, if he is still running anything.',
        },
        'c2-01-bram': {
          who: 'bram',
          text: "You're the runner Dess keeps talking about. Get aboard. Mind the water, it bites now.",
        },
      },
    },
    'c2-02': {
      lines: {
        'c2-02-start': {
          who: 'bram',
          text: 'The great library. Its catalogue names everyone who ever ran the First Line. I kept it dry.',
        },
        'c2-02-drain': {
          who: 'kite',
          text: 'The water is going down. Something on the floor is getting up.',
        },
        'c2-02-map': {
          who: 'dess',
          text: "A painted sea on the ceiling. Look up before you drain the room. You won't reach it after.",
        },
        'c2-02-catalogue': {
          who: 'bram',
          text: 'The First Line was run by one man. The card with his name is torn out. Of course it is.',
        },
      },
    },
    'c2-03': {
      lines: {
        'c2-03-start': {
          who: 'bram',
          text: 'Four barges, one blockade. Keep the Still off my decks and I will get you to the lock.',
        },
        'c2-03-cast': { who: 'bram', text: 'Casting off. Low bridges ahead. Mind your head. Mind my paint.' },
        'c2-03-blockade': {
          who: 'dess',
          text: 'Blockade round the bend. Boarding lines on the bridges. Cut them and the barges get through.',
        },
        'c2-03-buoy': {
          who: 'bram',
          text: 'That buoy was never ours. Something on it is glowing. Long jump, if you want it.',
        },
        'c2-03-fill': { who: 'bram', text: 'That is the sluice. Hold on to something. Up we go.' },
        'c2-03-through': {
          who: 'bram',
          text: 'Gates open. The barges are through. I owe you a dry bed, runner.',
        },
      },
    },
    'c2-04': {
      lines: {
        'c2-04-start': {
          who: 'dess',
          text: "Kite, I can't hear the rain on your line. I can't hear anything. Has it stopped?",
        },
        'c2-04-inside': {
          who: 'kite',
          text: 'There are people in the water. Not moving. Just caught, like a photograph.',
        },
        'c2-04-crest': {
          who: 'dess',
          text: "Top of the wave. From up there you can see the pump works, and how far it's spread.",
        },
      },
    },
    'c2-05': {
      lines: {
        'c2-05-start': {
          who: 'dess',
          text: 'Pump works. Three hearts push stasis into the water. Break all three and Maren can breathe.',
        },
        'c2-05-turbine': {
          who: 'dess',
          text: 'Something glowing in the turbine drum. Get it before the turbine turns again.',
        },
        'c2-05-skimmers': {
          who: 'dess',
          text: 'Flyers. They dive once they stop dead in the air. Step off the line, then cut.',
        },
        'c2-05-two': {
          who: 'dess',
          text: 'Two down. The last heart is at the outfall, where it all goes into the sea.',
        },
        'c2-05-done': {
          who: 'dess',
          text: "That's all three. The water's moving again. Now find the drain down to the old city.",
        },
      },
    },
    'c2-06': {
      lines: {
        'c2-06-start': {
          who: 'bram',
          text: 'The main drain. Three hundred metres down to the old city. Nobody has been down in years.',
        },
        'c2-06-skimmers': {
          who: 'dess',
          text: 'Skimmers nest in the shaft. They come up out of the dark below you.',
        },
        'c2-06-culvert': {
          who: 'dess',
          text: "There's a culvert behind that water, and something glowing in it. Ride the water down.",
        },
        'c2-06-down': {
          who: 'bram',
          text: 'You made the bottom. The old city is through that hatch. Then the lighthouse.',
        },
      },
    },
    'c2-07': {
      lines: {
        'c2-07-start': {
          who: 'bram',
          text: 'The harbour light. Turn its beam on the barriers and it burns through stasis like fog.',
        },
        'c2-07-burn': {
          who: 'dess',
          text: 'Look at that. It burns the stasis right off. Two more barriers.',
        },
        'c2-07-lamp': { who: 'kite', text: 'Lamp room. The keeper left in a hurry. His log is still open.' },
        'c2-07-cellar': {
          who: 'dess',
          text: 'Light is coming up through the cottage floor. Something down there catches the beam.',
        },
        'c2-07-done': {
          who: 'bram',
          text: 'All three barriers down. And Kite, the sea wall is groaning. Run.',
        },
      },
    },
    'c2-08': {
      lines: {
        'c2-08-start': {
          who: 'bram',
          text: 'Everything the stasis held back is coming in at once. Get high, Kite. Now.',
        },
        'c2-08-climb': {
          who: 'dess',
          text: "It's coming up the stairwell behind you. Don't stop on a landing.",
        },
        'c2-08-still': {
          who: 'kite',
          text: 'The Still are holding the stair. They want the flood to have us.',
        },
        'c2-08-last': {
          who: 'dess',
          text: 'Last climb. The high quarter is above the old flood line. Keep going.',
        },
        'c2-08-safe': {
          who: 'bram',
          text: "You're above it. Look back, Kite. That was Maren's whole low town.",
        },
      },
    },
    'c2-09': {
      lines: {
        'c2-09-start': {
          who: 'dess',
          text: "This vault isn't on any of my maps. It's older than the Undertow.",
        },
        'c2-09-door': {
          who: 'kite',
          text: "The door's carved with a runner. Someone ran here long before us.",
        },
        'c2-09-echo': {
          who: 'dess',
          text: 'That light is a recording of a runner. The floor only holds where he ran. Keep up.',
        },
        'c2-09-voss': {
          who: 'curator',
          text: 'You found my old runs. I was fast once. Then I learned what speed costs.',
        },
      },
    },
    'c2-10': {
      lines: {
        'c2-10-start': {
          who: 'bram',
          text: "The old amphitheatre. The pumps' heart is down in its pool. So is the storm.",
        },
        'c2-10-see': null,
        'c2-10-hoses': {
          who: 'dess',
          text: 'Three intake hoses feed it. Cut them and it chokes. Mind the beam.',
        },
        'c2-10-choke': {
          who: 'bram',
          text: "It's choking, and pulling the whole harbour in to make up for it. The water's rising.",
        },
        'c2-10-wreck': { who: 'kite', text: 'Lancers on the wreckage. And it is watching from the water.' },
        'c2-10-mirror': {
          who: 'dess',
          text: "The rim mirror. Cut it loose and it'll throw the lighthouse beam onto her.",
        },
        'c2-10-vortex': {
          who: 'bram',
          text: "The casing's split. It's draining the pool to save itself. It's going down.",
        },
        'c2-10-slide': {
          who: 'dess',
          text: 'Slide it, Kite. Its core is at the bottom, and it cannot hide it now.',
        },
        'c2-10-rain': { who: 'kite', text: "Listen. The rain's stopped. First time since the Undertow." },
      },
    },
  },

  // ----- pages ---------------------------------------------------------------------------------
  pages: [
    {
      id: 'c2-02-card-1',
      level: 'c2-02',
      kind: 'card',
      title: 'Catalogue card, the stacks',
      text: 'Runners of the First Line, volume one, shelved by year of first delivery. Please return wet volumes to the ferryman.',
    },
    {
      id: 'c2-02-card-2',
      level: 'c2-02',
      kind: 'card',
      title: 'Catalogue card, the stacks',
      text: 'Marta Ilse, second runner, carried the first letter between Halcyon and Maren. She ran it in under an hour.',
    },
    {
      id: 'c2-02-card-6',
      level: 'c2-02',
      kind: 'card',
      title: 'Catalogue card, the stacks',
      text: 'Odun Brae, eleventh runner, retired to keep bees. His last delivery is listed as "a jar of honey, to myself".',
    },
    {
      id: 'c2-02-card-3',
      level: 'c2-02',
      kind: 'card',
      title: 'Catalogue card, the map room',
      text: 'Charts of the Strata as the first runners drew them: six worlds, and a seventh crossed out in a careful hand.',
    },
    {
      id: 'c2-02-card-4',
      level: 'c2-02',
      kind: 'card',
      title: 'Catalogue card, the map room',
      text: 'Route guardians: see Relay accounts, not runners. The runners were not consulted.',
    },
    {
      id: 'c2-02-card-5',
      level: 'c2-02',
      kind: 'card',
      title: 'Catalogue card, the rotunda',
      text: 'First runner of the First Line: card removed. A note in Bram\'s hand says "ask me, not the drawer".',
    },
    {
      id: 'c2-04-scene-1',
      level: 'c2-04',
      kind: 'notice',
      title: 'Shop sign, inside the wave',
      text: 'Closed for the flood, back when the water goes down. It did not go down.',
    },
    {
      id: 'c2-04-scene-2',
      level: 'c2-04',
      kind: 'tag',
      title: 'Luggage tag, inside the wave',
      text: 'To Halcyon by the dawn line, fragile. Under it, in a child\'s handwriting: "it is a kitten".',
    },
    {
      id: 'c2-04-scene-3',
      level: 'c2-04',
      kind: 'notice',
      title: 'Tram notice, inside the wave',
      text: 'The harbour tram will not stop at the low quarter until further notice. The tram is still there, mid-stop.',
    },
    {
      id: 'c2-04-scene-4',
      level: 'c2-04',
      kind: 'letter',
      title: 'Letter, inside the wave',
      text: 'I am putting this in a bottle in case the water wins. It is a very good bottle.',
    },
    {
      id: 'c2-04-scene-5',
      level: 'c2-04',
      kind: 'mural',
      title: 'Chalk on the crest',
      text: 'Someone climbed the wave before it stopped and chalked a runner on the glass, arms out, mid-leap.',
    },
    {
      id: 'c2-05-note',
      level: 'c2-05',
      kind: 'notice',
      title: 'Work order, the galleries',
      text: 'Pumps to run in reverse from tonight, by order of the Still. Nobody here signed it.',
    },
    {
      id: 'c2-07-log',
      level: 'c2-07',
      kind: 'log',
      title: "Keeper's log, the lamp room",
      text: 'The beam burns through the glass that holds the harbour. I have turned it out to sea so the Still will not notice.',
    },
    {
      id: 'c2-09-plaque',
      level: 'c2-09',
      kind: 'notice',
      title: 'Plaque, the vault door',
      text: 'Here are kept the runs of the First Runner, so that no line is ever lost.',
    },
    {
      id: 'c2-09-log-1',
      level: 'c2-09',
      kind: 'log',
      title: "Runner's log, the memory rooms",
      text: 'First line run today, Halcyon to Maren and back, and the Weave sang under my feet. I will never be so fast again.',
    },
    {
      id: 'c2-09-log-2',
      level: 'c2-09',
      kind: 'log',
      title: "Runner's log, the memory rooms",
      text: 'There is fraying where I ran most, so I asked the Relay to slow the lines. They asked me to run faster.',
    },
    {
      id: 'c2-09-log-3',
      level: 'c2-09',
      kind: 'log',
      title: "Runner's log, the memory rooms",
      text: 'My home has started to come apart at the seams. If I cannot mend it, I can at least make it hold still.',
    },
    {
      id: 'c2-09-voss',
      level: 'c2-09',
      kind: 'letter',
      title: 'Letter, the inner vault',
      text: 'I have stopped running, and whoever finds this, forgive me for what I will do to keep things from being lost. Ilan Voss.',
    },
  ],

  // ----- cinematics ------------------------------------------------------------------------------
  cinematics: [
    {
      id: 'c2-open',
      chapter: 2,
      kind: 'opening',
      title: 'Undertow · Opening',
      level: 'c2-01',
      panels: [
        {
          art: 'c2-open-rain',
          caption: 'Maren, the city on the water. It has rained for a year.',
          camera: { from: [-3, 1, 1.1], to: [3, -1, 1.02] },
        },
        {
          art: 'c2-open-shift',
          caption: 'Kite followed Sable out of Halcyon, and came down in the rain.',
          camera: { from: [0, -2, 1.02], to: [0, 1, 1.1] },
        },
        {
          art: 'c2-open-wave',
          caption: 'Half the city is plated: a flood held mid-crash over the roofs.',
          line: { who: 'dess', text: 'Kite, I have you. Barely. Find Sable. Find out what is doing this.' },
          camera: { from: [2, 0, 1.08], to: [-2, 0, 1.02] },
        },
        {
          art: 'c2-open-ferry',
          caption: 'The ferries still run. One ferryman keeps them running.',
          camera: { from: [-2, 0, 1.02], to: [1, -1, 1.1] },
          seconds: 5,
        },
      ],
    },
    {
      id: 'c2-boss-tide',
      chapter: 2,
      kind: 'boss',
      title: 'Tidemother · Introduction',
      level: 'c2-10',
      panels: [
        {
          art: 'c2-tm-pool',
          caption: 'The old amphitheatre, where Maren used to watch the regattas.',
          camera: { from: [0, 2, 1.1], to: [0, -1, 1.02] },
          seconds: 4.5,
        },
        {
          art: 'c2-tm-rise',
          caption: "Its pool was the pump works' heart. Something has made a home in it.",
          camera: { from: [-2, 3, 1.02], to: [1, -2, 1.12] },
          seconds: 5,
        },
        {
          art: 'c2-tm-mouth',
          caption: 'The Tidemother. The engine that drowned Maren.',
          camera: { from: [0, 0, 1.02], to: [0, 0, 1.12] },
          seconds: 4.5,
        },
      ],
    },
    {
      id: 'c2-end',
      chapter: 2,
      kind: 'ending',
      title: 'Undertow · Ending',
      level: 'c2-10',
      panels: [
        {
          art: 'c2-end-clear',
          caption: 'The rain stopped. For a moment, Maren was only a city by the sea.',
          camera: { from: [-2, 1, 1.1], to: [2, -1, 1.02] },
        },
        {
          art: 'c2-end-sable',
          caption: 'The drain took Kite under. A hand took Kite out.',
          line: { who: 'sable', text: 'You keep breaking things that hold the world together. Stop.' },
          camera: { from: [2, 0, 1.02], to: [-1, 0, 1.1] },
        },
        {
          art: 'c2-end-plate',
          caption: 'Then Maren held still, and the shard Kite carried hummed: a piece of its Keystone.',
          line: { who: 'bram', text: 'Go on, runner. I will keep the records. Someone has to.' },
          camera: { from: [0, 0, 1.12], to: [0, 0, 1.02] },
          seconds: 6,
        },
      ],
    },
    {
      id: 'assembly:caster',
      chapter: 2,
      kind: 'assembly',
      title: 'Arc Caster · Assembly',
      weapon: 'caster',
      panels: [
        { art: 'asm-rise', caption: 'Ten shards from the drowned city, still wet with rain.', seconds: 3.2 },
        {
          art: 'asm-orbit',
          caption: 'They gather into a cell, and the cell begins to charge.',
          seconds: 3.2,
        },
        { art: 'asm-lock', caption: 'Run, and it fills.', seconds: 3 },
      ],
    },
  ],

  // ----- the Archive's story so far ----------------------------------------------------------
  sofar: [
    'Kite followed Sable out of plated Halcyon into Maren, a city of canals under a year of rain, half of it held mid-flood by the Still.',
    'With Bram the ferryman, Kite broke the pumps that fed the stasis and found the vault of the First Runner: Ilan Voss, the Curator.',
    'In the amphitheatre Kite broke the Tidemother and the rain stopped. Sable pulled Kite from the water and was gone, and Maren plated.',
  ],
};
