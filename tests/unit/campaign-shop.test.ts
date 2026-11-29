import { describe, expect, test } from 'vitest';
import { WEAPON_IDS, type WeaponId } from '../../src/campaign/contract';
import { RUNNER_SLOTS } from '../../src/campaign/saveBlocks';
import {
  SHOP_CATEGORIES,
  SHOP_ITEMS,
  TIER_NAMES,
  buy,
  canBuy,
  canEquip,
  equip,
  equipTier,
  isOwned,
  itemStatus,
  ownedTier,
  shopItem,
  shopItems,
  unequip,
  type ShopCategory,
} from '../../src/campaign/shop';
import { cosmetics } from '../../src/progression/Progression';
import { defaultSave, sanitizeSave } from '../../src/save/SaveSystem';

/** A save with Credits in the wallet and, optionally, weapons unlocked. */
const rich = (credits: number, weapons: WeaponId[] = []) => {
  const save = defaultSave();
  save.wallet.credits = credits;
  save.wallet.earnedTotal = credits;
  save.campaign.weapons = ['edge', ...weapons];
  return save;
};
const prices = (category: ShopCategory, weapon?: WeaponId) =>
  shopItems({ category, weapon })
    .map((i) => i.price)
    .sort((a, b) => a - b);
const total = (category?: ShopCategory) => shopItems({ category }).reduce((n, i) => n + i.price, 0);

