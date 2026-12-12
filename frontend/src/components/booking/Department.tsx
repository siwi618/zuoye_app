import type { Department } from '@/api/booking'
import { DEPARTMENT_NAMES, DEPARTMENT_STYLE } from '@/lib/departments'
import { cn } from '@/lib/utils'

// 场地预约 by department (migration 0040): IB 靛青, A-Level 朱柿, SIFLS 魏紫. The emblems are drawn
// small from the departments' own (SIFLS without its 1995; A-Level has none, so an A), in the
// current colour so they follow light and dark.

export function DepartmentEmblem({ department, className }: { department: Department; className?: string }) {
  const common = { viewBox: '0 0 24 24', 'aria-hidden': true, className: cn('shrink-0', className) }
  if (department === 'ib') {
    // A shield, an open book and a leaf rising from it.
    return (
      <svg {...common} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 2.5h16v9.5c0 5-3.6 8.5-8 10-4.4-1.5-8-5-8-10z" strokeWidth="2" />
        <path d="M7.3 15.4c1.9-.7 3.6-.2 4.7 1.4 1.1-1.6 2.8-2.1 4.7-1.4" strokeWidth="1.7" />
        <path d="M12 15.2c-2.9-2.5-3.1-6.9 0-10 3.1 3.1 2.9 7.5 0 10z" strokeWidth="1.7" />
      </svg>
    )
  }
  if (department === 'sifls') {
    // The stepped tower, five tiers.
    return (
      <svg {...common} fill="currentColor">
        <path d="M9.5 1.5h5v5h2v4H18v4h1.5v4h2v4h-19v-4h2v-4H6v-4h1.5v-4h2z" />
      </svg>
    )
  }
  return (
    <svg {...common} fill="currentColor" fillRule="evenodd">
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
