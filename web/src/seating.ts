import type { AgeGroup, Guest, Table } from './types'

export const GUEST_LIMIT = 400
export const file = (col: number) => String.fromCharCode(64 + col)
export function square(table: Table, tables: Table[]) {
  return file(table.col) + (tables[tables.length - 1].row + 1 - table.row)
}

export function address(id: number, tables: Table[]) {
  const t = tables.find(table => table.id === id)
  return t ? square(t, tables) : ''
}

export const ageColors = { adult: '#a8c6be', elder: '#f5bf6f', infant: '#eaa0bc', child: '#7cb9ff', free: '#13241f' }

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
