/** A stick pushed part way asks for part of the pace; keys, always all the way over, are untouched. */
import { expect, test } from 'vitest';
import { movementConfig as cfg } from '../../src/movement/movementConfig';
import { makeSim } from './harness';

const floor = (b: any) => b.plat(0, 0, 60, 40, 240, { dress: false });

test('the pace follows the stick, in any direction, and eases down when it is eased back', async () => {
  const d = await makeSim(floor);
  d.settle().run(2, { moveZ: 0.5, sprint: true });
  expect(d.pl.speed).toBeCloseTo(cfg.sprintSpeed * 0.5, 1);
  d.run(1.5, { moveZ: 1 });
  expect(d.pl.speed).toBeCloseTo(cfg.sprintSpeed, 1);
  d.run(0.6, { moveZ: 0.5 });
  expect(d.pl.speed).toBeCloseTo(cfg.sprintSpeed * 0.5, 1);
  d.run(1.5, { moveZ: 0, moveX: 0.4 });
  expect(d.pl.speed).toBeCloseTo(cfg.runSpeed * 0.4, 1);
});

test('all the way over is the same as a key, straight or diagonal', async () => {
  const at = async (moveX: number, moveZ: number) => {
    const d = await makeSim(floor);
    d.settle().run(1.5, { moveX, moveZ, sprint: true });
    return [d.pl.pos.x, d.pl.pos.z, d.pl.speed];
  };
  const stick = await at(Math.SQRT1_2, Math.SQRT1_2);
  const keys = await at(1, 1);
  stick.forEach((v, i) => expect(v).toBeCloseTo(keys[i], 1));
});
