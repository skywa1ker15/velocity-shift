/**
 * The story panels' drawing kit: original SVG pieces in the game's inked comic style (flat fills,
 * heavy ink outlines, halftone screens), composed into panels by panelArt.tsx.
 *
 * Every panel is drawn on a 1600 × 800 board. Pieces are placed by fixed numbers or by a seeded
 * generator (`seq`): nothing random, nothing redrawn over time. Parallax: a panel's layers are
 * `<Layer d>` groups; the player's camera moves each by its depth (story.css), so near layers slide
 * further than far ones.
 */
import type { CSSProperties, ReactNode } from 'react';

export const W = 1600;
export const H = 800;
export const INK = '#14171f';

/** A fixed sequence of numbers in [0, 1) from a seed (an LCG): the same picture every time. */
export function seq(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Inked outline props. */
export const inked = (
  w = 5,
): { stroke: string; strokeWidth: number; strokeLinejoin: 'round'; strokeLinecap: 'round' } => ({
  stroke: INK,
  strokeWidth: w,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
});

/** A parallax layer: `d` 0 is the far sky (still), 1 the near foreground. */
export function Layer({ d, children }: { d: number; children: ReactNode }) {
  return (
    <g className="pl" style={{ '--d': d } as CSSProperties}>
      {children}
    </g>
  );
}

/** Shared patterns for one panel (ids prefixed by `u`): dots, fine dots, hatching. */
export function Patterns({
  u,
  dot = '#000',
  dotOpacity = 0.22,
}: {
  u: string;
  dot?: string;
  dotOpacity?: number;
}) {
  return (
    <>
      <pattern
        id={u + 'dots'}
        width="14"
        height="14"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(24)"
      >
        <circle cx="7" cy="7" r="3.2" fill={dot} opacity={dotOpacity} />
      </pattern>
      <pattern
        id={u + 'fine'}
        width="9"
        height="9"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(24)"
      >
        <circle cx="4.5" cy="4.5" r="1.7" fill={dot} opacity={dotOpacity} />
      </pattern>
      <pattern
        id={u + 'hatch'}
        width="12"
        height="12"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(-35)"
      >
        <line x1="0" y1="0" x2="0" y2="12" stroke={INK} strokeWidth="2.4" opacity="0.5" />
      </pattern>
      <linearGradient id={u + 'fadeDown'} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" />
        <stop offset="1" stopColor="#000" />
      </linearGradient>
      <mask id={u + 'lower'} maskContentUnits="objectBoundingBox">
        <rect width="1" height="1" fill={`url(#${u}fadeDown)`} transform="rotate(180 0.5 0.5)" />
      </mask>
    </>
  );
}

/** A sky: a vertical gradient over the whole board, with a dot screen fading up from the horizon. */
export function Sky({ u, stops, dots = true }: { u: string; stops: [number, string][]; dots?: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id={u + 'sky'} x1="0" y1="0" x2="0" y2="1">
          {stops.map(([o, c]) => (
            <stop key={o} offset={o} stopColor={c} />
          ))}
        </linearGradient>
      </defs>
      <rect x={-200} y={-200} width={W + 400} height={H + 400} fill={`url(#${u}sky)`} />
      {dots && (
        <rect
          x={-200}
          y={H * 0.35}
          width={W + 400}
          height={H}
          fill={`url(#${u}fine)`}
          mask={`url(#${u}lower)`}
        />
      )}
    </>
  );
}

/** A low sun or moon with an inked ring and a band of halftone below its middle. */
export function Sun({
  u,
  x,
  y,
  r,
  fill,
  ring = '#fff6dc',
}: {
  u: string;
  x: number;
  y: number;
  r: number;
  fill: string;
  ring?: string;
}) {
  return (
    <g>
      <circle cx={x} cy={y} r={r * 1.45} fill={ring} opacity="0.35" />
      <circle cx={x} cy={y} r={r} fill={fill} {...inked(4)} />
      <clipPath id={u + 'sunclip'}>
        <circle cx={x} cy={y} r={r - 3} />
      </clipPath>
      <rect
        x={x - r}
        y={y + r * 0.15}
        width={r * 2}
        height={r}
        fill={`url(#${u}dots)`}
        clipPath={`url(#${u}sunclip)`}
      />
    </g>
  );
}

/** Speed lines radiating from a point (static): the comic's sense of a sudden move. */
export function SpeedLines({
  x,
  y,
  n = 36,
  r0 = 260,
  r1 = 1300,
  color = INK,
  seed = 3,
  width = 7,
}: {
  x: number;
  y: number;
  n?: number;
  r0?: number;
  r1?: number;
  color?: string;
  seed?: number;
  width?: number;
}) {
  const rnd = seq(seed);
  return (
    <g opacity="0.85">
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + rnd() * 0.08;
        const a0 = r0 * (0.8 + rnd() * 0.5);
        const w = width * (0.5 + rnd());
        const ca = Math.cos(a),
          sa = Math.sin(a);
        const px = -sa * w,
          py = ca * w;
        return (
          <polygon
            key={i}
            points={`${x + ca * a0},${y + sa * a0} ${x + ca * r1 + px},${y + sa * r1 + py} ${x + ca * r1 - px},${y + sa * r1 - py}`}
            fill={color}
          />
        );
      })}
    </g>
  );
}

