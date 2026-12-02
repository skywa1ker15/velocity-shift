/**
 * Campaign metadata: the six chapters and the sixty levels. Always loaded; no geometry here.
 *
 * Source of truth: docs/campaign/02 (places) and 03 (levels). Text is taken from those documents,
 * shortened to one line each and kept free of story reveals, because level select shows it before
 * the level is played.
 *
 * Public API
 *   CHAPTERS                 the six ChapterMeta, in order
 *   CAMPAIGN_LEVELS          the sixty CampaignLevelMeta, in campaign order (c1-01 … c6-10)
 *   LEVELS_PER_CHAPTER       10
 *   chapterMeta(chapter)     one chapter
 *   chapterLevels(chapter)   its ten levels, in order
 *   campaignLevel(id)        one level, or undefined for an unknown id
 *   levelAfter(id)           the next level in campaign order, or null after c6-10
 *   rankKindOf(kind)         the rank weighting a level kind uses (docs/campaign/05)
 *   defaultPar(level)        par in seconds until the level's measured par is known (see below)
 *   types: ChapterMeta, CampaignLevelMeta, OptionalObjective
 *
 * Decisions made here (the documents leave them open):
 *  - Kind. Document 03 gives each level a free-text kind ("Chase and duel", "Conveyor maze"); it is
 *    kept as `kindLabel`. `kind` is one of the eight kinds the document defines. Where a heading
 *    names two, the kind is chosen so the campaign's mix is exactly the one document 03 states:
 *    17 traversal, 13 exploration or puzzle, 8 combat-led, 7 chase, 5 survival, 4 mixed, 6 bosses.
 *  - Rank kind follows the kind by the table in document 05 (`rankKindOf`), with no exceptions.
 *  - Secrets. Two per level; none in the six boss arenas (document 05 gives exploration no weight
 *    in a boss level's rank).
 *  - Par. Document 05 sets par "per level from an automated reference run". Until a level is built
 *    there is no such run, so `defaultPar` is 70% of the low end of the estimated time. A built
 *    level passes its measured par to scoring (ScoreContext.par); this default is a starting value.
 */
import {
  CHAPTER_WEAPON,
  levelId,
  type ChapterId,
  type LevelKind,
  type RankKind,
  type WeaponId,
} from './contract';

/**
 * Five levels a chapter: each is a long run through what were two of the original ten (their zones
 * played back to back, the world's look changing as you go), the fifth ending on the boss.
 */
export const LEVELS_PER_CHAPTER = 5;
/** The original ten-level layout each chapter's five runs are made from. */
export const SOURCE_LEVELS_PER_CHAPTER = 10;

export interface ChapterMeta {
  id: ChapterId;
  /** The chapter's title ("Dead Air"). */
  name: string;
  /** The world it is set in ("Halcyon"), and that world's epithet ("Halcyon, the relay city"). */
  place: string;
  placeTitle: string;
  tagline: string;
  description: string;
  /** The weapon this chapter's Keystone becomes. */
  weapon: WeaponId;
  /** The ids of its ten levels, in order. */
  levels: string[];
}

export interface OptionalObjective {
  /** Stable: saved in the level's record and reported in LevelResult.optionalDone. */
  id: string;
  label: string;
}

export interface CampaignLevelMeta {
  /** 'c1-01' … 'c6-10'. */
  id: string;
  chapter: ChapterId;
  /** 1 … 10 within the chapter. */
  index: number;
  name: string;
  kind: LevelKind;
  /** The kind as document 03 words it ("Chase and duel"). */
  kindLabel: string;
  rankKind: RankKind;
  /** One sentence, free of story reveals. */
  description: string;
  /** The objective line. */
  objective: string;
  /** Estimated first-playthrough time in minutes, low and high (a design target, not measured). */
  minutes: [number, number];
  /** 1 … 10. */
  difficulty: number;
  optional: [OptionalObjective, OptionalObjective];
  /** How many secret areas the level has. */
  secrets: number;
  /** Where the Keystone shard is, for the results screen when it was missed. No solution in it. */
  shardHint: string;
}

/** The rank weighting each level kind uses (the rows of the table in docs/campaign/05). */
export function rankKindOf(kind: LevelKind): RankKind {
  switch (kind) {
    case 'traversal':
    case 'chase':
      return 'traversal';
    case 'combat':
    case 'survival':
      return 'combat';
    case 'exploration':
    case 'puzzle':
      return 'exploration';
    case 'mixed':
      return 'mixed';
    case 'boss':
      return 'boss';
  }
}

const KIND_LABEL: Record<LevelKind, string> = {
  traversal: 'Traversal',
  combat: 'Combat',
  exploration: 'Exploration',
  puzzle: 'Puzzle',
  chase: 'Chase',
  survival: 'Survival',
  mixed: 'Mixed',
  boss: 'Boss',
};

/** One row of the table below: [key, label] pairs become the two optional objectives. */
interface Row {
  name: string;
  kind: LevelKind;
  /** Document 03's wording, when it differs from the plain kind name. */
  label?: string;
  minutes: [number, number];
  difficulty: number;
  description: string;
  objective: string;
  optional: [[string, string], [string, string]];
  hint: string;
}