describe('the catalogue (document 06)', () => {
  test('exactly 119 items, costing exactly 181,800 in all', () => {
    expect(SHOP_ITEMS).toHaveLength(119);
    expect(total()).toBe(181800);
  });

  test('every category has the count, the prices and the subtotal of the table', () => {
    const table: [ShopCategory, number, number][] = [
      ['tier', 28, 96600],
      ['finish', 42, 18200],
      ['effect', 8, 13800],
      ['trail', 8, 8000],
      ['outfit', 6, 23000],
      ['armour', 8, 9200],
      ['accessory', 12, 6000],
      ['flourish', 7, 7000],
    ];
    expect(SHOP_CATEGORIES.map((c) => c.id)).toEqual(table.map((t) => t[0]));
    for (const [category, count, subtotal] of table) {
      expect(shopItems({ category }), category).toHaveLength(count);
      expect(total(category), category).toBe(subtotal);
    }
    expect(prices('effect')).toEqual([1200, 1200, 1200, 1200, 2000, 2000, 2000, 3000]);
    expect(prices('trail')).toEqual([600, 600, 600, 600, 1200, 1200, 1200, 2000]);
    expect(prices('outfit')).toEqual([2500, 2500, 4000, 4000, 4000, 6000]);
    expect(prices('armour')).toEqual([800, 800, 800, 800, 1500, 1500, 1500, 1500]);
    expect(prices('accessory')).toEqual([300, 300, 300, 300, 300, 300, 600, 600, 600, 600, 900, 900]);
    expect(prices('flourish')).toEqual(Array(7).fill(1000));
    for (const weapon of WEAPON_IDS) {
      expect(prices('tier', weapon), weapon).toEqual([800, 2000, 4000, 7000]);
      expect(prices('finish', weapon), weapon).toEqual([300, 300, 300, 300, 700, 700]);
      expect(shopItems({ category: 'flourish', weapon }), weapon).toHaveLength(1);
    }
  });

  test('ids and names are unique, and every item has a one-line description', () => {
    expect(new Set(SHOP_ITEMS.map((i) => i.id)).size).toBe(119);
    expect(new Set(SHOP_ITEMS.map((i) => i.name)).size).toBe(119);
    expect(new Set(SHOP_ITEMS.map((i) => i.description)).size).toBe(119);
    for (const i of SHOP_ITEMS) {
      expect(/^[a-z0-9-]+$/.test(i.id), i.id).toBe(true);
      expect(i.name.length, i.id).toBeGreaterThan(3);
      expect(i.description.length, i.id).toBeGreaterThan(20);
      expect(i.description.length, i.id).toBeLessThanOrEqual(90);
      expect(/[.]$/.test(i.description) && !i.description.includes('\n'), i.id).toBe(true);
      expect(Number.isInteger(i.price) && i.price > 0, i.id).toBe(true);
      expect(shopItem(i.id)).toBe(i);
    }
    expect(shopItem('nope')).toBeUndefined();
  });

  test('weapon tiers 2 to 5 for each of the seven weapons, with the names and rarities of the table', () => {
    expect(TIER_NAMES.slice(1)).toEqual(['Standard', 'Reinforced', 'Advanced', 'Elite', 'Legendary']);
    for (const weapon of WEAPON_IDS) {
      const tiers = shopItems({ category: 'tier', weapon });
      expect(tiers.map((t) => t.id)).toEqual([2, 3, 4, 5].map((n) => `tier-${weapon}-${n}`));
      expect(tiers.map((t) => t.tier)).toEqual([2, 3, 4, 5]);
      expect(tiers.map((t) => t.rarity)).toEqual(['rare', 'epic', 'epic', 'legendary']);
    }
    // there is no tier-1 item: it is the weapon as found, and is never sold
    expect(SHOP_ITEMS.some((i) => i.tier === 1)).toBe(false);
  });

  test('rarity follows price, in four bands', () => {
    for (const i of SHOP_ITEMS) {
      const want =
        i.price <= 600 ? 'common' : i.price <= 1500 ? 'rare' : i.price <= 4000 ? 'epic' : 'legendary';
      expect(i.rarity, i.id).toBe(want);
    }
    const by = (r: string) => SHOP_ITEMS.filter((i) => i.rarity === r).length;
    expect(by('common') + by('rare') + by('epic') + by('legendary')).toBe(119);
    expect(by('legendary')).toBe(8); // seven tier-5 weapons and one outfit
    expect(
      shopItems({ rarity: 'legendary' })
        .map((i) => i.category)
        .sort(),
    ).toEqual([...Array(7).fill('tier'), 'outfit'].sort());
  });

  test('weapon items name their weapon, runner items their slot, and nothing else does', () => {
    for (const i of SHOP_ITEMS) {
      const forWeapon = ['tier', 'finish', 'flourish'].includes(i.category);
      const forRunner = ['outfit', 'armour', 'accessory'].includes(i.category);
      expect(i.weapon !== undefined, i.id).toBe(forWeapon);
      expect(i.slot !== undefined, i.id).toBe(forRunner);
      if (i.slot) expect(RUNNER_SLOTS).toContain(i.slot);
    }
    const slots = (c: ShopCategory) =>
      shopItems({ category: c })
        .map((i) => i.slot)
        .sort();
    expect(slots('outfit')).toEqual(Array(6).fill('outfit'));
    expect(slots('armour')).toEqual([
      'hands',
      'hands',
      'legs',
      'legs',
      'shoulders',
      'shoulders',
      'visor',
      'visor',
    ]);
    expect(slots('accessory')).toEqual([
      ...Array(4).fill('charm'),
      ...Array(4).fill('scarf'),
      ...Array(4).fill('wrap'),
    ]);
  });

  test('nothing that achievements unlock is sold, and those cosmetics are still there', () => {
    const sold = new Set(SHOP_ITEMS.map((i) => i.id));
    for (const c of cosmetics) expect(sold.has(c.id), c.id).toBe(false);
    expect(cosmetics.filter((c) => c.category === 'blade').map((c) => c.id)).toEqual([
      'steel',
      'frost',
      'celestial',
    ]);
    expect(defaultSave().equipped).toEqual({
      suit: 'ion',
      trail: 'pulse',
      lines: 'classic',
      hud: 'ion',
      blade: 'steel',
    });
  });
});

