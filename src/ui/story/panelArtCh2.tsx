/**
 * Chapter 2 · Undertow (Maren): the panel illustrations, in the same inked, flat-coloured style as
 * Chapter 1's (panelKit), on Maren's palette: slate blue rain, verdigris water, sodium-lamp amber.
 * Rain is drawn as still diagonal strokes (no motion of its own: the panel camera moves past it).
 */
import type { ReactNode } from 'react';
import { Figure, H, INK, inked, Layer, seq, Shard, Sky, Skyline, Streaks, Sun, Tear, W } from './panelKit';
import type { PanelArtCh2Id } from './panelArtIds';

type Draw = (u: string) => ReactNode;

const STORM: [number, string][] = [
  [0, '#141b29'],
  [0.45, '#25344a'],
  [0.8, '#3d5468'],
  [1, '#5a6f7e'],
];
const CLEAR: [number, string][] = [
  [0, '#2e6f8f'],
  [0.5, '#7fb6c4'],
  [0.82, '#ffe1a6'],
  [1, '#f6b169'],
];
const KITE = { body: '#2b3656', limb: '#39425c', accent: '#ff9a3c' };
const SABLE = {
  body: '#3b2c52',
  limb: '#2a2140',
  coat: '#241c38',
  accent: '#ff6fae',
  skin: '#d9a27c',
  hair: '#14101f',
};
const BRAM = {
  body: '#4d5a3c',
  limb: '#33402a',
  coat: '#3a3f2a',
  accent: '#ffbf5a',
  skin: '#c99a76',
  hair: '#d8d4c8',
};