// prettier-ignore
const ROWS: Record<ChapterId, Row[]> = {
  // ----- Chapter 1 · Dead Air (Halcyon) -----------------------------------------------------
  1: [
    {
      name: 'Last Delivery', kind: 'traversal', minutes: [7, 9], difficulty: 1,
      description: "Kite's dawn parcel run across the rooftops, on the morning the signal dies.",
      objective: 'Deliver the parcel to the Relay office.',
      optional: [['postboxes', 'Find the three postboxes'], ['garden', 'Take the roof-garden shortcut']],
      hint: 'Behind cracked brick, under the first terrace.',
    },
    {
      name: "Statues Don't Blink", kind: 'combat', minutes: [8, 10], difficulty: 2,
      description: 'The route guardians start moving, and Dess talks Kite through a first real fight.',
      objective: 'Clear all three courts to raise the aqueduct gate.',
      optional: [['untouched', 'Clear a court without being hit'], ['loft', "Find the bell-ringer's loft"]],
      hint: 'High inside the clock tower, on the stopped clock.',
    },
    {
      name: 'Aqueduct Run', kind: 'traversal', minutes: [6, 8], difficulty: 3,
      description: 'The only way to the upper city is the old aqueduct, and it is coming apart.',
      objective: 'Reach the upper sluice before the spans fall.',
      optional: [['channel', 'Ride the whole main channel without leaving the water'], ['cache', 'Find the lower-route cache']],
      hint: 'Below the channel lip, mid-span.',
    },
    {
      name: 'The Undercroft', kind: 'exploration', label: 'Exploration and puzzle', minutes: [10, 13], difficulty: 3,
      description: 'Dess routes Kite under the city, through cisterns that hold murals older than the Relay.',
      objective: 'Free four counterweights to raise the water, then ride the float to the surface.',
      optional: [['mural', 'Find the mural room'], ['shortcut', 'Take the flooded shortcut']],
      hint: 'In a fifth branch, sealed while the water is high.',
    },
    {
      name: 'Market of Echoes', kind: 'combat', label: 'Combat and destruction', minutes: [8, 11], difficulty: 4,
      description: 'The Still has planted stasis anchors in the covered market, and each one standing freezes another street.',
      objective: 'Destroy five stasis anchors.',
      optional: [['wreck', 'Break 150 objects'], ['stallholders', 'Free three frozen stallholders']],
      hint: 'Above the rotunda, from the awning roofs.',
    },
    {
      name: 'Signal Climb', kind: 'traversal', label: 'Vertical traversal', minutes: [8, 10], difficulty: 4,
      description: 'The relay spire can still call for help, if someone resets the array by hand.',
      objective: 'Reset three array junctions on the way to the top.',
      optional: [['no-lift', 'Reach the top without using a lift'], ['log', 'Find the maintenance log']],
      hint: 'On the back of the highest dish.',
    },
    {
      name: 'Sable', kind: 'chase', label: 'Chase and duel', minutes: [6, 8], difficulty: 5,
      description: 'Someone else is shifting through Halcyon, and Kite gives chase.',
      objective: 'Keep Sable in sight, then survive the duel.',
      optional: [['close', 'Never fall more than 20 m behind'], ['untouched', 'Take no damage in the duel']],
      hint: 'Off the chase line, on the cathedral.',
    },
    {
      name: 'Lockdown', kind: 'survival', minutes: [7, 9], difficulty: 5,
      description: 'Dess needs four minutes to reboot the junction that feeds the Tower.',
      objective: 'Keep the core alive through four waves.',
      // (2026-12-02: the core is no longer held (no tasks), so the run lists the traps instead)
      optional: [['traps', 'Use every trap'], ['core', 'Keep the core above half']],
      hint: 'Under the core, between waves.',
    },
    {
      name: 'The Long Stair', kind: 'mixed', minutes: [10, 12], difficulty: 6,
      description: "The Tower's archive stair winds up through a century of delivery ledgers.",
      objective: 'Collect three seal-keys from the reading rooms and open the crown door.',
      optional: [['unseen', 'Pass every patrol unseen'], ['ledgers', 'Find the ledger pages']],
      hint: 'In the broken lift shaft, reached from above.',
    },
    {
      name: 'Gatekeeper', kind: 'boss', minutes: [8, 10], difficulty: 7,
      description: "The colossus that has stood over Halcyon's gate for a hundred years turns its head.",
      objective: 'Bring the Gatekeeper down in three phases.',
      optional: [['no-falls', 'No falls'], ['fast', 'Finish in under six minutes']],
      hint: 'In a shoulder seal. Only one of the two holds it.',
    },
  ],
  // ----- Chapter 2 · Undertow (Maren) -------------------------------------------------------
  2: [
    {
      name: 'Rainfall District', kind: 'traversal', label: 'Traversal and combat', minutes: [8, 10], difficulty: 4,
      description: "Kite follows Sable's trail into a city where it has rained for a year.",
      objective: 'Reach the ferry quay.',
      optional: [['nests', 'Silence all five Lancer nests'], ['drain', 'Take the storm-drain route']],
      hint: 'In a rooftop water tank. Cut it loose.',
    },
    {
      name: 'The Stacks', kind: 'puzzle', minutes: [10, 13], difficulty: 4,
      description: "Maren's great library is half under water, and its catalogue may say who the Curator was.",
      objective: 'Open three sluices to drain the rotunda and reach the catalogue.',
      optional: [['cards', 'Find the six catalogue cards'], ['order', 'Find the hidden reading room off the middle gallery']],
      hint: 'In the map-room ceiling, while the water is still high.',
    },
    {
      name: "Ferryman's Run", kind: 'traversal', label: 'Moving traversal', minutes: [7, 9], difficulty: 5,
      description: 'Bram agrees to run the blockade if Kite keeps the Still off his barges.',
      objective: 'Get at least two barges to the lock.',
      optional: [['convoy', 'Save all four barges'], ['dry', 'No falls into the canal']],
      hint: 'On a marker buoy at the second bend.',
    },
    {
      name: 'Frozen Wave', kind: 'exploration', minutes: [10, 12], difficulty: 4,
      description: 'Lower Maren is already plated: a flood stopped in the instant before it broke.',
      objective: 'Cross the plated zone to the pump works.',
      optional: [['scenes', 'Find the five frozen scenes'], ['tram', 'Find the sunken tram']],
      hint: 'At the crest of the wave, the highest point.',
    },
    {
      name: 'Pump Works', kind: 'combat', label: 'Sabotage', minutes: [9, 11], difficulty: 5,
      description: 'The Still pumps stasis into the water from here.',
      objective: 'Destroy the three pump hearts.',
      optional: [['overload', 'Overload the last heart with its relief valve'], ['note', "Find the foreman's note"]],
      hint: 'Inside the stopped turbine, while it is still stopped.',
    },
    {
      name: 'Blackwater Descent', kind: 'traversal', label: 'Vertical descent', minutes: [6, 8], difficulty: 6,
      description: 'The only way to the old city is down the main drain.',
      objective: 'Reach the bottom of the shaft.',
      optional: [['fast', 'Reach the bottom in under three minutes'], ['untouched', 'Take no damage on the bottom grate']],
      hint: 'In a side culvert halfway down, behind falling water.',
    },
    {
      name: 'Lighthouse Protocol', kind: 'puzzle', label: 'Puzzle and combat', minutes: [9, 12], difficulty: 6,
      description: 'The harbour light can burn through stasis, if its beam can be aimed.',
      objective: 'Aim the beam at three stasis barriers.',
      optional: [['burn', 'Burn a Lancer nest with the beam'], ['log', "Find the keeper's log"]],
      hint: "In the keeper's cellar, shown only by the beam.",
    },
    {
      name: 'Flood Line', kind: 'chase', label: 'Timed escape', minutes: [6, 8], difficulty: 7,
      description: 'The barriers fall and the held-back water comes all at once.',
      objective: 'Reach the high quarter before the water does.',
      optional: [['rescue', 'Rescue three residents'], ['dry', 'Never touch the water']],
      hint: 'In a flat on the fourth landing, with the water close behind.',
    },
    {
      name: 'Archive of the First Runner', kind: 'exploration', label: 'Story exploration', minutes: [10, 13], difficulty: 6,
      description: "A sealed vault holds the First Runner's own logs, and replays his runs as echoes.",
      objective: 'Follow four echoes to open the inner vault.',
      optional: [['echoes', 'Beat every echo'], ['logs', "Find the First Runner's logs"]],
      hint: 'Where the echo leaves the marked route.',
    },
    {
      name: 'Tidemother', kind: 'boss', minutes: [8, 10], difficulty: 8,
      description: 'The engine that drowned Maren waits in the flooded amphitheatre.',
      objective: 'Break the Tidemother in three phases.',
      optional: [['no-falls', 'No falls'], ['hoses', 'Cut all three hoses in one cycle']],
      hint: 'In an intake hose. Cut that one last, and be quick.',
    },
  ],
  // ----- Chapter 3 · The Foundry of Hours (Emberlock) ---------------------------------------
  3: [
    {
      name: 'Slag Coast', kind: 'traversal', minutes: [7, 9], difficulty: 5,
      description: 'The Wardens are built somewhere, and the supply line ends at a shore of cooling slag.',
      objective: 'Reach the intake gate.',
      optional: [['crust', 'Cross the coast without a fall'], ['manifest', 'Find the barge manifest']],
      hint: 'In the hold of a half-sunk barge.',
    },
    {
      name: 'The Intake', kind: 'puzzle', label: 'Conveyor maze', minutes: [9, 11], difficulty: 5,
      description: 'The way into the foundry is the way the ore goes.',
      objective: 'Ride the system up to the smelter level.',
      optional: [['chutes', 'Find the reject bin'], ['belts', 'Ride the intake without a fall']],
      hint: 'In the reject bin. Let the machinery put you there.',
    },
    {
      name: 'Rail Yard', kind: 'traversal', label: 'Rails', minutes: [8, 10], difficulty: 6,
      description: 'A Warden shipment is leaving, and Kite has to uncouple it.',
      objective: 'Cross the yard and uncouple the freight.',
      optional: [['airborne', 'Cross the yard without a fall'], ['page', "Find the dispatcher's page"]],
      hint: 'On a siding off the coupling run.',
    },
    {
      name: 'Assembly Line Nine', kind: 'combat', label: 'Sabotage and combat', minutes: [9, 12], difficulty: 6,
      description: 'Half-built Wardens hang from the line like coats.',
      objective: 'Break all four stations.',
      optional: [['presses', 'Clear the parts pit without a hit'], ['sheet', 'Find the order sheet']],
      hint: 'Inside an unfinished Warden on the moving line.',
    },
    {
      name: 'The Bellows', kind: 'traversal', label: 'Vertical', minutes: [7, 9], difficulty: 6,
      description: 'The foundry breathes, and the way up is on the inhale.',
      objective: 'Rise to the clock level.',
      optional: [['updrafts', 'Ride the hidden flue'], ['untouched', 'Clear the cinder chamber without a hit']],
      hint: 'Between two bellows plates, on the exhale.',
    },
    {
      name: 'Clockface', kind: 'puzzle', minutes: [11, 14], difficulty: 6,
      description: 'The foundry keeps its own time, inside a clock the size of a hall.',
      objective: 'Set the escapements to align the hour bridge.',
      optional: [['hour', 'Find the room behind the stopped hour'], ['note', "Find the clockmaker's note"]],
      hint: 'Off the hour bridge, at the tip of the hour hand.',
    },
    {
      name: 'Meltdown', kind: 'chase', minutes: [6, 8], difficulty: 7,
      description: 'The crucible breaches, and the molten flow takes the halls behind you.',
      objective: 'Outrun the molten flow to the blast doors.',
      optional: [['rails', 'Outrun the flow without a fall'], ['spare', 'Reach the blast doors inside 1:45']],
      hint: 'On a ladle hanging over the casting floor.',
    },
    {
      name: 'Proving Ground', kind: 'survival', minutes: [8, 10], difficulty: 7,
      description: 'Sealed in the test chamber, Kite gets the whole catalogue of Wardens.',
      objective: 'Survive five waves.',
      optional: [['clean-wave', 'Survive the last two waves without a hit'], ['floor', "Find Sable's observation slit"]],
      hint: 'Dropped into a fire lane between waves.',
    },
    {
      name: "Regent's Causeway", kind: 'mixed', minutes: [10, 13], difficulty: 8,
      description: 'A mile of pistons leads to the forge.',
      objective: 'Break the three gate engines.',
      optional: [['ledger', 'Find the ledger room'], ['turrets', 'Clear the gallery without a hit']],
      hint: 'Under the bridge, on the maintenance rail.',
    },
    {
      name: 'Regent Anvil', kind: 'boss', minutes: [8, 10], difficulty: 8,
      description: "The foundry's overseer waits on his own forge.",
      objective: 'Bring Regent Anvil down in three phases.',
      optional: [['shockwaves', 'Take the last phase without a shockwave hit'], ['fast', 'Beat the Regent in under seven minutes']],
      hint: 'In the rack where his hammer heads hang.',
    },
  ],
  // ----- Chapter 4 · Glass Wilds (Vireo) ----------------------------------------------------
  4: [
    {
      name: 'Prism Canyon', kind: 'traversal', minutes: [7, 9], difficulty: 6,
      description: 'There are no roads here, and Kite is looking for a way to undo a plate.',
      objective: 'Reach the canyon mouth.',
      optional: [['blooms', 'Chain five bounce blooms'], ['cairn', "Find the traveller's cairn"]],
      hint: 'At the top of a light shaft, against the wind.',
    },
    {
      name: 'The Canopy Sea', kind: 'traversal', minutes: [8, 10], difficulty: 6,
      description: 'Above the canyon lies a sea of leaves the size of courtyards.',
      objective: 'Cross to the root gate.',
      optional: [['leaves', 'Never touch an island'], ['nest', 'Find the nest']],
      hint: 'Under the largest leaf.',
    },
    {
      name: 'Refraction', kind: 'puzzle', minutes: [10, 13], difficulty: 6,
      description: 'The wilds lock their doors with light.',
      objective: 'Open the three resonance doors.',
      optional: [['beams', 'Kill five enemies with beams'], ['page', "Find the gardener's page"]],
      hint: 'Inside a crystal that one beam alone will not crack.',
    },
    {
      name: 'Hollow Roots', kind: 'exploration', minutes: [11, 14], difficulty: 7,
      description: 'Under the wilds the roots remember, and something in them speaks for the first time.',
      objective: 'Reach the root heart.',
      optional: [['hollows', 'Find all three side hollows'], ['spores', 'Take no spore damage']],
      hint: 'In the hollow you are told not to enter.',
    },
    {
      name: 'Stormglass', kind: 'combat', label: 'Combat and traversal', minutes: [8, 10], difficulty: 7,
      description: 'A crystal storm crosses the plain, and the Still marches under it.',
      objective: 'Cross the plain and break the storm rod at the ridge.',
      optional: [['unstruck', 'Never be struck by lightning'], ['lure', 'Lure lightning onto three enemies']],
      hint: 'On a lone spire that draws the lightning.',
    },
    {
      name: 'The Migration', kind: 'chase', label: 'Chase and moving traversal', minutes: [6, 8], difficulty: 7,
      description: 'The glass striders are leaving, and they know something.',
      objective: 'Stay with the herd to the far shore.',
      optional: [['lead', 'Reach the lead strider'], ['no-falls', 'No falls']],
      hint: 'On the calf that lags behind the herd.',
    },
    {
      name: 'Songless Grove', kind: 'survival', label: 'Defence', minutes: [8, 10], difficulty: 8,
      description: 'Stasis is taking the grove, and where it wins the music stops.',
      objective: 'Keep at least two heartblooms singing through four waves.',
      optional: [['all-three', 'Save all three heartblooms'], ['half', 'Let no bloom fall below half']],
      hint: 'In the central pool, while every bloom still sings.',
    },
    {
      name: 'Shatterfall', kind: 'traversal', label: 'Vertical', minutes: [7, 9], difficulty: 8,
      description: 'The way to the Chorus is a waterfall of glass.',
      objective: 'Reach the resonance bowl.',
      optional: [['no-tether', 'Use no tether'], ['fast', 'Finish in under four minutes']],
      hint: 'Behind the fall, at mid-height.',
    },
    {
      name: "Sable's Truth", kind: 'combat', label: 'Duel and story', minutes: [9, 11], difficulty: 8,
      description: 'Sable stops running, and tells Kite what the running has done.',
      objective: 'Catch her, fight her, then get both of you out.',
      optional: [['line', 'Match her line in the chase'], ['untouched', 'Take no damage in the duel']],
      hint: 'Thrown to you during the escape. Keep your speed.',
    },
    {
      name: 'The Chorus', kind: 'boss', minutes: [9, 11], difficulty: 9,
      description: 'The mind of the wilds, half plated and in pain.',
      objective: 'Bring the Chorus to rest in three phases.',
      optional: [['heads', 'Sever two heads with one beam'], ['no-falls', 'No falls']],
      hint: 'In the head that does not sing.',
    },
  ],
  // ----- Chapter 5 · The Still (the Gallery) ------------------------------------------------
  5: [
    {
      name: 'White Margin', kind: 'traversal', minutes: [7, 9], difficulty: 7,
      description: "Kite walks into the Curator's archive, and Dess's signal thins.",
      objective: 'Reach the first hall.',
      optional: [['faces', 'Find a route using every face of the cube room'], ['card', 'Find the accession card']],
      hint: 'On the back of a frame, seen only from the ceiling.',
    },
    {
      name: 'Plate I: Halcyon, 9:14', kind: 'exploration', minutes: [10, 13], difficulty: 7,
      description: 'The first city, stopped at the minute Kite left it.',
      objective: 'Reach the Relay office door.',
      optional: [['parcel', 'Find the parcel Kite never delivered'], ['scenes', 'Find the five frozen scenes']],
      hint: 'Where the parcel was addressed.',
    },
    {
      name: 'The Index', kind: 'puzzle', minutes: [10, 13], difficulty: 8,
      description: 'Every plate has a card, in a catalogue the size of a canyon.',
      objective: 'Pull the three right drawers to build a route to the reading desk.',
      optional: [['fewest', 'Solve it with the fewest pulls'], ['card', "Read Kite's own card"]],
      hint: 'In a drawer with no label.',
    },
    {
      name: 'Still Life with Storm', kind: 'traversal', label: 'Rails and timing', minutes: [7, 9], difficulty: 8,
      description: 'A thunderstorm, plated.',
      objective: 'Cross the storm.',
      optional: [['live', 'Grind a bolt while it is live'], ['no-falls', 'No falls']],
      hint: 'At the fork of the largest bolt, just after a pulse.',
    },
    {
      name: 'Conservation Wing', kind: 'combat', label: 'Rescue and combat', minutes: [9, 11], difficulty: 8,
      description: "Sable's people are being restored, and four can still be saved.",
      objective: 'Free four allies before each plating finishes.',
      optional: [['all-four', 'Save all four'], ['timers', 'Let no bay timer fall under ten seconds']],
      hint: "In the conservator's tool case, in the bay you choose last.",
    },
    {
      name: 'Negative Space', kind: 'puzzle', label: 'Traversal and puzzle', minutes: [8, 10], difficulty: 8,
      description: 'A hall where only moving things can be seen.',
      objective: 'Find the exit.',
      optional: [['moving', 'Finish without stopping'], ['door', 'Find the outline of a door that is not on the route']],
      hint: 'Somewhere only stillness reaches.',
    },
    {
      name: 'The Hour That Never Ends', kind: 'survival', minutes: [9, 12], difficulty: 9,
      description: 'A battle, plated and replayed for study.',
      objective: 'Break three loop anchors.',
      optional: [['first-loop', 'Break an anchor in the first loop'], ['clean-loop', 'Take no damage in one full loop']],
      hint: 'It appears for one loop only, late on.',
    },
    {
      name: 'Restoration Run', kind: 'chase', minutes: [6, 8], difficulty: 9,
      description: 'The Curator plates the wing with Kite and Sable still in it.',
      objective: 'Outrun the stasis front.',
      optional: [['pace', 'Never be slower than Sable'], ['no-falls', 'No falls']],
      hint: "On Sable's line, not yours.",
    },
    {
      name: "Sable's Stand", kind: 'mixed', minutes: [10, 13], difficulty: 9,
      description: 'Sable holds the door, and Kite climbs.',
      objective: 'Reach the top of the Prime Stair.',
      optional: [['no-falls', 'No falls'], ['page', "Find Sable's last page"]],
      hint: 'At the bottom, where the climb began.',
    },
    {
      name: 'Warden-Prime', kind: 'boss', minutes: [9, 11], difficulty: 9,
      description: "The Curator's perfected echo waits in a mirrored arena at the top of the stair.",
      objective: 'Defeat Warden-Prime in three phases.',
      optional: [['openers', 'Never repeat the same opener'], ['clean-phase', 'Take no damage in a phase']],
      hint: 'In the mirror itself, between phases.',
    },
  ],
  // ----- Chapter 6 · First Line (the Tear) --------------------------------------------------
  6: [
    {
      name: 'Frayed Edge', kind: 'traversal', minutes: [8, 10], difficulty: 8,
      description: 'Where the Weave ends, Kite decides to mend: not freeze, and not flee.',
      objective: 'Reach the first thaw point.',
      optional: [['one-cycle', 'Cross on a single join cycle'], ['desk', "Find the fragment of Dess's desk"]],
      hint: 'On a fragment that re-joins only once.',
    },
    {
      name: 'Thaw: Halcyon', kind: 'traversal', label: 'Relay run', minutes: [8, 10], difficulty: 8,
      description: 'Start the first city moving again.',
      objective: 'Carry the pulse to all five relay nodes before it fades.',
      optional: [['charge', 'Never drop below half charge'], ['bells', 'Ring the bells of the civic quarter']],
      hint: "In the hand of the parcel's recipient.",
    },
    {
      name: 'Thaw: Maren', kind: 'chase', minutes: [7, 9], difficulty: 8,
      description: 'The frozen wave lets go.',
      objective: 'Ride the wave to the sea gate and open it.',
      optional: [['crest', 'Stay on the crest'], ['page', "Find Bram's last page"]],
      hint: 'On a barge carried by the wave.',
    },
    {
      name: 'Thaw: Emberlock', kind: 'combat', label: 'Puzzle and combat', minutes: [10, 13], difficulty: 9,
      description: 'Run the foundry backwards.',
      objective: 'Reverse four lines so the foundry dismantles its own Wardens.',
      optional: [['no-stalls', 'Let no line stall'], ['unmade', 'Unmake fifty Wardens']],
      hint: 'It comes back down the line.',
    },
    {
      name: 'Thaw: Vireo', kind: 'traversal', minutes: [8, 10], difficulty: 9,
      description: 'The wilds grow back as fast as Kite can run.',
      objective: 'Reach the old resonance bowl.',
      optional: [['green', 'Never let the path wither'], ['seedling', "Wake the Chorus's seedling"]],
      hint: 'At the end of a branch that grows only at top speed.',
    },
    {
      name: 'The Relay', kind: 'survival', label: 'Story and defence', minutes: [10, 13], difficulty: 9,
      description: "The Relay's own hall, plated with Dess inside.",
      objective: 'Thaw the hall, then hold it while Dess restarts dispatch.',
      optional: [['minutes', "Find the vault's sealed minutes"], ['dess', 'Let Dess take no damage']],
      hint: 'In a desk drawer. Dess says which.',
    },
    {
      name: "The Curator's Garden", kind: 'exploration', minutes: [10, 13], difficulty: 8,
      description: "The Curator's first plate: a home, perfect, and fading.",
      objective: 'Find the three things he kept.',
      optional: [['untouched', 'Leave everything as you found it'], ['note', 'Find his first delivery note']],
      hint: 'On the sundial that casts no shadow.',
    },
    {
      name: 'Zero Plate Ascent', kind: 'mixed', label: 'Gauntlet', minutes: [12, 15], difficulty: 10,
      description: "The climb to the Curator: five trials, each built on one world's rules.",
      objective: 'Clear all five trials.',
      optional: [['matched', 'Clear each trial with its matching weapon'], ['no-deaths', 'No deaths']],
      hint: 'In five pieces, one in each trial.',
    },
    {
      name: 'The First Line', kind: 'chase', label: 'Race', minutes: [6, 8], difficulty: 9,
      description: 'Re-run the route the First Runner ran a century ago, against his echo.',
      objective: 'Finish ahead of the echo.',
      optional: [['margin', 'Beat the echo by five seconds'], ['speed', 'Never drop below 15 m/s']],
      hint: 'Where the echo stumbles, once.',
    },
    {
      name: 'The Curator', kind: 'boss', label: 'Final boss', minutes: [12, 15], difficulty: 10,
      description: 'The First Runner, at the Zero Plate.',
      objective: 'Face the Curator through four phases.',
      optional: [['no-deaths', 'No deaths'], ['arsenal', 'Take every phase with a different weapon']],
      hint: 'In his hand. Reach him before he closes it.',
    },
  ],
};

