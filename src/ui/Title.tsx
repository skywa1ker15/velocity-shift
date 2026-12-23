/**
 * What the first download draws: the title, and what can go wrong before there is a game. It must not
 * import the game (or anything that does): the title would wait for it.
 */
import { useCallback, useEffect, useLayoutEffect, type MouseEvent } from 'react';
import { ask, wantsRun, type Wish } from '../app/first';
import { useUi } from '../app/store';

export function Logo({ small, stack }: { small?: boolean; stack?: boolean }) {
  return (
    <h1 className={'logo' + (small ? ' small' : '') + (stack ? ' stack' : '')} aria-label="Velocity: Shift">
      <span className="logo-a">VELOCITY</span>
      <span className="logo-sep" aria-hidden>
        <i />
        <i />
        <i />
      </span>
      <span className="logo-b">SHIFT</span>
    </h1>
  );
}

/** What is special about it, in one line. */
export const TAGLINE = 'Run. The whole world changes art style around you.';

/** Keys that belong to the browser or only hold others: they do not start anything. */
const NOT_A_START = /^(Escape|Tab|F\d+|Shift|Control|Alt|AltGraph|Meta|CapsLock|ContextMenu|Dead)$/;

/** Everything shown before the game has loaded; `App` has the rest. */
export function Front() {
  const screen = useUi((s) => s.screen);
  const failed = useUi((s) => s.bootFailed);
  // the page's own first picture has done its work
  const drawn = failed || screen !== 'boot';
  useLayoutEffect(() => {
    if (drawn) document.getElementById('shell')?.remove();
  }, [drawn]);
  if (failed) return <LoadFailed />;
  return screen === 'title' ? <Title /> : screen === 'unsupported' ? <Unsupported /> : null;
}

/**
 * The first click, key or tap starts the sound, and it takes the mouse as well: a first visit goes
 * straight into a run, a returning player to the menu. While the game is still loading the press is
 * kept (app/first.ts), and the title says so.
 */
function Title() {
  const first = useUi((s) => s.first);
  const touch = useUi((s) => s.touch);
  const booted = useUi((s) => s.booted);
  const wish = useUi((s) => s.wish);
  const go = useCallback((by: Wish['by'], menu = false) => ask({ menu, by }), []);
  const click = (e: MouseEvent, menu = false) => {
    const type = (e.nativeEvent as PointerEvent).pointerType;
    go(type === 'touch' || (!type && touch) ? 'touch' : 'mouse', menu);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || NOT_A_START.test(e.key)) return;
      // (its own button does what it says)
      if (e.target instanceof HTMLButtonElement) return;
      go('key');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [go]);
  const run = !!wish && wantsRun(wish, first);
  return (
    <div
      className={'screen title' + (booted ? '' : ' early')}
      data-ready={booted || undefined}
      onClick={click}
      role="button"
      tabIndex={0}
      aria-label={first ? 'Click to play' : 'Click to start'}
    >
      <Logo />
      <p className="tagline">{TAGLINE}</p>
      <p className="pulse">
        {wish ? 'LOADING…' : `${touch ? 'TAP' : 'CLICK'} TO ${first ? 'PLAY' : 'START'}`}
      </p>
      {!booted && (
        <div className="title-load" role="status">
          <i aria-hidden />
          {!wish
            ? 'Still loading. You can start now: it begins as soon as it can.'
            : !run
              ? 'The menu opens as soon as it has loaded.'
              : wish.by === 'mouse' || wish.by === 'key'
                ? 'Your run starts by itself. Esc gives the mouse back.'
                : 'Your run starts by itself as soon as it has loaded.'}
        </div>
      )}
      <p className="fine">
        {wish ? '' : touch ? 'One thumb or two · ' : 'Or press any key or gamepad button · '}headphones
        recommended
      </p>
      {first && (
        <button
          type="button"
          className="btn ghost title-menu"
          onClick={(e) => {
            e.stopPropagation();
            click(e, true);
          }}
        >
          Menu
        </button>
      )}
    </div>
  );
}

function LoadFailed() {
  return (
    <div className="screen notice" role="alert" data-notice="load-failed">
      <Logo small />
      <h2>The game did not finish loading</h2>
      <p>
        Part of it could not be downloaded. Check your connection and try again: what has already arrived is
        kept, so it will be quicker.
      </p>
      <button type="button" className="btn primary" autoFocus onClick={() => location.reload()}>
        Try again
      </button>
    </div>
  );
}

function Unsupported() {
  return (
    <div className="screen notice">
      <Logo small />
      <h2>This browser can’t run the game</h2>
      <p>
        VELOCITY: SHIFT needs WebGL 2, which is missing or switched off here. It runs in current versions of
        Chrome, Edge and Firefox on a desktop or laptop. If you are already using one of those, check that
        hardware acceleration is enabled in the browser settings.
      </p>
    </div>
  );
}
