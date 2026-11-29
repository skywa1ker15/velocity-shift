/**
 * The panel cinematic player: three to six comic panels, one after another, each with a slow
 * camera move and parallax across its layers, a narration box and a spoken line.
 *
 * Controls: Space, Enter, → or a click on the panel go to the next panel; ← goes back; Esc or the
 * Skip button ends the sequence. Panels also move on by themselves after their time.
 *
 * Comfort: nothing flashes (panels slide and fade in), and with Reduce Motion (the game's setting
 * or the system's) the camera holds still and panels simply fade.
 *
 * The camera is one number per frame: the panel's `--t` (0 → 1 over its time), written straight to
 * the element's style; story.css turns it into the move. React re-renders only between panels.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Cinematic, PanelDef } from '../../campaign/story';
import { chapterMeta } from '../../campaign/levels';
import { useStory } from './flow';
import { PanelArt } from './panelArt';

const SPEAKER: Record<string, string> = {
  dess: 'Dess',
  sable: 'Sable',
  curator: 'The Curator',
  bram: 'Bram',
  chorus: 'The Chorus',
  kite: 'Kite',
};

export const panelSeconds = (p: PanelDef) => p.seconds ?? 5.5;

/** Swallow keys while a story screen is up, so the screen underneath does not act on them. */
export function useStoryKeys(onKey: (e: KeyboardEvent) => void) {
  const ref = useRef(onKey);
  ref.current = onKey;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      ref.current(e);
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, []);
}

export function PanelPlayer({
  c,
  still,
  onEnd,
  variant = 'full',
  kicker,
  onPanel,
}: {
  c: Cinematic;
  still: boolean;
  onEnd: () => void;
  /** 'full': the whole screen; 'inset': small panels over something else (the assembly). */
  variant?: 'full' | 'inset';
  kicker?: string;
  /** Told each time a panel comes up (the assembly moves its turntable to that beat). */
  onPanel?: (index: number) => void;
}) {
  const [i, setI] = useState(0);
  const panel = c.panels[i];
  const cam = useRef<HTMLDivElement>(null);
  const ended = useRef(false);

  const end = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    onEnd();
  }, [onEnd]);
  const next = useCallback(() => {
    if (i + 1 >= c.panels.length) end();
    else setI(i + 1);
  }, [i, c.panels.length, end]);

  const told = useRef(onPanel);
  told.current = onPanel;
  useEffect(() => told.current?.(i), [i]);

  // the panel's time, and its camera
  useEffect(() => {
    const ms = panelSeconds(panel) * 1000;
    const el = cam.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (performance.now() - t0) / ms);
      el?.style.setProperty('--t', still ? '0.5' : t.toFixed(4));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    tick();
    const timer = useStory.getState().hold ? 0 : window.setTimeout(next, ms);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [panel, still, next]);

  useStoryKeys((e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      end();
    } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (i > 0) setI(i - 1);
    }
  });

  const [fx, fy, fz] = panel.camera?.from ?? [0, 0, 1.04];
  const [tx, ty, tz] = panel.camera?.to ?? [0, 0, 1.08];
  const style = {
    '--fx': fx,
    '--fy': fy,
    '--fz': fz,
    '--tx': tx,
    '--ty': ty,
    '--tz': tz,
    '--pan': tx - fx,
    '--t': still ? 0.5 : 0,
  } as CSSProperties;
  const ch = chapterMeta(c.chapter);

  return (
    <div
      className={`pp pp-${variant}` + (still ? ' pp-still' : '')}
      role="dialog"
      aria-label={c.title}
      data-cinematic={c.id}
      data-panel={i}
    >
      {variant === 'full' && (
        <header className="pp-head">
          <span className="pp-kicker">{kicker ?? `Chapter ${ch.id} · ${ch.name}`}</span>
          <h2>{c.title}</h2>
        </header>
      )}
      <button className="pp-skip" onClick={end} data-autofocus>
        Skip <kbd>Esc</kbd>
      </button>
      <div className="pp-stage" onClick={next}>
        <figure className="pp-panel" key={i} data-art={panel.art}>
          <div className="pp-cam" ref={cam} style={style}>
            <PanelArt id={panel.art} u={`${c.id}-${i}-`} />
          </div>
          {panel.caption && <figcaption className="pp-caption">{panel.caption}</figcaption>}
          {panel.line && (
            <p className={`pp-line who-${panel.line.who}`}>
              <b>{SPEAKER[panel.line.who] ?? panel.line.who}</b>
              <span>{panel.line.text}</span>
            </p>
          )}
        </figure>
      </div>
      <footer className="pp-foot">
        <ol className="pp-pips" aria-label={`Panel ${i + 1} of ${c.panels.length}`}>
          {c.panels.map((_, k) => (
            <li key={k} className={k < i ? 'done' : k === i ? 'now' : ''} />
          ))}
        </ol>
        {variant === 'full' && (
          <button className="pp-next" onClick={next}>
            {i + 1 < c.panels.length ? 'Next' : 'Continue'} <kbd>Space</kbd>
          </button>
        )}
      </footer>
    </div>
  );
}
