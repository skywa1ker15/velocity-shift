/**
 * The names of controls on screen: the key bound to an action or, while a gamepad is the device in use,
 * its button. Every hint in the game is drawn by these, so they all change over together.
 */
import { useUi } from '../app/store';
import { keyLabel, type Action } from '../input/bindings';
import { PAD, padLabel, type PadAction, type PadStyle } from '../input/pad';
import { gestureName } from '../input/touch';
import { useGame } from './App';

/** Plain shapes for the four face buttons that have no letter. */
const SHAPES = [
  'M5 5l14 14M19 5L5 19',
  'M12 4.5a7.5 7.5 0 110 15 7.5 7.5 0 010-15z',
  'M5 5h14v14H5z',
  'M12 4.5l8 14.5H4z',
];

/** One pad button. */
export function PadKey({ button, style }: { button: number | undefined; style: PadStyle }) {
  const shape = style === 'ps' && button !== undefined ? SHAPES[button] : undefined;
  return (
    <kbd className="padkey">
      {shape ? (
        <svg viewBox="0 0 24 24" role="img" aria-label={['Cross', 'Circle', 'Square', 'Triangle'][button!]}>
          <path d={shape} />
        </svg>
      ) : (
        padLabel(button, style)
      )}
    </kbd>
  );
}

/** What the pad does for actions its sticks and fixed buttons take care of. */
const FIXED: Partial<Record<Action, string>> = {
  forward: 'L STICK',
  back: 'L STICK',
  left: 'L STICK',
  right: 'L STICK',
};

/**
 * The control for an action. `both`: every one it has on the pad (the ready card teaches the shoulder
 * buttons as well as the face buttons).
 */
export function Key({ a, both }: { a: string; both?: boolean }) {
  const game = useGame();
  const pad = useUi((s) => s.pad);
  const touch = useUi((s) => s.touch);
  useUi((s) => s.saveRev);
  const action = a as Action;
  if (pad.on) {
    if (FIXED[action]) return <kbd className="padkey">{FIXED[action]}</kbd>;
    if (action === 'pause') return <PadKey button={PAD.start} style={pad.style} />;
    const bs = game.save.data.padBindings[action as PadAction] ?? [];
    return (
      <>
        {(both && bs.length ? bs : [bs[0]]).map((b, i) => (
          <PadKey key={i} button={b} style={pad.style} />
        ))}
      </>
    );
  }
  if (touch) {
    // what the thumb does, in words (nothing at all where there is no gesture for it)
    const name = gestureName(a, game.settings.touchSwap);
    return name ? <kbd className="touchkey">{name}</kbd> : null;
  }
  const codes = game.save.data.bindings[action] ?? [];
  if (action === 'forward') return <kbd>W A S D</kbd>;
  // prefer a keyboard key over a mouse button for the label when both are bound
  return <kbd>{keyLabel(codes.find((c) => !c.startsWith('Mouse')) ?? codes[0])}</kbd>;
}

/** The pad, or touch, is the device in use: there is no keyboard or mouse button to name. */
export const usePad = () => useUi((s) => s.pad.on || s.touch);

/** Along the bottom of every menu while a pad is in use: what A and B do. */
export function PadLegend() {
  const pad = useUi((s) => s.pad);
  const screen = useUi((s) => s.screen);
  const overlay = useUi((s) => s.overlay);
  if (!pad.on || ['boot', 'title', 'loading', 'playing', 'unsupported'].includes(screen)) return null;
  return (
    <div className="pad-legend">
      <span>
        <PadKey button={PAD.a} style={pad.style} /> Select
      </span>
      {(screen !== 'menu' || overlay) && (
        <span>
          <PadKey button={PAD.b} style={pad.style} /> {screen === 'paused' && !overlay ? 'Resume' : 'Back'}
        </span>
      )}
    </div>
  );
}
