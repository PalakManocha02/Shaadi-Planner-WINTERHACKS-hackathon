import { Dice5, Route, X } from 'lucide-react'
import { Avatar } from '../components/Avatar'
import type { Guest, WeddingView } from '../types'
import { pickPair, type Hop, type Pair } from './connections'

export function SmallWorld({ wedding, guests, pair, setPair, trail, open, rehearse }: {
  wedding: WeddingView; guests: Guest[]; pair: Pair; setPair: (next?: Pair) => void
  trail: Hop[]; open: (id: string) => void; rehearse: (type: 'apart' | 'together') => void
}) {
  const sorted = [...guests].sort((a, b) => a.name.localeCompare(b.name))
  const tables = wedding.plan.assignment
  return <section className="small-world" aria-label="Small world">
    <div className="trail-heading">
      <Route/><h2>Small world</h2>
      <button className="icon" title="Shuffle guests" aria-label="Shuffle guests" onClick={() => {
        const next = guests[Math.floor(Math.random() * guests.length)]
        setPair(pickPair(guests, next.id, tables, true))
      }}><Dice5/></button>
      <button className="icon" title="Close path" aria-label="Close path" onClick={() => setPair()}><X/></button>
    </div>
    <p>Trace the shortest path through links, families and shared tags in this view.</p>
    <div className="endpoints">
      {(['from', 'to'] as const).map(key =>
        <label key={key}>{key === 'from' ? 'From' : 'To'}
          <select aria-label={key === 'from' ? 'From' : 'To'} value={pair[key]} onChange={e => {
            const id = e.target.value
            if (key === 'from' && id === pair.to) setPair({ ...pair, from: id, to: pair.from })
            else setPair({ ...pair, [key]: id })
          }}>
            {sorted.map(g => <option value={g.id} key={g.id} disabled={key === 'to' && g.id === pair.from}>{g.name} · {tables[g.id]}</option>)}
          </select>
        </label>)}
    </div>
    <label className="check"><input type="checkbox" checked={pair.tablemates}
      onChange={e => setPair({ ...pair, tablemates: e.target.checked })}/>Include tablemates</label>
    <div className="chain" aria-live="polite">
      {trail.length ? trail.map(({ guest: g, reason },i) => <div key={g.id}>
        {reason && <p>{reason}</p>}
        <button className="person" onClick={() => open(g.id)}>
          <b>{i + 1}</b><Avatar guest={g} sample={wedding.sample}/><span>{g.name}</span><small>T{tables[g.id]}</small>
        </button>
      </div>) : <p>No path found. Try another guest, include tablemates or link people from their profiles.</p>}
    </div>
    {wedding.previous_assignment !== undefined && !wedding.view && <div className="try-pair">
      <p>Rehearse seating for these two guests</p>
      <button className="quiet" onClick={() => rehearse('together')}>Sit together</button>
      <button className="quiet" onClick={() => rehearse('apart')}>Keep apart</button>
    </div>}
  </section>
}
