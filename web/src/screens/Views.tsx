import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Box, Snowflake, ChevronRight, Layers2, Maximize, Minimize, Printer, UsersRound, CircleDot, Armchair, X } from 'lucide-react'
import { PhotoRelay, CHALLENGES } from '../components/PhotoRelay'
import { ArrivalsPanel } from '../components/ArrivalsPanel'
import { lateTables, summaryLine, tableNote, type ArrivalPlan, type LateTable } from '../arrivals'
import { usePhotoRelay } from '../components/usePhotoRelay'
import { useSwap } from '../components/Swap'
import { Avatar } from '../components/Avatar'
import { HallMap } from '../components/HallMap'
import { flushSync } from 'react-dom'
import { TableDetails } from '../components/TableDetails'
import { colorOf, groupOf, tagName } from '../people'
import { ageColors, capacity, freeSeats, seatedAt, SEAT_WORDS, sideOf } from '../seating'
import { BAND_WORDS, bandOf, layoutOf, placeHeaters, sensitiveByTable, warmthMap, warmthScore, winterEstimate, type Heater } from '../winter'
import { WinterPanel } from '../components/WinterPanel'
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

const NO_3D = 'Warmth is drawn on the 2D map. Choosing 3D switches back to group colours.'
const NO_3D_LATE = 'Late badges are drawn on the 2D map. Choosing 3D switches back to group colours.'
const Hall3D = lazy(() => import('../components/Hall3D').then(m => ({ default: m.Hall3D })))

