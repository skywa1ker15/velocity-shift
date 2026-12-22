/**
 * A picture of an endless run: one segment per sector, as long as the metres run in it and painted
 * with the sky of the place it was set in, with marks for what happened where. Red marks falls only.
 */
import type { ReactNode } from 'react';
import { DANGER } from '../core/danger';
import { causeText } from '../endless/causes';
import { layStrip, type RunStory } from '../endless/RunStory';
import { getEnv } from '../environment/presets';
import { levelById } from '../levels/registry';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const pct = (k: number) => `${(k * 100).toFixed(3)}%`;

/** A look's name as words ("Ink Falls"). */
export const lookName = (look: string) =>
  (levelById(look)?.meta.name ?? '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

const ICONS = {
  fall: 'M4 1.5 8 5.5l4-4L14.5 4l-4 4 4 4-2.5 2.5-4-4-4 4L1.5 12l4-4-4-4z',
  surge: 'M1.5 2.5h4L9 8l-3.5 5.5h-4L5 8zM8 2.5h4L15.5 8 12 13.5H8L11.5 8z',
  risky: 'M8 .8 14.5 8 8 15.2 1.5 8z',
  best: 'M8 .8l2.2 4.8 5.2.6-3.9 3.5 1.1 5.2L8 12.3l-4.6 2.6 1.1-5.2L.6 6.2l5.2-.6z',
} as const;
type MarkKind = keyof typeof ICONS;

function Mark({ kind, x, end }: { kind: MarkKind; x?: number; end?: boolean }) {
  return (
    <i
      className={`mark ${kind}${end ? ' end' : ''}`}
      style={{ left: x === undefined ? undefined : pct(x), color: kind === 'fall' ? hex(DANGER) : undefined }}
    >
      <svg viewBox="0 0 16 16">
        <path d={ICONS[kind]} fill="currentColor" />
      </svg>
    </i>
  );
}

export function RunStrip({
  story,
  best,
}: {
  story: Pick<RunStory, 'sectors' | 'falls' | 'outrun'>;
  /** The run's distance at its best moment, or null. */
  best: number | null;
}) {
  const s = layStrip(story);
  if (!s.segments.length || s.end <= 0) return null;
  const n = s.segments.length;
  const key: [MarkKind, ReactNode][] = [];
  if (s.falls.length) key.push(['fall', 'Fall']);
  if (s.outrun.length) key.push(['surge', 'Surge outrun']);
  if (s.risky.length) key.push(['risky', 'Risky door']);
  if (best !== null) key.push(['best', 'Best moment']);
  const told =
    `${n} ${n > 1 ? 'sectors' : 'sector'}: ${story.sectors.map((x) => lookName(x.look)).join(', ')}. ` +
    `Falls: ${story.falls.map((f) => `${causeText(f.cause)}, sector ${f.sector}`).join('; ') || 'none'}. ` +
    `Surges outrun: ${s.outrun.length}. Risky doors taken: ${s.risky.length}.`;
  return (
    <figure className="run-strip">
      <div className="track" role="img" aria-label={told}>
        <div className="segs">
          {s.segments.map((g) => {
            const { sky, palette } = getEnv(levelById(g.look)?.meta.env ?? '');
            return (
              <span
                key={g.n}
                title={`Sector ${g.n}: ${lookName(g.look)}`}
                style={{
                  left: pct(g.from),
                  width: pct(g.to - g.from),
                  background: `linear-gradient(${hex(sky.top)}, ${hex(sky.horizon)})`,
                  borderBottomColor: hex(palette.accent),
                }}
              >
                <b className="mono-num">{g.n}</b>
              </span>
            );
          })}
          <i className="unrun" style={{ left: pct(s.end) }} />
        </div>
        {s.risky.map((x, i) => (
          <Mark key={'r' + i} kind="risky" x={x} />
        ))}
        {s.outrun.map((x, i) => (
          <Mark key={'s' + i} kind="surge" x={x} />
        ))}
        {best !== null && <Mark kind="best" x={s.at(best)} />}
        {s.falls.map((x, i) => (
          <Mark key={'f' + i} kind="fall" x={x} end={i === s.falls.length - 1} />
        ))}
      </div>
      <figcaption aria-hidden>
        {key.map(([kind, text]) => (
          <span key={kind}>
            <Mark kind={kind} /> {text}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