/** Horizontal motion streaks (wind, a body moving fast). */
export function Streaks({
  x,
  y,
  w,
  h,
  n = 8,
  seed = 9,
  color = '#fff',
  opacity = 0.7,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  n?: number;
  seed?: number;
  color?: string;
  opacity?: number;
}) {
  const rnd = seq(seed);
  return (
    <g opacity={opacity}>
      {Array.from({ length: n }, (_, i) => {
        const yy = y + rnd() * h;
        const xx = x + rnd() * w * 0.4;
        const len = w * (0.3 + rnd() * 0.6);
        return <rect key={i} x={xx} y={yy} width={len} height={3 + rnd() * 4} rx="3" fill={color} />;
      })}
    </g>
  );
}

// ----- the city --------------------------------------------------------------------------------
/** A row of Halcyon houses: sandstone blocks with pitched tile roofs and dark windows. */
export function Skyline({
  y,
  x0 = -120,
  x1 = W + 120,
  seed,
  minH = 60,
  maxH = 160,
  minW = 70,
  maxW = 150,
  wall,
  roof,
  shade,
  line = 4,
  windows = true,
  flat = false,
}: {
  y: number;
  x0?: number;
  x1?: number;
  seed: number;
  minH?: number;
  maxH?: number;
  minW?: number;
  maxW?: number;
  wall: string;
  roof: string;
  shade?: string;
  line?: number;
  windows?: boolean;
  flat?: boolean;
}) {
  const rnd = seq(seed);
  const out: ReactNode[] = [];
  let x = x0;
  let i = 0;
  while (x < x1) {
    const w = minW + rnd() * (maxW - minW);
    const h = minH + rnd() * (maxH - minH);
    const top = y - h;
    const pitch = !flat && rnd() > 0.25;
    const rh = pitch ? 18 + rnd() * 34 : 0;
    out.push(
      <g key={i++}>
        <rect x={x} y={top} width={w} height={h + 400} fill={wall} {...inked(line)} />
        {shade && <rect x={x + w * 0.62} y={top} width={w * 0.38} height={h + 400} fill={shade} />}
        {pitch && (
          <polygon
            points={`${x - 8},${top} ${x + w / 2},${top - rh} ${x + w + 8},${top}`}
            fill={roof}
            {...inked(line)}
          />
        )}
        {windows &&
          Array.from({ length: Math.floor(h / 46) }, (_, k) => (
            <rect
              key={k}
              x={x + w * 0.22}
              y={top + 18 + k * 46}
              width={w * 0.18}
              height={20}
              fill={INK}
              opacity="0.75"
            />
          ))}
        {windows && h > 90 && (
          <rect x={x + w * 0.56} y={top + 18} width={w * 0.16} height={20} fill={INK} opacity="0.75" />
        )}
      </g>,
    );
    x += w - 2;
  }
  return <g>{out}</g>;
}

