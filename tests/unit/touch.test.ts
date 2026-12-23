/** What fingers on the glass mean (input/touch.ts), and how quality is set on a phone. */
import { beforeEach, describe, expect, it } from 'vitest';
import { actionOrder } from '../../src/input/bindings';
import { gestureName, TOUCH, TouchGestures } from '../../src/input/touch';
import { PhoneQuality } from '../../src/render/quality';
import { sanitizeSettings } from '../../src/settings/settings';

const W = 844;
const RIGHT = 640,
  LEFT = 120;
let g: TouchGestures;
let did: string[];
let turned: [number, number];
beforeEach(() => {
  did = [];
  turned = [0, 0];
  g = new TouchGestures({
    press: (a) => did.push(a),
    look: (dx, dy) => {
      turned[0] += dx;
      turned[1] += dy;
    },
  });
});
/** Drag a finger in even steps, `ms` in all. */
const drag = (id: number, from: [number, number], by: [number, number], t: number, ms: number, steps = 6) => {
  for (let i = 1; i <= steps; i++)
    g.move(id, from[0] + (by[0] * i) / steps, from[1] + (by[1] * i) / steps, t + (ms * i) / steps);
};

describe('taps', () => {
  it('a tap on either half jumps as it lifts, and the jump is held all the way up', () => {
    g.down(1, RIGHT, 200, 0, W);
    expect(did).toEqual([]);
    g.up(1, 60);
    expect(did).toEqual(['jump']);
    g.step(300);
    expect(g.jumpHeld).toBe(true);
    g.step(60 + TOUCH.jumpHoldMs + 1);
    expect(g.jumpHeld).toBe(false);
    g.down(2, LEFT, 200, 900, W);
    g.up(2, 960);
    expect(did).toEqual(['jump', 'jump']);
  });

  it('a slow press jumps while the finger is still down, once', () => {
    g.down(1, RIGHT, 200, 0, W);
    g.step(TOUCH.holdMs - 1);
    expect(did).toEqual([]);
    g.step(TOUCH.holdMs);
    expect(did).toEqual(['jump']);
    g.step(900);
    expect(g.jumpHeld).toBe(true);
    g.up(1, 950);
    expect(did).toEqual(['jump']);
    expect(g.jumpHeld).toBe(false);
  });

  it('a flick that a slow frame delivers as one late move is a slide, not a held finger', () => {
    g.down(1, RIGHT, 180, 0, W);
    g.move(1, RIGHT + 4, 244, TOUCH.holdMs + 40);
    expect(did).toEqual(['slide']);
  });

  it('two quick taps are two jumps, from one thumb or from both', () => {
    for (const [id, x, t] of [
      [1, RIGHT, 0],
      [2, RIGHT + 9, 110],
    ]) {
      g.down(id, x, 200, t, W);
      g.up(id, t + 45);
    }
    expect(did).toEqual(['jump', 'jump']);
    // overlapping
    g.down(3, RIGHT, 200, 400, W);
    g.down(4, LEFT, 200, 420, W);
    g.up(3, 450);
    g.up(4, 470);
    expect(did).toHaveLength(4);
  });

  it('a thumb that trembles or rolls as it taps still taps', () => {
    g.down(1, RIGHT, 200, 0, W);
    for (let i = 0; i < 8; i++) g.move(1, RIGHT + (i % 2 ? 3 : -3), 200 + (i % 3) - 1, i * 8);
    g.up(1, 70);
    expect(did).toEqual(['jump']);
    expect(turned).toEqual([0, 0]);
    g.down(2, RIGHT, 200, 500, W);
    drag(2, [RIGHT, 200], [12, 6], 500, 50);
    g.up(2, 560);
    expect(did).toEqual(['jump', 'jump']);
  });

  it('a thumb resting on the stick does not jump, nor does one lifted after steering', () => {
    g.down(1, LEFT, 200, 0, W);
    g.step(500);
    g.up(1, 600);
    g.down(2, LEFT, 200, 700, W);
    drag(2, [LEFT, 200], [40, 0], 700, 80);
    g.up(2, 800);
    expect(did).toEqual([]);
  });
});

