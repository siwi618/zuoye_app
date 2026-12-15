import { apiFetch } from './client'

// 词根礁催更 (migration 0046): on the bookcase, everyone can urge the books still being written,
// once per book, and sees how many are waiting for each.

export interface RootReefWants {
  counts: Record<string, number> // book id -> how many are waiting; books nobody urged are left out
  mine: string[] // the books the caller urged
}

export const getRootReefWants = () => apiFetch<RootReefWants>('/rootreef/wants')

export const setRootReefWant = (book: string, on: boolean) =>
  apiFetch<RootReefWants>(`/rootreef/wants/${encodeURIComponent(book)}`, { method: on ? 'PUT' : 'DELETE' })