const CHAPTER_IDS: readonly ChapterId[] = [1, 2, 3, 4, 5, 6];

const CHAPTER_TEXT: Record<ChapterId, Omit<ChapterMeta, 'id' | 'weapon' | 'levels'>> = {
  1: {
    name: 'Dead Air',
    place: 'Halcyon',
    placeTitle: 'Halcyon, the relay city',
    tagline: 'The morning the signal died.',
    description:
      'A sunlit hill city of sandstone, tiled roofs, aqueducts and signal spires. The Stall arrives mid-delivery, and Kite fights up through the city to restart the signal tower.',
  },
  2: {
    name: 'Undertow',
    place: 'Maren',
    placeTitle: 'Maren, the drowned archive',
    tagline: 'A year of rain, and a flood held mid-crash.',
    description:
      "A canal city in permanent rain, its lower half under black water and its lowest streets inside a wave frozen as it broke. Somewhere in its records is the Curator's name.",
  },
  3: {
    name: 'The Foundry of Hours',
    place: 'Emberlock',
    placeTitle: 'Emberlock, the foundry of hours',
    tagline: 'It never stops, and it keeps its own time.',
    description:
      'A machine the size of a city on a coast of cooling slag: conveyor halls, rail yards, bellows shafts and a clock. This is where the Wardens are built.',
  },
  4: {
    name: 'Glass Wilds',
    place: 'Vireo',
    placeTitle: 'Vireo, the glass wilds',
    tagline: 'No streets. No straight lines.',
    description:
      'A wilderness of crystal canyons, floating islands and luminous growth that sings. Kite comes looking for a way to undo a plate, and finds that Sable has stopped running.',
  },
  5: {
    name: 'The Still',
    place: 'The Gallery',
    placeTitle: "The Gallery, the Curator's archive",
    tagline: 'Every stopped world, hung on a white wall.',
    description:
      'Plated worlds hung as vast dioramas in a white void, with catalogue halls between them. Down is negotiable here, and the plates are fading.',
  },
  6: {
    name: 'First Line',
    place: 'The Tear',
    placeTitle: 'The Tear, the frayed edge of the Weave',
    tagline: 'Mend. Not freeze, and not flee.',
    description:
      'Pieces of all five worlds drift, collide and re-form at the edge of the Weave. Kite thaws each world in turn, then re-runs the First Line.',
  },
};

