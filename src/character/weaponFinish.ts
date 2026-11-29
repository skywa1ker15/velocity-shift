/**
 * Weapon finishes (shop items 'finish-<weapon>-<key>'): each is a palette swap of the weapon's own
 * model, applied as the model is built (PartBuilder's tint). Cosmetic only: geometry, reach, hit
 * zones and every rule of play are untouched. The Evolve sword forms keep their own looks.
 *
 * Public API
 *   finishTint(id)          the recolouring function for a finish id (null for none or unknown)
 *   finishTints(id)         for the Fangs: [right blade, left blade] (Twin Tone differs per blade)
 *   finishSwatch(id)        three colours for shop swatches: [metal, trim, light]
 *   FINISH_LOOK_IDS         every finish that has a look (tests check the catalogue against it)
 */
import { FANG } from './FangsModel';
import { SWORD } from './SwordModel';

/** The parts of a weapon's palette a finish can change. */
interface Look {
  steel: number;
  edge: number;
  dark: number;
  guard: number;
  lacquer: number;
  brass: number;
  bone?: number;
  spine?: number;
}

// prettier-ignore
const LOOKS: Record<string, Look> = {
  // ----- Shift Edge
  'finish-edge-gilt':   { steel: 0xe2bf72, edge: 0xfff3cf, dark: 0x3a2814, guard: 0x7a5a2c, lacquer: 0xc9a074, brass: 0xffd27a, bone: 0xe8cf9e, spine: 0xb89148 },
  'finish-edge-slate':  { steel: 0x5d6c80, edge: 0xc7d6e8, dark: 0x141a24, guard: 0x26303f, lacquer: 0x1c2533, brass: 0x8aa2b8, bone: 0x9fb1c2, spine: 0x46546a },
  'finish-edge-blued':  { steel: 0x3f5a8c, edge: 0xb9cdf2, dark: 0x0c0d12, guard: 0x1d2438, lacquer: 0x0f1016, brass: 0x6f86b8, bone: 0x2a2e3a, spine: 0x2f4270 },
  'finish-edge-livery': { steel: 0xb4bcc8, edge: 0xf6f9ff, dark: 0x2a0d0f, guard: 0xc23a2e, lacquer: 0xd8432f, brass: 0xf2d6a0, bone: 0xf1e6d2, spine: 0x8e98a8 },
  'finish-edge-etch':   { steel: 0xbfe9f2, edge: 0xffffff, dark: 0x1a2440, guard: 0x5a6fd8, lacquer: 0x2c2160, brass: 0xff8ad8, bone: 0xc9f7ff, spine: 0x8fd3ff },
  'finish-edge-plate':  { steel: 0xf1efe8, edge: 0xffffff, dark: 0xd9d4c8, guard: 0xe8e4da, lacquer: 0xf6f3ec, brass: 0xd8d2c2, bone: 0xffffff, spine: 0xdcd8ce },
  // ----- Twin Fangs
  'finish-fangs-terracotta': { steel: 0xd6a15c, edge: 0xffe9c2, dark: 0x3a1c12, guard: 0x8c3d26, lacquer: 0xb4532f, brass: 0xe8b860 },
  'finish-fangs-tide':       { steel: 0x5fc2b0, edge: 0xd2fff4, dark: 0x0d1a1c, guard: 0x173336, lacquer: 0x112326, brass: 0x7ad6c2 },
  'finish-fangs-soot':       { steel: 0x2a2c33, edge: 0x9aa0ad, dark: 0x0a0a0d, guard: 0x8a6a34, lacquer: 0x111216, brass: 0xd4a656 },
  'finish-fangs-leaf':       { steel: 0x3f7a4a, edge: 0xc8f0c2, dark: 0x10200f, guard: 0x26452a, lacquer: 0xded6b8, brass: 0x9fbf6a },
  'finish-fangs-twin':       { steel: 0xe2bf72, edge: 0xfff3cf, dark: 0x3a2814, guard: 0x7a5a2c, lacquer: 0x3a2814, brass: 0xffd27a },
  'finish-fangs-frosted':    { steel: 0x15161c, edge: 0xf2f8ff, dark: 0x07070a, guard: 0x2a2d38, lacquer: 0x0c0d12, brass: 0xdfe8f4 },
};
/** Twin Tone's second blade: ink blue. */
const TWIN_LEFT: Look = {
  steel: 0x2f4a8c,
  edge: 0xc9d8ff,
  dark: 0x0b0f1e,
  guard: 0x1b2a55,
  lacquer: 0x0f1630,
  brass: 0x7f9be0,
};

export const FINISH_LOOK_IDS: readonly string[] = Object.keys(LOOKS);

function tintFor(look: Look, base: typeof SWORD | typeof FANG): (c: number) => number {
  const map = new Map<number, number>([
    [base.steel, look.steel],
    [base.edge, look.edge],
    [base.dark, look.dark],
    [base.guard, look.guard],
    [base.lacquer, look.lacquer],
    [base.brass, look.brass],
  ]);
  if ('bone' in base && look.bone !== undefined) map.set(base.bone, look.bone);
  if (look.spine !== undefined) map.set(0x7c8aa0, look.spine);
  return (c) => map.get(c) ?? c;
}

export function finishTint(id: string | null | undefined): ((c: number) => number) | null {
  const look = id ? LOOKS[id] : undefined;
  if (!look) return null;
  return tintFor(look, id!.startsWith('finish-fangs-') ? FANG : SWORD);
}

export function finishTints(
  id: string | null | undefined,
): [((c: number) => number) | null, ((c: number) => number) | null] {
  const right = finishTint(id);
  if (id === 'finish-fangs-twin') return [right, tintFor(TWIN_LEFT, FANG)];
  return [right, right];
}

export function finishSwatch(id: string): [number, number, number] | null {
  const l = LOOKS[id];
  return l ? [l.steel, l.guard, l.brass] : null;
}
