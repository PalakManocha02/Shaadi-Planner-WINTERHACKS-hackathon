import { ArrowLeftRight, ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { Guest, Table } from '../types'
import { SEAT_WORDS } from '../seating'

function features(t: Table): string[] {
  const f: string[] = []
  if (t.step_free) f.push('Step-free')
  if (t.near_entrance) f.push('Near the entrance')
  if (t.near_food) f.push('Near food')
  if (t.near_hot_counter) f.push('Near the hot counter')
  if (t.near_dance_floor) f.push('Next to the dance floor')
  else if (t.near_speakers) f.push('Near the speakers')
  if (t.stroller_space) f.push('Stroller space')
  return f
}

export function TableDetails({ table, tables, seated, highlightIds, select, onOpen, swap, source }: {
  table: Table
  tables: Table[]
  seated: Guest[]
  highlightIds: Set<string>
  select: (id: number | null) => void
  onOpen: (id: string) => void
  swap: (g: Guest) => void
  source?: Guest
}) {
  const free = table.capacity - seated.length
  const same = seated.some(g => g.id === source?.id)
  return (
    <section className="card table-details" aria-labelledby="table-details-title">
      <div className="table-details-head">
        <h2 id="table-details-title" className="heading-md">Table {table.id}</h2>
        <button className="icon" aria-label="Previous table"
          onClick={() => select(table.id === 1 ? tables.length : table.id - 1)}><ChevronLeft /></button>
        <button className="icon" aria-label="Next table" onClick={() => select(table.id % tables.length + 1)}><ChevronRight /></button>
        <button className="icon" aria-label="Close table details" onClick={() => select(null)}><X /></button>
      </div>
      {features(table).length > 0 && (
        <p className="table-features">
          {features(table).map((f) => <span key={f} className="tag">{f}</span>)}
        </p>
      )}
      <p className="muted small">
        {seated.length} guest{seated.length === 1 ? '' : 's'} · {free} free seat{free === 1 ? '' : 's'}
      </p>
      {seated.length > 0 ? (
        <ul className="guest-list">
          {seated.map((g) => (
            <li key={g.id} className={highlightIds.has(g.id) || g.id === source?.id ? 'is-match' : undefined}>
              <button onClick={() => onOpen(g.id)}>
                <span className="guest-name">
                  {g.name}{g.known_as && <span className="muted"> ({g.known_as})</span>}
                </span>
                <span className="guest-meta">
                  {g.family} family · {SEAT_WORDS[g.age_group]}
                  {g.mobility_need && ' · Needs step-free access'}
                </span>
              </button>
              <button className="icon swap" aria-label={'Swap ' + g.name} disabled={same}
                title={source ? 'Swap with ' + g.name : 'Swap ' + g.name + ' with another guest'}
                onClick={() => swap(g)}><ArrowLeftRight /></button>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nobody is seated here yet.</p>
      )}
    </section>
  )
}
