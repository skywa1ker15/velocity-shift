/** One message at a time in the middle of the screen (app/stage.ts), and lettering clear of the HUD. */
import { describe, expect, it } from 'vitest';
import { CALL_TIME, Stage, type Call, type Scene } from '../../src/app/stage';
import { coversCentre, onBoxes, placeLetter, type Box } from '../../src/comic/place';

const DT = 1 / 60;
const quiet: Scene = { wrong: false, doors: false, lesson: false };
const flow: Call = { tone: 'flow' },
  title: Call = { tone: 'shift' },
  surge: Call = { tone: 'fade' };

class Screen {
  readonly s = new Stage<Call>();
  run(seconds: number, scene: Partial<Scene> = {}) {
    for (let t = 0; t < seconds; t += DT) this.s.step(DT, { ...quiet, ...scene });
    return this.s;
  }
}

describe('the middle of the screen', () => {
  it('goes to the most important of what wants it', () => {
    const all = { wrong: true, doors: true, lesson: true };
    const o = new Screen();
    expect(o.run(DT).owner).toBeNull();
    expect(o.run(DT, { lesson: true }).owner).toBe('lesson');
    expect(o.run(DT, { lesson: true, doors: true }).owner).toBe('doors');
    expect(o.run(DT, all).owner).toBe('wrong');
    o.s.offer(surge);
    expect(o.run(DT, all).owner).toBe('danger');
    o.s.fell(1);
    expect(o.run(DT, all)).toMatchObject({ owner: 'fall', call: null });
    expect(o.run(1, { doors: true }).owner).toBe('doors');
  });

  it('danger is called at once, over doors, lessons and other call-outs, for its whole time', () => {
    const o = new Screen();
    o.s.offer(title);
    expect(o.run(0.2).call).toBe(title);
    o.s.offer(surge);
    expect(o.run(DT, { doors: true, lesson: true }).call).toBe(surge);
    expect(o.run(CALL_TIME.fade - 0.1, { doors: true, lesson: true }).call).toBe(surge);
    expect(o.run(0.2, { doors: true, lesson: true })).toMatchObject({ owner: 'doors', call: null });
    const piece: Call = { tone: 'shift', urgent: true };
    o.s.offer(piece);
    expect(o.run(DT, { lesson: true })).toMatchObject({ owner: 'danger', call: piece });
  });

  it('praise and titles hold back at the doors, wait a little, and are dropped when out of date', () => {
    const o = new Screen();
    o.s.offer(flow);
    expect(o.run(0.5, { doors: true }).call).toBeNull();
    expect(o.run(DT).call).toBe(flow); // (still fresh)
    o.run(2);
    o.s.offer(flow);
    o.run(2, { doors: true });
    expect(o.run(1).call).toBeNull(); // (long gone)
    o.s.offer(title);
    o.run(2, { lesson: true });
    expect(o.run(DT).call).toBe(title);
    // a lesson that comes up takes its place for good
    expect(o.run(DT, { lesson: true }).call).toBeNull();
    expect(o.run(1).call).toBeNull();
  });

  it('praise never pushes a title or danger aside; of one kind each can be read first', () => {
    const o = new Screen();
    o.s.offer(title);
    o.run(0.1);
    o.s.offer(surge); // two in one frame: the second does not lose the first
    o.s.offer(flow);
    expect(o.run(DT).call).toBe(surge);
    o.s.clear();
    const twist: Call = { tone: 'shift' };
    o.s.offer(title);
    o.run(0.1);
    o.s.offer(twist);
    expect(o.run(0.3).call).toBe(title);
    expect(o.run(0.6).call).toBe(twist);
    o.s.offer(flow);
    expect(o.run(0.5).call).toBe(twist);
  });
});

describe('comic lettering and the HUD', () => {
  /** The boxes of an endless run's HUD: readouts at the left, gauges and a power-up at the right. */
  const hud = (w: number, h: number, left: number, right: number): Box[] => [
    [14, 10, left, h * 0.12],
    [14, h * 0.16, left, h * 0.1],
    [14, h * 0.28, left, h * 0.14],
    [w - right - 14, h * 0.06, right, h * 0.16],
    [w - right - 14, h * 0.3, right, h * 0.09],
  ];

  it('is placed clear of every box, the crosshair and the edges, wherever its moment was', () => {
    const out: [number, number] = [0, 0];
    for (const [w, h, left, right] of [
      [1280, 720, 230, 250],
      [844, 390, 182, 200],
      [390, 844, 182, 170],
    ]) {
      const boxes = hud(w, h, left, right);
      for (let x = 0; x <= w; x += w / 12)
        for (let y = 0; y <= h; y += h / 12) {
          let hw = w * 0.3,
            hh = h * 0.1,
            ok = false;
          for (let i = 0; i < 6 && !ok; i++, hw *= 0.8, hh *= 0.8) {
            ok = placeLetter(x, y, hw, hh, w, h, 1, out, boxes);
            if (!ok) continue;
            expect(onBoxes(out[0], out[1], hw, hh, boxes)).toBe(false);
            expect(coversCentre(out[0], out[1], hw, hh, w, h)).toBe(false);
            expect(out[0] - hw).toBeGreaterThanOrEqual(0);
            expect(out[0] + hw).toBeLessThanOrEqual(w);
          }
          expect(ok, `${w}x${h} at ${x},${y}`).toBe(true);
        }
    }
  });

  it('says so when there is no room', () => {
    expect(placeLetter(200, 200, 190, 100, 400, 400, 1, [0, 0], [[0, 0, 400, 400]])).toBe(false);
  });
});
