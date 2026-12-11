import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { searchBookingPeople } from '@/api/booking'
import type { CouncilPerson } from '@/api/guide'
import { cn } from '@/lib/utils'
import { CoralWait } from '@/components/CoralWait'

const MAX = 30

// A booking's members: people on the site (found by name; they see the booking among theirs)
// and plain names (「高二物理组」), shown only. Type a name, then pick someone or keep the text.
export function MemberPicker({
  people,
  names,
  onPeople,
  onNames,
}: {
  people: CouncilPerson[]
  names: string[]
  onPeople: (p: CouncilPerson[]) => void
  onNames: (n: string[]) => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [hi, setHi] = useState(0)
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 250)
    return () => clearTimeout(id)
  }, [query])
  const found = useQuery({
    queryKey: ['booking-users', debounced],
    queryFn: () => searchBookingPeople(debounced),
    enabled: debounced.length > 0,
  })
  const text = query.trim()
  // Still typing, or the answer is on its way.
  const searching = !!text && (text !== debounced || found.isFetching)
  const options = (found.data ?? []).filter((p) => !people.some((x) => x.id === p.id)).slice(0, 6)
  const full = people.length >= MAX && names.length >= MAX

  const addPerson = (p: CouncilPerson) => {
    if (people.length < MAX) onPeople([...people, p])
    setQuery('')
    setHi(0)
  }
  const addText = () => {
    if (text && !names.includes(text) && names.length < MAX) onNames([...names, text.slice(0, 30)])
    setQuery('')
    setHi(0)
  }
  // The last row is 「直接写」.
  const rows = text ? options.length + 1 : 0

  return (
    <div className="relative">
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring/40">
        {people.map((p) => (
          <span
            key={p.id}
            className="inline-flex items-center gap-1 rounded-full bg-brand-100 py-0.5 pr-1 pl-1 text-xs font-medium text-brand-800 dark:bg-brand-500/20 dark:text-brand-100"
          >
            <span className="grid size-5 place-items-center rounded-full bg-brand-600 text-[10px] text-white">
              {p.display_name.slice(0, 1)}
            </span>
            {p.display_name}
            <button
              type="button"
              aria-label={t('booking.form.removeMember')}
              onClick={() => onPeople(people.filter((x) => x.id !== p.id))}
            >
              <X className="size-3.5 opacity-60" />
            </button>
          </span>
        ))}
        {names.map((n) => (
          <span
            key={n}
            className="inline-flex items-center gap-1 rounded-full bg-secondary py-0.5 pr-1 pl-2.5 text-xs"
          >
            {n}
            <button
              type="button"
              aria-label={t('booking.form.removeMember')}
              onClick={() => onNames(names.filter((x) => x !== n))}
            >
              <X className="size-3.5 opacity-60" />
            </button>
          </span>
        ))}
        <input
          value={query}
          aria-label={t('booking.form.members')}
          disabled={full}
          maxLength={30}
          className="min-w-[8rem] flex-1 bg-transparent px-1 py-0.5 text-sm outline-none placeholder:text-muted-foreground"
          placeholder={people.length + names.length ? '' : t('booking.form.membersPlaceholder')}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            setQuery(e.target.value)
            setHi(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && rows) {
              e.preventDefault()
              setHi((hi + 1) % rows)
            } else if (e.key === 'ArrowUp' && rows) {
              e.preventDefault()
              setHi((hi - 1 + rows) % rows)
            } else if (e.key === 'Enter' && text) {
              e.preventDefault()
              if (hi < options.length) addPerson(options[hi])
              else addText()
            } else if (e.key === 'Backspace' && !query) {
              if (names.length) onNames(names.slice(0, -1))
              else if (people.length) onPeople(people.slice(0, -1))
            }
          }}
        />
      </div>
      {text && focused && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-xl border bg-popover text-sm shadow-lg">
          {searching && (
            <li className="px-3 py-2">
              <CoralWait kind="search" />
            </li>
          )}
          {options.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => addPerson(p)}
                className={cn(
                  'flex w-full items-center gap-2 px-3 py-2 text-left',
                  hi === i && 'bg-brand-50 dark:bg-brand-500/10',
                )}
              >
                <span className="grid size-6 place-items-center rounded-full bg-brand-100 text-[11px] font-semibold text-brand-700">
                  {p.display_name.slice(0, 1)}
                </span>
                {p.display_name}
                {p.grade && <span className="text-xs text-muted-foreground">{p.grade}</span>}
                <span className="ml-auto text-xs text-muted-foreground">{t('booking.form.onSite')}</span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={addText}
              className={cn(
                'w-full px-3 py-2 text-left text-muted-foreground',
                hi === options.length && 'bg-brand-50 dark:bg-brand-500/10',
              )}
            >
              {t('booking.form.addText', { text })}
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}