/** The aqueduct: a run of arches between two heights. */
export function Aqueduct({
  x0,
  x1,
  y,
  h,
  span = 110,
  fill,
  line = 4,
}: {
  x0: number;
  x1: number;
  y: number;
  h: number;
  span?: number;
  fill: string;
  line?: number;
}) {
  const n = Math.ceil((x1 - x0) / span);
  let d = `M${x0},${y + h} L${x0},${y} L${x1},${y} L${x1},${y + h}`;
  for (let i = n - 1; i >= 0; i--) {
    const a = x0 + i * span;
    const b = Math.min(x1, a + span);
    const pier = span * 0.18;
    d += ` L${b - pier * 0.5},${y + h} L${b - pier * 0.5},${y + 34} A${(b - a - pier) / 2},${(b - a - pier) / 2} 0 0 0 ${a + pier * 0.5},${y + 34} L${a + pier * 0.5},${y + h}`;
  }
  return <path d={d + ' Z'} fill={fill} {...inked(line)} />;
}

/** The signal spire: a tapering lattice tower with dish arms and a lit crown. */
export function Spire({
  x,
  y,
  h,
  fill,
  light = '#ffd27a',
  line = 4,
}: {
  x: number;
  y: number;
  h: number;
  fill: string;
  light?: string;
  line?: number;
}) {
  const top = y - h;
  return (
    <g>
      <polygon
        points={`${x - h * 0.07},${y} ${x - h * 0.018},${top + 40} ${x + h * 0.018},${top + 40} ${x + h * 0.07},${y}`}
        fill={fill}
        {...inked(line)}
      />
      {Array.from({ length: 6 }, (_, i) => {
        const yy = y - (i + 1) * (h / 7.5);
        const hw = h * 0.07 * (1 - (i + 1) / 8) + 6;
        return (
          <line
            key={i}
            x1={x - hw}
            y1={yy}
            x2={x + hw}
            y2={yy - h / 15}
            stroke={INK}
            strokeWidth={line * 0.6}
          />
        );
      })}
      <line x1={x} y1={top + 40} x2={x} y2={top - 10} {...inked(line)} />
      <circle cx={x} cy={top - 14} r={7} fill={light} {...inked(3)} />
      {[0.42, 0.62].map((f, i) => {
        const yy = y - h * f;
        const s = i ? -1 : 1;
        return (
          <g key={i}>
            <line x1={x} y1={yy} x2={x + s * h * 0.16} y2={yy - h * 0.04} {...inked(line)} />
            <path
              d={`M${x + s * h * 0.16 - 26},${yy - h * 0.04 - 22} q${s * 40},22 0,48 q${s * 14},-24 0,-48 Z`}
              fill="#f3ead6"
              {...inked(line * 0.8)}
            />
          </g>
        );
      })}
    </g>
  );
}

/** Pennants and a laundry line strung between two points. */
export function Laundry({
  x0,
  y0,
  x1,
  y1,
  seed,
  colors,
}: {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  seed: number;
  colors: string[];
}) {
  const rnd = seq(seed);
  const n = Math.max(3, Math.floor((x1 - x0) / 70));
  const sag = 26;
  const at = (t: number) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag];
  return (
    <g>
      <path
        d={`M${x0},${y0} Q${(x0 + x1) / 2},${(y0 + y1) / 2 + sag * 2} ${x1},${y1}`}
        fill="none"
        stroke={INK}
        strokeWidth="3"
      />
      {Array.from({ length: n }, (_, i) => {
        const t = (i + 0.5) / n;
        const [x, y] = at(t);
        const w = 30 + rnd() * 26;
        const h = 34 + rnd() * 30;
        return (
          <rect
            key={i}
            x={x - w / 2}
            y={y}
            width={w}
            height={h}
            fill={colors[i % colors.length]}
            {...inked(3)}
            transform={`rotate(${(rnd() - 0.5) * 10} ${x} ${y})`}
          />
        );
      })}
    </g>
  );
}

/** A tiled roof slope in the foreground (the near rooftops a runner stands on). */
export function RoofSlope({
  x0,
  x1,
  y,
  h,
  fill,
  tile = '#9d3f17',
  line = 6,
  lean = 0,
}: {
  x0: number;
  x1: number;
  y: number;
  h: number;
  fill: string;
  tile?: string;
  line?: number;
  lean?: number;
}) {
  const rows = Math.max(2, Math.floor(h / 34));
  return (
    <g>
      <polygon
        points={`${x0},${y + lean} ${x1},${y - lean} ${x1},${y + h + 300} ${x0},${y + h + 300}`}
        fill={fill}
        {...inked(line)}
      />
      {Array.from({ length: rows }, (_, i) => {
        const yy = y + 26 + i * 34;
        return (
          <line
            key={i}
            x1={x0 + 6}
            y1={yy + lean * (1 - 2 * 0)}
            x2={x1 - 6}
            y2={yy - lean}
            stroke={tile}
            strokeWidth="5"
          />
        );
      })}
      <line x1={x0} y1={y + lean} x2={x1} y2={y - lean} stroke={INK} strokeWidth={line + 4} />
    </g>
  );
}