describe('flicks', () => {
  it('down slides and up dashes, before the finger has lifted', () => {
    g.down(1, RIGHT, 200, 0, W);
    drag(1, [RIGHT, 200], [4, 32], 0, 60);
    expect(did).toEqual(['slide']);
    expect(g.slideHeld).toBe(true);
    g.up(1, 80);
    expect(g.slideHeld).toBe(true); // (long enough to get under something)
    g.step(80 + TOUCH.slideHoldMs);
    expect(g.slideHeld).toBe(false);
    g.down(2, RIGHT, 200, 1000, W);
    drag(2, [RIGHT, 200], [-5, -30], 1000, 60);
    expect(did).toEqual(['slide', 'dash']);
    g.up(2, 1070);
    expect(did).toHaveLength(2);
  });

  it('the slide lasts as long as the finger stays down, and a jump ends it', () => {
    g.down(1, RIGHT, 200, 0, W);
    drag(1, [RIGHT, 200], [0, 60], 0, 80);
    g.step(3000);
    expect(g.slideHeld).toBe(true);
    g.down(2, LEFT, 200, 3100, W);
    g.up(2, 3150);
    expect(did).toEqual(['slide', 'jump']);
    expect(g.slideHeld).toBe(false);
  });

  it('one long flick is one slide, and the way back is not a dash', () => {
    g.down(1, RIGHT, 100, 0, W);
    drag(1, [RIGHT, 100], [0, 180], 0, 120, 12);
    drag(1, [RIGHT, 280], [0, -180], 120, 120, 12);
    g.up(1, 250);
    expect(did).toEqual(['slide']);
  });

  it('a thumb already looking can flick too, once it has rested', () => {
    g.down(1, RIGHT, 200, 0, W);
    drag(1, [RIGHT, 200], [60, 0], 0, 300);
    drag(1, [RIGHT + 60, 200], [2, 40], 600, 80);
    expect(did).toEqual(['slide']);
    drag(1, [RIGHT + 62, 240], [1, 0], 700, 200, 10);
    drag(1, [RIGHT + 63, 240], [0, -40], 910, 80);
    expect(did).toEqual(['slide', 'dash']);
  });

  it('a very short flick counts once it has lifted', () => {
    g.down(1, RIGHT, 200, 0, W);
    drag(1, [RIGHT, 200], [1, 20], 0, 40, 2);
    g.up(1, 45);
    expect(did).toEqual(['slide']);
  });

  it('sideways, fast or slow, is a look and nothing else', () => {
    g.down(1, RIGHT, 200, 0, W);
    drag(1, [RIGHT, 200], [120, 10], 0, 90);
    expect(did).toEqual([]);
    expect(turned[0]).toBeCloseTo(120);
    expect(g.looking).toBe(true);
    g.up(1, 100);
    expect(did).toEqual([]);
    expect(g.looking).toBe(false);
  });

  it('a slow pull up or down tilts the view and does not flick', () => {
    g.down(1, RIGHT, 200, 0, W);
    drag(1, [RIGHT, 200], [12, 0], 0, 60);
    drag(1, [RIGHT + 12, 200], [0, 60], 200, 900, 30);
    expect(did).toEqual([]);
    expect(turned[1]).toBeCloseTo(60, 0);
  });
});

describe('the stick', () => {
  it('runs on by itself; steers sideways; pulled back it stops, then backs up; pushed on it sprints', () => {
    expect([g.steerX, g.steerZ, g.stick]).toEqual([0, 1, null]);
    g.down(1, LEFT, 200, 0, W);
    g.move(1, LEFT + 4, 200, 20);
    expect(g.steerX).toBe(0);
    g.move(1, LEFT + TOUCH.full, 200, 40);
    expect([g.steerX, g.steerZ]).toEqual([1, 1]);
    g.move(1, LEFT, 200 + TOUCH.stop, 60);
    expect([g.steerX, g.steerZ]).toEqual([0, 0]);
    g.move(1, LEFT, 200 + TOUCH.back, 80);
    expect(g.steerZ).toBe(-1);
    g.move(1, LEFT, 200 - TOUCH.sprint - 1, 400);
    expect([g.steerZ, g.sprint]).toEqual([1, true]);
    g.up(1, 500);
    expect([g.steerX, g.steerZ, g.sprint, g.stick]).toEqual([0, 1, false, null]);
  });

  it('follows a thumb that goes too far, so turning back is quick', () => {
    g.down(1, LEFT, 200, 0, W);
    g.move(1, LEFT + 200, 200, 50);
    expect(g.steerX).toBe(1);
    g.move(1, LEFT + 200 - 110, 200, 90);
    expect(g.steerX).toBe(-1);
  });

  it('changes sides for left-handed players', () => {
    g.swap = true;
    g.down(1, W - 60, 200, 0, W);
    g.move(1, W - 60 - 60, 200, 30);
    expect(g.steerX).toBe(-1);
    g.down(2, 100, 200, 40, W);
    drag(2, [100, 200], [0, 40], 40, 50);
    expect(did).toEqual(['slide']);
  });
});

