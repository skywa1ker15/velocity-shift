/**
 * The picture of a run that a player can pass on: a real frame of it, how far it went, the looks it
 * passed through, what ended it and where the game is. Drawn at one of two sizes, with the fonts and
 * inks of the game's own screens. Nothing on it says who ran.
 */
import { DANGER } from '../core/danger';
import { causeText } from '../endless/causes';
import type { StyleMoment } from '../endless/kinds';
import { layStrip, type RunStory } from '../endless/RunStory';
import { getEnv } from '../environment/presets';
import { levelById } from '../levels/registry';
import { lookName } from '../ui/RunStrip';
import { SITE_NAME } from './challenge';

export type Shape = 'wide' | 'tall';
export const SIZES: Record<Shape, [number, number]> = { wide: [1200, 630], tall: [1080, 1920] };

export interface RunCard {
  distance: number;
  sector: number;
  style: number;
  bestMoment: StyleMoment | null;
  causes: readonly string[];
  story: Pick<RunStory, 'sectors' | 'falls' | 'outrun'>;
}

const INK = '#0b0d14',
  LINE = '#06070c',
  PAPER = '#f4f1ea',
  DIM = '#c3c6d2',
  ACCENT = '#ff9a3c';
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const count = (n: number) => n.toLocaleString('en-GB');

type Ctx = CanvasRenderingContext2D;
type Box = [x: number, y: number, w: number, h: number];

/** `text` at `size` px or as much smaller as it takes to fit `max`. */
function put(c: Ctx, text: string, x: number, y: number, font: [string, number], max: number, color = PAPER) {
  let size = font[1];
  const set = () => (c.font = font[0].replace('$', `${size}px`));
  set();
  while (size > 10 && c.measureText(text).width > max) {
    size -= 2;
    set();
  }
  c.fillStyle = color;
  c.fillText(text, x, y);
  return c.measureText(text).width;
}
const DISPLAY = '800 $ Unbounded, sans-serif';
const UI = '600 $ "Chakra Petch", sans-serif';
const FONTS = ['800 40px Unbounded', '600 40px "Chakra Petch"'];

/** The frame fills the box, cut to its shape. */
function cover(c: Ctx, img: HTMLCanvasElement, [x, y, w, h]: Box) {
  const k = Math.max(w / img.width, h / img.height);
  const sw = w / k,
    sh = h / k;
  // (a little low of the middle: the floor and the hands say more than the sky)
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.6, sw, sh, x, y, w, h);
}

function logo(c: Ctx, x: number, y: number, size: number) {
  const w = put(c, 'VELOCITY', x, y, [DISPLAY, size], 1e4);
  let at = x + w + size * 0.35;
  c.fillStyle = ACCENT;
  for (const [i, len] of [0.5, 0.8, 0.6].entries()) {
    const top = y - size * (0.66 - i * 0.24);
    c.beginPath();
    c.moveTo(at + size * 0.06, top);
    c.lineTo(at + size * (len + 0.06), top);
    c.lineTo(at + size * len, top + size * 0.13);
    c.lineTo(at, top + size * 0.13);
    c.fill();
  }
  at += size * 1.1;
  put(c, 'SHIFT', at, y, [DISPLAY, size], 1e4, ACCENT);
}

/** The run as a strip, painted with the sky of each place it passed through, as on the end screen. */
function strip(c: Ctx, story: RunCard['story'], [x, y, w, h]: Box, names: number) {
  const s = layStrip(story);
  if (!s.segments.length) return;
  c.fillStyle = LINE;
  c.fillRect(x - 4, y - 4, w + 8, h + 8);
  // (only what was run: the picture is about where it went)
  const end = s.end || 1;
  const labels: [string, number, number, number][] = [];
  s.segments.forEach((g, i) => {
    const { sky, palette } = getEnv(levelById(g.look)?.meta.env ?? '');
    const from = x + (w * g.from) / end,
      to = x + (w * Math.min(end, g.to)) / end;
    const wide = to - from - (i ? 3 : 0);
    if (wide <= 0) return;
    const at = to - wide;
    const paint = c.createLinearGradient(0, y, 0, y + h);
    paint.addColorStop(0, hex(sky.top));
    paint.addColorStop(1, hex(sky.horizon));
    c.fillStyle = paint;
    c.fillRect(at, y, wide, h);
    c.fillStyle = hex(palette.accent);
    c.fillRect(at, y + h - 7, wide, 7);
    labels.push([lookName(g.look), g.n, at, wide]);
  });
  c.fillStyle = hex(DANGER);
  for (const f of s.falls) c.fillRect(x + (w * Math.min(end, f)) / end - 2, y - 4, 5, h + 8);
  // (names last, so no mark runs through one)
  for (const [name, n, at, wide] of labels) {
    c.font = UI.replace('$', `${names}px`);
    const label =
      c.measureText(name).width + 20 < wide ? name : c.measureText('00').width < wide ? `${n}` : '';
    c.lineWidth = names * 0.22;
    c.lineJoin = 'round';
    c.strokeStyle = LINE;
    c.strokeText(label, at + 10, y + h / 2 + names * 0.22);
    c.fillStyle = PAPER;
    c.fillText(label, at + 10, y + h / 2 + names * 0.22);
  }
}