// ----- figures -----------------------------------------------------------------------------------
type Pt = [number, number];
interface Skeleton {
  hip: Pt;
  neck: Pt;
  head: Pt;
  kneeA: Pt;
  footA: Pt;
  kneeB: Pt;
  footB: Pt;
  elbowA: Pt;
  handA: Pt;
  elbowB: Pt;
  handB: Pt;
}
/** Poses on a figure 100 units tall, feet at y 0, facing +x. A is the near limb. */
export const POSES: Record<'run' | 'leap' | 'stand' | 'crouch' | 'look', Skeleton> = {
  run: {
    hip: [0, -48],
    neck: [6, -78],
    head: [11, -90],
    kneeA: [17, -30],
    footA: [11, -2],
    kneeB: [-11, -30],
    footB: [-28, -17],
    elbowA: [-8, -62],
    handA: [-2, -51],
    elbowB: [16, -64],
    handB: [25, -74],
  },
  leap: {
    hip: [0, -50],
    neck: [9, -78],
    head: [15, -89],
    kneeA: [21, -47],
    footA: [31, -30],
    kneeB: [-14, -40],
    footB: [-33, -36],
    elbowA: [23, -78],
    handA: [36, -86],
    elbowB: [-12, -70],
    handB: [-27, -78],
  },
  stand: {
    hip: [0, -48],
    neck: [0, -80],
    head: [1, -91],
    kneeA: [5, -24],
    footA: [8, 0],
    kneeB: [-5, -24],
    footB: [-8, 0],
    elbowA: [9, -62],
    handA: [11, -46],
    elbowB: [-9, -62],
    handB: [-11, -46],
  },
  crouch: {
    hip: [-6, -34],
    neck: [10, -58],
    head: [17, -68],
    kneeA: [13, -22],
    footA: [9, 0],
    kneeB: [-19, -14],
    footB: [-24, 0],
    elbowA: [19, -44],
    handA: [22, -30],
    elbowB: [0, -44],
    handB: [-6, -30],
  },
  look: {
    hip: [0, -46],
    neck: [-2, -77],
    head: [-6, -89],
    kneeA: [9, -24],
    footA: [12, 0],
    kneeB: [-6, -22],
    footB: [-12, 0],
    elbowA: [12, -60],
    handA: [6, -48],
    elbowB: [-12, -60],
    handB: [-16, -46],
  },
};

