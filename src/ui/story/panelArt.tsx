/**
 * The story panels: one original illustration per panel id (panelArtIds.ts), drawn on a 1600 × 800
 * board from the kit in panelKit.tsx, in Halcyon's palettes (docs/campaign/02): sandstone and
 * terracotta at dawn, violet and ember at dusk, and the pale, cracked white of a plated world.
 *
 * Each picture is split into parallax layers (`Layer d`) so the player's slow camera move gives it
 * depth. Static: nothing is animated here, nothing is random.
 */
import type { ReactNode } from 'react';
import {
  Aqueduct,
  Birds,
  ColossusHead,
  Figure,
  Gatekeeper,
  Guardian,
  H,
  INK,
  inked,
  Laundry,
  Layer,
  Patterns,
  PlateCracks,
  RoofSlope,
  seq,
  Shard,
  Skyline,
  Sky,
  SpeedLines,
  Spire,
  Streaks,
  Sun,
  Tear,
  W,
} from './panelKit';
import type { PanelArtId } from './panelArtIds';
import { CH2_ART } from './panelArtCh2';
import { CH3_ART } from './panelArtCh3';

const DAWN: [number, string][] = [
  [0, '#1d6f86'],
  [0.4, '#5db6a6'],
  [0.68, '#ffd98c'],
  [1, '#f4a052'],
];
const DUSK: [number, string][] = [
  [0, '#1b1433'],
  [0.42, '#5d2f5f'],
  [0.74, '#d8664a'],
  [1, '#f4ad5a'],
];
const PLATE: [number, string][] = [
  [0, '#d9e2ee'],
  [0.6, '#eef2f8'],
  [1, '#fbfcfe'],
];
const SABLE = {
  body: '#3b2c52',
  limb: '#2a2140',
  coat: '#241c38',
  accent: '#ff6fae',
  skin: '#d9a27c',
  hair: '#14101f',
};

/** Kite's colours (the runner's suit and the orange accent the game gives the player). */
const KITE = { body: '#2b3656', limb: '#39425c', accent: '#ff9a3c' };

/** A bell frame: an A-frame with a hanging bell. */
function BellFrame({
  x,
  y,
  s = 1,
  fill = '#5b4a3a',
  bell = '#c9a25a',
}: {
  x: number;
  y: number;
  s?: number;
  fill?: string;
  bell?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <polygon points="-60,0 -48,0 -6,-150 6,-150 48,0 60,0 10,-170 -10,-170" fill={fill} {...inked(4)} />
      <rect x={-70} y={-176} width={140} height={14} fill={fill} {...inked(4)} />
      <path d="M-26,-70 q0,-56 26,-56 q26,0 26,56 l8,10 h-68 Z" fill={bell} {...inked(4)} />
      <line x1={0} y1={-162} x2={0} y2={-126} {...inked(4)} />
    </g>
  );
}

/** The cathedral of Halcyon's dusk roofs: twin spires, a rose window, buttresses. */
function Cathedral({
  x,
  y,
  s = 1,
  fill,
  light,
}: {
  x: number;
  y: number;
  s?: number;
  fill: string;
  light: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <polygon
        points="-260,0 260,0 260,-180 200,-180 200,-260 -200,-260 -200,-180 -260,-180"
        fill={fill}
        {...inked(5)}
      />
      <polygon points="-200,-260 -150,-520 -100,-260" fill={fill} {...inked(5)} />
      <polygon points="100,-260 150,-560 200,-260" fill={fill} {...inked(5)} />
      <polygon points="-90,-260 0,-360 90,-260" fill={fill} {...inked(5)} />
      <circle cx={0} cy={-190} r={52} fill={light} {...inked(5)} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <line
            key={i}
            x1={0}
            y1={-190}
            x2={Math.cos(a) * 50}
            y2={-190 + Math.sin(a) * 50}
            stroke={INK}
            strokeWidth="4"
          />
        );
      })}
      {[-230, -170, 170, 230].map((bx) => (
        <polygon
          key={bx}
          points={`${bx - 12},0 ${bx + 12},0 ${bx + 6},-120 ${bx - 6},-120`}
          fill={fill}
          {...inked(4)}
        />
      ))}
      {[-150, 150].map((wx) => (
        <path key={wx} d={`M${wx - 18},-60 v-60 a18,18 0 0 1 36,0 v60 Z`} fill={light} {...inked(4)} />
      ))}
    </g>
  );
}

