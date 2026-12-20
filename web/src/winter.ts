/**
 * Winter comfort: a planning estimate of how warm each table feels.
 * Pure functions only, no React and no DOM, so they can be tested with `node --test`.
 *
 * Hall coordinates are in table spacings: table (row r, col c) sits at x = c - 0.5, y = r - 0.5.
 * x runs left to right, y runs from the stage (y = 0) to the back wall (y = rows).
 */
import type { Guest, Table } from './types'

export type Side = 'left' | 'right' | 'back'
export type Band = 'cold' | 'cool' | 'warm'
export interface Point { x: number; y: number }
export interface Heater extends Point { id: string }

export interface Layout {
  cols: number
  rows: number
  gate: Side
  tables: { id: number; row: number; col: number }[]
  /** x-range kept clear in front of the tables: the dance floor, or the stage if there is none. */
  front: [number, number]
}

export const BASE = 70
export const GATE_CHILL = 50
export const CORNER_CHILL = 10
export const HEATER_BOOST = 50
export const HEATER_REACH = 1.5
export const HEATER_CAP = 60
export const COOL_FROM = 40
export const WARM_FROM = 55
export const BAND_WORDS: Record<Band, string> = { cold: 'Cold', cool: 'Cool', warm: 'Warm' }

/** Build the layout from the hall's own tables; `gate` is read from the tables by the caller. */
export function layoutOf(tables: Pick<Table, 'id' | 'row' | 'col' | 'near_dance_floor'>[], gate: Side): Layout {
  const cols = Math.max(...tables.map(t => t.col))
  const rows = Math.max(...tables.map(t => t.row))
  const dance = tables.filter(t => t.near_dance_floor).map(t => t.col)
  const front: [number, number] = dance.length
    ? [Math.min(...dance) - 1, Math.max(...dance)]
    : [cols / 4, cols * 3 / 4]
  return { cols, rows, gate, front, tables: tables.map(({ id, row, col }) => ({ id, row, col })) }
}

export function centre(t: { row: number; col: number }): Point {
  return { x: t.col - 0.5, y: t.row - 0.5 }
}

