/**
 * A scripted pair of thumbs, playing through the real touch layer: touch events go into TouchInput, and
 * what comes out of InputManager goes into the simulation, as in the game's own loop.
 *
 * The thumb never steers and never looks. It taps where the course asks for a jump and flicks down where
 * it asks for a slide, each a little early or late; nothing else.
 */
import { makeRng } from '../../src/core/math';
import { SIM_DT } from '../../src/core/loop';
import { EndlessRun } from '../../src/endless/EndlessRun';
import { Simulation } from '../../src/gameplay/Simulation';
import { routeSlots } from '../../src/evolution/slots';
import { InputManager } from '../../src/input/InputManager';
import { defaultBindings } from '../../src/input/bindings';
import { TouchInput } from '../../src/input/TouchInput';
import { defaultSettings } from '../../src/settings/settings';

/** Just enough of a page for the listeners. */
export function fakePage() {
  const g = globalThis as any;
  const win: any = new EventTarget();
  win.innerWidth = 844;
  win.innerHeight = 390;
  win.performance = globalThis.performance; // (the physics times itself with it)
  g.window = win;
  const doc: any = new EventTarget();
  doc.pointerLockElement = null;
  g.document = doc;
  return win;
}

export class Glass {
  readonly el = new EventTarget();
  readonly input: InputManager;
  readonly touch: TouchInput;
  now = 1000;
  playing = true;
  gestures = 0;
  private live = new Map<number, { identifier: number; clientX: number; clientY: number }>();
  constructor(settings: Partial<typeof defaultSettings> = {}) {
    fakePage();
    this.input = new InputManager(this.el as HTMLElement, defaultBindings, {
      ...defaultSettings,
      ...settings,
    });
    this.input.enabled = true;
    this.touch = new TouchInput(
      this.el,
      this.input,
      { playing: () => this.playing, changed: () => {}, gesture: () => this.gestures++ },
      () => this.now,
    );
    this.touch.use(true);
  }
  send(type: string, id: number, x = 0, y = 0) {
    const t = this.live.get(id) ?? { identifier: id, clientX: x, clientY: y };
    if (type === 'touchstart' || type === 'touchmove') {
      t.clientX = x;
      t.clientY = y;
      this.live.set(id, t);
    } else this.live.delete(id);
    const e: any = new Event(type, { cancelable: true });
    Object.defineProperty(e, 'timeStamp', { value: this.now });
    e.changedTouches = [t];
    e.touches = [...this.live.values()];
    this.el.dispatchEvent(e);
    return e as Event;
  }
}

export interface ThumbResult {
  sector: number;
  distance: number;
  seconds: number;
  falls: number;
  causes: string[];
  over: boolean;
}

