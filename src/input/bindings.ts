/** Rebindable actions and their defaults. Codes are KeyboardEvent.code values or Mouse0..Mouse4. */

export type Action =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'jump'
  | 'sprint'
  | 'slide'
  | 'dash'
  | 'attack'
  | 'sword'
  | 'surge'
  | 'restart'
  | 'pause'
  // combat: the campaign's weapon keys (see campaignActions below)
  | 'alt'
  | 'weapon1'
  | 'weapon2'
  | 'weapon3'
  | 'weapon4'
  | 'weapon5'
  | 'weapon6'
  | 'weapon7';

export type Bindings = Record<Action, string[]>;

export const actionLabels: Record<Action, string> = {
  forward: 'Move forward',
  back: 'Move back',
  left: 'Strafe left',
  right: 'Strafe right',
  jump: 'Jump / double jump / wall jump',
  sprint: 'Sprint',
  slide: 'Slide',
  dash: 'Dash',
  attack: 'Sword slash (draws the sword)',
  sword: 'Draw / sheathe sword',
  surge: 'Surge: slow the world (Evolve, needs Timeslip)',
  restart: 'Restart checkpoint (hold: level)',
  pause: 'Pause',
  // combat:
  alt: "Alternate attack (the weapon's special)",
  weapon1: 'Weapon 1: Shift Edge',
  weapon2: 'Weapon 2: Twin Fangs',
  weapon3: 'Weapon 3: Arc Caster',
  weapon4: 'Weapon 4: Breaker',
  weapon5: 'Weapon 5: Tether Lash',
  weapon6: 'Weapon 6: Rift Gauntlets',
  weapon7: 'Weapon 7: The First Line',
};

export const actionOrder: Action[] = [
  'forward',
  'back',
  'left',
  'right',
  'jump',
  'sprint',
  'slide',
  'dash',
  'attack',
  'sword',
  'surge',
  'restart',
  'pause',
];

// combat: the campaign's actions. They are bound and saved like any other, but are kept out of
// `actionOrder` so the controls page of the existing game is unchanged until the campaign's
// interface lists them.
export const campaignActions: Action[] = [
  'alt',
  'weapon1',
  'weapon2',
  'weapon3',
  'weapon4',
  'weapon5',
  'weapon6',
  'weapon7',
];
/** The weapon slot (1..7) an action selects, or 0. */
export const weaponSlotOf = (a: Action): number => (a.startsWith('weapon') ? Number(a.slice(6)) : 0);

// Slide defaults to C: Ctrl+W closes the browser tab, which would happen constantly while sliding forward.
export const defaultBindings: Bindings = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  sprint: ['ShiftLeft'],
  slide: ['KeyC', 'Mouse1'],
  dash: ['KeyQ', 'KeyE'],
  attack: ['Mouse0', 'KeyF'],
  sword: ['KeyX'],
  surge: ['KeyV', 'KeyG'],
  restart: ['KeyR'],
  pause: ['KeyP'],
  // combat:
  alt: ['KeyZ', 'Mouse2'],
  weapon1: ['Digit1'],
  weapon2: ['Digit2'],
  weapon3: ['Digit3'],
  weapon4: ['Digit4'],
  weapon5: ['Digit5'],
  weapon6: ['Digit6'],
  weapon7: ['Digit7'],
};

export function sanitizeBindings(raw: unknown): Bindings {
  const out: any = {};
  // combat: the campaign's actions are filled in too (older saves do not have them)
  for (const a of [...actionOrder, ...campaignActions]) {
    const v = raw && typeof raw === 'object' ? (raw as any)[a] : undefined;
    out[a] =
      Array.isArray(v) && v.every((x) => typeof x === 'string') ? v.slice(0, 2) : [...defaultBindings[a]];
  }
  return out;
}

/** Actions already using `code` (other than `except`). */
export function findConflicts(b: Bindings, code: string, except: Action): Action[] {
  return actionOrder.filter((a) => a !== except && b[a].includes(code));
}

export const usesCtrl = (b: Bindings) => b.slide.some((c) => c.startsWith('Control'));

const special: Record<string, string> = {
  Space: 'SPACE',
  ShiftLeft: 'SHIFT',
  ShiftRight: 'R-SHIFT',
  ControlLeft: 'CTRL',
  ControlRight: 'R-CTRL',
  AltLeft: 'ALT',
  AltRight: 'R-ALT',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Mouse0: 'LMB',
  Mouse1: 'RMB',
  Mouse2: 'MMB',
  Mouse3: 'MOUSE 4',
  Mouse4: 'MOUSE 5',
  Escape: 'ESC',
  Enter: 'ENTER',
  Tab: 'TAB',
  Backquote: '`',
};

export function keyLabel(code: string | undefined): string {
  if (!code) return '—';
  if (special[code]) return special[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'NUM ' + code.slice(6);
  return code.toUpperCase();
}