/** 70% of the low estimate, in whole seconds. A starting value: see the note at the top. */
export const defaultPar = (level: CampaignLevelMeta): number => Math.round(level.minutes[0] * 60 * 0.7);

function buildLevel(chapter: ChapterId, i: number, r: Row): CampaignLevelMeta {
  const id = levelId(chapter, i + 1);
  const opt = (o: [string, string]): OptionalObjective => ({ id: `${id}-${o[0]}`, label: o[1] });
  return {
    id,
    chapter,
    index: i + 1,
    name: r.name,
    kind: r.kind,
    kindLabel: r.label ?? KIND_LABEL[r.kind],
    rankKind: rankKindOf(r.kind),
    description: r.description,
    objective: r.objective,
    minutes: r.minutes,
    difficulty: r.difficulty,
    optional: [opt(r.optional[0]), opt(r.optional[1])],
    secrets: r.kind === 'boss' ? 0 : 2,
    shardHint: r.hint,
  };
}

/** The original level a source row was (`c2-07`), for ids the zones were written with. */
export const sourceLevelId = (chapter: ChapterId, sourceIndex: number) => levelId(chapter, sourceIndex);
/** The five-level run that holds an original level: 'c2-07' → 'c2-04'. */
export function mergedLevelId(sourceId: string): string {
  const m = /^c(\d)-(\d\d)$/.exec(sourceId);
  // chapters 4 to 6 were written as five runs from the start: their ids are already runs
  if (!m || Number(m[1]) > 3) return sourceId;
  const n = Number(m[2]);
  return levelId(Number(m[1]) as ChapterId, Math.ceil(n / 2));
}
/** The two original levels a run is made of. */
export function sourceLevelsOf(id: string): [string, string] {
  const m = /^c(\d)-(\d\d)$/.exec(id)!;
  const c = Number(m[1]) as ChapterId,
    k = Number(m[2]);
  return [sourceLevelId(c, 2 * k - 1), sourceLevelId(c, 2 * k)];
}

