/**
 * Audio: everything is synthesised with the Web Audio API — no sample files, no licences.
 *
 * Bus layout:  voices → [sfx | ambience | music | ui] gains → master → compressor → output
 * Continuous layers (wind, slide scrape, wall-run scrape) are driven every frame from the
 * player's speed and state; one-shots are short synthesised voices with pitch variation.
 */
import type { Settings } from '../settings/settings';

type Bus = 'sfx' | 'ambience' | 'music' | 'ui';

// enemy-view: where a presentation layer that Game.ts does not hand the engine to finds it.
// The engine registers itself when built (every method is a no-op until `init()` has run).
export const audioHub: { engine: AudioEngine | null } = { engine: null };
// bosses: the bosses' sound ids (AudioEngine.bossSound)
export type BossSound =
  | 'gkWake'
  | 'gkTellStomp'
  | 'gkTellSweep'
  | 'gkTellSlam'
  | 'gkSweep'
  | 'gkQuake'
  | 'gkSeal'
  | 'gkRoar'
  | 'gkBell'
  | 'gkFall'
  | 'gkStall'
  | 'sableTell'
  | 'sableCut'
  | 'sableParry'
  | 'sableShift'
  | 'sableDrop'
  | 'bridgeCut';

export class AudioEngine {
  constructor() {
    audioHub.engine = this; // enemy-view
  }
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: Record<Bus, GainNode>;
  private noise!: AudioBuffer;
  private wind?: { gain: GainNode; filter: BiquadFilterNode };
  private slide?: { gain: GainNode; filter: BiquadFilterNode };
  private wall?: { gain: GainNode; filter: BiquadFilterNode };
  private pad?: { gain: GainNode; oscs: OscillatorNode[]; filter: BiquadFilterNode };
  private music?: Music;
  private settings: Settings | null = null;
  private seed = 7;
  private muted = false;

