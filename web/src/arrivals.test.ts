import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clockTime, groupResults, lateTables, minutesLate, reachesVenue, summaryLine, tableNote, type ArrivalPlan } from './arrivals.ts'
import type { Guest } from './types'

const START = '2027-02-14T19:00'

test('the example: arrives 6:30 PM, 40 min drive, 30 min fog, 7:00 PM start', () => {
  const reaches = reachesVenue('2027-02-14T18:30', 40, 30)!
  assert.equal(clockTime(reaches), '7:40 PM')
  assert.equal(minutesLate(reaches, START), 40)
})

test('an early group is 0 minutes late, never negative', () => {
  const reaches = reachesVenue('2027-02-14T16:00', 45, 30)!
  assert.equal(clockTime(reaches), '5:15 PM')
  assert.equal(minutesLate(reaches, START), 0)
})

test('an arrival past midnight counts the full date', () => {
  const reaches = reachesVenue('2027-02-14T23:50', 20, 15)!
  assert.equal(reaches.getDate(), 15)
  assert.equal(clockTime(reaches), '12:25 AM')
  assert.equal(minutesLate(reaches, START), 325)
  // A late-night start: arriving before it on the same night is on time.
  assert.equal(minutesLate(reachesVenue('2027-02-14T22:30', 20, 15)!, '2027-02-14T23:30'), 0)
})

const guest = (id: string, group: string): Guest => ({ id, name: id, family: group, side: '', group, status: 'coming',
  age_group: 'adult', tags: [] } as unknown as Guest)

test('a table with both late and on-time guests shows only the late ones', () => {
  const guests = [...Array.from({ length: 6 }, (_, i) => guest('l' + i, 'Jaipur cousins')),
    ...Array.from({ length: 4 }, (_, i) => guest('o' + i, 'Local friends')), guest('x', 'Jaipur cousins')]
  const assignment: Record<string, number> = Object.fromEntries(guests.map(g => [g.id, g.id === 'x' ? 2 : 1]))
  const plan: ArrivalPlan = { start: START, fog: 30, groups: [
    { id: 'a', group: 'Jaipur cousins', place: 'Jaipur Junction', arrives: '2027-02-14T18:30', drive: 40 },
    { id: 'b', group: 'Local friends', place: 'Home', arrives: '2027-02-14T17:30', drive: 20 },
  ] }
  assert.deepEqual(groupResults(plan).map(r => r.late), [40, 0])
  const tables = lateTables(plan, guests, assignment, g => g.group!)
  assert.equal(tableNote(tables.get(1)!), '6 of 10 guests arriving about 7:40 PM')
  assert.equal(tableNote(tables.get(2)!), '1 of 1 guest arriving about 7:40 PM')
  assert.equal(summaryLine(tables), '7 guests at 2 tables arriving late. Hold their seats and serve them later.')
  // More fog, still the same guests; less fog than the gap, nobody late.
  assert.equal(lateTables({ ...plan, fog: 0 }, guests, assignment, g => g.group!).size, 2)
  assert.equal(lateTables({ ...plan, groups: [{ ...plan.groups[0], arrives: '2027-02-14T17:00' }] },
    guests, assignment, g => g.group!).size, 0)
})
