/**
 * A weapon's assembly (docs/campaign/04, "Unlock sequence"): the Keystone's ten shards rise from
 * their socket, orbit, lock together and become the weapon. Comic panels (the chapter's assembly
 * cinematic) play small over an in-engine turntable of the real model (turntable.ts); then the
 * weapon's name, its one line and its sound motif, and the choice of the trial room or going on.
 *
 * Esc during the panels goes straight to the reveal; Esc on the reveal goes on without the trial.
 * The weapon was claimed when the assembly opened (flow.ts playAssembly).
 */
import { useEffect, useRef, useState } from 'react';
import { CHAPTER_WEAPON, type ChapterId } from '../../campaign/contract';
import { chapterMeta } from '../../campaign/levels';
import { assemblyCinematic } from '../../campaign/story';
import { weaponMeta } from '../../campaign/weapons';
import { useGame } from '../App';
import { WeaponGlyph } from '../campaign/parts';
import { PanelPlayer, panelSeconds, useStoryKeys } from './PanelPlayer';
import { Turntable } from './turntable';

/** The weapon's sound motif, from its own sounds in the game's audio engine. */
function playMotif(game: ReturnType<typeof useGame>, weapon: string): number[] {
  const a = game.audio;
  if (weapon !== 'fangs') return [];
  // two blades out, a swish from each hand, and the Crossfall's scissor
  a.fangsDraw();
  return [
    window.setTimeout(() => a.fangSwish(-1, false), 260),
    window.setTimeout(() => a.fangSwish(1, false), 420),
    window.setTimeout(() => a.crossfall(), 760),
  ];
}

export function Assembly({
  chapter,
  replay,
  still,
  onEnd,
}: {
  chapter: ChapterId;
  replay: boolean;
  still: boolean;
  onEnd: (trial: boolean) => void;
}) {
  const game = useGame();
  const weapon = CHAPTER_WEAPON[chapter];
  const w = weaponMeta(weapon);
  const c = assemblyCinematic(weapon);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tt = useRef<Turntable | null>(null);
  const [stage, setStage] = useState<'panels' | 'reveal'>(c ? 'panels' : 'reveal');
  const beats = c
    ? { rise: panelSeconds(c.panels[0]), orbit: panelSeconds(c.panels[1]), lock: panelSeconds(c.panels[2]) }
    : { rise: 3, orbit: 3, lock: 3 };

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let t: Turntable | null = null;
    try {
      t = new Turntable(el, beats, still);
    } catch (err) {
      console.warn('Assembly turntable unavailable', err);
      return;
    }
    tt.current = t;
    t.start();
    const onResize = () => t?.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      t?.dispose();
      tt.current = null;
    };
    // the turntable is built once per assembly
  }, []);

  // the reveal: jump the shot to its end, and play the motif once
  useEffect(() => {
    if (stage !== 'reveal') return;
    const t = tt.current;
    if (t && t.time < t.ends[2]) t.seek(t.ends[2]);
    const timers = playMotif(game, weapon);
    return () => timers.forEach((x) => window.clearTimeout(x));
  }, [stage, game, weapon]);

  useStoryKeys((e) => {
    if (stage !== 'reveal') return; // the panel player has the keys until then
    if (e.key === 'Escape') {
      e.preventDefault();
      onEnd(false);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onEnd(!replay);
    }
  });

  const ch = chapterMeta(chapter);
  return (
    <div
      className={'asm' + (still ? ' pp-still' : '')}
      data-assembly={weapon}
      data-stage={stage}
      role="dialog"
      aria-label={`${w.name}: assembly`}
    >
      <canvas className="asm-canvas" ref={canvas} />
      <header className="pp-head asm-head">
        <span className="pp-kicker">
          Chapter {ch.id} · {ch.name} · Keystone
        </span>
        <h2>{stage === 'reveal' ? 'Assembled' : 'The Keystone assembles'}</h2>
      </header>
      {stage === 'panels' && c && (
        <PanelPlayer
          c={c}
          still={still}
          variant="inset"
          onEnd={() => setStage('reveal')}
          onPanel={(i) => tt.current?.seek(i === 0 ? 0 : tt.current.ends[i - 1])}
        />
      )}
      {stage === 'reveal' && (
        <section className="asm-card" aria-live="polite">
          <span className="asm-glyph">
            <WeaponGlyph id={weapon} />
          </span>
          <span className="asm-form">
            {w.form} · {w.style}
          </span>
          <h3 className="asm-name">{w.name}</h3>
          <p className="asm-line">{w.description}</p>
          {w.special && (
            <p className="asm-special">
              <b>{w.special.name}</b> {w.special.description}
            </p>
          )}
          <div className="asm-buttons">
            {!replay && (
              <button className="btn asm-try" onClick={() => onEnd(true)} data-autofocus autoFocus>
                Try them <kbd>Enter</kbd>
              </button>
            )}
            <button className="btn asm-go" onClick={() => onEnd(false)} autoFocus={replay}>
              {replay ? 'Close' : 'Continue'} <kbd>Esc</kbd>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