/** Two original rows made into one run. */
function mergeRows(chapter: ChapterId, k: number, a: Row, b: Row): CampaignLevelMeta {
  const id = levelId(chapter, k);
  const [ia, ib] = sourceLevelsOf(id);
  const boss = b.kind === 'boss';
  const kind: LevelKind = boss ? 'boss' : a.kind === b.kind ? a.kind : 'mixed';
  const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  return {
    id,
    chapter,
    index: k,
    name: boss ? b.name : a.name,
    kind,
    kindLabel: boss
      ? 'Run and boss'
      : a.kind === b.kind
        ? (a.label ?? KIND_LABEL[a.kind])
        : 'Run: ' + KIND_LABEL[a.kind] + ' into ' + lower(KIND_LABEL[b.kind]),
    rankKind: rankKindOf(kind),
    description: `${a.description} Then, further on: ${lower(b.description)}`,
    objective: `${a.objective.replace(/\.$/, '')}, then ${lower(b.objective)}`,
    minutes: [a.minutes[0] + b.minutes[0], a.minutes[1] + b.minutes[1]],
    difficulty: Math.max(a.difficulty, b.difficulty),
    // the zones keep the ids they were written with: the first source level's first objective and
    // the second's first
    optional: [
      { id: `${ia}-${a.optional[0][0]}`, label: a.optional[0][1] },
      { id: `${ib}-${b.optional[0][0]}`, label: b.optional[0][1] },
    ],
    secrets: 2,
    shardHint: `${a.hint} (or further on: ${lower(b.hint)})`,
  };
}

