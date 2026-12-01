/**
 * Chapter 3 · The Foundry of Hours (Emberlock): the panel illustrations, in the same inked,
 * flat-coloured style as Chapters 1 and 2 (panelKit), on Emberlock's palette: soot iron, brass,
 * furnace orange, black slag glass. Embers are drawn as still dots (no motion of their own: the
 * panel camera moves past them).
 */
import type { ReactNode } from 'react';
import { Figure, H, INK, inked, Layer, seq, Shard, Sky, W } from './panelKit';
import type { PanelArtCh3Id } from './panelArtIds';

type Draw = (u: string) => ReactNode;

const FURNACE: [number, string][] = [
  [0, '#1a1214'],
  [0.45, '#3a2220'],
  [0.8, '#7a3a1e'],
  [1, '#c4622a'],
];
const COOL: [number, string][] = [
  [0, '#2a2a36'],
  [0.5, '#5a5160'],
  [0.85, '#b58a6a'],
  [1, '#e0b080'],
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

/** Still embers: small warm dots scattered over the board. */
function Embers({ seed, n = 60, opacity = 0.7 }: { seed: number; n?: number; opacity?: number }) {
  const rnd = seq(seed);
  return (
    <g opacity={opacity}>
      {Array.from({ length: n }, (_, i) => (
        <circle
          key={i}
          cx={rnd() * W}
          cy={rnd() * H * 0.9}
          r={2 + rnd() * 4}
          fill={rnd() > 0.5 ? '#ffb347' : '#ff8a2a'}
        />
      ))}
    </g>
  );
}

/** The foundry wall along the horizon with its stacks, their mouths lit. */
function Foundry({ y, seed, lit = '#ff8a2a' }: { y: number; seed: number; lit?: string }) {
  const rnd = seq(seed);
  return (
    <g>
      <rect x={-200} y={y - 160} width={W + 400} height={160 + H - y} fill="#241c1c" {...inked(5)} />
      {Array.from({ length: 7 }, (_, i) => {
        const x = 80 + i * 230 + rnd() * 60,
          h = 220 + rnd() * 200,
          w = 40 + rnd() * 30;
        return (
          <g key={i}>
            <rect x={x} y={y - 160 - h} width={w} height={h} fill="#2e2422" {...inked(4)} />
            <rect x={x - 4} y={y - 160 - h} width={w + 8} height={14} fill={lit} {...inked(3)} />
            <circle cx={x + w / 2} cy={y - 170 - h} r={w} fill={lit} opacity={0.16} />
          </g>
        );
      })}
      {Array.from({ length: 12 }, (_, i) => (
        <rect
          key={i}
          x={40 + i * 130}
          y={y - 110}
          width={60}
          height={30}
          fill={rnd() > 0.5 ? lit : '#3a2a26'}
        />
      ))}
    </g>
  );
}

/** Black glass flats with molten cracks between the shelves. */
function Glass({ y }: { y: number }) {
  return (
    <g>
      <rect x={-200} y={y} width={W + 400} height={H - y + 200} fill="#15121a" {...inked(5)} />
      {[0.1, 0.3, 0.55, 0.8].map((t, i) => (
        <path
          key={i}
          d={`M${-100 + i * 80} ${y + 30 + t * 220} L ${W * 0.4} ${y + 10 + t * 200} L ${W + 100} ${y + 40 + t * 240}`}
          fill="none"
          stroke="#ff8a2a"
          strokeWidth={6}
          strokeLinecap="round"
        />
      ))}
    </g>
  );
}

/** Regent Anvil's silhouette: a squat iron giant, an anvil for a head, the maul up or down. */
function Regent({
  x,
  y,
  s = 1,
  maul = 0,
  lit = '#ff8a2a',
}: {
  x: number;
  y: number;
  s?: number;
  maul?: number;
  lit?: string;
}) {
  const a = -30 - maul * 120;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-80} y={-130} width={60} height={130} fill="#2c2624" {...inked(5)} />
      <rect x={20} y={-130} width={60} height={130} fill="#2c2624" {...inked(5)} />
      <rect x={-110} y={-330} width={220} height={210} rx={20} fill="#3a3330" {...inked(6)} />
      <rect x={-50} y={-270} width={100} height={70} fill={lit} {...inked(4)} />
      <rect x={-150} y={-340} width={70} height={60} fill="#b07a3c" {...inked(4)} />
      <rect x={80} y={-340} width={70} height={60} fill="#b07a3c" {...inked(4)} />
      <rect x={-30} y={-370} width={60} height={40} fill="#2c2624" {...inked(4)} />
      <path
        d="M-100 -430 L 100 -430 L 140 -400 L 60 -390 L 60 -370 L -60 -370 L -60 -390 L -100 -400 Z"
        fill="#3a3330"
        {...inked(5)}
      />
      <rect x={-30} y={-405} width={20} height={8} fill={lit} />
      <rect x={10} y={-405} width={20} height={8} fill={lit} />
      <g transform={`translate(-120 -310) rotate(${a})`}>
        <rect x={-14} y={0} width={28} height={300} fill="#b07a3c" {...inked(4)} />
        <rect x={-70} y={280} width={140} height={90} rx={8} fill="#2c2624" {...inked(5)} />
        <rect x={-70} y={290} width={140} height={10} fill={lit} />
      </g>
    </g>
  );
}

