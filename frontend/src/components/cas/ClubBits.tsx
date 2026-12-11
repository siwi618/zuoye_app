import { useTranslation } from 'react-i18next'
import type { CasType, Club } from '@/api/cas'
import { CAS_TYPE_STYLE } from '@/lib/cas'
import { cn } from '@/lib/utils'

// A club's logo, or the first character of its name on a colour picked from the name.
const TILES = [
  'bg-sky-600',
  'bg-rose-600',
  'bg-emerald-600',
  'bg-violet-600',
  'bg-amber-600',
  'bg-teal-700',
  'bg-indigo-600',
  'bg-orange-600',
]

export function ClubLogo({ club, className }: { club: Pick<Club, 'name' | 'logo'>; className?: string }) {
  if (club.logo)
    return (
      <img
        src={club.logo.url}
        alt=""
        className={cn('size-12 shrink-0 rounded-xl object-cover', className)}
      />
    )
  const first = Array.from(club.name.trim())[0] ?? '?'
  const hash = Array.from(club.name).reduce((h, c) => (h * 31 + c.codePointAt(0)!) % 9973, 7)
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-12 shrink-0 place-items-center rounded-xl text-xl font-bold text-white',
        TILES[hash % TILES.length],
        className,
      )}
    >
      {first.toUpperCase()}
    </span>
  )
}

export function CasTags({ types, long }: { types: CasType[]; long?: boolean }) {
  const { t } = useTranslation()
  return (
    <span className="inline-flex flex-wrap gap-1">
      {types.map((x) => (
        <span
          key={x}
          title={t(`cas.types.${x}`)}
          className={cn('rounded-md px-1.5 text-[11px] leading-5 font-bold', CAS_TYPE_STYLE[x])}
        >
          {long ? t(`cas.types.${x}`) : x}
        </span>
      ))}
    </span>
  )
}
