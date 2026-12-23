/**
 * What touch players see over the game: a pause button, a sword button (and Surge's, once it is ready),
 * and the stick, which is only there while a thumb is on it. The rest of the glass is one large control
 * (input/touch.ts), so nothing else needs to be drawn or aimed at.
 */
import { useEffect, useRef, useState } from 'react';
import { useUi } from '../app/store';
import { canFullscreen, isFullscreen, toggleFullscreen } from '../app/phone';
import { GESTURES, gestureName, TOUCH } from '../input/touch';
import type { Action } from '../input/bindings';
import { useGame } from './App';

/**
 * A button for play: it acts as the thumb lands. `lift`: as it lifts, for one that changes the screen
 * (or the rest of the tap would press whatever has come up under it).
 */
function Pad({
  name,
  label,
  lift,
  onPress,
  children,
}: {
  name: string;
  label: string;
  lift?: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={'tbtn ' + name}
      aria-label={label}
      tabIndex={-1}
      onPointerDown={(e) => {
        e.preventDefault();
        if (!lift) onPress();
      }}
      onClick={() => lift && onPress()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

export function TouchControls() {
  const game = useGame();
  const on = useUi((s) => s.touch && s.screen === 'playing');
  const surge = useUi((s) => !!s.hud.evo?.canSurge);
  if (!on) return null;
  return (
    <div className="touch-layer">
      <Stick />
      <Pad name="t-pause" label="Pause" lift onPress={() => game.pause()}>
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" fill="currentColor" />
        </svg>
      </Pad>
      {surge && (
        <Pad name="t-surge" label="Surge" onPress={() => game.input.touchPress('surge')}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M13.5 2L5 13.5h5.2L9 22l9.5-12.5h-5.7z" fill="currentColor" />
          </svg>
        </Pad>
      )}
      <Pad name="t-sword" label="Sword" onPress={() => game.input.touchPress('attack')}>
        <svg viewBox="0 0 24 24" aria-hidden>
          <path
            d="M20.5 2.5L9.2 14.6l-1.5-1.5L18.4 3.4z M20.5 2.5l.3 3.6-8.8 9.7-1.5-1.5z M6.2 12.9l4.9 4.9-1.6 1.6-4.9-4.9z M4.9 16.6l2.5 2.5-2.9 2.9-1.9-.6-.6-1.9z"
            fill="currentColor"
          />
        </svg>
      </Pad>
    </div>
  );
}

/** The steering stick, drawn where the thumb is. Moved without React, once per frame. */
function Stick() {
  const game = useGame();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const el = ref.current,
        s = game.touch.gestures.stick;
      if (!el) return;
      el.style.opacity = s ? '1' : '0';
      if (!s) return;
      el.style.transform = `translate(${s.x0}px, ${s.y0}px)`;
      const dx = Math.max(-TOUCH.full, Math.min(TOUCH.full, s.x - s.x0)),
        dy = Math.max(-TOUCH.full, Math.min(TOUCH.full, s.y - s.y0));
      (el.firstElementChild as HTMLElement).style.transform = `translate(${dx}px, ${dy}px)`;
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [game]);
  return (
    <div className="t-stick" ref={ref} aria-hidden>
      <i />
    </div>
  );
}

/** In the corner of the menus, where the browser has a full screen to give. */
export function FullscreenButton() {
  const on = useUi((s) => s.touch && ['menu', 'ready', 'paused'].includes(s.screen) && !s.overlay);
  const [full, setFull] = useState(isFullscreen);
  useEffect(() => {
    const f = () => setFull(isFullscreen());
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  if (!on || !canFullscreen()) return null;
  return (
    <button
      type="button"
      className="tbtn t-full"
      aria-label={full ? 'Leave full screen' : 'Full screen'}
      onClick={() => void toggleFullscreen()}
    >
      <svg viewBox="0 0 24 24" aria-hidden>
        <path
          d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
      </svg>
    </button>
  );
}

const DOES: [Action, string][] = [
  ['left', 'Steer from side to side. The stick appears where your thumb lands.'],
  ['back', 'Slow down and stop. In the air, land short.'],
  ['sprint', 'Sprint, while you have stamina.'],
  ['jump', 'Jump. Tap again in the air for a double jump. Either thumb will do.'],
  ['slide', 'Slide under things. Keep the thumb down to slide for longer.'],
  ['dash', 'Dash forward, on the ground or in the air.'],
  ['attack', 'Cut what is in front of you.'],
];

/** The Controls screen for touch: every gesture and what it does. */
export function TouchGuide() {
  const game = useGame();
  useUi((s) => s.saveRev);
  const swap = game.settings.touchSwap;
  return (
    <div className="gestures">
      <p>You run forward by yourself.</p>
      <dl>
        {DOES.filter(([a]) => GESTURES[a]).map(([a, text]) => (
          <div key={a}>
            <dt>{gestureName(a, swap)}</dt>
            <dd>{text}</dd>
          </div>
        ))}
        <div>
          <dt>Drag</dt>
          <dd>Look around with your {swap ? 'left' : 'right'} thumb.</dd>
        </div>
      </dl>
      <p className="fine">
        Wall-running and vaulting are automatic. Steering help and thumb sides are in Settings, under
        Controls.
      </p>
    </div>
  );
}