describe('buying', () => {
  test('an item that can be afforded is bought: the price leaves the wallet and the item is owned', () => {
    const save = rich(1000);
    expect(canBuy(save, 'trail-chalk')).toMatchObject({
      ok: true,
      price: 600,
      balance: 1000,
      balanceAfter: 400,
    });
    // asking changes nothing (a cancelled confirmation charges nothing)
    expect(save.wallet.credits).toBe(1000);
    expect(isOwned(save, 'trail-chalk')).toBe(false);
    expect(buy(save, 'trail-chalk')).toMatchObject({ ok: true, balanceAfter: 400 });
    expect(save.wallet).toEqual({ credits: 400, earnedTotal: 1000, spentTotal: 600 });
    expect(save.owned).toEqual(['trail-chalk']);
    // buying does not equip
    expect(WEAPON_IDS.every((w) => save.loadout[w].trail === null)).toBe(true);
  });

  test('cannot overspend: too few Credits buys nothing and says how many are missing', () => {
    const save = rich(599);
    expect(canBuy(save, 'trail-chalk')).toMatchObject({ ok: false, reason: 'not-enough-credits', short: 1 });
    expect(buy(save, 'trail-chalk')).toMatchObject({ ok: false, reason: 'not-enough-credits', short: 1 });
    expect(save.wallet).toEqual({ credits: 599, earnedTotal: 599, spentTotal: 0 });
    expect(save.owned).toEqual([]);
    expect(buy(rich(0), 'outfit-first-runner')).toMatchObject({ ok: false, short: 6000 });
    // exactly enough is enough, and leaves exactly nothing
    const exact = rich(600);
    expect(buy(exact, 'trail-chalk').ok).toBe(true);
    expect(exact.wallet.credits).toBe(0);
    expect(buy(exact, 'accessory-cord-wrap')).toMatchObject({
      ok: false,
      reason: 'not-enough-credits',
      short: 300,
    });
    expect(exact.wallet.credits).toBe(0);
  });

  test('cannot buy twice', () => {
    const save = rich(5000);
    expect(buy(save, 'trail-chalk').ok).toBe(true);
    expect(canBuy(save, 'trail-chalk')).toMatchObject({ ok: false, reason: 'already-owned' });
    expect(buy(save, 'trail-chalk')).toMatchObject({ ok: false, reason: 'already-owned' });
    expect(save.wallet.credits).toBe(4400);
    expect(save.owned).toEqual(['trail-chalk']);
  });

  test('cannot skip a tier: tiers are bought in order', () => {
    const save = rich(100000);
    expect(ownedTier(save, 'edge')).toBe(1);
    expect(buy(save, 'tier-edge-3')).toMatchObject({
      ok: false,
      reason: 'tier-order',
      requires: 'tier-edge-2',
    });
    expect(buy(save, 'tier-edge-5')).toMatchObject({
      ok: false,
      reason: 'tier-order',
      requires: 'tier-edge-4',
    });
    expect(save.wallet.credits).toBe(100000);
    expect(buy(save, 'tier-edge-2').ok).toBe(true);
    expect(ownedTier(save, 'edge')).toBe(2);
    expect(buy(save, 'tier-edge-4')).toMatchObject({
      ok: false,
      reason: 'tier-order',
      requires: 'tier-edge-3',
    });
    expect(buy(save, 'tier-edge-3').ok).toBe(true);
    expect(buy(save, 'tier-edge-4').ok).toBe(true);
    expect(buy(save, 'tier-edge-5').ok).toBe(true);
    expect(ownedTier(save, 'edge')).toBe(5);
    expect(save.wallet.credits).toBe(100000 - 13800);
    expect(save.wallet.spentTotal).toBe(13800);
  });

  test("items made for a weapon cannot be bought before that weapon is unlocked; the sword's always can", () => {
    const save = rich(100000);
    for (const id of ['tier-fangs-2', 'finish-fangs-twin', 'flourish-fangs'])
      expect(buy(save, id), id).toMatchObject({ ok: false, reason: 'weapon-locked', weapon: 'fangs' });
    expect(save.wallet.credits).toBe(100000);
    for (const id of ['tier-edge-2', 'finish-edge-gilt', 'flourish-edge'])
      expect(buy(save, id).ok, id).toBe(true);
    // effects, trails and runner items are for anyone
    for (const id of [
      'effect-embers',
      'trail-woven',
      'outfit-courier',
      'armour-slit-visor',
      'accessory-parcel-tag',
    ])
      expect(buy(save, id).ok, id).toBe(true);
    save.campaign.weapons.push('fangs');
    for (const id of ['tier-fangs-2', 'finish-fangs-twin', 'flourish-fangs'])
      expect(buy(save, id).ok, id).toBe(true);
  });

  test('an unknown item is refused', () => {
    const save = rich(5000);
    expect(buy(save, 'tier-edge-1')).toEqual({ ok: false, reason: 'unknown-item' });
    expect(buy(save, '')).toEqual({ ok: false, reason: 'unknown-item' });
    expect(save.wallet.credits).toBe(5000);
  });

  test('all 119 items can be bought, in catalogue order, for exactly 181,800', () => {
    const save = rich(181800, ['fangs', 'caster', 'breaker', 'lash', 'gauntlets', 'line']);
    for (const item of SHOP_ITEMS) expect(buy(save, item.id).ok, item.id).toBe(true);
    expect(save.owned).toHaveLength(119);
    expect(save.wallet).toEqual({ credits: 0, earnedTotal: 181800, spentTotal: 181800 });
    for (const item of SHOP_ITEMS)
      expect(canBuy(save, item.id)).toMatchObject({ ok: false, reason: 'already-owned' });
    for (const w of WEAPON_IDS) expect(ownedTier(save, w)).toBe(5);
  });

  test('one Credit short of the whole catalogue leaves exactly one item unbought', () => {
    const save = rich(181799, ['fangs', 'caster', 'breaker', 'lash', 'gauntlets', 'line']);
    const refused = SHOP_ITEMS.filter((item) => !buy(save, item.id).ok);
    expect(refused.map((i) => i.id)).toEqual(['flourish-line']);
    expect(save.wallet.credits).toBe(999);
    expect(save.wallet.credits).toBeGreaterThanOrEqual(0);
  });
});

