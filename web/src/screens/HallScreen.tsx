import { useMemo, useState } from 'react'
import { HallMap } from '../components/HallMap'
import { Notice } from '../components/Notice'
import { SeatKey } from '../components/Seat'
import { TableDetails } from '../components/TableDetails'
import { seatedAt } from '../seating'
import type { Guest, WeddingView } from '../types'

function matches(guests: Guest[], query: string): Guest[] {
  const q = query.trim().toLowerCase()
  if (q.length < 2) return []
  return guests.filter((g) => g.status === 'coming' &&
    (g.name.toLowerCase().includes(q) || g.known_as.toLowerCase().includes(q)))
}

export function HallScreen({ wedding, warnings, onStartOver }: {
  wedding: WeddingView
  warnings: string[]
  onStartOver: () => void
}) {
  const { guests, tables, plan } = wedding
  const [selected, setSelected] = useState<number | null>(null)
  const [query, setQuery] = useState('')

  const coming = guests.filter((g) => g.status === 'coming')
  const seats = tables.reduce((n, t) => n + t.capacity, 0)
  const found = useMemo(() => matches(guests, query), [guests, query])
  const highlighted = useMemo(
    () => new Set(found.map((g) => plan.assignment[g.id])), [found, plan.assignment])
  const foundIds = useMemo(() => new Set(found.map((g) => g.id)), [found])
  const table = tables.find((t) => t.id === selected)

  return (
    <main className="page hall">
      <header className="hall-header">
        <h1 className="script-title">Shaadi Planner</h1>
        <button type="button" className="btn btn-quiet" onClick={onStartOver}>Start over</button>
      </header>

      <p className="hall-counts">
        <span className="key-number">{coming.length}</span> guests seated ·{' '}
        <span className="key-number">{seats - coming.length}</span> free seats ·{' '}
        {tables.length} tables
      </p>

      {!plan.optimal && (
        <Notice kind="info" title={plan.label}>
          <p>Every fixed rule holds. A slightly better plan may exist.</p>
        </Notice>
      )}
      {warnings.length > 0 && (
        <Notice kind="info" title="Possible duplicates">
          <p>These guests share a name within one family. Check they aren't listed twice.</p>
          <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </Notice>
      )}

      <div className="hall-grid">
        <section className="hall-main" aria-label="Hall">
          <HallMap tables={tables} guests={guests} assignment={plan.assignment}
            selected={selected} highlighted={highlighted}
            onSelect={(id) => setSelected(id === selected ? null : id)} />
          <SeatKey />
        </section>

        <aside className="hall-side stack">
          <div className="field">
            <label htmlFor="guest-search" className="label">Find a guest</label>
            <input id="guest-search" className="input" type="search" value={query}
              placeholder="Name, or Nani, Chachaji…" autoComplete="off"
              onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div aria-live="polite" className="search-results">
            {query.trim().length >= 2 && found.length === 0 && (
              <p>Nobody called “{query.trim()}” is on the list.</p>
            )}
            {found.length > 0 && (
              <ul className="match-list">
                {found.slice(0, 8).map((g) => (
                  <li key={g.id}>
                    <button type="button" className="match"
                      onClick={() => setSelected(plan.assignment[g.id])}>
                      <span>{g.name}{g.known_as && ` (${g.known_as})`}</span>
                      <span className="match-table">Table {plan.assignment[g.id]}</span>
                    </button>
                  </li>
                ))}
                {found.length > 8 && <li className="muted small">…and {found.length - 8} more</li>}
              </ul>
            )}
          </div>

          {table ? (
            <TableDetails table={table} seated={seatedAt(guests, plan.assignment, table.id)}
              highlightIds={foundIds} onClose={() => setSelected(null)} />
          ) : (
            <p className="muted">Tap a table to see who is sitting there.</p>
          )}
        </aside>
      </div>
    </main>
  )
}