/** Dess at the dispatch desk, in profile facing left: headset, short hair, a mug that has gone cold. */
function Dess({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-170,0 q10,-150 130,-170 h90 q120,20 130,170 Z" fill="#7a4b2f" {...inked(6)} />
      <path d="M-40,-170 q30,40 60,0" fill="none" stroke="#f0c070" strokeWidth="8" />
      <rect x={-30} y={-215} width={50} height={50} fill="#c98d5f" {...inked(5)} />
      <circle cx={-10} cy={-280} r={74} fill="#c98d5f" {...inked(6)} />
      <path
        d="M-86,-282 q-6,-90 84,-86 q60,4 70,48 q-30,-18 -64,-8 q-30,10 -40,40 q-22,2 -34,8 Z"
        fill="#2a1d17"
        {...inked(5)}
      />
      <path d="M-30,-350 q20,-16 50,-6" fill="none" stroke="#ff9a3c" strokeWidth="9" strokeLinecap="round" />
      <line x1={-70} y1={-288} x2={-58} y2={-288} {...inked(5)} />
      <path d="M-66,-250 q10,8 22,2" fill="none" {...inked(4)} />
      <path d="M-6,-356 a86,86 0 0 1 62,104" fill="none" {...inked(9)} />
      <rect x={38} y={-282} width={34} height={48} rx={10} fill="#39425c" {...inked(5)} />
      <path d="M44,-240 q-30,40 -96,14" fill="none" {...inked(6)} />
      <circle cx={-54} cy={-226} r={9} fill="#39425c" {...inked(4)} />
    </g>
  );
}

/** The Curator from behind, tall in a long pale coat, lifting a framed plate into place. */
function Curator({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-70,0 L-50,-330 q50,-40 100,0 L70,0 Z" fill="#efeae0" {...inked(6)} />
      <line x1={0} y1={-300} x2={0} y2={0} stroke="#b9b2a4" strokeWidth="5" />
      <path d="M-50,-320 q-40,-60 -30,-170" fill="none" stroke={INK} strokeWidth="30" strokeLinecap="round" />
      <path
        d="M-50,-320 q-40,-60 -30,-170"
        fill="none"
        stroke="#efeae0"
        strokeWidth="20"
        strokeLinecap="round"
      />
      <path d="M50,-320 q40,-60 30,-170" fill="none" stroke={INK} strokeWidth="30" strokeLinecap="round" />
      <path
        d="M50,-320 q40,-60 30,-170"
        fill="none"
        stroke="#efeae0"
        strokeWidth="20"
        strokeLinecap="round"
      />
      <circle cx={-80} cy={-494} r={13} fill="#ffffff" {...inked(4)} />
      <circle cx={80} cy={-494} r={13} fill="#ffffff" {...inked(4)} />
      <circle cx={0} cy={-370} r={40} fill="#f4f1ea" {...inked(6)} />
      <path
        d="M-40,-372 q4,-46 40,-46 q36,0 40,46 q-20,-14 -40,-12 q-22,0 -40,12 Z"
        fill="#ffffff"
        {...inked(4)}
      />
      <rect x={-26} y={-336} width={52} height={22} fill="#efeae0" {...inked(5)} />
    </g>
  );
}

/** A framed plate: a stopped world as a pale picture in a heavy frame. */
function Plate({
  x,
  y,
  w,
  h,
  city = true,
  seed = 21,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  city?: boolean;
  seed?: number;
}) {
  const id = 'pl' + seed;
  return (
    <g>
      <rect x={x - 16} y={y - 16} width={w + 32} height={h + 32} fill="#cdbf9e" {...inked(6)} />
      <rect x={x} y={y} width={w} height={h} fill="#eef3f9" {...inked(4)} />
      {city && (
        <>
          <clipPath id={id}>
            <rect x={x} y={y} width={w} height={h} />
          </clipPath>
          <g clipPath={`url(#${id})`}>
            <g transform={`translate(${x} ${y}) scale(${w / W} ${h / H})`}>
              <Spire x={1150} y={720} h={520} fill="#d7dfea" />
              <Skyline
                y={760}
                seed={seed}
                wall="#e3e9f1"
                roof="#c9d3e0"
                minH={90}
                maxH={230}
                windows={false}
              />
            </g>
          </g>
        </>
      )}
    </g>
  );
}