describe('equipping', () => {
  const stocked = () => {
    const save = rich(181800, ['fangs']);
    for (const id of [
      'tier-edge-2',
      'tier-edge-3',
      'finish-edge-gilt',
      'finish-edge-plate',
      'finish-fangs-twin',
      'flourish-edge',
      'effect-embers',
      'trail-woven',
      'outfit-courier',
      'outfit-oilskin',
      'armour-slit-visor',
      'armour-prism-visor',
      'armour-piston-greaves',
      'accessory-woven-scarf',
    ])
      expect(buy(save, id).ok, id).toBe(true);
    return save;
  };

  test('a new save wears nothing: tier 1 and the plain look everywhere', () => {
    const save = defaultSave();
    for (const w of WEAPON_IDS)
      expect(save.loadout[w]).toEqual({ tier: 1, finish: null, effect: null, trail: null, flourish: null });
    expect(Object.keys(save.loadout.runner).sort()).toEqual([...RUNNER_SLOTS].sort());
    expect(Object.values(save.loadout.runner).every((v) => v === null)).toBe(true);
  });

  test('owned items equip, and are remembered per weapon', () => {
    const save = stocked();
    expect(equip(save, 'finish-edge-gilt')).toMatchObject({ ok: true, slot: 'finish', weapon: 'edge' });
    expect(equip(save, 'finish-fangs-twin')).toMatchObject({ ok: true, weapon: 'fangs' });
    expect(equip(save, 'flourish-edge').ok).toBe(true);
    expect(equip(save, 'effect-embers', 'edge').ok).toBe(true);
    expect(equip(save, 'trail-woven', 'fangs').ok).toBe(true);
    expect(save.loadout.edge).toEqual({
      tier: 1,
      finish: 'finish-edge-gilt',
      effect: 'effect-embers',
      trail: null,
      flourish: 'flourish-edge',
    });
    expect(save.loadout.fangs).toEqual({
      tier: 1,
      finish: 'finish-fangs-twin',
      effect: null,
      trail: 'trail-woven',
      flourish: null,
    });
    // an effect is bought once and can be worn by more than one weapon
    expect(equip(save, 'effect-embers', 'fangs').ok).toBe(true);
    expect(save.loadout.edge.effect).toBe('effect-embers');
    expect(save.loadout.fangs.effect).toBe('effect-embers');
    // a second finish replaces the first, on that weapon only
    expect(equip(save, 'finish-edge-plate').ok).toBe(true);
    expect(save.loadout.edge.finish).toBe('finish-edge-plate');
    expect(save.loadout.fangs.finish).toBe('finish-fangs-twin');
    // a finish goes on its own weapon whatever weapon is named
    expect(equip(save, 'finish-edge-gilt', 'fangs')).toMatchObject({ ok: true, weapon: 'edge' });
    expect(save.loadout.fangs.finish).toBe('finish-fangs-twin');
  });

  test('tiers: any owned tier can be shown, including going back to tier 1', () => {
    const save = stocked();
    expect(equip(save, 'tier-edge-3')).toMatchObject({ ok: true, slot: 'tier', weapon: 'edge' });
    expect(save.loadout.edge.tier).toBe(3);
    expect(equipTier(save, 'edge', 2)).toBe(true);
    expect(save.loadout.edge.tier).toBe(2);
    expect(equipTier(save, 'edge', 4)).toBe(false);
    expect(equipTier(save, 'edge', 0)).toBe(false);
    expect(equipTier(save, 'edge', 2.5)).toBe(false);
    expect(save.loadout.edge.tier).toBe(2);
    expect(equipTier(save, 'edge', 1)).toBe(true);
    expect(save.loadout.edge.tier).toBe(1);
    expect(equipTier(save, 'caster', 1)).toBe(false); // not unlocked
  });

  test('the runner: one outfit, and armour and accessories mixed freely by slot', () => {
    const save = stocked();
    for (const id of [
      'outfit-courier',
      'armour-slit-visor',
      'armour-piston-greaves',
      'accessory-woven-scarf',
    ])
      expect(equip(save, id).ok, id).toBe(true);
    expect(save.loadout.runner).toEqual({
      outfit: 'outfit-courier',
      hands: null,
      shoulders: null,
      legs: 'armour-piston-greaves',
      visor: 'armour-slit-visor',
      scarf: 'accessory-woven-scarf',
      charm: null,
      wrap: null,
    });
    expect(equip(save, 'outfit-oilskin').ok).toBe(true);
    expect(equip(save, 'armour-prism-visor').ok).toBe(true);
    expect(save.loadout.runner).toMatchObject({
      outfit: 'outfit-oilskin',
      visor: 'armour-prism-visor',
      legs: 'armour-piston-greaves',
    });
  });

  test('what is not owned cannot be equipped', () => {
    const save = stocked();
    expect(equip(save, 'trail-chalk', 'edge')).toEqual({ ok: false, reason: 'not-owned' });
    expect(equip(save, 'tier-edge-4')).toEqual({ ok: false, reason: 'not-owned' });
    expect(equip(save, 'made-up')).toEqual({ ok: false, reason: 'unknown-item' });
    expect(save.loadout.edge.trail).toBeNull();
    expect(save.loadout.edge.tier).toBe(1);
  });

  test('weapon items need their weapon unlocked to equip, even when owned', () => {
    const save = stocked();
    // an imported or older save can own an item for a weapon that is not unlocked here
    save.owned.push('finish-caster-bone', 'tier-caster-2');
    expect(canEquip(save, 'finish-caster-bone')).toEqual({
      ok: false,
      reason: 'weapon-locked',
      weapon: 'caster',
    });
    expect(equip(save, 'tier-caster-2')).toEqual({ ok: false, reason: 'weapon-locked', weapon: 'caster' });
    expect(equip(save, 'effect-embers', 'caster')).toEqual({
      ok: false,
      reason: 'weapon-locked',
      weapon: 'caster',
    });
    expect(save.loadout.caster).toEqual({ tier: 1, finish: null, effect: null, trail: null, flourish: null });
    // an effect or a trail has to be told which weapon it goes on
    expect(equip(save, 'effect-embers')).toEqual({ ok: false, reason: 'needs-weapon' });
    save.campaign.weapons.push('caster');
    expect(equip(save, 'finish-caster-bone').ok).toBe(true);
    expect(equip(save, 'tier-caster-2').ok).toBe(true);
    expect(equip(save, 'effect-embers', 'caster').ok).toBe(true);
    expect(save.loadout.caster).toMatchObject({
      tier: 2,
      finish: 'finish-caster-bone',
      effect: 'effect-embers',
    });
  });

  test('unequip puts a slot back to plain, and says whether anything changed', () => {
    const save = stocked();
    equip(save, 'finish-edge-gilt');
    equip(save, 'tier-edge-3');
    equip(save, 'outfit-courier');
    expect(unequip(save, 'finish', 'edge')).toBe(true);
    expect(unequip(save, 'finish', 'edge')).toBe(false);
    expect(unequip(save, 'tier', 'edge')).toBe(true);
    expect(save.loadout.edge).toMatchObject({ tier: 1, finish: null });
    expect(unequip(save, 'outfit')).toBe(true);
    expect(unequip(save, 'outfit')).toBe(false);
    expect(unequip(save, 'trail')).toBe(false); // a weapon slot needs its weapon
    expect(save.loadout.runner.outfit).toBeNull();
    // unequipping takes nothing away
    expect(isOwned(save, 'finish-edge-gilt')).toBe(true);
    expect(save.wallet.spentTotal).toBeGreaterThan(0);
  });

  test('every one of the 119 items can be bought and then equipped', () => {
    const save = rich(181800, ['fangs', 'caster', 'breaker', 'lash', 'gauntlets', 'line']);
    for (const item of SHOP_ITEMS) {
      expect(buy(save, item.id).ok, item.id).toBe(true);
      const on = item.weapon ?? 'lash';
      expect(equip(save, item.id, on).ok, item.id).toBe(true);
      expect(itemStatus(save, item.id, on)!.state, item.id).toBe('equipped');
    }
    for (const w of WEAPON_IDS) expect(save.loadout[w].tier).toBe(5);
    // the loadout survives being written out and read back
    const back = sanitizeSave(JSON.parse(JSON.stringify(save)));
    expect(back.loadout).toEqual(save.loadout);
    expect(back.owned).toEqual(save.owned);
    expect(back.wallet).toEqual(save.wallet);
  });
});

