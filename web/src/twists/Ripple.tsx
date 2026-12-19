import { useState } from 'react'
import { ArrowRight, LockKeyhole, RotateCcw, Ticket } from 'lucide-react'
import { freeSeats, sideOf } from '../seating'
import { Avatar } from '../components/Avatar'
import type { Guest, Table, WeddingView } from '../types'

interface Change { guest: Guest; from?: number; to?: number; reason: string }
const walls = {
  left: { x: 16, y: 218, angle: -90 },
  right: { x: 738, y: 218, angle: 90 },
  back: { x: 377, y: 423, angle: 0 },
}

function point(tables: Table[], id?: number) {
  if (!id) return walls[sideOf(tables, 'near_entrance') ?? 'left']
  const t = tables[id - 1]
  const { row: rows, col: cols } = tables[tables.length - 1]
  return { x: 35 + (t.col - .5) * 684 / cols, y: 30 + (t.row - .5) * 380 / rows }
}

function route(tables: Table[], { from, to }: Change) {
  const a = point(tables, from), b = point(tables, to)
  const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy)
  const bend = Math.min(.25, 72 / distance, 2 * Math.min((a.y + b.y) / 2 - 28, 427 - (a.y + b.y) / 2, (a.x + b.x) / 2, 754 - (a.x + b.x) / 2) / distance)
  return 'M' + a.x + ' ' + a.y + ' Q' + ((a.x + b.x) / 2 + dy * bend) + ' ' +
    ((a.y + b.y) / 2 - dx * bend) + ' ' + b.x + ' ' + b.y
}

const tone = (c: Change) => !c.from ? 'var(--success)' : !c.to ? 'var(--accent)' : 'var(--gold)'

function changes(w: WeddingView): Change[] {
  const { plan, previous_assignment: before } = w
  if (!before) return []
  const byId = new Map(w.guests.map(g => [g.id, g]))
  return [
    ...plan.moves.map(m => ({ guest: byId.get(m.guest_id)!, from: m.from_table, to: m.to_table, reason: m.reason })),
    ...plan.added.map(id => ({ guest: byId.get(id)!, to: plan.assignment[id], reason: 'New arrival' })),
    ...plan.cancelled.map(id => ({ guest: byId.get(id)!, from: before[id], reason: 'No longer attending' })),
  ]
}

function Routes({ wedding: w, items, before, held }: {
  wedding: WeddingView; items: Change[]; before: boolean; held: string[]
}) {
  const assignment = before ? w.previous_assignment! : w.plan.assignment
  const { row: rows, col: cols } = w.tables[w.tables.length - 1]
  const scale = Math.min(1, 5 / rows, 8 / cols)
  const entrance = walls[sideOf(w.tables, 'near_entrance') ?? 'left']
  const buffet = walls[sideOf(w.tables, 'near_food') ?? 'right']
  const paths = [...new Map(items.map(c => [route(w.tables, c), c]))]
  const occupied = Object.values(assignment)
  const animated = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return <svg viewBox="0 0 754 434" className="routes" role="img"
    aria-label={(before ? 'Previous' : 'Proposed') + ' seating by table. Guest changes listed below.'}>
    <text x="377" y="17">MANDAP</text>
    <path d="M272 12H332M422 12H482" stroke="#535066"/>
    <text transform={`translate(${entrance.x} ${entrance.y}) rotate(${entrance.angle})`}>ENTRY</text>
    <text transform={`translate(${buffet.x} ${buffet.y}) rotate(${buffet.angle})`}>BUFFET</text>
    {!before && paths.map(([d,c]) => <path key={d} d={d} fill="none" stroke={tone(c)}
      strokeWidth="2.5" opacity=".85" strokeDasharray="5 4" />)}
    {w.tables.map(t => {
      const { x, y } = point(w.tables, t.id)
      const n = occupied.filter(id => id === t.id).length
      const change = items.find(c => c.from === t.id || c.to === t.id)
      const pinned = held.some(id => assignment[id] === t.id)
      const hue = change ? tone(change) : pinned ? '#baa2ff' : 'var(--muted)'
      return <g key={t.id} transform={`translate(${x} ${y}) scale(${scale})`}>
        <circle r="36" fill="var(--surface)" />
        <circle r="24" fill={hue} fillOpacity={change || pinned ? .24 : .1} stroke={hue} strokeOpacity=".7" />
        <text className="route-id" y="5" style={{ fill: change ? hue : 'var(--text)' }}>{t.id}</text>
        {Array.from({ length: t.capacity }, (_, i) => <circle key={i} cy="-31" r="3.5"
          transform={'rotate(' + (360 * i / t.capacity) + ')'} fill={i < n ? hue : 'var(--line)'} />)}
        {pinned && <g transform="translate(21 -24)"><circle r="11" fill="#bfa7ff"/>
          <LockKeyhole x="-7" y="-7" stroke="#191322" style={{ width: 14, height: 14 }}/></g>}
      </g>
    })}
    {!before && animated && paths.map(([d,c]) =>
      <circle key={d} r="5" fill={tone(c)} opacity="0">
        <animate attributeName="opacity" values="0;1;1;0" dur="1.3s"/>
        <animateMotion path={d} dur="1.3s"/>
      </circle>)}
  </svg>
}

