import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  bandOf, candidateSpots, isBlocked, layoutOf, placeHeaters, tableWarmth, warmthMap, warmthScore, winterEstimate, type Side,
} from './winter.ts'

function hall(rows: number, cols: number, gate: Side, dance = [3, 4, 5, 6]) {
  const tables = []
  for (let r = 1; r <= rows; r++) for (let c = 1; c <= cols; c++)
    tables.push({ id: (r - 1) * cols + c, row: r, col: c, near_dance_floor: r === 1 && dance.includes(c) })
  return layoutOf(tables, gate)
}

test('a table near the gate is colder than one far from it', () => {
  const left = hall(5, 8, 'left')
  assert.ok(tableWarmth(left, { row: 3, col: 1 }) < tableWarmth(left, { row: 3, col: 8 }))
  const back = hall(4, 6, 'back', [])
  assert.ok(tableWarmth(back, { row: 4, col: 3 }) < tableWarmth(back, { row: 1, col: 3 }))
})

test('warmth stays within 0 to 100 and bands follow the thresholds', () => {
  const l = hall(5, 8, 'left')
  for (const w of warmthMap(l, [{ x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 1 }]).values())
    assert.ok(w >= 0 && w <= 100)
  assert.equal(bandOf(39.9), 'cold')
  assert.equal(bandOf(40), 'cool')
  assert.equal(bandOf(54.9), 'cool')
  assert.equal(bandOf(55), 'warm')
})

test('a heater never lowers the warmth of any table', () => {
  const l = hall(5, 8, 'left')
  const before = warmthMap(l)
  for (let x = 0; x <= 8; x += 0.5) for (let y = 0; y <= 5; y += 0.5) {
    const after = warmthMap(l, [{ x, y }])
    for (const [id, w] of before) assert.ok(after.get(id)! >= w, `heater at ${x},${y} cooled table ${id}`)
  }
})

test('blocked areas: table tops, off the floor, the dance floor edge and the gate path', () => {
  const l = hall(5, 8, 'left')
  assert.ok(isBlocked(l, { x: 0.5, y: 0.5 }))     // table 1 top
  assert.ok(isBlocked(l, { x: -1, y: 2 }))        // outside the hall
  assert.ok(isBlocked(l, { x: 4, y: 0.1 }))       // dance floor edge
  assert.ok(isBlocked(l, { x: 0.2, y: 2.5 }))     // gate path on the left wall
  assert.ok(!isBlocked(l, { x: 1, y: 1 }))        // gap between four tables
  const back = hall(4, 6, 'back', [])
  assert.ok(isBlocked(back, { x: 3, y: 3.8 }))    // gate path on the back wall
})

const sensitiveAt = (ids: number[], elders = 2, infants = 1) =>
  new Map(ids.map(id => [id, { elders, infants }]))

test('the greedy planner never places a heater in a blocked area', () => {
  for (const [rows, cols, gate] of [[5, 8, 'left'], [4, 6, 'back'], [3, 10, 'right']] as const) {
    const l = hall(rows, cols, gate)
    const ids = l.tables.map(t => t.id)
    const placed = placeHeaters(l, [], sensitiveAt(ids), 20)
    assert.ok(placed.length > 0)
    for (const p of placed) assert.ok(!isBlocked(l, p), `blocked spot ${p.x},${p.y}`)
    for (const p of candidateSpots(l)) assert.ok(!isBlocked(l, p))
  }
})

test('the estimate adds 10% spare, rounded up, and enough heaters warm every elder and infant table', () => {
  const l = hall(5, 8, 'left')
  const est = winterEstimate(l, [], sensitiveAt([1, 9, 17, 25, 33, 2, 10], 2, 1))
  // column 1 is cold, column 2 is cold or cool: 7 tables x 2 elders at cold or cool tables
  assert.equal(est.shawlElders, 14)
  assert.equal(est.shawls, 16)                     // 14 + 10% = 15.4, rounded up
  assert.equal(est.infants, 7)
  assert.equal(est.blankets, Math.ceil((7 + est.coldElders) * 1.1))
  assert.ok(est.enough && est.extraHeaters > 0 && est.extraHeaters <= 20)
  const none = winterEstimate(l, [], new Map())
  assert.deepEqual([none.shawls, none.blankets, none.extraHeaters, none.allWarm], [0, 0, 0, true])
})

test('the warmth score counts elders and infants at Warm tables, and handles none', () => {
  const l = hall(5, 8, 'left')
  assert.equal(warmthScore(l, [], new Map()), null)
  const people = new Map([[17, { elders: 2, infants: 1 }], [20, { elders: 1, infants: 0 }]])
  const before = warmthScore(l, [], people)!
  assert.deepEqual(before, { warm: 1, total: 4, percent: 25 })   // table 17 is cold, table 20 is warm
  const after = warmthScore(l, [{ x: 1, y: 2 }, { x: 1, y: 3 }], people)!
  assert.ok(after.percent >= before.percent)
  assert.equal(after.percent, 100)
})