/**
 * Each run's own words: name, one-sentence description, objective line and shard hint. Written
 * for the runs as they are built (two original levels back to back in Chapters 1 to 3; the
 * generated runs in Chapters 4 to 6), so nothing promises what a run does not have.
 */
const RUN_TEXT: Record<string, [name: string, description: string, objective: string, hint: string]> = {
  'c1-01': [
    'Last Delivery',
    "Kite's dawn parcel run across Halcyon's rooftops ends in the city's first real fight.",
    'Deliver the parcel, then clear the three courts to raise the aqueduct gate.',
    'Behind cracked brick under the first terrace, or high in the clock tower.',
  ],
  'c1-02': [
    'Aqueduct Run',
    'Up the crumbling aqueduct, then down through the cisterns under the city.',
    'Reach the upper sluice before the spans fall, then raise the water and ride it up.',
    'Below the channel lip mid-span, or behind a cistern mural.',
  ],
  'c1-03': [
    'Market of Echoes',
    'Stasis anchors freeze the covered market, and the relay spire above it has gone quiet.',
    'Destroy the five stasis anchors, then reset the three array junctions.',
    'Above the rotunda from the awning roofs, or on the back of the array.',
  ],
  'c1-04': [
    'Sable',
    'A stranger shifts through Halcyon; Kite chases her down, then holds the junction core.',
    'Keep Sable in sight, survive the duel, then keep the core alive through four waves.',
    'Off the chase line on the cathedral, or under the core between waves.',
  ],
  'c1-05': [
    'Gatekeeper',
    "Up the Tower's archive stair to the colossus that has watched Halcyon's gate for a century.",
    'Collect three seal-keys and open the crown door, then bring the Gatekeeper down.',
    'In the broken lift shaft, reached from above.',
  ],
  'c2-01': [
    'Rainfall District',
    "Into Maren on Sable's trail, then down into the half-drowned library.",
    'Reach the ferry quay, then open three sluices to drain the rotunda.',
    'In a rooftop water tank, or in the map-room ceiling.',
  ],
  'c2-02': [
    "Ferryman's Run",
    "Bram's barges run the blockade, then lower Maren turns out to be one frozen wave.",
    'Get two barges to the lock, then cross the plated zone to the pump works.',
    'On a marker buoy at the second bend, or at the crest of the wave.',
  ],
  'c2-03': [
    'Pump Works',
    'The Still pumps stasis into the water from here, and the only way on is down the main drain.',
    'Destroy the three pump hearts, then reach the bottom of the shaft.',
    'Inside the stopped turbine, or in a culvert behind falling water.',
  ],
  'c2-04': [
    'Lighthouse Protocol',
    'The harbour light burns through stasis, and when the barriers fall the water comes all at once.',
    'Aim the beam at three barriers, then beat the water to the high quarter.',
    "In the keeper's cellar, or in a flat on the fourth landing.",
  ],
  'c2-05': [
    'Tidemother',
    "The First Runner's echoes lead to the flooded amphitheatre, and the engine that drowned Maren.",
    'Follow the echoes to open the inner vault, then break the Tidemother in three phases.',
    'Where an echo leaves the marked route.',
  ],
  'c3-01': [
    'Slag Coast',
    'Across a shore of cooling slag and up into the foundry the way the ore goes.',
    'Reach the intake gate, then ride the system up to the smelter level.',
    'In the hold of a half-sunk barge, or in the reject bin.',
  ],
  'c3-02': [
    'Rail Yard',
    'A Warden shipment is leaving the yard, and on Line Nine half-built Wardens hang like coats.',
    'Uncouple the freight, then break all four stations of the line.',
    'On a siding off the coupling run, or inside an unfinished Warden.',
  ],
  'c3-03': [
    'The Bellows',
    'Up through the breathing chambers to a clock the size of a hall.',
    'Rise to the clock level, then set the three escapements and cross the hour bridge.',
    'Between two bellows plates, or at the tip of the hour hand.',
  ],
  'c3-04': [
    'Meltdown',
    'The crucible breaches behind Kite, and the blast doors close on the proving ground.',
    'Outrun the molten flow to the blast doors, then survive five waves.',
    'On a ladle over the casting floor, or in a fire lane between waves.',
  ],
  'c3-05': [
    'Regent Anvil',
    "A mile of pistons leads to the forge, where the foundry's overseer waits.",
    'Break the three gate engines, then bring Regent Anvil down in three phases.',
    'On the maintenance rail under the bridge, or in his hammer rack.',
  ],
  'c4-01': [
    'Prism Canyon',
    'Vireo has no roads: crystal shelves, flip tunnels and float gaps carry Kite into the wilds.',
    'Run the four zones of the canyon to its end.',
    'On a ledge off the line in the second zone.',
  ],
  'c4-02': [
    'Refraction',
    'Towers fall into bridges and gravity turns over as the canyon narrows.',
    'Run the four zones and clear every fight on the way.',
    'On a ledge off the line in the second zone.',
  ],
  'c4-03': [
    'Stormglass',
    'A crystal storm plain where the ground keeps changing under every step.',
    'Cross the four zones of the storm plain.',
    'On a ledge off the line in the second zone.',
  ],
  'c4-04': [
    'Songless Grove',
    'The grove has gone quiet, and the Still patrols every clearing.',
    'Fight through the four zones of the grove.',
    'On a ledge off the line in the second zone.',
  ],
  'c4-05': [
    'The Chorus',
    'The mind of the wilds, half plated and in pain, waits at the end of the canyon.',
    'Run three zones, then break what holds the Chorus up in three phases.',
    'On a ledge off the line in the second zone.',
  ],
  'c5-01': [
    'White Margin',
    "Into the Curator's archive, where the floors drift and gravity forgets itself.",
    'Run the four zones of the white margin.',
    'On a ledge off the line in the second zone.',
  ],
  'c5-02': [
    'The Index',
    'A catalogue the size of a canyon, with towers that fall when you come near.',
    'Run the four zones of the index.',
    'On a ledge off the line in the second zone.',
  ],
  'c5-03': [
    'Conservation Wing',
    'Rails, presses and flip tunnels through the halls where the plates are restored.',
    'Run the four zones of the wing.',
    'On a ledge off the line in the second zone.',
  ],
  'c5-04': [
    'The Hour That Never Ends',
    'The longest run in the archive, every trick in the Still at once.',
    'Run the four zones and clear every fight on the way.',
    'On a ledge off the line in the second zone.',
  ],
  'c5-05': [
    'Warden-Prime',
    "The Curator's perfected Warden waits at the top of the archive.",
    'Run three zones, then defeat Warden-Prime in three phases.',
    'On a ledge off the line in the second zone.',
  ],
  'c6-01': [
    'Frayed Edge',
    'Where the Weave ends, pieces of every world drift and collide.',
    'Run the four zones of the frayed edge.',
    'On a ledge off the line in the second zone.',
  ],
  'c6-02': [
    'Thaw: Maren',
    'The frozen worlds come loose around Kite as she runs.',
    'Run the four zones of the thaw.',
    'On a ledge off the line in the second zone.',
  ],
  'c6-03': [
    'Thaw: Vireo',
    'The wilds grow back as fast as Kite can run through them.',
    'Run the four zones and clear every fight on the way.',
    'On a ledge off the line in the second zone.',
  ],
  'c6-04': [
    "The Curator's Garden",
    'The approach to the Curator through the garden of his first plate.',
    "Run the four zones of the Curator's garden.",
    'On a ledge off the line in the second zone.',
  ],
  'c6-05': [
    'The Curator',
    'At the Zero Plate, the Curator waits for the runner he could not stop.',
    'Run three zones, then face the Curator in three phases.',
    'On a ledge off the line in the second zone.',
  ],
};