export function Ripple({ wedding: w, protect, pass }: {
  wedding: WeddingView; protect?: (id: string) => void; pass?: (id: string) => void
}) {
  const { plan, previous_assignment: previous } = w
  const [before, setBefore] = useState(false)
  const [focus, setFocus] = useState('')
  const [replay, setReplay] = useState(0)
  const items = changes(w)
  const unchanged = Object.keys(plan.assignment).length - plan.added.length - plan.moves.length
  return <div className="ripple">
    <div className="ripple-caption">
      <div><h2>{previous ? 'The ripple effect' : 'Current seating'}</h2>
        <p>{before && previous ? Object.keys(previous).length + ' originally seated' :
          (previous ? unchanged + ' stay put' : unchanged + ' seated') + ' · ' +
          freeSeats(w.tables, Object.keys(plan.assignment).length)}</p></div>
      {previous && <div className="segment">
        <button aria-pressed={before} onClick={() => setBefore(true)}>Before</button>
        <button aria-pressed={!before} onClick={() => setBefore(false)}>After</button>
        <button aria-label="Replay moves" title="Replay moves" onClick={() => { setBefore(false); setReplay(v => v + 1) }}><RotateCcw /></button>
      </div>}
    </div>
    <Routes key={replay} wedding={w} items={focus ? items.filter(i => i.guest.id === focus) : items}
      held={plan.protected ?? []} before={before} />
    {previous && <>
      <div className="impact">
        <span>{plan.moves.length} moved</span><span>+{plan.added.length} arriving</span><span>−{plan.cancelled.length} cancelled</span>
      </div>
      {!plan.optimal && !plan.swapped && <p>{plan.minimum_moves ? 'Fewest possible moves for these requests.' : 'A smaller move count may be possible.'}</p>}
      {items.length ? <div className="route-list">
        {items.map(({ guest, from, to, reason }) =>
          <div key={guest.id} className="route-row">
            <button className="person" aria-pressed={focus === guest.id} title="Trace on the map"
              onClick={() => { setBefore(false); setFocus(focus === guest.id ? '' : guest.id) }}>
              <Avatar guest={guest} sample={w.sample}/><span>{guest.name}<small>{reason}</small></span>
              <span className="trip">{from ? from : 'In'}<ArrowRight/>{to ? to : 'Out'}</span>
            </button>
            {from && to && protect && <button className="icon" aria-label={'Keep ' + guest.name + ' at table ' + from}
              title="Protect this guest and try another seating" onClick={() => protect(guest.id)}><LockKeyhole/></button>}
            {to && pass && <button className="icon" aria-label={'Seat pass for ' + guest.name}
              title="Open seat pass" onClick={() => pass(guest.id)}><Ticket/></button>}
          </div>)}
      </div> : <p>No one has to move.</p>}
    </>}
  </div>
}
