/**
 * What the runner can wear: the Cosmetics tab, and a small drawing of each item made from the same
 * colours the game paints it with (character/looks.ts).
 */
import { useEffect, useState } from 'react';
import { useUi } from '../app/store';
import { OUTFITS, SKINS, type OutfitId, type SkinId } from '../character/looks';
import { SWORD_FORM_LOOKS } from '../character/SwordForms';
import { SWORD } from '../character/SwordModel';
import { getEnv } from '../environment/presets';
import {
  cosmetics,
  isUnseen,
  nextUnlock,
  type CosmeticCategory,
  type CosmeticDef,
} from '../progression/Progression';
import { countForRank, rankOf } from '../progression/missions';
import { Btn, useGame } from './App';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const INK = '#0b0d18';

/** The pattern of an outfit as an SVG fill, over its sleeve colour. */
function Cloth({ id, base, second, kind }: { id: string; base: string; second: string; kind: OutfitId }) {
  const size = { checker: 14, carbon: 4, relay: 20, kintsugi: 44, nebula: 26 }[kind];
  return (
    <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
      <rect width={size} height={size} fill={base} />
      {kind === 'checker' && <path d="M0 0h7v7H0zM7 7h7v7H7z" fill={second} />}
      {kind === 'carbon' && <path d="M0 0h2v2H0zM2 2h2v2H2z" fill={second} />}
      {kind === 'relay' && (
        <g fill="none" stroke={second} strokeWidth="1.3">
          <path d="M0 5h6l4 5v10M10 0v3l5 5h5M20 15h-5M0 15h4l3 5" />
          <circle cx="14.5" cy="15" r="1.4" fill={second} />
        </g>
      )}
      {kind === 'kintsugi' && (
        <path
          d="M0 12l9 5 8-9 4-8M17 8l10 10 17-6M27 18l-6 11 8 15M21 29L6 32 0 27M29 44l3-9 12-5"
          fill="none"
          stroke={second}
          strokeWidth="1.5"
        />
      )}
      {kind === 'nebula' && (
        <>
          <ellipse cx="9" cy="9" rx="9" ry="5" fill={second} opacity="0.75" />
          <ellipse cx="20" cy="20" rx="7" ry="4" fill={second} opacity="0.55" />
          <g fill="#fff">
            <circle cx="5" cy="17" r="1" />
            <circle cx="13" cy="6" r="1.3" />
            <circle cx="21" cy="12" r="0.8" />
            <circle cx="12" cy="22" r="0.9" />
          </g>
        </>
      )}
    </pattern>
  );
}

/** A sleeve, bracer and glove. Without an outfit of its own it wears the first course's colours. */
function SuitArt({ c }: { c: CosmeticDef }) {
  const o = c.outfit ? OUTFITS[c.outfit] : null;
  const h = o ?? getEnv('awakening').hands;
  const id = 'cloth-' + c.id;
  const accent = hex(c.color);
  return (
    <svg viewBox="0 0 130 48" aria-hidden>
      {o && (
        <defs>
          <Cloth id={id} base={hex(o.sleeve)} second={hex(o.second)} kind={c.outfit!} />
        </defs>
      )}
      <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
        <path d="M-6 5L66 9v30L-6 43z" fill={o ? `url(#${id})` : hex(h.sleeve)} />
        <path d="M66 7h8v34h-8z" fill={hex(h.trim)} />
        <path d="M74 12l18 3v18l-18 3z" fill={o?.pattern === 2 ? `url(#${id})` : hex(h.trim)} />
        <path d="M76 12L92 3l1 11z" fill={accent} />
        <path d="M92 14q12-4 16 1v18q-4 5-16 1z" fill={hex(h.glove)} />
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x="106" y={12.5 + i * 6} width="13" height="5" rx="2.5" fill={hex(h.glove)} />
            <rect x="117" y={12.5 + i * 6} width="8" height="5" rx="2.5" fill={accent} />
          </g>
        ))}
      </g>
      <path d="M44 8v32" stroke={accent} strokeWidth="4" />
    </svg>
  );
}