export function Seating({ wedding, visible, open, tableId, selectTable, title, date, expanded, expand,
  update, filterName, clear, playing, endRelay, readOnly, onColors }: Props & {
  playing: boolean; endRelay: () => void
  tableId: number | null; selectTable: (id: number | null) => void
  title: string; date: string; expanded: boolean; expand: () => void
  update: (w: WeddingView) => void; filterName: string; clear: () => void; readOnly?: boolean
  onColors?: (colors: string) => void
}) {
  const { plan, tables, guests } = wedding
  const [spatial, pickSpatial] = useState(() => sessionStorage.getItem('hall-view') === '3d')
  function setSpatial(on: boolean) {
    sessionStorage.setItem('hall-view', on ? '3d' : '2d')
    pickSpatial(on)
  }
  const [colors, setColors] = useState(() => sessionStorage.getItem('seat-colors') ?? 'group')
  const warm = colors === 'warmth'
  const arriving = colors === 'arrivals' && !readOnly
  const ages = colors !== 'group' && colors !== 'arrivals'
  const flat = warm || arriving
  const arrivalKey = 'arrivals-' + wedding.id
  const [arrivalPlan, storeArrivalPlan] = useState<ArrivalPlan>(() => JSON.parse(sessionStorage.getItem(arrivalKey) ?? 'null')
    ?? { start: '2027-02-14T19:00', fog: 30, groups: [] })
  function setArrivalPlan(p: ArrivalPlan) {
    sessionStorage.setItem(arrivalKey, JSON.stringify(p))
    storeArrivalPlan(p)
  }
  const travelGroups = useMemo(() => [...new Set(guests.filter(g => g.status === 'coming').map(groupOf))].sort(), [guests])
  const lateByTable = useMemo(() => arriving ? lateTables(arrivalPlan, guests, plan.assignment, groupOf) : new Map<number, LateTable>(),
    [arriving, arrivalPlan, guests, plan.assignment])
  const lateNotes = arriving ? new Map([...lateByTable].map(([id, t]) => [id, tableNote(t)])) : undefined
  const heaterKey = 'heaters-' + wedding.id
  const loadHeaters = (key: string): Heater[] => JSON.parse(sessionStorage.getItem(key) ?? '[]')
  const [stored, storeHeaters] = useState(() => ({ key: heaterKey, list: loadHeaters(heaterKey) }))
  if (stored.key !== heaterKey) storeHeaters({ key: heaterKey, list: loadHeaters(heaterKey) })
  const heaters = stored.key === heaterKey ? stored.list : loadHeaters(heaterKey)
  const [placing, setPlacing] = useState(false)
  function setHeaters(h: Heater[]) {
    sessionStorage.setItem(heaterKey, JSON.stringify(h))
    storeHeaters({ key: heaterKey, list: h })
  }
  const heaterControls = { heaters, setHeaters, placing, setPlacing }
  const layout = useMemo(() => layoutOf(tables, sideOf(tables, 'near_entrance') ?? 'left'), [tables])
  const warmth = warm ? warmthMap(layout, heaters) : undefined
  const sensitive = useMemo(() => sensitiveByTable(guests, plan.assignment), [guests, plan.assignment])
  const estimate = useMemo(() => warm ? winterEstimate(layout, heaters, sensitive) : null, [warm, layout, heaters, sensitive])
  const scoreBefore = useMemo(() => warm ? warmthScore(layout, [], sensitive) : null, [warm, layout, sensitive])
  const scoreAfter = useMemo(() => warm ? warmthScore(layout, heaters, sensitive) : null, [warm, layout, heaters, sensitive])
  function autoPlace(n: number) {
    const added = placeHeaters(layout, heaters, sensitive, n)
      .map((p, i) => ({ id: 'auto' + Date.now().toString(36) + i, ...p }))
    if (added.length) setHeaters([...heaters, ...added])
    setPlacing(false)
    return added.length
  }
  const chilly = new Set(warm ? [...sensitive.keys()].filter(id => bandOf(warmth!.get(id) ?? 100) !== 'warm') : [])
  const chillyPeople = [...chilly].reduce((n, id) => n + (sensitive.get(id)?.elders ?? 0) + (sensitive.get(id)?.infants ?? 0), 0)
  const chillyLabel = chilly.size === 0 ? 'Every elder and infant is at a Warm table'
    : `${chillyPeople} ${chillyPeople === 1 ? 'elder or infant' : 'elders and infants'} at ${chilly.size} cold or cool ${chilly.size === 1 ? 'table' : 'tables'}`
  const [printing, setPrinting] = useState(false)
  const swap = useSwap(wedding, update, selectTable)
  const relay = usePhotoRelay(wedding, CHALLENGES, playing)
  const MapView = spatial && !printing && !flat ? Hall3D : HallMap
  const sidePanel = !playing && !printing && (estimate || arriving)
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
          <button aria-pressed={spatial && !flat} aria-describedby={flat ? 'no-3d' : undefined}
            title={flat ? (warm ? NO_3D : NO_3D_LATE) : undefined} onClick={() => {
              if (flat) {
                sessionStorage.setItem('seat-colors', 'group')
                setColors('group')
                onColors?.('group')
              }
              setSpatial(true)
            }}><Box />3D</button>
        </div>
        <button className="quiet" onClick={expand} aria-label={expanded ? 'Exit focus mode' : 'Focus mode'} title="Toggle focus mode">
          {expanded ? <Minimize/> : <Maximize/>}</button>
      </div>
    </div>
    {swap.banner}
    <div className={'hall-grid' + (playing || table || sidePanel ? ' with-panel' : '')}>
      <div className="hall-main">
        {printing && <h1>{title}{date && ' · ' + date}{wedding.sample && <small>Sample wedding · Seating plan</small>}</h1>}
        <Suspense fallback={<p>Opening hall…</p>}>
          <MapView tables={tables} guests={guests} assignment={plan.assignment} selected={playing || printing ? null : tableId}
            ages={ages} warmth={warmth} chilly={chilly} relay={playing} late={printing || playing ? undefined : lateNotes}
            heating={warm && !printing && !playing ? { layout, controls: heaterControls, readOnly } : undefined} matches={matches} highlighted={highlighted}
            onSelect={id => { if (playing) endRelay(); selectTable(id) }}/>
        </Suspense>
        <div className="board-legend">
          {filtered && <button className="active-filter" onClick={clear}>{filterName} · {matches.size} <X/></button>}
          <select aria-label="Seat colors" value={colors === 'arrivals' && readOnly ? 'group' : colors} onChange={e => {
            sessionStorage.setItem('seat-colors', e.target.value)
            setColors(e.target.value)
            onColors?.(e.target.value)
          }}>
            <option value="group">Groups</option><option value="age">Age groups</option><option value="warmth">Warmth</option>
            {!readOnly && <option value="arrivals">Late arrivals</option>}
          </select>
          {warm && <>
            {(['cold', 'cool', 'warm'] as const).map(b => <span key={b}><i className={'dot band-dot ' + b}/>{BAND_WORDS[b]}
              <small>{b === 'cold' ? 'below 40' : b === 'cool' ? '40–54' : '55+'}</small></span>)}
            <span><i className="chill-key"><Snowflake/></i>{chillyLabel}</span>
            <span className="estimate-note">Planning estimate, not a measured temperature. <span id="no-3d">{NO_3D}</span></span>
          </>}
          {arriving && <>
            <span><i className="late-key">Late</i>{summaryLine(lateByTable)}</span>
            <span className="estimate-note">Your fog allowance, not a forecast. <span id="no-3d">{NO_3D_LATE}</span></span>
          </>}
          {!table && !playing && !printing && <span className="tap-hint">Tap a table to see who's sitting there.</span>}
          {!flat && key.length <= 6 && key.map(([label, color]) => <span key={label}><i className="dot" style={{background:color}}/>{label}</span>)}
          {!flat && !ages && count < seats && <span><i className="dot vacant"/>Free seat</span>}
        </div>
      </div>
      {playing && <PhotoRelay relay={relay} close={endRelay}/>}
      {sidePanel && <div className="side-stack">
        {table && <TableDetails table={table} tables={tables} seated={seatedAt(guests, plan.assignment, table.id)}
        matches={matches} open={open} select={selectTable} sample={wedding.sample} ages={ages} warmth={warmth?.get(table.id)} swap={guest => {
          board.current?.scrollTo(0, 0)
          swap.pick(guest)
        }} source={swap.source} readOnly={readOnly}/>}
        {estimate && <WinterPanel estimate={estimate} controls={heaterControls} before={scoreBefore} after={scoreAfter} autoPlace={autoPlace} readOnly={readOnly}/>}
        {arriving && <ArrivalsPanel plan={arrivalPlan} setPlan={setArrivalPlan} groups={travelGroups} late={lateByTable}
          selected={table && { id: table.id, note: lateNotes?.get(table.id) }}/>}
      </div>}
      {!sidePanel && !playing && table && <TableDetails table={table} tables={tables} seated={seatedAt(guests, plan.assignment, table.id)}
        matches={matches} open={open} select={selectTable} sample={wedding.sample} ages={ages} warmth={warmth?.get(table.id)} swap={guest => {
          board.current?.scrollTo(0, 0)
          swap.pick(guest)
        }} source={swap.source} readOnly={readOnly}/>}
    </div>
    {printing && <div className="directory">{tables.map(t => <section key={t.id}>
      <h2>Table {t.id}</h2>
      {seatedAt(guests, plan.assignment, t.id).map(g => <div key={g.id}>{g.name}</div>)}
    </section>)}</div>}
  </section>
}
