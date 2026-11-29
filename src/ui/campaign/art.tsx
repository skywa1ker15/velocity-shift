/**
 * Chapter illustrations. Original artwork drawn here in SVG, one layered scene per chapter, from
 * the palettes and landmarks in docs/campaign/02. No photographs and no external images.
 *
 * Every scene is built from the same four layers, back to front:
 *   art-sky   the sky and its light        art-far   the distance
 *   art-mid   the landmarks                art-near  the foreground
 * so a locked chapter can be shown as a silhouette of the same drawing: campaign.css repaints the
 * three solid layers as flat ink and keeps only the lights. Two helper classes say what a shape is
 * when that happens: `ln` is a line (it must not be filled), `lt` is a light (it stays lit).
 *
 * Everything is static and placed by fixed numbers: no randomness, nothing redrawn over time.
 */
import type { ReactNode } from 'react';
import type { ChapterId } from '../../campaign/contract';

const W = 480;
const H = 340;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** A dot screen that fades from one edge: the halftone the game's comic plates use. */
function Halftone({
  id,
  color,
  size = 7,
  r = 1.6,
  from,
}: {
  id: string;
  color: string;
  size?: number;
  r?: number;
  /** Where the dots are densest. */
  from: 'top' | 'bottom' | 'left' | 'right';
}) {
  const v = from === 'top' || from === 'bottom';
  return (
    <>
      <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse" patternTransform="rotate(24)">
        <circle cx={size / 2} cy={size / 2} r={r} fill={color} />
      </pattern>
      <linearGradient
        id={id + 'g'}
        x1={from === 'right' ? 1 : 0}
        y1={from === 'bottom' ? 1 : 0}
        x2={from === 'left' ? 1 : 0}
        y2={from === 'top' ? 1 : 0}
        gradientUnits="objectBoundingBox"
      >
        <stop offset="0" stopColor="#fff" />
        <stop offset={v ? 0.85 : 0.8} stopColor="#000" />
      </linearGradient>
      <mask id={id + 'm'} maskContentUnits="objectBoundingBox">
        <rect width="1" height="1" fill={`url(#${id}g)`} />
      </mask>
    </>
  );
}

