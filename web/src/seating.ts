import { colorOf, groupOf } from './people'
import type { AgeGroup, Guest, Table } from './types'

export const GUEST_LIMIT = 400
export const ageColors = { adult: '#67c4ab', elder: '#edaa49', infant: '#ee89ae', child: '#79aef4', free: '#998e94' }

export function seatColor(guest: Guest | undefined, ages: boolean) {
  return !guest ? ageColors.free : ages ? ageColors[guest.age_group] : colorOf(groupOf(guest))
}

export function capacity(tables: Table[]) {
  return tables.reduce((sum, t) => sum + t.capacity, 0)
}

export function freeSeats(tables: Table[], seated: number) {
  const free = capacity(tables) - seated
  return free + (free === 1 ? ' free seat' : ' free seats')
}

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
  return `Table ${t.id}, ${parts.join(', ') || 'no guests'}, ${free} free seat${free === 1 ? '' : 's'}` +
    (t.step_free ? ', step-free' : '') +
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

export const SIDE_NAMES = { bride: "Bride's side", groom: "Groom's side" } as const
