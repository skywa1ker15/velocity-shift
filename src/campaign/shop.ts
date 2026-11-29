/**
 * The shop: the catalogue of 119 cosmetic items and the rules for buying and equipping them
 * (docs/campaign/06). Nothing here changes damage, speed, reach or any rule of play, and weapons
 * themselves are never sold. The cosmetics that achievements unlock (suit accents, burst styles,
 * action lines, HUD themes, the Frost and Celestial sword forms) are not in this catalogue and
 * stay exactly as they are in progression/Progression.ts.
 *
 * Public API
 *   SHOP_ITEMS                      the 119 items
 *   SHOP_CATEGORIES                 the eight categories, in shop order, with their labels
 *   TIER_NAMES                      'Standard' … 'Legendary', indexed by tier (1 … 5)
 *   shopItem(id)                    one item, or undefined
 *   shopItems(filter?)              items by category, weapon, rarity
 *   isOwned(save, id)
 *   ownedTier(save, weapon)         the highest tier owned for a weapon (1 … 5)
 *   canBuy(save, id)                may it be bought now, and if not, why
 *   buy(save, id)                   buy it: takes the price, adds it to `owned`
 *   canEquip(save, id, weapon?)     may it be equipped now, and if not, why
 *   equip(save, id, weapon?)        equip it (effects and trails need the weapon they go on)
 *   equipTier(save, weapon, tier)   show an owned tier (tier 1 is always owned)
 *   unequip(save, slot, weapon?)    back to the plain look for that slot
 *   itemStatus(save, id, weapon?)   equipped, owned, affordable, short (by how much) or locked
 *   types: ShopItem, ShopCategory, Rarity, BuyCheck, EquipCheck, ItemStatus
 *
 * `save` is the save data (anything with the wallet, owned, loadout and campaign blocks). The
 * functions change it in memory; the caller writes it to storage (SaveSystem.flush()) straight
 * after a purchase or a change of loadout, as document 06 requires.
 *
 * Rules
 *  - A price is paid once. An owned item cannot be bought again.
 *  - Credits cannot go below zero: an item that costs more than the balance cannot be bought.
 *  - Weapon tiers are bought in order (2, 3, 4, 5); tier 1 is free and always owned.
 *  - Decision (document 06 leaves it open): an item made for one weapon (a tier, a finish, a
 *    flourish) cannot be bought until that weapon is unlocked. Credits are limited, a purchase
 *    cannot be undone, and the shop previews the real model, which would show a weapon the story
 *    has not given yet. Effects, trails and runner items can be bought at any time.
 *  - Equipping needs the item owned and, for anything worn by a weapon, that weapon unlocked.
 *  - Rarity follows price: Common to 600, Rare to 1,500, Epic to 4,000, Legendary above.
 */
import { WEAPON_IDS, type WeaponId } from './contract';
import type { CampaignBlocks, RunnerSlot, WeaponSlot } from './saveBlocks';

export type ShopCategory =
  'tier' | 'finish' | 'effect' | 'trail' | 'outfit' | 'armour' | 'accessory' | 'flourish';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface ShopItem {
  id: string;
  name: string;
  /** One line. */
  description: string;
  category: ShopCategory;
  rarity: Rarity;
  /** Credits. */
  price: number;
  /** The one weapon it is made for (tiers, finishes, flourishes). Absent: any weapon, or the runner. */
  weapon?: WeaponId;
  /** Weapon tiers only: 2 … 5. */
  tier?: number;
  /** Runner items only: where it is worn. */
  slot?: RunnerSlot;
}

export const SHOP_CATEGORIES: readonly { id: ShopCategory; label: string; what: string }[] = [
  { id: 'tier', label: 'Weapon tiers', what: "The weapon's actual model" },
  { id: 'finish', label: 'Finishes', what: 'Materials and colourway, on any tier' },
  { id: 'effect', label: 'Weapon effects', what: 'An aura along the weapon' },
  { id: 'trail', label: 'Trails', what: 'The streak a swing or shot leaves' },
  { id: 'outfit', label: 'Runner outfits', what: 'Whole-figure redesigns' },
  { id: 'armour', label: 'Armour pieces', what: 'Gauntlets, pauldrons, greaves and visors, mixed freely' },
  { id: 'accessory', label: 'Accessories', what: 'Scarves, charms and sheath wraps' },
  { id: 'flourish', label: 'Flourishes', what: 'A draw, idle or victory animation for one weapon' },
];

