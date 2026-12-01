/**
 * The campaign's additions to the in-level HUD. Everything here reads one store slice,
 * `campaignHud`, which hudBridge.connectCampaignHud keeps in step with the runtime; nothing here touches
 * the simulation. On a course the slice is null and none of this is drawn.
 *
 * Where things sit (the bottom-centre belongs to the first-person hands, as in Hud.tsx):
 *   top-left     CampaignWhere: level, zone progress, Keystone shard, the objective line,
 *                then (under the checkpoint row) the story caption
 *   bottom-left  CampaignVitals: Integrity as pips, and the weapon in hand
 *
 * Quiet by design: a change animates once and settles; nothing blinks. Low Integrity is a steady
 * colour, not a pulse. With Reduce Motion on, or while paused, nothing animates.
 */
import { useEffect, useRef, useState } from 'react';
import { useUi } from '../../app/store';
import { campaignLevel, chapterMeta } from '../../campaign/levels';
import { weaponMeta } from '../../campaign/weapons';
import { levelById } from '../../levels/registry';
import { CHAPTER_TONE } from './art';
import { captionMs, mmss, popCaption } from './hudBridge';
import './hud.css';
import { CheckIcon, levelCode, ShardIcon, useStill, WeaponGlyph } from './parts';

const SPEAKER: Record<string, string> = {
  dess: 'Dess',
  sable: 'Sable',
  curator: 'The Curator',
  bram: 'Bram',
  chorus: 'The Chorus',
  kite: 'Kite',
};

/** The debug hook's captures show the campaign HUD over a running course. Tests and captures only. */
let previewOnCourse = false;
export function setHudPreviewOnCourse(on: boolean) {
  previewOnCourse = on;
}

/**
 * The slice, but only while a campaign level is what is running: if a course is loaded (its id is
 * in the course registry) the campaign HUD stays off even if a stale slice was left behind.
 */
function useCampaignHud() {
  const hud = useUi((s) => s.campaignHud);
  const levelId = useUi((s) => s.levelId);
  if (!hud) return null;
  if (levelId && levelById(levelId) && !previewOnCourse) return null;
  return hud;
}

/** Top-left: where am I, how far through, and what am I doing. Rendered inside `.hud-tl`. */
export function CampaignWhere() {
  const hud = useCampaignHud();
  const still = useStill();
  if (!hud) return null;
  const level = campaignLevel(hud.levelId);
  if (!level) return null;
  const ch = chapterMeta(level.chapter);
  const obj = hud.objective;
  const counted = obj && obj.of > 1;
  const objDone = hud.exitOpen && (!obj || obj.id === '');
  return (
    <div
      className={'c-where' + (still ? ' c-still' : '')}
      style={{ ['--ch' as any]: CHAPTER_TONE[level.chapter].c }}
    >
      <div className="lvl c-lvl">
        <span>
          Chapter {ch.id} · {levelCode(level.id)}
        </span>
        <b>{level.name}</b>
      </div>
      <div className="c-zone" aria-label={`Zone ${hud.zone} of ${hud.zones}`}>
        <span className="c-zone-label">
          ZONE <b>{hud.zone}</b>/{hud.zones}
        </span>
        <span className="c-zone-ticks" aria-hidden>
          {Array.from({ length: hud.zones }, (_, i) => (
            <i key={i} className={i + 1 < hud.zone ? 'done' : i + 1 === hud.zone ? 'here' : ''} />
          ))}
        </span>
        <span
          className={`c-shard is-${hud.shard}`}
          key={hud.shard}
          // the enemy-view layer flies a collected shard to the element carrying this attribute
          data-vs-shard-counter=""
          data-shard={hud.shard}
          aria-label={
            hud.shard === 'none'
              ? 'Keystone shard not found'
              : hud.shard === 'held'
                ? 'Keystone shard already held'
                : 'Keystone shard found'
          }
        >
          <ShardIcon held={hud.shard !== 'none'} />
          <span>{hud.shard === 'none' ? 'SHARD' : hud.shard === 'held' ? 'HELD' : 'FOUND'}</span>
        </span>
      </div>
      {obj && (
        <div
          className={'c-obj' + (objDone ? ' open' : '')}
          key={obj.id + ':' + (objDone ? 1 : 0)}
          role="status"
        >
          <i className="mark" aria-hidden>
            {objDone && <CheckIcon />}
          </i>
          <span className="c-obj-text">{obj.label}</span>
          {counted && (
            <b className="c-obj-count mono-num">
              {obj.unit === 'seconds' ? mmss(obj.of - obj.done) : `${obj.done}/${obj.of}`}
            </b>
          )}
          {objDone && <em className="c-obj-exit">Exit open</em>}
        </div>
      )}
    </div>
  );
}