/** The forge platform: a great disc over the molten pit, seen at a slant. */
function Forge({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx={0} cy={60} rx={560} ry={120} fill="#ff8a2a" opacity={0.5} />
      <ellipse cx={0} cy={0} rx={420} ry={90} fill="#3a3330" {...inked(6)} />
      <ellipse cx={0} cy={-6} rx={380} ry={78} fill="none" stroke="#b07a3c" strokeWidth={10} />
      <rect x={-420} y={0} width={840} height={60} fill="#2a2422" {...inked(5)} />
    </g>
  );
}

export const CH3_ART: Record<PanelArtCh3Id, Draw> = {
  // ===== the opening ======================================================================
  'c3-open-coast': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={FURNACE} />
      </Layer>
      <Layer d={0.25}>
        <Foundry y={520} seed={31} />
      </Layer>
      <Layer d={0.6}>
        <Glass y={560} />
      </Layer>
      <Layer d={1}>
        <Embers seed={3} n={70} />
      </Layer>
    </>
  ),
  'c3-open-wall': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={FURNACE} />
      </Layer>
      <Layer d={0.4}>
        <Foundry y={700} seed={44} />
      </Layer>
      <Layer d={0.8}>
        <rect x={620} y={360} width={360} height={340} fill="#1a1414" {...inked(6)} />
        <rect x={660} y={400} width={280} height={300} fill="#ff8a2a" opacity={0.55} />
      </Layer>
      <Layer d={1}>
        <Embers seed={8} n={50} />
      </Layer>
    </>
  ),
  'c3-open-gate': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={FURNACE} />
      </Layer>
      <Layer d={0.3}>
        <Foundry y={480} seed={12} />
      </Layer>
      <Layer d={0.6}>
        <Glass y={600} />
      </Layer>
      <Layer d={1}>
        <Figure x={520} y={640} s={190} pose="crouch" {...KITE} />
        <Embers seed={21} n={40} />
      </Layer>
    </>
  ),
  // ===== Regent Anvil ===================================================================
  'c3-ra-forge': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={FURNACE} dots={false} />
      </Layer>
      <Layer d={0.4}>
        <Forge x={800} y={600} s={1.2} />
      </Layer>
      <Layer d={1}>
        <Embers seed={5} n={80} />
      </Layer>
    </>
  ),
  'c3-ra-rise': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={FURNACE} dots={false} />
      </Layer>
      <Layer d={0.4}>
        <Forge x={800} y={700} s={1.3} />
      </Layer>
      <Layer d={0.7}>
        <Regent x={800} y={690} s={0.9} maul={0.2} />
      </Layer>
      <Layer d={1}>
        <Embers seed={15} n={60} />
      </Layer>
    </>
  ),
  'c3-ra-maul': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={FURNACE} dots={false} />
      </Layer>
      <Layer d={0.7}>
        <Regent x={820} y={900} s={1.5} maul={1} />
      </Layer>
      <Layer d={1}>
        <Embers seed={25} n={50} />
      </Layer>
    </>
  ),
  // ===== the ending =======================================================================
  'c3-end-cool': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={COOL} />
      </Layer>
      <Layer d={0.3}>
        <Foundry y={560} seed={31} lit="#7a4a32" />
      </Layer>
      <Layer d={0.7}>
        <Forge x={800} y={720} s={1.2} />
        <Figure x={800} y={680} s={150} pose="stand" {...KITE} />
      </Layer>
    </>
  ),
  'c3-end-sable': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={COOL} />
      </Layer>
      <Layer d={0.5}>
        <rect x={-200} y={300} width={W + 400} height={40} fill="#3a3330" {...inked(5)} />
        {[200, 600, 1000, 1400].map((x) => (
          <rect key={x} x={x} y={340} width={24} height={H} fill="#2c2624" {...inked(4)} />
        ))}
      </Layer>
      <Layer d={0.9}>
        <Figure x={1080} y={300} s={170} pose="look" flip {...SABLE} />
      </Layer>
    </>
  ),
  'c3-end-relay': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={COOL} />
      </Layer>
      <Layer d={0.6}>
        <circle cx={800} cy={400} r={260} fill="#e8dcc0" {...inked(8)} />
        <circle cx={800} cy={400} r={12} fill={INK} />
        <line x1={800} y1={400} x2={800} y2={200} stroke={INK} strokeWidth={14} strokeLinecap="round" />
        <line x1={800} y1={400} x2={930} y2={470} stroke={INK} strokeWidth={10} strokeLinecap="round" />
      </Layer>
      <Layer d={1}>
        <Shard x={1260} y={620} s={2.4} fill="#ff8a2a" light="#ffd29a" />
      </Layer>
    </>
  ),
};
