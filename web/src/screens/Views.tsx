import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Box, ChevronRight, Layers2, Maximize, Minimize, Printer, UsersRound, CircleDot, Armchair, X } from 'lucide-react'
import { PhotoRelay, CHALLENGES } from '../components/PhotoRelay'
import { usePhotoRelay } from '../components/usePhotoRelay'
import { useSwap } from '../components/Swap'
import { Avatar } from '../components/Avatar'
import { HallMap } from '../components/HallMap'
import { flushSync } from 'react-dom'
import { TableDetails } from '../components/TableDetails'
import { colorOf, groupOf, tagName } from '../people'
import { ageColors, capacity, freeSeats, seatedAt, SEAT_WORDS } from '../seating'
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

export function Seating({ wedding, visible, open, tableId, selectTable, title, date, expanded, expand,
  update, filterName, clear, playing, endRelay }: Props & {
  playing: boolean; endRelay: () => void
  tableId: number | null; selectTable: (id: number | null) => void
  title: string; date: string; expanded: boolean; expand: () => void
  update: (w: WeddingView) => void; filterName: string; clear: () => void
}) {
  const { plan, tables, guests } = wedding
  const [spatial, pickSpatial] = useState(() => sessionStorage.getItem('hall-view') === '3d')
  function setSpatial(on: boolean) {
    sessionStorage.setItem('hall-view', on ? '3d' : '2d')
    pickSpatial(on)
  }
  const [ages, setAges] = useState(() => sessionStorage.getItem('seat-colors') === 'age')
  const [printing, setPrinting] = useState(false)
  const swap = useSwap(wedding, update, selectTable)
  const relay = usePhotoRelay(wedding, CHALLENGES, playing)
  const MapView = spatial && !printing ? Hall3D : HallMap
  const table = tables.find(t => t.id === tableId)
  const count = Object.keys(plan.assignment).length
  const seats = capacity(tables)
  const filtered = !printing && !playing && !swap.source && filterName
  const matches = new Set(filtered ? visible.map(g => g.id) : [])
  const highlighted = new Set(printing ? [] : playing ? relay.pair :
    filtered ? visible.map(g => plan.assignment[g.id]) : swap.source ? [plan.assignment[swap.source.id]] : [])
  const groups = [...new Set(guests.filter(g => g.status === 'coming').map(groupOf))]
  const key = ages ? Object.entries(ageColors).map(([age, color]) =>
    [SEAT_WORDS[age as keyof typeof ageColors], color]) : groups.map(group => [group, colorOf(group)])
  const board = useRef<HTMLElement>(null)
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
  return <section ref={board} className="seating">
    <div className="board-heading">
      <div>
        <div className="plan-title">
          {wedding.sample && <img className="mobile" src="/couple.webp" alt=""/>}
          <div>
            <span className="mobile">{title}</span>
            <h1>{playing ? 'Photo relay' : 'Seating plan'}</h1>
          </div>
        </div>
        <div className="stats hall-counts" title={!plan.optimal && !plan.swapped ? plan.label : undefined}>
          <span><UsersRound/>{count} {count === 1 ? 'guest' : 'guests'} seated</span>
          <span><CircleDot/>{tables.length} {tables.length === 1 ? 'table' : 'tables'}</span><span><Armchair/>{freeSeats(tables, count)}</span>
        </div>
      </div>
      <div className="board-actions">
        {!playing && swap.undo}
        <button className="quiet" onClick={() => window.print()} aria-label="Print seating plan" title="Print map and table lists"><Printer/><span>Print plan</span></button>
        <div className="segment">
          <button aria-pressed={!spatial} onClick={() => setSpatial(false)}><Layers2 />2D</button>
          <button aria-pressed={spatial} onClick={() => setSpatial(true)}><Box />3D</button>
        </div>
        <button className="quiet" onClick={expand} aria-label={expanded ? 'Exit focus mode' : 'Focus mode'} title="Toggle focus mode">
          {expanded ? <Minimize/> : <Maximize/>}</button>
      </div>
    </div>
    {swap.banner}
    <div className={'hall-grid' + (playing || table ? ' with-panel' : '')}>
      <div className="hall-main">
        {printing && <h1>{title}{date && ' · ' + date}{wedding.sample && <small>Sample wedding · Seating plan</small>}</h1>}
        <Suspense fallback={<p>Opening hall…</p>}>
          <MapView tables={tables} guests={guests} assignment={plan.assignment} selected={playing || printing ? null : tableId}
            ages={ages} relay={playing} matches={matches} highlighted={highlighted}
            onSelect={id => { if (playing) endRelay(); selectTable(id) }}/>
        </Suspense>
        <div className="board-legend">
          {filtered && <button className="active-filter" onClick={clear}>{filterName} · {matches.size} <X/></button>}
          <select aria-label="Seat colors" value={ages ? 'age' : 'group'} onChange={e => {
            sessionStorage.setItem('seat-colors', e.target.value)
            setAges(e.target.value === 'age')
          }}>
            <option value="group">Groups</option><option value="age">Age groups</option>
          </select>
          {key.length <= 6 && key.map(([label, color]) => <span key={label}><i className="dot" style={{background:color}}/>{label}</span>)}
          {!ages && count < seats && <span><i className="dot vacant"/>Free seat</span>}
        </div>
      </div>
      {playing && <PhotoRelay relay={relay} close={endRelay}/>}
      {!playing && table && <TableDetails table={table} tables={tables} seated={seatedAt(guests, plan.assignment, table.id)}
        matches={matches} open={open} select={selectTable} sample={wedding.sample} ages={ages} swap={guest => {
          board.current?.scrollTo(0, 0)
          swap.pick(guest)
        }} source={swap.source}/>}
    </div>
    {printing && <div className="directory">{tables.map(t => <section key={t.id}>
      <h2>Table {t.id}</h2>
      {seatedAt(guests, plan.assignment, t.id).map(g => <div key={g.id}>{g.name}</div>)}
    </section>)}</div>}
  </section>
}
