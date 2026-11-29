/**
 * The defended target's bar (owner: Chapter 1 combat polish): 1-8's junction core, or anything a
 * zone gives enemies to go for (ZoneCampaign.targets). It sits where the boss bar sits (under it
 * when a boss is up too): the target's name, its health, a mark at the share the optional goal asks
 * it to stay above, and the lowest it has fallen this attempt as a faint shadow behind the fill.
 *
 * It reads the running simulation only: `sim.combat.defended` (health, maximum, lowest) and the
 * simulation's `target` events (struck, repaired, put back, lost), which give the bar one eased
 * pulse each: red for a blow, teal for a repair. Nothing blinks or repeats on its own. It shows
 * while any of the target's fights runs, and for a moment after its last change; on a course, and
 * in zones without a defended target, it draws nothing.
 *
 *   defendRows(targets, fightState)   the pure step from the simulation's state to the rows (tests)
 */
import { useEffect, useRef, useState } from 'react';
import { useUi } from '../../app/store';
import type { DefendTargetDef } from '../../campaign/contract';
import type { Simulation } from '../../gameplay/Simulation';
import { useGame } from '../App';
import './defendbar.css';

/** Seconds the bar stays after the last change once its fights are over. */
export const DEFEND_LINGER = 2.5;
/** How often the bar samples the simulation (ms): health changes in steps, not every frame. */
const POLL_MS = 120;

/** What the bar reads of one defended target (the simulation's TargetState has these). */
export interface DefendedLike {
  readonly def: DefendTargetDef;
  readonly health: number;
  readonly max: number;
  readonly lowest: number;
}

export interface DefendRow {
  id: string;
  label: string;
  /** 0..1 */
  frac: number;
  lowest: number;
  /** The share the optional goal asks it to stay above (0: none). */
  hold: number;
  /** Any of its fights is running. */
  live: boolean;
  health: number;
  max: number;
}

/** The target's name on the bar: a core is a core; anything else is what it is called. */
export function defendLabel(id: string): string {
  if (/(^|-)core$/.test(id)) return 'Junction core';
  const tail = id.split('-').pop() ?? id;
  return tail.charAt(0).toUpperCase() + tail.slice(1);
}

/** The rows for the simulation's targets: `fightState` gives each fight's state by id. */
export function defendRows(
  targets: readonly DefendedLike[],
  fightState: (id: string) => 'idle' | 'active' | 'clear',
  allFights: readonly string[],
): DefendRow[] {
  return targets.map((t) => {
    const fights = t.def.held?.fights ?? allFights;
    const max = Math.max(1, t.max);
    return {
      id: t.def.id,
      label: defendLabel(t.def.id),
      frac: Math.max(0, Math.min(1, t.health / max)),
      lowest: Math.max(0, Math.min(1, t.lowest / max)),
      hold: t.def.held?.frac ?? 0,
      live: fights.some((f) => fightState(f) === 'active'),
      health: t.health,
      max: t.max,
    };
  });
}

type Pulse = { kind: 'hit' | 'repair' | 'restore' | 'lost'; serial: number };

function sample(sim: Simulation | null): DefendRow[] {
  const cb = sim?.combat;
  if (!cb || !cb.defended.length) return [];
  const ids = cb.fights.map((f) => f.id);
  return defendRows(cb.defended, (id) => cb.fightState(id), ids);
}

const same = (a: DefendRow[], b: DefendRow[]) =>
  a.length === b.length &&
  a.every(
    (r, i) =>
      r.id === b[i].id && r.health === b[i].health && r.live === b[i].live && r.lowest === b[i].lowest,
  );

export function DefendBar() {
  const game = useGame();
  const boss = useUi((s) => s.boss);
  const [rows, setRows] = useState<DefendRow[]>([]);
  const [pulse, setPulse] = useState<Record<string, Pulse>>({});
  const lastChange = useRef(0);
  const [linger, setLinger] = useState(false);

  useEffect(() => {
    let sim: Simulation | null = null;
    let off: (() => void) | null = null;
    let serial = 0;
    let prev: DefendRow[] = [];
    const tick = () => {
      // a new zone is a new simulation: follow it
      if (game.sim !== sim) {
        off?.();
        off = null;
        sim = game.sim;
        prev = [];
        setRows([]);
        setPulse({});
        if (sim?.combat?.defended.length)
          off = sim.events.on('target', (e) => {
            lastChange.current = performance.now();
            setPulse((p) => ({ ...p, [e.id]: { kind: e.type, serial: ++serial } }));
          });
      }
      const next = sample(sim);
      if (!same(prev, next)) {
        if (prev.length && next.some((r, i) => r.health !== prev[i]?.health))
          lastChange.current = performance.now();
        prev = next;
        setRows(next);
      }
      setLinger(performance.now() - lastChange.current < DEFEND_LINGER * 1000);
    };
    tick();
    const h = window.setInterval(tick, POLL_MS);
    return () => {
      window.clearInterval(h);
      off?.();
    };
  }, [game]);

  const shown = rows.filter((r) => r.live || linger);
  if (!shown.length) return null;
  const calm = game.settings.reduceMotion;
  return (
    <div className={'defend-stack' + (boss ? ' under-boss' : '') + (calm ? ' calm' : '')}>
      {shown.map((r) => {
        const p = pulse[r.id];
        const low = r.hold > 0 && r.frac < r.hold;
        return (
          <div
            key={r.id}
            className={'defend-bar' + (low ? ' low' : '') + (r.frac <= 0 ? ' lost' : '')}
            role="meter"
            aria-label={`${r.label} health`}
            aria-valuemin={0}
            aria-valuemax={r.max}
            aria-valuenow={r.health}
          >
            <div className="defend-head">
              <i className="defend-icon" aria-hidden />
              <b>{r.label}</b>
              <span className="mono-num">{Math.round(r.frac * 100)}%</span>
            </div>
            <div className="defend-meter">
              <i className="defend-lowest" style={{ transform: `scaleX(${r.lowest})` }} />
              <i className="defend-fill" style={{ transform: `scaleX(${r.frac})` }} />
              {r.hold > 0 && <i className="defend-hold" style={{ left: `${r.hold * 100}%` }} />}
              {/* one eased pulse per change: keyed by its serial, so it plays once and settles */}
              {p && <i key={p.serial} className={'defend-pulse ' + p.kind} aria-hidden />}
            </div>
          </div>
        );
      })}
    </div>
  );
}
