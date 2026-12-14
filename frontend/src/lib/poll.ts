import type { TFunction } from 'i18next'
import type { PollOption, PollRead } from '@/api/forum'

// Helpers shared by the poll card, the poll's page and the chart it can download.

// 「还剩 2 天」: the largest whole unit left; at least one minute.
export function timeLeft(poll: PollRead, t: TFunction): string {
  const ms = Date.parse(poll.closes_at) - Date.now()
  const minutes = Math.max(1, Math.floor(ms / 60_000))
  if (minutes >= 24 * 60) return t('poll.leftDays', { count: Math.floor(minutes / (24 * 60)) })
  if (minutes >= 60) return t('poll.leftHours', { count: Math.floor(minutes / 60) })
  return t('poll.leftMinutes', { count: minutes })
}

// The deadline as people read it: 12月17日 周四 21:00 / Thu 17 Dec, 21:00.
export function formatDeadline(iso: string, lang: string): string {
  return new Intl.DateTimeFormat(lang.startsWith('zh') ? 'zh-CN' : 'en-GB', {
    month: 'short',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

// When the poll stopped taking votes: its deadline, or the moment the author ended it.
export const closedAt = (poll: PollRead) => poll.ended_early_at ?? poll.closes_at

// Options with the most votes first; ties keep the order they were written in.
export function byVotes(options: PollOption[]): PollOption[] {
  return options
    .map((o, i) => ({ o, i }))
    .sort((a, b) => (b.o.vote_count ?? 0) - (a.o.vote_count ?? 0) || a.i - b.i)
    .map(({ o }) => o)
}

// The leading options (several when tied); empty while nobody has voted or results are hidden.
export function leaders(poll: PollRead): PollOption[] {
  const top = Math.max(0, ...poll.options.map((o) => o.vote_count ?? 0))
  return top > 0 ? poll.options.filter((o) => o.vote_count === top) : []
}

// Share of the people who voted (so a multiple-choice poll's shares can add up past 100%).
export const share = (option: PollOption, poll: PollRead) =>
  poll.voter_count ? Math.round(((option.vote_count ?? 0) / poll.voter_count) * 100) : 0

// Pie slice colours: the dataviz skill's categorical hues, in order (validated for colour-blind
// separation; contrast is low on white, so every slice is also named in the legend). Slices past the
// eighth fold into 其他 (OTHER_COLOR).
export const PIE_COLORS = [
  '#257de0',
  '#f47230',
  '#00b894',
  '#f2a600',
  '#ee7fac',
  '#008a17',
  '#6a4ce2',
  '#ec4647',
]
export const OTHER_COLOR = '#9ca3af'

export interface PieSlice {
  label: string
  votes: number
  color: string
  mine: boolean
}

// Slices for a single-choice poll, biggest first: options with votes, the eighth onwards as 其他.
export function pieSlices(poll: PollRead, otherLabel: string): PieSlice[] {
  const mine = new Set(poll.my_choices ?? [])
  const voted = byVotes(poll.options).filter((o) => (o.vote_count ?? 0) > 0)
  const named = voted.length > PIE_COLORS.length ? voted.slice(0, PIE_COLORS.length - 1) : voted
  const slices = named.map((o, i) => ({
    label: o.label,
    votes: o.vote_count ?? 0,
    color: PIE_COLORS[i],
    mine: mine.has(o.id),
  }))
  const rest = voted.slice(named.length)
  if (rest.length) {
    slices.push({
      label: otherLabel,
      votes: rest.reduce((sum, o) => sum + (o.vote_count ?? 0), 0),
      color: OTHER_COLOR,
      mine: rest.some((o) => mine.has(o.id)),
    })
  }
  return slices
}
