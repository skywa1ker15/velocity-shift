/**
 * Weapon metadata: what each of the seven weapons is called and what it is for.
 * Text only (names, style, strengths, weaknesses), from docs/campaign/04. Behaviour, models and
 * sounds live with the combat simulation and the weapon views.
 *
 * Public API
 *   WEAPONS            Record<WeaponId, WeaponMeta>
 *   WEAPON_LIST        the same seven, in the order of contract.WEAPON_IDS
 *   weaponMeta(id)     one weapon
 *   type WeaponMeta
 */
import { WEAPON_IDS, type ChapterId, type WeaponId } from './contract';

export interface WeaponMeta {
  id: WeaponId;
  name: string;
  /** What kind of thing it is ("Dual blades"). */
  form: string;
  /** The chapter whose Keystone becomes it; null for the sword, which is owned from the start. */
  chapter: ChapterId | null;
  style: string;
  /** One line. */
  description: string;
  strengths: string[];
  weaknesses: string[];
  /** Its special ability, where it has a named one. */
  special: { name: string; description: string } | null;
}

export const WEAPONS: Record<WeaponId, WeaponMeta> = {
  edge: {
    id: 'edge',
    name: 'Shift Edge',
    form: 'Sword',
    chapter: null,
    style: 'Balanced blade, five slash kinds',
    description: "The runner's blade: the weapon every encounter can be finished with.",
    strengths: ['Anything, adequately'],
    weaknesses: ['Nothing, but it excels at nothing'],
    special: null,
  },
  fangs: {
    id: 'fangs',
    name: 'Twin Fangs',
    form: 'Dual blades',
    chapter: 1,
    style: 'Fast, close, mobile',
    description: 'Paired short blades that cut twice as fast as the sword and never slow you down.',
    strengths: ['Groups of light enemies'],
    weaknesses: ['Armour', 'Shields', 'Stone'],
    special: {
      name: 'Crossfall',
      description: 'A dash through a target with an X-cut. A kill refunds it.',
    },
  },
  caster: {
    id: 'caster',
    name: 'Arc Caster',
    form: 'Energy sidearm',
    chapter: 2,
    style: 'Ranged, recharged by speed',
    description: 'An energy sidearm whose eight-charge cell refills as you run.',
    strengths: ['Flyers', 'Far targets', 'Switches'],
    weaknesses: ['Heavies', 'Close quarters'],
    special: {
      name: 'Arc',
      description: 'Hold to charge a shot that chains to three nearby targets or pierces a line.',
    },
  },
  breaker: {
    id: 'breaker',
    name: 'Breaker',
    form: 'Two-handed maul',
    chapter: 3,
    style: 'Slow, heavy, launches',
    description: 'A two-handed maul whose wide, slow swings stagger, knock back and break structures.',
    strengths: ['Armour', 'Shields', 'Structures'],
    weaknesses: ['Fast enemies', 'Flyers'],
    special: {
      name: 'Slam',
      description: 'From the air, drop into a shockwave. On the ground, an uppercut that launches you.',
    },
  },
  lash: {
    id: 'lash',
    name: 'Tether Lash',
    form: 'Chain blade',
    chapter: 4,
    style: 'Long reach, pull and swing',
    description: 'A chain blade with six metres of reach that latches, swings and pulls.',
    strengths: ['Crowds', 'Shields', 'Traversal'],
    weaknesses: ['Single tough targets'],
    special: {
      name: 'Tether',
      description: 'Latch onto a tether bloom, ledge ring or enemy, then swing, zip or pull.',
    },
  },
  gauntlets: {
    id: 'gauntlets',
    name: 'Rift Gauntlets',
    form: 'Gauntlets',
    chapter: 5,
    style: 'Parry and blink-strike',
    description: "Short palm strikes that turn an enemy's attack back on it when timed to the tell.",
    strengths: ['Elites', 'Projectiles'],
    weaknesses: ['Crowds', 'Structures'],
    special: {
      name: 'Rift',
      description: 'Mark up to three targets by looking at them, then blink through each in turn.',
    },
  },
  line: {
    id: 'line',
    name: 'The First Line',
    form: 'Path ribbon',
    chapter: 6,
    style: 'Your path is the blade',
    description: 'The last second and a half of your own path becomes a live cutting ribbon.',
    strengths: ['Everything, at speed'],
    weaknesses: ['Anything, standing still'],
    special: {
      name: 'Weave',
      description: 'Briefly borrow the special of any other weapon you own.',
    },
  },
};

export const WEAPON_LIST: readonly WeaponMeta[] = WEAPON_IDS.map((id) => WEAPONS[id]);
export const weaponMeta = (id: WeaponId): WeaponMeta => WEAPONS[id];
