/**
 * Passing a run on, and taking one up: the end screen's buttons, the sheet with the link and the
 * picture, the card a challenge link opens on, and the notice for a link that cannot be played.
 */
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUi, type EndlessResult } from '../app/store';
import { MAX_LIVES } from '../endless/EndlessRun';
import { ROUTE_GEN } from '../endless/sector';
import { getEnv } from '../environment/presets';
import { online } from '../online/online';
import { challengeLine, challengeLink, challengeOutcome, LINK_TROUBLE, retryFirst } from '../share/challenge';
import { drawResult, SIZES, type Shape } from '../share/resultImage';
import { canShare, copyImage, copyLink, saveImage, shareRun, type Sent } from '../share/send';
import { Btn, useGame, useMenuNav } from './App';

const metres = (n: number) => n.toLocaleString('en-GB') + ' m';
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** The end screen's buttons: one main, one second, the rest small. */
export function RunButtons({ r, menu }: { r: EndlessResult; menu: () => void }) {
  const game = useGame();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  // (a daily run, a ghost race and a challenge keep to their route anyway)
  const own = r.kind === 'run';
  const beaten = !!r.challenge && challengeOutcome(r.distance, r.challenge).beaten;
  const fresh = {
    name: own ? 'Run Again' : 'New Run',
    sub: 'A new route',
    go: () => (own ? game.runAgain('run') : void game.startEndless()),
  };
  const same = {
    name: own ? 'Retry' : 'Run Again',
    sub: 'The same route',
    go: () => game.retryRoute(),
  };
  const [main, second] = !own || retryFirst(r) ? [same, fresh] : [fresh, same];
  return (
    <>
      <nav className="run-nav">
        <Btn className="primary" data-autofocus onClick={main.go}>
          {main.name} <small>{main.sub}</small>
        </Btn>
        <Btn className="second" onClick={second.go}>
          {second.name} <small>{second.sub}</small>
        </Btn>
        <div className="less">
          {r.distance > 0 && (
            <Btn className="share" data-share onClick={() => setOpen(true)}>
              {beaten ? 'Send It Back' : 'Beat My Run'}
            </Btn>
          )}
          {own && game.canRace && game.save.data.endless.ghostSeed !== r.seed && (
            <Btn onClick={() => void game.startRace()}>Race Your Ghost</Btn>
          )}
          <Btn onClick={menu}>Main Menu</Btn>
        </div>
      </nav>
      {/* (beside the end screen, not in it: its panel is cut to shape) */}
      {open &&
        createPortal(<ShareSheet r={r} beaten={beaten} onBack={close} />, document.getElementById('ui')!)}
    </>
  );
}

/** Against the link this run was started from, or against the try before on the same route. */
export function RouteVs({ r }: { r: EndlessResult }) {
  if (r.challenge) {
    const o = challengeOutcome(r.distance, r.challenge);
    return (
      <p className={o.beaten ? 'vs beat' : 'vs'} data-endless="challenge">
        {o.text}
      </p>
    );
  }
  if (!r.lastTry || r.kind !== 'run') return null;
  const d = r.distance - r.lastTry;
  return (
    <p className="vs" data-endless="last">
      {d === 0
        ? 'Level with your last try'
        : `${metres(Math.abs(d))} ${d > 0 ? 'past' : 'short of'} your last try`}
    </p>
  );
}

