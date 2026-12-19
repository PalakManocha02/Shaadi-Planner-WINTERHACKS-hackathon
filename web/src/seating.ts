import { colorOf, groupOf } from './people'
import type { AgeGroup, Guest } from './types'

export const GUEST_LIMIT = 400
export const ageColors = { adult: '#67c4ab', elder: '#edaa49', infant: '#ee89ae', child: '#79aef4', free: '#998e94' }

export function seatColor(guest: Guest | undefined, ages: boolean) {
  return !guest ? ageColors.free : ages ? ageColors[guest.age_group] : colorOf(groupOf(guest))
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
