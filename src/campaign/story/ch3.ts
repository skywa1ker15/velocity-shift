/**
 * Chapter 3 · The Foundry of Hours (Emberlock): every word the chapter says.
 *
 * Tone (docs/campaign/01): warm, dry, unsentimental. Dess is worried and hides it in facts; Sable
 * is on the intercom and does not explain herself; Kite says little. No villain speeches. At most
 * eight comms a level, twenty words a line.
 *
 * The arc, and what it answers:
 *   3-1  the supply line ends on Emberlock's slag coast; the first Forgehand.
 *   3-2  in by the ore belts.
 *   3-3  a Warden shipment leaving the yard: uncoupled.
 *   3-4  Line Nine, where the Wardens are built; four stations broken.
 *   3-5  up the bellows to the clock level.
 *   3-6  the foundry's clock set every clock in the city; the Relay's clocks stop answering.
 *   3-7  the crucible breaches: someone opened it.
 *   3-8  Sable admits it on the intercom; the whole catalogue in the proving ground.
 *   3-9  the ledger room: the Relay ordered the first Wardens (answered).
 *   3-10 Regent Anvil on his forge; the Keystone; the Breaker.
 *
 * Comms cue ids are the ones the level files place (src/levels/campaign/c3-*); this file's words
 * replace the level files' drafts when a zone is built (story/index.ts applyStory).
 */
import type { ChapterStory } from './types';