function ShareSheet({ r, beaten, onBack }: { r: EndlessResult; beaten: boolean; onBack: () => void }) {
  const game = useGame();
  const ref = useMenuNav(onBack);
  const [shape, setShape] = useState<Shape>('wide');
  const [image, setImage] = useState<{ shape: Shape; blob: Blob | null; url: string } | null>(null);
  const [said, setSaid] = useState<Sent | null>(null);
  const url = challengeLink({ ...r, gen: ROUTE_GEN, doors: r.taken });
  // the picture is made ahead of the press: a browser only hands one over straight after a press
  useEffect(() => {
    let gone = false,
      made = '';
    void drawResult(r, game.photo.worth ? game.photo.canvas : null, shape)
      .catch(() => null)
      .then((blob) => {
        if (gone) return;
        if (blob) made = URL.createObjectURL(blob);
        setImage({ shape, blob, url: made });
      });
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [r, game, shape]);
  const ready = image?.shape === shape ? image.blob : null;
  const send = (what: string, act: () => Promise<Sent> | Sent) => async () => {
    const out = await act();
    setSaid(out);
    online.event('share', {
      how: what,
      result: out.ok ? 'ok' : 'failed',
      kind: r.kind,
      distance: r.distance,
    });
  };
  const text = `I ran ${metres(r.distance)} in VELOCITY: SHIFT. Same route, one click. Can you beat it?`;
  const native = canShare();
  return (
    <div className="screen dim share-sheet">
      <div className="panel" ref={ref} role="dialog" aria-label="Share this run">
        <div className={'share-pic ' + shape}>
          {ready ? (
            <img
              src={image!.url}
              width={SIZES[shape][0]}
              height={SIZES[shape][1]}
              alt="Your run as a picture"
            />
          ) : (
            <p>{image?.shape === shape ? 'The picture could not be made.' : 'Making the picture…'}</p>
          )}
        </div>
        <div className="share-do">
          <h2>{beaten ? 'Send it back' : 'Beat my run'}</h2>
          <p>The link starts this same route, with a mark where you got to: {metres(r.distance)}.</p>
          <input readOnly value={url} aria-label="Challenge link" onFocus={(e) => e.target.select()} />
          <div className="share-shape" role="group" aria-label="Shape of the picture">
            {(['wide', 'tall'] as const).map((s) => (
              <Btn
                key={s}
                className={s === shape ? 'on' : ''}
                aria-pressed={s === shape}
                onClick={() => setShape(s)}
              >
                {s === 'wide' ? 'Wide picture' : 'Tall picture'}
              </Btn>
            ))}
          </div>
          <nav>
            {native && (
              <Btn
                className="primary"
                data-autofocus
                disabled={!image}
                onClick={send('native', () => shareRun(text, url, ready))}
              >
                Share
              </Btn>
            )}
            <Btn
              className={native ? '' : 'primary'}
              data-autofocus={native ? undefined : true}
              onClick={send('link', () => copyLink(url))}
            >
              Copy Link
            </Btn>
            <Btn disabled={!ready} onClick={send('image', () => copyImage(ready))}>
              Copy Picture
            </Btn>
            <Btn disabled={!ready} onClick={send('save', () => saveImage(ready))}>
              Save Picture
            </Btn>
            <Btn className="ghost" onClick={onBack}>
              ← Back
            </Btn>
          </nav>
          <p className={'share-said' + (said && !said.ok ? ' no' : '')} role="status">
            {said?.text}
          </p>
        </div>
      </div>
    </div>
  );
}

/** The ready card of a challenge, or of another go at the same route. One press and it runs. */
export function RouteReady() {
  const game = useGame();
  const lockHint = useUi((s) => s.lockHint);
  const go = useCallback(() => {
    game.wakeAudio();
    void game.begin();
  }, [game]);
  const back = useCallback(() => {
    game.wakeAudio();
    game.quitToMenu();
  }, [game]);
  const ref = useMenuNav(back);
  const c = game.challenge;
  const env = game.endless ? getEnv(game.endless.sector.meta.env) : null;
  if (!c) return null;
  const risky = c.doors.filter((d) => d === 'risky').length;
  return (
    <div className="screen ready" style={env ? { ['--lv' as any]: hex(env.palette.accent) } : undefined}>
      <div className="ready-card route-card" ref={ref} data-ready="challenge">
        <span className="kicker">You have been sent a challenge</span>
        <h2>{challengeLine(c)}</h2>
        <p className="route-how">
          They reached sector {c.doors.length}
          {risky > 0 && ` through ${risky} risky ${risky > 1 ? 'doors' : 'door'}`}
          {c.style > 0 && ` with ${c.style.toLocaleString('en-GB')} style`}. A violet ribbon marks where their
          run ended.
        </p>
        <p className="route-how">
          Run as far as you can. You have {MAX_LIVES} lives; a fall, or the Fade catching you, costs one.
        </p>
        <div className="row">
          <Btn className="primary" data-autofocus onClick={go}>
            Beat it
          </Btn>
          <Btn className="ghost" onClick={back}>
            Main Menu
          </Btn>
        </div>
        {lockHint && (
          <p className="fine warn">The browser did not capture the mouse. Press the button again.</p>
        )}
        <p className="fine">These figures come from the link. The game has not checked them.</p>
      </div>
    </div>
  );
}

/** A challenge link that cannot be played: say why, and offer a run all the same. */
export function BadLink() {
  const game = useGame();
  const why = useUi((s) => s.linkTrouble) ?? 'bad';
  const menu = useCallback(() => {
    game.wakeAudio();
    game.quitToMenu();
  }, [game]);
  const ref = useMenuNav(menu);
  const { title, text } = LINK_TROUBLE[why];
  return (
    <div className="screen ready">
      <div className="ready-card route-card" ref={ref} data-ready={`link-${why}`}>
        <span className="kicker">Challenge link</span>
        <h2>{title}</h2>
        <p className="route-how">{text}</p>
        <div className="row">
          <Btn
            className="primary"
            data-autofocus
            onClick={() => {
              game.wakeAudio();
              void game.startEndless();
            }}
          >
            New Run
          </Btn>
          <Btn className="ghost" onClick={menu}>
            Main Menu
          </Btn>
        </div>
      </div>
    </div>
  );
}
