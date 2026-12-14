import { useTranslation } from 'react-i18next'
import type { PollRead } from '@/api/forum'
import { pieSlices, type PieSlice } from '@/lib/poll'
import { MineChip } from '@/components/poll/MineChip'

const R = 80
const HOLE = 46

function arc(start: number, end: number): string {
  const p = (a: number, r: number) => `${100 + r * Math.cos(a)} ${100 + r * Math.sin(a)}`
  const large = end - start > Math.PI ? 1 : 0
  return [
    `M ${p(start, R)}`,
    `A ${R} ${R} 0 ${large} 1 ${p(end, R)}`,
    `L ${p(end, HOLE)}`,
    `A ${HOLE} ${HOLE} 0 ${large} 0 ${p(start, HOLE)}`,
    'Z',
  ].join(' ')
}

// Each slice's path, laid end to end from twelve o'clock (null: one slice is the whole ring).
function withArcs(slices: PieSlice[], total: number) {
  const out: (PieSlice & { d: string | null })[] = []
  let angle = -Math.PI / 2
  for (const s of slices) {
    const sweep = (s.votes / total) * Math.PI * 2
    out.push({ ...s, d: sweep >= Math.PI * 2 - 1e-6 ? null : arc(angle, angle + sweep) })
    angle += sweep
  }
  return out
}

// A single-choice poll as a donut: biggest slice first from twelve o'clock, a white gap between
// slices, and every slice named in the legend beside it (the hues alone are too light to read).
export function PollPie({ poll }: { poll: PollRead }) {
  const { t } = useTranslation()
  const slices = pieSlices(poll, t('poll.others'))
  const total = slices.reduce((sum, s) => sum + s.votes, 0)
  if (!total) return <p className="text-sm text-muted-foreground">{t('poll.votersNone')}</p>

  const paths = withArcs(slices, total)

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
      <svg viewBox="0 0 200 200" className="size-48 shrink-0" role="img" aria-label={t('poll.pie')}>
        {paths.map((s) =>
          s.d ? (
            <path key={s.label} d={s.d} fill={s.color} stroke="white" strokeWidth={2}>
              <title>{`${s.label}: ${t('poll.votes', { count: s.votes })}`}</title>
            </path>
          ) : (
            <circle key={s.label} cx={100} cy={100} r={(R + HOLE) / 2} fill="none" stroke={s.color} strokeWidth={R - HOLE}>
              <title>{`${s.label}: ${t('poll.votes', { count: s.votes })}`}</title>
            </circle>
          ),
        )}
        <text x={100} y={98} textAnchor="middle" className="fill-foreground text-[22px] font-bold">
          {poll.voter_count}
        </text>
        <text x={100} y={118} textAnchor="middle" className="fill-muted-foreground text-[11px]">
          {t('poll.chartVoters', { count: poll.voter_count }).replace(/^\d+\s*/, '')}
        </text>
      </svg>
      <ul className="w-full min-w-0 space-y-2 text-sm">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center gap-2.5">
            <span className="size-3 shrink-0 rounded-[3px]" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate">
              {s.label}
              {s.mine && <MineChip />}
            </span>
            <span className="shrink-0 text-muted-foreground tabular-nums">
              {t('poll.votes', { count: s.votes })} · {Math.round((s.votes / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