export const TIER_NAMES = ['', 'Standard', 'Reinforced', 'Advanced', 'Elite', 'Legendary'] as const;
const TIER_PRICE = [0, 0, 800, 2000, 4000, 7000];

const rarityFor = (price: number): Rarity =>
  price <= 600 ? 'common' : price <= 1500 ? 'rare' : price <= 4000 ? 'epic' : 'legendary';

// ----- the catalogue --------------------------------------------------------------------------
/** Tiers 2 … 5 of each weapon: [name, description]. Each is a different model, not a recolour. */
// prettier-ignore
const TIERS: Record<WeaponId, [string, string][]> = {
  edge: [
    ['Braced Edge', 'Riveted spine plates and a braced guard.'],
    ['Channel Edge', 'A reshaped edge with inset light channels and a core glowing at the hilt.'],
    ['Split-Guard Edge', 'A second fuller, a guard that splits open on the draw, and engraved route marks.'],
    ['Meridian Edge', 'A full redesign: edge segments float around a living core and shimmer at rest.'],
  ],
  fangs: [
    ['Bound Fangs', 'Wrapped grips and riveted back-plates on both blades.'],
    ['Keen Fangs', 'Hooked, re-ground edges with a lit seam and a core in each pommel.'],
    ['Serrate Fangs', 'A saw-backed silhouette with guards that fold out as you run.'],
    ['Mirrorfall Fangs', 'A full redesign: two blades of drifting slivers that mirror each other at rest.'],
  ],
  caster: [
    ['Shrouded Caster', 'A plated housing and a braced cell cradle.'],
    ['Coil Caster', 'A reshaped barrel wound with lit coils around a visible cell.'],
    ['Open-Rail Caster', 'An open-frame silhouette with rails that slide on every shot.'],
    ['Aureole Caster', 'A full redesign: focus rings float around a bare arc and hum at rest.'],
  ],
  breaker: [
    ['Banded Breaker', 'Iron bands, rivets and a braced haft.'],
    ['Furnace Breaker', 'A reshaped head with glowing vents and a core burning behind the face.'],
    ['Piston Breaker', 'A new silhouette with a recoil piston and engraved striking faces.'],
    ['Hourfall Breaker', 'A full redesign: slabs orbit a molten heart that ticks at rest.'],
  ],
  lash: [
    ['Linked Lash', 'Heavier links, a plated grip and a braced reel housing.'],
    ['Prism Lash', 'Re-cut blade links with light running the chain from a core in the reel.'],
    ['Thornline Lash', 'A barbed silhouette with links that fan and fold as it swings.'],
    ['Windroot Lash', 'A full redesign: blade petals strung on light, swaying at rest.'],
  ],
  gauntlets: [
    ['Riveted Gauntlets', 'Knuckle plates, rivets and braced wrist housings.'],
    ['Iris Gauntlets', 'Reshaped palms, each with an iris of light around a visible core.'],
    ['Fracture Gauntlets', 'A split-finger silhouette with sliding plates and etched lines.'],
    ['Still-Hour Gauntlets', 'A full redesign: shards orbit open hands and breathe light at rest.'],
  ],
  line: [
    ['Ringed Line', 'A plated grip and a braced guide ring where the ribbon leaves the hand.'],
    ['Lit Line', 'A reshaped guide with inset light channels and a core that brightens with speed.'],
    ['Braided Line', 'A new silhouette: twin counter-turning rings and an engraved grip.'],
    ['Unbroken Line', 'A full redesign: six loose threads orbit the hand and weave together at rest.'],
  ],
};

