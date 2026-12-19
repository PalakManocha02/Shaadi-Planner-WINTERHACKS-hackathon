import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Box, Camera, ChevronRight, Layers2, Maximize, Minimize, Printer, X } from 'lucide-react'
import { PhotoRelay, CHALLENGES } from '../components/PhotoRelay'
import { usePhotoRelay } from '../components/usePhotoRelay'
import { useSwap } from '../components/Swap'
import { Avatar } from '../components/Avatar'
import { HallMap } from '../components/HallMap'
import { SeatKey } from '../components/Seat'
import { flushSync } from 'react-dom'
import { TableDetails } from '../components/TableDetails'
import { circles, colorOf, groupOf, tagName } from '../people'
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

const Hall3D = lazy(() => import('../components/Hall3D').then(m => ({ default: m.Hall3D })))

export function Seating({ wedding, visible, open, tableId, selectTable, title, date, expanded, expand, update,
  filterName, clear }: Props & {
  tableId: number | null; selectTable: (id: number | null) => void
  title: string; date: string; expanded: boolean; expand: () => void
  update: (w: WeddingView) => void; filterName: string; clear: () => void
}) {
  const { plan, tables, guests } = wedding
  // Remember 2D or 3D for the session: the view remounts with every new plan.
  const [spatial, pickSpatial] = useState(() => (sessionStorage.getItem('hall-view') ?? (window.innerWidth >= 900 ? '3d' : '2d')) === '3d')
  const [byGroup, pickByGroup] = useState(() => sessionStorage.getItem('seat-colors') !== 'age')
  function setByGroup(on: boolean) {
    sessionStorage.setItem('seat-colors', on ? 'group' : 'age')
    pickByGroup(on)
  }
  function setSpatial(on: boolean) {
    sessionStorage.setItem('hall-view', on ? '3d' : '2d')
    pickSpatial(on)
  }
  const [playing, setPlaying] = useState(false)
  const [printing, setPrinting] = useState(false)
  const swap = useSwap(wedding, update, selectTable)
  const relay = usePhotoRelay(wedding, CHALLENGES)
  const MapView = spatial && !printing ? Hall3D : HallMap
  const table = tables.find(t => t.id === tableId)
  const count = Object.keys(plan.assignment).length
  const seats = tables.reduce((sum, t) => sum + t.capacity, 0)
  const highlighted = printing || visible.length === count ? [] : visible
  const lit = new Set(printing ? [] : playing ? relay.pair : swap.source ? [plan.assignment[swap.source.id]] :
    highlighted.map(g => plan.assignment[g.id]))
  const groups = [...new Set(guests.filter(g => g.status === 'coming').map(groupOf))]
    .sort((a, b) => (circles.indexOf(a) + 1 || 99) - (circles.indexOf(b) + 1 || 99) || a.localeCompare(b))
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    function prepare() { flushSync(() => setPrinting(true)) }
    function reset() { setPrinting(false) }
    window.addEventListener('beforeprint', prepare)
    window.addEventListener('afterprint', reset)
    return () => {
      window.removeEventListener('beforeprint', prepare)
      window.removeEventListener('afterprint', reset)
    }
  }, [])
  return (
    <section ref={section} className="seating">
      <div className="view-heading">
        <div><h1>Seating map</h1>
          <div className="stats hall-counts">{count} guests seated <b>·</b> {seats - count} free seats <b>·</b> {tables.length} tables</div>
          {!plan.optimal && !plan.swapped && <p>{plan.label}</p>}
          {!playing && !!highlighted.length && <p className="match-line">
            {filterName && <button className="filter-chip" onClick={clear} aria-label={'Clear filter ' + filterName}>{filterName}<X /></button>}
            Tables for the {highlighted.length} matching guests are highlighted.</p>}
        </div>
        {swap.undo}
        {relay.available && !swap.source && <button className="relay-launch quiet" aria-pressed={playing}
          onClick={() => { relay.begin(); selectTable(null); setPlaying(!playing) }}><Camera/>Photo relay</button>}
        <button className="quiet print-plan" onClick={() => window.print()} aria-label="Print seating plan"
          title="Print the hall and table lists"><Printer/><span>Print</span></button>
        <div className="segment" role="group" aria-label="Seat colours">
          <button aria-pressed={byGroup} onClick={() => setByGroup(true)}>Groups</button>
          <button aria-pressed={!byGroup} onClick={() => setByGroup(false)}>Ages</button>
        </div>
        <div className="segment">
          <button aria-pressed={spatial} onClick={() => setSpatial(true)}><Box />3D</button>
          <button aria-pressed={!spatial} onClick={() => setSpatial(false)}><Layers2 />2D</button>
        </div>
        <button className="quiet focus-toggle" onClick={expand} aria-label={expanded ? 'Exit focus mode' : 'Focus mode'}
          title="Toggle focus mode">{expanded ? <Minimize/> : <Maximize/>}</button>
      </div>
      {swap.banner}
      <div className={playing ? 'hall-grid playing' : 'hall-grid'}>
        <div className="hall-main">
          {printing && <h1 className="print-title">{title}{date && ' · ' + date}</h1>}
          <Suspense fallback={<p>Opening hall…</p>}>
            <MapView tables={tables} guests={guests} assignment={plan.assignment} selected={playing || printing ? null : tableId}
              relay={playing} highlighted={lit} byGroup={byGroup}
              onSelect={id => { setPlaying(false); selectTable(id === tableId ? null : id) }}/>
          </Suspense>
          <SeatKey groups={byGroup ? groups.map(g => [g, colorOf(g)]) : undefined} />
          {!table && !playing && <p>Choose a table to see its guests.</p>}
        </div>
        {playing && <PhotoRelay relay={relay} close={() => setPlaying(false)}/>}
        {!playing && table && <TableDetails table={table} tables={tables} seated={seatedAt(guests, plan.assignment, table.id)}
          highlightIds={new Set(highlighted.map(g => g.id))} onOpen={open} select={selectTable}
          swap={guest => { section.current?.scrollTo(0, 0); swap.pick(guest) }} source={swap.source} />}
      </div>
      {printing && <div className="directory">{tables.map(t => <section key={t.id}>
        <h2>Table {t.id}</h2>
        {seatedAt(guests, plan.assignment, t.id).map(g => <div key={g.id}>{g.name}</div>)}
      </section>)}</div>}
    </section>
  )
}
