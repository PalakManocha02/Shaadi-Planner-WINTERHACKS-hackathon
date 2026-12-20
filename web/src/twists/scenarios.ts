import { capacity, GUEST_LIMIT } from '../seating'
import type { Guest, NotHandled, Request, Rule, RuleType, Suggestion, WeddingView } from '../types'

export type Draft = {
  type: RuleType
  first: string
  second: string
  count: number
  zone: 'entrance' | 'food'
  source?: string
  choices?: string[][]
  enabled: boolean
  issue?: string
  question?: string
}

export function draft(type: RuleType, first = '', second = '', count = 1): Draft {
  return { type, first, second, count, zone: 'entrance', enabled: true }
}

export function fromMessage(item: Suggestion): Draft {
  // The reader never guesses: an ambiguous name waits for the planner. A question with
  // no ambiguous name is a count check ("family of 5"), so the planner confirms the family.
  const confirmOnly = !!item.question && !!item.choices?.every(c => c.length === 1)
  const pick = (choices?: string[]) => choices?.length === 1 && !confirmOnly ? choices[0] : ''
  return {
    ...draft(item.type ?? 'near', pick(item.choices?.[0]), pick(item.choices?.[1]), item.count),
    zone: item.zone ?? 'entrance', source: item.source, choices: item.choices, issue: item.issue,
    question: item.question,
  }
}

export const pair = (type: RuleType) => type === 'apart' || type === 'together'
export const familyKey = (family: string) => 'f:' + family
export const tagKey = (tag: string) => 't:' + tag

/** Everyone coming who carries a tag, such as college friends. */
export function tagged(guests: Guest[], tag: string) {
  return guests.filter(g => g.status === 'coming' && g.tags.includes(tag)).map(g => g.id)
}

export function toRule(d: Draft, guests: Guest[] = []): Request {
  const targets = pair(d.type) ? [d.first, d.second] : [d.first]
  const people = targets.flatMap(t => t.startsWith('t:') ? tagged(guests, t.slice(2)) :
    t.startsWith('f:') ? [] : [t])
  return {
    type: d.type, guests: [...new Set(people)],
    families: targets.filter(t => t.startsWith('f:')).map(t => t.slice(2)),
    count: d.type === 'add' ? d.count : null, zone: d.type === 'near' || d.type === 'away' ? d.zone : null,
  }
}

export function complete(d: Draft) {
  if (d.issue || !d.first) return false
  if (pair(d.type)) return d.second && d.first !== d.second
  return d.type !== 'add' || (Number.isInteger(d.count) && d.count > 0 && d.count <= GUEST_LIMIT)
}

export function describe(rule: Rule, guests: Guest[]) {
  const names = [...rule.families.map(f => f + ' family'),
    ...rule.guests.map(id => guests.find(g => g.id === id)?.name ?? id)].join(' & ')
  if (rule.type === 'near') return names + ' near the ' + rule.zone
  if (rule.type === 'away') return names + ' away from the ' + rule.zone
  if (rule.type === 'add') return '+' + (rule.count || rule.names.length) + ' · ' + names
  if (rule.type === 'cancel') return names + ' cancelled'
  return names + ' ' + rule.type
}

export function activeRules(w: WeddingView) {
  return w.rules.filter(r => r.status === 'approved' && r.type !== 'add' && r.type !== 'cancel')
}

export interface Scenario { title: string; caption: string; rules: Draft[]; notHandled?: NotHandled[]; readBy?: string }

export function stories(w: WeddingView, guests: Guest[]): Scenario[] {
  const a = w.plan.assignment
  const families = new Set(guests.map(g => g.family))
  const sample = w.sample && ['Gupta', 'Mehra', 'Verma', 'Sharma'].every(f => families.has(f))
  const family = sample ? 'Mehra' : guests[0].family
  const late = draft('add', familyKey(family), '', Math.min(GUEST_LIMIT, 1 + capacity(w.tables) - guests.length))
  const friends = guests.flatMap(g => guests.filter(o => a[g.id] !== a[o.id] &&
    (g.links.includes(o.id) || (g.tags.includes('college') && o.tags.includes('college'))))
    .map(o => [g, o]))
  const duo = friends.find(([g, o]) => g.links.includes(o.id)) ?? friends[0] ??
    [guests[0], guests.find(g => a[g.id] !== a[guests[0].id]) ?? guests[1]]
  const [one, two] = duo
  const neighbour = guests.find(g => a[g.id] === a[one.id] && g.id !== one.id)
  const extra = draft('add', familyKey(family), '', 2)
  const trio = [draft('cancel', 'f:Gupta'), draft('add', 'f:Mehra', '', 5), draft('apart', 'f:Sharma', 'f:Verma')]
  return [
    sample ? { title: 'Baraat remix', caption: 'Six cancellations, five extras and two families to keep apart.', rules: trio } :
      { title: 'Baraat remix', caption: 'Two more for the ' + family + ' family. Can everyone fit?', rules: [extra] },
    { title: 'The last auto', caption: late.count + (late.count === 1 ? ' extra guest' : ' extra guests') +
        ' just pulled up. Find the limit, then make it work.', rules: [late] },
    two ? { title: 'The reunion', caption: 'Save a table together for ' + one.name + ' and ' + two.name + '.',
      rules: [draft('together', one.id, two.id)] } :
      { title: 'Front door VIP', caption: 'Get ' + one.name + ' close to the entrance.', rules: [draft('near', one.id)] },
    ...(neighbour ? [{ title: 'Chai truce', caption: 'Separate two guests sharing a table.',
      rules: [draft('apart', one.id, neighbour.id)] }] : []),
  ]
}
