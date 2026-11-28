/**
 * Illustrated visual effects. Everything here is drawn, not simulated:
 *  - SpeedLines: anime-style screen-space speed lines converging on the direction of travel.
 *  - Stickers: pooled sprites from a small sprite sheet painted in code (dust puffs, impact
 *    stars, brush streaks, rings), flat-coloured with ink outlines and animated in steps at
 *    12 frames per second, the cadence of hand-drawn animation. One draw call for all of them.
 *  - Sparks: a CPU-updated point pool of small four-point glints for hot contact (slide, wall).
 *  - Motes: an endless ambient particle field that wraps around the camera (no CPU cost).
 * Colours come from the level palette so the effects belong to the world they appear in.
 */
import * as THREE from 'three';
import { worldUniforms } from '../render/WorldMaterial';

/** Hand-animation cadence: effects advance on "twos". */
const STEP_FPS = 12;

// ---------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------
/**
 * Sprite-sheet cells (8 x 8 grid). Animated sprites occupy consecutive cells. The top four rows
 * are the movement and destruction sprites; the bottom four are the combat set (sword forms,
 * hit marks, debris and dust).
 *
 * Sprites are painted in three tones, not one: the sheet marks a SHADE band and a hot CORE band
 * inside the paint, and the shader turns them into a dark and a white-hot version of the sprite's
 * colour. Cel-shaded effects, as in hand-drawn animation: a dark outer mass, a saturated body, a
 * bright core, all with hard edges.
 */
export const Sprite = {
  puff: 0, // 4 frames: a cartoon dust cloud that swells and breaks apart
  star: 4, // 4 frames: an impact burst that opens into a hollow ring of spikes
  ring: 8, // 2 frames: a hand-drawn ring, thick then thin
  streak: 10, // a tapered brush stroke
  scuff: 11, // a short double skid mark
  tick: 12, // a small wedge ("action line")
  glint: 13, // a four-point sparkle
  chevron: 14,
  dot: 15,
  burst: 16, // 4 frames: a cel explosion: hot core and spikes, then lobes of fire, then dark smoke
  flame: 20, // 3 frames: a tongue of flame pointing along +X, with a bright core
  crescent: 23, // a bold crescent: a cut mark, a wave
  ember: 24, // a small hot fleck
  shock: 25, // a ring of rolling dust (lies flat: a ground shockwave)
  hex: 26, // a hexagonal ring inside a ring
  spikes: 27, // focus lines: tapered spikes round an empty centre
  // comic lettering, painted in the world where the thing happened (original words, hand-set)
  krak: 28, // a wall or pillar giving way
  shnk: 29, // a heavy blade cut
  wham: 30, // a body smash
  vwoom: 31, // a power-up / burst
  // ----- the combat set (rows 4..7) -----
  bolt: 32, // 3 frames: a forked lightning arc along +X, redrawn each frame
  shard: 35, // an ice crystal pointing along +X
  frost: 36, // 2 frames: a six-armed frost crystal that opens
  flake: 38, // a small six-point snow fleck
  tear: 39, // 2 frames: a ragged rift along X (bright rim, dark inside) that thins
  implode: 41, // wedges pointing in at a centre (shrinks: an implosion)
  mote: 42, // a dark blob with a bright rim
  ray: 43, // a thin streak of light along +X with a flare at its head
  halo: 44, // 2 frames: a clean ring, then a thin ring with tick marks
  sunburst: 46, // long thin rays round a hot centre
  cutmark: 47, // a bold tapered cut along X with speed nicks
  stagger: 48, // an angular fan of spikes thrown along +X
  halftone: 49, // a disc of halftone dots, large in the middle
  speed: 50, // a bundle of parallel speed lines along X
  chunk: 51, // a faceted lump of masonry
  splinter: 52, // a long jagged sliver of wood
  pane: 53, // a shard of glass with a highlight
  scrap: 54, // a bent plate of metal
  dustwall: 55, // 2 frames: a wide low bank of dust, then the same thinning
  settle: 57, // 3 frames: a soft cloud of dust that opens into wisps
  crack: 60, // jagged cracks running out from a point (lies flat)
  gring: 61, // a heavy ground ring with a dashed inner ring
  fleck: 62, // a small three-cornered chip
  zap: 63, // a small four-armed electric spark
} as const;

/** How many consecutive cells each sprite plays through. */
export const SPRITE_FRAMES: Record<keyof typeof Sprite, number> = {
  puff: 4,
  star: 4,
  ring: 2,
  streak: 1,
  scuff: 1,
  tick: 1,
  glint: 1,
  chevron: 1,
  dot: 1,
  burst: 4,
  flame: 3,
  crescent: 1,
  ember: 1,
  shock: 1,
  hex: 1,
  spikes: 1,
  krak: 1,
  shnk: 1,
  wham: 1,
  vwoom: 1,
  bolt: 3,
  shard: 1,
  frost: 2,
  flake: 1,
  tear: 2,
  implode: 1,
  mote: 1,
  ray: 1,
  halo: 2,
  sunburst: 1,
  cutmark: 1,
  stagger: 1,
  halftone: 1,
  speed: 1,
  chunk: 1,
  splinter: 1,
  pane: 1,
  scrap: 1,
  dustwall: 2,
  settle: 3,
  crack: 1,
  gring: 1,
  fleck: 1,
  zap: 1,
};

/** Sheet layout. */
export const SHEET_COLS = 8,
  SHEET_ROWS = 8;
const COLS = SHEET_COLS,
  ROWS = SHEET_ROWS;

