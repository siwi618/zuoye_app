import type { CasType } from '@/api/cas'

// C / A / S, each in its own colour.
export const CAS_TYPE_STYLE: Record<CasType, string> = {
  C: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-200',
  A: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-200',
  S: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200',
}

// Whole days since an ISO time.
export function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86_400_000))
}