/** How it ended, in the end screen's words. */
export function endedLine(r: RunCard): string {
  const last = r.story.sectors[r.story.sectors.length - 1];
  const cause = r.causes[r.causes.length - 1];
  const where = `sector ${r.sector}${last ? `, ${lookName(last.look)}` : ''}`;
  return cause ? `${causeText(cause)} in ${where}` : `Reached ${where}`;
}

function fact(c: Ctx, label: string, value: string, x: number, y: number, k: number, max: number) {
  put(c, label, x, y, [UI, 19 * k], max, DIM);
  put(c, value, x, y + 34 * k, [UI, 31 * k], max);
}

function wide(c: Ctx, r: RunCard, frame: HTMLCanvasElement | null) {
  const [W, H] = SIZES.wide;
  if (frame) cover(c, frame, [300, 0, W - 300, H - 112]);
  // the plate the words stand on, its edge on the slant
  const edge = (dx: number) => {
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(610 + dx, 0);
    c.lineTo(500 + dx, H);
    c.lineTo(0, H);
    c.fill();
  };
  c.fillStyle = ACCENT;
  edge(12);
  c.fillStyle = INK;
  edge(0);
  c.fillRect(0, H - 118, W, 118);

  const x = 48,
    max = 455;
  logo(c, x, 72, 30);
  put(c, 'I RAN', x, 160, [UI, 26], max, ACCENT);
  put(c, `${count(r.distance)} m`, x - 4, 246, [DISPLAY, 92], max);
  put(c, endedLine(r), x, 296, [UI, 26], max);
  if (r.style > 0) fact(c, 'Style', count(r.style), x, 366, 1, 150);
  if (r.bestMoment)
    fact(c, 'Best moment', r.bestMoment.label, x + (r.style > 0 ? 170 : 0), 366, 1, r.style > 0 ? 280 : max);
  put(c, 'Can you get further than that?', x, 470, [UI, 24], max - 10, DIM);
  strip(c, r.story, [x, H - 104, W - 2 * x, 42], 20);
  put(c, 'The world changes art style as you run', x, H - 22, [UI, 23], 620, DIM);
  c.textAlign = 'right';
  put(c, SITE_NAME, W - x, H - 22, [UI, 27], 460, ACCENT);
  c.textAlign = 'left';
}

function tall(c: Ctx, r: RunCard, frame: HTMLCanvasElement | null) {
  const [W, H] = SIZES.tall;
  if (frame) cover(c, frame, [0, 0, W, 1110]);
  const edge = (dy: number) => {
    c.beginPath();
    c.moveTo(0, 1090 + dy);
    c.lineTo(W, 960 + dy);
    c.lineTo(W, H);
    c.lineTo(0, H);
    c.fill();
  };
  c.fillStyle = ACCENT;
  edge(-14);
  c.fillStyle = INK;
  edge(0);
  // (the logo over the sky needs something behind it)
  const shade = c.createLinearGradient(0, 0, 0, 260);
  shade.addColorStop(0, 'rgba(6,7,12,0.8)');
  shade.addColorStop(1, 'rgba(6,7,12,0)');
  c.fillStyle = shade;
  c.fillRect(0, 0, W, 260);

  const x = 72,
    max = W - 2 * x;
  logo(c, x, 128, 56);
  put(c, 'I RAN', x, 1186, [UI, 44], max, ACCENT);
  put(c, `${count(r.distance)} m`, x - 6, 1328, [DISPLAY, 156], max);
  put(c, endedLine(r), x, 1398, [UI, 42], max);
  if (r.style > 0) fact(c, 'Style', count(r.style), x, 1476, 1.6, 270);
  if (r.bestMoment)
    fact(
      c,
      'Best moment',
      r.bestMoment.label,
      x + (r.style > 0 ? 300 : 0),
      1476,
      1.6,
      r.style > 0 ? 620 : max,
    );
  strip(c, r.story, [x, 1592, max, 76], 30);
  put(c, 'The world changes art style as you run', x, 1742, [UI, 40], max, DIM);
  put(c, SITE_NAME, x, 1816, [UI, 56], max, ACCENT);
}

/** Draw it. `frame`: the picture taken during the run, if there is one. */
export async function drawResult(
  r: RunCard,
  frame: HTMLCanvasElement | null,
  shape: Shape,
): Promise<Blob | null> {
  // (a font that fails to load is drawn in the next one along)
  await Promise.all(FONTS.map((f) => document.fonts.load(f))).catch(() => {});
  const cv = document.createElement('canvas');
  [cv.width, cv.height] = SIZES[shape];
  const c = cv.getContext('2d', { alpha: false });
  if (!c) return null;
  c.fillStyle = INK;
  c.fillRect(0, 0, cv.width, cv.height);
  c.imageSmoothingQuality = 'high';
  (shape === 'wide' ? wide : tall)(c, r, frame?.width ? frame : null);
  const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/png'));
  cv.width = cv.height = 0; // (its memory goes now, not when the browser gets round to it)
  return blob;
}