/** Six finishes per weapon: [key, name, description]. The first four cost 300, the last two 700. */
// prettier-ignore
const FINISHES: Record<WeaponId, [string, string, string][]> = {
  edge: [
    ['gilt', 'Sandstone Gilt', "Warm gold steel and a sandstone-wrapped grip, in Halcyon's colours."],
    ['slate', 'Wet Slate', 'Dark blue-grey steel that beads like rain on a Maren roof.'],
    ['blued', 'Iron Blue', 'Blued foundry steel with a soot-black grip.'],
    ['livery', 'Courier Red', "Lacquered red fittings in the Relay's dispatch livery."],
    ['etch', 'Prism Etch', 'Clear-etched steel that splits light into colour along the edge.'],
    ['plate', 'Plate White', 'Matte white from tip to pommel, like something the Curator kept.'],
  ],
  fangs: [
    ['terracotta', 'Terracotta', 'Fired-clay red grips and warm brass blades.'],
    ['tide', 'Tide Glass', 'Sea-green translucent edges on dark grips.'],
    ['soot', 'Soot and Brass', 'Blackened blades with brass back-plates.'],
    ['leaf', 'Leaf Green', 'Deep canopy green with pale stitched grips.'],
    ['twin', 'Twin Tone', 'One blade gold, the other ink blue.'],
    ['frosted', 'Frosted Ink', 'Ink-black blades with frosted white edges.'],
  ],
  caster: [
    ['signal', 'Signal Orange', 'A high-visibility orange housing with black fittings.'],
    ['harbour', 'Harbour Grey', 'Weathered grey with brass lamp fittings.'],
    ['kiln', 'Kiln Black', 'A heat-blackened housing with ember-orange seams.'],
    ['lichen', 'Lichen', 'Mottled green-grey with a pale cell.'],
    ['bone', 'Lightning Bone', 'A bone-white housing veined with hard white arcs.'],
    ['midnight', 'Midnight Lacquer', 'Lacquered midnight blue with a weed-green cell.'],
  ],
  breaker: [
    ['raw', 'Raw Iron', 'Unpolished iron with the hammer marks left in.'],
    ['quarry', 'Quarry Stone', 'A sandstone-faced head on a pale haft.'],
    ['slag', 'Slag Glass', 'A black glass sheen over the head, cracked with orange.'],
    ['dock', 'Dock Yellow', 'Hazard-yellow bands on a tar-black haft.'],
    ['clockwork', 'Clockwork Brass', 'Polished brass with exposed gear teeth along the haft.'],
    ['ember', 'Ember Core', 'Dark iron that glows from within at the striking faces.'],
  ],
  lash: [
    ['vine', 'Vine Green', 'Green-stained links and a bark-brown grip.'],
    ['copper', 'Copper Wire', 'Bright copper links that dull toward the tip.'],
    ['rain', 'Rain Chain', 'Blue-grey links with a wet sheen.'],
    ['ash', 'Ash Rope', 'Pale grey links and a wrapped cord grip.'],
    ['stained', 'Stained Glass', 'Every link a different translucent colour.'],
    ['rootlight', 'Root Light', 'Dark links threaded with a soft travelling glow.'],
  ],
  gauntlets: [
    ['linen', 'Archive Linen', 'Off-white wrapped plates with ink-dark seams.'],
    ['bronze', 'Burnished Bronze', 'Warm bronze plates over dark leather.'],
    ['lampblack', 'Lampblack', 'Matte black with a thin teal trim.'],
    ['chalk', 'Chalk Dust', 'Dusty white plates with grey strapping.'],
    ['mirror', 'Mirror Plate', 'Polished plates that reflect the room.'],
    ['negative', 'Negative', 'Black plates outlined in white, as if drawn.'],
  ],
  line: [
    ['dawn', 'Dawn Thread', 'Pale gold thread on a sandstone grip.'],
    ['ink', 'Ink Thread', 'Blue-black thread on a slate grip.'],
    ['emberthread', 'Ember Thread', 'Orange thread on a blackened grip.'],
    ['glass', 'Glass Thread', 'Clear thread that takes on the colours around it.'],
    ['white', 'White Thread', 'White on white, seen only when it moves.'],
    ['weave', 'Full Weave', 'All six world colours, braided in equal measure.'],
  ],
};

