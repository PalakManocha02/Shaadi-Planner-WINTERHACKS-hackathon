import { circles, colorOf, groupOf, portrait } from '../people'
import type { Guest } from '../types'

export interface Point {
  guest: Guest
  x: number
  y: number
  z: number
  radius: number
  photo?: number
  monogram: boolean
  color: string
}

export type Edge = { a: number; b: number; kind: 'circle' | 'family' | 'tag' | 'link' | 'couple' }
export interface Network { points: Point[]; edges: Edge[] }

type Zone = [number, number, number, number]
// The five social circles occupy ellipses around the couple. The z axis
// separates the branches when the camera turns.
const zones: Zone[] = [
  [-290, -62, 173, 160], [296, -63, 173, 163], [-10, -180, 161, 105],
  [186, 167, 190, 113], [-194, 161, 172, 114],
]

function zoneFor(index: number, count: number): Zone {
  if (count === 5) return zones[index]
  const angle = Math.PI * 2 * index / count - (count % 2 ? Math.PI / 2 : 0)
  const spread = Math.min(1, 5 / count)
  return [Math.cos(angle) * 290, Math.sin(angle) * 175, 156 * spread, 110 * spread]
}

function randomSequence() {
  let state = 743
  return () => {
    state = Math.imul(state, 1664525) + 1013904223 | 0
    return (state >>> 0) / 4294967296
  }
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function position(guests: Guest[], sample: boolean) {
  const random = randomSequence()
  const points: Point[] = []
  const groups = [...new Set(guests.map(groupOf))].sort((a, b) => circles.indexOf(a) - circles.indexOf(b))
  const featured = new Map<string, number>()
  for (const group of groups) {
    const members = guests.filter(g => groupOf(g) === group)
    const photos = sample ? members.filter(g => portrait(g, sample) !== undefined) : members
    photos.slice(0, members.length > 30 ? 3 : 2).forEach((g, i) => featured.set(g.id, i))
  }

  // Place faces first. Best-candidate sampling leaves room for the captions
  // without needing a physics simulation during interaction.
  const ordered = [...guests].sort((a, b) => Number(featured.has(b.id)) - Number(featured.has(a.id)))
  for (const guest of ordered) {
    const group = groupOf(guest)
    const zone = groups.indexOf(group)
    const [cx, cy, rx, ry] = zoneFor(zone, groups.length)
    const slot = featured.get(guest.id)
    const photo = slot === undefined ? undefined : portrait(guest, sample)
    const monogram = !sample && (slot !== undefined || guests.length <= 12)
    const radius = photo || monogram ? (slot === 0 ? 23 : 18) : 3.1 + Math.pow(random(), 2.1) * 5.6
    const point: Point = { guest, color: colorOf(group), radius, photo, monogram,
      x: 0, y: 0, z: (random() - 0.5) * (photo ? 115 : 320) }
    let best = -Infinity
    for (let i = 0; i < 44; i++) {
      const angle = random() * 2 * Math.PI
      const r = Math.pow(random(), 0.63) * (slot === 0 ? 0.32 : photo ? 0.87 : 1)
      let x = cx + Math.cos(angle) * rx * r
      let y = cy + Math.sin(angle) * ry * r
      if (groups.length === 1 || guests.length <= 8 || groups.length > 10) {
        const a = guests.length <= 8 ? (points.length + 0.15) * Math.PI * 2 / guests.length : angle
        const scale = guests.length <= 8 ? 0.63 : 0.4 + random() * 0.65
        x = Math.cos(a) * 392 * scale
        y = Math.sin(a) * 235 * scale
      }
      let score = Math.hypot(x, y) - 98 - radius
      for (const other of points) {
        const d = Math.hypot(x - other.x, y - other.y)
        score = Math.min(score, d - other.radius - radius - (other.photo || other.monogram ? 18 : 0))
        if ((other.photo || other.monogram) && Math.abs(other.y + other.radius + 16 - y) < 15 &&
            Math.abs(other.x - x) < 54) score -= 70
      }
      score = Math.min(score, photo ? 88 : 25) - random() * 9
      if (score > best) {
        point.x = x
        point.y = y
        best = score
      }
    }
    points.push(point)
  }
  return points
}

export function buildNetwork(guests: Guest[], sample: boolean): Network {
  const points = position(guests, sample)
  const edges = new Map<string, Edge>()
  function connect(a: number, b: number, kind: Edge['kind']) {
    const key = a < b ? a + ':' + b : b + ':' + a
    if (!edges.has(key)) edges.set(key, { a, b, kind })
  }

  const byId = new Map(points.map((p, i) => [p.guest.id, i]))
  const groups = new Set(points.map(p => groupOf(p.guest)))
  for (const [i, p] of points.entries()) {
    for (const id of p.guest.links) {
      const j = byId.get(id)
      if (j !== undefined) connect(i, j, 'link')
    }
  }
  // Show a sparse neighborhood for each shared field. Large families and
  // popular tags would produce thousands of lines if drawn as complete graphs.
  const ordered = points.map((p, i) => ({ p, i }))
  for (const [i, p] of points.entries()) {
    const nearest = ordered.filter(n => n.i !== i).map(n => ({ ...n, d: distance(n.p, p) }))
      .sort((a, b) => a.d - b.d)
    const related = nearest.filter(n => n.p.guest.family.toLowerCase() === p.guest.family.toLowerCase())
    for (const n of related.slice(0, 2)) connect(i, n.i, 'family')
    const tagged = nearest.find(n => n.p.guest.tags.some(t => p.guest.tags.includes(t)) &&
      groupOf(n.p.guest) !== groupOf(p.guest))
    if (tagged && distance(p, tagged.p) < 370) connect(i, tagged.i, 'tag')
    const local = nearest.filter(n => groupOf(n.p.guest) === groupOf(p.guest))
    for (const n of local.slice(0, p.photo ? 7 : 4)) connect(i, n.i, 'circle')
  }
  for (const group of groups) {
    const members = ordered.filter(n => groupOf(n.p.guest) === group)
      .sort((a, b) => Math.hypot(a.p.x, a.p.y) - Math.hypot(b.p.x, b.p.y))
    for (const [rank, { i, p }] of members.entries()) {
      if (p.photo || rank < 4) connect(i, -1, 'couple')
    }
  }
  return { points, edges: [...edges.values()] }
}
