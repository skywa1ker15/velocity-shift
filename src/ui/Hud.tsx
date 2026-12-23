/**
 * In-game HUD. Layout rule: nothing lives in the bottom-centre "hand zone" (the first-person
 * arms and gloves fill it), so the information sits on the top rail and in the corners:
 *
 *   top-left    level · checkpoint          top-centre  timer        top-right  speed · dash · state · sword
 *   centre      crosshair, hit marker, restart-hold ring
 *   upper-mid   control prompts / hints (below the timer, above the hands)
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CALL_TIME } from '../app/stage';
import { captionTime, useUi, type Flash } from '../app/store';
import { formatTime } from '../core/math';
import { FADE, MAX_LIVES } from '../endless/EndlessRun';
import { TWISTS } from '../endless/twists';
import type { Action } from '../input/bindings';
import { levelById } from '../levels/registry';
import { HeldLine } from './heldLine';
import { MissionLine } from './Missions';
import { useGame } from './App';
import { Key, usePad } from './keys';
import { StartLine } from './RunHud';
// --- icons (inline, currentColor) -------------------------------------------------------
const IconJump = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d="M12 3l7 8h-4.2v3H9.2v-3H5z M12 13l5.5 6h-11z" fill="currentColor" />
  </svg>
);
const IconWall = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d="M3 2h4v20H3z M10 17l4-9 3 1.3-2.2 4.2 5.2 1.2-.6 2.6-7.4-1.6-1 2.2z" fill="currentColor" />
    <circle cx="17.2" cy="5.2" r="2.3" fill="currentColor" />
  </svg>
);
const IconSlide = () => (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d="M2 19h20v2.5H2z M5 16l9-6.5 2 2-4.5 3.2 8.5.3v2.6H6z" fill="currentColor" />
    <circle cx="17.5" cy="7" r="2.3" fill="currentColor" />
  </svg>
);
/** The Shift Edge: slim single-edged blade, forward-swept point, hex guard. */
const IconBlade = ({ drawn }: { drawn: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden className={drawn ? 'blade drawn' : 'blade'}>
    <path d="M20.5 2.5L9.2 14.6l-1.5-1.5L18.4 3.4z M20.5 2.5l.3 3.6-8.8 9.7-1.5-1.5z" fill="currentColor" />
    <path d="M6.2 12.9l4.9 4.9-1.6 1.6-4.9-4.9z" fill="currentColor" opacity=".85" />
    <path d="M4.9 16.6l2.5 2.5-2.9 2.9-1.9-.6-.6-1.9z" fill="currentColor" opacity=".6" />
  </svg>
);

// --- the clean HUD ----------------------------------------------------------------------
/**
 * Should a gauge show? While `on`, for a few seconds after `value` changes, and always with a full HUD.
 * A course shows what it has as it begins; an endless run begins with only what a new player needs.
 */
function useShown(value: unknown, on: boolean) {
  const game = useGame();
  const endless = useUi((s) => !!s.endless);
  const first = useRef(endless);
  const [recent, setRecent] = useState(!endless);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setRecent(true);
    const t = setTimeout(() => setRecent(false), 2600);
    return () => clearTimeout(t);
  }, [value]);
  return on || recent || !game.settings.hudAuto;
}

/**
 * A gauge that shows only while it matters: while `on`, and for a few seconds after `value` changes.
 * It keeps its place when hidden, so nothing else moves. Always shown when the setting is off.
 */
function Quiet({
  value,
  on = false,
  name,
  children,
}: {
  value: unknown;
  on?: boolean;
  name?: string;
  children: ReactNode;
}) {
  const show = useShown(value, on);
  return <div className={'quiet' + (show ? '' : ' off') + (name ? ' q-' + name : '')}>{children}</div>;
}