/** One flourish per weapon: [name, description]. */
// prettier-ignore
const FLOURISHES: Record<WeaponId, [string, string]> = {
  edge: ["Courier's Salute", 'Draw: the blade spins once in the hand and settles point-down.'],
  fangs: ['Crossed Fangs', 'Victory: both blades flip, cross and lock at the chest.'],
  caster: ['Cell Spin', 'Idle: the cell is thrown, caught and slotted home.'],
  breaker: ['Shoulder Rest', 'Victory: the maul swings up to rest across both shoulders.'],
  lash: ['Coil and Catch', 'Draw: the chain is cast in a loop and snaps back to the hand.'],
  gauntlets: ['Open Hands', 'Idle: the palms open, a rift widens between them, and closes.'],
  line: ['Loose Thread', 'Victory: the ribbon is drawn out in a slow circle and let go.'],
};

/** Items any weapon, or the runner, can wear: [id, name, price, description, slot?]. */
// prettier-ignore
const GENERAL: Record<'effect' | 'trail' | 'outfit' | 'armour' | 'accessory', [string, string, number, string, RunnerSlot?][]> = {
  effect: [
    ['effect-embers', 'Ember Drift', 1200, 'Slow embers lift off the weapon and fade.'],
    ['effect-frost', 'Frost Breath', 1200, 'A cold mist rolls off the weapon and sinks.'],
    ['effect-static', 'Static Crawl', 1200, 'Small arcs creep along the weapon and ground out at the grip.'],
    ['effect-motes', 'Dust Motes', 1200, 'Golden motes hang around the weapon like sunlit dust.'],
    ['effect-rain', 'Rainfall', 2000, 'Fine rain falls along the weapon and beads at its tip.'],
    ['effect-prism', 'Prism Shed', 2000, 'Flakes of coloured light peel away as the weapon moves.'],
    ['effect-ink', 'Ink Bleed', 2000, 'Ink-black wisps curl off the weapon and dissolve.'],
    ['effect-stillness', 'Stillness', 3000, 'The air around the weapon stops: motes hang frozen, drained of colour.'],
  ],
  trail: [
    ['trail-chalk', 'Chalk Line', 600, 'A plain white streak, as if drawn in chalk.'],
    ['trail-gilt', 'Gilt Streak', 600, 'A warm gold streak that fades slowly.'],
    ['trail-ink', 'Ink Stroke', 600, 'A wet black brush stroke with a ragged tail.'],
    ['trail-heat', 'Heat Haze', 600, 'An orange streak that wavers like hot air.'],
    ['trail-ribbon', 'Silk Ribbon', 1200, 'A flat ribbon that twists once before it fades.'],
    ['trail-shards', 'Glass Shards', 1200, 'The streak breaks into drifting prism fragments.'],
    ['trail-afterimage', 'Afterimage', 1200, 'Three pale copies of the swing follow it.'],
    ['trail-woven', 'Woven Path', 2000, 'Six coloured threads braid along the streak and unravel.'],
  ],
  outfit: [
    ['outfit-courier', 'Rooftop Courier', 2500, "A short jacket, satchel straps and soft boots, as Halcyon's runners wear.", 'outfit'],
    ['outfit-oilskin', 'Oilskin', 2500, "A long oiled coat with a high collar, cut for Maren's rain.", 'outfit'],
    ['outfit-foundry', 'Foundry Rig', 4000, 'A heat-scarred apron harness, heavy gloves and a riveted mask.', 'outfit'],
    ['outfit-wildglass', 'Wildglass', 4000, 'Layered leaf-cut plates and a woven hood from the Glass Wilds.', 'outfit'],
    ['outfit-gallery', 'Gallery Whites', 4000, "A plain white suit with ink-line seams, in the Gallery's manner.", 'outfit'],
    ['outfit-first-runner', 'First Runner', 6000, 'Route dress a century old: a long scarf, banded sleeves and a threaded mantle.', 'outfit'],
  ],
  armour: [
    ['armour-courier-gauntlets', 'Courier Gauntlets', 800, 'Stitched leather gauntlets with brass knuckle bars.', 'hands'],
    ['armour-tile-pauldrons', 'Tile Pauldrons', 800, 'Overlapping roof-tile plates on each shoulder.', 'shoulders'],
    ['armour-strapped-greaves', 'Strapped Greaves', 800, 'Light shin plates under wrapped straps.', 'legs'],
    ['armour-slit-visor', 'Slit Visor', 800, 'A narrow band visor with a single lit slit.', 'visor'],
    ['armour-pressplate-gauntlets', 'Pressplate Gauntlets', 1500, 'Segmented iron gauntlets with vented backs.', 'hands'],
    ['armour-wingframe-pauldrons', 'Wingframe Pauldrons', 1500, 'Swept open-frame pauldrons that flex with each stride.', 'shoulders'],
    ['armour-piston-greaves', 'Piston Greaves', 1500, 'Heavy greaves with a sprung heel brace.', 'legs'],
    ['armour-prism-visor', 'Prism Visor', 1500, 'A faceted visor that throws colour across the brow.', 'visor'],
  ],
  accessory: [
    ['accessory-dispatch-scarf', 'Dispatch Scarf', 300, 'A short orange scarf in Relay colours.', 'scarf'],
    ['accessory-rain-scarf', 'Rain Scarf', 300, 'A grey-blue scarf, always a little damp.', 'scarf'],
    ['accessory-parcel-tag', 'Parcel Tag', 300, 'A stamped delivery tag on a cord.', 'charm'],
    ['accessory-ferry-token', 'Ferry Token', 300, 'A worn brass ferry token from Maren.', 'charm'],
    ['accessory-cord-wrap', 'Cord Wrap', 300, 'Plain knotted cord around the sheath.', 'wrap'],
    ['accessory-canvas-wrap', 'Canvas Wrap', 300, 'Sailcloth strips bound with wire.', 'wrap'],
    ['accessory-long-scarf', 'Long Tail Scarf', 600, 'A scarf twice the usual length that streams behind you.', 'scarf'],
    ['accessory-gear-tooth', 'Gear Tooth', 600, 'A single clock tooth from the Foundry, on a chain.', 'charm'],
    ['accessory-glass-seed', 'Glass Seed', 600, 'A seed of clear crystal that glows faintly.', 'charm'],
    ['accessory-ledger-wrap', 'Ledger Wrap', 600, 'Strips of old delivery ledger, sealed in wax.', 'wrap'],
    ['accessory-woven-scarf', 'Woven Scarf', 900, 'Six world colours in one long weave.', 'scarf'],
    ['accessory-mural-wrap', 'Mural Wrap', 900, 'A painted band copied from the Undercroft murals.', 'wrap'],
  ],
};

