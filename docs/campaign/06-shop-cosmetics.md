# 06 · Shop and cosmetic progression

Status: proposal for review (Phase 0). Prices are starting values.

## Principles

- **Cosmetic only.** Nothing sold changes damage, speed, reach or any rule. Weapons themselves are never sold; they come from the campaign.
- **Credits only.** Earned by playing (05). No real-money purchases.
- **You see what you buy.** Every item has a live 3D preview before purchase.
- **Nothing existing is taken away.** The cosmetics already unlocked by achievements (suit accents, burst styles, action lines, HUD themes, the Frost and Celestial sword forms) stay free and stay unlocked the same way.

## Where it is

- From the main menu and from the campaign hub (the **Armoury** station), and from the results screen.
- The existing "Credits" menu page (who made the game) is renamed **About**, so the word Credits means only the currency.

## Categories and catalogue

| Category           | What changes                                                | Items                 | Prices                             | Subtotal    |
| ------------------ | ----------------------------------------------------------- | --------------------- | ---------------------------------- | ----------- |
| **Weapon tiers**   | The weapon's actual model (see below)                       | 4 per weapon × 7 = 28 | 800 / 2,000 / 4,000 / 7,000        | 96,600      |
| **Finishes**       | Materials and colourway, on any tier                        | 6 per weapon × 7 = 42 | 4 at 300, 2 at 700 per weapon      | 18,200      |
| **Weapon effects** | Aura along the weapon (embers, frost breath, static, motes) | 8                     | 4 at 1,200, 3 at 2,000, 1 at 3,000 | 13,800      |
| **Trails**         | The streak a swing or shot leaves                           | 8                     | 4 at 600, 3 at 1,200, 1 at 2,000   | 8,000       |
| **Runner outfits** | Whole-figure redesigns (new geometry)                       | 6                     | 2 at 2,500, 3 at 4,000, 1 at 6,000 | 23,000      |
| **Armour pieces**  | Gauntlets, pauldrons, greaves, visors, mixed freely         | 8                     | 4 at 800, 4 at 1,500               | 9,200       |
| **Accessories**    | Scarves, charms, sheath wraps                               | 12                    | 6 at 300, 4 at 600, 2 at 900       | 6,000       |
| **Flourishes**     | A draw, idle or victory animation per weapon                | 7                     | 1,000 each                         | 7,000       |
| **Total**          |                                                             | **119**               |                                    | **181,800** |

## Weapon tiers: the weapon evolves

Each of the seven weapons has five appearance tiers. Tier 1 is free. Tiers are bought in order, so a weapon visibly grows with its owner. Each tier is a different model, not a recolour.

| Tier | Name       | Rarity    | Price | What changes                                                                         |
| ---- | ---------- | --------- | ----- | ------------------------------------------------------------------------------------ |
| 1    | Standard   | Common    | owned | The weapon as found                                                                  |
| 2    | Reinforced | Rare      | 800   | Added plating, rivets, a braced guard or housing                                     |
| 3    | Advanced   | Epic      | 2,000 | Reshaped edge or barrel, inset light channels, a visible energy core                 |
| 4    | Elite      | Epic      | 4,000 | A new silhouette: second fuller, split guard, moving parts, engraving                |
| 5    | Legendary  | Legendary | 7,000 | A full redesign with animated materials, floating components and its own idle effect |

For the sword, tiers work alongside its forms: a form (Inferno and the rest) transforms whichever tier is equipped.

## Rarity

Common, Rare, Epic, Legendary. Rarity marks how elaborate an item is and sets its price band. It is shown as a border and label, and can be filtered.

## Shop interface

- **Layout.** Category tabs on the left; a grid of items in the middle; a large 3D preview on the right.
- **Preview.** The real model on a turntable. Drag to rotate, scroll to zoom; for weapons, a button plays a swing or shot so trails and effects can be seen. Runner items are shown on the runner.
- **Each item shows.** Name, rarity, one-line description, price, and its state: Owned, Equipped, Affordable, or how many Credits short.
- **Filters.** By weapon, by rarity, by owned or not.
- **Buying.** Select, then **Buy**, then a confirmation panel showing the item, its price, and the balance before and after. Nothing is charged without that second confirmation.
- **Limits.** The Buy button is disabled when the balance is too low; a tier is disabled until the tier before it is owned.
- **Equipping.** Owned items equip with one click and are remembered per weapon.
- **Persistence.** Purchases, ownership and equipped choices are saved immediately and survive refreshes and new builds (08).

## Tests the shop must pass

- Cannot buy with too few Credits; cannot buy twice; cannot skip a tier.
- A cancelled confirmation charges nothing.
- Balance, ownership and equipped state survive a page refresh.
- Every one of the 119 items previews, buys and equips. No placeholder entries.