/** Chapters 4 to 6 are generated runs: their optional goals are the run's own rules. */
const GENERATED: ReadonlySet<ChapterId> = new Set([4, 5, 6] as ChapterId[]);
export const isGeneratedChapter = (c: ChapterId) => GENERATED.has(c);

export const CAMPAIGN_LEVELS: readonly CampaignLevelMeta[] = CHAPTER_IDS.flatMap((c) =>
  Array.from({ length: LEVELS_PER_CHAPTER }, (_, i) => {
    const m = mergeRows(c, i + 1, ROWS[c][2 * i], ROWS[c][2 * i + 1]);
    const t = RUN_TEXT[m.id];
    if (t) [m.name, m.description, m.objective, m.shardHint] = t;
    // (player request, 2026-12-02: levels are combat and parkour, with no tasks; only a boss must be
    // beaten, see levels/campaign/openFights.ts)
    m.objective =
      m.kind === 'boss'
        ? 'Run and fight your way through, then bring down the boss.'
        : 'Run and fight your way to the end.';
    if (GENERATED.has(c))
      m.optional = [
        { id: `${m.id}-clean`, label: 'Finish the run without a fall' },
        { id: `${m.id}-fast`, label: 'Beat the par time' },
      ];
    return m;
  }),
);
void buildLevel;

export const CHAPTERS: readonly ChapterMeta[] = CHAPTER_IDS.map((id) => ({
  id,
  ...CHAPTER_TEXT[id],
  weapon: CHAPTER_WEAPON[id],
  levels: CAMPAIGN_LEVELS.filter((l) => l.chapter === id).map((l) => l.id),
}));

const BY_ID = new Map(CAMPAIGN_LEVELS.map((l) => [l.id, l]));

export const campaignLevel = (id: string): CampaignLevelMeta | undefined => BY_ID.get(id);
export const chapterMeta = (chapter: ChapterId): ChapterMeta => CHAPTERS[chapter - 1];
export const chapterLevels = (chapter: ChapterId): CampaignLevelMeta[] =>
  CAMPAIGN_LEVELS.filter((l) => l.chapter === chapter);

/** The next level in campaign order (the first of the next chapter after a chapter's tenth). */
export function levelAfter(id: string): CampaignLevelMeta | null {
  const i = CAMPAIGN_LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < CAMPAIGN_LEVELS.length ? CAMPAIGN_LEVELS[i + 1] : null;
}
