import { Accessibility, ArrowLeftRight, ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { Guest, Table } from '../types'
import { BAND_WORDS, bandOf } from '../winter'
import { seatColor, SEAT_WORDS } from '../seating'
import { groupOf } from '../people'
import { Avatar } from './Avatar'

export function TableDetails({ table, tables, seated, matches, sample, ages, warmth, select, open, swap, source, readOnly }: {
  table: Table; tables: Table[]; seated: Guest[]; matches: Set<string>; sample: boolean; ages: boolean; warmth?: number
  select: (id: number | null) => void; open: (id: string) => void
  swap: (g: Guest) => void; source?: Guest; readOnly?: boolean
}) {
  const features = [table.step_free && 'Step-free', table.near_entrance && 'Entrance', table.near_food && 'Buffet',
    table.near_hot_counter && 'Hot counter', table.near_dance_floor && 'Next to the dance floor',
    table.near_speakers && 'Speakers', table.stroller_space && 'Stroller space']
    .filter(Boolean)
  const same = seated.some(g => g.id === source?.id)
  return <section className="table-details" aria-labelledby="table-details-title">
    <div className="inspector-controls">
      <h2 id="table-details-title">Table {table.id}</h2>
      <button className="icon" aria-label="Previous table" onClick={() => select(table.id === 1 ? tables.length : table.id - 1)}><ChevronLeft/></button>
      <button className="icon" aria-label="Next table" onClick={() => select(table.id % tables.length + 1)}><ChevronRight/></button>
      <button className="icon" aria-label="Close table details" onClick={() => select(null)}><X/></button>
    </div>
    <p className="table-id">{seated.length} of {table.capacity} seats filled</p>
    {warmth !== undefined && <p className={'warmth-line band-' + bandOf(warmth)}>
      <i className={'dot band-dot ' + bandOf(warmth)}/>{BAND_WORDS[bandOf(warmth)]} · warmth {Math.round(warmth)} of 100
      <small>Planning estimate, not a measured temperature.</small></p>}
    {!!features.length && <div className="table-features">
      {features.map(f => <span key={String(f)}>{f === 'Step-free' && <Accessibility/>}{f}</span>)}
    </div>}
    <div className="guest-label">Guests <span>{seated.length}</span></div>
    <ul className="guest-list" key={table.id}>
      {seated.map(g => <li key={g.id} className={matches.has(g.id) || g.id === source?.id ? 'is-match' : ''}>
        <button className="person" onClick={() => open(g.id)}>
          <Avatar guest={g} sample={sample}/>
          <span>{g.name}<small><i className="dot" style={{background: seatColor(g, ages)}}/>
            {ages ? SEAT_WORDS[g.age_group] : groupOf(g)}{g.known_as && <span className="nickname"> · {g.known_as}</span>}</small></span>
          {g.mobility_need && <Accessibility aria-label="Step-free required" />}
        </button>
        {!readOnly && <button className="icon swap" aria-label={'Swap ' + g.name} disabled={same}
          title={source ? 'Swap with ' + g.name : 'Swap ' + g.name + ' with another guest'}
          onClick={() => swap(g)}><ArrowLeftRight/></button>}
      </li>)}
    </ul>
    {!seated.length && <p>No guests seated here.</p>}
  </section>
}