/**
 * The story caption: speaker and one line. One at a time; the next waits for this one to finish,
 * and none starts in a fight's first seconds. Rendered inside `.hud-tl`, under everything else
 * there, so it can never sit on the objective, the checkpoint row or the centre call-outs.
 */
export function CampaignCaption() {
  const hud = useCampaignHud();
  const head = hud?.captions[0] ?? null;
  const still = useStill();
  const [shown, setShown] = useState<number | null>(null);
  const lastEnd = useRef(0);
  const headId = head?.id ?? null;
  const headText = head?.text ?? '';
  useEffect(() => {
    if (headId === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const show = () => {
      const now = performance.now();
      // not in a fight's first seconds, and a short breath after the previous line
      const wait = Math.max(
        (useUi.getState().campaignHud?.captionHoldUntil ?? 0) - now,
        lastEnd.current + 350 - now,
      );
      if (wait > 0) {
        timer = setTimeout(show, wait);
        return;
      }
      setShown(headId);
      timer = setTimeout(() => {
        lastEnd.current = performance.now();
        popCaption(headId);
      }, captionMs(headText));
    };
    show();
    return () => clearTimeout(timer);
  }, [headId, headText]);
  if (!head || shown !== head.id) return null;
  return (
    <div
      className={`c-caption who-${head.who}` + (still ? ' c-still' : '')}
      key={head.id}
      role="status"
      aria-live="polite"
    >
      <b className="c-who">{SPEAKER[head.who] ?? head.who}</b>
      <span className="c-line">{head.text}</span>
    </div>
  );
}

/** Bottom-left: Integrity as pips and the weapon in hand. Rendered directly inside `.hud`. */
export function CampaignVitals() {
  const hud = useCampaignHud();
  const still = useStill();
  if (!hud) return null;
  const fx = hud.integrityFx;
  const w = weaponMeta(hud.weapon);
  const low = hud.integrity <= 1;
  return (
    <div className={'c-vitals' + (still ? ' c-still' : '')}>
      <div className="c-weapon" key={hud.weapon} aria-label={`Weapon in hand: ${w.name}`}>
        <WeaponGlyph id={hud.weapon} />
        <span>
          <small>{w.form}</small>
          <b>{w.name}</b>
        </span>
        {hud.weapon === 'breaker' && hud.slam != null && (
          // chapter 3 (emberlock): the Breaker's Slam, a bar that fills (no flashing)
          <span
            className={'c-slam' + (hud.slam >= 1 ? ' ready' : '')}
            role="meter"
            aria-label="Slam ready"
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={hud.slam}
          >
            <i style={{ width: `${Math.round(hud.slam * 100)}%` }} />
          </span>
        )}
        {hud.weapon === 'caster' && hud.cell != null && (
          // chapter 2 (maren): the Arc Caster's cell, one pip a charge
          <span
            className="c-cell"
            role="meter"
            aria-label="Cell charges"
            aria-valuemin={0}
            aria-valuemax={8}
            aria-valuenow={hud.cell}
          >
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} className={i < hud.cell! ? 'on' : ''} />
            ))}
          </span>
        )}
      </div>
      <div
        className={'c-integrity' + (low ? ' low' : '') + (hud.integrity === 0 ? ' down' : '')}
        role="meter"
        aria-label="Integrity"
        aria-valuemin={0}
        aria-valuemax={hud.maxIntegrity}
        aria-valuenow={hud.integrity}
      >
        <span className="c-int-label">INTEGRITY</span>
        <span className="c-pips">
          {Array.from({ length: hud.maxIntegrity }, (_, i) => {
            const on = i < hud.integrity;
            // the pips this change touched play their one animation; the key restarts it per change
            const lost = !!fx && !on && i < fx.from && i >= hud.integrity;
            const back = !!fx && on && i >= fx.from;
            return (
              <i
                key={lost || back ? `${i}:${fx!.serial}` : i}
                className={(on ? 'on' : 'off') + (lost ? ' lost' : '') + (back ? ' back' : '')}
              />
            );
          })}
        </span>
      </div>
    </div>
  );
}

/**
 * progression: the wrong-way warning, top centre: "WRONG WAY · TURN AROUND" with an arrow pointing
 * where the route goes from where the runner is looking. It slides in, holds steady (no blinking),
 * and leaves as soon as the runner turns back. The detector decides when (campaign/runtime/wrongWay).
 */
export function CampaignWrongWay() {
  const rel = useUi((s) => s.wrongWay);
  const still = useStill();
  if (rel === null) return null;
  return (
    <div className={'c-wrongway' + (still ? ' c-still' : '')} role="status" aria-live="polite">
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
