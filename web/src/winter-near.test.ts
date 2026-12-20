import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bandOf, centre, heaterNear, isBlocked, layoutOf, tableWarmth } from './winter.ts'

const tables = Array.from({ length: 40 }, (_, i) => ({
  id: i + 1, row: Math.floor(i / 8) + 1, col: (i % 8) + 1, near_dance_floor: i >= 2 && i <= 5,
}))
const l = layoutOf(tables, 'left')

test('a heater near a cold table lands in an allowed gap beside it and warms it', () => {
  const t = l.tables.find(x => x.id === 33)!
  assert.equal(bandOf(tableWarmth(l, t)), 'cold')
  const spot = heaterNear(l, 33)!
  assert.ok(spot && !isBlocked(l, spot))
  assert.ok(Math.hypot(spot.x - centre(t).x, spot.y - centre(t).y) <= 0.75)
  assert.notEqual(bandOf(tableWarmth(l, t, [spot])), 'cold')
})

test('no second heater when one already stands beside the table', () => {
  const spot = heaterNear(l, 33)!
  assert.equal(heaterNear(l, 33, [spot]), null)
  assert.equal(heaterNear(l, 999), null)
})