// --- screen flashes (checkpoint banner, death wipe + caption) ---------------------------
function FlashLayer() {
  const flash = useUi((s) => s.flash);
  const endless = useUi((s) => s.endless);
  const game = useGame();
  const taken = useUi((s) => s.middle.owner !== null);
  const [shown, setShown] = useState<Flash | null>(null);
  useEffect(() => {
    setShown(flash); // (a new run clears what the last one left)
    if (!flash) return;
    const t = setTimeout(
      () => setShown((cur) => (cur?.id === flash.id ? null : cur)),
      flash.kind === 'checkpoint' ? 1700 : flash.kind === 'death' ? captionTime(flash) * 1000 : 420,
    );
    return () => clearTimeout(t);
  }, [flash]);
  if (!shown) return null;
  if (shown.kind === 'checkpoint') {
    // (every few seconds in an endless run: there the ring and the sound at the runner's feet say it)
    if (endless && (game.settings.hudAuto || taken)) return null;
    const d = shown.delta;
    return (
      <div key={shown.id} className="flash checkpoint">
        <i className="sweep" />
        <div className="cp-text">
          <span>{shown.text}</span>
          {d !== null && d !== undefined && (
            <b className={d <= 0 ? 'ahead' : 'behind'}>
              {d <= 0 ? '−' : '+'}
              {Math.abs(d).toFixed(2)}
            </b>
          )}
        </div>
      </div>
    );
  }
  if (shown.kind === 'death') {
    // The wipe is instant feedback; the caption is a quiet reassurance that you are already
    // back in control. It never blocks input.
    return (
      <div key={shown.id} className="flash death">
        <i className="wipe" />
        <div className={'retry-cap' + (shown.tip ? ' tipped' : '')}>
          <b>{shown.cause === 'fade' ? 'The Fade' : 'Fell'}</b>
          {endless ? (
            <span>
              {endless.lives ? `${endless.lives} ${endless.lives > 1 ? 'lives' : 'life'} left` : 'Run over'}
            </span>
          ) : (
            <span>
              Back at {shown.text}
              {shown.deaths ? ` · fall ${shown.deaths}` : ''}
            </span>
          )}
          {shown.tip && !!endless?.lives && <em>{shown.tip}</em>}
        </div>
      </div>
    );
  }
  return <div key={shown.id} className={'flash ' + shown.kind} />;
}

// --- prompts and hints ------------------------------------------------------------------
function Prompt() {
  const prompt = useUi((s) => s.prompt);
  const hint = useUi((s) => s.hint);
  const pad = usePad();
  const game = useGame();
  const [hintOn, setHintOn] = useState(false);
  useEffect(() => {
    if (!hint) return;
    setHintOn(true);
    const t = setTimeout(() => setHintOn(false), 6500);
    return () => clearTimeout(t);
  }, [hint]);
  // the blade being drawn answers the hint
  const drawn = useUi((s) => s.hud.sword.phase !== 0);
  useEffect(() => {
    if (drawn) setHintOn(false);
  }, [drawn]);
  const coached = useUi((s) => !!s.endless);
  // (in an endless run it is one of several that want this place)
  const free = useUi((s) => !s.endless || s.middle.owner === 'lesson');
  const p = prompt ?? (hintOn && hint ? hint : null);
  if (!p || !free) return null;
  const mouse = !pad && (game.save.data.bindings[p.action as Action] ?? []).includes('Mouse0');
  // (the first lesson names the keyboard's and mouse's ways of moving and looking)
  const text = pad
    ? p.text
        .replace('the movement keys', 'the left stick')
        .replace('the mouse', 'the right stick')
        .replace('the key', 'the button')
    : p.text;
  return (
    <div
      className={'prompt' + (prompt ? '' : ' hint') + (coached ? ' coach' : '')}
      key={p.text}
      role="status"
    >
      {p.action && <Key a={p.action} />}
      {mouse && p.action === 'attack' && <span className="or">or</span>}
      {mouse && p.action === 'attack' && <kbd>LMB</kbd>}
      <span>{text}</span>
    </div>
  );
}

// --- sword feedback ---------------------------------------------------------------------
let drawsThisSession = 0;