function buildCatalogue(): ShopItem[] {
  const out: ShopItem[] = [];
  const add = (item: Omit<ShopItem, 'rarity'>) => out.push({ ...item, rarity: rarityFor(item.price) });
  for (const weapon of WEAPON_IDS)
    TIERS[weapon].forEach(([name, description], i) =>
      add({
        id: `tier-${weapon}-${i + 2}`,
        name,
        description,
        category: 'tier',
        price: TIER_PRICE[i + 2],
        weapon,
        tier: i + 2,
      }),
    );
  for (const weapon of WEAPON_IDS)
    FINISHES[weapon].forEach(([key, name, description], i) =>
      add({
        id: `finish-${weapon}-${key}`,
        name,
        description,
        category: 'finish',
        price: i < 4 ? 300 : 700,
        weapon,
      }),
    );
  for (const category of ['effect', 'trail', 'outfit', 'armour', 'accessory'] as const)
    for (const [id, name, price, description, slot] of GENERAL[category])
      add({ id, name, description, category, price, ...(slot ? { slot } : {}) });
  for (const weapon of WEAPON_IDS) {
    const [name, description] = FLOURISHES[weapon];
    add({ id: `flourish-${weapon}`, name, description, category: 'flourish', price: 1000, weapon });
  }
  return out;
}

