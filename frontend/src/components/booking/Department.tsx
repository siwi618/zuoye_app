import type { Department } from '@/api/booking'
import { DEPARTMENT_NAMES, DEPARTMENT_STYLE } from '@/lib/departments'
import { cn } from '@/lib/utils'

// 场地预约 by department (migration 0040): IB 靛青, A-Level 朱柿, SIFLS 魏紫. IB and SIFLS wear their
// own emblems, cut from the originals and scaled down as they are (SIFLS without its 1995;
// public/departments/); A-Level has none, so an A in its colour.

const EMBLEMS: Partial<Record<Department, string>> = {
  ib: '/departments/ib.png',
  sifls: '/departments/sifls.png',
}

export function DepartmentEmblem({ department, className }: { department: Department; className?: string }) {
  const src = EMBLEMS[department]
  if (src) {
    return <img src={src} alt="" aria-hidden className={cn('shrink-0 object-contain', className)} />
  }
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="currentColor"
      fillRule="evenodd"
      className={cn('shrink-0', DEPARTMENT_STYLE[department].text, className)}
    >
      <path d="M10 2h4l7.5 20h-4.2l-1.6-4.5H8.3L6.7 22H2.5zM9.5 14h5L12 6.8z" />
    </svg>
  )
}

// After a meeting's name, like a badge after a person's: emblem and department. Nothing for a
// booking made before departments.
export function DepartmentPill({
  department,
  className,
}: {
  department: Department | null | undefined
  className?: string
}) {
  if (!department) return null
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-0.5 rounded-full border px-1.5 py-px align-middle text-[11px] leading-4 font-semibold whitespace-nowrap',
        DEPARTMENT_STYLE[department].pill,
        className,
      )}
    >
      <DepartmentEmblem department={department} className="size-3" />
      {DEPARTMENT_NAMES[department]}
    </span>
  )
}