  /** Must be called from a user gesture (the "click to start" gate). */
  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC: typeof AudioContext | undefined = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      return;
    }
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    this.master = ctx.createGain();
    this.master.connect(comp).connect(ctx.destination);
    this.buses = {
      sfx: ctx.createGain(),
      ambience: ctx.createGain(),
      music: ctx.createGain(),
      ui: ctx.createGain(),
    };
    for (const b of Object.values(this.buses)) b.connect(this.master);

    // 2 s of white noise, reused by every noise-based voice
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = this.rnd() * 2 - 1;

    this.wind = this.loop('ambience', 'bandpass', 400, 0.6);
    this.slide = this.loop('sfx', 'bandpass', 1400, 1.2);
    this.wall = this.loop('sfx', 'highpass', 2200, 0.7);
    this.music = new Music(ctx, this.buses.music);
    if (this.settings) this.applySettings(this.settings);
  }

  private rnd() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private loop(bus: Bus, type: BiquadFilterType, freq: number, q: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.buses[bus]);
    src.start();
    return { gain, filter };
  }

  applySettings(s: Settings) {
    this.settings = s;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : s.volMaster, t, 0.03);
    this.buses.sfx.gain.setTargetAtTime(s.volSfx, t, 0.03);
    this.buses.ambience.gain.setTargetAtTime(s.volAmbience, t, 0.03);
    this.buses.music.gain.setTargetAtTime(s.volMusic * 0.8, t, 0.03);
    this.buses.ui.gain.setTargetAtTime(s.volUi, t, 0.03);
  }

  /** Duck everything while paused / tab hidden. */
  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx && this.settings)
      this.master.gain.setTargetAtTime(m ? 0 : this.settings.volMaster, this.ctx.currentTime, 0.05);
  }

  // ----- continuous layers ---------------------------------------------------------------
  /** Called every frame while playing. speed in m/s. */
  update(speed: number, sliding: boolean, wallRunning: boolean, airborne: boolean, intensity: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const k = Math.min(1, speed / 30);
    if (this.wind) {
      this.wind.gain.gain.setTargetAtTime(0.03 + k * k * 0.75 + (airborne ? 0.06 : 0), t, 0.08);
      this.wind.filter.frequency.setTargetAtTime(260 + k * 2100, t, 0.1);
    }
    if (this.slide) {
      this.slide.gain.gain.setTargetAtTime(sliding ? 0.14 + k * 0.4 : 0, t, sliding ? 0.03 : 0.07);
      this.slide.filter.frequency.setTargetAtTime(700 + k * 2600, t, 0.05);
    }
    if (this.wall) this.wall.gain.gain.setTargetAtTime(wallRunning ? 0.1 + k * 0.12 : 0, t, 0.04);
    this.music?.setIntensity(intensity);
  }

  silenceLoops() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wind?.gain.gain.setTargetAtTime(0.02, t, 0.1);
    this.slide?.gain.gain.setTargetAtTime(0, t, 0.05);
    this.wall?.gain.gain.setTargetAtTime(0, t, 0.05);
  }

  // ----- voice helpers --------------------------------------------------------------------
  private tone(
    bus: Bus,
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    delay = 0,
    dest?: AudioNode, // enemy-view: a panned destination instead of the bus itself
  ) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest ?? this.buses[bus]);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(
    bus: Bus,
    type: BiquadFilterType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    q = 1,
    delay = 0,
    dest?: AudioNode, // enemy-view: a panned destination instead of the bus itself
  ) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + this.rnd() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src
      .connect(f)
      .connect(g)
      .connect(dest ?? this.buses[bus]);
    src.start(t, this.rnd() * 1.5);
    src.stop(t + dur + 0.02);
  }

  private vary(amount = 0.08) {
    return 1 + (this.rnd() * 2 - 1) * amount;
  }

  // ----- one-shots ------------------------------------------------------------------------
  footstep(speed: number, wall: boolean) {
    const v = 0.1 + Math.min(1, speed / 14) * 0.16;
    if (wall) {
      this.burst('sfx', 'bandpass', 1900 * this.vary(0.15), 900, 0.07, v * 1.1, 2.2);
      this.tone('sfx', 'triangle', 240 * this.vary(), 150, 0.06, v * 0.5);
    } else {
      this.burst('sfx', 'lowpass', 900 * this.vary(0.2), 200, 0.08, v * 1.4, 0.8);
      this.tone('sfx', 'sine', 110 * this.vary(), 60, 0.07, v * 0.8);
    }
  }
  jump() {
    this.tone('sfx', 'sine', 190 * this.vary(), 330, 0.13, 0.22);
    this.burst('sfx', 'bandpass', 700, 1700, 0.12, 0.16, 0.9);
  }
  doubleJump() {
    this.tone('sfx', 'triangle', 440 * this.vary(0.04), 880, 0.16, 0.24);
    this.tone('sfx', 'sine', 660 * this.vary(0.04), 1320, 0.2, 0.14, 0.03);
    this.burst('sfx', 'highpass', 2500, 6000, 0.2, 0.14);
  }
  dash() {
    this.burst('sfx', 'bandpass', 500, 4200, 0.28, 0.55, 0.7);
    this.tone('sfx', 'sine', 95, 38, 0.3, 0.6);
    this.tone('sfx', 'sawtooth', 220 * this.vary(0.03), 660, 0.14, 0.08);
  }
  /** Sprint kicking in: a short rising rush of air. */
  sprint() {
    this.burst('sfx', 'bandpass', 700, 2600, 0.22, 0.18);
    this.tone('sfx', 'triangle', 180, 320, 0.12, 0.05);
  }
  /** Stamina running low: a soft double tick. */
  staminaLow() {
    this.tone('sfx', 'sine', 520, 500, 0.05, 0.06);
    this.tone('sfx', 'sine', 520, 500, 0.05, 0.06, 0.11);
  }
  /** Stamina empty: a dull downward thud. */
  staminaEmpty() {
    this.tone('sfx', 'sine', 160, 70, 0.28, 0.16);
    this.burst('sfx', 'lowpass', 600, 150, 0.2, 0.12);
  }
  /** A temporary effect ran out. */
  effectEnd() {
    this.tone('sfx', 'triangle', 700, 420, 0.12, 0.06);
  }
  /** Sprint available again. */
  staminaBack() {
    this.tone('sfx', 'triangle', 660, 880, 0.08, 0.06);
  }
  land(impact: number) {
    const k = Math.min(1, impact / 26);
    this.tone('sfx', 'sine', 120 - k * 40, 38, 0.14 + k * 0.16, 0.25 + k * 0.5);
    this.burst('sfx', 'lowpass', 1200 + k * 900, 180, 0.12 + k * 0.1, 0.18 + k * 0.3, 0.7);
  }
  slideStart() {
    this.burst('sfx', 'bandpass', 2400, 900, 0.22, 0.3, 1.4);
  }
  wallStart() {
    this.burst('sfx', 'bandpass', 1500, 2600, 0.12, 0.26, 2);
    this.tone('sfx', 'triangle', 300, 380, 0.1, 0.12);
  }
  wallJump() {
    this.tone('sfx', 'square', 210 * this.vary(), 420, 0.1, 0.1);
    this.burst('sfx', 'bandpass', 900, 2600, 0.14, 0.3, 1.2);
  }
  vault() {
    this.burst('sfx', 'lowpass', 1400, 400, 0.1, 0.3);
    this.tone('sfx', 'sine', 160, 90, 0.1, 0.2, 0.04);
  }
  bump() {
    this.tone('sfx', 'sine', 90, 45, 0.12, 0.35);
    this.burst('sfx', 'lowpass', 700, 150, 0.1, 0.25);
  }
  boost() {
    this.tone('sfx', 'sawtooth', 180, 900, 0.3, 0.12);
    this.burst('sfx', 'bandpass', 600, 5000, 0.35, 0.35, 0.8);
  }
  jumpPad() {
    this.tone('sfx', 'sine', 260, 1040, 0.28, 0.3);
    this.tone('sfx', 'triangle', 390, 1560, 0.3, 0.14, 0.02);
  }
  death() {
    this.tone('sfx', 'sawtooth', 300, 40, 0.35, 0.22);
    this.burst('sfx', 'lowpass', 3000, 100, 0.35, 0.4);
  }
  respawn() {
    this.tone('sfx', 'sine', 300, 600, 0.12, 0.14);
  }
  /** Telegraph: terrain about to move / collapse. */
  warn() {
    for (let i = 0; i < 3; i++) this.tone('sfx', 'square', 520, 500, 0.07, 0.09, i * 0.14);
  }
  /** A crusher is about to drop: a short mechanical double tick, quieter with distance (0..1). */
  hazardWarn(near: number) {
    const g = 0.03 + 0.06 * Math.max(0, Math.min(1, near));
    this.tone('sfx', 'square', 300, 240, 0.05, g);
    this.tone('sfx', 'square', 300, 240, 0.05, g, 0.18);
  }
  // ----- sword ----------------------------------------------------------------------------
  /** Steel leaving the scabbard: a rising scrape and a ring. */
  swordDraw() {
    this.burst('sfx', 'bandpass', 2200 * this.vary(0.1), 5200, 0.22, 0.16, 3.5);
    this.tone('sfx', 'triangle', 1580 * this.vary(0.03), 1620, 0.35, 0.05, 0.12);
  }
  swordSheathe() {
    this.burst('sfx', 'bandpass', 4200 * this.vary(0.1), 1900, 0.26, 0.14, 3);
    this.tone('sfx', 'square', 260, 200, 0.05, 0.08, 0.27); // the hilt seats with a click
  }
  /** A swing through the air: heavier swings are lower and longer. kind 0..4, power 0..1. */
  slash(kind: number, power: number) {
    const base = [2600, 1700, 2200, 2000, 2900][kind] ?? 2400;
    const dur = 0.12 + power * 0.08;
    this.burst('sfx', 'bandpass', base * this.vary(0.08), base * 0.35, dur, 0.2 + power * 0.16, 1.8);
    this.burst('sfx', 'highpass', 5200, 3200, dur * 0.6, 0.06 + power * 0.05, 0.7);
    if (kind === 1) this.tone('sfx', 'sine', 140, 60, 0.18, 0.18); // the finisher has weight
  }
  // fangs: the Twin Fangs' own sounds (paired, light, quick)
  /** One fang through the air: a short thin swish, panned to its hand; a flurry's are smaller still. */
  fangSwish(hand: number, flurry: boolean) {
    const d = this.placed(hand * 0.35);
    const base = (hand > 0 ? 3300 : 3700) * this.vary(0.08);
    const v = flurry ? 0.11 : 0.16;
    const dur = flurry ? 0.06 : 0.085;
    this.burst('sfx', 'bandpass', base, base * 0.45, dur, v, 2.2, 0, d);
    this.burst('sfx', 'highpass', 6800, 4200, dur * 0.6, v * 0.35, 0.8, 0, d);
  }
  /** Crossfall: a rush forward, the two blades scissoring through. */
  crossfall() {
    this.burst('sfx', 'lowpass', 600, 2400, 0.22, 0.22, 0.8);
    this.burst('sfx', 'bandpass', 2400 * this.vary(0.06), 900, 0.1, 0.2, 2, 0.12);
    this.burst('sfx', 'bandpass', 2900 * this.vary(0.06), 1100, 0.1, 0.2, 2, 0.16);
    this.tone('sfx', 'triangle', 1900, 2300, 0.12, 0.04, 0.14);
  }
  /** A blade turned aside: a thin bright ring off plate or stone, nothing breaking. */
  fangGlance(on: string, pan = 0) {
    const d = this.placed(pan);
    const stone = on === 'stone';
    this.tone(
      'sfx',
      'triangle',
      (stone ? 1500 : 2300) * this.vary(0.04),
      stone ? 1300 : 2200,
      stone ? 0.14 : 0.32,
      0.07,
      0,
      d,
    );
    this.tone(
      'sfx',
      'sine',
      (stone ? 2200 : 3450) * this.vary(0.04),
      stone ? 2000 : 3400,
      0.22,
      0.04,
      0.01,
      d,
    );
    this.burst('sfx', 'highpass', stone ? 3000 : 6000, stone ? 1500 : 3500, 0.05, 0.14, 1, 0, d);
  }
  /** Both fangs out of their hip sheaths (two short scrapes), and back in (two clicks). */
  fangsDraw() {
    this.burst('sfx', 'bandpass', 3000 * this.vary(0.08), 6000, 0.12, 0.09, 3);
    this.burst('sfx', 'bandpass', 3300 * this.vary(0.08), 6400, 0.12, 0.09, 3, 0.05);
  }
  fangsStow() {
    this.tone('sfx', 'square', 320, 260, 0.04, 0.05);
    this.tone('sfx', 'square', 300, 240, 0.04, 0.05, 0.05);
  }

  // chapter 2 (maren): the Arc Caster's sounds, and the new Wardens'
  /** A bolt: a short bright snap with a falling zap under it. */
  casterBolt() {
    this.tone('sfx', 'square', 1800 * this.vary(0.05), 420, 0.09, 0.07);
    this.burst('sfx', 'highpass', 5200, 2600, 0.06, 0.1, 0.9);
  }
  /** The Arc released: a crackling chain, one crack per jump. */
  casterArc(jumps: number) {
    this.tone('sfx', 'sawtooth', 900 * this.vary(0.05), 160, 0.28, 0.08);
    for (let i = 0; i < Math.max(1, jumps); i++)
      this.burst('sfx', 'bandpass', 3400 * this.vary(0.1), 1800, 0.07, 0.12, 2.4, 0.06 + i * 0.07);
  }
  /** The cell charging the Arc: a rising hum (played once as the hold starts). */
  casterCharge() {
    this.tone('sfx', 'sine', 220, 660, 0.5, 0.05);
  }
  // chapter 3 (emberlock): the Breaker's sounds
  /** The maul drawn back: a low creak of the haft. */
  breakerWind() {
    this.tone('sfx', 'triangle', 140 * this.vary(0.05), 110, 0.18, 0.05);
  }
  /** The swing: a heavy whoosh, and a dull iron thud when it lands on something. */
  breakerSwing(hit: boolean) {
    this.burst('sfx', 'bandpass', 700 * this.vary(0.08), 300, 0.22, 0.12, 1.2);
    if (hit) this.tone('sfx', 'sine', 120, 60, 0.22, 0.14, 0.03);
  }
  /** The slam's landing: a deep boom and grit. */
  breakerSlam() {
    this.tone('sfx', 'sine', 90, 40, 0.45, 0.2);
    this.burst('sfx', 'lowpass', 900, 200, 0.35, 0.14, 0.8);
  }
  /** The uppercut: a rising whoosh. */
  breakerUpper() {
    this.burst('sfx', 'bandpass', 400 * this.vary(0.08), 1400, 0.25, 0.12, 1.2);
  }
  /** A click with an empty cell. */
  casterEmpty() {
    this.tone('sfx', 'square', 260, 240, 0.03, 0.04);
  }
  /** A Lancer painting its line (a thin rising whine), and its shot (a hard crack down the line). */
  lancerPaint(pan = 0) {
    this.tone('sfx', 'sine', 900, 1500, 1.1, 0.03, 0, this.placed(pan));
  }
  lancerShot(pan = 0) {
    const d = this.placed(pan);
    this.tone('sfx', 'square', 1300 * this.vary(0.05), 300, 0.14, 0.09, 0, d);
    this.burst('sfx', 'highpass', 4200, 1800, 0.1, 0.12, 0.9, 0, d);
  }
  /** A Skimmer folding into a dive: a wind rush. */
  skimmerDive(pan = 0) {
    this.burst('sfx', 'bandpass', 700 * this.vary(0.08), 1600, 0.45, 0.14, 1.4, 0, this.placed(pan));
  }

  /** The blade going through something, by material. */
  cut(mat: string, power: number) {
    const v = 0.6 + power * 0.4;
    switch (mat) {
      case 'wood':
        this.burst('sfx', 'bandpass', 900 * this.vary(0.12), 380, 0.16, 0.42 * v, 1.6);
        this.tone('sfx', 'triangle', 190 * this.vary(), 120, 0.1, 0.22 * v);
        this.burst('sfx', 'highpass', 3000, 1500, 0.08, 0.12 * v, 1, 0.05); // splinters
        break;
      case 'stone':
        this.burst('sfx', 'lowpass', 1500, 160, 0.4, 0.42 * v, 0.8);
        this.tone('sfx', 'sine', 95 * this.vary(), 48, 0.35, 0.36 * v);
        this.tone('sfx', 'triangle', 880, 860, 0.5, 0.05 * v, 0.03); // a struck-stone ring
        break;
      case 'metal':
        this.tone('sfx', 'square', 1240 * this.vary(0.04), 1180, 0.32, 0.08 * v);
        this.tone('sfx', 'triangle', 1870 * this.vary(0.04), 1800, 0.45, 0.07 * v);
        this.burst('sfx', 'highpass', 6000, 3000, 0.1, 0.18 * v);
        break;
      case 'glass':
        for (let i = 0; i < 4; i++)
          this.tone(
            'sfx',
            'sine',
            (2400 + i * 620) * this.vary(0.08),
            2000,
            0.12 + i * 0.04,
            0.05 * v,
            i * 0.028,
          );
        this.burst('sfx', 'highpass', 7000, 4000, 0.2, 0.2 * v);
        break;
      case 'energy':
        this.tone('sfx', 'sawtooth', 120, 1400, 0.22, 0.1 * v);
        this.burst('sfx', 'bandpass', 600, 7000, 0.35, 0.3 * v, 0.9);
        this.tone('sfx', 'sine', 880, 220, 0.4, 0.12 * v, 0.04);
        break;
    }
  }
  /** Running straight through something: a duller crash, no blade ring. */
  smash(mat: string) {
    this.burst('sfx', 'lowpass', mat === 'glass' ? 5000 : 1100, 140, 0.26, 0.4, 0.7);
    this.tone('sfx', 'sine', 80, 40, 0.18, 0.3);
    if (mat === 'glass') this.burst('sfx', 'highpass', 6000, 3500, 0.25, 0.16);
  }
  /** Bullseye on a training target. */
  bullseye() {
    this.tone('sfx', 'sine', 1320, 1320, 0.25, 0.1, 0.06);
    this.tone('sfx', 'sine', 1980, 1980, 0.3, 0.08, 0.12);
  }

  collapse() {
    this.burst('sfx', 'lowpass', 900, 80, 0.7, 0.55, 0.6);
    this.tone('sfx', 'sine', 70, 28, 0.6, 0.5);
  }
  /** Phase G: gravity turning (0..1 = how far): a falling-then-rising sweep under a soft whoosh. */
  gravityShift(amount: number) {
    const k = 0.5 + 0.5 * amount;
    this.tone('sfx', 'sine', 220, 90, 0.22 * k + 0.1, 0.22);
    this.tone('sfx', 'triangle', 90, 330, 0.35 * k + 0.15, 0.14, 0.12);
    this.burst('sfx', 'bandpass', 400, 2400, 0.5 * k + 0.2, 0.18, 0.9);
  }
  /** Phase G: an impulse ring or slingshot exit: a bright rising snap. */
  impulse() {
    this.tone('sfx', 'sawtooth', 300, 1400, 0.2, 0.12);
    this.tone('sfx', 'sine', 600, 2400, 0.22, 0.16, 0.03);
  }
  /** Phase G: a structure starts to move — a deep groan of metal and stone. */
  structure() {
    this.tone('sfx', 'sawtooth', 55, 42, 0.9, 0.16);
    this.burst('sfx', 'lowpass', 300, 120, 0.9, 0.25, 0.5);
  }
  checkpoint() {
    this.tone('ui', 'sine', 660, 660, 0.12, 0.2);
    this.tone('ui', 'sine', 990, 990, 0.22, 0.2, 0.09);
  }
  collect() {
    [880, 1175, 1568].forEach((f, i) => this.tone('ui', 'triangle', f, f, 0.16, 0.16, i * 0.06));
  }
  /** Evolve: a pickup, pitched by rarity (0 common .. 3 mythic). Glints are a quiet tick. */
  evoPickup(rarity: number) {
    if (rarity === 0) {
      this.tone('ui', 'sine', 1760, 2093, 0.06, 0.07);
      return;
    }
    const base = [0, 784, 988, 1175][rarity];
    [1, 1.25, 1.5, rarity >= 2 ? 2 : 0].forEach(
      (k, i) => k && this.tone('ui', 'triangle', base * k, base * k, 0.18, 0.14, i * 0.05),
    );
  }
  /** Evolve: an ability level gained (an evolution rings longer). */
  /** A timed power-up: each kind has its own rising figure (index 0..4). */
  powerUp(kind: number, extended: boolean) {
    const root = [659, 554, 440, 880, 740][kind] ?? 660;
    const steps = [
      [1, 1.5, 2],
      [1, 1.2, 1.8],
      [1, 0.75, 1.5],
      [1, 1.25, 1.5, 2],
      [1, 1.335, 2.67],
    ][kind] ?? [1, 1.5, 2];
    steps.forEach((k, i) =>
      this.tone('ui', i % 2 ? 'triangle' : 'square', root * k, root * k * 1.02, 0.2, 0.12, i * 0.06),
    );
    this.burst('ui', 'bandpass', root * 2, root * 6, 0.35, extended ? 0.06 : 0.12, 1.2, 0.05);
  }
  /** Forward Wave leaving the blade. */
  powerWave() {
    this.burst('sfx', 'bandpass', 600, 2600, 0.3, 0.16, 0.9);
    this.tone('sfx', 'sawtooth', 220, 520, 0.22, 0.07);
  }
  evoUpgrade(evolution: boolean) {
    this.tone('ui', 'sine', 523, 1047, 0.25, 0.14);
    if (evolution) {
      this.tone('ui', 'triangle', 1319, 1319, 0.5, 0.14, 0.12);
      this.burst('ui', 'highpass', 2500, 8000, 0.5, 0.08, 0.1, 0.25);
    }
  }
  /** Evolve: two abilities lock together. */
  evoSynergy() {
    [523, 784, 1047, 1568].forEach((f, i) => this.tone('ui', 'sine', f, f, 0.45, 0.14, i * 0.07));
    this.tone('sfx', 'sawtooth', 110, 220, 0.5, 0.08);
  }
  /** Evolve: Surge on (the world slows) / off. */
  evoSurge(on: boolean) {
    if (on) {
      this.tone('sfx', 'sine', 440, 110, 0.6, 0.18);
      this.burst('sfx', 'lowpass', 1200, 200, 0.6, 0.2, 0.4);
    } else this.tone('sfx', 'sine', 110, 440, 0.3, 0.12);
  }
  /** Evolve: the shield takes a hit, or a shockwave goes off. */
  evoShield() {
    this.tone('sfx', 'square', 880, 330, 0.25, 0.12);
    this.burst('sfx', 'bandpass', 2000, 600, 0.3, 0.2, 0.25);
  }
  evoShock() {
    this.tone('sfx', 'sawtooth', 90, 40, 0.4, 0.2);
    this.burst('sfx', 'lowpass', 800, 150, 0.4, 0.3, 0.4);
  }
  /** A movement push from an ability: a rising whoosh, bigger for the big ones. */
  evoBoost(big: boolean) {
    this.burst('sfx', 'bandpass', big ? 500 : 900, big ? 3200 : 2600, big ? 0.32 : 0.18, big ? 0.22 : 0.12);
    if (big) this.tone('sfx', 'triangle', 220, 660, 0.22, 0.1);
  }
  /** Kinetic Chain link: a short blip that climbs with the chain. */
  evoChain(n: number, milestone: boolean) {
    const f = 520 * Math.pow(2, Math.min(n, 20) / 14);
    this.tone('sfx', 'square', f, f * 1.02, 0.05, 0.05);
    if (milestone)
      [1, 1.5, 2].forEach((k, i) => this.tone('sfx', 'triangle', f * k, f * k, 0.16, 0.12, i * 0.05));
  }
  finish(medal: number) {
    const base = [523, 659, 784, 1047];
    base.forEach((f, i) => this.tone('ui', 'triangle', f, f, 0.5, 0.2, i * 0.1));
    if (medal >= 3) this.tone('ui', 'sine', 1568, 1568, 0.9, 0.16, 0.45);
    this.burst('ui', 'highpass', 3000, 9000, 0.9, 0.12, 0.5, 0.35);
  }
  medal(tier: number) {
    const f = [0, 392, 523, 659, 880][tier] ?? 523;
    this.tone('ui', 'triangle', f, f, 0.35, 0.22);
    this.tone('ui', 'sine', f * 1.5, f * 1.5, 0.5, 0.14, 0.08);
  }
  achievement() {
    [659, 880, 1319].forEach((f, i) => this.tone('ui', 'sine', f, f, 0.3, 0.16, i * 0.09));
  }
  uiHover() {
    this.tone('ui', 'sine', 1250, 1350, 0.035, 0.05);
  }
  uiClick() {
    this.tone('ui', 'triangle', 620, 930, 0.07, 0.14);
    this.burst('ui', 'highpass', 4000, 7000, 0.04, 0.05);
  }
  uiBack() {
    this.tone('ui', 'triangle', 620, 410, 0.08, 0.12);
  }

  // ----- enemies and the Keystone shard (enemy-view) ----------------------------------------
  // Enemy sounds are placed: `near` (0..1) is how close to the listener it happens and `pan`
  // (-1 left .. 1 right) where, so an attack from off screen is heard on its side.
  /** A destination on the sfx bus panned to one side (the bus itself when centred or unsupported). */
  private placed(pan: number): AudioNode | undefined {
    const ctx = this.ctx;
    if (!ctx || Math.abs(pan) < 0.06 || typeof ctx.createStereoPanner !== 'function') return undefined;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan)) * 0.85;
    p.connect(this.buses.sfx);
    return p;
  }
  /** An enemy's foot coming down. `weight` 0 light (a dry tick of stone) .. 1 heavy (a thud with grit). */
  enemyStep(weight: number, near: number, pan = 0) {
    const v = near * (0.05 + 0.2 * weight);
    if (v < 0.004) return;
    const d = this.placed(pan);
    this.burst(
      'sfx',
      'lowpass',
      (1500 - 900 * weight) * this.vary(0.15),
      180,
      0.05 + 0.09 * weight,
      v * 1.3,
      0.9,
      0,
      d,
    );
    this.tone(
      'sfx',
      'sine',
      (150 - 80 * weight) * this.vary(),
      45,
      0.06 + 0.12 * weight,
      v * (0.5 + weight),
      0,
      d,
    );
    if (weight < 0.5) this.tone('sfx', 'triangle', 2100 * this.vary(0.1), 1500, 0.03, v * 0.35, 0, d);
  }
  /** A statue waking: the stone cracks, crumbles, and a low note rises as its light comes on. */
  enemyWake(weight: number, near: number, pan = 0) {
    const v = near * (0.5 + 0.3 * weight);
    if (v < 0.004) return;
    const d = this.placed(pan);
    this.burst('sfx', 'highpass', 5200 * this.vary(0.1), 1800, 0.06, 0.34 * v, 1.2, 0, d);
    this.burst('sfx', 'bandpass', 1500 - 500 * weight, 280, 0.38 + 0.2 * weight, 0.36 * v, 0.9, 0.03, d);
    this.burst('sfx', 'highpass', 3600, 2400, 0.05, 0.16 * v, 1, 0.16, d);
    this.tone('sfx', 'sine', 62 - 14 * weight, 124 - 28 * weight, 0.55, 0.3 * v, 0.05, d);
    this.tone('sfx', 'triangle', 330 - 110 * weight, 660 - 220 * weight, 0.3, 0.07 * v, 0.28, d);
  }
  /** It has seen you: a short two-note bark, lower for the heavy ones. */
  enemyAlert(weight: number, near: number, pan = 0) {
    const v = near * 0.14;
    if (v < 0.004) return;
    const d = this.placed(pan);
    const f = 470 - 280 * weight;
    this.tone('sfx', 'square', f * this.vary(0.03), f * 0.98, 0.07, v, 0, d);
    this.tone('sfx', 'square', f * 1.34, f * 1.36, 0.11, v, 0.08, d);
  }
  /** The warning that an attack is being wound up: each attack has its own. */
  enemyTell(attack: string, near: number, pan = 0) {
    const v = Math.max(0.25, near);
    const d = this.placed(pan);
    // chapter 2 (maren): a Lancer painting its line; a Skimmer folding into its dive
    if (attack === 'shot' || attack === 'reshot') return this.lancerPaint(pan);
    if (attack === 'dive' || attack === 'redive') return this.skimmerDive(pan);
    switch (attack) {
      case 'lunge': // a blade drawn back: a rising hiss with a thin rising note in it
        this.burst('sfx', 'bandpass', 1700, 6400, 0.4, 0.2 * v, 3, 0, d);
        this.tone('sfx', 'triangle', 520, 1040, 0.38, 0.09 * v, 0, d);
        break;
      case 'sweep': // two quick scrapes
        this.burst('sfx', 'bandpass', 2200, 5200, 0.14, 0.17 * v, 3, 0, d);
        this.burst('sfx', 'bandpass', 2600, 6200, 0.18, 0.19 * v, 3, 0.16, d);
        this.tone('sfx', 'triangle', 660, 990, 0.3, 0.07 * v, 0, d);
        break;
      case 'bash': // stone and plate hauled back: a low rising groan over grinding grit
        this.tone('sfx', 'sawtooth', 68, 136, 0.5, 0.17 * v, 0, d);
        this.tone('sfx', 'sine', 51, 102, 0.5, 0.24 * v, 0, d);
        this.burst('sfx', 'lowpass', 380, 950, 0.48, 0.2 * v, 1.2, 0, d);
        break;
      case 'slam': // two deep pulses
        this.tone('sfx', 'sine', 58, 52, 0.16, 0.3 * v, 0, d);
        this.tone('sfx', 'sine', 78, 70, 0.26, 0.3 * v, 0.2, d);
        this.burst('sfx', 'lowpass', 300, 700, 0.4, 0.16 * v, 1, 0, d);
        break;
      default:
        this.tone('sfx', 'square', 300, 450, 0.3, 0.09 * v, 0, d);
        this.burst('sfx', 'bandpass', 900, 2600, 0.3, 0.12 * v, 1.5, 0, d);
    }
  }
  /** The attack let go. */
  enemyAttack(attack: string, near: number, pan = 0) {
    if (near < 0.02) return;
    const d = this.placed(pan);
    // chapter 2 (maren): the Lancer's shot cracks down its line
    if (attack === 'shot' || attack === 'reshot') return this.lancerShot(pan);
    if (attack === 'bash' || attack === 'slam') {
      this.tone('sfx', 'sine', 110, 40, 0.24, 0.42 * near, 0, d);
      this.burst('sfx', 'lowpass', 1300, 160, 0.22, 0.34 * near, 0.8, 0, d);
      this.tone('sfx', 'square', 392 * this.vary(0.03), 380, 0.16, 0.05 * near, 0.02, d);
    } else {
      this.burst('sfx', 'bandpass', 900, 5200, 0.2, 0.3 * near, 1.4, 0, d);
      this.tone('sfx', 'triangle', 1480 * this.vary(0.04), 1420, 0.22, 0.05 * near, 0.03, d);
    }
  }
  /** A blow reaching an enemy: by what, and whether its shield or armour took it. */
  enemyHit(by: string, blocked: boolean, near: number, pan = 0) {
    const v = Math.max(0.3, near);
    const d = this.placed(pan);
    if (blocked) {
      // plate: a hard clang that rings, nothing breaking
      this.tone('sfx', 'square', 830 * this.vary(0.04), 800, 0.2, 0.09 * v, 0, d);
      this.tone('sfx', 'triangle', 1245 * this.vary(0.04), 1215, 0.42, 0.08 * v, 0, d);
      this.burst('sfx', 'highpass', 5200, 2600, 0.07, 0.18 * v, 1, 0, d);
      this.tone('sfx', 'sine', 150, 90, 0.08, 0.16 * v, 0, d);
      return;
    }
    switch (by) {
      case 'fangs': // two quick bites
        this.burst('sfx', 'bandpass', 2600 * this.vary(0.1), 900, 0.07, 0.26 * v, 2, 0, d);
        this.burst('sfx', 'bandpass', 3000 * this.vary(0.1), 1000, 0.07, 0.24 * v, 2, 0.06, d);
        this.tone('sfx', 'sine', 170, 90, 0.1, 0.2 * v, 0, d);
        break;
      case 'caster': // a charge going to ground
        this.tone('sfx', 'sawtooth', 1500, 160, 0.14, 0.1 * v, 0, d);
        this.burst('sfx', 'bandpass', 5000, 900, 0.16, 0.24 * v, 1.2, 0, d);
        break;
      case 'breaker': // a hammer on stone
        this.tone('sfx', 'sine', 82, 34, 0.34, 0.46 * v, 0, d);
        this.burst('sfx', 'lowpass', 1600, 140, 0.34, 0.42 * v, 0.7, 0, d);
        this.burst('sfx', 'highpass', 3200, 1800, 0.07, 0.14 * v, 1, 0.05, d);
        break;
      case 'lash': // a whip crack
        this.burst('sfx', 'highpass', 7000, 2600, 0.06, 0.32 * v, 1, 0, d);
        this.tone('sfx', 'triangle', 980, 420, 0.1, 0.1 * v, 0.01, d);
        break;
      case 'gauntlets': // a fist with the air behind it
        this.tone('sfx', 'sine', 130, 48, 0.2, 0.4 * v, 0, d);
        this.burst('sfx', 'bandpass', 700, 2200, 0.12, 0.2 * v, 1, 0, d);
        break;
      case 'line': // a clean bright ring
        this.tone('sfx', 'sine', 1760, 1740, 0.3, 0.1 * v, 0, d);
        this.tone('sfx', 'triangle', 2640, 2600, 0.22, 0.06 * v, 0.02, d);
        this.burst('sfx', 'highpass', 6000, 3000, 0.08, 0.16 * v, 1, 0, d);
        break;
      case 'env':
      case 'body': // a dull knock
        this.tone('sfx', 'sine', 95, 45, 0.16, 0.3 * v, 0, d);
        this.burst('sfx', 'lowpass', 900, 180, 0.14, 0.26 * v, 0.8, 0, d);
        break;
      default: // the sword: steel biting stone, a chip flying
        this.burst('sfx', 'bandpass', 2100 * this.vary(0.1), 520, 0.13, 0.3 * v, 1.6, 0, d);
        this.tone('sfx', 'sine', 118 * this.vary(), 56, 0.18, 0.26 * v, 0, d);
        this.tone('sfx', 'triangle', 930 * this.vary(0.05), 900, 0.3, 0.045 * v, 0.02, d);
        this.burst('sfx', 'highpass', 3400, 1900, 0.06, 0.1 * v, 1, 0.05, d);
    }
  }
  /** A shield torn or beaten off: plate shearing, a falling ring, a thump as it lands. */
  guardBreak(near: number, pan = 0) {
    const v = Math.max(0.35, near);
    const d = this.placed(pan);
    this.tone('sfx', 'square', 320, 84, 0.34, 0.12 * v, 0, d);
    this.burst('sfx', 'bandpass', 2600, 380, 0.5, 0.4 * v, 1.1, 0, d);
    this.tone('sfx', 'triangle', 1760, 1320, 0.62, 0.08 * v, 0.03, d);
    this.tone('sfx', 'triangle', 2217, 1661, 0.5, 0.05 * v, 0.05, d);
    this.tone('sfx', 'sine', 78, 36, 0.3, 0.4 * v, 0.02, d);
  }
  /** An enemy breaking apart: stone giving way, chips, and its light running down and out. */
  enemyDefeat(weight: number, near: number, pan = 0) {
    const v = Math.max(0.3, near);
    const d = this.placed(pan);
    this.burst(
      'sfx',
      'lowpass',
      1700 - 500 * weight,
      120,
      0.42 + 0.3 * weight,
      (0.36 + 0.14 * weight) * v,
      0.8,
      0,
      d,
    );
    this.tone('sfx', 'sine', 96 - 38 * weight, 34, 0.36 + 0.24 * weight, (0.3 + 0.2 * weight) * v, 0, d);
    this.tone('sfx', 'triangle', 660 - 220 * weight, 110, 0.46, 0.09 * v, 0.02, d);
    this.burst('sfx', 'highpass', 3400, 1700, 0.09, 0.14 * v, 1, 0.07, d);
    this.burst('sfx', 'highpass', 3000, 1500, 0.08, 0.1 * v, 1, 0.19, d);
  }
  /** The runner takes a blow: a body thud and a short sour note. */
  runnerHit(heavy: boolean) {
    const k = heavy ? 1.25 : 1;
    this.tone('sfx', 'sine', 150, 46, 0.22 * k, 0.5);
    this.burst('sfx', 'lowpass', 1000, 150, 0.2 * k, 0.4, 0.8);
    this.tone('sfx', 'square', 233, 220, 0.14, 0.07);
    this.tone('sfx', 'square', 247, 233, 0.16, 0.06, 0.015);
    if (heavy) this.tone('sfx', 'sawtooth', 110, 55, 0.3, 0.1, 0.03);
  }
  /** A pip of Integrity coming back: a soft rising pair. */
  integrityPip() {
    this.tone('ui', 'sine', 587, 600, 0.16, 0.12);
    this.tone('ui', 'sine', 880, 895, 0.24, 0.12, 0.09);
    this.tone('ui', 'triangle', 1760, 1770, 0.2, 0.03, 0.1);
  }
  /**
   * A Keystone shard taken: the fold (air drawn in), then a glassy figure that climbs as the line
   * of light flies to the counter. Each chapter's shard has its own root note.
   */
  // ch1-polish: a defended target's sounds (1-8's junction core): struck, repaired, put back, lost.
  /** The core: `near` 0..1 by distance, `pan` -1..1; `left` 0..1 its health after the change. */
  coreSound(kind: 'hit' | 'repair' | 'restore' | 'lost', near = 1, pan = 0, left = 1) {
    const v = Math.max(0.3, near);
    const d = this.placed(pan);
    switch (kind) {
      case 'hit': // a clang on its casing and the hum inside it dipping (lower the less is left)
        this.burst('sfx', 'bandpass', 1900, 700, 0.18, 0.32 * v, 3, 0, d);
        this.tone('sfx', 'square', 300 + 260 * left, 170 + 160 * left, 0.22, 0.07 * v, 0, d);
        this.tone('sfx', 'sine', 120, 82, 0.34, 0.16 * v, 0.02, d);
        break;
      case 'repair': // coolant hissing in and the hum climbing back
        this.burst('sfx', 'highpass', 2600, 5200, 0.55, 0.1 * v, 0.8, 0, d);
        this.tone('sfx', 'sine', 330, 495, 0.5, 0.1 * v, 0.05, d);
        this.tone('sfx', 'triangle', 660, 990, 0.42, 0.05 * v, 0.12, d);
        break;
      case 'restore': // the wave starts over: a soft settle back to what it was
        this.tone('sfx', 'sine', 392, 440, 0.35, 0.07 * v, 0, d);
        break;
      case 'lost': // the hum dying under a deep thump
        this.tone('sfx', 'sawtooth', 220, 40, 1.1, 0.12 * v, 0, d);
        this.burst('sfx', 'lowpass', 900, 160, 0.8, 0.34 * v, 1, 0, d);
        this.tone('sfx', 'sine', 60, 30, 0.9, 0.3 * v, 0.03, d);
        break;
    }
  }
  // bosses: the Gatekeeper's and Sable's sounds (synthesised like everything here; no files).
  /** One of the bosses' sounds, `near` 0..1 by distance, `pan` -1..1. */
  bossSound(id: BossSound, near = 1, pan = 0) {
    const v = Math.max(0.25, near);
    const d = this.placed(pan);
    switch (id) {
      case 'gkWake': // stone grinding awake under a long, low horn of a note
        this.burst('sfx', 'lowpass', 220, 700, 2.6, 0.32 * v, 0.9, 0, d);
        this.tone('sfx', 'sawtooth', 41, 55, 2.8, 0.16 * v, 0.2, d);
        this.tone('sfx', 'sine', 55, 62, 3.0, 0.3 * v, 0.3, d);
        this.tone('sfx', 'triangle', 110, 123, 2.2, 0.06 * v, 1.0, d);
        break;
      case 'gkTellStomp': // a leg hauled up: a rising groan
        this.tone('sfx', 'sawtooth', 38, 70, 1.2, 0.18 * v, 0, d);
        this.burst('sfx', 'lowpass', 260, 900, 1.1, 0.22 * v, 1, 0, d);
        break;
      case 'gkTellSweep': // the arm drawn back across: a long scrape
        this.burst('sfx', 'bandpass', 380, 1600, 1.3, 0.24 * v, 1.6, 0, d);
        this.tone('sfx', 'triangle', 92, 140, 1.3, 0.08 * v, 0, d);
        break;
      case 'gkTellSlam': // raised high: two deep swells
        this.tone('sfx', 'sine', 46, 60, 0.7, 0.3 * v, 0, d);
        this.tone('sfx', 'sine', 52, 74, 0.8, 0.3 * v, 0.7, d);
        this.burst('sfx', 'lowpass', 300, 800, 1.4, 0.16 * v, 1, 0, d);
        break;
      case 'gkSweep': // the arm going through the air
        this.burst('sfx', 'bandpass', 600, 260, 0.9, 0.34 * v, 1.2, 0, d);
        break;
      case 'gkQuake': // a foot or a hand comes down: the terrace jumps
        this.tone('sfx', 'sine', 70, 28, 0.9, 0.62 * v, 0, d);
        this.burst('sfx', 'lowpass', 1400, 90, 0.8, 0.5 * v, 0.7, 0, d);
        this.burst('sfx', 'highpass', 2600, 1200, 0.25, 0.16 * v, 1, 0.03, d);
        break;
      case 'gkSeal': // a seal cut through: a cracked bell of a note and its light going out
        this.tone('sfx', 'triangle', 392, 196, 0.9, 0.16 * v, 0, d);
        this.tone('sfx', 'sine', 784, 392, 0.7, 0.08 * v, 0.02, d);
        this.burst('sfx', 'bandpass', 2400, 600, 0.4, 0.26 * v, 1.4, 0, d);
        break;
      case 'gkRoar': // a phase ends: it straightens and bellows
        this.tone('sfx', 'sawtooth', 50, 36, 2.4, 0.22 * v, 0, d);
        this.tone('sfx', 'square', 75, 52, 2.0, 0.06 * v, 0.1, d);
        this.burst('sfx', 'lowpass', 500, 160, 2.4, 0.3 * v, 0.8, 0, d);
        break;
      case 'gkBell': // a great bell hits the stone: the clang that staggers it
        [220, 277, 330, 440, 523].forEach((f, i) =>
          this.tone('sfx', 'triangle', f, f * 0.995, 3.2 - i * 0.4, (0.16 - i * 0.02) * v, 0, d),
        );
        this.tone('sfx', 'sine', 110, 108, 3.4, 0.24 * v, 0, d);
        this.burst('sfx', 'lowpass', 1800, 200, 0.5, 0.3 * v, 0.8, 0, d);
        break;
      case 'gkFall': // the crown cut: it rears back, stone giving way
        this.burst('sfx', 'lowpass', 900, 70, 2.6, 0.5 * v, 0.7, 0, d);
        this.tone('sfx', 'sine', 62, 30, 2.6, 0.5 * v, 0, d);
        break;
      case 'gkStall': // the Stall takes it: everything hangs on one chord, then nothing
        [196, 247, 294, 392].forEach((f) => this.tone('ui', 'sine', f, f, 2.4, 0.07, 0));
        this.tone('ui', 'triangle', 784, 770, 2.0, 0.025, 0.1);
        break;
      case 'sableTell': // her stance shifts: a blade drawn a hand's width, a thin bright note
        this.burst('sfx', 'highpass', 6200, 3200, 0.16, 0.18 * v, 1, 0, d);
        this.tone('sfx', 'sine', 1318, 1760, 0.3, 0.06 * v, 0, d);
        break;
      case 'sableCut': // the sabre goes through: a clean swish
        this.burst('sfx', 'bandpass', 3800 * this.vary(0.08), 1400, 0.16, 0.3 * v, 2.2, 0, d);
        break;
      case 'sableParry': // steel on steel, ringing
        this.tone('sfx', 'square', 1046 * this.vary(0.03), 1020, 0.16, 0.08 * v, 0, d);
        this.tone('sfx', 'triangle', 1568, 1540, 0.5, 0.08 * v, 0, d);
        this.burst('sfx', 'highpass', 6000, 3000, 0.08, 0.2 * v, 1, 0, d);
        break;
      case 'sableShift': // she shifts away: air drawn in, a violet chord
        this.burst('sfx', 'bandpass', 900, 7000, 0.4, 0.18 * v, 2, 0, d);
        [466, 587, 698].forEach((f, i) => this.tone('sfx', 'sine', f, f * 1.5, 0.5, 0.06 * v, i * 0.04, d));
        break;
      case 'sableDrop': // crates knocked down behind her
        this.burst('sfx', 'lowpass', 1200, 180, 0.5, 0.36 * v, 0.8, 0.35, d);
        this.tone('sfx', 'sine', 120, 50, 0.3, 0.3 * v, 0.4, d);
        break;
      case 'bridgeCut': // a plank's lashings cut
        this.burst('sfx', 'highpass', 4200, 1800, 0.12, 0.22 * v, 1, 0, d);
        this.burst('sfx', 'lowpass', 700, 160, 0.6, 0.3 * v, 0.8, 0.5, d);
        break;
    }
  }

  shardCollect(chapter = 1) {
    const root = [587, 587, 523, 494, 659, 784, 440][chapter] ?? 587;
    this.burst('ui', 'bandpass', 2400, 9000, 0.26, 0.1, 2.2);
    this.tone('ui', 'sine', root * 0.5, root, 0.24, 0.1);
    [1, 1.5, 2, 3].forEach((k, i) => {
      const t = 0.2 + i * 0.085;
      this.tone('ui', 'sine', root * k, root * k * 1.004, i === 3 ? 0.9 : 0.3, 0.13, t);
      this.tone('ui', 'triangle', root * k * 2, root * k * 2.01, i === 3 ? 0.6 : 0.16, 0.035, t);
    });
    this.burst('ui', 'highpass', 6000, 10000, 0.6, 0.045, 0.7, 0.46);
  }

  // ----- music ----------------------------------------------------------------------------
  playMusic(preset: string) {
    this.music?.play(preset);
  }
  stopMusic() {
    this.music?.stop();
  }

  /** The music takes on the character of the universe the player is in (same tune, new instrument). */
  setUniverse(id: string) {
    this.music?.setTone(UNI_TONE[id] ?? UNI_TONE.anime);
  }

  /** A transition front sweeping over the player: one short gesture per transition kind. */
  shift(kind: number) {
    switch (kind) {
      case 1: // tear: a ripping downward scrape
        this.burst('sfx', 'bandpass', 5200, 380, 0.5, 0.3, 2.5);
        this.tone('sfx', 'sawtooth', 220, 55, 0.45, 0.12);
        break;
      case 2: // glitch: a stutter of clicks
        for (let i = 0; i < 6; i++)
          this.tone('sfx', 'square', 180 + this.rnd() * 1600, 90, 0.04, 0.1, i * 0.045);
        this.burst('sfx', 'highpass', 6000, 2000, 0.3, 0.14, 1);
        break;
      case 3: // drain: everything exhales
        this.burst('sfx', 'lowpass', 2400, 160, 0.9, 0.26, 0.7);
        this.tone('sfx', 'sine', 330, 110, 0.9, 0.12);
        break;
      case 4: // wave: a swell passing through
        this.burst('sfx', 'bandpass', 300, 2600, 0.55, 0.24, 1.6);
        this.burst('sfx', 'bandpass', 2600, 300, 0.6, 0.18, 1.6, 0.3);
        break;
      case 5: // pixel: a falling run of chip notes
        [1568, 1175, 880, 659, 440].forEach((f, i) => this.tone('sfx', 'square', f, f, 0.07, 0.09, i * 0.05));
        break;
      case 6: // collapse: a low crumble, then a bright snap
        this.burst('sfx', 'lowpass', 500, 70, 0.7, 0.4, 0.8);
        this.tone('sfx', 'triangle', 660, 1320, 0.18, 0.14, 0.4);
        break;
      default: // portal: a rising whoosh with a glassy ring
        this.burst('sfx', 'bandpass', 400, 3600, 0.5, 0.26, 1.8);
        this.tone('sfx', 'sine', 440, 1320, 0.5, 0.1);
    }
  }
}

