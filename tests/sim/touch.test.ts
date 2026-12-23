/** Touch end to end without a browser: events on the glass, through the input layer, into the simulation. */
import { beforeAll, describe, expect, it } from 'vitest';
import { DOORS_SEEN } from '../../src/endless/doors';
import { buildSector } from '../../src/endless/sector';
import { Simulation } from '../../src/gameplay/Simulation';
import { SteerAssist } from '../../src/input/assist';
import { emptyInput, MoveState } from '../../src/movement/types';
import { initPhysics } from '../../src/physics/PhysicsWorld';
import { defaultSettings } from '../../src/settings/settings';
import { Glass, playWithThumb } from './touch-harness';

beforeAll(() => initPhysics());

describe('events to input', () => {
  it('a tap between two ticks is never lost, and is used once', () => {
    const g = new Glass();
    g.send('touchstart', 1, 700, 200);
    g.now += 3;
    g.send('touchend', 1);
    expect(g.input.sample()).toMatchObject({ jumpPressed: true, jumpHeld: true, moveZ: 1 });
    expect(g.input.sample().jumpPressed).toBe(false);
  });

  it('play takes the touch from the page; menus leave it alone, and drop nothing into play', () => {
    const g = new Glass();
    expect(g.send('touchstart', 1, 700, 200).defaultPrevented).toBe(true);
    g.send('touchend', 1);
    g.input.sample();
    g.playing = false;
    g.input.enabled = false;
    expect(g.send('touchstart', 2, 700, 200).defaultPrevented).toBe(false);
    g.send('touchend', 2);
    g.playing = g.input.enabled = true;
    expect(g.input.sample().jumpPressed).toBe(false);
  });

  it('losing the window, a cancel and a lost end all let go', () => {
    const g = new Glass();
    const lean = () => (g.touch.poll(), g.input.sample().moveX);
    g.send('touchstart', 1, 100, 200);
    g.send('touchmove', 1, 160, 200);
    expect(lean()).toBe(1);
    window.dispatchEvent(new Event('blur'));
    expect(lean()).toBe(0);
    g.send('touchend', 1);
    g.send('touchstart', 2, 100, 200);
    g.send('touchmove', 2, 160, 200);
    g.send('touchcancel', 2);
    expect(lean()).toBe(0);
  });

  it('a key or a mouse takes over: no more running by itself, and no help with steering', () => {
    const g = new Glass();
    g.touch.use(false);
    g.touch.poll();
    expect(g.input.sample()).toMatchObject({ moveZ: 0, moveX: 0 });
    const s = buildSector(3, 1);
    const sim = new Simulation(s.meta, s.data);
    const inp = { ...emptyInput(), moveZ: 1, yaw: Math.PI + 0.4 };
    const was = { ...inp };
    g.touch.assist(inp, sim, 1 / 120);
    expect(inp).toEqual(was);
    sim.dispose();
  });
});

describe('steering help', () => {
  const at = (off: number, along = 20) => {
    const s = buildSector(3, 1);
    const sim = new Simulation(s.meta, s.data);
    const inp = { ...emptyInput(), moveZ: 1, yaw: Math.PI };
    for (let i = 0; i < 60; i++) sim.tick({ ...inp, moveZ: 0 });
    sim.player.pos.x = off;
    sim.player.pos.z = along;
    return { sim, inp, help: new SteerAssist() };
  };

  it('leans back towards the line, lets go when steered the other way, and never at strength 0', () => {
    // (looking along +Z, the player's right is −X)
    const { sim, inp, help } = at(2);
    help.step(inp, sim, 1, false, 1 / 120);
    expect(inp.moveX).toBeGreaterThan(0.3);
    const mine = { ...inp, moveX: -0.6 };
    help.step(mine, sim, 1, false, 1 / 120);
    expect(mine.moveX).toBeCloseTo(-0.6);
    const none = { ...inp, moveX: 0 };
    expect(new SteerAssist().step(none, sim, 0, false, 1 / 120)).toBe(0);
    expect(none.moveX).toBe(0);
    sim.dispose();
  });

  it('turns the view gently along the route, and not while a thumb is turning it', () => {
    const { sim, inp, help } = at(0);
    inp.yaw += 0.5;
    const turn = help.step(inp, sim, 1, false, 1 / 120);
    expect(turn).toBeLessThan(0);
    expect(Math.abs(turn) * 120).toBeLessThan(2);
    expect(Math.abs(help.step(inp, sim, 1, true, 1 / 120))).toBe(0);
    sim.dispose();
  });

  it('is off at the two doors, and on rails and bars', () => {
    const { sim, inp, help } = at(0);
    const d = sim.data.doors!;
    const place = (back: number) => {
      sim.player.pos.x = d.p[0] - d.f[0] * back + 2 * d.f[1];
      sim.player.pos.y = d.p[1];
      sim.player.pos.z = d.p[2] - d.f[1] * back - 2 * d.f[0];
    };
    place(DOORS_SEEN - 1);
    inp.moveX = 0;
    expect(help.step(inp, sim, 1, false, 1 / 120)).toBe(0);
    expect(inp.moveX).toBe(0);
    sim.player.pos.x = 2;
    sim.player.pos.y = 0;
    sim.player.pos.z = 20;
    for (const st of [MoveState.Rail, MoveState.Swing]) {
      sim.player.state = st;
      const i2 = { ...inp, moveX: 0, yaw: Math.PI + 0.4 };
      expect(new SteerAssist().step(i2, sim, 1, false, 1 / 120)).toBe(0);
      expect(i2.moveX).toBe(0);
    }
    sim.dispose();
  });
});

describe('a whole sector with one thumb', () => {
  it(
    'taps and downward flicks alone finish the first sector with the usual help',
    { timeout: 120_000 },
    () => {
      for (const seed of [1, 2, 3, 4]) {
        const r = playWithThumb(seed, { assist: defaultSettings.touchAssist, sectors: 1, spread: 0.08 });
        expect(r.sector, `seed ${seed}: ${r.log.join(', ')}`).toBe(2);
      }
    },
  );
});