/** Stowed / drawn state, auto-sheathe ring, 3-step combo pips and the level's break tally. */
function SwordChip() {
  const pad = usePad();
  const sw = useUi((s) => s.hud.sword);
  const prev = useRef(sw.phase);
  if (prev.current === 0 && sw.phase !== 0) drawsThisSession++;
  prev.current = sw.phase;
  const drawn = sw.phase !== 0;
  const attacking = sw.phase === 3;
  const pips = sw.combo % 3 === 0 ? (sw.combo > 0 ? 3 : 0) : sw.combo % 3;
  // controls are spelled out until you have used the sword a few times, then they get out of the way
  const teach = drawsThisSession < 3;
  const R = 9;
  const C = 2 * Math.PI * R;
  const label = sw.phase === 1 ? 'DRAWING' : sw.phase === 4 ? 'SHEATHING' : drawn ? 'DRAWN' : 'STOWED';
  return (
    <div
      className={'sword-chip' + (drawn ? ' drawn' : '') + (attacking ? ' attacking' : '')}
      aria-label={`Sword ${label.toLowerCase()}`}
    >
      <span className="sw-ico">
        <svg viewBox="0 0 24 24" aria-hidden className="ring">
          <circle cx="12" cy="12" r={R} className="track" />
          <circle
            cx="12"
            cy="12"
            r={R}
            className="prog"
            strokeDasharray={C}
            strokeDashoffset={C * sw.idle}
            transform="rotate(-90 12 12)"
          />
        </svg>
        <IconBlade drawn={drawn} />
      </span>
      <span className="sw-main">
        <b>{label}</b>
        {drawn ? (
          <span className="pips" aria-label={`Combo ${pips} of 3`}>
            {[0, 1, 2].map((i) => (
              <i key={i} className={i < pips ? 'on' : ''} />
            ))}
          </span>
        ) : (
          teach && (
            <span className="keys">
              <Key a="attack" />
              {!pad && <kbd>LMB</kbd>}
            </span>
          )
        )}
      </span>
      {sw.total > 0 && (
        <span className="tally" title="Objects broken this run">
          <b>{sw.cuts}</b>
          <i>/{sw.total}</i>
        </span>
      )}
    </div>
  );
}

const HIT_TEXT = { cut: 'CUT', smash: 'SMASH', bullseye: 'BULLSEYE' } as const;

/** Movement call-outs under the timer: flow chains, near misses, the universe just entered. */
function CalloutLine() {
  // (an endless run gives each its turn and its time)
  const endless = useUi((s) => !!s.endless);
  const turn = useUi((s) => s.middle.call);
  const last = useUi((s) => s.callout);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!last || endless) return;
    setShown(last.id);
    const t = setTimeout(() => setShown(null), CALL_TIME[last.tone] * 1000);
    return () => clearTimeout(t);
  }, [last, endless]);
  const c = endless ? turn : last;
  if (!c || (!endless && shown !== c.id)) return null;
  return (
    <div
      className={'callout ' + c.tone}
      key={c.id}
      aria-live={c.tone === 'fade' || c.urgent ? 'assertive' : 'polite'}
    >
      <b>{c.text}</b>
      {c.sub && <span>{c.sub}</span>}
    </div>
  );
}

/** Four ticks around the crosshair, plus a short call-out under it. */
function HitMarker() {
  const hit = useUi((s) => s.hit);
  const total = useUi((s) => s.hud.sword.total);
  if (!hit) return null;
  return (
    <div className={'hitmark ' + hit.kind} key={hit.id} aria-hidden>
      <i className="t1" />
      <i className="t2" />
      <i className="t3" />
      <i className="t4" />
      <span className="call">
        {HIT_TEXT[hit.kind]}
        {total > 0 && (
          <em>
            {hit.n}/{total}
          </em>
        )}
      </span>
    </div>
  );
}

// --- Evolve: ability rail (left edge), Flux and Flow (top-right), timers ---------------------
const CAT_CLASS: Record<string, string> = {
  movement: 'mv',
  combat: 'cb',
  survival: 'sv',
  special: 'sp',
  mythic: 'my',
};