/** How each universe voices the music: pad wave, arpeggio wave, transposition, filter brightness. */
interface MusicTone {
  pad: OscillatorType | null;
  arp: OscillatorType;
  shift: number;
  bright: number;
}
const UNI_TONE: Record<string, MusicTone> = {
  anime: { pad: null, arp: 'triangle', shift: 0, bright: 1 },
  neon: { pad: 'sawtooth', arp: 'square', shift: -2, bright: 0.85 },
  comic: { pad: 'square', arp: 'square', shift: 2, bright: 1.25 },
  lowpoly: { pad: 'triangle', arp: 'sine', shift: 5, bright: 1.1 },
  psyche: { pad: 'sine', arp: 'sawtooth', shift: -3, bright: 1.4 },
  voxel: { pad: 'square', arp: 'square', shift: 7, bright: 1.5 },
  ink: { pad: 'sine', arp: 'sine', shift: -5, bright: 0.6 },
  painted: { pad: 'triangle', arp: 'triangle', shift: 3, bright: 0.95 },
  synth: { pad: 'sawtooth', arp: 'sawtooth', shift: 0, bright: 1.3 },
  corrupt: { pad: 'square', arp: 'sawtooth', shift: -1, bright: 0.75 },
};

/**
 * Generative music: a pad chord, a pulsing bass and an arpeggio stepped by a look-ahead scheduler.
 * `intensity` (0..1, from the player's speed) opens the filter and brings in the arp and hats,
 * so the track swells as the player builds momentum.
 */