const BLADES: Record<SkinId | 'plain', string> = {
  plain: 'M36 17h54l5 4h20l12 9-12 1H36z',
  jade: 'M36 18q44 0 88-6 0 12-16 19Q74 34 36 31z',
  ivory: 'M36 17l8 4 1-6 9 6 1-6 9 6 1-6 9 6 1-6 9 6 1-6 10 6h14l19 9-16 2H36z',
  onyx: 'M36 17h90l-15 15H36z',
  foundry: 'M36 15h24v6h12v-6h16v6h10v-6h24l4 6v12l-20 3-70-4z',
};
function BladeArt({ c }: { c: CosmeticDef }) {
  const s = c.skin ? SKINS[c.skin] : null;
  const f = c.form && c.form !== 'base' ? SWORD_FORM_LOOKS[c.form] : null;
  const flat = hex(s?.flat ?? f?.steel ?? SWORD.steel);
  const edge = hex(s?.bevel ?? f?.edge ?? SWORD.edge);
  const lit = hex(f?.body ?? 0xff9a3c);
  return (
    <svg viewBox="0 0 130 48" aria-hidden>
      <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round">
        <path d="M4 20h24v8H4z" fill={hex(s?.wrap[1] ?? SWORD.lacquer)} />
        <path d="M27 8l8 3v26l-8 3z" fill={hex(s?.guard ?? f?.metal ?? SWORD.guard)} />
        <path d={BLADES[c.skin ?? 'plain']} fill={flat} />
      </g>
      <path d="M40 30l66 0" stroke={s && s.bevelGlow > 0 ? lit : edge} strokeWidth="3" />
      {(!s || s.fullerGlow > 0) && <path d="M42 24.5h56" stroke={lit} strokeWidth="1.8" />}
      <path d="M8 20l4 8M15 20l4 8M22 20l4 8" stroke={hex(s?.fitting ?? SWORD.brass)} strokeWidth="1.6" />
    </svg>
  );
}

function TrailArt({ style, color }: { style: number; color: string }) {
  const star = (x: number, y: number, r: number, n: number, inner: number) =>
    Array.from({ length: n * 2 }, (_, i) => {
      const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2,
        k = i % 2 ? r * inner : r;
      return `${i ? 'L' : 'M'}${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`;
    }).join('') + 'z';
  const six = (x: number, y: number, r: number) =>
    [0, 60, 120]
      .map((d) => {
        const a = (d * Math.PI) / 180,
          dx = Math.cos(a) * r,
          dy = Math.sin(a) * r;
        return `M${x - dx} ${y - dy}L${x + dx} ${y + dy}`;
      })
      .join('');
  return (
    <svg viewBox="0 0 130 48" aria-hidden fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round">
      {style <= 1 && <ellipse cx="65" cy="24" rx="24" ry="17" />}
      {style === 1 && <ellipse cx="65" cy="24" rx="35" ry="22" strokeWidth="1.8" opacity="0.7" />}
      {style === 2 && <path d={star(65, 24, 22, 8, 0.5)} />}
      {style === 3 && (
        <>
          <path d="M53 6h24l12 18-12 18H53L41 24z" />
          <path d="M8 38l8-6 8 6M8 28l8-6 8 6M106 38l8-6 8 6M106 28l8-6 8 6" />
        </>
      )}
      {style === 4 && (
        <>
          <path d={six(65, 24, 20)} />
          <path
            d="M55 13l10 5 10-5M55 35l10-5 10 5M47 24l6-6M47 24l6 6M83 24l-6-6M83 24l-6 6"
            strokeWidth="2"
          />
          <path d={six(20, 32, 6) + six(110, 15, 6) + six(32, 12, 4) + six(101, 36, 4)} strokeWidth="1.8" />
        </>
      )}
      {style === 5 && (
        <>
          <path d={star(65, 24, 23, 14, 0.42)} strokeWidth="1.8" />
          <circle cx="65" cy="24" r="7" fill={color} stroke="none" />
          <path d={star(20, 30, 8, 4, 0.3) + star(110, 16, 8, 4, 0.3)} fill={color} stroke="none" />
        </>
      )}
    </svg>
  );
}