export const SHOP_ITEMS: readonly ShopItem[] = buildCatalogue();
const BY_ID = new Map(SHOP_ITEMS.map((i) => [i.id, i]));

export const shopItem = (id: string): ShopItem | undefined => BY_ID.get(id);

export function shopItems(
  filter: { category?: ShopCategory; weapon?: WeaponId; rarity?: Rarity } = {},
): ShopItem[] {
  return SHOP_ITEMS.filter(
    (i) =>
      (!filter.category || i.category === filter.category) &&
      (!filter.weapon || i.weapon === filter.weapon) &&
      (!filter.rarity || i.rarity === filter.rarity),
  );
}

// ----- ownership ------------------------------------------------------------------------------
type Save = CampaignBlocks;
const unlocked = (save: Save, weapon: WeaponId) =>
  weapon === 'edge' || save.campaign.weapons.includes(weapon);
const tierId = (weapon: WeaponId, tier: number) => `tier-${weapon}-${tier}`;

export const isOwned = (save: Save, id: string): boolean => save.owned.includes(id);

/** The highest tier owned for a weapon. Tiers are bought in order, so this counts up from 1. */
export function ownedTier(save: Save, weapon: WeaponId): number {
  let t = 1;
  while (t < 5 && isOwned(save, tierId(weapon, t + 1))) t++;
  return t;
}

// ----- buying ---------------------------------------------------------------------------------
export type BuyCheck =
  | { ok: true; item: ShopItem; price: number; balance: number; balanceAfter: number }
  | { ok: false; reason: 'unknown-item' }
  | { ok: false; reason: 'already-owned'; item: ShopItem }
  /** The weapon it is made for is not unlocked yet. */
  | { ok: false; reason: 'weapon-locked'; item: ShopItem; weapon: WeaponId }
  /** The tier before it is not owned; `requires` is that tier's item id. */
  | { ok: false; reason: 'tier-order'; item: ShopItem; requires: string }
  /** `short` is how many Credits are missing. */
  | { ok: false; reason: 'not-enough-credits'; item: ShopItem; short: number };

/** Whether the item can be bought now. Changes nothing: a cancelled confirmation charges nothing. */
export function canBuy(save: Save, id: string): BuyCheck {
  const item = shopItem(id);
  if (!item) return { ok: false, reason: 'unknown-item' };
  if (isOwned(save, id)) return { ok: false, reason: 'already-owned', item };
  if (item.weapon && !unlocked(save, item.weapon))
    return { ok: false, reason: 'weapon-locked', item, weapon: item.weapon };
  if (item.category === 'tier' && item.tier! > ownedTier(save, item.weapon!) + 1)
    return { ok: false, reason: 'tier-order', item, requires: tierId(item.weapon!, item.tier! - 1) };
  const balance = save.wallet.credits;
  if (balance < item.price)
    return { ok: false, reason: 'not-enough-credits', item, short: item.price - balance };
  return { ok: true, item, price: item.price, balance, balanceAfter: balance - item.price };
}

/**
 * Buy the item: the price leaves the wallet and the id joins `owned`. Returns the same answer as
 * `canBuy`; when it is not `ok`, nothing was changed. Buying does not equip.
 */
export function buy(save: Save, id: string): BuyCheck {
  const check = canBuy(save, id);
  if (!check.ok) return check;
  save.wallet.credits -= check.price;
  save.wallet.spentTotal += check.price;
  save.owned.push(id);
  return check;
}

// ----- equipping ------------------------------------------------------------------------------
export type EquipCheck =
  | { ok: true; item: ShopItem; slot: WeaponSlot | RunnerSlot; weapon?: WeaponId }
  | { ok: false; reason: 'unknown-item' | 'not-owned' }
  | { ok: false; reason: 'weapon-locked'; weapon: WeaponId }
  /** An effect or a trail was equipped without saying which weapon it goes on. */
  | { ok: false; reason: 'needs-weapon' };

/**
 * Whether the item can be equipped now. Tiers, finishes and flourishes go on their own weapon;
 * effects and trails go on the weapon passed in; runner items go on the runner.
 */
