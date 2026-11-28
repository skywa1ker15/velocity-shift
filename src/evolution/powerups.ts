/**
 * Timed power-ups (Evolve only): pickups that change how you play for a while, each on its own
 * clock. Different power-ups run together; collecting one that is already running adds its time,
 * up to twice its base duration. When the clock runs out every value it touched is back to what
 * the run's abilities give (they are applied on top of those each tick, never stored).
 */
import type { PowerKind } from '../levels/types';

export interface PowerDef {
  name: string;
  /** What it really does (shown in the effects panel and the pickup callout). */
  desc: string;
  /** Seconds one pickup gives. Stronger effects run shorter. */
  time: number;
  color: number;
  glyph: string;
}

export const POWER = {
  /** Energy Blade: extra reach (m) and how much bigger the slash is drawn. */
  bladeReach: 2.4,
  bladeScale: 1.75,
  /** Forward Wave: speed (m/s), life (s) and half-width (m) of the wave each slash throws. */
  waveSpeed: 46,
  waveLife: 0.8,
  waveRadius: 3.2,
  /** Blade Burst: radius (m) cut round you by each slash. */
  burstRadius: 6.5,
  /** Haste: m/s added to running and sprinting. */
  hasteAdd: 3.5,
  /** Skybound: jump and double-jump velocity scale (height scales with its square). */
  skyJump: 1.35,
  /** Pickup radius from the body centre (m). */
  radius: 2.0,
  /** The clock tops out at this many times the base duration. */
  cap: 2,
} as const;

export const POWERS: Record<PowerKind, PowerDef> = {
  blade: {
    name: 'Energy Blade',
    desc: `Reach +${POWER.bladeReach} m: cut from much further away`,
    time: 20,
    color: 0x7ff3ff,
    glyph: 'EB',
  },
  wave: {
    name: 'Forward Wave',
    desc: 'Every slash throws a wave that cuts all in its lane',
    time: 14,
    color: 0xb98cff,
    glyph: 'FW',
  },
  burst: {
    name: 'Blade Burst',
    desc: `Every slash cuts everything within ${POWER.burstRadius} m`,
    time: 10,
    color: 0xff7a3d,
    glyph: 'BB',
  },
  haste: {
    name: 'Haste',
    desc: `+${POWER.hasteAdd} m/s running and sprinting`,
    time: 12,
    color: 0xd8ff3d,
    glyph: 'HA',
  },
  sky: {
    name: 'Skybound',
    desc: 'Jumps carry about 80% higher',
    time: 16,
    color: 0x5db8ff,
    glyph: 'SK',
  },
};

export const POWER_KINDS = Object.keys(POWERS) as PowerKind[];
export const noPowers = (): Record<PowerKind, number> => ({ blade: 0, wave: 0, burst: 0, haste: 0, sky: 0 });
