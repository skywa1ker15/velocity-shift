/** One colour means danger, everywhere: nothing harmless in any place or universe is painted near it. */
import { expect, test } from 'vitest';
import { DANGER } from '../../src/core/danger';
import { envPresets } from '../../src/environment/presets';
import { FX, UNIVERSES } from '../../src/multiverse/universes';

const hsv = (h: number) => {
  const c = [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((x) => x / 255);
  const [r, g, b] = c;
  const max = Math.max(...c),
    d = max - Math.min(...c);
  const hue = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hue: hue * 60, sat: max ? d / max : 0, val: max };
};
const nearDanger = (c: number) => {
  const { hue, sat, val } = hsv(c);
  const d = Math.abs(hue - hsv(DANGER).hue);
  return Math.min(d, 360 - d) < 24 && sat > 0.5 && val > 0.4;
};

test('every hazard is the danger colour, and no other surface or accent comes near it', () => {
  const wrong: string[] = [];
  let hazards = 0;
  // (the sky and its lights are not things to avoid)
  const skip = new Set(['sky', 'light', 'fog']);
  const walk = (o: unknown, path: string) => {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (skip.has(k)) continue;
      if (k === 'hazard' && typeof v === 'number') {
        hazards++;
        if (v !== DANGER) wrong.push(path + '.hazard');
      } else if (typeof v === 'number') {
        if (Number.isInteger(v) && v > 255 && nearDanger(v)) wrong.push(`${path}.${k} #${v.toString(16)}`);
      } else walk(v, `${path}.${k}`);
    }
  };
  for (const [id, env] of Object.entries(envPresets)) walk(env, id);
  for (const u of Object.values(UNIVERSES)) walk(u.env(envPresets.awakening), u.id);
  walk(FX, 'fx');
  expect(hazards).toBeGreaterThan(15);
  expect(wrong).toEqual([]);
});