/** The Keystone socket: a stone ring with ten notches, seen from a little above. */
function Socket({ x, y, rx, ry, glow }: { x: number; y: number; rx: number; ry: number; glow: string }) {
  return (
    <g>
      <ellipse cx={x} cy={y + 30} rx={rx + 40} ry={ry + 26} fill="#5a5f6e" {...inked(6)} />
      <ellipse cx={x} cy={y} rx={rx + 40} ry={ry + 26} fill="#8a8f9c" {...inked(6)} />
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#20263a" {...inked(5)} />
      <ellipse cx={x} cy={y} rx={rx * 0.7} ry={ry * 0.7} fill={glow} opacity="0.5" />
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        const nx = x + Math.cos(a) * (rx + 20);
        const ny = y + Math.sin(a) * (ry + 13);
        return (
          <rect key={i} x={nx - 9} y={ny - 6} width={18} height={12} rx={3} fill="#2c3142" {...inked(3)} />
        );
      })}
    </g>
  );
}

/** A vertical trail of light under a rising shard. */
function Trail({ x, y, h, color }: { x: number; y: number; h: number; color: string }) {
  return <rect x={x - 5} y={y} width={10} height={h} rx={5} fill={color} opacity="0.55" />;
}

type Draw = (u: string) => ReactNode;

