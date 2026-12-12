import type { Department } from '@/api/booking'

// 场地预约 by department (migration 0040): IB 靛青, A-Level 朱柿, SIFLS 魏紫. The emblems and pill are
// in components/booking/Department.tsx.

export const DEPARTMENTS: readonly Department[] = ['ib', 'alevel', 'sifls']

export const DEPARTMENT_NAMES: Record<Department, string> = {
  ib: 'IB',
  alevel: 'A-Level',
  sifls: 'SIFLS',
}

// Classes, written out whole so Tailwind finds them.
export const DEPARTMENT_STYLE: Record<
  Department,
  { pill: string; block: string; chosen: string; text: string }
> = {
  ib: {
    pill: 'border-[#1661AB]/30 bg-[#1661AB]/10 text-[#1661AB] dark:border-[#8DB8E8]/40 dark:bg-[#8DB8E8]/10 dark:text-[#8DB8E8]',
    block: 'border-[#1661AB] bg-[#1661AB]/12 text-[#0F4680] dark:border-[#8DB8E8] dark:bg-[#8DB8E8]/15 dark:text-[#D4E4F7]',
    chosen: 'border-[#1661AB] dark:border-[#8DB8E8]',
    text: 'text-[#1661AB] dark:text-[#8DB8E8]',
  },
  alevel: {
    pill: 'border-[#ED6D46]/40 bg-[#ED6D46]/10 text-[#B8461F] dark:border-[#F5A587]/40 dark:bg-[#F5A587]/10 dark:text-[#F5A587]',
    block: 'border-[#ED6D46] bg-[#ED6D46]/14 text-[#8F3414] dark:border-[#F5A587] dark:bg-[#F5A587]/15 dark:text-[#FBD9CC]',
    chosen: 'border-[#ED6D46] dark:border-[#F5A587]',
    text: 'text-[#D85A32] dark:text-[#F5A587]',
  },
  sifls: {
    pill: 'border-[#7E1671]/30 bg-[#7E1671]/10 text-[#7E1671] dark:border-[#D99BD0]/40 dark:bg-[#D99BD0]/10 dark:text-[#D99BD0]',
    block: 'border-[#7E1671] bg-[#7E1671]/12 text-[#5E1055] dark:border-[#D99BD0] dark:bg-[#D99BD0]/15 dark:text-[#F1D6EC]',
    chosen: 'border-[#7E1671] dark:border-[#D99BD0]',
    text: 'text-[#7E1671] dark:text-[#D99BD0]',
  },
}
