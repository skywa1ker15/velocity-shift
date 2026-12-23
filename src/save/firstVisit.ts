/** Whether anything has been played here, told without loading the save system (the title asks first). */
import type { SaveData } from './SaveSystem';

export const SAVE_KEY = 'velocity-shift.save';

type Played = Partial<Pick<SaveData, 'totals' | 'endless' | 'levels'>>;
export const neverPlayed = ({ totals, endless, levels }: Played) =>
  !totals?.runs && !totals?.distance && !endless?.runs && !Object.keys(levels ?? {}).length;

/** The same from the stored text. (Only for the title's wording: the game decides on the save itself.) */
export function looksNew(text: string | null): boolean {
  try {
    return !text || neverPlayed(JSON.parse(text) ?? {});
  } catch {
    return false; // (there is a save, and the game will bring back what it can)
  }
}