describe('two thumbs, and touches that go missing', () => {
  it('keeps the thumbs apart by identifier, whichever landed first', () => {
    g.down(7, RIGHT, 200, 0, W);
    g.down(3, LEFT, 220, 10, W);
    drag(3, [LEFT, 220], [-46, 0], 10, 40);
    drag(7, [RIGHT, 200], [0, 40], 10, 60);
    expect(g.steerX).toBeCloseTo(-1);
    expect(did).toEqual(['slide']);
    g.up(7, 90);
    expect(g.steerX).toBeCloseTo(-1);
    g.move(99, 0, 0, 95); // (never landed)
    g.up(99, 96);
    expect(did).toEqual(['slide']);
  });

  it('a cancelled touch does nothing and holds nothing', () => {
    g.down(1, RIGHT, 200, 0, W);
    g.cancel(1);
    g.step(500);
    g.down(2, LEFT, 200, 600, W);
    g.move(2, LEFT + 50, 200, 620);
    g.cancel(2);
    expect(did).toEqual([]);
    expect(g.steerX).toBe(0);
    g.down(3, RIGHT, 200, 700, W);
    g.step(900);
    g.cancel(3);
    g.step(900 + TOUCH.jumpHoldMs);
    expect(g.jumpHeld).toBe(false);
  });

  it('lets go of fingers the browser no longer reports, and of all of them when told to', () => {
    g.down(1, LEFT, 200, 0, W);
    g.move(1, LEFT + 50, 200, 20);
    g.keep([5]);
    expect([g.steerX, g.stick]).toEqual([0, null]);
    g.down(2, LEFT, 200, 100, W);
    g.move(2, LEFT + 50, 200, 120);
    g.down(3, RIGHT, 200, 130, W);
    drag(3, [RIGHT, 200], [0, 50], 130, 60);
    g.reset();
    expect([g.steerX, g.steerZ, g.slideHeld, g.jumpHeld]).toEqual([0, 1, false, false]);
    g.move(2, LEFT - 80, 200, 300); // still on the glass: it counts again only once it has lifted
    g.up(2, 320);
    expect([g.steerX, did.length]).toEqual([0, 1]);
  });
});

it('every move has a gesture to name, and the thumbs change sides', () => {
  for (const a of ['jump', 'slide', 'dash', 'attack', 'sword', 'surge', 'sprint', 'forward', 'back'])
    expect(actionOrder.includes(a as never) && gestureName(a)).toBeTruthy();
  expect(gestureName('restart')).toBeNull();
  expect(gestureName('left')).toBe('Left thumb');
  expect(gestureName('left', true)).toBe('Right thumb');
});

it('saves from before touch take the defaults, and bad values are repaired', () => {
  expect(sanitizeSettings({ sensitivity: 2 })).toMatchObject({
    sensitivity: 2,
    touchAssist: 0.6,
    touchSwap: false,
  });
  expect(sanitizeSettings({ touchAssist: 9, touchLook: 'x' })).toMatchObject({
    touchAssist: 1,
    touchLook: 1,
  });
});

describe('quality on a phone', () => {
  const run = (q: PhoneQuality, fps: (scale: number) => number, seconds: number) => {
    for (let t = 0; t < seconds;) {
      const dt = 1 / fps(q.scale);
      q.sample(dt);
      t += dt;
    }
  };
  it('lowers the resolution until it is fast enough, and no further', () => {
    const q = new PhoneQuality();
    run(q, (s) => 40 / s, 60);
    expect(q.scale).toBe(0.75);
    expect(q.tier).toBe('phone');
  });
  it('leaves the picture alone when a battery saver holds the screen at 30', () => {
    const q = new PhoneQuality();
    run(q, () => 30, 120);
    expect(q.scale).toBe(1);
  });
  it('never goes under half', () => {
    const q = new PhoneQuality();
    run(q, (s) => 12 / s, 120);
    expect(q.scale).toBeGreaterThanOrEqual(0.5);
  });
});
