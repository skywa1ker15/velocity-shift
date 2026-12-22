/**
 * What the music does during an endless run: which layers play, and how loud, for how the chase is
 * going. No Web Audio in here (AudioEngine's Music plays it): fed every frame, read once a beat.
 *
 * Every layer has two thresholds, one to come in and a lower one to drop out, so a speed or a
 * distance that hovers never makes it chatter. The surge moves on beats, and each of its phases is
 * heard even when the Fade is through it in an instant.
 */
import type { SurgePhase } from '../endless/EndlessRun';

export interface ChaseState {
  /** The runner's speed (m/s). */
  speed: number;
  /** How close the Fade is: 0 (far) .. 1 (at the runner's back). */
  near: number;
  surge: SurgePhase;
}
/** 'rest': a run is up but nobody is running (ready card, pause, between sectors, a fall, the end). */
export type ChaseInput = ChaseState | 'rest';

/** 'lead' and 'home': the release once a surge is outrun, a held breath and then the home chord. */
export type SurgePart = 'warn' | 'lunge' | 'hunt' | 'lead' | 'home';

export interface ChaseLayers {
  /** Layer gains, 0 (silent) .. 1. */
  arp: number;
  drums: number;
  tension: number;
  part: SurgePart | null;
  /** Beats this part has been playing (0 on its first). */
  beats: number;
}

/** Where each layer comes in and drops out (m/s, m/s, nearness). A sprint is about 11 m/s. */
export const ENTER = { arp: 5, drums: 8.5, tension: 0.2 } as const;
export const LEAVE = { arp: 3.5, drums: 6.5, tension: 0.1 } as const;
/** The lunge is heard for at least this many beats, and the home chord for exactly this many. */
export const LUNGE_BEATS = 2;
export const HOME_BEATS = 4;
/** What the other layers are turned down to under each part: the warning thins out, the lunge hits. */
const UNDER: Record<SurgePart, { arp: number; drums: number; tension: number }> = {
  warn: { arp: 0.4, drums: 0.3, tension: 0.8 },
  lunge: { arp: 0.4, drums: 1, tension: 0.5 },
  hunt: { arp: 0.7, drums: 1, tension: 0.6 },
  lead: { arp: 0.3, drums: 0.35, tension: 0.2 },
  home: { arp: 0.8, drums: 0.6, tension: 0 },
};

const unit = (v: number) => Math.min(1, Math.max(0, v));

export class ChaseMix {
  private on = { arp: false, drums: false, tension: false };
  private sum = 0;
  private samples = 0;
  private speed = 0;
  private near = 0;
  private surge: SurgePhase = 'calm';
  private resting = true;
  /** Phases that came and went between two beats. */
  private lunged = false;
  private escaped = false;
  private part: SurgePart | null = null;
  private beats = 0;

  /** Every frame. */
  feed(c: ChaseInput) {
    if (c === 'rest') {
      this.reset();
      return;
    }
    this.resting = false;
    if (c.surge === 'lunge' || (c.surge === 'hunt' && this.surge === 'warn')) this.lunged = true;
    if (c.surge === 'calm' && this.surge === 'hunt') this.escaped = true;
    this.surge = c.surge;
    this.sum += c.speed;
    this.samples++;
    this.near = unit(c.near);
  }

  /** Back to the neutral state: a surge it was in is over, with no release. */
  reset() {
    this.resting = true;
    this.on = { arp: false, drums: false, tension: false };
    this.sum = this.samples = this.speed = this.near = this.beats = 0;
    this.surge = 'calm';
    this.lunged = this.escaped = false;
    this.part = null;
  }

  /** On each beat (`inBar`: 0..3): what to play from here on. */
  beat(inBar: number): ChaseLayers {
    if (this.resting) return { arp: 0, drums: 0, tension: 0, part: null, beats: 0 };
    // the average since the last beat, eased: a stumble or a landing does not drop the drums
    if (this.samples) this.speed += (this.sum / this.samples - this.speed) * 0.6;
    this.sum = this.samples = 0;
    const { on, speed, near } = this;
    on.arp = speed > (on.arp ? LEAVE.arp : ENTER.arp);
    // drums only ever come in on a bar
    on.drums = on.drums ? speed > LEAVE.drums : speed > ENTER.drums && inBar === 0;
    on.tension = near > (on.tension ? LEAVE.tension : ENTER.tension);

    const next = this.nextPart(inBar);
    this.beats = next === this.part ? this.beats + 1 : 0;
    this.part = next;
    const under = next ? UNDER[next] : { arp: 1, drums: 1, tension: 1 };
    return {
      arp: on.arp ? (0.5 + 0.5 * unit((speed - 5) / 11)) * under.arp : 0,
      drums: on.drums ? (0.55 + 0.45 * unit((speed - 8.5) / 8)) * under.drums : 0,
      // it levels off well before the Fade arrives: from there its own growl carries the threat
      tension: on.tension ? (0.3 + 0.7 * unit((near - 0.1) / 0.55)) * under.tension : 0,
      part: next,
      beats: this.beats,
    };
  }

  private nextPart(inBar: number): SurgePart | null {
    const { part, surge } = this;
    if (surge === 'warn') return 'warn';
    if (this.lunged) {
      this.lunged = false;
      if (part !== 'lunge') return 'lunge';
    }
    if (surge === 'lunge' || (part === 'lunge' && this.beats + 1 < LUNGE_BEATS)) return 'lunge';
    if (surge === 'hunt') return 'hunt';
    if (this.escaped) {
      this.escaped = false;
      return 'lead';
    }
    // the breath lasts to the next strong beat (one or two beats), where the tune comes home
    if (part === 'lead') return inBar % 2 === 0 ? 'home' : 'lead';
    if (part === 'home' && this.beats + 1 < HOME_BEATS) return 'home';
    return null;
  }
}

/** The scale's third, or the nearest thing to one: what makes the home chord major or minor. */
const third = (scale: number[]) => scale.find((n) => n === 3 || n === 4) ?? 7;
/** The home chord, in semitones over the key note. */
export const homeChord = (scale: number[]) => [0, 7, 12, 12 + third(scale)];
/** Over the held breath: down the scale from its fifth, one note per eighth, toward the key note. */
export function leadLine(scale: number[]): number[] {
  const down = scale.filter((n) => n > 0 && n <= 7).reverse();
  return [0, 1, 2, 3].map((i) => 12 + down[Math.min(i, down.length - 1)]);
}
/** Under the warning: up the scale to the fifth above, one note per half beat. */
export const warnLine = (scale: number[], i: number) => {
  const up = [...scale.filter((n) => n >= 7), ...scale.map((n) => n + 12).filter((n) => n <= 19)];
  return up[Math.min(i, up.length - 1)];
};
