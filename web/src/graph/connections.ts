import type { Guest } from '../types'

export type Pair = { from: string; to: string; tablemates: boolean }
export type Hop = { guest: Guest; reason: string }

// These describe logistics, not an introduction. Broad guest groups and the
// decorative edges to the couple are also excluded from the search.
const logistics = new Set(['vip', 'vegetarian', 'vegan', 'out of town', 'step-free', 'non-veg', 'jain'])

function connection(a: Guest, b: Guest, tables?: Record<string, number>): string {
  if (a.links.includes(b.id)) return 'Linked guests'
  if (a.family.toLowerCase() === b.family.toLowerCase()) return a.family + ' family'
  const tag = a.tags.find(t => b.tags.includes(t) && !logistics.has(t.toLowerCase()))
  if (tag) return 'Shared tag · #' + tag
  if (tables && tables[a.id] === tables[b.id]) return 'Table ' + tables[a.id] + ' together'
  return ''
}

// Search the actual profiles. The renderer deliberately leaves many connections
// out for clarity, so walking the drawn edges would miss valid paths.
export function paths(guests: Guest[], from: string, tables?: Record<string, number>) {
  const start = guests.find(g => g.id === from)
  const found = new Map<string, Hop[]>()
  if (!start) return found
  found.set(start.id, [{ guest: start, reason: '' }])
  const queue = [start]
  for (const current of queue) {
    for (const guest of guests) {
      if (found.has(guest.id)) continue
      const reason = connection(current, guest, tables)
      if (!reason) continue
      found.set(guest.id, [...found.get(current.id)!, { guest, reason }])
      queue.push(guest)
    }
  }
  return found
}

export function pickPair(guests: Guest[], from: string, tables: Record<string, number>, shuffle = false): Pair {
  const found = paths(guests, from)
  const candidates = guests.filter(g => g.id !== from)
  const best = candidates.filter(g => (found.get(g.id)?.length ?? 0) >= 3 && tables[g.id] !== tables[from])
  const pool = best.length ? best : candidates.filter(g => found.has(g.id))
  const choices = pool.length ? pool : candidates
  const to = choices[shuffle ? Math.floor(Math.random() * choices.length) : 0]?.id ?? ''
  return { from, to, tablemates: false }
}
