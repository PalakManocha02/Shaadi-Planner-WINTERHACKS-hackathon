import type { AgeGroup, Guest, Table } from './types'

export const GUEST_LIMIT = 400

export type SeatKind = AgeGroup | 'free'

export const SEAT_WORDS: Record<SeatKind, string> = {
  elder: 'Elder',
  adult: 'Adult',
  child: 'Child',
  infant: 'Infant',
  free: 'Free seat',
}

const AGE_ORDER = { elder: 0, adult: 1, child: 2, infant: 3 } as const

export function seatedAt(guests: Guest[], assignment: Record<string, number>, table: number) {
  return guests
    .filter((g) => g.status === 'coming' && assignment[g.id] === table)
    .sort((a, b) =>
      a.family.localeCompare(b.family) || AGE_ORDER[a.age_group] - AGE_ORDER[b.age_group] ||
      a.name.localeCompare(b.name))
}

/** Screen-reader summary of one table. */
export function describeTable(t: Table, seated: Guest[]) {
  const n = (k: SeatKind) => seated.filter((g) => g.age_group === k).length
  const parts = (['elder', 'adult', 'child', 'infant'] as const)
    .filter((k) => n(k) > 0)
    .map((k) => `${n(k)} ${SEAT_WORDS[k].toLowerCase()}${n(k) > 1 ? (k === 'child' ? 'ren' : 's') : ''}`)
  const free = t.capacity - seated.length
  return `Table ${t.id}: ${parts.join(', ') || 'no guests'}, ${free} free seat${free === 1 ? '' : 's'}` +
    (t.near_dance_floor ? ', next to the dance floor' : '')
}

/** Which wall a feature sits on, read from the tables themselves (stage is always at the front). */
export function sideOf(tables: Table[], feature: 'near_entrance' | 'near_food'): 'left' | 'right' | 'back' | null {
  const marked = tables.filter(t => t[feature])
  if (!marked.length) return null
  const rows = Math.max(...tables.map(t => t.row)), cols = Math.max(...tables.map(t => t.col))
  if (marked.every(t => t.col === 1) && cols > 1) return 'left'
  if (marked.every(t => t.col === cols) && cols > 1) return 'right'
  if (marked.every(t => t.row === rows)) return 'back'
  return marked[0].col === 1 ? 'left' : 'right'
}