/** Play a run until it is over or `sectors` are behind. `spread`: how early or late a press is (s). */
export function playWithThumb(
  seed: number,
  o: { assist: number; sectors: number; spread: number; try?: number },
): ThumbResult & { log: string[] } {
  const glass = new Glass({ touchAssist: o.assist });
  const run = new EndlessRun(seed);
  const rng = makeRng(seed * 7919 + (o.try ?? 0));
  const late = () => (rng() + rng() - 1) * o.spread; // bell-shaped, never more than the spread
  let id = 0;
  const log: string[] = [];
  while (!run.over && run.sector.n <= o.sectors) {
    const { meta, data } = run.sector;
    const sim = new Simulation(meta, data, { evolve: { seed: meta.seed, slots: routeSlots(data) } });
    run.enter(sim);
    glass.input.setLook(data.checkpoints[0].yaw, 0);
    glass.touch.release();
    const pts = data.bot;
    let next = 0,
      deaths = 0,
      apex = false;
    /** What the thumb has decided to do, and when. */
    const plan: { at: number; what: 'tap' | 'down' }[] = [];
    const strokes: { t: number; fn: () => void }[] = [];
    const stroke = (what: 'tap' | 'down') => {
      const n = ++id,
        t = glass.now,
        x = 700 + rng() * 40,
        y = 200 + rng() * 40;
      glass.send('touchstart', n, x, y);
      if (what === 'tap') strokes.push({ t: t + 60, fn: () => void glass.send('touchend', n) });
      else {
        for (let i = 1; i <= 6; i++)
          strokes.push({ t: t + i * 12, fn: () => void glass.send('touchmove', n, x + i, y + i * 16) });
        strokes.push({ t: t + 90, fn: () => void glass.send('touchend', n) });
      }
    };
    const off = sim.events.on('death', (e) =>
      log.push(
        `s${run.sector.n} ${e.reason} ${run.route.progress.along.toFixed(0)}/${run.route.length.toFixed(0)}`,
      ),
    );
    for (let k = 0; !sim.stats.finished && !run.over && k < 240 * 120; k++) {
      const pl = sim.player;
      if (sim.stats.deaths !== deaths && !sim.dead) {
        // back at a checkpoint: from the nearest point of the line
        deaths = sim.stats.deaths;
        plan.length = 0;
        apex = false;
        const d = (i: number) =>
          Math.hypot(pts[i].p[0] - pl.pos.x, pts[i].p[2] - pl.pos.z) + 2 * Math.abs(pts[i].p[1] - pl.pos.y);
        next = pts.reduce((a, _, i) => (d(i) < d(a) ? i : a), 0) + 1;
      }
      // the next few points of the line, passed one after another, whichever side they are passed on
      while (next < pts.length && !sim.dead) {
        const q = pts[next].p,
          p0 = pts[Math.max(0, next - 1)].p;
        const dx = q[0] - p0[0],
          dz = q[2] - p0[2],
          l = Math.hypot(dx, dz) || 1;
        // (a thumb starts its tap before the point: a tap acts as it lifts)
        const togo = ((q[0] - pl.pos.x) * dx + (q[2] - pl.pos.z) * dz) / l - pl.speed * 0.06;
        if (togo > (pts[next].r ?? 1.1) * 0.5) break;
        const act = pts[next].act?.split('+') ?? [];
        const at = glass.now + 1000 * Math.max(0, late());
        if (act.includes('j') || act.includes('jj') || act.includes('hop')) plan.push({ at, what: 'tap' });
        if (act.includes('jj')) apex = true;
        if (act.includes('wj')) plan.push({ at: glass.now + 250, what: 'tap' });
        if (act.includes('s')) plan.push({ at, what: 'down' });
        next++;
      }
      if (apex && !pl.grounded && pl.upSpeed < 2 && pl.airTime > 0.15) {
        apex = false;
        plan.push({ at: glass.now, what: 'tap' });
      }
      for (let i = plan.length - 1; i >= 0; i--)
        if (plan[i].at <= glass.now) stroke(plan.splice(i, 1)[0].what);
      for (const k of strokes.filter((x) => x.t <= glass.now)) {
        strokes.splice(strokes.indexOf(k), 1);
        k.fn();
      }

      if (k % 2 === 0) glass.touch.poll();
      const inp = glass.input.sample();
      glass.touch.assist(inp, sim, SIM_DT);
      sim.tick(inp);
      run.tick();
      const fix = sim.gravity.takeYawFix() + sim.takeTurnYaw();
      if (fix) glass.input.setLook(glass.input.yaw + fix, glass.input.pitch);
      glass.now += 1000 * SIM_DT;
    }
    off();
    const done = sim.stats.finished && !run.over;
    if (!done) {
      const s = run.snapshot();
      sim.dispose();
      return { ...pick(s), over: run.over, log };
    }
    log.push(`s${run.sector.n} done ${sim.runTime.toFixed(0)}s`);
    run.next();
    sim.dispose();
  }
  return { ...pick(run.snapshot()), over: run.over, log };
}
const pick = (s: ReturnType<EndlessRun['snapshot']>) => ({
  sector: s.sector,
  distance: s.distance,
  seconds: Math.round(s.seconds),
  falls: s.falls,
  causes: s.causes,
});
