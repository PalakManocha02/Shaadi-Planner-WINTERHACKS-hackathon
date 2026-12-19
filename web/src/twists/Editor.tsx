import { address, GUEST_LIMIT, square } from '../seating'
import { LockKeyhole, Plus, Trash2, X } from 'lucide-react'
import type { Guest, RuleType, WeddingView } from '../types'
import { tagName } from '../people'
import { activeRules, describe, draft, familyKey, pair, tagKey, tagged, type Draft } from './scenarios'

const kinds: Record<RuleType, string> = {
  together: 'Sit together', apart: 'Keep apart', near: 'Seat near', add: 'Extra guests', cancel: 'Cancel RSVP',
}

function Target({ label, value, families, choices, guests, wedding, onChange }: {
  label: string; value: string; families: boolean; choices?: string[]; guests: Guest[]
  wedding: WeddingView; onChange: (value: string) => void
}) {
  const groups = new Map<string, string[]>()
  for (const g of guests) {
    const key = g.family.toLowerCase()
    const list = groups.get(key) ?? []
    list.push(g.family)
    groups.set(key, list)
  }
  const tags = [...new Set(guests.flatMap(g => g.tags))].sort()
  const options = [
    ...[...groups.values()].map(list => ({ id: familyKey(list[0]), label: list[0] + ' family (' + list.length + ')' })),
    ...families ? [] : tags.map(t => ({ id: tagKey(t), label: 'Everyone tagged ' + tagName(t) + ' (' + tagged(guests, t).length + ')' })),
    ...families ? [] : guests.map(g => ({ id: g.id, label: g.name + ' · ' + address(wedding.plan.assignment[g.id], wedding.tables) + ' · Table ' + wedding.plan.assignment[g.id] })),
  ]
  const ambiguous = choices && choices.length > 1 && !value
  return <select value={value} aria-label={label} className={ambiguous ? 'unresolved' : ''}
    onChange={e => onChange(e.target.value)}>
    <option value="">{ambiguous ? 'Which one?' : families ? 'Pick a family' : 'Guest or family'}</option>
    {ambiguous && <optgroup label="Possible matches">
      {options.filter(o => choices.includes(o.id)).map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
    </optgroup>}
    <optgroup label="Families">{options.filter(o => o.id.startsWith('f:')).map(o =>
      <option key={o.id} value={o.id}>{o.label}</option>)}</optgroup>
    {!families && tags.length > 0 && <optgroup label="Tag groups">{options.filter(o => o.id.startsWith('t:')).map(o =>
      <option key={o.id} value={o.id}>{o.label}</option>)}</optgroup>}
    {!families && <optgroup label="Guests">{options.filter(o => !o.id.startsWith('f:') && !o.id.startsWith('t:')).map(o =>
      <option key={o.id} value={o.id}>{o.label}</option>)}</optgroup>}
  </select>
}

export function RulesEditor({ wedding, guests, rules, change, release, setRelease }: {
  wedding: WeddingView; guests: Guest[]; rules: Draft[]; change: (rules: Draft[]) => void
  release: string[]; setRelease: (ids: string[]) => void
}) {
  const live = activeRules(wedding)
  return <>
    {rules.map((r, i) => {
      function edit(fields: Partial<Draft>) {
        change(rules.map((other, j) => j === i ? { ...r, ...fields } : other))
      }
      return <div className="draft-row" key={i}>
        {r.source && <p className="quote">“{r.source}”</p>}
        {r.issue && <p className="error">{r.issue}</p>}
        {r.question && r.enabled && !r.issue && (!r.first || (pair(r.type) && !r.second)) &&
          <p className="question" role="status">{r.question}</p>}
        <div className="rule-top">
          <input type="checkbox" aria-label={'Include request ' + (i + 1)} checked={r.enabled}
            onChange={e => edit({ enabled: e.target.checked })}/>
          <select aria-label={'Request ' + (i + 1)} value={r.issue ? '' : r.type} disabled={!r.enabled}
            onChange={e => edit({ ...draft(e.target.value as RuleType), issue: undefined, choices: undefined })}>
            <option disabled value="">Choose an action</option>
            {Object.entries(kinds).map(([k,v]) => <option value={k} key={k}>{v}</option>)}
          </select>
          <button className="icon" aria-label={'Remove request ' + (i + 1)} onClick={() => change(rules.filter((_,j) => j !== i))}><Trash2/></button>
        </div>
        {r.enabled && !r.issue && <div className={'targets ' + r.type}>
          <Target label={'First target ' + (i + 1)} value={r.first} families={r.type === 'add'}
            choices={r.choices?.[0]} guests={guests} wedding={wedding} onChange={first => edit({ first })}/>
          {pair(r.type) && <Target label={'Second target ' + (i + 1)} value={r.second} families={false}
            choices={r.choices?.[1]} guests={guests} wedding={wedding} onChange={second => edit({ second })}/>}
          {r.type === 'add' && <input type="number" min={1} max={GUEST_LIMIT} value={r.count || ''} aria-label="Extra guests"
            onChange={e => edit({ count: Number(e.target.value) })}/>}
          {r.type === 'near' && <select value={r.zone} aria-label="Area" onChange={e => edit({ zone: e.target.value as Draft['zone'] })}>
            <option value="entrance">Entrance</option><option value="food">Food</option>
          </select>}
        </div>}
      </div>
    })}
    <button className="add-rule" onClick={() => change([...rules, draft('together')])}><Plus/>Add request</button>
    {live.length > 0 && <div className="live-rules">
      <h3>Keep existing rules</h3>
      {live.map(r => <label className="check" key={r.id}>
        <input type="checkbox" checked={!release.includes(r.id)}
          onChange={e => setRelease(e.target.checked ? release.filter(id => id !== r.id) : [...release, r.id])}/>
        {describe(r, wedding.guests)}
      </label>)}
    </div>}
  </>
}

export function Holds({ held, guests, wedding, setHeld }: {
  held: string[]; guests: Guest[]; wedding: WeddingView; setHeld: (ids: string[]) => void
}) {
  return <div className="holds">
    <h3><LockKeyhole/>Protect seats</h3>
    <p>Keep these guests at their tables for this change.</p>
    <select value="" aria-label="Protect a guest or table" onChange={e => {
      const id = e.target.value
      const ids = id.startsWith('table-') ? guests.filter(g => wedding.plan.assignment[g.id] === Number(id.slice(6))).map(g => g.id) : [id]
      setHeld([...new Set([...held, ...ids])])
    }}>
      <option value="" disabled>Choose a guest or table</option>
      <optgroup label="Entire table">{wedding.tables.map(t =>
        <option key={t.id} value={'table-' + t.id}
          disabled={!guests.some(g => wedding.plan.assignment[g.id] === t.id && !held.includes(g.id))}>{square(t, wedding.tables)} · Table {t.id}</option>)}</optgroup>
      <optgroup label="Guests">{guests.filter(g => !held.includes(g.id)).map(g =>
        <option key={g.id} value={g.id}>{g.name} · {address(wedding.plan.assignment[g.id], wedding.tables)} · Table {wedding.plan.assignment[g.id]}</option>)}</optgroup>
    </select>
    <div className="held-names">{held.map(id => <button key={id} className="tag" onClick={() => setHeld(held.filter(g => g !== id))}>
      {guests.find(g => g.id === id)?.name} <X/></button>)}</div>
  </div>
}