const PRESETS: Record<
  string,
  { bpm: number; root: number; scale: number[]; chords: number[][]; wave: OscillatorType }
> = {
  menu: {
    bpm: 84,
    root: 50,
    scale: [0, 2, 3, 7, 9],
    chords: [
      [0, 7, 14],
      [-4, 3, 10],
      [-2, 5, 12],
      [-5, 2, 9],
    ],
    wave: 'triangle',
  },
  training: {
    bpm: 104,
    root: 48,
    scale: [0, 2, 4, 7, 9],
    chords: [
      [0, 7, 16],
      [-3, 4, 12],
      [5, 12, 16],
      [-5, 2, 11],
    ],
    wave: 'triangle',
  },
  awakening: {
    bpm: 112,
    root: 50,
    scale: [0, 2, 4, 7, 9, 11],
    chords: [
      [0, 7, 16],
      [5, 12, 21],
      [-3, 4, 12],
      [7, 14, 19],
    ],
    wave: 'triangle',
  },
  verticality: {
    bpm: 124,
    root: 45,
    scale: [0, 2, 3, 7, 8, 10],
    chords: [
      [0, 7, 15],
      [-4, 3, 12],
      [-2, 5, 14],
      [3, 10, 19],
    ],
    wave: 'sawtooth',
  },
  momentum: {
    bpm: 140,
    root: 43,
    scale: [0, 3, 5, 7, 10],
    chords: [
      [0, 7, 15],
      [-2, 5, 14],
      [3, 10, 17],
      [-4, 3, 10],
    ],
    wave: 'sawtooth',
  },
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class Music {
  private timer: ReturnType<typeof setInterval> | null = null;
  private preset = PRESETS.menu;
  private step = 0;
  private nextTime = 0;
  private intensity = 0;
  private out: GainNode;
  private filter: BiquadFilterNode;
  private name = '';
  private tone: MusicTone = UNI_TONE.anime;

  /** Takes effect from the next scheduled note, so the change lands on the beat. */
  setTone(t: MusicTone) {
    this.tone = t;
    this.setIntensity(this.intensity);
  }

  constructor(
    private ctx: AudioContext,
    dest: AudioNode,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 900;
    this.filter.Q.value = 0.7;
    this.filter.connect(this.out).connect(dest);
  }

  setIntensity(v: number) {
    this.intensity += (v - this.intensity) * 0.03;
    this.filter.frequency.setTargetAtTime(
      (700 + this.intensity * 5200) * this.tone.bright,
      this.ctx.currentTime,
      0.2,
    );
  }

  play(name: string) {
    if (name === this.name && this.timer) return;
    this.name = name;
    this.preset = PRESETS[name] ?? PRESETS.menu;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.out.gain.setTargetAtTime(0.55, this.ctx.currentTime, 0.6);
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 60);
  }

  stop() {
    this.name = '';
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private schedule() {
    const p = this.preset;
    const tone = this.tone;
    const root = p.root + tone.shift;
    const sixteenth = 60 / p.bpm / 4;
    // look-ahead scheduling keeps timing tight regardless of frame rate
    while (this.nextTime < this.ctx.currentTime + 0.2) {
      const t = this.nextTime;
      const s = this.step;
      const bar = Math.floor(s / 16);
      const chord = p.chords[bar % p.chords.length];
      const k = this.intensity;
      if (s % 16 === 0)
        for (const n of chord)
          this.voice(tone.pad ?? p.wave, mtof(root + 12 + n), t, sixteenth * 16, 0.05, 1.2);
      if (s % 4 === 0) this.voice('sine', mtof(root - 12 + chord[0]), t, sixteenth * 3, 0.16 + k * 0.1, 0.02);
      else if (s % 4 === 2 && k > 0.3)
        this.voice('sine', mtof(root - 12 + chord[0]), t, sixteenth * 1.5, 0.1 * k, 0.02);
      if (k > 0.12 || this.name === 'menu') {
        // arpeggio walks the scale against the chord
        const idx = (s * 3 + bar * 2) % (p.scale.length * 2);
        const oct = Math.floor(idx / p.scale.length);
        const note = root + 24 + chord[0] + p.scale[idx % p.scale.length] + oct * 12;
        if (s % 2 === 0 || k > 0.6)
          this.voice(
            tone.arp,
            mtof(note),
            t,
            sixteenth * 1.6,
            (0.035 + k * 0.05) * (tone.arp === 'triangle' || tone.arp === 'sine' ? 1 : 0.55),
            0.01,
          );
      }
      if (k > 0.45 && s % 2 === 1) this.hat(t, 0.02 + k * 0.03);
      if (k > 0.25 && s % 8 === 0) this.kick(t, 0.2 + k * 0.2);
      this.step++;
      this.nextTime += sixteenth;
    }
  }

  private voice(type: OscillatorType, freq: number, t: number, dur: number, vol: number, attack: number) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = (freq % 7) - 3;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.filter);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  private kick(t: number, vol: number) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + 0.25);
  }
  private hat(t: number, vol: number) {
    const o = this.ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 8200;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(f).connect(g).connect(this.out);
    o.start(t);
    o.stop(t + 0.05);
  }
}
