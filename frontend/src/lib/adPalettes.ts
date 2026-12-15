import type { Palette } from '@/api/ads'

// The colour sets a home-page ad can wear (migration 0044 lists the same names). c1 is the slanted
// block on the left, c2 its stripe and the tag, c3 the third colour of the rays; base is the
// background. People pick from the first five; platinum is the month's champion's.
export const PALETTES: Record<Palette, { c1: string; c2: string; c3: string; base: string }> = {
  festive: { c1: '#e63946', c2: '#ffb703', c3: '#f1faee', base: '#1b1f3b' },
  sport: { c1: '#ff6b1a', c2: '#ffd60a', c3: '#ffffff', base: '#14213d' },
  coral: { c1: '#00b894', c2: '#ff7a59', c3: '#e0fbfc', base: '#0b3b3c' },
  ocean: { c1: '#3a86ff', c2: '#8ecae6', c3: '#ffffff', base: '#0b1d3a' },
  dusk: { c1: '#c77dff', c2: '#ff6d9d', c3: '#fde2ff', base: '#240b36' },
  platinum: { c1: '#2a2e35', c2: '#dfe3e8', c3: '#cfe8ff', base: '#16181d' },
}

export const POST_PALETTES = ['festive', 'sport', 'coral', 'ocean', 'dusk'] as const