const ART: Record<PanelArtId, Draw> = {
  // chapter 2 (maren): Undertow's panels (panelArtCh2.tsx)
  ...CH2_ART,
  // chapter 3 (emberlock): The Foundry of Hours' panels (panelArtCh3.tsx)
  ...CH3_ART,
  // ===== the opening ========================================================================
  'c1-open-dawn': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={DAWN} />
        <Sun u={u} x={1240} y={470} r={110} fill="#fff0b8" />
      </Layer>
      <Layer d={0.15}>
        <Birds x={260} y={140} n={6} seed={4} s={1.2} />
        <Skyline
          y={575}
          seed={1}
          wall="#efd2a8"
          roof="#e9ad85"
          minH={40}
          maxH={110}
          line={3}
          windows={false}
        />
      </Layer>
      <Layer d={0.3}>
        <polygon points="-200,560 120,470 420,540 420,800 -200,800" fill="#d8b98c" {...inked(4)} />
        <Gatekeeper x={210} y={492} s={118} stone="#cdbf9e" dark="#a8977b" />
        <Aqueduct x0={420} x1={1800} y={520} h={130} fill="#e7c08d" />
        <Spire x={1150} y={610} h={480} fill="#d9b98a" />
      </Layer>
      <Layer d={0.6}>
        <Skyline y={700} seed={4} wall="#e6b16b" roof="#c2571f" shade="#cf9450" minH={80} maxH={200} />
      </Layer>
      <Layer d={1.1}>
        <RoofSlope x0={-260} x1={880} y={706} h={160} fill="#b44a1c" lean={16} />
        <rect x={700} y={560} width={56} height={140} fill="#e0a25c" {...inked(5)} />
        <Laundry
          x0={120}
          y0={606}
          x1={720}
          y1={572}
          seed={2}
          colors={['#fff3d6', '#5db6a6', '#ffb648', '#e66a5a']}
        />
      </Layer>
    </>
  ),

  'c1-open-dispatch': (u) => (
    <>
      <Layer d={0}>
        <rect x={-200} y={-200} width={W + 400} height={H + 400} fill="#173a45" />
        <rect x={-200} y={-200} width={W + 400} height={H + 400} fill={`url(#${u}fine)`} />
        <rect x={60} y={110} width={360} height={470} fill="#ffd98c" {...inked(8)} />
        <svg
          x={60}
          y={110}
          width={360}
          height={470}
          viewBox="0 0 360 470"
          preserveAspectRatio="xMidYMid slice"
        >
          <rect width="360" height="470" fill="#f7c27a" />
          <circle cx={250} cy={300} r={70} fill="#fff0b8" />
          <Skyline
            y={470}
            x0={-20}
            x1={380}
            seed={8}
            wall="#d99a55"
            roof="#b44a1c"
            minH={70}
            maxH={200}
            minW={40}
            maxW={90}
            line={3}
          />
        </svg>
        <line x1={240} y1={110} x2={240} y2={580} {...inked(8)} />
        <line x1={60} y1={340} x2={420} y2={340} {...inked(8)} />
      </Layer>
      <Layer d={0.3}>
        <rect x={520} y={90} width={620} height={400} fill="#0f2a33" {...inked(8)} />
        {(() => {
          const rnd = seq(31);
          const nodes = Array.from({ length: 16 }, (_, i) => [
            560 + (i % 4) * 150 + rnd() * 50,
            130 + Math.floor(i / 4) * 90 + rnd() * 30,
          ]);
          return (
            <g>
              {nodes.slice(0, -1).map(([x, y], i) => {
                const [x2, y2] = nodes[(i * 5 + 3) % nodes.length];
                return (
                  <line
                    key={i}
                    x1={x}
                    y1={y}
                    x2={x2}
                    y2={y2}
                    stroke="#5db6a6"
                    strokeWidth="4"
                    opacity="0.8"
                  />
                );
              })}
              {nodes.map(([x, y], i) => (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={11}
                  fill={i % 5 === 2 ? '#2a3b40' : '#ffb648'}
                  {...inked(3)}
                />
              ))}
            </g>
          );
        })()}
        <rect x={540} y={460} width={160} height={18} fill="#5db6a6" opacity="0.6" />
      </Layer>
      <Layer d={0.7}>
        <Dess x={1260} y={760} s={1.25} />
      </Layer>
      <Layer d={1}>
        <rect x={-200} y={660} width={W + 400} height={300} fill="#22313a" {...inked(8)} />
        {Array.from({ length: 9 }, (_, i) => (
          <rect
            key={i}
            x={120 + i * 90}
            y={690}
            width={46}
            height={28}
            rx={5}
            fill={i % 3 === 0 ? '#ffb648' : '#3d5560'}
            {...inked(4)}
          />
        ))}
        <rect x={980} y={600} width={70} height={80} rx={8} fill="#e8e2d6" {...inked(6)} />
        <path d="M1050,620 q30,0 30,24 q0,24 -30,24" fill="none" {...inked(6)} />
      </Layer>
    </>
  ),

  'c1-open-kite': (u) => (
    <>
      <Layer d={0}>
        <Sky
          u={u}
          stops={[
            [0, '#2c86a0'],
            [0.55, '#8fd0c2'],
            [1, '#ffe3a6'],
          ]}
        />
        <Sun u={u} x={260} y={180} r={90} fill="#fff6cf" />
      </Layer>
      <Layer d={0.25}>
        <Skyline
          y={810}
          seed={7}
          wall="#e9cfa6"
          roof="#e2a079"
          minH={40}
          maxH={120}
          minW={40}
          maxW={80}
          line={3}
          windows={false}
        />
        <Spire x={1380} y={800} h={360} fill="#d9b98a" />
      </Layer>
      <Layer d={0.5}>
        <Streaks x={-100} y={180} w={1300} h={380} n={10} seed={12} />
      </Layer>
      <Layer d={1}>
        <polygon points="-200,900 -200,700 1100,600 1900,640 1900,900" fill="#b44a1c" {...inked(8)} />
        <line x1={-200} y1={700} x2={1100} y2={600} stroke={INK} strokeWidth="14" />
        {Array.from({ length: 7 }, (_, i) => (
          <line
            key={i}
            x1={-200}
            y1={735 + i * 30}
            x2={1500}
            y2={628 + i * 30}
            stroke="#9d3f17"
            strokeWidth="6"
          />
        ))}
        <Figure x={830} y={622} s={440} pose="crouch" parcel {...KITE} />
      </Layer>
    </>
  ),

  'c1-open-guardian': (u) => (
    <>
      <Layer d={0}>
        <Sky
          u={u}
          stops={[
            [0, '#3b97a5'],
            [0.6, '#bfe3cf'],
            [1, '#ffe7b0'],
          ]}
        />
      </Layer>
      <Layer d={0.3}>
        <Skyline
          y={600}
          seed={13}
          wall="#e9cfa6"
          roof="#dc9a6e"
          minH={60}
          maxH={150}
          line={3}
          windows={false}
        />
      </Layer>
      <Layer d={0.6}>
        <polygon points="-200,600 1800,600 1800,900 -200,900" fill="#d9b27a" {...inked(4)} />
        <polygon points="700,900 1180,600 1260,600 1100,900" fill="#c49a62" {...inked(4)} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <line
            key={i}
            x1={1160 - i * 60}
            y1={612 + i * 50}
            x2={1250 - i * 40}
            y2={612 + i * 50}
            stroke={INK}
            strokeWidth="3"
            opacity="0.6"
          />
        ))}
        <Figure x={1230} y={630} s={70} pose="run" parcel {...KITE} />
      </Layer>
      <Layer d={1}>
        <Guardian x={470} y={790} s={500} />
        <rect x={290} y={330} width={46} height={420} fill={`url(#${u}hatch)`} opacity="0.7" />
      </Layer>
    </>
  ),

  'c1-open-leap': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={DAWN} />
        <Sun u={u} x={800} y={420} r={170} fill="#fff1bd" />
      </Layer>
      <Layer d={0.2}>
        <Spire x={1360} y={660} h={400} fill="#d9b98a" />
        <Skyline
          y={700}
          seed={19}
          wall="#ecc996"
          roof="#d98a5c"
          minH={50}
          maxH={140}
          line={3}
          windows={false}
        />
      </Layer>
      <Layer d={0.35}>
        <SpeedLines x={800} y={420} n={40} r0={230} color="#ffffff" seed={5} width={10} />
      </Layer>
      <Layer d={0.7}>
        <RoofSlope x0={-260} x1={560} y={610} h={200} fill="#b44a1c" lean={10} />
        <RoofSlope x0={1040} x1={1860} y={650} h={160} fill="#a94420" lean={-8} />
        <rect x={560} y={700} width={480} height={200} fill="#3b2a24" />
      </Layer>
      <Layer d={1}>
        <Streaks x={240} y={330} w={520} h={180} n={7} seed={22} />
        <Figure x={800} y={520} s={300} pose="leap" parcel {...KITE} />
      </Layer>
    </>
  ),

  // ===== Sable ==============================================================================
  'c1-sable-roofs': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={DUSK} />
        <Sun u={u} x={1010} y={520} r={150} fill="#ffcf7a" ring="#ffd9a0" />
        <Birds x={240} y={170} n={5} seed={8} s={1.1} />
      </Layer>
      <Layer d={0.25}>
        <Skyline
          y={720}
          seed={23}
          wall="#3b2c52"
          roof="#2b2240"
          minH={60}
          maxH={170}
          line={3}
          windows={false}
        />
      </Layer>
      <Layer d={0.55}>
        <Cathedral x={1010} y={860} s={1.05} fill="#2b2240" light="#ffb15e" />
        <Figure x={1010} y={432} s={64} pose="run" {...SABLE} hood />
      </Layer>
      <Layer d={1}>
        <RoofSlope x0={-260} x1={700} y={720} h={140} fill="#3a2440" tile="#2a1a30" lean={18} />
      </Layer>
    </>
  ),

  'c1-sable-close': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={DUSK} />
      </Layer>
      <Layer d={0.3}>
        <Cathedral x={300} y={900} s={1.2} fill="#2b2240" light="#ffb15e" />
        <Cathedral x={1450} y={980} s={0.9} fill="#33284a" light="#ff9a5e" />
      </Layer>
      <Layer d={0.6}>
        <Streaks x={-100} y={200} w={1500} h={360} n={9} seed={30} color="#ff9ad0" opacity={0.55} />
      </Layer>
      <Layer d={1}>
        <polygon points="420,900 520,720 1100,700 1240,900" fill="#4a3d5e" {...inked(8)} />
        <polygon points="540,722 600,650 700,660 720,712" fill="#5d4f72" {...inked(6)} />
        <Figure x={820} y={720} s={480} pose="crouch" flip {...SABLE} hood />
      </Layer>
    </>
  ),

  'c1-sable-shift': (u) => (
    <>
      <Layer d={0}>
        <Sky
          u={u}
          stops={[
            [0, '#120d24'],
            [0.6, '#3d2148'],
            [1, '#8a3a4e'],
          ]}
        />
      </Layer>
      <Layer d={0.3}>
        <SpeedLines x={930} y={400} n={44} r0={200} color="#2b1f3f" seed={9} width={12} />
      </Layer>
      <Layer d={0.7}>
        <RoofSlope x0={-260} x1={900} y={700} h={160} fill="#3a2440" tile="#2a1a30" lean={6} />
      </Layer>
      <Layer d={1}>
        <Figure x={720} y={600} s={360} pose="leap" {...SABLE} hood />
        <Tear x={960} y={400} h={600} w={74} rim="#ff9ad0" seed={4} />
      </Layer>
    </>
  ),

  // ===== the Gatekeeper ======================================================================
  'c1-gk-gate': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={DUSK} />
        <Sun u={u} x={260} y={560} r={120} fill="#ffcf7a" ring="#ffd9a0" />
      </Layer>
      <Layer d={0.2}>
        <Skyline
          y={820}
          seed={41}
          wall="#4a3656"
          roof="#3a2a48"
          minH={40}
          maxH={120}
          minW={40}
          maxW={80}
          line={3}
          windows={false}
        />
      </Layer>
      <Layer d={0.5}>
        <polygon points="430,900 520,470 1080,470 1170,900" fill="#6b5a6c" {...inked(7)} />
        <rect x={500} y={440} width={600} height={40} fill="#7d6b7c" {...inked(6)} />
        <BellFrame x={560} y={440} s={0.8} fill="#4a3a48" />
        <BellFrame x={1040} y={440} s={0.8} fill="#4a3a48" />
        <Gatekeeper x={800} y={442} s={250} stone="#b9ad94" dark="#867860" />
      </Layer>
      <Layer d={1}>
        <polyline
          points="460,900 640,800 520,760 700,690"
          fill="none"
          stroke="#9a8a8e"
          strokeWidth="44"
          strokeLinejoin="round"
        />
        <polyline
          points="460,900 640,800 520,760 700,690"
          fill="none"
          stroke={INK}
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <Figure x={600} y={780} s={52} pose="run" parcel {...KITE} />
      </Layer>
    </>
  ),

  'c1-gk-face': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={DUSK} dots={false} />
        <rect x={-200} y={-200} width={W + 400} height={H + 400} fill={`url(#${u}dots)`} opacity="0.5" />
      </Layer>
      <Layer d={0.6}>
        <ColossusHead u={u} x={800} y={500} s={0.95} eye={0.25} />
      </Layer>
      <Layer d={1}>
        {(() => {
          const r = seq(17);
          return Array.from({ length: 22 }, (_, i) => (
            <circle key={i} cx={r() * W} cy={r() * H} r={2 + r() * 4} fill="#fff1cf" opacity="0.6" />
          ));
        })()}
      </Layer>
    </>
  ),

  'c1-gk-turn': (u) => (
    <>
      <Layer d={0}>
        <Sky
          u={u}
          stops={[
            [0, '#170f2c'],
            [0.6, '#4b2752'],
            [1, '#b2524a'],
          ]}
        />
      </Layer>
      <Layer d={0.4}>
        <SpeedLines x={700} y={260} n={30} r0={330} color="#2a1c3a" seed={14} width={14} />
      </Layer>
      <Layer d={0.6}>
        <ColossusHead u={u} x={640} y={470} s={0.85} turn={0.8} eye={1} />
        {(() => {
          const r = seq(29);
          return Array.from({ length: 14 }, (_, i) => {
            const x = 380 + r() * 600;
            const y = 360 + r() * 380;
            const s = 10 + r() * 18;
            return (
              <polygon
                key={i}
                points={`${x},${y} ${x + s},${y + s * 0.3} ${x + s * 0.4},${y + s}`}
                fill="#a89c84"
                {...inked(3)}
              />
            );
          });
        })()}
      </Layer>
      <Layer d={1.1}>
        <polygon points="1000,900 1100,760 1800,740 1800,900" fill="#2c2236" {...inked(7)} />
        <Figure x={1300} y={768} s={190} pose="look" flip {...KITE} />
      </Layer>
    </>
  ),

  // ===== the ending ==========================================================================
  'c1-end-fallen': (u) => (
    <>
      <Layer d={0}>
        <Sky
          u={u}
          stops={[
            [0, '#b9c3d3'],
            [0.6, '#dfe5ee'],
            [1, '#f3f5f9'],
          ]}
        />
      </Layer>
      <Layer d={0.3}>
        <Skyline
          y={840}
          seed={43}
          wall="#e3e9f1"
          roof="#c9d3e0"
          minH={60}
          maxH={160}
          line={3}
          windows={false}
        />
      </Layer>
      <Layer d={0.6}>
        <rect x={300} y={690} width={1000} height={260} fill="#c4cbd6" {...inked(7)} />
        <BellFrame x={420} y={700} s={0.9} fill="#a7b0bf" bell="#d9dee6" />
        <g transform="rotate(-18 1180 700)">
          <BellFrame x={1180} y={700} s={0.9} fill="#a7b0bf" bell="#d9dee6" />
        </g>
        <Gatekeeper x={860} y={660} s={430} tilt={-32} stone="#d6dbe3" dark="#aab3c0" crack />
      </Layer>
      <Layer d={1}>
        {(() => {
          const r = seq(37);
          return Array.from({ length: 30 }, (_, i) => (
            <rect
              key={i}
              x={r() * W}
              y={r() * H}
              width={6 + r() * 14}
              height={6 + r() * 10}
              fill="#aab3c0"
              {...inked(2)}
              transform={`rotate(${r() * 90} ${r() * W} ${r() * H})`}
            />
          ));
        })()}
        <PlateCracks seed={3} />
      </Layer>
    </>
  ),

  'c1-end-plate': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={PLATE} />
        <circle cx={1220} cy={300} r={120} fill="#ffffff" {...inked(4)} />
      </Layer>
      <Layer d={0.2}>
        <Birds x={300} y={180} n={7} seed={6} s={1.3} color="#8796ab" />
        <Skyline
          y={560}
          seed={1}
          wall="#eef2f7"
          roof="#d7dee8"
          minH={40}
          maxH={110}
          line={3}
          windows={false}
        />
      </Layer>
      <Layer d={0.4}>
        <Aqueduct x0={380} x1={1800} y={520} h={130} fill="#e4e9f0" />
        <Spire x={1150} y={610} h={480} fill="#e1e7ef" light="#ffffff" />
        <Gatekeeper x={210} y={492} s={118} stone="#e4e9f0" dark="#c6cfdb" />
      </Layer>
      <Layer d={0.7}>
        <Skyline y={700} seed={4} wall="#f1f4f8" roof="#d0d8e3" shade="#e2e8f0" minH={80} maxH={200} />
      </Layer>
      <Layer d={1}>
        <RoofSlope x0={-260} x1={880} y={706} h={160} fill="#dfe5ee" tile="#c3ccd8" lean={16} />
        <Laundry
          x0={120}
          y0={606}
          x1={720}
          y1={572}
          seed={2}
          colors={['#ffffff', '#e4eaf2', '#f2f4f8', '#dde4ee']}
        />
        <PlateCracks seed={12} color="#9fb0c6" n={9} />
      </Layer>
    </>
  ),

  'c1-end-sable': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={PLATE} />
      </Layer>
      <Layer d={0.3}>
        <Skyline
          y={700}
          seed={44}
          wall="#eef2f7"
          roof="#d7dee8"
          minH={80}
          maxH={240}
          line={3}
          windows={false}
        />
        <Spire x={300} y={700} h={460} fill="#e1e7ef" light="#ffffff" />
        <PlateCracks seed={18} color="#9fb0c6" n={6} />
      </Layer>
      <Layer d={0.6}>
        <RoofSlope x0={820} x1={1860} y={650} h={200} fill="#dfe5ee" tile="#c3ccd8" lean={-6} />
        <Figure x={1120} y={652} s={330} pose="stand" flip {...SABLE} />
      </Layer>
      <Layer d={1.2}>
        <Figure x={250} y={1000} s={720} pose="look" {...KITE} skin="#2a1d17" parcel />
      </Layer>
    </>
  ),

  'c1-end-shift': (u) => (
    <>
      <Layer d={0}>
        <Sky u={u} stops={PLATE} />
        <Skyline
          y={760}
          seed={45}
          wall="#eef2f7"
          roof="#d7dee8"
          minH={60}
          maxH={200}
          line={3}
          windows={false}
        />
      </Layer>
      <Layer d={0.35}>
        <SpeedLines x={880} y={400} n={46} r0={240} color="#2b3656" seed={21} width={11} />
      </Layer>
      <Layer d={0.7}>
        <PlateCracks seed={27} color="#7d8ea6" n={10} />
      </Layer>
      <Layer d={1}>
        <Figure x={700} y={580} s={340} pose="leap" parcel {...KITE} />
        <Tear x={930} y={400} h={640} w={88} seed={7} />
      </Layer>
    </>
  ),

  'c1-end-curator': (u) => (
    <>
      <Layer d={0}>
        <rect x={-200} y={-200} width={W + 400} height={H + 400} fill="#e8e2d6" />
        <rect x={-200} y={-200} width={W + 400} height={H + 400} fill={`url(#${u}fine)`} opacity="0.6" />
        <rect x={-200} y={690} width={W + 400} height={300} fill="#d6cdbd" {...inked(6)} />
      </Layer>
      <Layer d={0.3}>
        <Plate x={60} y={170} w={280} h={180} city={false} />
        <Plate x={60} y={430} w={280} h={180} seed={23} />
        <Plate x={1260} y={170} w={280} h={180} seed={25} />
        <Plate x={1260} y={430} w={280} h={180} city={false} />
      </Layer>
      <Layer d={0.5}>
        <polygon points="620,-200 980,-200 1120,700 480,700" fill="#fff6d8" opacity="0.45" />
        <Plate x={540} y={110} w={520} h={300} seed={1} />
      </Layer>
      <Layer d={1}>
        <Curator x={800} y={900} s={1.05} />
      </Layer>
    </>
  ),

  // ===== assembly (drawn small, over the turntable) ===========================================
  'asm-rise': () => (
    <>
      <Layer d={0}>
        <rect x={-200} y={-200} width={W + 400} height={H + 400} fill="#101527" />
        <ellipse cx={800} cy={600} rx={600} ry={300} fill="#ffc94d" opacity="0.12" />
      </Layer>
      <Layer d={0.5}>
        <Socket x={800} y={640} rx={360} ry={86} glow="#ffc94d" />
      </Layer>
      <Layer d={1}>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          const x = 800 + Math.cos(a) * 380;
          const base = 640 + Math.sin(a) * 99;
          const y = base - 150 - ((i * 37) % 120);
          return (
            <g key={i}>
              <Trail x={x} y={y + 20} h={base - y - 20} color="#ffe07a" />
              <Shard x={x} y={y} s={1.5} rot={i * 23} />
            </g>
          );
        })}
      </Layer>
    </>
  ),

  'asm-orbit': () => (
    <>
      <Layer d={0}>
        <rect x={-200} y={-200} width={W + 400} height={H + 400} fill="#101527" />
        <circle cx={800} cy={400} r={150} fill="#ffc94d" opacity="0.25" />
        <circle cx={800} cy={400} r={70} fill="#fff1b8" {...inked(5)} />
      </Layer>
      <Layer d={0.6}>
        <ellipse
          cx={800}
          cy={400}
          rx={470}
          ry={170}
          fill="none"
          stroke="#ffe07a"
          strokeWidth="6"
          strokeDasharray="70 40"
          opacity="0.7"
        />
        <ellipse
          cx={800}
          cy={400}
          rx={380}
          ry={130}
          fill="none"
          stroke="#ffe07a"
          strokeWidth="4"
          strokeDasharray="40 60"
          opacity="0.5"
        />
      </Layer>
      <Layer d={1}>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return (
            <Shard
              key={i}
              x={800 + Math.cos(a) * 470}
              y={400 + Math.sin(a) * 170}
              s={1.4}
              rot={(a * 180) / Math.PI + 90}
            />
          );
        })}
      </Layer>
    </>
  ),

  'asm-lock': () => (
    <>
      <Layer d={0}>
        <rect x={-200} y={-200} width={W + 400} height={H + 400} fill="#101527" />
        <circle cx={800} cy={400} r={330} fill="#ffc94d" opacity="0.16" />
        <circle cx={800} cy={400} r={190} fill="#ffe07a" opacity="0.3" />
      </Layer>
      <Layer d={0.6}>
        {[-1, 1].map((sg) => (
          <g key={sg} transform={`translate(800 400) rotate(${sg * 38})`}>
            <path
              d="M-26,250 L-20,-180 Q0,-300 40,-260 Q20,-200 22,250 Z"
              fill="#cfd8e6"
              {...inked(7)}
              transform={sg < 0 ? 'scale(-1 1)' : undefined}
            />
            <rect x={-42} y={250} width={84} height={22} rx={6} fill="#c9a25a" {...inked(5)} />
            <rect x={-16} y={272} width={32} height={70} fill="#171b29" {...inked(5)} />
          </g>
        ))}
      </Layer>
      <Layer d={1}>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return (
            <Shard
              key={i}
              x={800 + Math.cos(a) * 140}
              y={400 + Math.sin(a) * 140}
              s={0.9}
              rot={(a * 180) / Math.PI + 90}
            />
          );
        })}
      </Layer>
    </>
  ),
};

/** One panel's illustration, filling its frame (a 2:1 board, cropped to fit). */
export function PanelArt({ id, u }: { id: string; u: string }) {
  const draw = ART[id as PanelArtId];
  return (
    <svg className="pp-art" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <Patterns u={u} />
      </defs>
      {draw ? draw(u) : <rect width={W} height={H} fill="#222" />}
    </svg>
  );
}

export const hasPanelArt = (id: string): boolean => id in ART;