// ----- 1 · Halcyon, the relay city: sandstone, tiled roofs, the aqueduct, the spire, the Gatekeeper
function Halcyon({ u }: { u: string }) {
  const blocks: [number, number, number, number][] = [
    [262, 196, 34, 56],
    [292, 176, 30, 76],
    [320, 204, 40, 48],
    [356, 186, 28, 66],
    [414, 198, 36, 54],
    [446, 178, 40, 74],
  ];
  return (
    <>
      <defs>
        <linearGradient id={u + 'sky'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#127b8a" />
          <stop offset="0.36" stopColor="#58b6a4" />
          <stop offset="0.6" stopColor="#ffdc8f" />
          <stop offset="1" stopColor="#f29a45" />
        </linearGradient>
        <Halftone id={u + 'ht'} color="#c2571f" from="bottom" />
        <Halftone id={u + 'st'} color="#4d5a60" from="left" size={6} r={1.5} />
      </defs>
      <g className="art-sky">
        <rect width={W} height={H} fill={`url(#${u}sky)`} />
        <circle cx="352" cy="146" r="82" fill="#fff4cc" opacity="0.26" />
        <circle cx="352" cy="146" r="46" fill="#fff7da" />
        <rect y="96" width={W} height="160" fill={`url(#${u}ht)`} mask={`url(#${u}htm)`} opacity="0.42" />
        {/* the Stall: a wedge of the sky where the colour has drained out */}
        <path d="M0 0H168L74 118 0 150Z" fill="#aab3b3" opacity="0.5" />
        <path d="M0 0H168L74 118 0 150Z" fill={`url(#${u}st)`} mask={`url(#${u}stm)`} opacity="0.7" />
      </g>
      <g className="art-far">
        <path d="M0 232C60 214 120 222 176 206c50-14 96 4 150-6 60-11 104 6 154-10V260H0Z" fill="#e9ae6d" />
        {/* the aqueduct */}
        <path
          fillRule="evenodd"
          fill="#d99a5b"
          d={
            'M0 170H306V178H300V256H0Z' +
            range(8)
              .map((i) => `M${8 + i * 37} 256V207a13 13 0 0 1 26 0V256Z`)
              .join('')
          }
        />
        <rect y="170" width="306" height="4" fill="#f4c98a" />
      </g>
      <g className="art-mid">
        {blocks.map(([x, y, w, h], i) => (
          <g key={i}>
            <rect x={x} y={y} width={w} height={h} fill="#e6ac66" />
            <rect x={x} y={y} width={w * 0.34} height={h} fill="#c98448" />
            <path d={`M${x - 4} ${y}L${x + w / 2} ${y - 13}L${x + w + 4} ${y}Z`} fill="#b9503a" />
            <rect className="lt" x={x + w * 0.52} y={y + 12} width="5" height="8" fill="#1d6f76" />
            <rect className="lt" x={x + w * 0.52} y={y + 30} width="5" height="8" fill="#1d6f76" />
          </g>
        ))}
        {/* the signal spire */}
        <path d="M393 252L397 74 400 30 403 74 407 252Z" fill="#f1c486" />
        <path d="M393 252L397 74 400 30V252Z" fill="#c98448" />
        <path d="M391 96H409V101H391ZM390 140H410V145H390ZM389 186H411V191H389Z" fill="#b9503a" />
        <path
          className="ln"
          d="M400 98L372 84M400 142L430 124"
          stroke="#8a4a2c"
          strokeWidth="3"
          fill="none"
        />
        <circle cx="370" cy="82" r="8" fill="#f6d9a6" />
        <circle cx="432" cy="122" r="7" fill="#f6d9a6" />
        <circle className="lt" cx="400" cy="29" r="4" fill="#fff" />
        <path
          className="ln"
          d="M386 22a16 16 0 0 1 28 0M379 14a26 26 0 0 1 42 0"
          stroke="#fff"
          strokeWidth="2"
          fill="none"
          opacity="0.7"
        />
        {/* the Gatekeeper, standing over the gate with its blade planted */}
        <path d="M150 256L18 318H96L252 256Z" fill="#8a4127" opacity="0.32" />
        <path d="M146 166H254V178H146ZM150 178H174V256H150ZM226 178H250V256H226Z" fill="#dba264" />
        <path d="M146 166H180V178H174V256H150V178H146Z" fill="#b87840" />
        <path d="M174 256V214a26 26 0 0 1 52 0V256Z" fill="#7c3c28" opacity="0.55" />
        <path
          d="M184 166L187 122H198L199 166ZM201 166L202 122H213L216 166ZM178 122L172 86 188 78H212L228 86 222 122Z"
          fill="#e2ab6c"
        />
        <path d="M184 166L187 122H198L199 166ZM178 122L172 86 188 78H200V122Z" fill="#b87840" />
        <path d="M164 92L174 76 190 80 186 96ZM236 92L226 76 210 80 214 96Z" fill="#c98f55" />
        <path d="M192 76L190 62 200 54 210 62 208 76Z" fill="#e2ab6c" />
        <path d="M192 76L190 62 200 54V76Z" fill="#b87840" />
        <path d="M197 98H203V168L200 176 197 168ZM186 96H214V102H186Z" fill="#7a3f2a" />
        <rect className="lt" x="196" y="63" width="8" height="3" fill="#2fd0c4" />
      </g>
      <g className="art-near">
        <path d="M0 340V286L58 260 152 292V340Z" fill="#5a2c22" />
        <path d="M0 286L58 260 152 292 150 300 58 270 0 296Z" fill="#b9503a" />
        <path d="M298 340V302L366 276 480 302V340Z" fill="#5a2c22" />
        <path d="M298 302L366 276 480 302V311L366 286 298 311Z" fill="#b9503a" />
        <rect x="96" y="252" width="14" height="26" fill="#3e1d18" />
        <rect x="420" y="268" width="12" height="24" fill="#3e1d18" />
        <path className="ln" d="M150 292Q226 322 300 302" stroke="#3e1d18" strokeWidth="2" fill="none" />
        <path
          d="M172 302l11 3-1 17-11-2ZM200 311l12 1 1 17-12-1ZM232 314l12-2 2 16-12 2ZM264 309l10-4 3 15-10 4Z"
          fill="#f6ead2"
        />
        <path d="M200 311l12 1 1 17-12-1Z" fill="#2aa7a0" />
      </g>
    </>
  );
}

// ----- 2 · Maren, the drowned archive: rain, the Frozen Wave, the rotunda, the lighthouse
function Maren({ u }: { u: string }) {
  const towers: [number, number, number][] = [
    [214, 150, 26],
    [236, 172, 22],
    [352, 138, 24],
    [372, 166, 26],
    [452, 150, 30],
  ];
  return (
    <>
      <defs>
        <linearGradient id={u + 'sky'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a121c" />
          <stop offset="0.5" stopColor="#1a2a3b" />
          <stop offset="1" stopColor="#2c4358" />
        </linearGradient>
        <linearGradient id={u + 'wave'} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8fd0d6" />
          <stop offset="0.45" stopColor="#3c7f90" />
          <stop offset="1" stopColor="#16323f" />
        </linearGradient>
        <pattern
          id={u + 'rain'}
          width="22"
          height="30"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(14)"
        >
          <path d="M4 0V13M15 14V30" stroke="#cfe6f2" strokeWidth="1" />
        </pattern>
        <Halftone id={u + 'ht'} color="#5fa0b8" from="top" size={6} r={1.3} />
      </defs>
      <g className="art-sky">
        <rect width={W} height={H} fill={`url(#${u}sky)`} />
        <path d="M0 0H480V38C420 60 380 30 318 50 262 68 212 34 150 54 96 70 44 40 0 60Z" fill="#070d15" />
        <rect width={W} height="130" fill={`url(#${u}ht)`} mask={`url(#${u}htm)`} opacity="0.3" />
        <path
          className="ln"
          d="M322 44L306 86 324 92 298 138 312 143 290 182"
          stroke="#f4fbff"
          strokeWidth="9"
          fill="none"
          opacity="0.16"
          strokeLinejoin="round"
        />
        <path
          className="ln lt"
          d="M322 44L306 86 324 92 298 138 312 143 290 182"
          stroke="#f4fbff"
          strokeWidth="2.6"
          fill="none"
          strokeLinejoin="round"
        />
        <rect width={W} height={H} fill={`url(#${u}rain)`} opacity="0.2" />
      </g>
      <g className="art-far">
        {towers.map(([x, y, w], i) => (
          <g key={i}>
            <rect x={x} y={y} width={w} height={236 - y} fill="#16232f" />
            <path d={`M${x - 3} ${y}L${x + w / 2} ${y - 9}L${x + w + 3} ${y}Z`} fill="#0f1a24" />
            <path
              className="ln"
              d={`M${x + 4} 236V252M${x + w - 4} 236V252`}
              stroke="#0f1a24"
              strokeWidth="3"
              fill="none"
            />
            <rect className="lt" x={x + 5} y={y + 14} width="4" height="6" fill="#ffc76a" />
            <rect className="lt" x={x + w - 10} y={y + 34} width="4" height="6" fill="#ffc76a" />
          </g>
        ))}
        {/* the library rotunda */}
        <path d="M262 232V190a36 36 0 0 1 72 0V232Z" fill="#1c2c3a" />
        <path d="M256 186H340V193H256ZM292 150H304V158H292Z" fill="#253a4b" />
        <path
          d="M270 232V198H276V232ZM286 232V198H292V232ZM304 232V198H310V232ZM320 232V198H326V232Z"
          fill="#2c4459"
        />
        <circle className="lt" cx="298" cy="174" r="5" fill="#ffc76a" />
        {/* the lighthouse and its beam */}
        <path d="M424 104L176 60V112Z" fill="#fff0b8" opacity="0.13" />
        <path d="M412 236L417 110H431L436 236Z" fill="#22364a" />
        <path d="M412 236L417 110H424V236Z" fill="#162532" />
        <path d="M411 106H437V112H411ZM416 92H432V106H416ZM418 86L424 78 430 86Z" fill="#2f4a61" />
        <rect className="lt" x="419" y="95" width="10" height="9" fill="#fff0b8" />
        <path d="M414 150H434V156H414ZM413 190H435V196H413Z" fill="#0f1a24" />
      </g>
      <g className="art-mid">
        {/* the Frozen Wave: a flood held at the instant it broke */}
        <path
          d="M-10 340V146C22 88 84 50 152 58c52 6 82 40 76 78-12-22-36-34-60-30 24 22 30 58 10 94C150 248 92 268 70 340Z"
          fill={`url(#${u}wave)`}
        />
        <path d="M24 150C52 104 100 76 150 74c-40 14-76 46-96 96Z" fill="#c3ecee" opacity="0.5" />
        <path d="M60 232c20-44 54-72 96-82-26 22-44 54-52 96Z" fill="#a4dfe2" opacity="0.28" />
        <path
          className="ln"
          d="M12 196C40 130 92 92 152 90M40 268C60 200 104 160 160 150M150 58c44 4 74 30 78 70"
          stroke="#eafcff"
          strokeWidth="1.6"
          fill="none"
          opacity="0.75"
        />
        <path
          d="M230 96l7-5 5 7-7 5ZM246 122l5-4 4 5-5 4ZM214 78l6-3 3 6-6 3ZM238 148l4-3 3 4-4 3ZM256 104l4-2 2 4-4 2ZM204 132l5-2 2 5-5 2ZM222 162l4-2 2 4-4 2Z"
          fill="#f4fbff"
        />
      </g>
      <g className="art-near">
        <rect y="236" width={W} height="104" fill="#060a11" />
        <path
          className="ln lt"
          d="M219 246V262M241 250V270M298 244V266M357 246V260M377 252V272M424 244V282"
          stroke="#ffc76a"
          strokeWidth="2.5"
          fill="none"
          opacity="0.55"
        />
        <path
          className="ln"
          d="M96 258H186M250 286H342M380 300H470M130 310H210"
          stroke="#2c4358"
          strokeWidth="1.6"
          fill="none"
        />
        <path d="M150 300H286L270 322H166Z" fill="#0d1620" />
        <path d="M196 300V286H238V300Z" fill="#101c28" />
        <path className="ln" d="M352 340V258M344 258H368" stroke="#0f1a24" strokeWidth="4" fill="none" />
        <circle className="lt" cx="366" cy="266" r="15" fill="#ffc76a" opacity="0.22" />
        <circle className="lt" cx="366" cy="266" r="5" fill="#ffd98f" />
        <path
          className="ln lt"
          d="M22 340q8-18 0-34t4-28M52 340q-8-14 0-26t-2-22M448 340q8-16 0-30M90 340q6-12 0-22"
          stroke="#3df0c8"
          strokeWidth="2.4"
          fill="none"
          strokeLinecap="round"
        />
        <path
          className="lt"
          d="M26 272l3 3-3 3-3-3ZM50 288l3 3-3 3-3-3ZM448 304l3 3-3 3-3-3ZM70 322l2 2-2 2-2-2Z"
          fill="#9bffe6"
        />
      </g>
    </>
  );
}

// ----- 3 · Emberlock, the foundry of hours: the Clockface, the Causeway, the crucible
function Emberlock({ u }: { u: string }) {
  const cx = 246;
  const cy = 148;
  const teeth = range(28)
    .map((i) => {
      const a0 = (i / 28) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / 56;
      const p = (a: number, r: number) =>
        `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
      return `L${p(a0, 99)}L${p(a0 + 0.03, 110)}L${p(a1 - 0.03, 110)}L${p(a1, 99)}`;
    })
    .join('');
  const ticks = range(12)
    .map((i) => {
      const a = (i / 12) * Math.PI * 2;
      const r0 = i % 3 === 0 ? 64 : 71;
      return `M${(cx + Math.cos(a) * r0).toFixed(1)} ${(cy + Math.sin(a) * r0).toFixed(1)}L${(cx + Math.cos(a) * 80).toFixed(1)} ${(cy + Math.sin(a) * 80).toFixed(1)}`;
    })
    .join('');
  return (
    <>
      <defs>
        <linearGradient id={u + 'sky'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b090e" />
          <stop offset="0.45" stopColor="#2b120f" />
          <stop offset="0.8" stopColor="#9a3410" />
          <stop offset="1" stopColor="#ff7a1a" />
        </linearGradient>
        <linearGradient id={u + 'pour'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff0b0" />
          <stop offset="1" stopColor="#ff5a14" />
        </linearGradient>
        <Halftone id={u + 'ht'} color="#ff8a2a" from="bottom" size={8} r={2.2} />
      </defs>
      <g className="art-sky">
        <rect width={W} height={H} fill={`url(#${u}sky)`} />
        <rect y="60" width={W} height="280" fill={`url(#${u}ht)`} mask={`url(#${u}htm)`} opacity="0.55" />
      </g>
      <g className="art-far">
        <path
          d="M22 256V96H44V256ZM58 256V126H76V256ZM408 256V84H432V256ZM444 256V120H462V256Z"
          fill="#17131a"
        />
        <path
          d="M22 96H44V104H22ZM58 126H76V132H58ZM408 84H432V92H408ZM444 120H462V126H444Z"
          fill="#ff7a1a"
          className="lt"
        />
        <path
          d="M33 92c-16-6-18-26-4-34-6-18 14-32 28-22 10-14 34-8 34 10 16 0 22 20 8 28 4 14-14 24-26 14-10 12-32 12-40 4ZM420 80c-14-8-12-28 4-32-2-18 22-26 32-12 14-8 30 6 24 20 14 6 12 26-4 28-4 14-26 16-32 4-10 6-22 0-24-8Z"
          fill="#1b1519"
        />
        <path
          className="ln"
          d="M40 86c16 8 34 4 44-8M428 76c14 6 30 2 38-10"
          stroke="#ff7a1a"
          strokeWidth="2"
          fill="none"
          opacity="0.6"
        />
      </g>
      <g className="art-mid">
        {/* the Clockface */}
        <path d={`M${cx + 99} ${cy}${teeth}Z`} fill="#0d0d12" />
        <circle cx={cx} cy={cy} r="97" fill="#1d3044" />
        <circle cx={cx} cy={cy} r="86" fill="#0f1822" />
        <circle className="ln" cx={cx} cy={cy} r="86" fill="none" stroke="#3d6a8f" strokeWidth="3" />
        <path className="ln lt" d={ticks} stroke="#ffb347" strokeWidth="3.4" fill="none" />
        <path
          d={`M${cx - 5} ${cy + 6}L${cx - 44} ${cy - 30}L${cx - 38} ${cy - 36}L${cx + 4} ${cy - 5}Z`}
          fill="#ffb347"
          className="lt"
        />
        <path
          d={`M${cx - 4} ${cy + 5}L${cx + 46} ${cy - 56}L${cx + 52} ${cy - 50}L${cx + 5} ${cy + 3}Z`}
          fill="#ffd27a"
          className="lt"
        />
        <circle cx={cx} cy={cy} r="9" fill="#0d0d12" />
        <circle className="lt" cx={cx} cy={cy} r="4" fill="#ff7a1a" />
        {/* the foundry's roofline across the foot of the clock */}
        <path
          d="M96 340V226L128 206V226L160 206V226L192 206V226L224 206V226L256 206V226L288 206V226L320 206V226L352 206V226L384 206V340Z"
          fill="#0d0d12"
        />
        <path
          className="lt"
          d="M108 246H120V252H108ZM140 246H152V252H140ZM204 246H216V252H204ZM268 246H280V252H268ZM332 246H344V252H332Z"
          fill="#ff9a3c"
        />
      </g>
      <g className="art-near">
        {/* the Causeway, running in from the coast */}
        <path d="M0 268L226 232V240L0 286Z" fill="#2b4a66" />
        <path d="M0 268L226 232V234L0 271Z" fill="#ffb347" className="lt" />
        <path
          d="M14 286V340H26V284ZM58 277V340H68V275ZM98 269V340H107V267ZM134 262V340H142V260ZM166 255V340H173V254ZM194 250V340H200V248Z"
          fill="#1a2c3d"
        />
        {/* the crucible, pouring */}
        <path d="M352 196L452 176 462 226 372 250Z" fill="#0d0d12" />
        <path d="M352 196L452 176 454 186 356 207Z" fill="#3d6a8f" />
        <path
          d="M358 204C344 232 350 280 346 340H366C368 286 362 240 372 210Z"
          fill={`url(#${u}pour)`}
          className="lt"
        />
        <ellipse cx="356" cy="336" rx="78" ry="14" fill="#ffb347" className="lt" />
        <ellipse cx="356" cy="338" rx="46" ry="7" fill="#fff0b0" className="lt" />
        <path
          className="lt"
          d="M320 300l3 4-3 4-3-4ZM392 290l3 4-3 4-3-4ZM300 318l2 3-2 3-2-3ZM410 312l2 3-2 3-2-3Z"
          fill="#ffd27a"
        />
        <path
          d="M-30 340A62 62 0 0 1 86 340ZM-8 286l14-6 6 14ZM34 272l15 2-2 15ZM70 288l12 9-9 12Z"
          fill="#08080c"
        />
      </g>
    </>
  );
}

// ----- 4 · Vireo, the glass wilds: crystal canyons, floating islands, the herd, the bowl
function Vireo({ u }: { u: string }) {
  const strider = (x: number, y: number, s: number, key: number) => (
    <g key={key} transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        className="ln"
        d="M-10 0L-22 34-18 78M-3 2L-8 40-4 78M5 2L12 38 8 78M12 0L26 32 22 78"
        stroke="#dffbff"
        strokeWidth="2.2"
        fill="none"
        strokeLinejoin="round"
        opacity="0.9"
      />
      <path d="M-18 0L-4-12 14-10 24-2 8 6-8 6Z" fill="#bff4ff" />
      <path d="M-4-12 14-10 8 6-8 6Z" fill="#7fd8f0" />
      <path d="M22-4L34-12 30-2Z" fill="#dffbff" />
    </g>
  );
  return (
    <>
      <defs>
        <linearGradient id={u + 'sky'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#150932" />
          <stop offset="0.42" stopColor="#3f1c86" />
          <stop offset="0.74" stopColor="#a852d6" />
          <stop offset="1" stopColor="#ffc7a6" />
        </linearGradient>
        <Halftone id={u + 'ht'} color="#ff9ae0" from="bottom" size={7} r={1.5} />
      </defs>
      <g className="art-sky">
        <rect width={W} height={H} fill={`url(#${u}sky)`} />
        <path d="M236 40L60 340H112Z" fill="#6ff0ff" opacity="0.16" />
        <path d="M236 40L150 340H196Z" fill="#9dff7a" opacity="0.14" />
        <path d="M236 40L228 340H270Z" fill="#ffe36a" opacity="0.16" />
        <path d="M236 40L306 340H350Z" fill="#ff9a5c" opacity="0.14" />
        <path d="M236 40L388 340H440Z" fill="#ff7ad9" opacity="0.16" />
        <rect y="150" width={W} height="190" fill={`url(#${u}ht)`} mask={`url(#${u}htm)`} opacity="0.32" />
      </g>
      <g className="art-far">
        <path d="M0 0H74L96 62 70 96 92 150 56 186 70 252H0Z" fill="#2c1368" />
        <path d="M74 0L96 62 70 96 52 40ZM92 150L56 186 44 132Z" fill="#5a2db0" />
        <path d="M480 0H412L384 70 414 110 392 168 430 204 420 252H480Z" fill="#2c1368" />
        <path d="M412 0L384 70 414 110 436 44ZM392 168L430 204 446 150Z" fill="#5a2db0" />
        {/* floating islands, with luminous growth on top */}
        <path d="M206 54H266L256 66 246 92 234 70 216 64Z" fill="#3b1b82" />
        <path d="M206 54H266L262 59H210Z" fill="#7dffd6" className="lt" />
        <path d="M300 98H386L372 112 356 150 340 118 318 110Z" fill="#35177a" />
        <path d="M300 98H386L381 104H305Z" fill="#7dffd6" className="lt" />
        <path className="lt" d="M318 98l4-14 4 14ZM344 98l5-20 5 20ZM366 98l3-10 3 10Z" fill="#b7ffe9" />
        <path d="M96 118H166L154 130 142 166 128 136 110 128Z" fill="#35177a" />
        <path d="M96 118H166L162 124H100Z" fill="#7dffd6" className="lt" />
        <path className="lt" d="M112 118l4-12 4 12ZM138 118l5-18 5 18Z" fill="#b7ffe9" />
      </g>
      <g className="art-mid">
        {/* the Canopy Sea */}
        <path
          d="M0 262c22-20 46-20 66-4 18-22 46-24 66-6 18-20 44-22 64-4 18-20 46-20 64-2 18-22 46-24 66-6 18-20 46-22 64-4 18-18 44-20 60-6 12-12 22-14 30-10V340H0Z"
          fill="#4a1f9c"
        />
        <path
          d="M0 288c26-18 52-16 74 0 22-18 50-18 72-2 22-18 50-18 72 0 22-18 50-16 72 0 22-18 50-18 72 0 22-18 50-16 72 0 16-12 32-14 46-8V340H0Z"
          fill="#2f1470"
        />
        {/* the migrating herd of glass striders */}
        {strider(176, 178, 1.05, 0)}
        {strider(262, 190, 0.8, 1)}
        {strider(322, 200, 0.6, 2)}
      </g>
      <g className="art-near">
        {/* the resonance bowl of the Chorus */}
        <path
          className="ln lt"
          d="M70 340a170 46 0 0 1 340 0M120 340a120 30 0 0 1 240 0M170 340a70 16 0 0 1 140 0"
          stroke="#ffd6ff"
          strokeWidth="2.4"
          fill="none"
          opacity="0.8"
        />
        <path d="M0 340V236L22 204 44 250 40 340Z" fill="#1d0d4a" />
        <path d="M22 204L44 250 40 340H26Z" fill="#6ff0ff" opacity="0.85" />
        <path d="M34 340L52 262 72 248 84 340Z" fill="#1d0d4a" />
        <path d="M72 248L84 340H66Z" fill="#ff7ad9" opacity="0.85" />
        <path d="M480 340V222L456 190 436 244 440 340Z" fill="#1d0d4a" />
        <path d="M456 190L436 244 440 340H454Z" fill="#ffe36a" opacity="0.85" />
        <path d="M446 340L428 270 406 256 398 340Z" fill="#1d0d4a" />
        <path d="M406 256L398 340H416Z" fill="#6ff0ff" opacity="0.85" />
      </g>
    </>
  );
}

// ----- 5 · The Gallery: plated worlds hung in a white void, the Prime Stair, Halcyon at 9:14
function Gallery({ u }: { u: string }) {
  /** A run of `n` steps from (x, y): each step is `a` then `b` (path commands such as 'h26', 'v-18'). */
  const stairs = (x: number, y: number, n: number, a: string, b: string) => `M${x} ${y}` + (a + b).repeat(n);
  return (
    <>
      <defs>
        <linearGradient id={u + 'sky'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f7f4ec" />
          <stop offset="1" stopColor="#d6d2c8" />
        </linearGradient>
        <linearGradient id={u + 'hal'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#167f8c" />
          <stop offset="0.6" stopColor="#ffd98a" />
          <stop offset="1" stopColor="#f29a45" />
        </linearGradient>
        <Halftone id={u + 'ht'} color="#8b8a86" from="right" size={6} r={1.4} />
        <pattern
          id={u + 'gr'}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <circle cx="2.5" cy="2.5" r="1.2" fill="#3a3c44" />
        </pattern>
      </defs>
      <g className="art-sky">
        <rect width={W} height={H} fill={`url(#${u}sky)`} />
        <rect width={W} height={H} fill={`url(#${u}ht)`} mask={`url(#${u}htm)`} opacity="0.4" />
      </g>
      <g className="art-far">
        <path
          className="ln"
          d="M96 0V44M176 0V44M286 0V26M330 0V26M404 0V70M342 0V140"
          stroke="#101218"
          strokeWidth="1.4"
          fill="none"
        />
        {/* a stair that hangs from above, facing the other way */}
        <path d="M480 0V96H460V80H440V64H420V48H400V32H380V16H360V0Z" fill="#c9c5ba" />
        <path
          className="ln"
          d={stairs(360, 0, 6, 'v16', 'h20')}
          stroke="#101218"
          strokeWidth="2.6"
          fill="none"
        />
        {/* frames: a frozen storm, a frozen blast, a stopped crowd */}
        <rect x="256" y="26" width="104" height="72" fill="#e9e6dd" stroke="#101218" strokeWidth="4" />
        <rect x="260" y="30" width="96" height="64" fill={`url(#${u}gr)`} opacity="0.5" />
        <path
          className="ln"
          d="M316 32L302 56 316 60 296 92"
          stroke="#101218"
          strokeWidth="3"
          fill="none"
          strokeLinejoin="round"
        />
        <rect x="376" y="70" width="72" height="62" fill="#e9e6dd" stroke="#101218" strokeWidth="4" />
        <path
          d="M412 78l5 16 14-10-8 15 17 2-17 4 8 15-14-10-5 16-5-16-14 10 8-15-17-4 17-2-8-15 14 10Z"
          fill="#101218"
        />
        <g transform="rotate(7 356 176)">
          <rect x="306" y="142" width="100" height="66" fill="#e9e6dd" stroke="#101218" strokeWidth="4" />
          <rect x="310" y="146" width="92" height="58" fill={`url(#${u}gr)`} opacity="0.35" />
          <path
            d="M318 204v-18a6 6 0 0 1 12 0v18ZM334 204v-24a6 6 0 0 1 12 0v24ZM350 204v-16a6 6 0 0 1 12 0v16ZM366 204v-26a6 6 0 0 1 12 0v26ZM382 204v-18a6 6 0 0 1 12 0v18Z"
            fill="#101218"
          />
        </g>
      </g>
      <g className="art-mid">
        {/* Halcyon, plated at 9:14: the one frame still in colour */}
        <rect x="56" y="44" width="160" height="112" fill="#101218" />
        <rect x="64" y="52" width="144" height="96" fill={`url(#${u}hal)`} className="lt" />
        <circle cx="168" cy="104" r="15" fill="#fff7da" className="lt" />
        <path
          d="M64 148V126H82V114H98V126H112V104L126 96 140 104V126H152V118H170V130H190V120H208V148Z"
          fill="#7a3f2a"
        />
        <path d="M118 148L121 76 123 62 125 76 128 148Z" fill="#5a2c22" />
        <path className="ln" d="M56 44H216V156H56Z" stroke="#101218" strokeWidth="5" fill="none" />
        {/* the clock beside it, stopped at fourteen minutes past nine */}
        <circle cx="240" cy="62" r="15" fill="#f7f4ec" stroke="#101218" strokeWidth="3.4" />
        <path
          className="ln"
          d="M240 62L230 61M240 62L251 63.2"
          stroke="#101218"
          strokeWidth="2.6"
          fill="none"
          strokeLinecap="round"
        />
        {/* the Prime Stair */}
        <path d="M0 340V300H26V282H52V264H78V246H104V228H130V210H156V340Z" fill="#cfcbc1" />
        <path
          className="ln"
          d={stairs(0, 300, 6, 'h26', 'v-18')}
          stroke="#101218"
          strokeWidth="2.8"
          fill="none"
        />
        <path className="ln" d="M156 210V340" stroke="#101218" strokeWidth="2.8" fill="none" />
        {/* the one thing still moving */}
        <g className="lt">
          <path
            className="ln"
            d="M70 252H90M64 260H82"
            stroke="#ff7a1a"
            strokeWidth="2.4"
            fill="none"
            strokeLinecap="round"
          />
          <circle cx="110" cy="204" r="5" fill="#ff7a1a" />
          <path d="M108 210L120 214 116 230 124 244H118L110 232 102 244H96L106 228 104 216Z" fill="#ff7a1a" />
        </g>
      </g>
      <g className="art-near">
        <path d="M214 340L330 300H352L262 340ZM330 340L424 306H446L378 340Z" fill="#101218" opacity="0.14" />
        <path
          d="M196 340V292H190V284H240V292H234V340ZM312 340V306H306V298H352V306H346V340ZM410 340V314H404V306H448V314H442V340Z"
          fill="#101218"
        />
        <path d="M200 340V294H212V340ZM316 340V308H326V340ZM414 340V316H424V340Z" fill="#3a3c44" />
      </g>
    </>
  );
}

// ----- 6 · The Tear: pieces of all five worlds adrift at the frayed edge, and the First Line
function Tear({ u }: { u: string }) {
  const threads = range(13).map((i) => {
    const y = 14 + i * 26;
    const bend = 250 - i * 9;
    return `M-10 ${y}C80 ${y - 8} ${bend - 70} ${y + 14} ${bend - 16} ${y + 2}`;
  });
  const frayed = range(13).map((i) => {
    const y = 18 + i * 26;
    const from = 298 - i * 9;
    return `M${from + 10} ${y}C${from + 60} ${y - 12} 400 ${y + 10} 490 ${y - 4}`;
  });
  return (
    <>
      <defs>
        <linearGradient id={u + 'sky'} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#07040e" />
          <stop offset="0.55" stopColor="#1e0a31" />
          <stop offset="1" stopColor="#43104e" />
        </linearGradient>
        <linearGradient id={u + 'rift'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#ffe2b8" />
        </linearGradient>
        <Halftone id={u + 'ht'} color="#ff5fa2" from="right" size={7} r={1.6} />
      </defs>
      <g className="art-sky">
        <rect width={W} height={H} fill={`url(#${u}sky)`} />
        <rect width={W} height={H} fill={`url(#${u}ht)`} mask={`url(#${u}htm)`} opacity="0.3" />
        <path
          className="ln"
          d={threads.join('')}
          stroke="#ffd9a8"
          strokeWidth="1.3"
          fill="none"
          opacity="0.5"
        />
        <path
          className="ln"
          d={frayed.join('')}
          stroke="#ff8fb1"
          strokeWidth="1.3"
          fill="none"
          opacity="0.45"
        />
      </g>
      <g className="art-far">
        {/* the Tear itself, with its colours split apart */}
        <path
          d="M300-4L262 66 290 82 236 168 262 182 196 284 216 296 180 344H206L250 292 228 280 296 190 270 176 322 92 294 76 328-4Z"
          fill="#21e4ff"
          opacity="0.55"
          transform="translate(-7 0)"
          className="lt"
        />
        <path
          d="M300-4L262 66 290 82 236 168 262 182 196 284 216 296 180 344H206L250 292 228 280 296 190 270 176 322 92 294 76 328-4Z"
          fill="#ff3fa8"
          opacity="0.55"
          transform="translate(7 0)"
          className="lt"
        />
        <path
          d="M300-4L262 66 290 82 236 168 262 182 196 284 216 296 180 344H206L250 292 228 280 296 190 270 176 322 92 294 76 328-4Z"
          fill={`url(#${u}rift)`}
          className="lt"
        />
      </g>
      <g className="art-mid">
        {/* Halcyon */}
        <g transform="translate(60 46) rotate(-14)">
          <path d="M0 0H86L78 58H-6Z" fill="#ffd98a" />
          <path d="M0 0H86L84 20H-2Z" fill="#58b6a4" />
          <path d="M8 58V34a10 10 0 0 1 20 0V58ZM34 58V34a10 10 0 0 1 20 0V58Z" fill="#b9503a" />
          <path className="ln" d="M0 0H86L78 58H-6Z" stroke="#07040e" strokeWidth="3" fill="none" />
        </g>
        {/* Maren */}
        <g transform="translate(26 196) rotate(9)">
          <path d="M0 0H92L98 54H8Z" fill="#1a2a3b" />
          <path d="M0 30C24 8 50 6 70 22 56 20 44 30 40 54H8Z" fill="#3c7f90" />
          <circle cx="78" cy="18" r="5" fill="#ffc76a" className="lt" />
          <path className="ln" d="M0 0H92L98 54H8Z" stroke="#07040e" strokeWidth="3" fill="none" />
        </g>
        {/* Emberlock */}
        <g transform="translate(352 34) rotate(11)">
          <path d="M0 0H84L90 62H6Z" fill="#2b120f" />
          <circle cx="46" cy="34" r="20" fill="#0f1822" />
          <path className="ln" d="M46 34L36 22M46 34L60 26" stroke="#ffb347" strokeWidth="3" fill="none" />
          <path d="M4 50H88L90 62H6Z" fill="#ff7a1a" className="lt" />
          <path className="ln" d="M0 0H84L90 62H6Z" stroke="#07040e" strokeWidth="3" fill="none" />
        </g>
        {/* Vireo */}
        <g transform="translate(372 150) rotate(-8)">
          <path d="M0 0H80L74 66H-4Z" fill="#3f1c86" />
          <path d="M18 66L30 18 44 66ZM40 66L54 30 64 66Z" fill="#6ff0ff" />
          <path d="M30 18L44 66H36ZM54 30L64 66H58Z" fill="#ff7ad9" />
          <path className="ln" d="M0 0H80L74 66H-4Z" stroke="#07040e" strokeWidth="3" fill="none" />
        </g>
        {/* the Gallery */}
        <g transform="translate(330 256) rotate(6)">
          <path d="M0 0H96L92 56H-2Z" fill="#f1eee6" />
          <rect
            x="16"
            y="12"
            width="34"
            height="26"
            fill="none"
            stroke="#101218"
            strokeWidth="3"
            className="ln"
          />
          <path className="ln" d="M60 44h8v-8h8v-8h8" stroke="#101218" strokeWidth="2.4" fill="none" />
          <path className="ln" d="M0 0H96L92 56H-2Z" stroke="#07040e" strokeWidth="3" fill="none" />
        </g>
        {/* corruption: what the Tear leaves behind */}
        <path
          d="M128 132H150V138H128ZM140 142H170V146H140ZM312 226H330V232H312Z"
          fill="#21e4ff"
          className="lt"
        />
        <path
          d="M134 138H160V142H134ZM300 232H322V236H300ZM150 96H166V100H150Z"
          fill="#ff3fa8"
          className="lt"
        />
      </g>
      <g className="art-near">
        {/* the First Line */}
        <path
          className="ln"
          d="M-10 318C90 300 150 250 214 214 300 166 356 150 496 34"
          stroke="#07040e"
          strokeWidth="11"
          fill="none"
          strokeLinecap="round"
        />
        <path
          className="ln lt"
          d="M-10 318C90 300 150 250 214 214 300 166 356 150 496 34"
          stroke="#fff1c4"
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
        />
        <path d="M430 76L452 62 448 88Z" fill="#07040e" />
        <path d="M434 78L448 68 446 84Z" fill="#fff1c4" className="lt" />
      </g>
    </>
  );
}

const SCENES: Record<ChapterId, (p: { u: string }) => ReactNode> = {
  1: Halcyon,
  2: Maren,
  3: Emberlock,
  4: Vireo,
  5: Gallery,
  6: Tear,
};

/**
 * A chapter's illustration, filling its box. `slot` keeps the SVG ids of two copies of the same
 * scene on one page apart.
 */
export function ChapterArt({ chapter, slot = 'a' }: { chapter: ChapterId; slot?: string }) {
  const Scene = SCENES[chapter];
  return (
    <svg
      className={`ch-art ch-art-${chapter}`}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      focusable="false"
    >
      <Scene u={`ca${chapter}${slot}-`} />
    </svg>
  );
}

/** Each chapter's colours for the interface: its accent, a second tone, and the ink it sits on. */
export const CHAPTER_TONE: Record<ChapterId, { c: string; c2: string; ink: string }> = {
  1: { c: '#ffb648', c2: '#2aa7a0', ink: '#2a1710' },
  2: { c: '#5fb4ff', c2: '#3df0c8', ink: '#08121c' },
  3: { c: '#ff7a2b', c2: '#3d6a8f', ink: '#0d0b10' },
  4: { c: '#c98bff', c2: '#6ff0ff', ink: '#170b36' },
  5: { c: '#f1eee6', c2: '#ff7a1a', ink: '#15171d' },
  6: { c: '#ff6fae', c2: '#fff1c4', ink: '#0c0616' },
};
