/**
 * The money track: how much of this month is "usual", and how far above or below it lands.
 * The one authored motion on Home: the fill grows, then the usual tick appears.
 * Remount it (via `key`) to replay the motion.
 */

/** Percent positions on a scale that ends at the larger of the two amounts. */
// eslint-disable-next-line react-refresh/only-export-components
export function trackGeometry(total: number, usual: number) {
  const t = Number.isFinite(total) ? Math.max(total, 0) : 0
  const u = Number.isFinite(usual) ? Math.max(usual, 0) : 0
  const max = Math.max(t, u)
  if (max === 0) return { fillPct: 0, basePct: 0, usualPct: null }
  const fillPct = (t / max) * 100
  return {
    fillPct,
    basePct: u > 0 ? (Math.min(t, u) / max) * 100 : fillPct,
    usualPct: u > 0 ? (u / max) * 100 : null,
  }
}

interface Props {
  total: number
  usual: number
  /** Full text alternative, e.g. "December: 412,30 €. Usual: 287,00 €." */
  label: string
}

const SETTLE =
  'origin-left transition-transform duration-(--duration-settle) ease-out-quart starting:scale-x-0 motion-reduce:transition-none'

/** Keeps something positioned at `pct` inside the track, flush at both ends. */
const at = (pct: number) => ({ left: `${pct}%`, transform: `translateX(-${pct}%)` })

const APPEAR =
  'transition-opacity delay-500 duration-200 starting:opacity-0 motion-reduce:transition-none'

export default function Track({ total, usual, label }: Props) {
  const { fillPct, usualPct, basePct } = trackGeometry(total, usual)

  return (
    <div role="img" aria-label={label}>
      {usualPct !== null ? (
        <div aria-hidden="true" className="relative h-6">
          <span
            data-testid="usual-label"
            className={`absolute bottom-1 text-caption font-bold text-ink-soft ${APPEAR}`}
            style={at(usualPct)}
          >
            usual
          </span>
        </div>
      ) : null}
      <div aria-hidden="true" className="relative py-2">
        <div className="relative h-3.5 overflow-hidden rounded-full bg-track">
          <div className={`absolute inset-0 ${SETTLE}`}>
            <div
              data-testid="track-fill"
              className="absolute inset-y-0 left-0 bg-track-ontop"
              style={{ width: `${fillPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-ink"
              style={{ width: `${basePct}%` }}
            />
          </div>
        </div>
        {usualPct !== null ? (
          <span
            data-testid="usual-tick"
            className={`absolute inset-y-0 w-2.5 rounded-full border-x-[3px] border-surface bg-ink bg-clip-padding ${APPEAR}`}
            style={at(usualPct)}
          />
        ) : null}
      </div>
    </div>
  )
}