/** Still rain: thin slanted strokes over the whole board. */
function Rain({
  seed,
  n = 90,
  color = '#cfe3f2',
  opacity = 0.45,
}: {
  seed: number;
  n?: number;
  color?: string;
  opacity?: number;
}) {
  const rnd = seq(seed);
  return (
    <g opacity={opacity}>
      {Array.from({ length: n }, (_, i) => {
        const x = -100 + rnd() * (W + 200),
          y = -50 + rnd() * (H + 50),
          l = 30 + rnd() * 50;
        return (
          <line
            key={i}
            x1={x}
            y1={y}
            x2={x - l * 0.25}
            y2={y + l}
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}

/** Water: a flat band with a few inked ripple lines. */
function Water({
  y,
  fill = '#24555a',
  line = '#5fa8a2',
  seed = 3,
}: {
  y: number;
  fill?: string;
  line?: string;
  seed?: number;
}) {
  const rnd = seq(seed);
  return (
    <g>
      <rect x={-200} y={y} width={W + 400} height={H - y + 200} fill={fill} />
      <line x1={-200} y1={y} x2={W + 200} y2={y} stroke={INK} strokeWidth={5} />
      {Array.from({ length: 12 }, (_, i) => {
        const x = -100 + rnd() * W,
          yy = y + 20 + rnd() * (H - y);
        return (
          <path
            key={i}
            d={`M${x} ${yy} q 40 -10 80 0 t 80 0`}
            fill="none"
            stroke={line}
            strokeWidth={4}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}

/** Maren's tenements: tall narrow slate houses with steep roofs and a few lit windows, on piles. */
function Tenements({
  y,
  seed,
  x0 = -120,
  x1 = W + 120,
  wall = '#2f3d52',
  roof = '#1c2533',
  lit = '#ffbf5a',
}: {
  y: number;
  seed: number;
  x0?: number;
  x1?: number;
  wall?: string;
  roof?: string;
  lit?: string;
}) {
  const rnd = seq(seed);
  const out: ReactNode[] = [];
  let x = x0,
    i = 0;
  while (x < x1) {
    const w = 60 + rnd() * 60,
      h = 160 + rnd() * 200,
      top = y - h;
    out.push(
      <g key={i++}>
        <rect x={x} y={top} width={w} height={h} fill={wall} {...inked(4)} />
        <polygon
          points={`${x - 6},${top} ${x + w / 2},${top - w * 0.8} ${x + w + 6},${top}`}
          fill={roof}
          {...inked(4)}
        />
        {Array.from({ length: 6 }, (_, k) => {
          const on = rnd() > 0.68;
          return (
            <rect
              key={k}
              x={x + 10 + (k % 2) * (w / 2 - 6)}
              y={top + 24 + Math.floor(k / 2) * 46}
              width={w / 2 - 22}
              height={26}
              fill={on ? lit : '#151c27'}
            />
          );
        })}
        <rect x={x + 6} y={y} width={6} height={60} fill={roof} />
        <rect x={x + w - 12} y={y} width={6} height={60} fill={roof} />
      </g>,
    );
    x += w + 8 + rnd() * 30;
  }
  return <g>{out}</g>;
}

/** The frozen wave: a great curl of glassy green held over the roofs, cracked with light. */
function FrozenWave({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M-700 120 C -500 -40, -200 -380, 160 -400 C 420 -410, 560 -260, 520 -120 C 480 -20, 340 0, 300 -90 C 260 -180, 120 -170, 60 -60 L 80 120 Z"
        fill="#5fb9ae"
        {...inked(7)}
      />
      <path
        d="M-520 80 C -340 -60, -120 -300, 160 -330 C 360 -340, 470 -230, 440 -140"
        fill="none"
        stroke="#d6fff6"
        strokeWidth={10}
        strokeLinecap="round"
        opacity={0.8}
      />
      <path
        d="M-200 -120 l 60 40 l 30 -50 l 70 30"
        fill="none"
        stroke="#ffffff"
        strokeWidth={4}
        opacity={0.9}
      />
      {[-560, -380, -180, 40].map((dx, i) => (
        <circle key={i} cx={dx} cy={60 - i * 40} r={14 + i * 3} fill="#d6fff6" {...inked(3)} />
      ))}
    </g>
  );
}

/** The Tidemother's silhouette: a coil of banded segments rising to a hammer head with one lit mouth. */
function Coil({
  x,
  y,
  s = 1,
  lit = '#ffbf5a',
  body = '#29504d',
  band = '#8f9fa2',
}: {
  x: number;
  y: number;
  s?: number;
  lit?: string;
  body?: string;
  band?: string;
}) {
  const segs = 8;
  const out: ReactNode[] = [];
  let px = 0,
    py = 0;
  for (let i = 0; i < segs; i++) {
    const r = 70 - i * 5,
      lean = Math.sin(i * 0.85 + 0.4) * 0.3;
    out.push(
      <g key={i} transform={`translate(${px} ${py}) rotate(${(lean * 180) / Math.PI})`}>
        <rect x={-r} y={-62} width={2 * r} height={62} rx={14} fill={body} {...inked(5)} />
        <rect x={-r - 3} y={-48} width={2 * r + 6} height={10} fill={band} {...inked(3)} />
        <rect x={-r * 0.9} y={-64} width={1.8 * r} height={5} fill={lit} />
      </g>,
    );
    px += Math.sin(lean) * 60;
    py -= Math.cos(lean) * 60;
  }
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={6} rx={150} ry={34} fill="#1d3a3a" {...inked(5)} />
      {out}
      <g transform={`translate(${px} ${py - 30})`}>
        <ellipse cx={0} cy={0} rx={110} ry={58} fill={body} {...inked(6)} />
        <path d="M-120 -10 l -70 -40 l 20 50 Z M120 -10 l 70 -40 l -20 50 Z" fill={band} {...inked(4)} />
        <circle cx={0} cy={6} r={36} fill="#11181c" {...inked(4)} />
        <circle cx={0} cy={6} r={24} fill={lit} />
        <circle cx={0} cy={6} r={60} fill={lit} opacity={0.18} />
      </g>
    </g>
  );
}

export const CH2_ART: Record<PanelArtCh2Id, Draw> = {
  // ===== the opening ======================================================================
  'c2-open-rain': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={STORM} />
      </Layer>
      <Layer d={0.2}>
        <Skyline
          y={560}
          seed={41}
          wall="#28364a"
          roof="#1b2433"
          minH={60}
          maxH={150}
          line={3}
          windows={false}
        />
      </Layer>
      <Layer d={0.5}>
        <Tenements y={640} seed={7} />
        <Water y={640} />
      </Layer>
      <Layer d={1}>
        <Rain seed={3} n={110} />
      </Layer>
    </>
  ),
  'c2-open-shift': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={STORM} />
      </Layer>
      <Layer d={0.4}>
        <Tenements y={700} seed={12} x0={-100} x1={500} />
        <Tenements y={720} seed={13} x0={1100} x1={1720} />
      </Layer>
      <Layer d={0.7}>
        <Tear x={800} y={420} h={420} w={70} />
        <Figure x={800} y={640} s={260} pose="leap" {...KITE} />
      </Layer>
      <Layer d={1}>
        <polygon points="-200,800 -200,700 1800,680 1800,800" fill="#30404f" {...inked(6)} />
        <Rain seed={5} n={100} />
      </Layer>
    </>
  ),
  'c2-open-ferry': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={STORM} />
      </Layer>
      <Layer d={0.3}>
        <Tenements y={560} seed={21} wall="#26344a" />
        <Water y={560} />
      </Layer>
      <Layer d={0.7}>
        <path d="M260 640 L 1300 640 L 1220 720 L 340 720 Z" fill="#5a4630" {...inked(6)} />
        <rect x={420} y={560} width={260} height={80} fill="#6d5539" {...inked(5)} />
        <rect x={1100} y={420} width={10} height={220} fill={INK} />
        <circle cx={1105} cy={420} r={22} fill="#ffbf5a" {...inked(4)} />
        <circle cx={1105} cy={420} r={70} fill="#ffbf5a" opacity={0.2} />
        <Figure x={960} y={640} s={210} pose="stand" flip {...BRAM} hood />
      </Layer>
      <Layer d={1}>
        <Rain seed={9} n={90} />
      </Layer>
    </>
  ),
  'c2-open-wave': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={STORM} />
      </Layer>
      <Layer d={0.35}>
        <Tenements y={700} seed={31} />
      </Layer>
      <Layer d={0.6}>
        <FrozenWave x={960} y={600} s={1.1} />
      </Layer>
      <Layer d={1}>
        <Figure x={320} y={720} s={150} pose="look" {...KITE} />
        <Rain seed={11} n={70} opacity={0.35} />
      </Layer>
    </>
  ),
  // ===== the Tidemother ===================================================================
  'c2-tm-pool': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={STORM} />
      </Layer>
      <Layer d={0.3}>
        {Array.from({ length: 6 }, (_, k) => (
          <path
            key={k}
            d={`M${-200 + k * 40} ${420 + k * 46} Q 800 ${330 + k * 46} ${1800 - k * 40} ${420 + k * 46}`}
            fill="none"
            stroke="#4b5d70"
            strokeWidth={26}
            strokeLinecap="round"
          />
        ))}
      </Layer>
      <Layer d={0.6}>
        <ellipse cx={800} cy={700} rx={700} ry={120} fill="#24555a" {...inked(6)} />
        <path d="M600 700 q 200 -60 400 0" fill="none" stroke="#9de2da" strokeWidth={6} />
      </Layer>
      <Layer d={1}>
        <Rain seed={14} n={100} />
      </Layer>
    </>
  ),
  'c2-tm-rise': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={STORM} />
      </Layer>
      <Layer d={0.4}>
        <Water y={640} />
      </Layer>
      <Layer d={0.7}>
        <Coil x={820} y={660} s={1.05} />
      </Layer>
      <Layer d={1}>
        <Figure x={180} y={790} s={190} pose="crouch" {...KITE} />
        <Rain seed={17} n={100} />
      </Layer>
    </>
  ),
  'c2-tm-mouth': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={STORM} />
      </Layer>
      <Layer d={0.7}>
        <ellipse cx={800} cy={420} rx={640} ry={330} fill="#29504d" {...inked(9)} />
        <circle cx={800} cy={440} r={210} fill="#11181c" {...inked(8)} />
        <circle cx={800} cy={440} r={150} fill="#ffbf5a" />
        <circle cx={800} cy={440} r={300} fill="#ffbf5a" opacity={0.15} />
        <rect x={140} y={250} width={1320} height={26} fill="#8f9fa2" {...inked(4)} />
      </Layer>
      <Layer d={1}>
        <Streaks x={-100} y={300} w={1700} h={260} n={9} seed={22} color="#ffe0a0" opacity={0.5} />
        <Rain seed={19} n={70} opacity={0.3} />
      </Layer>
    </>
  ),
  // ===== the ending ======================================================================
  'c2-end-clear': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={CLEAR} />
        <Sun u={u} x={1200} y={430} r={120} fill="#fff0b8" />
      </Layer>
      <Layer d={0.4}>
        <Tenements y={640} seed={44} wall="#4d6a80" roof="#2f4456" lit="#fff0b8" />
        <Water y={640} fill="#3f7f86" line="#a6e2dc" />
      </Layer>
      <Layer d={1}>
        <Figure x={380} y={760} s={200} pose="stand" {...KITE} />
      </Layer>
    </>
  ),
  'c2-end-sable': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={CLEAR} />
      </Layer>
      <Layer d={0.5}>
        <Water y={470} fill="#3f7f86" line="#a6e2dc" seed={8} />
      </Layer>
      <Layer d={1}>
        <Figure x={1000} y={520} s={330} pose="crouch" flip {...SABLE} hood />
        <Figure x={620} y={720} s={300} pose="look" {...KITE} />
        <circle cx={760} cy={480} r={26} fill={SABLE.skin} {...inked(4)} />
      </Layer>
    </>
  ),
  'c2-end-plate': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={CLEAR} dots={false} />
      </Layer>
      <Layer d={0.4}>
        <Tenements y={640} seed={51} wall="#9fb4c2" roof="#7d93a3" lit="#eef6fb" />
        <Water y={640} fill="#b9d4d6" line="#ffffff" />
      </Layer>
      <Layer d={0.7}>
        <Shard x={800} y={330} s={2.2} />
        <Tear x={1280} y={520} h={300} w={50} />
      </Layer>
    </>
  ),
};
