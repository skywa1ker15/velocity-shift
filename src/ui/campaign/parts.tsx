/**
 * Small drawn pieces the campaign screens share: weapon glyphs, the Keystone shard, the Credits
 * mark and balance, rank plates, state marks and meters. All SVG or plain elements coloured
 * through CSS; original shapes, no external images.
 */
import { useEffect, useRef, useState } from 'react';
import { useUi } from '../../app/store';
import type { Rank, WeaponId } from '../../campaign/contract';
import { useGame } from '../App';
import { campaignData } from './connect';

/** Whole numbers the way the design documents write them: 1,000. */
export const num = (n: number) => Math.round(n).toLocaleString('en-US');

/** A level's short code: 'c1-03' becomes '1-3'. */
export const levelCode = (id: string) => {
  const m = /^c(\d)-(\d\d)$/.exec(id);
  return m ? `${m[1]}-${Number(m[2])}` : id;
};

/** mm:ss.cc for campaign times (levels run for many minutes; milliseconds would be noise). */
export function clock(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${String(m).padStart(2, '0')}:${rest.toFixed(2).padStart(5, '0')}`;
}

const WEAPON_PATHS: Record<WeaponId, string[]> = {
  // the runner's blade: single edge, swept point, hex guard
  edge: ['M42 4L45 11 21 34 14 27Z', 'M10 24L24 38 20 42 6 28Z', 'M10 33L15 38 7 46 2 41Z'],
  // paired short blades, crossed
  fangs: ['M5 41L9 45 17 37 40 16 44 3 31 7 13 33Z', 'M43 41L39 45 31 37 8 16 4 3 17 7 35 33Z'],
  // an energy sidearm with its cell and a spark at the muzzle
  caster: [
    'M3 17H33L41 21V28H29L27 32H21L19 44H9L12 29H3Z',
    'M41 14L47 8 45 15 48 16 42 23Z',
    'M27 21h7v4h-7z',
  ],
  // a two-handed maul
  breaker: ['M5 41L9 46 31 23 27 18Z', 'M21 13L36 2 47 17 32 28Z', 'M38 23L45 29 40 32Z'],
  // a chain blade: grip, links, point
  lash: [
    'M3 40L8 45 16 37 11 32Z',
    'M17 27l4-4 4 4-4 4ZM24 21l4-4 4 4-4 4ZM31 16l4-4 4 4-4 4Z',
    'M38 12L47 2 45 16Z',
  ],
  // a gauntlet with a rift in its palm
  gauntlets: [
    'M11 45V29L8 21Q8 11 18 11H33Q43 11 43 22V30Q43 39 34 41L30 45Z',
    'M26 18l6 8-6 8-6-8Z',
    'M14 11V5h5v6ZM22 11V3h5v8ZM30 11V5h5v6Z',
  ],
  // your own path as a ribbon
  line: ['M3 43C18 43 13 24 24 24S33 6 45 6L45 12C36 12 37 30 24 30S20 43 3 49Z', 'M41 1L48 9 41 17Z'],
};

/** A weapon's mark. The second and third shapes take the accent; the first is the body. */
export function WeaponGlyph({ id, className = '' }: { id: WeaponId; className?: string }) {
  return (
    <svg viewBox="0 0 50 50" aria-hidden className={`wp-glyph wp-${id} ${className}`}>
      {WEAPON_PATHS[id].map((d, i) => (
        <path
          key={i}
          d={d}
          className={i === 0 ? 'body' : 'trim'}
          fillRule={id === 'gauntlets' ? 'evenodd' : undefined}
        />
      ))}
    </svg>
  );
}

/** A Keystone shard: a faceted, asymmetric splinter. `held` fills it; otherwise it is an outline. */
export function ShardIcon({ held, className = '' }: { held: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`shard-ico ${held ? 'held' : 'missing'} ${className}`}>
      <path className="gem" d="M13.5 1.2L19.6 9 15.4 22.8 7.8 16 5.6 7Z" />
      {held && <path className="facet" d="M13.5 1.2L12.2 11.6 15.4 22.8M12.2 11.6L5.6 7M12.2 11.6L19.6 9" />}
    </svg>
  );
}

/** The Credits mark: a cut coin. */
export function CreditIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`credit-ico ${className}`}>
      <path className="coin" d="M12 1.5L21 6.8V17.2L12 22.5 3 17.2V6.8Z" />
      <path className="mark" d="M15.6 8.6A5 5 0 1 0 15.6 15.4L13.9 13.9A2.8 2.8 0 1 1 13.9 10.1Z" />
    </svg>
  );
}

/** The player's Credits balance, as the campaign screens show it. */
export function CreditsBadge({ value }: { value?: number }) {
  const game = useGame();
  useUi((s) => s.saveRev);
  const credits = value ?? campaignData(game).wallet.credits;
  return (
    <div
      className="credits-badge"
      aria-label={`${num(credits)} Credits`}
      title="Credits: earned by playing, spent in the shop"
    >
      <CreditIcon />
      <b className="mono-num">{num(credits)}</b>
      <span>Credits</span>
    </div>
  );
}

const RANK_CLASS: Record<Rank, string> = { D: 'd', C: 'c', B: 'b', A: 'a', S: 's', 'S+': 'sp' };

/** A rank on its slanted plate. A null rank is an empty plate. */
export function RankPlate({ rank, className = '' }: { rank: Rank | null; className?: string }) {
  return (
    <span
      className={`rank-plate r-${rank ? RANK_CLASS[rank] : 'none'} ${className}`}
      aria-label={rank ? `Rank ${rank}` : 'No rank yet'}
    >
      {rank ?? '–'}
    </span>
  );
}

export function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="check-ico">
      <path d="M9.4 18.6L3.2 12.4 6 9.6 9.4 13 18 4.4 20.8 7.2Z" fill="currentColor" />
    </svg>
  );
}

/** "Not yet available": a plan, not a place. A dashed outline of a level card. */
export function PlanIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="plan-ico">
      <path d="M4 5H20V19H4Z" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3.2 2.6" />
      <path d="M8 15L11 11 13.5 13.5 16 9" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

/** Ten small marks, `have` of them lit: levels done, shards held. */
export function Ticks({ have, of, kind }: { have: number; of: number; kind: 'level' | 'shard' }) {
  return (
    <span className={`ticks ticks-${kind}`} aria-hidden>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={i < have ? 'on' : ''} />
      ))}
    </span>
  );
}

/** Difficulty out of ten, as a row of slanted bars. */
export function DifficultyBar({ value }: { value: number }) {
  return (
    <span className="diff-bar" aria-label={`Difficulty ${value} of 10`}>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} className={i < value ? 'on' : ''} />
      ))}
    </span>
  );
}

/** Should one-shot animations be skipped: the game's Reduce Motion setting, or the system's. */
export function useStill(): boolean {
  const game = useGame();
  useUi((s) => s.saveRev);
  const system = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return system || !!game.settings.reduceMotion;
}

/**
 * A number that counts up to `to` once, starting when `run` turns true. `done` jumps straight to
 * the end (skipping). The count is eased over `ms` and never restarts for the same target.
 */
export function useCountUp(to: number, run: boolean, done: boolean, ms = 700, from = 0): number {
  const [value, setValue] = useState(from);
  const started = useRef(false);
  useEffect(() => {
    if (done) {
      started.current = true;
      setValue(to);
      return;
    }
    if (!run || started.current) return;
    started.current = true;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const eased = 1 - (1 - k) * (1 - k) * (1 - k);
      setValue(Math.round(from + (to - from) * eased));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, run, done, ms, from]);
  return value;
}

/**
 * Arrow-key and WASD focus movement by position, for screens that are grids or lists beside
 * panels: the next focus is the nearest control in the direction pressed, unless the focused
 * control names one (data-nav-left and so on). Escape goes back. Enter and Space activate the
 * focused control natively.
 */
export function useSpatialNav(onBack?: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const focused = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const items = () =>
      Array.from(
        el.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, textarea, [tabindex="0"]'),
      ).filter((x) => x.offsetParent !== null);
    if (!focused.current) {
      focused.current = true;
      (el.querySelector<HTMLElement>('[data-autofocus]') ?? items()[0])?.focus({ preventScroll: true });
    }
    const onKey = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const tag = (active?.tagName ?? '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
      if (e.key === 'Escape' && onBack) {
        e.preventDefault();
        onBack();
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const dir =
        k === 'ArrowRight' || k === 'd'
          ? [1, 0]
          : k === 'ArrowLeft' || k === 'a'
            ? [-1, 0]
            : k === 'ArrowDown' || k === 's'
              ? [0, 1]
              : k === 'ArrowUp' || k === 'w'
                ? [0, -1]
                : null;
      if (!dir) return;
      const list = items();
      if (!list.length) return;
      e.preventDefault();
      if (!active || !el.contains(active)) {
        list[0].focus();
        return;
      }
      // a control can name where a direction leads (data-nav-left=".selector" and so on)
      const name = dir[0] > 0 ? 'navRight' : dir[0] < 0 ? 'navLeft' : dir[1] > 0 ? 'navDown' : 'navUp';
      const hint = active.dataset[name];
      const named = hint ? el.querySelector<HTMLElement>(hint) : null;
      if (named) {
        named.focus();
        return;
      }
      const a = active.getBoundingClientRect();
      let best: HTMLElement | null = null;
      let bestScore = Infinity;
      for (const c of list) {
        if (c === active) continue;
        const b = c.getBoundingClientRect();
        // how far along the direction, edge to edge, and how far off to the side
        const along = dir[0]
          ? dir[0] > 0
            ? b.left - a.right
            : a.left - b.right
          : dir[1] > 0
            ? b.top - a.bottom
            : a.top - b.bottom;
        if (along < -1) continue;
        const side = dir[0]
          ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom))
          : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right));
        const centre = dir[0]
          ? Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2)
          : Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2);
        const score = Math.max(0, along) + side * 3 + centre * 0.02;
        if (score < bestScore) {
          bestScore = score;
          best = c;
        }
      }
      best?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);
  return ref;
}