export const CH3: ChapterStory = {
  chapter: 3,

  // ----- comms ---------------------------------------------------------------------------------
  comms: {
    'c3-01': {
      lines: {
        'c3-01-start': {
          who: 'dess',
          text: 'Emberlock. The Wardens are built somewhere in there. The supply line ends on this beach.',
        },
        'c3-01-vents': { who: 'dess', text: 'The vents breathe out hard enough to throw you. Use them.' },
        'c3-01-forgehand': {
          who: 'dess',
          text: 'That one is iron all down the front. Jump its slam and hit it from behind.',
        },
        'c3-01-in': { who: 'kite', text: 'The ore goes in here. So do I.' },
        'c3-01-hold': { who: 'dess', text: "That barge's deck is crust. Something in its hold is glowing." },
      },
    },
    'c3-02': {
      lines: {
        'c3-02-rails': {
          who: 'dess',
          text: 'The bucket track is narrow. Keep your line and it carries you.',
        },
        'c3-02-stalkers': {
          who: 'dess',
          text: 'Stalkers off the belts. The little one mends them. Take it first.',
        },
        'c3-02-start': { who: 'dess', text: 'Everything goes in on the belts. Ride them where they go.' },
        'c3-02-press': { who: 'dess', text: 'The presses glow before they drop. Go on the glow fading.' },
        'c3-02-heat': { who: 'kite', text: 'It gets hotter the higher it goes.' },
        'c3-02-up': { who: 'dess', text: 'Smelter level. The heat readings are off my scale.' },
      },
    },
    'c3-03': {
      lines: {
        'c3-03-cut': { who: 'dess', text: 'Both chains. Cut them and the whole train rolls back.' },
        'c3-03-gone': { who: 'kite', text: 'That shipment is not going anywhere.' },
        'c3-03-turrets': {
          who: 'dess',
          text: 'Turrets. They paint a line before they fire. Step out of it.',
        },
        'c3-03-escort-down': { who: 'kite', text: 'Escort down. Now the couplings.' },
        'c3-03-start': {
          who: 'dess',
          text: 'There. Flatcars of Warden frames, coupled up to leave. Cut them loose.',
        },
      },
    },
    'c3-04': {
      lines: {
        'c3-04-catwalk': { who: 'kite', text: 'They hang them up like coats. Hundreds of them.' },
        'c3-04-stopped': { who: 'dess', text: 'Line Nine has stopped. Every frame on it just went dark.' },
        'c3-04-tinkers': {
          who: 'dess',
          text: 'Tinkers. They keep the others running. Turrets on the racks.',
        },
        'c3-04-start': {
          who: 'dess',
          text: 'Line Nine. Four stations build the Wardens. Break the cores and it stops.',
        },
        'c3-04-core': { who: 'dess', text: 'The core is the glowing part. Hit it on the way past.' },
      },
    },
    'c3-05': {
      lines: {
        'c3-05-skimmers': { who: 'dess', text: 'Skimmers ride the draught. Hit them as they come down.' },
        'c3-05-start': {
          who: 'dess',
          text: 'The bellows push air up to the fires. Ride it up to the clock level.',
        },
        'c3-05-plates': {
          who: 'dess',
          text: 'Plates drop between the chambers on the exhale. Wait for the inhale.',
        },
        'c3-05-clock': { who: 'kite', text: 'I can hear it ticking from here.' },
      },
    },
    'c3-06': {
      lines: {
        'c3-06-past': { who: 'kite', text: 'Every hand in here stopped at the same minute.' },
        'c3-06-lever': { who: 'dess', text: 'One set. The hour bridge moved. Two more.' },
        'c3-06-start': {
          who: 'dess',
          text: 'The foundry keeps its own clock. The Relay clocks stopped answering me an hour ago.',
        },
        'c3-06-curator': {
          who: 'curator',
          text: 'Every clock in the city was set by this one. Mind the hour',
        },
        'c3-06-patrol': { who: 'dess', text: 'A patrol. Light, but they will call for more if you dawdle.' },
      },
    },
    'c3-07': {
      lines: {
        'c3-07-doors': { who: 'dess', text: 'You are through. The doors sealed behind you. Breathe.' },
        'c3-07-start': {
          who: 'dess',
          text: 'The crucible just breached. Kite, run. The blast doors are the only way out.',
        },
        'c3-07-opened': { who: 'kite', text: 'Crucibles do not open themselves. Someone did this.' },
        'c3-07-ladle': { who: 'dess', text: 'Do not stop. Whatever you do, do not stop.' },
      },
    },
    'c3-08': {
      lines: {
        'c3-08-start': {
          who: 'dess',
          text: 'Test chambers. The doors behind you just locked. That was not me.',
        },
        'c3-08-sable': {
          who: 'sable',
          text: 'It was me. I opened the crucible too. You were meant to be slower.',
        },
        'c3-08-done': { who: 'sable', text: 'Good. Then come and see what the Regent makes of you.' },
        'c3-08-catalogue': { who: 'sable', text: 'The whole catalogue, Kite. Show me what you are.' },
      },
    },
    'c3-09': {
      lines: {
        'c3-09-start': {
          who: 'dess',
          text: 'The causeway to the forge. Three gate engines drive it. Break all three.',
        },
        'c3-09-one': { who: 'dess', text: 'One span stopped. The pistons on it just went slack.' },
        'c3-09-relay': {
          who: 'kite',
          text: 'The Relay ordered them. Our own clocks signed for the Wardens.',
        },
        'c3-09-elite': { who: 'dess', text: 'Elite Forgehands. Same trick: get behind them.' },
      },
    },
    'c3-10': {
      lines: {
        'c3-10-keystone': { who: 'kite', text: 'The Keystone. It is warm, like it has been waiting for me.' },
        'c3-10-fall': { who: 'dess', text: 'He is down. The whole forge is going quiet.' },
        'c3-10-start': {
          who: 'dess',
          text: 'The forge. Regent Anvil runs every line in Emberlock from that platform.',
        },
        'c3-10-plates': {
          who: 'dess',
          text: 'Three locks hold the presses up. Break them and they drop on his forge. Jump the shockwaves.',
        },
        'c3-10-phase2': {
          who: 'dess',
          text: 'The presses hit him. He is flooding the forge to cool off. The metal is rising.',
        },
        'c3-10-menders': {
          who: 'dess',
          text: 'Tinkers, coming to mend him. Do not let them reach the forge.',
        },
        'c3-10-phase3': {
          who: 'kite',
          text: 'He is still standing. He is coming into the crucible after me.',
        },
      },
    },
  },
  // ----- pages ---------------------------------------------------------------------------------
  pages: [
    {
      id: 'c3-01-manifest',
      level: 'c3-01',
      kind: 'ledger',
      title: 'Manifest, a beached ore barge',
      text: 'Ore, forty tons; brass, twelve; clockwork, crated, nine, for the Relay at Halcyon. Do not open in the rain.',
    },
    {
      id: 'c3-03-dispatch',
      level: 'c3-03',
      kind: 'log',
      title: "Dispatcher's log, signal gantry",
      text: "Frames for Maren went out on the six o'clock, and it never comes back empty. I stopped asking what it brings.",
    },
    {
      id: 'c3-04-sheet',
      level: 'c3-04',
      kind: 'notice',
      title: "Order sheet, the foreman's office",
      text: 'Line Nine to run without stopping until the order is filled. The order gives no number of units, only a date.',
    },
    {
      id: 'c3-06-note',
      level: 'c3-06',
      kind: 'letter',
      title: "Clockmaker's note, the pendulum hall",
      text: 'Every clock in the city takes its time from this one, and if it stops, so will they. Wind it for me.',
    },
    {
      id: 'c3-09-ledger',
      level: 'c3-09',
      kind: 'ledger',
      title: 'Ledger, the side galleries',
      text: 'First Wardens, twelve, for the safekeeping of the First Line. Ordered and paid for by the Relay, signed in its own hand.',
    },
  ],

  // ----- cinematics ------------------------------------------------------------------------------
  cinematics: [
    {
      id: 'c3-open',
      chapter: 3,
      kind: 'opening',
      title: 'The Foundry of Hours · Opening',
      level: 'c3-01',
      panels: [
        {
          art: 'c3-open-coast',
          caption: 'Emberlock: the foundry city, where the slag runs into the sea and sets as black glass.',
          camera: { from: [-3, 1, 1.1], to: [3, -1, 1.02] },
        },
        {
          art: 'c3-open-wall',
          caption: 'Every Warden in every city was made here. The stacks have never once gone out.',
          line: {
            who: 'dess',
            text: 'The supply line ends on that beach. Whatever builds them is behind that wall.',
          },
          camera: { from: [0, -2, 1.02], to: [0, 1, 1.1] },
        },
        {
          art: 'c3-open-gate',
          caption: 'Kite came down on the glass, and the glass was still warm.',
          camera: { from: [2, 0, 1.08], to: [-2, 0, 1.02] },
          seconds: 5,
        },
      ],
    },
    {
      id: 'c3-boss-anvil',
      chapter: 3,
      kind: 'boss',
      title: 'Regent Anvil · Introduction',
      level: 'c3-10',
      panels: [
        {
          art: 'c3-ra-forge',
          caption: 'The forge at the heart of Emberlock, turning slowly over its pit.',
          camera: { from: [0, 2, 1.1], to: [0, -1, 1.02] },
          seconds: 4.5,
        },
        {
          art: 'c3-ra-rise',
          caption: 'Its overseer had not stepped off it in a hundred years.',
          camera: { from: [-2, 3, 1.02], to: [1, -2, 1.12] },
          seconds: 5,
        },
        {
          art: 'c3-ra-maul',
          caption: 'Regent Anvil. Overseer of the Foundry.',
          camera: { from: [0, 0, 1.02], to: [0, 0, 1.12] },
          seconds: 4.5,
        },
      ],
    },
    {
      id: 'c3-end',
      chapter: 3,
      kind: 'ending',
      title: 'The Foundry of Hours · Ending',
      level: 'c3-10',
      panels: [
        {
          art: 'c3-end-cool',
          caption: 'The forge cooled. For the first time in a century, Emberlock was quiet.',
          camera: { from: [-2, 1, 1.1], to: [2, -1, 1.02] },
        },
        {
          art: 'c3-end-sable',
          caption: 'Sable watched from the gantry, and did not come down.',
          line: { who: 'sable', text: 'Now you know who ordered them. Ask your Relay why.' },
          camera: { from: [2, 0, 1.02], to: [-1, 0, 1.1] },
        },
        {
          art: 'c3-end-relay',
          caption: 'Far off in Halcyon, every Relay clock stood at the same minute.',
          line: {
            who: 'dess',
            text: 'Kite, come home. I need to look at something, and I need you here when I do.',
          },
          camera: { from: [0, 0, 1.12], to: [0, 0, 1.02] },
          seconds: 6,
        },
      ],
    },
    {
      id: 'assembly:breaker',
      chapter: 3,
      kind: 'assembly',
      title: 'Breaker · Assembly',
      weapon: 'breaker',
      panels: [
        { art: 'asm-rise', caption: 'Ten shards from the foundry, still hot to the touch.', seconds: 3.2 },
        {
          art: 'asm-orbit',
          caption: 'They close round a haft, and the haft takes their weight.',
          seconds: 3.2,
        },
        { art: 'asm-lock', caption: 'Swing, and the ground answers.', seconds: 3 },
      ],
    },
  ],

  // ----- the Archive's story so far ----------------------------------------------------------
  sofar: [
    'Kite followed the Wardens to Emberlock, the foundry city where they are made, and went in by the ore belts.',
    'Line Nine was broken; the crucible was opened behind Kite, and Sable admitted she opened it. In the ledgers: the Relay ordered the first Wardens.',
    'On his own forge Kite brought down Regent Anvil, and the Keystone of Emberlock became the Breaker.',
  ],
};