const HUD_SECOND: Record<string, string> = { ion: '#ffd08a', mono: '#ffffff', neon: '#ff3fa8' };

/** A small picture of an item. */
export function LookArt({ c }: { c: CosmeticDef }) {
  // (bursts take the suit's accent)
  const game = useGame();
  const suit = cosmetics.find((x) => x.category === 'suit' && x.id === game.save.data.equipped.suit);
  let art;
  if (c.category === 'suit') art = <SuitArt c={c} />;
  else if (c.category === 'blade') art = <BladeArt c={c} />;
  else if (c.category === 'trail')
    art = <TrailArt style={c.style ?? 0} color={hex(suit?.color ?? 0xff9a3c)} />;
  else if (c.category === 'lines')
    art = (
      <svg viewBox="0 0 130 48" aria-hidden stroke={c.color ? hex(c.color) : '#fff'} strokeLinecap="round">
        <path d="M6 10h34M20 38h40M88 8h36M76 40h30M4 24h16M108 25h18" strokeWidth="3" />
      </svg>
    );
  else
    art = (
      <svg viewBox="0 0 130 48" aria-hidden>
        <path d="M14 12h40v7H14zM14 26h26v7H14z" fill={hex(c.color)} />
        <path d="M76 12h40v7H76zM90 26h26v7H90z" fill={HUD_SECOND[c.id] ?? hex(c.color)} />
      </svg>
    );
  return <span className="look-art">{art}</span>;
}

const NAMES: Record<CosmeticCategory, string> = {
  suit: 'Outfit',
  trail: 'Burst style',
  lines: 'Action lines',
  hud: 'HUD theme',
  blade: 'Sword',
};

export function Wardrobe() {
  const game = useGame();
  useUi((s) => s.saveRev);
  const save = game.save.data;
  // what is new stays marked while this is open; the menu's mark goes at once
  const [fresh] = useState(() => new Set(cosmetics.filter((c) => isUnseen(save, c))));
  useEffect(() => game.seenLooks(), [game]);
  const { finished } = save.missions;
  const rank = rankOf(finished);
  const left = countForRank(rank + 1) - finished;
  const next = nextUnlock(rank);
  return (
    <>
      <p className="rank-line">
        <b>Runner rank {rank}</b>
        <span>
          {next
            ? `Finish ${left} more ${left > 1 ? 'missions' : 'mission'} in the endless run for rank ${rank + 1}.`
            : 'Every mission reward is yours.'}
        </span>
      </p>
      {(Object.keys(NAMES) as CosmeticCategory[]).map((cat) => (
        <section key={cat} className="cos-section">
          <h3>{NAMES[cat]}</h3>
          <div className="cos-row">
            {cosmetics
              .filter((c) => c.category === cat)
              .map((c) => {
                const open = c.unlocked(save);
                const on = save.equipped[cat] === c.id;
                return (
                  <Btn
                    key={c.id}
                    className={'cos' + (on ? ' on' : '') + (open ? '' : ' locked')}
                    disabled={!open}
                    onClick={() => game.equip(cat, c.id)}
                    data-cos={cat + ':' + c.id}
                  >
                    <LookArt c={c} />
                    <strong>
                      {c.name}
                      {fresh.has(c) && <em className="new-mark">New</em>}
                    </strong>
                    <span>{open ? (on ? 'Equipped' : 'Equip') : c.how}</span>
                  </Btn>
                );
              })}
          </div>
        </section>
      ))}
    </>
  );
}
