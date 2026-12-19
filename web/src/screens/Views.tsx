import { useState } from 'react'
import { ArrowDown, ArrowUp, Box, Camera, ChevronRight, Layers2 } from 'lucide-react'
import { PhotoRelay, CHALLENGES } from '../components/PhotoRelay'
import { usePhotoRelay } from '../components/usePhotoRelay'
import { Hall3D } from '../components/Hall3D'
import { Avatar } from '../components/Avatar'
import { HallMap } from '../components/HallMap'
import { SeatKey } from '../components/Seat'
import { TableDetails } from '../components/TableDetails'
import { colorOf, groupOf, tagName } from '../people'
import { seatedAt, SEAT_WORDS } from '../seating'
import type { Guest, WeddingView } from '../types'

type Props = { wedding: WeddingView; visible: Guest[]; open: (id: string) => void }

export function GuestList({ wedding, visible, open }: Props) {
  const [order, setOrder] = useState({ field: 'name', direction: 1 })
  const fields = [
    ['name', 'Guest'], ['group', 'Group'], ['family', 'Family'], ['age_group', 'Age group'], ['table', 'Table'],
  ] as const
  const value = (g: Guest) => order.field === 'table' ? String(wedding.plan.assignment[g.id]) :
    order.field === 'group' ? groupOf(g) : g[order.field as 'name' | 'family' | 'age_group']
  const rows = [...visible].sort((a, b) => order.direction * value(a).localeCompare(value(b), undefined, { numeric: true }))
  return (
    <section className="list-view">
      <div className="view-heading"><div><h1>Guest list</h1><div className="stats">{rows.length} guests</div></div></div>
      <div className="table-scroll">
        <table>
          <thead><tr>{fields.map(([key, title]) => (
            <th key={key}><button onClick={() => setOrder({ field: key, direction: order.field === key ? -order.direction : 1 })}>
              {title}{order.field === key && (order.direction > 0 ? <ArrowUp /> : <ArrowDown />)}
            </button></th>
          ))}<th>Tags</th><th /></tr></thead>
          <tbody>{rows.map(g => (
            <tr key={g.id} onClick={() => open(g.id)}>
              <td><button className="person"><Avatar guest={g} sample={wedding.sample} />
                <span>{g.name}{g.known_as && <small>{g.known_as}</small>}</span></button></td>
              <td><i className="dot" style={{ background: colorOf(groupOf(g)) }} />{groupOf(g)}</td>
              <td>{g.family}</td><td>{SEAT_WORDS[g.age_group]}</td><td>{wedding.plan.assignment[g.id]}</td>
              <td>{g.tags.map(t => <span className="tag" key={t}>{tagName(t)}</span>)}</td>
              <td><ChevronRight /></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  )
}

export function Seating({ wedding, visible, open, tableId, selectTable }: Props & {
  tableId: number | null; selectTable: (id: number | null) => void
}) {
  const { plan, tables, guests } = wedding
  const [spatial, setSpatial] = useState(() => window.innerWidth >= 900)
  const [playing, setPlaying] = useState(false)
  const relay = usePhotoRelay(wedding, CHALLENGES)
  const MapView = spatial ? Hall3D : HallMap
  const table = tables.find(t => t.id === tableId)
  const count = Object.keys(plan.assignment).length
  const seats = tables.reduce((sum, t) => sum + t.capacity, 0)
  const highlighted = visible.length === count ? [] : visible
  return (
    <section className="seating">
      <div className="view-heading">
        <div><h1>Seating map</h1>
          <div className="stats hall-counts">{count} guests seated <b>·</b> {seats - count} free seats <b>·</b> {tables.length} tables</div>
          {!plan.optimal && <p>{plan.label}</p>}
          {!playing && !!highlighted.length && <p>Tables for the {highlighted.length} matching guests are highlighted.</p>}
        </div>
        {relay.available && <button className="relay-launch quiet" aria-pressed={playing}
          onClick={() => { relay.begin(); selectTable(null); setPlaying(!playing) }}><Camera/>Photo relay</button>}
        <div className="segment">
          <button aria-pressed={spatial} onClick={() => setSpatial(true)}><Box />3D</button>
          <button aria-pressed={!spatial} onClick={() => setSpatial(false)}><Layers2 />2D</button>
        </div>
      </div>
      <div className={playing ? 'hall-grid playing' : 'hall-grid'}>
        <div className="hall-main">
          <MapView tables={tables} guests={guests} assignment={plan.assignment} selected={tableId} relay={playing}
            highlighted={new Set(playing ? relay.pair : highlighted.map(g => plan.assignment[g.id]))}
            onSelect={id => { setPlaying(false); selectTable(id === tableId ? null : id) }}/>
          <SeatKey />
          {!table && <p>Choose a table to see its guests.</p>}
        </div>
        {playing && <PhotoRelay relay={relay} close={() => setPlaying(false)}/>}
        {!playing && table && <TableDetails table={table} seated={seatedAt(guests, plan.assignment, table.id)}
          highlightIds={new Set(highlighted.map(g => g.id))} onOpen={open} onClose={() => selectTable(null)} />}
      </div>
    </section>
  )
}