/** A runner: Kite by default; Sable with `coat` and her colours. Drawn from a pose, ink first. */
export function Figure({
  x,
  y,
  s,
  pose,
  flip = false,
  body = '#2b3656',
  limb = '#39425c',
  accent = '#ff9a3c',
  skin = '#f2c79b',
  hair = '#2a1d17',
  coat,
  parcel = false,
  hood = false,
  scarf = true,
  glow,
}: {
  x: number;
  y: number;
  s: number;
  pose: keyof typeof POSES;
  flip?: boolean;
  body?: string;
  limb?: string;
  accent?: string;
  skin?: string;
  hair?: string;
  coat?: string;
  parcel?: boolean;
  hood?: boolean;
  scarf?: boolean;
  glow?: string;
}) {
  const p = POSES[pose];
  const k = s / 100;
  const P = ([px, py]: Pt) => `${(flip ? -px : px) * 1},${py}`;
  const lw = 14;
  const limbPath = (a: Pt, b: Pt, c: Pt) => `M${P(a)} L${P(b)} L${P(c)}`;
  const shoulder: Pt = [p.neck[0] - 2, p.neck[1] + 5];
  const tx = flip ? -1 : 1;
  const trail = -tx; // scarf and coat stream behind
  const [nx, ny] = p.neck;
  const sx = flip ? -nx : nx;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      {glow && <ellipse cx={0} cy={-50} rx={60} ry={70} fill={glow} opacity="0.35" />}
      {/* far limbs */}
      <path
        d={limbPath(p.hip, p.kneeB, p.footB)}
        fill="none"
        stroke={INK}
        strokeWidth={lw + 6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={limbPath(p.hip, p.kneeB, p.footB)}
        fill="none"
        stroke={limb}
        strokeWidth={lw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={limbPath(shoulder, p.elbowB, p.handB)}
        fill="none"
        stroke={INK}
        strokeWidth={lw - 1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={limbPath(shoulder, p.elbowB, p.handB)}
        fill="none"
        stroke={limb}
        strokeWidth={lw - 7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* scarf */}
      {scarf && (
        <path
          d={`M${sx - 4 * tx},${ny + 2} q${trail * 18},-10 ${trail * 36},-6 q${trail * 16},4 ${trail * 34},-8 l${-trail * 6},12 q${-trail * 18},10 ${-trail * 34},6 q${-trail * 16},-2 ${-trail * 30},8 Z`}
          fill={accent}
          {...inked(3.5)}
        />
      )}
      {/* coat tails */}
      {coat && (
        <path
          d={`M${P([p.neck[0] - 8, p.neck[1] + 6])} L${P([p.hip[0] - 6, p.hip[1] + 4])} q${trail * 26},18 ${trail * 44},6 L${P([p.hip[0] + 6, p.hip[1] - 2])} L${P([p.neck[0] + 6, p.neck[1] + 6])} Z`}
          fill={coat}
          {...inked(4)}
        />
      )}
      {/* torso */}
      <path
        d={`M${P([p.neck[0] - 9, p.neck[1] + 2])} L${P([p.neck[0] + 9, p.neck[1] + 2])} L${P([p.hip[0] + 8, p.hip[1] + 2])} L${P([p.hip[0] - 8, p.hip[1] + 2])} Z`}
        fill={body}
        {...inked(4)}
      />
      <path
        d={`M${P([p.neck[0] - 2, p.neck[1] + 6])} L${P([p.hip[0] + 1, p.hip[1] - 4])}`}
        stroke={accent}
        strokeWidth="3"
      />
      {parcel && (
        <g
          transform={`translate(${(flip ? -1 : 1) * (p.neck[0] * 0.5 + p.hip[0] * 0.5) - tx * 15} ${(p.neck[1] + p.hip[1]) / 2 - 10}) rotate(${tx * -8})`}
        >
          <rect x={-10} y={-12} width={18} height={24} fill="#d9a35a" {...inked(3.5)} />
          <line x1={-10} y1={0} x2={8} y2={0} stroke={INK} strokeWidth="2.5" />
        </g>
      )}
      {/* near limbs */}
      <path
        d={limbPath(p.hip, p.kneeA, p.footA)}
        fill="none"
        stroke={INK}
        strokeWidth={lw + 6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={limbPath(p.hip, p.kneeA, p.footA)}
        fill="none"
        stroke={body}
        strokeWidth={lw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={(flip ? -1 : 1) * p.footA[0]} cy={p.footA[1] - 2} r={7} fill={INK} />
      <path
        d={limbPath(shoulder, p.elbowA, p.handA)}
        fill="none"
        stroke={INK}
        strokeWidth={lw - 1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={limbPath(shoulder, p.elbowA, p.handA)}
        fill="none"
        stroke={body}
        strokeWidth={lw - 7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={(flip ? -1 : 1) * p.handA[0]} cy={p.handA[1]} r={4.6} fill={limb} {...inked(2.5)} />
      {/* head */}
      <circle
        cx={(flip ? -1 : 1) * p.head[0]}
        cy={p.head[1]}
        r={10}
        fill={hood ? body : skin}
        {...inked(4)}
      />
      {!hood && (
        <path
          d={`M${(flip ? -1 : 1) * p.head[0] - 10.5},${p.head[1] + 1} a10.5,10.5 0 0 1 21,-3 q${-tx * 8},-2 ${-tx * 14},4 Z`}
          fill={hair}
          {...inked(2.5)}
        />
      )}
      {hood && (
        <path
          d={`M${(flip ? -1 : 1) * p.head[0] + tx * 4},${p.head[1] - 2} l${tx * 7},2 l${-tx * 1},4 l${-tx * 8},-1 Z`}
          fill={accent}
        />
      )}
    </g>
  );
}

/** A route guardian: a robed stone figure on a plinth, hands on a staff. `wake` lights its eyes. */
export function Guardian({
  x,
  y,
  s,
  stone = '#a39d8e',
  dark = '#6f6a5f',
  moss = '#6f8f4e',
  wake = false,
}: {
  x: number;
  y: number;
  s: number;
  stone?: string;
  dark?: string;
  moss?: string;
  wake?: boolean;
}) {
  const k = s / 100;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <rect x={-34} y={-16} width={68} height={16} fill={dark} {...inked(4)} />
      <polygon points="-26,-16 26,-16 20,-64 -20,-64" fill={stone} {...inked(4)} />
      <polygon points="-20,-64 20,-64 24,-74 14,-86 -14,-86 -24,-74" fill={stone} {...inked(4)} />
      <line x1={0} y1={-64} x2={0} y2={-18} stroke={dark} strokeWidth="3" />
      <line x1={-10} y1={-60} x2={-14} y2={-20} stroke={dark} strokeWidth="2" />
      <line x1={10} y1={-60} x2={14} y2={-20} stroke={dark} strokeWidth="2" />
      <rect x={-11} y={-104} width={22} height={20} rx={3} fill={stone} {...inked(4)} />
      <rect x={-8} y={-97} width={16} height={4} fill={wake ? '#ffd27a' : INK} />
      <line x1={30} y1={-110} x2={30} y2={-16} {...inked(5)} />
      <rect x={14} y={-78} width={20} height={9} rx={3} fill={stone} {...inked(3)} />
      <path d="M-25,-22 q2,-12 12,-10 q6,-8 12,0 q6,2 2,10 Z" fill={moss} {...inked(2.5)} />
      <path d="M-11,-104 q4,-7 12,-5 q8,-3 10,5 Z" fill={moss} {...inked(2.5)} />
      {wake && <rect x={-8} y={-97} width={16} height={4} fill="#fff2c2" opacity="0.7" />}
    </g>
  );
}

/**
 * The Gatekeeper: the robed stone colossus over Halcyon's gate, hands resting on a great stone
 * blade. `turn` (-1 … 1) turns its head; `eye` lights the slit; `tilt` leans the whole body
 * (fallen). Its proportions follow a statue, not a machine: robe, mantle, crested helm.
 */
export function Gatekeeper({
  x,
  y,
  s,
  turn = 0,
  eye = 0,
  stone = '#b9ad94',
  dark = '#7d725f',
  tilt = 0,
  crack = false,
}: {
  x: number;
  y: number;
  s: number;
  turn?: number;
  eye?: number;
  stone?: string;
  dark?: string;
  tilt?: number;
  crack?: boolean;
}) {
  const k = s / 100;
  const hx = turn * 5;
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${k})`}>
      {/* the blade, point down, in front of the robe */}
      <polygon points="-3,0 3,0 4,-62 -4,-62" fill={dark} {...inked(2.2)} />
      {/* robe to the ground, folds */}
      <path d="M-30,0 L-22,-70 L22,-70 L30,0 Z" fill={stone} {...inked(2.6)} />
      <path d="M-14,-66 L-18,-2 M0,-66 L0,-2 M14,-66 L18,-2" fill="none" stroke={dark} strokeWidth="1.6" />
      {/* mantle over the shoulders */}
      <path
        d="M-40,-92 Q-36,-108 -18,-110 L18,-110 Q36,-108 40,-92 L30,-66 L-30,-66 Z"
        fill={stone}
        {...inked(2.6)}
      />
      <path d="M-30,-70 Q0,-60 30,-70" fill="none" stroke={dark} strokeWidth="2" />
      {/* arms down to the hilt */}
      <path d="M-34,-94 Q-30,-74 -8,-66" fill="none" stroke={INK} strokeWidth="13" strokeLinecap="round" />
      <path d="M-34,-94 Q-30,-74 -8,-66" fill="none" stroke={stone} strokeWidth="8" strokeLinecap="round" />
      <path d="M34,-94 Q30,-74 8,-66" fill="none" stroke={INK} strokeWidth="13" strokeLinecap="round" />
      <path d="M34,-94 Q30,-74 8,-66" fill="none" stroke={stone} strokeWidth="8" strokeLinecap="round" />
      <rect x={-12} y={-72} width={24} height={9} rx={3} fill={dark} {...inked(2)} />
      <rect x={-2.5} y={-82} width={5} height={12} fill={dark} {...inked(1.6)} />
      {/* seals on the shoulders (where the fight strikes it) */}
      <circle cx={-30} cy={-100} r={4} fill="#e9c46a" {...inked(1.6)} />
      <circle cx={30} cy={-100} r={4} fill="#e9c46a" {...inked(1.6)} />
      {/* the helm, crested */}
      <g transform={`translate(${hx} 0)`}>
        <path d="M-12,-110 L-13,-128 Q0,-138 13,-128 L12,-110 Z" fill={stone} {...inked(2.4)} />
        <path d="M-2,-136 Q0,-150 10,-152 Q4,-142 4,-134 Z" fill={dark} {...inked(1.8)} />
        <rect x={-9 + turn * 2.5} y={-124} width={18} height={3.6} fill={eye > 0 ? '#ffd27a' : INK} />
        {eye > 0.5 && (
          <rect x={-9 + turn * 2.5} y={-124} width={18} height={3.6} fill="#fff6d0" opacity="0.6" />
        )}
        <line x1={turn * 3} y1={-120} x2={turn * 3} y2={-112} stroke={dark} strokeWidth="1.6" />
      </g>
      <path d="M-24,-34 q4,-6 9,-3 q5,-4 7,2 q2,5 -4,6 Z" fill="#6f8f4e" {...inked(1.4)} />
      {crack && (
        <path
          d="M-20,-96 l6,8 l-3,7 l8,7 M16,-50 l-5,7 l5,5 M-6,-128 l4,6"
          fill="none"
          stroke={INK}
          strokeWidth="1.6"
        />
      )}
    </g>
  );
}

/**
 * The Gatekeeper's head, close: drawn at board scale (about 520 units tall at s 1) so its ink
 * stays the width of the rest of the panel. `turn` swings the face; `eye` 0 … 1 lights the slit.
 */
export function ColossusHead({
  u,
  x,
  y,
  s = 1,
  turn = 0,
  eye = 0,
  stone = '#b9ad94',
  dark = '#867860',
}: {
  u: string;
  x: number;
  y: number;
  s?: number;
  turn?: number;
  eye?: number;
  stone?: string;
  dark?: string;
}) {
  const f = turn * 70; // where the face's middle sits
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {/* the mantle's collar and shoulders */}
      <path d="M-760,420 Q-700,160 -330,120 L330,120 Q700,160 760,420 Z" fill={stone} {...inked(8)} />
      <path d="M-330,120 Q0,200 330,120" fill="none" stroke={dark} strokeWidth="10" />
      <circle cx={-470} cy={230} r={46} fill="#e9c46a" {...inked(7)} />
      <circle cx={470} cy={230} r={46} fill="#e9c46a" {...inked(7)} />
      {/* the helm */}
      <path d={`M-230,140 L-250,-170 Q${f},-330 250,-170 L230,140 Z`} fill={stone} {...inked(9)} />
      <path
        d={`M${-30 + f * 0.3},-290 Q${10 + f * 0.3},-430 ${170 + f * 0.3},-450 Q${60 + f * 0.3},-360 ${60 + f * 0.3},-280 Z`}
        fill={dark}
        {...inked(8)}
      />
      {/* the shaded side and its hatching */}
      <path
        d={
          turn >= 0
            ? 'M-230,140 L-250,-170 Q-200,-210 -150,-230 L-130,140 Z'
            : 'M230,140 L250,-170 Q200,-210 150,-230 L130,140 Z'
        }
        fill={dark}
        opacity="0.55"
      />
      <path
        d={
          turn >= 0
            ? 'M-230,140 L-250,-170 Q-200,-210 -150,-230 L-130,140 Z'
            : 'M230,140 L250,-170 Q200,-210 150,-230 L130,140 Z'
        }
        fill={`url(#${u}hatch)`}
      />
      {/* brow, eye slit, nose ridge, mouth grille */}
      <path
        d={`M${-200 + f},-70 L${200 + f},-70 L${190 + f},-20 L${-190 + f},-20 Z`}
        fill={dark}
        {...inked(7)}
      />
      <rect x={-160 + f} y={-58} width={320} height={26} fill={eye > 0 ? '#ffd27a' : INK} />
      {eye > 0.4 && (
        <rect x={-160 + f} y={-58} width={320} height={26} fill="#fff6d0" opacity={0.3 + eye * 0.4} />
      )}
      {eye > 0.4 && <rect x={-200 + f} y={-90} width={400} height={86} fill="#ffd27a" opacity={0.12 * eye} />}
      <path d={`M${f},-20 L${f * 1.1},70`} {...inked(8)} />
      {[-60, -20, 20, 60].map((dx) => (
        <line key={dx} x1={f + dx} y1={92} x2={f + dx * 1.1} y2={128} {...inked(6)} />
      ))}
      {/* weather: cracks and moss */}
      <path
        d={`M${-120 + f * 0.5},-160 l30,50 l-20,36 l40,40 M${150 + f * 0.5},-130 l-26,40 l30,30`}
        fill="none"
        stroke={INK}
        strokeWidth="5"
      />
      <path d="M150,-210 q30,-30 70,-12 q30,-6 32,24 q-40,10 -102,-12 Z" fill="#6f8f4e" {...inked(5)} />
    </g>
  );
}

/** A shard: a faceted crystal splinter with an inked edge and one bright facet. */
export function Shard({
  x,
  y,
  s = 1,
  rot = 0,
  fill = '#ffc94d',
  light = '#fff1b8',
}: {
  x: number;
  y: number;
  s?: number;
  rot?: number;
  fill?: string;
  light?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
      <polygon points="0,-34 13,-6 6,30 -9,22 -12,-8" fill={fill} {...inked(3.5)} />
      <polygon points="0,-34 13,-6 2,0" fill={light} />
      <line x1={0} y1={-34} x2={-1} y2={24} stroke={INK} strokeWidth="2" opacity="0.6" />
    </g>
  );
}

/** A shift: a vertical tear of light in the air, jagged, with a cool rim (no flashing; it is still). */
export function Tear({
  x,
  y,
  h,
  w = 60,
  core = '#ffffff',
  rim = '#7ff3ff',
  seed = 5,
}: {
  x: number;
  y: number;
  h: number;
  w?: number;
  core?: string;
  rim?: string;
  seed?: number;
}) {
  const rnd = seq(seed);
  const n = 9;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const yy = y - h / 2 + t * h;
    const ww = Math.sin(t * Math.PI) * w * (0.6 + rnd() * 0.5);
    left.push(`${x - ww},${yy}`);
    right.unshift(`${x + ww * (0.7 + rnd() * 0.3)},${yy}`);
  }
  const pts = [...left, ...right].join(' ');
  return (
    <g>
      <ellipse cx={x} cy={y} rx={w * 3.2} ry={h * 0.62} fill={rim} opacity="0.22" />
      <polygon
        points={pts}
        fill={rim}
        {...inked(5)}
        transform={`translate(0 0) scale(1.25 1) translate(${-x * 0.2} 0)`}
      />
      <polygon points={pts} fill={core} />
    </g>
  );
}

/** Thin cracks across a plated (stalled) picture: the Stall drawn as a sheet of glass. */
export function PlateCracks({
  seed = 7,
  color = '#ffffff',
  n = 7,
}: {
  seed?: number;
  color?: string;
  n?: number;
}) {
  const rnd = seq(seed);
  return (
    <g opacity="0.75">
      {Array.from({ length: n }, (_, i) => {
        let x = rnd() * W;
        let y = rnd() * H;
        let d = `M${x},${y}`;
        for (let k = 0; k < 6; k++) {
          x += (rnd() - 0.5) * 220;
          y += (rnd() - 0.5) * 160;
          d += ` L${x},${y}`;
        }
        return <path key={i} d={d} fill="none" stroke={color} strokeWidth="2.5" />;
      })}
    </g>
  );
}

/** Small birds as ink ticks. */
export function Birds({
  x,
  y,
  n = 5,
  seed = 11,
  s = 1,
  color = INK,
}: {
  x: number;
  y: number;
  n?: number;
  seed?: number;
  s?: number;
  color?: string;
}) {
  const rnd = seq(seed);
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const bx = x + rnd() * 220 * s;
        const by = y + rnd() * 90 * s;
        const w = (10 + rnd() * 8) * s;
        return (
          <path
            key={i}
            d={`M${bx - w},${by - w * 0.4} q${w * 0.5},${w * 0.4} ${w},${w * 0.4} q${w * 0.5},0 ${w},-${w * 0.4}`}
            fill="none"
            stroke={color}
            strokeWidth={3 * s}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}