/** The middle of the wall the gate is on. */
export function gatePoint(l: Layout): Point {
  return l.gate === 'left' ? { x: 0, y: l.rows / 2 }
    : l.gate === 'right' ? { x: l.cols, y: l.rows / 2 }
    : { x: l.cols / 2, y: l.rows }
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const clamp = (v: number) => Math.min(100, Math.max(0, v))

export function isCorner(l: Layout, t: { row: number; col: number }) {
  return (t.row === 1 || t.row === l.rows) && (t.col === 1 || t.col === l.cols)
}

/** Heater boost at a point, before the cap. */
function boostAt(p: Point, heaters: Point[]) {
  return heaters.reduce((sum, h) => sum + HEATER_BOOST * Math.max(0, 1 - dist(p, h) / HEATER_REACH), 0)
}

/** Warmth of one table, 0 to 100. */
export function tableWarmth(l: Layout, t: { row: number; col: number }, heaters: Point[] = []) {
  const p = centre(t)
  const halfLength = 0.5 * Math.max(l.cols, l.rows)
  let w = BASE - GATE_CHILL * Math.max(0, 1 - dist(p, gatePoint(l)) / halfLength)
  if (isCorner(l, t)) w -= CORNER_CHILL
  w += Math.min(HEATER_CAP, boostAt(p, heaters))
  return clamp(w)
}

export function warmthMap(l: Layout, heaters: Point[] = []) {
  return new Map(l.tables.map(t => [t.id, tableWarmth(l, t, heaters)]))
}

export function bandOf(w: number): Band {
  return w < COOL_FROM ? 'cold' : w < WARM_FROM ? 'cool' : 'warm'
}

/** Elders and infants who are coming, counted per table. */
export function sensitiveByTable(guests: Guest[], assignment: Record<string, number>) {
  const out = new Map<number, { elders: number; infants: number }>()
  for (const g of guests) {
    if (g.status !== 'coming' || (g.age_group !== 'elder' && g.age_group !== 'infant')) continue
    const t = assignment[g.id]
    if (t === undefined) continue
    const c = out.get(t) ?? { elders: 0, infants: 0 }
    if (g.age_group === 'elder') c.elders++
    else c.infants++
    out.set(t, c)
  }
  return out
}

/** Why a heater may not stand here, or null if it may: off the floor, on a table, at the stage or dance floor, or in the gate path. */
export function blockedReason(l: Layout, p: Point): string | null {
  const eps = 1e-9
  if (p.x < -eps || p.y < -eps || p.x > l.cols + eps || p.y > l.rows + eps) return 'Heaters go inside the hall.'
  if (l.tables.some(t => dist(p, centre(t)) < 0.45)) return 'Not on a table. Put it in a gap between tables.'
  if (p.y < 0.3 && p.x > l.front[0] - eps && p.x < l.front[1] + eps) return 'Keep the stage and dance floor clear.'
  const g = gatePoint(l)
  const along = l.gate === 'back' ? g.y - p.y : l.gate === 'left' ? p.x : l.cols - p.x
  const across = l.gate === 'back' ? Math.abs(p.x - g.x) : Math.abs(p.y - g.y)
  return along < 1.2 && across < 0.4 ? 'Keep the path from the gate clear.' : null
}

export function isBlocked(l: Layout, p: Point) {
  return blockedReason(l, p) !== null
}

export type Sensitive = Map<number, { elders: number; infants: number }>

/** Allowed heater spots: every half table-spacing across the floor and along the walls, minus blocked areas. */
export function candidateSpots(l: Layout, taken: Point[] = []): Point[] {
  const out: Point[] = []
  for (let x = 0; x <= l.cols; x += 0.5) for (let y = 0; y <= l.rows; y += 0.5) {
    const p = { x, y }
    if (!isBlocked(l, p) && !taken.some(h => dist(p, h) < 0.5)) out.push(p)
  }
  return out
}

/**
 * Greedy heater placement. Each round adds the spot that makes the most extra elders and infants Warm;
 * on a tie (or when no spot does) the one that raises their total warmth most. Stops when heaters run out,
 * everyone is Warm, or no spot helps.
 */
export function placeHeaters(l: Layout, heaters: Point[], sensitive: Sensitive, count: number): Point[] {
  const targets = l.tables.filter(t => sensitive.has(t.id)).map(t => {
    const s = sensitive.get(t.id)!
    const p = centre(t)
    const base = tableWarmth(l, t) // without heaters
    return { p, people: s.elders + s.infants, base, boost: boostAt(p, heaters) }
  })
  const warmthOf = (base: number, boost: number) => clamp(base + Math.min(HEATER_CAP, boost))
  const added: Point[] = []
  const spots = candidateSpots(l, heaters)
  while (added.length < count && targets.some(t => warmthOf(t.base, t.boost) < WARM_FROM)) {
    let best: { i: number; people: number; gain: number } | null = null
    spots.forEach((s, i) => {
      let people = 0, gain = 0
      for (const t of targets) {
        const add = HEATER_BOOST * Math.max(0, 1 - dist(s, t.p) / HEATER_REACH)
        if (!add) continue
        const before = warmthOf(t.base, t.boost), after = warmthOf(t.base, t.boost + add)
        if (before < WARM_FROM && after >= WARM_FROM) people += t.people
        gain += (after - before) * t.people
      }
      if (!best || people > best.people || (people === best.people && gain > best.gain + 1e-9)) best = { i, people, gain }
    })
    const pick = best as { i: number; people: number; gain: number } | null
    if (!pick || (pick.people === 0 && pick.gain <= 1e-9)) break
    const spot = spots.splice(pick.i, 1)[0]
    added.push(spot)
    for (const t of targets) t.boost += HEATER_BOOST * Math.max(0, 1 - dist(spot, t.p) / HEATER_REACH)
    for (let k = spots.length - 1; k >= 0; k--) if (dist(spots[k], spot) < 0.5) spots.splice(k, 1)
  }
  return added
}

export const MAX_EXTRA_HEATERS = 20
const withSpare = (n: number) => Math.ceil(n * 11 / 10)

export interface Estimate {
  shawls: number; shawlElders: number; shawlTables: number
  blankets: number; infants: number; coldElders: number
  extraHeaters: number; enough: boolean; allWarm: boolean
}

export function winterEstimate(l: Layout, heaters: Point[], sensitive: Sensitive): Estimate {
  const warmth = warmthMap(l, heaters)
  let shawlElders = 0, shawlTables = 0, coldElders = 0, infants = 0, allWarm = true
  for (const [id, s] of sensitive) {
    const band = bandOf(warmth.get(id) ?? 100)
    infants += s.infants
    if (band !== 'warm') {
      allWarm = false
      shawlElders += s.elders
      if (s.elders) shawlTables++
    }
    if (band === 'cold') coldElders += s.elders
  }
  const extra = allWarm ? [] : placeHeaters(l, heaters, sensitive, MAX_EXTRA_HEATERS)
  const after = warmthMap(l, [...heaters, ...extra])
  const enough = [...sensitive.keys()].every(id => bandOf(after.get(id) ?? 100) === 'warm')
  return {
    shawls: withSpare(shawlElders), shawlElders, shawlTables,
    blankets: withSpare(infants + coldElders), infants, coldElders,
    extraHeaters: extra.length, enough, allWarm,
  }
}

/** Share of elders and infants seated at Warm tables. Null when there are none to check. */
export function warmthScore(l: Layout, heaters: Point[], sensitive: Sensitive) {
  const warmth = warmthMap(l, heaters)
  let warm = 0, total = 0
  for (const [id, s] of sensitive) {
    const n = s.elders + s.infants
    total += n
    if (bandOf(warmth.get(id) ?? 100) === 'warm') warm += n
  }
  return total ? { warm, total, percent: Math.round(warm / total * 100) } : null
}

/** The allowed spot that warms one table most, or null if that table already has a heater beside it. */
export function heaterNear(l: Layout, tableId: number, heaters: Point[] = []): Point | null {
  const t = l.tables.find(x => x.id === tableId)
  if (!t) return null
  const p = centre(t)
  if (heaters.some(h => dist(h, p) <= 0.75)) return null
  let best: Point | null = null
  for (const s of candidateSpots(l, heaters)) if (!best || dist(s, p) < dist(best, p) - 1e-9) best = s
  return best
}
