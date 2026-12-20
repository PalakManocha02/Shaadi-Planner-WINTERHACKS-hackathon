/**
 * Late arrivals: which tables fill late because guests are travelling.
 * Pure functions only, so they can be tested with `node --test`. Nothing here moves a guest.
 *
 * Times are full local date-times ("2027-02-14T18:30"), so an arrival after midnight is simply the next day.
 */
import type { Guest } from './types'

export interface Travel {
  id: string
  /** An existing guest group, as shown in the Guest groups filter. */
  group: string
  /** Where they arrive: a station, airport or town. */
  place: string
  /** When they arrive there, "YYYY-MM-DDTHH:mm". */
  arrives: string
  /** Drive from there to the venue, in minutes. */
  drive: number
}

export interface ArrivalPlan { start: string; fog: number; groups: Travel[] }

const MINUTE = 60_000

/** "YYYY-MM-DDTHH:mm" as a local time, or null if it isn't one. */
export function parseLocal(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value)
  if (!m) return null
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  return isNaN(d.getTime()) ? null : d
}

const minutes = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0)

/** reaches venue = arrival time + drive time + fog allowance */
export function reachesVenue(arrives: string, drive: number, fog: number): Date | null {
  const at = parseLocal(arrives)
  return at && new Date(at.getTime() + (minutes(drive) + minutes(fog)) * MINUTE)
}

/** minutes late = reaches venue - start time, or 0 if they are early or on time. */
export function minutesLate(reaches: Date, start: string): number {
  const s = parseLocal(start)
  if (!s) return 0
  return Math.max(0, Math.round((reaches.getTime() - s.getTime()) / MINUTE))
}

export function clockTime(d: Date) {
  const h = d.getHours(), m = d.getMinutes()
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export interface GroupResult { travel: Travel; reaches: Date | null; late: number }

export function groupResults(plan: ArrivalPlan): GroupResult[] {
  return plan.groups.map(travel => {
    const reaches = reachesVenue(travel.arrives, travel.drive, plan.fog)
    return { travel, reaches, late: reaches ? minutesLate(reaches, plan.start) : 0 }
  })
}

export interface LateTable { late: number; total: number; reaches: Date; minutes: number }

/**
 * Tables with at least one late guest: how many of the seated guests are late, and when the last of them
 * reaches the venue. A guest in two travelling groups counts once, at their later time.
 */
export function lateTables(plan: ArrivalPlan, guests: Guest[], assignment: Record<string, number>,
  groupOf: (g: Guest) => string): Map<number, LateTable> {
  const latest = new Map<string, GroupResult>()
  for (const r of groupResults(plan)) {
    if (!r.reaches || r.late <= 0) continue
    const prev = latest.get(r.travel.group)
    if (!prev || r.reaches > prev.reaches!) latest.set(r.travel.group, r)
  }
  const out = new Map<number, LateTable>()
  const totals = new Map<number, number>()
  for (const g of guests) {
    if (g.status !== 'coming') continue
    const t = assignment[g.id]
    if (t === undefined) continue
    totals.set(t, (totals.get(t) ?? 0) + 1)
    const r = latest.get(groupOf(g))
    if (!r) continue
    const cur = out.get(t)
    if (!cur) out.set(t, { late: 1, total: 0, reaches: r.reaches!, minutes: r.late })
    else {
      cur.late++
      if (r.reaches! > cur.reaches) { cur.reaches = r.reaches!; cur.minutes = r.late }
    }
  }
  for (const [t, v] of out) v.total = totals.get(t) ?? v.late
  return out
}

export function lateSummary(tables: Map<number, LateTable>) {
  const guests = [...tables.values()].reduce((n, t) => n + t.late, 0)
  return { guests, tables: tables.size }
}

/** "6 of 10 guests arriving about 7:40 PM" */
export function tableNote(t: LateTable) {
  return `${t.late} of ${t.total} ${t.total === 1 ? 'guest' : 'guests'} arriving about ${clockTime(t.reaches)}`
}

export function summaryLine(tables: Map<number, LateTable>) {
  const { guests, tables: n } = lateSummary(tables)
  if (!guests) return 'Everyone travelling arrives before the start.'
  return `${guests} ${guests === 1 ? 'guest' : 'guests'} at ${n} ${n === 1 ? 'table' : 'tables'} arriving late. ` +
    'Hold their seats and serve them later.'
}
