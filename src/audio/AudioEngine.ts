/**
 * Audio: everything is synthesised with the Web Audio API — no sample files, no licences.
 *
 * Bus layout:  voices → [sfx | ambience | music | ui] gains → master → compressor → output
 * The sfx bus also feeds a small synthesised room (a convolver), so moves sit in the place.
 * Continuous layers (wind, slide scrape, wall-run scrape) are driven every frame from the
 * player's speed and state; one-shots are short synthesised voices with pitch variation.
 */
import type { Settings } from '../settings/settings';
import { ChaseMix, homeChord, leadLine, warnLine, type ChaseInput, type ChaseLayers } from './chase';

type Bus = 'sfx' | 'ambience' | 'music' | 'ui';

export type SetPieceBeat =
  | 'towerCrack'
  | 'towerLand'
  | 'towerBreak'
  | 'trainHorn'
  | 'trainClack'
  | 'trainBrake'
  | 'slideDrop'
  | 'slideLaunch';

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: Record<Bus, GainNode>;
  private noise!: AudioBuffer;
  private wind?: { gain: GainNode; filter: BiquadFilterNode };
  private slide?: { gain: GainNode; filter: BiquadFilterNode };
  private wall?: { gain: GainNode; filter: BiquadFilterNode };
  /** Metal on metal while a rail is ground. */
  private grind?: { gain: GainNode; filter: BiquadFilterNode };
  /** The thin whistle over the wind at speed, wandering from ear to ear. */
  private whistle?: { gain: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode };
  /** Under a set piece: a train's wheels, a long slide's roar. */
  private rumble?: { gain: GainNode; filter: BiquadFilterNode };
  /** The Fade behind the runner: a low growl that opens up as it closes in. */
  private fade?: { gain: GainNode; filter: BiquadFilterNode };
  private step: StepVoice = STEPS.anime;
  private stepSide = 1;
  private pad?: { gain: GainNode; oscs: OscillatorNode[]; filter: BiquadFilterNode };
  private music?: Music;
  private settings: Settings | null = null;
  private seed = 7;
  private muted = false;

  /**
   * Started from a gamepad: some browsers do not count its buttons as a user gesture and hold the sound
   * until a key or the mouse is used. Single sounds are dropped meanwhile, not saved up to go off together.
   */
  get held() {
    return this.fromPad && this.ctx?.state === 'suspended';
  }
  fromPad = false;

  /** Must be called from a user gesture (the "click to start" gate). `early`: a context one has started already. */
  init(early: AudioContext | null = null) {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC: typeof AudioContext | undefined = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = early ?? new AC({ latencyHint: 'interactive' });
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
    this.grind = this.loop('sfx', 'bandpass', 2600, 6);
    this.rumble = this.loop('sfx', 'lowpass', 160, 1.2);
    this.whistle = this.buildWhistle();
    this.fade = this.buildFade();
    this.buildRoom();
    this.music = new Music(ctx, this.buses.music, this.noise);
    if (this.settings) this.applySettings(this.settings);
  }

  /** A short, soft stereo tail on the sfx bus: noise dying away, darker the longer it lasts. */
  private buildRoom() {
    const ctx = this.ctx!;
    const n = Math.floor(ctx.sampleRate * 1.3);
    const ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        low += (this.rnd() * 2 - 1 - low) * (0.55 - 0.45 * k);
        d[i] = low * Math.pow(1 - k, 3.2);
      }
    }
    const room = ctx.createConvolver();
    room.buffer = ir;
    const send = ctx.createGain();
    send.gain.value = 0.2;
    this.buses.sfx.connect(send).connect(room).connect(this.master);
  }

  private buildWhistle() {
    const w = this.loop('ambience', 'bandpass', 2600, 7);
    const pan = this.ctx!.createStereoPanner();
    w.gain.disconnect();
    w.gain.connect(pan).connect(this.buses.ambience);
    return { ...w, pan };
  }

  private buildFade() {
    const ctx = this.ctx!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 90;
    filter.Q.value = 2;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    filter.connect(gain).connect(this.buses.sfx);
    // two saws a hair apart (they beat slowly) over a bed of rumble
    for (const f of [41.2, 41.9, 61.7]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = 0.3;
      o.connect(g).connect(filter);
      o.start();
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = 0.35;
    src.connect(filter);
    src.start();
    return { gain, filter };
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
    if (this.whistle) {
      const h = Math.min(1, Math.max(0, (speed - 12) / 16)) * (airborne ? 1 : 0.6);
      this.whistle.gain.gain.setTargetAtTime(h * h * 0.3, t, 0.12);
      this.whistle.filter.frequency.setTargetAtTime(1900 + h * 1500 + Math.sin(t * 1.3) * 260, t, 0.15);
      this.whistle.pan.pan.setTargetAtTime(Math.sin(t * 0.8) * 0.6, t, 0.2);
    }
    this.music?.setIntensity(intensity);
  }

  /** Sliding along a rail at `speed` m/s (0: not on one). Every frame. */
  grinding(speed: number) {
    if (!this.ctx || !this.grind) return;
    const t = this.ctx.currentTime;
    const k = Math.min(1, speed / 20);
    this.grind.gain.gain.setTargetAtTime(speed > 0 ? 0.35 + k * 0.4 : 0, t, speed > 0 ? 0.03 : 0.05);
    if (speed > 0)
      this.grind.filter.frequency.setTargetAtTime(1700 + k * 1500 + Math.sin(t * 5) * 140, t, 0.06);
  }

  /** A set piece's roar underfoot, 0 (none) .. 1; `pitch` opens it up. Every frame of a run. */
  setPieceRoar(k: number, pitch: number) {
    if (!this.ctx || !this.rumble) return;
    const t = this.ctx.currentTime;
    this.rumble.gain.gain.setTargetAtTime(k * 0.85, t, 0.12);
    this.rumble.filter.frequency.setTargetAtTime(90 + pitch * 420, t, 0.15);
  }

  /** How close the Fade is: 0 (far, or none) .. 1 (at the runner's back). Every frame of a run. */
  fadeNear(k: number) {
    if (!this.ctx || !this.fade) return;
    const t = this.ctx.currentTime;
    this.fade.gain.gain.setTargetAtTime(k * k * 0.4, t, 0.25);
    this.fade.filter.frequency.setTargetAtTime(80 + k * k * 420, t, 0.25);
  }

  silenceLoops() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.whistle?.gain.gain.setTargetAtTime(0, t, 0.1);
    this.fade?.gain.gain.setTargetAtTime(0, t, 0.15);
    this.wind?.gain.gain.setTargetAtTime(0.02, t, 0.1);
    this.slide?.gain.gain.setTargetAtTime(0, t, 0.05);
    this.grind?.gain.gain.setTargetAtTime(0, t, 0.05);
    this.wall?.gain.gain.setTargetAtTime(0, t, 0.05);
    this.rumble?.gain.gain.setTargetAtTime(0, t, 0.1);
  }

  // ----- voice helpers --------------------------------------------------------------------
  /** Where a voice goes: straight to its bus, or through a pan (-1 left .. 1 right). */
  private out(bus: Bus, pan: number): AudioNode {
    if (!pan) return this.buses[bus];
    const p = this.ctx!.createStereoPanner();
    p.pan.value = pan;
    p.connect(this.buses[bus]);
    return p;
  }

  private tone(
    bus: Bus,
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    delay = 0,
    pan = 0,
  ) {
    const ctx = this.ctx;
    if (!ctx || vol <= 0.001 || this.held) return; // (too quiet to hear, and a ramp cannot start from 0)
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out(bus, pan));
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
    pan = 0,
  ) {
    const ctx = this.ctx;
    if (!ctx || vol <= 0.001 || this.held) return; // (too quiet to hear, and a ramp cannot start from 0)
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
    src.connect(f).connect(g).connect(this.out(bus, pan));
    src.start(t, this.rnd() * 1.5);
    src.stop(t + dur + 0.02);
  }

  private vary(amount = 0.08) {
    return 1 + (this.rnd() * 2 - 1) * amount;
  }

  // ----- one-shots ------------------------------------------------------------------------
  /**
   * A footfall, left and right in turn: the weight, the scuff of the sole and, a moment later, the
   * push off the toes. What the ground is made of follows the universe (see STEPS).
   * `side`: the wall being run on (all the steps come from there), 0 on the ground.
   */
  footstep(speed: number, wall: boolean, side = 0) {
    const k = Math.min(1, speed / 14);
    const v = 0.1 + k * 0.16;
    const s = this.step;
    this.stepSide = -this.stepSide;
    const pan = wall ? side * 0.45 : this.stepSide * 0.16;
    if (wall) {
      this.burst('sfx', 'bandpass', 1900 * this.vary(0.15), 900, 0.07, v * 1.1, 2.2, 0, pan);
      this.tone('sfx', 'triangle', 240 * this.vary(), 150, 0.06, v * 0.5, 0, pan);
    } else {
      this.burst('sfx', 'lowpass', s.scuff * this.vary(0.2), 200, 0.08, v * 1.4, 0.8, 0, pan);
      this.tone('sfx', 'sine', 110 * this.vary(), 55, 0.08, v * 0.9, 0, pan);
      this.burst('sfx', 'highpass', 3200, 5200, 0.03, v * 0.22 * k, 0.7, 0.05, pan);
    }
    if (s.ring)
      this.tone('sfx', s.wave, s.ring * this.vary(0.05), s.ring * 0.97, s.tail, v * s.level, 0, pan);
  }
  jump() {
    this.tone('sfx', 'sine', 190 * this.vary(), 330, 0.13, 0.22);
    this.burst('sfx', 'bandpass', 700, 1700, 0.12, 0.16, 0.9);
    this.burst('sfx', 'highpass', 1800, 3600, 0.05, 0.08); // the sole leaving the ground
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
    // the air closing behind it, one ear then the other
    this.burst('sfx', 'bandpass', 3600, 700, 0.3, 0.16, 1.2, 0.1, -0.5);
    this.burst('sfx', 'bandpass', 3000, 600, 0.34, 0.14, 1.2, 0.15, 0.5);
  }
  /** A timed landing roll: cloth and shoulder over the ground, then the push out of it. */
  roll() {
    this.burst('sfx', 'lowpass', 1500, 240, 0.24, 0.42, 0.8);
    this.tone('sfx', 'sine', 130, 58, 0.2, 0.3);
    this.burst('sfx', 'bandpass', 700, 3200, 0.24, 0.26, 1, 0.13);
    this.tone('sfx', 'triangle', 330, 660, 0.16, 0.12, 0.15);
  }
  /** Pulling back in the air: the wind catches the runner's coat. */
  airBrake() {
    this.burst('sfx', 'bandpass', 1500, 420, 0.28, 0.5, 0.8);
    for (let i = 0; i < 3; i++)
      this.burst('sfx', 'lowpass', 900 * this.vary(0.2), 300, 0.05, 0.12, 0.8, 0.03 + i * 0.055);
  }
  /** Something lethal went by close: a whip of air past one ear. */
  nearMiss(pan: number) {
    this.burst('sfx', 'bandpass', 900, 4200, 0.12, 0.6, 1.6, 0, pan);
    this.burst('sfx', 'bandpass', 4200, 500, 0.26, 0.5, 1.4, 0.09, pan * 0.4);
  }
  /** Style points: a soft tick that climbs a fourth at a time with the multiplier (1..5). */
  styleTick(mult: number) {
    const f = 587 * Math.pow(2, ((mult - 1) * 2) / 7);
    this.tone('ui', 'sine', f, f * 1.01, 0.07, 0.035);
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
    // from a height: a deeper thump, and grit settling to either side
    if (k > 0.5) {
      this.tone('sfx', 'sine', 62, 30, 0.34, k * 0.4, 0.02);
      this.burst('sfx', 'highpass', 2600, 4200, 0.2, k * 0.1, 0.6, 0.08, -0.5);
      this.burst('sfx', 'highpass', 2200, 3800, 0.24, k * 0.1, 0.6, 0.12, 0.5);
    }
  }
  slideStart() {
    this.burst('sfx', 'bandpass', 2400, 900, 0.22, 0.3, 1.4);
    this.tone('sfx', 'sine', 150, 62, 0.16, 0.24);
  }
  wallStart(side = 0) {
    const pan = side * 0.45;
    this.burst('sfx', 'bandpass', 1500, 2600, 0.12, 0.26, 2, 0, pan);
    this.tone('sfx', 'triangle', 300, 380, 0.1, 0.12, 0, pan);
    this.tone('sfx', 'sine', 170, 90, 0.09, 0.22, 0, pan); // the palm landing
  }
  wallJump(side = 0) {
    this.tone('sfx', 'square', 210 * this.vary(), 420, 0.1, 0.1, 0, side * 0.4);
    this.burst('sfx', 'bandpass', 900, 2600, 0.14, 0.3, 1.2, 0, side * 0.4);
    this.burst('sfx', 'bandpass', 700, 2200, 0.2, 0.14, 1, 0.06, -side * 0.3);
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
  /** A bounce pad: the plate giving, then the spring throwing you up. */
  bounce() {
    this.tone('sfx', 'sine', 140 * this.vary(0.04), 62, 0.12, 0.4);
    this.tone('sfx', 'triangle', 220 * this.vary(0.04), 880, 0.3, 0.26, 0.04);
    this.burst('sfx', 'bandpass', 500, 2600, 0.32, 0.2, 0.9, 0.05);
  }
  /** Feet meeting a rail: a bright knock that rings on under the grind. */
  grindOn() {
    this.burst('sfx', 'highpass', 2400, 4800, 0.07, 0.3);
    this.tone('sfx', 'triangle', 1180 * this.vary(0.04), 1120, 0.35, 0.12);
    this.tone('sfx', 'sine', 170, 80, 0.12, 0.35);
  }
  /** Hands closing on a bar, and the ropes taking the weight. */
  barCatch() {
    this.burst('sfx', 'bandpass', 1500, 700, 0.06, 0.4, 1.4);
    this.tone('sfx', 'triangle', 620 * this.vary(0.05), 580, 0.22, 0.14);
    this.tone('sfx', 'sawtooth', 120, 92, 0.24, 0.05, 0.05);
  }
  /** Letting go at the top of a swing: the air opening up ahead. */
  barRelease() {
    this.burst('sfx', 'bandpass', 420, 3400, 0.34, 0.42, 0.8);
    this.tone('sfx', 'sine', 300 * this.vary(0.04), 720, 0.22, 0.18);
  }
  death() {
    this.tone('sfx', 'sawtooth', 300, 40, 0.35, 0.22);
    this.burst('sfx', 'lowpass', 3000, 100, 0.35, 0.4);
  }
  /** The Fade is about to surge: the ground hums up under a rising wind. As long as the warning. */
  fadeSurge() {
    this.music?.duck(0.6, 1.5);
    this.tone('sfx', 'sawtooth', 48, 128, 1.6, 0.3);
    this.tone('sfx', 'sawtooth', 48.9, 131, 1.6, 0.24);
    this.burst('sfx', 'bandpass', 220, 1500, 1.6, 0.42, 1.4);
    [0, 0.45, 0.85, 1.2].forEach((t) => this.tone('sfx', 'triangle', 233, 220, 0.22, 0.2, t));
  }
  /** It lunges: a heavy drop and the tear of everything it takes. */
  fadeLunge() {
    this.music?.duck(0.6, 0.6);
    this.tone('sfx', 'sine', 120, 26, 0.8, 0.6);
    this.burst('sfx', 'lowpass', 3000, 140, 0.9, 0.6, 0.7);
    this.burst('sfx', 'bandpass', 2600, 420, 0.5, 0.3, 1.2, 0.08, -0.6);
    this.burst('sfx', 'bandpass', 2200, 380, 0.6, 0.3, 1.2, 0.16, 0.6);
  }
  /** Taken by the Fade: everything is pulled down and out. */
  caught() {
    this.tone('sfx', 'sawtooth', 160, 28, 0.9, 0.26);
    this.burst('sfx', 'lowpass', 2600, 60, 0.9, 0.5, 0.8);
    this.burst('sfx', 'bandpass', 300, 1800, 0.4, 0.16, 2);
  }
  /** Through a gate: a rush that opens, and a chord that climbs with the sector number. */
  gate(sector: number) {
    this.burst('sfx', 'bandpass', 300, 4200, 0.6, 0.34, 1.1);
    this.tone('sfx', 'sine', 80, 40, 0.5, 0.36);
    const root = 392 * Math.pow(2, [0, 2, 4, 7, 9][(sector - 1) % 5] / 12);
    [1, 1.25, 1.5, 2].forEach((k, i) =>
      this.tone('ui', 'triangle', root * k, root * k, 0.55, 0.13, i * 0.07, (i - 1.5) * 0.3),
    );
  }
  /** A clean sector gave a life back. */
  lifeBack() {
    [659, 988, 1319].forEach((f, i) => this.tone('ui', 'sine', f, f, 0.34, 0.15, 0.1 + i * 0.1));
  }
  respawn() {
    this.tone('sfx', 'sine', 300, 600, 0.12, 0.14);
  }
  /** Telegraph: terrain about to move / collapse. */
  warn() {
    this.music?.duck(0.7, 0.4);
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
  /** A crumbling floor cracks underfoot: a dry, short snap (quiet: there is one every few metres). */
  crack() {
    this.burst('sfx', 'bandpass', 1900 * this.vary(0.2), 700, 0.07, 0.15, 2.2);
    this.burst('sfx', 'bandpass', 1300 * this.vary(0.2), 500, 0.05, 0.1, 2.5, 0.05);
  }
  /** A piece of it falls away behind: stone giving, then the drop (0..1: how near). */
  crumble(near: number) {
    const k = 0.25 + 0.75 * Math.max(0, Math.min(1, near));
    this.burst('sfx', 'lowpass', 620 * this.vary(0.15), 90, 0.55, 0.34 * k, 0.7);
    this.tone('sfx', 'sine', 74 * this.vary(0.1), 30, 0.5, 0.3 * k);
    for (let i = 0; i < 3; i++)
      this.burst('sfx', 'bandpass', 900 * this.vary(0.4), 320, 0.06, 0.1 * k, 2, 0.12 + i * 0.09);
  }
  /** A sector's twist is announced: low gravity lifts, night settles, a crumbling floor groans. */
  twist(id: 'lowGravity' | 'night' | 'crumble') {
    if (id === 'lowGravity') {
      this.tone('sfx', 'sine', 130, 520, 1.1, 0.2);
      this.tone('sfx', 'triangle', 196, 784, 1.2, 0.09, 0.1);
    } else if (id === 'night') {
      this.tone('sfx', 'sine', 330, 110, 1.4, 0.18);
      this.tone('sfx', 'triangle', 247, 82, 1.6, 0.09, 0.12);
    } else {
      this.tone('sfx', 'sawtooth', 58, 40, 1.0, 0.16);
      this.burst('sfx', 'lowpass', 500, 90, 1.1, 0.35, 0.7);
    }
  }
  /** An endless run's set pieces: each beat of each has one big sound. */
  setPiece(beat: SetPieceBeat) {
    const v = (n = 0.06) => this.vary(n);
    switch (beat) {
      case 'towerCrack': // stone giving way, then the whole of it leaning
        for (let i = 0; i < 4; i++)
          this.burst('sfx', 'bandpass', 1700 * v(0.4), 380, 0.12, 0.34 - i * 0.05, 1.6, i * 0.11);
        this.tone('sfx', 'sawtooth', 62, 34, 2.6, 0.2, 0.15);
        this.tone('sfx', 'triangle', 176, 58, 2.4, 0.12, 0.3);
        this.burst('sfx', 'lowpass', 140, 900, 2.5, 0.34, 0.8, 0.2);
        break;
      case 'towerLand':
        this.music?.duck(0.45, 0.9);
        this.tone('sfx', 'sine', 92, 22, 1.5, 0.85);
        this.tone('sfx', 'triangle', 48, 26, 1.1, 0.4, 0.03);
        this.burst('sfx', 'lowpass', 2400, 70, 1.5, 0.75, 0.6);
        for (let i = 0; i < 6; i++)
          this.burst('sfx', 'bandpass', 1300 * v(0.6), 260, 0.1, 0.16, 1.8, 0.25 + i * 0.13);
        break;
      case 'towerBreak':
        this.burst('sfx', 'lowpass', 900 * v(0.2), 80, 0.8, 0.42, 0.7);
        this.tone('sfx', 'sine', 80 * v(0.1), 28, 0.7, 0.36);
        break;
      case 'trainHorn': // two chords, the second held
        for (const [at, len] of [
          [0, 0.32],
          [0.42, 1.2],
        ])
          for (const f of [233, 277, 349, 415]) {
            this.tone('sfx', 'sawtooth', f, f * 0.985, len, 0.075, at);
            this.tone('sfx', 'square', f / 2, (f / 2) * 0.985, len, 0.04, at);
          }
        this.burst('sfx', 'lowpass', 90, 700, 1.7, 0.4, 0.8);
        break;
      case 'trainClack': // both axles over a joint
        for (const at of [0, 0.075]) {
          this.tone('sfx', 'sine', 118 * v(), 52, 0.07, 0.3, at);
          this.burst('sfx', 'bandpass', 1500 * v(), 620, 0.04, 0.16, 2, at);
        }
        break;
      case 'trainBrake':
        this.tone('sfx', 'sawtooth', 2350, 1500, 1.7, 0.03);
        this.tone('sfx', 'triangle', 1980, 1240, 1.8, 0.07, 0.05);
        this.burst('sfx', 'bandpass', 3400, 900, 1.8, 0.2, 3);
        break;
      case 'slideDrop':
        this.tone('sfx', 'sine', 260, 46, 1.3, 0.5);
        this.tone('sfx', 'triangle', 390, 70, 1.2, 0.12, 0.04);
        this.burst('sfx', 'bandpass', 2200, 300, 1.5, 0.45, 0.8);
        break;
      case 'slideLaunch':
        this.music?.duck(0.6, 0.6);
        this.tone('sfx', 'sine', 60, 240, 0.7, 0.5);
        this.tone('sfx', 'sawtooth', 110, 660, 0.9, 0.09, 0.02);
        this.burst('sfx', 'bandpass', 500, 3800, 1.2, 0.5, 0.8);
        break;
    }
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

  // ----- music ----------------------------------------------------------------------------
  playMusic(preset: string) {
    this.music?.play(preset);
  }
  stopMusic() {
    this.music?.stop();
  }

  /**
   * The music follows the chase: every frame of an endless run ('rest' while nobody is running).
   * null when no run is up: the music is then as it always was.
   */
  setChase(c: ChaseInput | null) {
    this.music?.setChase(c);
  }

  /** The music takes on the character of the universe the player is in (same tune, new instrument). */
  setUniverse(id: string) {
    this.music?.setTone(UNI_TONE[id] ?? UNI_TONE.anime);
    this.step = STEPS[id] ?? STEPS.anime;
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

/** What the ground sounds like: how bright the scuff is, and the note it rings with (0: none). */
interface StepVoice {
  scuff: number;
  ring: number;
  wave: OscillatorType;
  tail: number;
  level: number;
}
const STEPS: Record<string, StepVoice> = {
  anime: { scuff: 900, ring: 0, wave: 'sine', tail: 0, level: 0 },
  neon: { scuff: 1500, ring: 620, wave: 'triangle', tail: 0.12, level: 0.22 }, // metal deck
  comic: { scuff: 1100, ring: 190, wave: 'triangle', tail: 0.05, level: 0.5 }, // board
  lowpoly: { scuff: 700, ring: 0, wave: 'sine', tail: 0, level: 0 }, // turf
  psyche: { scuff: 800, ring: 440, wave: 'sine', tail: 0.14, level: 0.3 }, // glassy
  voxel: { scuff: 1000, ring: 150, wave: 'square', tail: 0.03, level: 0.3 }, // blocks
  ink: { scuff: 600, ring: 0, wave: 'sine', tail: 0, level: 0 }, // paper
  painted: { scuff: 750, ring: 0, wave: 'sine', tail: 0, level: 0 },
  synth: { scuff: 1400, ring: 520, wave: 'triangle', tail: 0.1, level: 0.2 },
  corrupt: { scuff: 1700, ring: 330, wave: 'sawtooth', tail: 0.04, level: 0.14 },
};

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
/** The most voices the chase layers may have sounding or scheduled at once, over the base. */
const MAX_VOICES = 32;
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
  /** Everything but the surge: turned down for a moment under the Fade's own sounds. */
  private bed: GainNode;
  // the chase (see chase.ts): what is playing, and a gain for each layer
  private chase: ChaseMix | null = null;
  private mix: ChaseLayers | null = null;
  private layers: Record<'arp' | 'drums' | 'tension' | 'surge', GainNode>;
  private levels = { arp: 0, drums: 0, tension: 0, surge: 0 };
  /** When each chase voice ends: never more than MAX_VOICES at once. */
  private ends: number[] = [];

  /** Takes effect from the next scheduled note, so the change lands on the beat. */
  setTone(t: MusicTone) {
    this.tone = t;
    this.setIntensity(this.intensity);
  }

  constructor(
    private ctx: AudioContext,
    dest: AudioNode,
    private noise: AudioBuffer,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 900;
    this.filter.Q.value = 0.7;
    this.bed = ctx.createGain();
    this.filter.connect(this.bed).connect(this.out).connect(dest);
    const layer = (to: AudioNode) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(to);
      return g;
    };
    // the Fade's growl owns the bottom, so the tension sits above it; the surge has its own way out
    const over = ctx.createBiquadFilter();
    over.type = 'highpass';
    over.frequency.value = 130;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 900;
    over.connect(soft).connect(this.bed);
    const edge = ctx.createBiquadFilter();
    edge.type = 'lowpass';
    edge.frequency.value = 2600;
    edge.connect(this.out);
    this.layers = {
      arp: layer(this.filter),
      drums: layer(this.bed),
      tension: layer(over),
      surge: layer(edge),
    };
    // a gain with nothing coming in freezes halfway through a fade: silence keeps them all moving
    const still = ctx.createConstantSource();
    still.offset.value = 0;
    for (const g of Object.values(this.layers)) still.connect(g);
    still.start();
  }

  setChase(c: ChaseInput | null) {
    if (!c) this.chase = null;
    else (this.chase ??= new ChaseMix()).feed(c);
  }

  /** Make room for a sound that matters (only during a chase: elsewhere the mix is as it was). */
  duck(to: number, seconds: number) {
    if (!this.mix) return;
    const g = this.bed.gain,
      t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, 0.04);
    g.setTargetAtTime(1, t + seconds, 0.25);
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
    // a timer that was held up (a hidden tab) drops the notes it missed, not plays them all at once
    const late = Math.ceil((this.ctx.currentTime - 0.1 - this.nextTime) / sixteenth);
    if (late > 0) {
      this.step += late;
      this.nextTime += late * sixteenth;
    }
    // look-ahead scheduling keeps timing tight regardless of frame rate
    while (this.nextTime < this.ctx.currentTime + 0.2) {
      const t = this.nextTime;
      if (this.step % 4 === 0) this.onBeat(t);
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
      if (this.mix) this.playChase(this.mix, t, s, chord[0], sixteenth);
      else if (k > 0.12 || this.name === 'menu') {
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
      if (!this.mix && k > 0.45 && s % 2 === 1) this.hat(t, 0.02 + k * 0.03);
      if (!this.mix && k > 0.25 && s % 8 === 0) this.kick(t, 0.2 + k * 0.2);
      this.step++;
      this.nextTime += sixteenth;
    }
  }

  /** On each beat: what the chase asks for from here on, every layer eased to its new level. */
  private onBeat(t: number) {
    const was = this.mix;
    this.mix = this.chase?.beat((this.step / 4) % 4) ?? null;
    const m = this.mix;
    // the release comes home: the tune starts over from its key chord, on a new bar
    if (m?.part === 'home' && was?.part !== 'home') this.step = 0;
    this.level('arp', m?.arp ?? 0, t, 0.25);
    this.level('drums', m?.drums ?? 0, t, m && m.drums > this.levels.drums ? 0.05 : 0.15);
    this.level('tension', m?.tension ?? 0, t, 0.5);
    this.level('surge', m?.part ? 1 : 0, t, m?.part ? 0.03 : 0.3);
  }
  private level(id: keyof Music['levels'], v: number, t: number, ease: number) {
    if (Math.abs(v - this.levels[id]) < 0.02 && (v > 0 || this.levels[id] === 0)) return;
    this.levels[id] = v;
    this.layers[id].gain.setTargetAtTime(v, t, ease);
  }

  /** One sixteenth of the chase's layers, over the bar's chord (`over`: its lowest note). */
  private playChase(m: ChaseLayers, t: number, s: number, over: number, sixteenth: number) {
    const { arp, drums, tension, surge } = this.layers;
    const { scale, wave } = this.preset;
    const tone = this.tone;
    const root = this.preset.root + tone.shift;
    // buzzy waves carry further than soft ones at the same gain
    const even = (w: OscillatorType) => (w === 'triangle' || w === 'sine' ? 1 : 0.5);
    const beat = Math.floor(s / 4) % 4,
      q = s % 4;

    if (m.arp > 0 && (q % 2 === 0 || m.arp > 0.65)) {
      const idx = (s * 3 + Math.floor(s / 16) * 2) % (scale.length * 2);
      const note = root + 24 + over + scale[idx % scale.length] + (idx >= scale.length ? 12 : 0);
      this.voice(tone.arp, mtof(note), t, sixteenth * 1.6, 0.085 * even(tone.arp), 0.01, arp);
    }
    if (m.drums > 0) {
      if (q === 0) this.kick(t, 0.42, drums);
      if (q === 0 && beat % 2 === 1 && m.drums > 0.4) this.snare(t, 0.2, drums);
      if (q === 2 || (q % 2 === 1 && m.drums > 0.75)) this.hat(t, q === 2 ? 0.045 : 0.025, drums);
    }
    if (m.tension > 0 && q % 2 === 0) {
      // the key note, pulsing, with the scale's next note leaning on it
      const w = tone.pad ?? wave;
      this.voice(w, mtof(root), t, sixteenth * 1.9, 0.16 * even(w), 0.02, tension);
      if (m.tension > 0.45)
        this.voice(w, mtof(root + scale[1]), t, sixteenth * 1.9, 0.12 * even(w), 0.02, tension);
    }
    const stab = (notes: number[], dur: number, vol: number) => {
      for (const n of notes) this.voice('sawtooth', mtof(root + n), t, sixteenth * dur, vol, 0.008, surge);
    };
    switch (m.part) {
      case 'warn': // a climb, twice as fast from its second beat
        if (q % 2 === 0 || m.beats > 0) {
          const n = 12 + warnLine(scale, m.beats * 2 + (q >> 1));
          this.voice(
            'square',
            mtof(root + n),
            t,
            sixteenth * 1.4,
            0.13 + 0.02 * Math.min(3, m.beats),
            0.01,
            surge,
          );
        }
        break;
      case 'lunge': // the weight of it: toms on every eighth, a bare fifth on every beat
        if (q % 2 === 0) this.kick(t, q === 0 ? 0.4 : 0.28, surge, 190, 62, 0.26);
        if (q === 0) stab([0, 7, 12], 3.4, 0.1);
        break;
      case 'hunt': // running for it: a sixteenth-note bass, and stabs that push across the beat
        this.voice('sawtooth', mtof(root + [0, 0, 12, 0][q]), t, sixteenth * 1.1, 0.2, 0.006, surge);
        if ([0, 6, 12].includes(s % 16)) stab([over + 12, over + 19], 2.4, 0.11);
        break;
      case 'lead':
        if (q % 2 === 0) {
          const n = 12 + leadLine(scale)[Math.min(3, m.beats * 2 + (q >> 1))];
          this.voice('triangle', mtof(root + n), t, sixteenth * 3, 0.15, 0.01, surge);
        }
        break;
      case 'home': // the key chord, opened from the bottom up and left to ring
        if (m.beats === 0) {
          const n = homeChord(scale)[q];
          this.voice('triangle', mtof(root + 12 + n), t, sixteenth * (14 - q), 0.15, 0.015, surge);
        }
        break;
    }
  }

  /** Room for one more chase voice? (The base always plays.) */
  private room(to: AudioNode, end: number): boolean {
    if (to === this.filter || to === this.bed) return true;
    const now = this.ctx.currentTime;
    this.ends = this.ends.filter((e) => e > now);
    if (this.ends.length >= MAX_VOICES) return false;
    this.ends.push(end);
    return true;
  }
  /** Start a voice, and take it apart once it has ended. */
  private run(src: AudioScheduledSourceNode, t: number, end: number, ...rest: AudioNode[]) {
    src.onended = () => [src, ...rest].forEach((n) => n.disconnect());
    src.start(t);
    src.stop(end);
  }

  private voice(
    type: OscillatorType,
    freq: number,
    t: number,
    dur: number,
    vol: number,
    attack: number,
    to: AudioNode = this.filter,
  ) {
    if (vol <= 0.001 || !this.room(to, t + dur)) return;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = (freq % 7) - 3;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(to);
    this.run(o, t, t + dur + 0.05, g);
  }
  private kick(t: number, vol: number, to: AudioNode = this.bed, from = 130, low = 42, dur = 0.22) {
    if (vol <= 0.001 || !this.room(to, t + dur)) return;
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(low, t + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(to);
    this.run(o, t, t + dur + 0.03, g);
  }
  private snare(t: number, vol: number, to: AudioNode) {
    if (vol <= 0.001 || !this.room(to, t + 0.16)) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1900;
    f.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    src.connect(f).connect(g).connect(to);
    this.run(src, t, t + 0.16, f, g);
  }
  private hat(t: number, vol: number, to: AudioNode = this.bed) {
    if (vol <= 0.001 || !this.room(to, t + 0.05)) return;
    const o = this.ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 8200;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(f).connect(g).connect(to);
    this.run(o, t, t + 0.05, f, g);
  }
}