export function canEquip(save: Save, id: string, weapon?: WeaponId): EquipCheck {
  const item = shopItem(id);
  if (!item) return { ok: false, reason: 'unknown-item' };
  if (!isOwned(save, id)) return { ok: false, reason: 'not-owned' };
  if (item.slot) return { ok: true, item, slot: item.slot };
  const on = item.weapon ?? weapon;
  if (!on) return { ok: false, reason: 'needs-weapon' };
  if (!unlocked(save, on)) return { ok: false, reason: 'weapon-locked', weapon: on };
  return { ok: true, item, slot: item.category as WeaponSlot, weapon: on };
}

/** Equip an owned item. Returns the same answer as `canEquip`; when it is not `ok`, nothing changed. */
export function equip(save: Save, id: string, weapon?: WeaponId): EquipCheck {
  const check = canEquip(save, id, weapon);
  if (!check.ok) return check;
  if (!check.weapon) save.loadout.runner[check.slot as RunnerSlot] = id;
  else if (check.slot === 'tier') save.loadout[check.weapon].tier = check.item.tier!;
  else save.loadout[check.weapon][check.slot as Exclude<WeaponSlot, 'tier'>] = id;
  return check;
}

/** Show a tier the player owns (1 is always owned). False when the tier or the weapon is not. */
export function equipTier(save: Save, weapon: WeaponId, tier: number): boolean {
  if (!Number.isInteger(tier) || tier < 1 || tier > ownedTier(save, weapon) || !unlocked(save, weapon))
    return false;
  save.loadout[weapon].tier = tier;
  return true;
}

/**
 * Take off whatever is in a slot: a weapon slot (with the weapon) goes back to the weapon's own
 * look, 'tier' goes back to tier 1, and a runner slot is emptied. False when the slot was already plain.
 */
export function unequip(save: Save, slot: WeaponSlot | RunnerSlot, weapon?: WeaponId): boolean {
  if (slot === 'tier' || slot === 'finish' || slot === 'effect' || slot === 'trail' || slot === 'flourish') {
    if (!weapon) return false;
    const l = save.loadout[weapon];
    if (slot === 'tier') {
      if (l.tier === 1) return false;
      l.tier = 1;
      return true;
    }
    if (l[slot] === null) return false;
    l[slot] = null;
    return true;
  }
  if (save.loadout.runner[slot] === null) return false;
  save.loadout.runner[slot] = null;
  return true;
}

// ----- what the shop shows for one item -------------------------------------------------------
export interface ItemStatus {
  /**
   * equipped   owned and worn (on `weapon`, for effects and trails)
   * owned      owned, not worn
   * affordable can be bought now
   * short      everything is in order except the balance; `short` Credits are missing
   * locked     cannot be bought yet, whatever the balance: see `reason`
   */
  state: 'equipped' | 'owned' | 'affordable' | 'short' | 'locked';
  short: number;
  reason?: 'weapon-locked' | 'tier-order';
}

/** The state document 06 asks the shop to show: Owned, Equipped, Affordable, or how many Credits short. */
export function itemStatus(save: Save, id: string, weapon?: WeaponId): ItemStatus | null {
  const item = shopItem(id);
  if (!item) return null;
  if (isOwned(save, id)) {
    const on = item.weapon ?? weapon;
    const worn = item.slot
      ? save.loadout.runner[item.slot] === id
      : !on
        ? WEAPON_IDS.some((w) => save.loadout[w][item.category as 'effect' | 'trail'] === id)
        : item.category === 'tier'
          ? save.loadout[on].tier === item.tier
          : save.loadout[on][item.category as Exclude<WeaponSlot, 'tier'>] === id;
    return { state: worn ? 'equipped' : 'owned', short: 0 };
  }
  const check = canBuy(save, id);
  if (check.ok) return { state: 'affordable', short: 0 };
  if (check.reason === 'not-enough-credits') return { state: 'short', short: check.short };
  if (check.reason === 'weapon-locked' || check.reason === 'tier-order')
    return { state: 'locked', short: Math.max(0, item.price - save.wallet.credits), reason: check.reason };
  return null;
}