describe('what the shop shows for an item', () => {
  test('affordable, short by so many, locked, owned, equipped', () => {
    const save = rich(1000);
    expect(itemStatus(save, 'trail-chalk')).toEqual({ state: 'affordable', short: 0 });
    expect(itemStatus(save, 'trail-woven')).toEqual({ state: 'short', short: 1000 });
    expect(itemStatus(save, 'tier-edge-2')).toEqual({ state: 'affordable', short: 0 });
    expect(itemStatus(save, 'tier-edge-3')).toEqual({ state: 'locked', short: 1000, reason: 'tier-order' });
    expect(itemStatus(save, 'finish-lash-vine')).toEqual({
      state: 'locked',
      short: 0,
      reason: 'weapon-locked',
    });
    expect(itemStatus(save, 'nope')).toBeNull();
    buy(save, 'trail-chalk');
    expect(itemStatus(save, 'trail-chalk', 'edge')).toEqual({ state: 'owned', short: 0 });
    equip(save, 'trail-chalk', 'edge');
    expect(itemStatus(save, 'trail-chalk', 'edge')).toEqual({ state: 'equipped', short: 0 });
    // with no weapon named, an effect or trail counts as equipped when any weapon wears it
    expect(itemStatus(save, 'trail-chalk')).toEqual({ state: 'equipped', short: 0 });
    unequip(save, 'trail', 'edge');
    expect(itemStatus(save, 'trail-chalk')).toEqual({ state: 'owned', short: 0 });
  });
});