/** Compact rail of owned abilities with level pips, then active synergies. Left edge, mid-height. */
function EvoRail({ quiet }: { quiet: boolean }) {
  const evo = useUi((s) => s.hud.evo);
  const show = useShown(
    evo ? evo.synergies.length + evo.abilities.reduce((n, a) => n + a.level, 0) : 0,
    !quiet,
  );
  if (!evo || (!evo.abilities.length && !evo.synergies.length)) return null;
  return (
    <div className={'evo-rail quiet stage-' + evo.stage + (show ? '' : ' off')} aria-label="Abilities">
      {evo.abilities.map((a) => (
        <div
          key={a.id}
          className={'ab ' + (CAT_CLASS[a.category] ?? '') + (a.stageName ? ' evolved' : '')}
          title={`${a.name} ${a.level}/${a.max}${a.stageName ? ' · ' + a.stageName : ''}`}
        >
          <b>{a.glyph}</b>
          <span className="lv" aria-label={`${a.name} level ${a.level} of ${a.max}`}>
            {Array.from({ length: a.max }, (_, i) => (
              <i key={i} className={(i < a.level ? 'on' : '') + (a.evoAt.includes(i + 1) ? ' ev' : '')} />
            ))}
          </span>
          {a.stageName && <em className="stage">{a.stageName}</em>}
        </div>
      ))}
      {evo.synergies.length > 0 && (
        <div className="syns">
          {evo.synergies.map((s) => (
            <span key={s} className="syn">
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Sprint stamina: drains while sprinting, refills after a pause. Low (under a quarter) turns it
 * amber; running dry turns it red and says so until it is back to the restart mark.
 */
function StaminaBar({ hud }: { hud: { stamina: number; sprinting: boolean; exhausted: boolean } }) {
  const low = hud.stamina < 0.25;
  const cls = 'stamina' + (hud.exhausted ? ' empty' : low ? ' low' : '') + (hud.sprinting ? ' on' : '');
  return (
    <div
      className={cls}
      aria-label={`Stamina ${Math.round(hud.stamina * 100)}%${hud.exhausted ? ', empty' : ''}`}
    >
      <span>{hud.exhausted ? 'EMPTY' : 'STAMINA'}</span>
      <div className="bar">
        <i style={{ transform: `scaleX(${hud.stamina})` }} />
        <u style={{ left: '30%' }} />
      </div>
    </div>
  );
}

const EFFECT_GLYPH: Record<string, string> = {
  surge: 'Su',
  reflex: 'Rf',
  overcharge: 'Oc',
  lock: 'Lk',
  shield: 'Sh',
  hover: 'Hv',
  overdrive: 'Od',
  'pw-blade': 'EB',
  'pw-wave': 'FW',
  'pw-burst': 'BB',
  'pw-haste': 'HA',
  'pw-sky': 'SK',
};

/**
 * Active effects: every temporary effect running now, its name, what it does and how long is left
 * (a bar and seconds). Effects without a clock (Overdrive) say ACTIVE. Under 30% left the row warns
 * (steady colour, no blinking); an effect that runs out shows ENDED for a moment, then leaves.
 */
function EffectsPanel() {
  const fx = useUi((s) => s.hud.evo?.effects);
  // (they step aside while a door is being chosen)
  const doors = useUi((s) => !!s.endless?.doors);
  if (!fx || !fx.length) return null;
  return (
    <div className={'effects quiet' + (doors ? ' off' : '')} aria-label="Active effects">
      {fx.map((e) => {
        const frac = e.max > 0 ? Math.max(0, Math.min(1, e.left / e.max)) : 1;
        const low = !e.ended && e.max > 0 && frac < 0.3;
        return (
          <div key={e.id} className={'fx-row fx-' + e.id + (low ? ' low' : '') + (e.ended ? ' ended' : '')}>
            <b className="fx-icon">{EFFECT_GLYPH[e.id] ?? e.name.slice(0, 2)}</b>
            <div className="fx-text">
              <span className="fx-name">{e.name}</span>
              <span className="fx-desc">{e.desc}</span>
              {e.max > 0 && (
                <div className="fx-bar">
                  <i style={{ transform: `scaleX(${frac})` }} />
                </div>
              )}
            </div>
            <span className="fx-time mono-num">
              {e.ended ? 'ENDED' : e.left < 0 ? 'ACTIVE' : e.left.toFixed(1) + 's'}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Flux meter (with the Surge cost marked), Flow gauge and any running timers. `quiet`: the timers
 * alone (Flux is under Style then, and Flow and the Chain, which only feed it, work unseen).
 */
function EvoMeters({ still, quiet }: { still: boolean; quiet: boolean }) {
  const evo = useUi((s) => s.hud.evo);
  if (!evo) return null;
  const cost = 30;
  const timers = (
    <div className="timers">
      {evo.aegis >= 0 && (
        <Quiet value={evo.aegis >= 1} on={!quiet}>
          <span className={'tm aegis' + (evo.aegis >= 1 ? ' ready' : '')} title="Aegis">
            AEGIS {evo.aegis >= 1 ? '●' : <b className="mono-num">{Math.round(evo.aegis * 100)}%</b>}
          </span>
        </Quiet>
      )}
      {evo.chain > 0 && evo.chain < 4 && (
        <span className="tm chain">
          ECHO {evo.chain}/4 <b className="mono-num">{evo.chainLeft.toFixed(1)}</b>
        </span>
      )}
    </div>
  );
  if (quiet) return <div className="evo-meters">{timers}</div>;
  return (
    <div className="evo-meters">
      <Quiet value={evo.flux} on={evo.canSurge || still}>
        <div className={'flux' + (evo.canSurge ? ' ready' : '')} aria-label={`Flux ${evo.flux} of 100`}>
          <span>FLUX</span>
          <div className="bar">
            <i style={{ transform: `scaleX(${evo.flux / 100})` }} />
            <u style={{ left: `${cost}%` }} />
          </div>
          {evo.canSurge && (
            <span className="surge-key" title="Surge">
              <Key a="surge" />
            </span>
          )}
        </div>
      </Quiet>
      <Quiet value={evo.tier} on={evo.tier > 0 || still}>
        <div className={'flow t' + evo.tier} aria-label={`Flow tier ${evo.tier}`}>
          <span>FLOW</span>
          <div className="segs">
            {[1, 2, 3, 4].map((t) => (
              <i key={t} className={t <= evo.tier ? 'on' : t === evo.tier + 1 ? 'next' : ''}>
                {t === evo.tier + 1 && <em style={{ transform: `scaleX(${evo.flowFrac})` }} />}
              </i>
            ))}
          </div>
        </div>
      </Quiet>
      <Quiet value={evo.streak > 0} on={evo.streak > 0 || still}>
        <div className={'streak' + (evo.streak > 0 ? ' on' : '')} aria-label={`Kinetic chain ${evo.streak}`}>
          <span>CHAIN</span>
          <b className="mono-num">{evo.streak}</b>
          <em className="mono-num">×{evo.mult.toFixed(1)}</em>
          <div className="bar">
            <i style={{ transform: `scaleX(${evo.streakFrac})` }} />
          </div>
        </div>
      </Quiet>
      {timers}
    </div>
  );
}

function RestartRing() {
  const hold = useUi((s) => s.hud.restartHold);
  const endless = useUi((s) => !!s.endless);
  if (hold < 0.12) return null;
  const R = 15;
  const C = 2 * Math.PI * R;
  return (
    <div className="restart-ring" aria-hidden>
      <svg viewBox="0 0 40 40">
        <circle cx="20" cy="20" r={R} className="track" />
        <circle
          cx="20"
          cy="20"
          r={R}
          className="prog"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - hold)}
          transform="rotate(-90 20 20)"
        />
      </svg>
      <span>
        <Key a="restart" /> {endless ? 'new run' : 'restart level'}
      </span>
    </div>
  );
}

// --- endless run ------------------------------------------------------------------------
/** Sector, distance and lives (where a course shows its name). */
function EndlessWhere({ quiet }: { quiet: boolean }) {
  const e = useUi((s) => s.endless);
  const game = useGame();
  if (!e) return null;
  const best = game.save.data.endless.best;
  const rival = game.challenge?.distance;
  return (
    <div className="endless-where">
      <div className="lvl">
        <Quiet value={e.sector} on={!quiet} name="sector">
          <span>
            {e.kind === 'run'
              ? ''
              : `${{ daily: 'Daily', race: 'Ghost race', challenge: 'Challenge' }[e.kind]} · `}
            Sector {e.sector}
            {e.twist && (
              <em className="twist" data-twist={e.twist}>
                {TWISTS[e.twist].label}
              </em>
            )}
          </span>
        </Quiet>
        <b className="mono-num" data-endless="distance">
          {e.distance.toLocaleString('en-GB')} m
        </b>
      </div>
      <div className="lives" role="img" aria-label={`${e.lives} of ${MAX_LIVES} lives`}>
        {Array.from({ length: MAX_LIVES }, (_, i) => (
          <i key={i} className={i < e.lives ? 'on' : ''} />
        ))}
        {rival ? (
          <span className="mono-num">
            {e.distance > rival ? 'Beat' : 'To beat'} {rival.toLocaleString('en-GB')} m
          </span>
        ) : (
          best > 0 && (
            // (it matters once it is in reach)
            <Quiet value={e.distance > best} on={!quiet || (e.distance > best * 0.75 && e.distance <= best)}>
              <span className="mono-num best">
                {e.distance > best ? 'New best' : `Best ${best.toLocaleString('en-GB')} m`}
              </span>
            </Quiet>
          )
        )}
      </div>
    </div>
  );
}

/** How far behind the Fade is, and the dark it brings to the edges of the view when it is close. */
function FadeMeter({ quiet }: { quiet: boolean }) {
  const e = useUi((s) => s.endless);
  if (!e) return null;
  const near = Math.max(0, Math.min(1, 1 - e.gap / 30));
  return (
    <>
      <i className="fade-edge" style={{ opacity: near }} aria-hidden />
      <div
        className={
          'fade-meter quiet' +
          (quiet && e.gap > 42 && e.surge === 'calm' ? ' off' : '') +
          (e.gap < 26 || e.surge !== 'calm' ? ' near' : '')
        }
        aria-label={`The Fade is ${Math.round(e.gap)} metres behind`}
      >
        <span>
          {e.surge === 'calm' ? 'The Fade' : 'Fade surge'} <b className="mono-num">{Math.round(e.gap)} m</b>
        </span>
        <div className="bar">
          <i style={{ transform: `scaleX(${Math.min(1, e.gap / FADE.max)})` }} />
        </div>
      </div>
    </>
  );
}

/**
 * Coming up to a sector's two doors: which is which, and the one the runner is heading for. The lesson
 * about them is said here too, clear of the doors themselves.
 */
function DoorsLine() {
  const now = useUi((s) => s.endless?.doors ?? null);
  const lives = useUi((s) => s.endless?.lives ?? 0);
  const lesson = useUi((s) => (s.middle.owner === 'doors' ? s.prompt : null));
  // (what it said stays while it fades)
  const last = useRef(now);
  if (now) last.current = now;
  const d = now ?? last.current;
  if (!d) return null;
  const sides = d.left === 'risky' ? (['risky', 'safe'] as const) : (['safe', 'risky'] as const);
  return (
    <div className={'doors-line' + (now ? '' : ' off')} role="status" aria-hidden={!now}>
      {sides.map((r) => (
        <div key={r} className={r + (d.aim === r ? ' aim' : '')} data-door={r}>
          <b>
            <i aria-hidden />
            {r === 'safe' ? 'Safe' : 'Risky'}
          </b>
          <small>
            {d.names[r]}
            {r === 'risky' && lives < MAX_LIVES ? ' · +1 life' : ''}
          </small>
        </div>
      ))}
      {lesson && <p>{lesson.text}</p>}
    </div>
  );
}

/**
 * Style: the total and its multiplier, and under them the move that just paid. In a quiet HUD this is
 * the run's one readout of how it is going: the Flux those moves make fills the bar along its foot, with
 * the key for a Surge once there is enough for one.
 */
function StyleMeter({ still, quiet }: { still: boolean; quiet: boolean }) {
  const e = useUi((s) => s.endless);
  const evo = useUi((s) => (quiet ? s.hud.evo : null));
  const moment = e?.lastMoment ?? null;
  const [line] = useState(() => new HeldLine<NonNullable<typeof moment>>(moment));
  const [, redraw] = useState(0);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const step = () => {
      const wait = line.step(performance.now());
      redraw((n) => n + 1);
      if (wait !== null) t = setTimeout(step, wait);
    };
    line.offer(moment);
    step();
    return () => clearTimeout(t);
  }, [moment, line]);
  if (!e) return null;
  const { shown, on } = line;
  return (
    <Quiet value={`${e.style}${evo?.canSurge}`} on={e.mult > 1 || still} name="style">
      <div className="style-meter" aria-label={`Style ${e.style}, multiplier ${e.mult}`}>
        <span className="total">
          Style <b className="mono-num">{e.style.toLocaleString('en-GB')}</b>
          <em className={'mono-num' + (e.mult > 1 ? ' up' : '')}>×{e.mult.toFixed(1)}</em>
          {evo?.canSurge && <Key a="surge" />}
          {evo && <i className={evo.canSurge ? 'ready' : ''} style={{ width: evo.flux + '%' }} aria-hidden />}
        </span>
        {/* (its line is always there, so nothing under it moves) */}
        <span className={'move' + (on && !still ? ' on' : '')}>
          {shown ? (
            <>
              {shown.label} <b className="mono-num">+{shown.points.toLocaleString('en-GB')}</b>
            </>
          ) : (
            '\u00a0'
          )}
        </span>
      </div>
    </Quiet>
  );
}

/** The runner is heading back along the route: an arrow to the way on. */
function WrongWayBanner() {
  const rel = useUi((s) => s.wrongWay);
  const mine = useUi((s) => s.middle.owner === 'wrong');
  if (rel === null || !mine) return null;
  return (
    <div className="wrongway" role="status" aria-live="polite">
      <i className="ww-arrow" style={{ transform: `rotate(${(-rel * 180) / Math.PI}deg)` }} aria-hidden>
        <svg viewBox="0 0 24 24">
          <path d="M12 2l8 11h-5v9H9v-9H4z" />
        </svg>
      </i>
      <span>
        <b>Wrong way</b>
        <small>Turn around</small>
      </span>
    </div>
  );
}

// --- the HUD ----------------------------------------------------------------------------
export function Hud({ frozen }: { frozen?: boolean }) {
  const hud = useUi((s) => s.hud);
  const levelId = useUi((s) => s.levelId);
  const game = useGame();
  useUi((s) => s.saveRev);
  const s = game.settings;
  if (s.hideHud && !frozen) {
    return (
      <div className="hud">
        <FlashLayer />
      </div>
    );
  }
  const meta = levelId ? levelById(levelId)?.meta : null;
  const rec = levelId ? game.save.data.levels[levelId] : undefined;
  const speed = hud.speed;
  const endless = useUi((st) => !!st.endless);
  const still = !!frozen;
  // an endless run with the quiet HUD (a pause shows everything)
  const quiet = endless && s.hudAuto && !frozen;
  const charges = Array.from({ length: hud.dashMax }, (_, i) => Math.min(1, Math.max(0, hud.dash - i)));
  const fast = speed > 18;
  const cpNow = Math.min(hud.checkpoint, hud.checkpoints);
  return (
    <div
      className={'hud' + (frozen ? ' frozen' : '')}
      style={{ ['--hud-scale' as any]: s.hudScale, opacity: s.hudOpacity }}
    >
      <div className="hud-tl">
        {meta && (
          <div className="lvl">
            <span>{meta.training ? 'Training' : `Course ${meta.index}`}</span>
            <b>{meta.name}</b>
          </div>
        )}
        <EndlessWhere quiet={quiet} />
        <FadeMeter quiet={quiet} />
        <StyleMeter still={still} quiet={quiet} />
        {hud.checkpoints > 0 && !quiet && (
          <Quiet value={cpNow} on={still || !endless}>
            <div className="cp" aria-label={`Checkpoint ${cpNow} of ${hud.checkpoints}`}>
              <span className="cp-label">
                CHECKPOINT <b>{cpNow}</b>/{hud.checkpoints}
              </span>
              <span className="cp-dots" aria-hidden>
                {Array.from({ length: hud.checkpoints }, (_, i) => (
                  <i key={i} className={i < hud.checkpoint ? 'on' : ''} />
                ))}
              </span>
            </div>
          </Quiet>
        )}
        {!frozen && endless && <MissionLine />}
        {!frozen && <WrongWayBanner />}
      </div>

      <div className="hud-tc">
        {/* distance is an endless run's score: its clock waits for the pause and the result */}
        <Quiet value={endless} on={still || !endless}>
          <div className={'timer mono-num' + (hud.started ? '' : ' idle')}>{formatTime(hud.time)}</div>
        </Quiet>
        {rec?.best ? <div className="pb mono-num">PB {formatTime(rec.best)}</div> : null}
      </div>

      <div className="hud-tr">
        {s.showSpeed && (
          <Quiet value={fast} on={fast || !quiet}>
            <div className={'speed' + (fast ? ' fast' : '')}>
              <div className="num">
                <b className="mono-num">{speed.toFixed(1)}</b>
                <span>m/s</span>
              </div>
              <div className="speed-bar" aria-hidden>
                {[8, 12, 17, 23].map((t) => (
                  <u key={t} style={{ left: `${(t / 35) * 100}%` }} className={speed >= t ? 'on' : ''} />
                ))}
                <i style={{ transform: `scaleX(${Math.min(1, speed / 35)})` }} />
              </div>
            </div>
          </Quiet>
        )}
        <Quiet value={Math.floor(hud.dash)} on={still || hud.dash < hud.dashMax}>
          <div className="dash" aria-label="Dash charges">
            {charges.map((c, i) => (
              <div key={i} className={'pip' + (c >= 1 ? ' full' : '')}>
                <i style={{ transform: `scaleX(${c})` }} />
              </div>
            ))}
            <span>DASH</span>
          </div>
        </Quiet>
        <Quiet value={hud.exhausted} on={still || hud.stamina < 0.995}>
          <StaminaBar hud={hud} />
        </Quiet>
        {s.showIndicators && (
          <>
            {!quiet && (
              <Quiet value={`${hud.doubleJump}${hud.sliding}${hud.wall > 0}`} on={still}>
                <div className="indicators">
                  <span className={'ind' + (hud.doubleJump ? ' on' : '')} title="Double jump">
                    <IconJump />
                  </span>
                  <span className={'ind wall' + (hud.wall > 0 ? ' on' : '')} title="Wall-run">
                    <i style={{ transform: `scaleX(${hud.wall})` }} />
                    <IconWall />
                  </span>
                  <span className={'ind' + (hud.sliding ? ' on' : '')} title="Slide">
                    <IconSlide />
                  </span>
                </div>
              </Quiet>
            )}
            <Quiet value={hud.sword.cuts} on={still || hud.sword.phase !== 0}>
              <SwordChip />
            </Quiet>
          </>
        )}
        <EvoMeters still={!!frozen} quiet={quiet} />
        <EffectsPanel />
      </div>
      <EvoRail quiet={quiet} />
      {/* ui: Integrity and the weapon in hand, bottom-left */}

      {s.crosshair !== 'off' && <div className={'crosshair ' + s.crosshair} aria-hidden />}
      {!frozen && <HitMarker />}
      {!frozen && <CalloutLine />}
      {!frozen && <DoorsLine />}
      {!frozen && <RestartRing />}

      {s.showFps && <div className="fps mono-num">{hud.fps} FPS</div>}
      {!frozen && <Prompt />}
      {!frozen && endless && <StartLine />}
      <FlashLayer />
    </div>
  );
}