/** Paint the sprite sheet: white shapes with black ink outlines, tinted per sprite at draw time. */
function paintSheet(): THREE.Texture {
  const C = 128;
  const cv = document.createElement('canvas');
  cv.width = C * COLS;
  cv.height = C * ROWS;
  const g = cv.getContext('2d')!;
  // deterministic wobble so the shapes look hand-drawn but are identical on every run
  let seed = 7;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const cell = (i: number, draw: () => void) => {
    g.save();
    g.translate((i % COLS) * C + C / 2, Math.floor(i / COLS) * C + C / 2);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    draw();
    g.restore();
  };
  const INK = '#0b0d14';
  // tone markers (decoded by the shader): plain paint, the shade band, the hot core
  const BASE = '#ffffff',
    SHADE = 'rgb(255,128,255)',
    CORE = 'rgb(255,255,0)';
  const blob = (x: number, y: number, r: number) => {
    g.beginPath();
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const rr = r * (0.9 + rnd() * 0.2);
      const px = x + Math.cos(a) * rr,
        py = y + Math.sin(a) * rr;
      if (i === 0) g.moveTo(px, py);
      else
        g.quadraticCurveTo(
          x + Math.cos(a - Math.PI / n) * rr * 1.12,
          y + Math.sin(a - Math.PI / n) * rr * 1.12,
          px,
          py,
        );
    }
    g.closePath();
  };
  // puffs: clusters of lobes, outlined as one shape, with a shade crescent
  for (let f = 0; f < 4; f++)
    cell(Sprite.puff + f, () => {
      const lobes = [
        [-16, 6, 22],
        [10, 10, 24],
        [-2, -12, 24],
        [22, -8, 16],
        [-26, -10, 14],
      ];
      const spread = 1 + f * 0.32,
        shrink = 1 - f * 0.2;
      g.fillStyle = INK;
      for (const [x, y, r] of lobes.slice(0, 5 - (f === 3 ? 1 : 0))) {
        blob(x * spread, y * spread, r * shrink + 5);
        g.fill();
      }
      g.fillStyle = '#fff';
      for (const [x, y, r] of lobes.slice(0, 5 - (f === 3 ? 1 : 0))) {
        blob(x * spread, y * spread, Math.max(2, r * shrink - (f === 3 ? 3 : 0)));
        g.fill();
      }
      // the underside of every lobe falls into shade (a hard-edged crescent)
      g.fillStyle = SHADE;
      for (const [x, y, r] of lobes.slice(0, 5 - (f === 3 ? 1 : 0))) {
        const rr = Math.max(2, r * shrink - (f === 3 ? 3 : 0));
        g.save();
        blob(x * spread, y * spread, rr);
        g.clip();
        g.beginPath();
        g.arc(x * spread + rr * 0.4, y * spread + rr * 0.85, rr * 0.95, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    });
  // impact stars
  for (let f = 0; f < 4; f++)
    cell(Sprite.star + f, () => {
      const n = 11;
      const outer = 30 + f * 9,
        inner = f < 2 ? 12 + f * 6 : 0;
      const hole = f >= 2 ? 22 + (f - 2) * 12 : 0;
      const path = (grow: number) => {
        g.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const a = (i / (n * 2)) * Math.PI * 2;
          const spike = i % 2 === 0;
          const r = spike
            ? (outer + grow) * (0.78 + ((i * 7) % 5) * 0.06)
            : Math.max(inner, hole * 0.9) + 8 - grow * 0.3;
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath();
      };
      g.fillStyle = INK;
      path(5);
      g.fill();
      g.fillStyle = '#fff';
      path(0);
      g.fill();
      if (!hole) {
        // the heart of the impact is white-hot
        g.fillStyle = CORE;
        g.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const a = (i / (n * 2)) * Math.PI * 2;
          const r = i % 2 === 0 ? (outer - 4) * 0.62 * (0.78 + ((i * 7) % 5) * 0.06) : inner * 0.75 + 3;
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath();
        g.fill();
      }
      if (hole) {
        g.globalCompositeOperation = 'destination-out';
        g.beginPath();
        g.arc(0, 0, hole, 0, Math.PI * 2);
        g.fill();
        g.globalCompositeOperation = 'source-over';
        g.strokeStyle = INK;
        g.lineWidth = 4;
        g.beginPath();
        g.arc(0, 0, hole, 0, Math.PI * 2);
        g.stroke();
      }
    });
  // rings: a brush ring with uneven weight and a gap, like a quick pen stroke
  for (let f = 0; f < 2; f++)
    cell(Sprite.ring + f, () => {
      const R = 50;
      const w = f === 0 ? 11 : 5;
      for (const [col, extra] of [
        [INK, 7],
        ['#fff', 0],
      ] as const) {
        g.strokeStyle = col;
        for (let i = 0; i < 40; i++) {
          const a0 = (i / 40) * Math.PI * 2 + 0.2,
            a1 = a0 + (Math.PI * 2) / 40 + 0.02;
          if (f === 1 && i % 10 > 7) continue; // broken line on the thin frame
          g.lineWidth = w * (0.55 + 0.45 * Math.sin(a0 * 1.5 + 1) ** 2) + extra;
          g.beginPath();
          g.arc(0, 0, R, a0, a1);
          g.stroke();
        }
      }
    });
  // brush streak: tapered at both ends, with dry-brush gaps at the tail
  cell(Sprite.streak, () => {
    const shape = (grow: number) => {
      g.beginPath();
      g.moveTo(-58, 0);
      g.quadraticCurveTo(-10, -13 - grow, 56, -3 - grow * 0.4);
      g.lineTo(60, 2);
      g.quadraticCurveTo(-10, 12 + grow, -58, 0);
      g.closePath();
    };
    g.fillStyle = INK;
    shape(5);
    g.fill();
    g.fillStyle = '#fff';
    shape(0);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(-56, -5 + i * 3.4);
      g.lineTo(-22 + i * 5, -6 + i * 3.6);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  });
  cell(Sprite.scuff, () => {
    for (const y of [-14, 14]) {
      g.strokeStyle = INK;
      g.lineWidth = 15;
      g.beginPath();
      g.moveTo(-46, y);
      g.lineTo(46, y * 0.8);
      g.stroke();
      g.strokeStyle = '#fff';
      g.lineWidth = 8;
      g.setLineDash([26, 9, 14, 7]);
      g.beginPath();
      g.moveTo(-44, y);
      g.lineTo(44, y * 0.8);
      g.stroke();
      g.setLineDash([]);
    }
  });
  cell(Sprite.tick, () => {
    const shape = (grow: number) => {
      g.beginPath();
      g.moveTo(-50 - grow, 0);
      g.lineTo(46, -9 - grow);
      g.lineTo(52 + grow, 0);
      g.lineTo(46, 9 + grow);
      g.closePath();
    };
    g.fillStyle = INK;
    shape(4);
    g.fill();
    g.fillStyle = '#fff';
    shape(0);
    g.fill();
  });
  cell(Sprite.glint, () => {
    const shape = (R: number, r: number) => {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rr = i % 2 ? r : R;
        g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath();
    };
    g.fillStyle = INK;
    shape(56, 15);
    g.fill();
    g.fillStyle = '#fff';
    shape(48, 9);
    g.fill();
  });
  cell(Sprite.chevron, () => {
    for (const [col, w] of [
      [INK, 26],
      ['#fff', 15],
    ] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.lineJoin = 'miter';
      g.beginPath();
      g.moveTo(-34, 30);
      g.lineTo(0, -22);
      g.lineTo(34, 30);
      g.stroke();
    }
  });
  cell(Sprite.dot, () => {
    g.fillStyle = INK;
    blob(0, 0, 40);
    g.fill();
    g.fillStyle = '#fff';
    blob(0, 0, 32);
    g.fill();
  });
  // ----- cel effects: explosion, flame, crescent, ember, ground shock, hexagon, focus lines -----
  const spikeStar = (n: number, outer: number, inner: number, jitter = 0.18, rot = 0) => {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 + rot;
      const r = i % 2 === 0 ? outer * (1 - jitter + ((i * 5) % 7) * (jitter / 3)) : inner;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
  };
  const lobeSet = (list: number[][], col: string, pad: number, k = 1) => {
    g.fillStyle = col;
    for (const [x, y, r] of list) {
      if (r * k + pad < 1.5) continue;
      blob(x, y, r * k + pad);
      g.fill();
    }
  };
  // the explosion, drawn on fours: flash, fireball, smoke with fire inside, smoke breaking up
  const SMOKE = [
    [-20, 10, 22],
    [14, 16, 24],
    [-4, -16, 26],
    [26, -8, 18],
    [-28, -12, 17],
    [4, 2, 22],
  ];
  for (let f = 0; f < 4; f++)
    cell(Sprite.burst + f, () => {
      if (f === 0) {
        // the flash: a spiked star, white-hot nearly to the tips
        g.fillStyle = INK;
        spikeStar(9, 50, 17);
        g.fill();
        g.fillStyle = BASE;
        spikeStar(9, 45, 13);
        g.fill();
        g.fillStyle = CORE;
        spikeStar(9, 36, 10);
        g.fill();
        return;
      }
      const spread = [0, 0.78, 1.02, 1.3][f],
        size = [0, 0.95, 1.0, 0.72][f];
      const pts = SMOKE.map(([x, y, r]) => [x * spread, y * spread, r * size]);
      // long thin spikes thrown out of the fireball (first two frames)
      if (f <= 2) {
        g.fillStyle = INK;
        spikeStar(7, 60 - f * 2, 18, 0.3, 0.4);
        g.fill();
        g.fillStyle = f === 1 ? CORE : BASE;
        spikeStar(7, 56 - f * 2, 14, 0.3, 0.4);
        g.fill();
      }
      lobeSet(pts, INK, 5);
      lobeSet(pts, SHADE, 0); // the smoke
      // fire inside the smoke: shrinking as the smoke takes over
      const fire = pts.map(([x, y, r]) => [x * 0.72 - 2, y * 0.72 - 3, r]);
      lobeSet(fire, BASE, 0, [0, 0.95, 0.62, 0.3][f]);
      lobeSet(
        fire.map(([x, y, r]) => [x * 0.6, y * 0.6, r]),
        CORE,
        0,
        [0, 0.6, 0.28, 0][f],
      );
      if (f === 3) {
        // holes open in the smoke as it thins
        g.globalCompositeOperation = 'destination-out';
        for (const [x, y, r] of pts.slice(0, 4)) {
          g.beginPath();
          g.arc(x * 0.5 + 6, y * 0.5 - 4, r * 0.3, 0, Math.PI * 2);
          g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      }
    });
  // flame tongues: a fat root at -X licking to a point at +X; a second lick curls off the top
  for (let f = 0; f < 3; f++)
    cell(Sprite.flame + f, () => {
      const sway = [-10, 6, -4][f],
        curl = [14, -12, 9][f];
      const tongue = (grow: number, len: number, wide: number) => {
        g.beginPath();
        g.moveTo(-56 - grow, 0);
        g.bezierCurveTo(-40, -wide - grow, -6, -wide * 0.8 - grow + sway * 0.4, len + grow, sway);
        g.bezierCurveTo(4, wide * 0.5 + grow + sway * 0.3, -30, wide + grow, -56 - grow, 0);
        g.closePath();
      };
      const lick = (grow: number) => {
        g.beginPath();
        g.moveTo(-34, -6);
        g.bezierCurveTo(-20, -24 - grow, 2, -30 - grow + curl * 0.3, 26 + grow, -22 + curl);
        g.bezierCurveTo(6, -14 + curl * 0.2, -10, -8, -24, 2);
        g.closePath();
      };
      g.fillStyle = INK;
      tongue(5, 54, 27);
      g.fill();
      lick(5);
      g.fill();
      g.fillStyle = SHADE;
      tongue(0, 54, 27);
      g.fill();
      lick(0);
      g.fill();
      g.fillStyle = BASE;
      tongue(-1, 47, 20);
      g.fill();
      g.fillStyle = CORE;
      tongue(-3, 30, 11);
      g.fill();
      // flecks torn off the tip
      g.fillStyle = BASE;
      for (const [x, y, r] of [
        [44, sway - 12, 4],
        [36, sway + 13, 3],
      ]) {
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    });
  // crescent: thick in the belly, pointed at both ends, hot along the cutting (outer) edge
  cell(Sprite.crescent, () => {
    const cres = (R: number, r: number, off: number) => {
      g.beginPath();
      g.arc(0, 0, R, -1.25, 1.25);
      g.arc(off, 0, r, 1.02, -1.02, true);
      g.closePath();
    };
    g.save();
    g.translate(-26, 0);
    g.fillStyle = INK;
    cres(60, 58, -22);
    g.fill();
    g.fillStyle = BASE;
    cres(55, 55, -15);
    g.fill();
    g.fillStyle = CORE;
    cres(53, 56, -5);
    g.fill();
    g.restore();
  });
  cell(Sprite.ember, () => {
    const drop = (k: number) => {
      g.beginPath();
      g.moveTo(-40 * k, 0);
      g.quadraticCurveTo(0, -22 * k, 44 * k, 0);
      g.quadraticCurveTo(0, 22 * k, -40 * k, 0);
      g.closePath();
    };
    g.fillStyle = INK;
    drop(1.1);
    g.fill();
    g.fillStyle = BASE;
    drop(0.92);
    g.fill();
    g.fillStyle = CORE;
    drop(0.55);
    g.fill();
  });
  // ground shock: a ring of dust lobes rolling outward
  cell(Sprite.shock, () => {
    const ring: number[][] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ring.push([Math.cos(a) * 44, Math.sin(a) * 44, 10 + (i % 3) * 2.5]);
    }
    lobeSet(ring, INK, 4);
    lobeSet(ring, BASE, 0);
    g.fillStyle = SHADE;
    for (const [x, y, r] of ring) {
      g.save();
      blob(x, y, r);
      g.clip();
      g.beginPath();
      g.arc(x * 0.86, y * 0.86, r * 0.95, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  });
  // hexagon: a heavy hexagonal ring with a thin one inside it
  cell(Sprite.hex, () => {
    const hexPath = (R: number) => {
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      }
      g.closePath();
    };
    g.lineJoin = 'miter';
    for (const [col, w] of [
      [INK, 17],
      [BASE, 10],
      [CORE, 3.5],
    ] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      hexPath(50);
      g.stroke();
    }
    for (const [col, w] of [
      [INK, 7],
      [BASE, 3],
    ] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      hexPath(32);
      g.stroke();
    }
  });
  // focus lines: spikes pointing in at an empty centre
  cell(Sprite.spikes, () => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (i % 2) * 0.09;
      const r0 = 24 + ((i * 7) % 5) * 3,
        r1 = 60 - ((i * 3) % 4) * 4,
        w = 0.085 + ((i * 5) % 3) * 0.02;
      const tri = (grow: number) => {
        g.beginPath();
        g.moveTo(Math.cos(a) * (r0 - grow), Math.sin(a) * (r0 - grow));
        g.lineTo(Math.cos(a - w) * (r1 + grow), Math.sin(a - w) * (r1 + grow));
        g.lineTo(Math.cos(a + w) * (r1 + grow), Math.sin(a + w) * (r1 + grow));
        g.closePath();
      };
      g.fillStyle = INK;
      tri(3);
      g.fill();
      g.fillStyle = i % 4 === 0 ? CORE : BASE;
      tri(0);
      g.fill();
    }
  });
  // lettering: heavy condensed caps, ink outline, a dark drop (shade) and a hot upper band (core)
  const word = (i: number, text: string, tilt: number) => {
    const L = document.createElement('canvas');
    L.width = L.height = C;
    const lg = L.getContext('2d')!;
    lg.font = '900 60px Impact, "Arial Black", "Helvetica Neue", sans-serif';
    lg.textAlign = 'center';
    lg.textBaseline = 'middle';
    const w = lg.measureText(text).width;
    const sx = Math.min(1, (C - 22) / w);
    const paint = (ctx: CanvasRenderingContext2D, fill: string, dx: number, dy: number) => {
      ctx.save();
      ctx.translate(C / 2 + dx, C / 2 + dy);
      ctx.rotate(tilt);
      ctx.scale(sx, 1.15);
      ctx.font = lg.font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = fill;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };
    paint(lg, BASE, 0, 0);
    // the hot band: only where the letters already are
    lg.globalCompositeOperation = 'source-atop';
    lg.fillStyle = CORE;
    lg.save();
    lg.translate(C / 2, C / 2);
    lg.rotate(tilt);
    lg.fillRect(-C, -C, C * 2, C - 14);
    lg.restore();
    lg.globalCompositeOperation = 'source-over';
    cell(i, () => {
      g.translate(-C / 2, -C / 2);
      // ink outline: the word stamped round in eight directions, then the dark drop
      g.save();
      g.lineJoin = 'round';
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        g.save();
        g.translate(Math.cos(a) * 5, Math.sin(a) * 5);
        g.translate(C / 2, C / 2);
        g.rotate(tilt);
        g.scale(sx, 1.15);
        g.font = lg.font;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = INK;
        g.fillText(text, 0, 0);
        g.restore();
      }
      g.restore();
      paint(g, SHADE, 4, 5);
      g.drawImage(L, 0, 0);
    });
  };
  word(Sprite.krak, 'KRAK', -0.14);
  word(Sprite.shnk, 'SHNK', 0.1);
  word(Sprite.wham, 'WHAM', -0.08);
  word(Sprite.vwoom, 'VWOOM', 0.12);

  // ===== the combat set ===========================================================================
  const poly = (pts: number[][]) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  const line = (pts: number[][]) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  };
  /** A filled shape with an ink outline of `pad` pixels. */
  const inked = (pts: number[][], fill: string, pad = 5) => {
    g.lineJoin = 'miter';
    g.strokeStyle = INK;
    g.lineWidth = pad * 2;
    poly(pts);
    g.stroke();
    g.fillStyle = fill;
    poly(pts);
    g.fill();
  };
  /** Strokes laid over each other: ink, paint, and (optionally) a hot core. */
  const stroked = (pts: number[][], w: number, core = true, join: CanvasLineJoin = 'miter') => {
    g.lineJoin = join;
    for (const [col, k] of [
      [INK, 1],
      [BASE, 0.54],
      [CORE, 0.22],
    ] as const) {
      if (col === CORE && !core) continue;
      g.strokeStyle = col;
      g.lineWidth = w * k;
      line(pts);
      g.stroke();
    }
  };
  // lightning: a forked arc from -X to +X; each frame is a fresh drawing of it
  for (let f = 0; f < 3; f++)
    cell(Sprite.bolt + f, () => {
      const main: number[][] = [];
      for (let i = 0; i <= 7; i++) main.push([-56 + i * 16, i === 0 || i === 7 ? 0 : (rnd() - 0.5) * 38]);
      const k = 2 + f,
        up = f % 2 ? -1 : 1;
      const [bx, by] = main[k];
      const y1 = Math.max(-56, Math.min(56, by + up * 20)),
        y2 = Math.max(-58, Math.min(58, by + up * (34 + rnd() * 12)));
      const fork = [main[k], [bx + 11, y1], [bx + 24, y1 + up * 3], [bx + 36, y2]];
      const twig = [
        main[5 - f],
        [main[5 - f][0] + 9, main[5 - f][1] - up * 15],
        [main[5 - f][0] + 22, main[5 - f][1] - up * 22],
      ];
      stroked(main, 13);
      stroked(fork, 9.5);
      stroked(twig, 7.5, false);
    });
  // ice shard: a long faceted crystal
  cell(Sprite.shard, () => {
    inked(
      [
        [-54, 1],
        [-22, -14],
        [28, -10],
        [57, 0],
        [26, 11],
        [-20, 13],
      ],
      BASE,
    );
    g.fillStyle = SHADE;
    poly([
      [-54, 1],
      [57, 0],
      [26, 11],
      [-20, 13],
    ]);
    g.fill();
    g.fillStyle = CORE;
    poly([
      [-22, -14],
      [28, -10],
      [40, -5],
      [-30, -6],
    ]);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2;
    line([
      [-22, -14],
      [-8, 0],
      [-20, 13],
    ]);
    g.stroke();
  });
  // frost crystal: six arms with barbs; the second frame is larger and hollow at the heart
  for (let f = 0; f < 2; f++)
    cell(Sprite.frost + f, () => {
      const R = f === 0 ? 38 : 56,
        r0 = f === 0 ? 0 : 15;
      const arms: number[][][] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.26;
        const c = Math.cos(a),
          s2 = Math.sin(a);
        arms.push([
          [c * r0, s2 * r0],
          [c * R, s2 * R],
        ]);
        for (const [at, len] of [
          [0.5, 0.3],
          [0.76, 0.2],
        ]) {
          for (const side of [-1, 1]) {
            const b = a + side * 0.9;
            arms.push([
              [c * R * at, s2 * R * at],
              [c * R * at + Math.cos(b) * R * len, s2 * R * at + Math.sin(b) * R * len],
            ]);
          }
        }
      }
      g.lineCap = 'butt';
      for (const [col, w] of [
        [INK, f === 0 ? 12 : 10],
        [BASE, f === 0 ? 6 : 4.5],
      ] as const) {
        g.strokeStyle = col;
        g.lineWidth = w;
        for (const arm of arms) {
          line(arm);
          g.stroke();
        }
      }
      if (f === 0) {
        g.fillStyle = CORE;
        spikeStar(6, 15, 7, 0, 0.26);
        g.fill();
      }
    });
  cell(Sprite.flake, () => {
    g.lineCap = 'butt';
    for (const [col, w] of [
      [INK, 15],
      [BASE, 8],
    ] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI + 0.3;
        line([
          [Math.cos(a) * 36, Math.sin(a) * 36],
          [-Math.cos(a) * 36, -Math.sin(a) * 36],
        ]);
        g.stroke();
      }
    }
    g.fillStyle = CORE;
    g.beginPath();
    g.arc(0, 0, 7, 0, Math.PI * 2);
    g.fill();
  });
  // rift: a lens torn along X, a bright rim round a dark inside; then it thins and comes apart
  for (let f = 0; f < 2; f++)
    cell(Sprite.tear + f, () => {
      const H = f === 0 ? 20 : 9,
        n = 9;
      const edge = (grow: number) => {
        const top: number[][] = [],
          bot: number[][] = [];
        for (let i = 0; i <= n; i++) {
          const u = i / n,
            x = -58 + u * 116;
          const env = Math.sin(Math.PI * u) ** 0.7;
          const jag = i % 2 ? 1 : 0.45;
          top.push([x, -(H * env * jag + (i === 0 || i === n ? 0 : grow))]);
          bot.push([x + 5, H * env * (1.45 - jag) + (i === 0 || i === n ? 0 : grow)]);
        }
        return [...top, ...bot.reverse()];
      };
      g.lineJoin = 'miter';
      g.fillStyle = INK;
      poly(edge(6));
      g.fill();
      g.fillStyle = BASE;
      poly(edge(1.5));
      g.fill();
      g.fillStyle = SHADE;
      poly(edge(f === 0 ? -5 : -3.2));
      g.fill();
      if (f === 1) {
        // it breaks into pieces as it closes
        g.globalCompositeOperation = 'destination-out';
        for (const x of [-22, 16]) {
          g.beginPath();
          g.moveTo(x - 5, -30);
          g.lineTo(x + 6, -30);
          g.lineTo(x + 1, 30);
          g.lineTo(x - 8, 30);
          g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      }
    });
  // implosion: wedges pointing in at an empty centre
  cell(Sprite.implode, () => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + (i % 2) * 0.12;
      const r1 = 58 - ((i * 3) % 4) * 4,
        r0 = 15 + ((i * 7) % 3) * 4,
        w = 0.2;
      const tri = [
        [Math.cos(a) * r0, Math.sin(a) * r0],
        [Math.cos(a - w) * r1, Math.sin(a - w) * r1],
        [Math.cos(a + w) * r1, Math.sin(a + w) * r1],
      ];
      inked(tri, i % 3 === 0 ? BASE : SHADE, 3.5);
    }
  });
  cell(Sprite.mote, () => {
    g.fillStyle = INK;
    blob(0, 0, 42);
    g.fill();
    g.fillStyle = BASE;
    blob(0, 0, 35);
    g.fill();
    g.fillStyle = SHADE;
    blob(2, 3, 25);
    g.fill();
  });
  // a streak of light along +X: a fine tapered line with a four-point flare at its head
  cell(Sprite.ray, () => {
    const sliver = (grow: number) => [
      [-58 - grow, 0],
      [18, -5 - grow],
      [58 + grow, 0],
      [18, 5 + grow],
    ];
    const flare = (R: number, r: number) => {
      const pts: number[][] = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2,
          rr = i % 2 ? r : i % 4 === 0 ? R : R * 0.62;
        pts.push([24 + Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      return pts;
    };
    g.fillStyle = INK;
    poly(sliver(4));
    g.fill();
    poly(flare(30, 9));
    g.fill();
    g.fillStyle = BASE;
    poly(sliver(0));
    g.fill();
    poly(flare(25, 6));
    g.fill();
    g.fillStyle = CORE;
    poly(sliver(-2.4));
    g.fill();
    poly(flare(16, 4));
    g.fill();
  });
  // halo: a clean drawn ring, then a thinner one carrying tick marks
  for (let f = 0; f < 2; f++)
    cell(Sprite.halo + f, () => {
      const R = f === 0 ? 47 : 50;
      for (const [col, w] of [
        [INK, f === 0 ? 15 : 9],
        [BASE, f === 0 ? 9 : 4.5],
        [CORE, f === 0 ? 3 : 0],
      ] as const) {
        if (!w) continue;
        g.strokeStyle = col;
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, R, 0, Math.PI * 2);
        g.stroke();
      }
      if (f === 1)
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          for (const [col, w] of [
            [INK, 7],
            [BASE, 3],
          ] as const) {
            g.strokeStyle = col;
            g.lineWidth = w;
            line([
              [Math.cos(a) * 38, Math.sin(a) * 38],
              [Math.cos(a) * 43, Math.sin(a) * 43],
            ]);
            g.stroke();
          }
        }
    });
  // sunburst: long and short rays round a hot centre
  cell(Sprite.sunburst, () => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2,
        long = i % 2 === 0;
      const r1 = long ? 59 : 40,
        w = long ? 0.07 : 0.055;
      const tri = (grow: number) => [
        [Math.cos(a) * (r1 + grow), Math.sin(a) * (r1 + grow)],
        [Math.cos(a - w) * 13 - Math.sin(a) * grow * 0.4, Math.sin(a - w) * 13 + Math.cos(a) * grow * 0.4],
        [Math.cos(a + w) * 13 + Math.sin(a) * grow * 0.4, Math.sin(a + w) * 13 - Math.cos(a) * grow * 0.4],
      ];
      g.fillStyle = INK;
      poly(tri(3.5));
      g.fill();
      g.fillStyle = long ? CORE : BASE;
      poly(tri(0));
      g.fill();
    }
    g.fillStyle = INK;
    g.beginPath();
    g.arc(0, 0, 19, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = BASE;
    g.beginPath();
    g.arc(0, 0, 15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = CORE;
    g.beginPath();
    g.arc(0, 0, 10, 0, Math.PI * 2);
    g.fill();
  });
  // cut mark: a bold tapered cut with two speed nicks beside it
  cell(Sprite.cutmark, () => {
    const cut = (grow: number) => [
      [-60 - grow, 2],
      [-14, -12 - grow],
      [60 + grow, -3],
      [60 + grow, 1],
      [-10, 10 + grow],
    ];
    g.fillStyle = INK;
    poly(cut(4.5));
    g.fill();
    g.fillStyle = BASE;
    poly(cut(0));
    g.fill();
    g.fillStyle = CORE;
    poly([
      [-46, 0],
      [-14, -8],
      [52, -2],
      [-12, 2],
    ]);
    g.fill();
    for (const [x0, x1, y] of [
      [-30, 22, -24],
      [-4, 44, 22],
    ]) {
      stroked(
        [
          [x0, y],
          [x1, y - 3],
        ],
        8,
        false,
        'round',
      );
    }
  });
  // stagger: an angular fan of spikes thrown one way (the knock a guardian takes)
  cell(Sprite.stagger, () => {
    const O = [-44, 0];
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 1.75,
        len = 62 + ((i * 5) % 3) * 16 - Math.abs(i - 3) * 6,
        w = 0.105;
      const tri = (grow: number) => [
        [O[0] + Math.cos(a) * (len + grow), O[1] + Math.sin(a) * (len + grow)],
        [O[0] + Math.cos(a - w) * 16 - grow * 0.6, O[1] + Math.sin(a - w) * 16],
        [O[0] + Math.cos(a + w) * 16 - grow * 0.6, O[1] + Math.sin(a + w) * 16],
      ];
      g.fillStyle = INK;
      poly(tri(4));
      g.fill();
      g.fillStyle = i % 2 ? BASE : CORE;
      poly(tri(0));
      g.fill();
    }
    g.save();
    g.translate(O[0] + 6, O[1]);
    g.fillStyle = INK;
    spikeStar(6, 22, 11, 0.1, 0.2);
    g.fill();
    g.fillStyle = CORE;
    spikeStar(6, 16, 7, 0.1, 0.2);
    g.fill();
    g.restore();
  });
  // halftone: a disc of dots, large at the heart and dwindling to nothing (no ink: it is a tone)
  cell(Sprite.halftone, () => {
    g.fillStyle = BASE;
    const step = 11.5;
    for (let iy = -7; iy <= 7; iy++)
      for (let ix = -7; ix <= 7; ix++) {
        // a 45-degree screen
        const x = (ix + iy) * step * 0.7071,
          y = (iy - ix) * step * 0.7071;
        const d = Math.hypot(x, y);
        const r = 5.6 * (1 - d / 60);
        if (r < 0.9) continue;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
  });
  // speed lines: parallel strokes of different weight and length
  cell(Sprite.speed, () => {
    const rows = [
      [-50, 40, -42, 5],
      [-20, 58, -28, 8],
      [-58, 10, -14, 6],
      [-36, 56, 0, 10],
      [-56, 26, 15, 6],
      [-10, 58, 29, 8],
      [-44, 34, 43, 5],
    ];
    for (const [x0, x1, y, w] of rows) {
      const bar = (grow: number) => [
        [x0 - grow, y],
        [x1, y - w / 2 - grow],
        [x1 + grow, y + w / 2 + grow],
      ];
      g.fillStyle = INK;
      poly(bar(3));
      g.fill();
      g.fillStyle = BASE;
      poly(bar(0));
      g.fill();
    }
  });
  // masonry: a faceted lump with a shaded face
  cell(Sprite.chunk, () => {
    const pts = [
      [-38, -10],
      [-14, -40],
      [26, -34],
      [44, -4],
      [30, 34],
      [-12, 42],
      [-40, 22],
    ];
    inked(pts, BASE, 5.5);
    g.fillStyle = SHADE;
    poly([
      [44, -4],
      [30, 34],
      [-12, 42],
      [-40, 22],
      [-4, 8],
    ]);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 3;
    line([
      [-38, -10],
      [-4, 8],
      [44, -4],
    ]);
    g.stroke();
    line([
      [-4, 8],
      [-12, 42],
    ]);
    g.stroke();
  });
  cell(Sprite.splinter, () => {
    const pts = [
      [-57, 4],
      [-34, -7],
      [-6, -3],
      [16, -11],
      [57, -2],
      [30, 5],
      [8, 4],
      [-8, 10],
      [-30, 7],
    ];
    inked(pts, BASE, 4.5);
    g.fillStyle = SHADE;
    poly([
      [-57, 4],
      [57, -2],
      [30, 5],
      [8, 4],
      [-8, 10],
      [-30, 7],
    ]);
    g.fill();
  });
  cell(Sprite.pane, () => {
    const pts = [
      [-40, 30],
      [-12, -46],
      [46, 8],
      [10, 42],
    ];
    inked(pts, BASE, 4);
    g.fillStyle = CORE;
    poly([
      [-12, -46],
      [46, 8],
      [36, 14],
      [-14, -30],
    ]);
    g.fill();
    g.fillStyle = SHADE;
    poly([
      [-40, 30],
      [-22, 6],
      [10, 42],
    ]);
    g.fill();
  });
  cell(Sprite.scrap, () => {
    inked(
      [
        [-44, -18],
        [2, -34],
        [10, 8],
        [-36, 26],
      ],
      BASE,
      5,
    );
    inked(
      [
        [2, -34],
        [44, -10],
        [40, 28],
        [10, 8],
      ],
      SHADE,
      5,
    );
    g.strokeStyle = CORE;
    g.lineWidth = 4;
    line([
      [-40, -15],
      [0, -29],
    ]);
    g.stroke();
  });
  // a bank of dust: wide and low, flat along the ground; the second frame is thinner and breaking
  for (let f = 0; f < 2; f++)
    cell(Sprite.dustwall + f, () => {
      const lobes: number[][] = [];
      for (let i = 0; i < 7; i++) {
        const x = -48 + i * 16 + (f ? (i - 3) * 2.5 : 0);
        const r = (15 + ((i * 5) % 3) * 4.5) * (f ? 0.78 : 1);
        lobes.push([x, 16 - r * 0.72 - ((i * 3) % 2) * 5 - (f ? 4 : 0), r]);
      }
      g.save();
      g.beginPath();
      g.rect(-64, -64, 128, 64 + 25);
      g.clip();
      lobeSet(lobes, INK, 4.5);
      g.fillStyle = INK;
      g.fillRect(-58, 14, 116, 11);
      lobeSet(lobes, BASE, 0);
      g.fillStyle = BASE;
      g.fillRect(-54, 10, 108, 11);
      g.fillStyle = SHADE;
      for (const [x, y, r] of lobes) {
        g.save();
        blob(x, y, r);
        g.clip();
        g.beginPath();
        g.arc(x + r * 0.3, y + r * 0.9, r * 0.95, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      g.fillRect(-54, 15, 108, 6);
      g.restore();
      if (f === 1) {
        g.globalCompositeOperation = 'destination-out';
        for (const x of [-30, 2, 31]) {
          g.beginPath();
          g.ellipse(x, 6, 5, 13, 0.3, 0, Math.PI * 2);
          g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      }
    });
  // settling dust: a soft cloud that opens up and drifts apart into wisps
  for (let f = 0; f < 3; f++)
    cell(Sprite.settle + f, () => {
      const base = [
        [-24, 6, 24],
        [6, 12, 27],
        [-4, -14, 25],
        [28, -6, 20],
        [-32, -12, 16],
        [14, -24, 15],
      ];
      const spread = 1 + f * 0.22,
        size = 1 - f * 0.17;
      const pts = base.map(([x, y, r]) => [x * spread, y * spread, r * size]);
      lobeSet(pts, INK, 3);
      lobeSet(pts, BASE, 0);
      g.fillStyle = SHADE;
      for (const [x, y, r] of pts) {
        g.save();
        blob(x, y, r);
        g.clip();
        g.beginPath();
        g.arc(x + r * 0.35, y + r * 0.9, r * 0.92, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      if (f > 0) {
        g.globalCompositeOperation = 'destination-out';
        for (const [x, y, r] of pts.slice(0, f === 1 ? 3 : 6)) {
          g.beginPath();
          g.arc(x * 0.7 + 4, y * 0.7 - 3, r * (f === 1 ? 0.3 : 0.48), 0, Math.PI * 2);
          g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      }
    });
  // cracks running out across the ground from a point
  cell(Sprite.crack, () => {
    g.lineCap = 'butt';
    const arms: number[][][] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.2,
        len = 34 + ((i * 5) % 4) * 7;
      const arm: number[][] = [[0, 0]];
      for (let k = 1; k <= 3; k++) {
        const b = a + (k % 2 ? 0.26 : -0.2) * (i % 2 ? 1 : -1);
        arm.push([Math.cos(b) * len * (k / 3), Math.sin(b) * len * (k / 3)]);
      }
      arms.push(arm);
    }
    for (const [col, w] of [
      [INK, 9],
      [BASE, 3],
    ] as const) {
      g.strokeStyle = col;
      g.lineJoin = 'miter';
      for (const arm of arms) {
        g.lineWidth = w;
        line(arm);
        g.stroke();
      }
    }
  });
  // ground ring: a heavy ring, a dashed ring inside it, and ticks thrown outward
  cell(Sprite.gring, () => {
    for (const [col, w] of [
      [INK, 15],
      [BASE, 9],
      [CORE, 3],
    ] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, 45, 0, Math.PI * 2);
      g.stroke();
    }
    for (const [col, w] of [
      [INK, 8],
      [BASE, 3.5],
    ] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2 + 0.1;
        g.beginPath();
        g.arc(0, 0, 29, a0, a0 + 0.5);
        g.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.5;
        line([
          [Math.cos(a) * 54, Math.sin(a) * 54],
          [Math.cos(a) * 61, Math.sin(a) * 61],
        ]);
        g.stroke();
      }
    }
  });
  cell(Sprite.fleck, () => {
    const pts = [
      [-32, 20],
      [36, 6],
      [-8, -34],
    ];
    inked(pts, BASE, 5.5);
    g.fillStyle = SHADE;
    poly([
      [-32, 20],
      [36, 6],
      [2, 4],
    ]);
    g.fill();
  });
  cell(Sprite.zap, () => {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5,
        c = Math.cos(a),
        s2 = Math.sin(a),
        len = 40 + (i % 2) * 14;
      stroked(
        [
          [c * 6, s2 * 6],
          [c * len * 0.42 - s2 * 9, s2 * len * 0.42 + c * 9],
          [c * len * 0.68 + s2 * 7, s2 * len * 0.68 - c * 7],
          [c * len, s2 * len],
        ],
        11,
      );
    }
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

export interface StickerOpts {
  /** First sprite cell and how many frames to play through over the lifetime. */
  sprite: number;
  frames?: number;
  size: number;
  /** Final size as a multiple of the start size (sprites pop out fast, then settle). */
  grow?: number;
  life?: number;
  /** Lie flat on this surface normal. Omit for a camera-facing sprite. */
  normal?: THREE.Vector3;
  /** Rotation in the sprite's plane (radians). For flat sprites, 0 points the sprite's +X along `along`. */
  rot?: number;
  along?: THREE.Vector3;
  vel?: THREE.Vector3;
  gravity?: number;
  drag?: number;
  alpha?: number;
  /** Stretch along the sprite's X axis. */
  stretch?: number;
  /** Seconds before it appears (it waits where it was spawned): stages an effect in beats. */
  delay?: number;
  /** Turn rate in the sprite's plane (radians per second; camera-facing sprites only). */
  spin?: number;
}

interface Sticker {
  life: number;
  max: number;
  sprite: number;
  frames: number;
  size: number;
  grow: number;
  flat: boolean;
  rot: number;
  alpha: number;
  stretch: number;
  gravity: number;
  drag: number;
  delay: number;
  spin: number;
  p: THREE.Vector3;
  v: THREE.Vector3;
  ax: THREE.Vector3;
  ay: THREE.Vector3;
  c: THREE.Color;
}

const _n = new THREE.Vector3();
const _t = new THREE.Vector3();
const _r = new THREE.Vector3();
const _u = new THREE.Vector3();

/** Pooled illustrated sprites, world-space, drawn in one instanced call. */
export class Stickers {
  readonly mesh: THREE.Mesh;
  private pool: Sticker[] = [];
  private geo: THREE.InstancedBufferGeometry;
  private mat: THREE.ShaderMaterial;
  private tex: THREE.Texture;
  private aPos: THREE.InstancedBufferAttribute;
  private aX: THREE.InstancedBufferAttribute;
  private aY: THREE.InstancedBufferAttribute;
  private aCol: THREE.InstancedBufferAttribute;
  private aCell: THREE.InstancedBufferAttribute;
  private next = 0;
  private live = 0;

  constructor(private n = 420) {
    this.tex = paintSheet();
    const geo = (this.geo = new THREE.InstancedBufferGeometry());
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
    );
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (size: number) =>
      new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPos', (this.aPos = attr(3)));
    geo.setAttribute('aX', (this.aX = attr(3)));
    geo.setAttribute('aY', (this.aY = attr(3)));
    geo.setAttribute('aCol', (this.aCol = attr(4)));
    geo.setAttribute('aCell', (this.aCell = attr(1)));
    geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uMap: { value: this.tex }, uMode: { value: 0 }, uTime: worldUniforms.uTime },
      vertexShader: /* glsl */ `
        attribute vec3 aPos, aX, aY; attribute vec4 aCol; attribute float aCell;
        varying vec2 vUv; varying vec4 vCol;
        void main() {
          vec2 c = vec2(mod(aCell, 8.0), floor(aCell / 8.0));
          // cell (col, row) counted from the sheet's top-left; +Y on the quad is the top of the cell
          // (the canvas texture is flipped on upload, so canvas-down is uv-down)
          vUv = vec2((c.x + position.x + 0.5) * 0.125, 1.0 - (c.y + 0.5 - position.y) * 0.125);
          vCol = aCol;
          gl_Position = projectionMatrix * viewMatrix * vec4(aPos + aX * position.x + aY * position.y, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uMode, uTime;
        varying vec2 vUv; varying vec4 vCol;
        void main() {
          vec2 uv = vUv;
          // pixel universes: the drawn sprite becomes a 12x12 block of texels
          if (uMode > 2.5 && uMode < 3.5) uv = (floor(uv * 96.0) + 0.5) / 96.0;
          vec4 t = texture2D(uMap, uv);
          float a = t.a * vCol.a;
          if (a < 0.02) discard;
          // three tones from one colour. The sheet marks them: red = paint (ink where it is 0),
          // a low green = the shade band, a low blue = the hot core.
          float paint = smoothstep(0.2, 0.9, t.r);
          float shade = (1.0 - smoothstep(0.6, 0.9, t.g)) * paint;
          float core = (1.0 - smoothstep(0.25, 0.75, t.b)) * paint * (1.0 - shade);
          vec3 base = vCol.rgb;
          vec3 dark = mix(base * 0.36, vec3(0.13, 0.05, 0.11), 0.4);
          vec3 hot = mix(base, vec3(1.0, 0.97, 0.74), 0.82);
          vec3 col = mix(vec3(0.043, 0.051, 0.078), base, paint);
          col = mix(col, dark, shade);
          col = mix(col, hot, core);
          if (uMode > 0.5 && uMode < 1.5) {
            // light: no ink, it glows; the core burns white, the shade band is a dim halo
            col = base * (0.5 + 1.9 * t.r) * (1.0 - 0.6 * shade) + vec3(1.0, 0.97, 0.9) * core * 1.1;
          } else if (uMode > 1.5 && uMode < 2.5) {
            // ink on paper: the shade band is solid black (heavy spot blacks), the rest is paper
            col = mix(vec3(0.035, 0.035, 0.045), vec3(0.955, 0.94, 0.9), step(0.5, t.r) * (1.0 - step(0.5, shade)));
          } else if (uMode > 3.5) col = mix(col, col.gbr, step(0.5, fract(uv.y * 80.0 + uTime * 6.0)));
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    for (let i = 0; i < n; i++)
      this.pool.push({
        life: 0,
        max: 1,
        sprite: 0,
        frames: 1,
        size: 1,
        grow: 1,
        flat: false,
        rot: 0,
        alpha: 1,
        stretch: 1,
        gravity: 0,
        drag: 0,
        delay: 0,
        spin: 0,
        p: new THREE.Vector3(),
        v: new THREE.Vector3(),
        ax: new THREE.Vector3(),
        ay: new THREE.Vector3(),
        c: new THREE.Color(),
      });
  }

  spawn(pos: THREE.Vector3, color: THREE.Color, o: StickerOpts) {
    const s = this.pool[this.next];
    this.next = (this.next + 1) % this.n;
    s.max = o.life ?? 0.4;
    s.life = s.max;
    s.sprite = o.sprite;
    s.frames = o.frames ?? 1;
    s.size = o.size;
    s.grow = o.grow ?? 1;
    s.rot = o.rot ?? 0;
    s.alpha = o.alpha ?? 1;
    s.stretch = o.stretch ?? 1;
    s.gravity = o.gravity ?? 0;
    s.drag = o.drag ?? 0;
    s.delay = o.delay ?? 0;
    s.spin = o.spin ?? 0;
    s.p.copy(pos);
    if (o.vel) s.v.copy(o.vel);
    else s.v.set(0, 0, 0);
    s.c.copy(color);
    s.flat = !!o.normal;
    if (o.normal) {
      // build the sprite's plane: X along `along` (projected), Y perpendicular, both in the surface
      _n.copy(o.normal).normalize();
      if (o.along && o.along.lengthSq() > 1e-6) _t.copy(o.along);
      else _t.set(Math.abs(_n.y) > 0.9 ? 1 : 0, Math.abs(_n.y) > 0.9 ? 0 : 1, 0);
      _t.addScaledVector(_n, -_t.dot(_n));
      if (_t.lengthSq() < 1e-6) _t.set(1, 0, 0).addScaledVector(_n, -_n.x);
      _t.normalize();
      _u.crossVectors(_n, _t);
      const cs = Math.cos(s.rot),
        sn = Math.sin(s.rot);
      s.ax.copy(_t).multiplyScalar(cs).addScaledVector(_u, sn);
      s.ay.copy(_u).multiplyScalar(cs).addScaledVector(_t, -sn);
      s.p.addScaledVector(_n, 0.02); // sit just off the surface
    }
    this.live = Math.max(this.live, 1);
  }

  /** Live sprites (visual tests): which sprite, where, and how big it is and will get. */
  debugLive(): { sprite: number; size: number; grow: number; flat: boolean; p: [number, number, number] }[] {
    return this.pool
      .filter((s) => s.life > 0)
      .map((s) => ({ sprite: s.sprite, size: s.size, grow: s.grow, flat: s.flat, p: [s.p.x, s.p.y, s.p.z] }));
  }

  /**
   * The painted sprite sheet as a PNG data URL (visual tests and the art docs): half 0 is the
   * movement and destruction set (rows 0..3), half 1 the combat set (rows 4..7).
   */
  sheetDataUrl(half = 0): string {
    const src = this.tex.image as HTMLCanvasElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height / 2;
    out.getContext('2d')!.drawImage(src, 0, -half * out.height);
    return out.toDataURL('image/png');
  }

  /** How many sprites are alive or waiting for their beat (budget checks, tests). */
  get liveCount() {
    let n = 0;
    for (const s of this.pool) if (s.life > 0) n++;
    return n;
  }

  /** Drop every sprite at once (a level is being torn down). */
  clear() {
    for (const s of this.pool) s.life = 0;
    this.live = 0;
    this.geo.instanceCount = 0;
  }

  /** 0 inked sprites, 1 glowing light, 2 black-and-paper, 3 pixel blocks, 4 corrupted. */
  setMode(mode: number) {
    this.mat.uniforms.uMode.value = mode;
  }

  /** `camera` orients the camera-facing sprites. Time is stepped so motion lands on twos. */
  update(dt: number, camera: THREE.Camera) {
    if (!this.live) {
      this.geo.instanceCount = 0;
      return;
    }
    _r.setFromMatrixColumn(camera.matrixWorld, 0);
    _u.setFromMatrixColumn(camera.matrixWorld, 1);
    let k = 0,
      waiting = 0;
    const P = this.aPos.array as Float32Array,
      AX = this.aX.array as Float32Array,
      AY = this.aY.array as Float32Array,
      CO = this.aCol.array as Float32Array,
      CE = this.aCell.array as Float32Array;
    for (const s of this.pool) {
      if (s.life <= 0) continue;
      if (s.delay > 0) {
        // waiting for its beat: it counts as live but is not drawn yet
        s.delay -= dt;
        waiting++;
        continue;
      }
      s.life -= dt;
      if (s.life <= 0) continue;
      s.rot += s.spin * dt;
      s.v.y -= s.gravity * dt;
      if (s.drag) s.v.multiplyScalar(Math.max(0, 1 - s.drag * dt));
      s.p.addScaledVector(s.v, dt);
      // age snaps to 12 fps steps: size and frame change together, like drawn frames
      const age = 1 - s.life / s.max;
      const stepped = Math.min(
        1,
        Math.floor(age * s.max * STEP_FPS + 1) / Math.max(1, Math.ceil(s.max * STEP_FPS)),
      );
      const e = 1 - (1 - stepped) * (1 - stepped);
      const size = s.size * (1 + (s.grow - 1) * e);
      const frame = s.sprite + Math.min(s.frames - 1, Math.floor(stepped * s.frames));
      let ax = s.ax,
        ay = s.ay;
      if (!s.flat) {
        const cs = Math.cos(s.rot),
          sn = Math.sin(s.rot);
        ax = _n.copy(_r).multiplyScalar(cs).addScaledVector(_u, sn);
        ay = _t.copy(_u).multiplyScalar(cs).addScaledVector(_r, -sn);
      }
      const j = k * 3;
      P[j] = s.p.x;
      P[j + 1] = s.p.y;
      P[j + 2] = s.p.z;
      AX[j] = ax.x * size * s.stretch;
      AX[j + 1] = ax.y * size * s.stretch;
      AX[j + 2] = ax.z * size * s.stretch;
      AY[j] = ay.x * size;
      AY[j + 1] = ay.y * size;
      AY[j + 2] = ay.z * size;
      CO[k * 4] = s.c.r;
      CO[k * 4 + 1] = s.c.g;
      CO[k * 4 + 2] = s.c.b;
      // hold solid, then drop out over the last third
      CO[k * 4 + 3] = s.alpha * Math.min(1, (1 - stepped) * 3 + 0.001);
      CE[k] = frame;
      k++;
    }
    this.live = k + waiting;
    this.geo.instanceCount = k;
    this.aPos.needsUpdate =
      this.aX.needsUpdate =
      this.aY.needsUpdate =
      this.aCol.needsUpdate =
      this.aCell.needsUpdate =
        true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.tex.dispose();
    this.mesh.removeFromParent();
  }
}

// ---------------------------------------------------------------------------------------
/** Pooled point sprites: dust puffs, sparks and shards. Diamond-shaped for a graphic look. */
export class Sparks {
  readonly points: THREE.Points;
  private n: number;
  private pos: Float32Array;
  private vel: Float32Array;
  private col: Float32Array;
  private data: Float32Array; // size, life01
  private life: Float32Array;
  private max: Float32Array;
  private grav: Float32Array;
  private next = 0;
  private alive = 0;
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;
  private seed = 1;

  constructor(n = 420) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.data = new Float32Array(n * 2);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    this.grav = new Float32Array(n);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aData', new THREE.BufferAttribute(this.data, 2).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 600 } },
      vertexShader: /* glsl */ `
        attribute vec3 color; attribute vec2 aData;
        uniform float uScale;
        varying vec3 vColor; varying float vLife;
        void main() {
          vColor = color; vLife = aData.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aData.y <= 0.0 ? 0.0 : aData.x * uScale / max(0.3, -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vColor; varying float vLife;
        void main() {
          vec2 p = abs(gl_PointCoord - 0.5);
          float d = p.x + p.y + min(p.x, p.y) * 2.6;   // four-point glint
          float a = step(d, 0.5) * step(0.12, vLife);
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vColor, vec3(1.0), step(d, 0.2)) * 1.5, a);
        }`,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  /** Small deterministic generator: effects never touch Math.random (keeps replays comparable). */
  private rnd() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  setViewportHeight(h: number) {
    this.mat.uniforms.uScale.value = h * 0.9;
  }

  emit(
    p: THREE.Vector3,
    dir: THREE.Vector3,
    count: number,
    color: THREE.Color,
    o: { speed?: number; spread?: number; life?: number; size?: number; gravity?: number } = {},
  ) {
    const speed = o.speed ?? 3,
      spread = o.spread ?? 1,
      life = o.life ?? 0.5,
      size = o.size ?? 0.05;
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.n;
      const j = i * 3;
      this.pos[j] = p.x + (this.rnd() - 0.5) * 0.1;
      this.pos[j + 1] = p.y + (this.rnd() - 0.5) * 0.1;
      this.pos[j + 2] = p.z + (this.rnd() - 0.5) * 0.1;
      const s = speed * (0.4 + this.rnd() * 0.8);
      this.vel[j] = dir.x * s + (this.rnd() - 0.5) * spread * speed;
      this.vel[j + 1] = dir.y * s + (this.rnd() - 0.5) * spread * speed;
      this.vel[j + 2] = dir.z * s + (this.rnd() - 0.5) * spread * speed;
      this.col[j] = color.r;
      this.col[j + 1] = color.g;
      this.col[j + 2] = color.b;
      this.max[i] = life * (0.6 + this.rnd() * 0.7);
      this.life[i] = this.max[i];
      this.data[i * 2] = size * (0.6 + this.rnd() * 0.8);
      this.data[i * 2 + 1] = 1;
      this.grav[i] = o.gravity ?? 9;
    }
    this.alive = Math.max(this.alive, 1);
  }

  update(dt: number) {
    if (!this.alive) return;
    let alive = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) {
        this.data[i * 2 + 1] = 0;
        continue;
      }
      alive++;
      this.vel[j + 1] -= this.grav[i] * dt;
      const drag = 1 - Math.min(1, dt * 1.8);
      this.vel[j] *= drag;
      this.vel[j + 2] *= drag;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      this.data[i * 2 + 1] = this.life[i] / this.max[i];
    }
    this.alive = alive;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aData.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  /** Drop every particle at once (a level is being torn down). */
  clear() {
    this.life.fill(0);
    for (let i = 0; i < this.n; i++) this.data[i * 2 + 1] = 0;
    this.alive = 0;
    this.geo.attributes.aData.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.points.removeFromParent();
  }
}

// ---------------------------------------------------------------------------------------
/** Ambient drifting motes: positions wrap inside a box that follows the camera. */
export class Motes {
  readonly points: THREE.Points;
  private mat: THREE.ShaderMaterial;

  constructor(count: number, color: number, size: number, rise: number) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) {
      const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
      pos[i] = x - Math.floor(x);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: worldUniforms.uTime,
        uColor: { value: new THREE.Color(color) },
        uSize: { value: size },
        uRise: { value: rise },
        uScale: { value: 600 },
      },
      vertexShader: /* glsl */ `
        uniform float uTime, uSize, uRise, uScale;
        varying float vA;
        void main() {
          vec3 box = vec3(60.0, 34.0, 60.0);
          vec3 p = position * box;
          p.y += uTime * uRise * (0.5 + position.x);
          p.x += sin(uTime * 0.3 + position.z * 20.0) * 1.2;
          p.z += cos(uTime * 0.23 + position.x * 20.0) * 1.2;
          // wrap around the camera
          p = mod(p - cameraPosition + box * 0.5, box) - box * 0.5 + cameraPosition;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          vA = smoothstep(30.0, 14.0, d) * smoothstep(0.6, 2.5, d) * (0.5 + 0.5 * sin(uTime * 1.3 + position.y * 40.0));
          gl_PointSize = uSize * (0.6 + position.y) * uScale / max(0.5, d);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vA;
        void main() {
          vec2 p = abs(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.2, p.x + p.y) * vA;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor * 1.5, a * 0.8);
        }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
  }

  setViewportHeight(h: number) {
    this.mat.uniforms.uScale.value = h * 0.9;
  }

  dispose() {
    this.points.geometry.dispose();
    this.mat.dispose();
    this.points.removeFromParent();
  }
}
