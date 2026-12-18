import type { Guest, Table } from '../types'
import { SEAT_WORDS } from '../seating'

function features(t: Table): string[] {
  const f: string[] = []
  if (t.step_free) f.push('Step-free')
  if (t.near_entrance) f.push('Near the entrance')
  if (t.near_food) f.push('Near food')
  if (t.near_hot_counter) f.push('Near the hot counter')
  if (t.near_speakers) f.push('Near the speakers')
  if (t.stroller_space) f.push('Stroller space')
  return f
}

export function TableDetails({ table, seated, highlightIds, onClose, onOpen }: {
  table: Table
  seated: Guest[]
  highlightIds: Set<string>
  onClose: () => void
  onOpen: (id: string) => void
}) {
  const free = table.capacity - seated.length
  return (
    <section className="card table-details" aria-labelledby="table-details-title">
      <div className="table-details-head">
        <h2 id="table-details-title" className="heading-md">Table {table.id}</h2>
        <button type="button" className="btn btn-quiet" onClick={onClose}>Close</button>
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
            <li key={g.id} className={highlightIds.has(g.id) ? 'is-match' : undefined}>
              <button onClick={() => onOpen(g.id)}>
              <span className="guest-name">
                {g.name}{g.known_as && <span className="muted"> ({g.known_as})</span>}
              </span>
              <span className="guest-meta">
                {g.family} family · {SEAT_WORDS[g.age_group]}
                {g.mobility_need && ' · Needs step-free access'}
              </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>Nobody is seated here yet.</p>
      )}
    </section>
  )
}
