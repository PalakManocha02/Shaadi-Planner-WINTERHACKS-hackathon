import { LogIn, Music2, Snowflake, Utensils } from 'lucide-react'
import { BAND_WORDS, bandOf, type Layout } from '../winter'
import { HeaterLayer, type HeaterControls } from './HeaterLayer'
import { describeTable, seatColor, seatedAt, sideOf } from '../seating'
import type { Guest, Table } from '../types'

export interface MapProps {
  tables: Table[]
  guests: Guest[]
  assignment: Record<string, number>
  selected: number | null
  highlighted: Set<number>
  matches: Set<string>
  ages: boolean
  relay?: boolean
  /** Warmth per table (0-100) when the Warmth view is on. */
  warmth?: Map<number, number>
  /** Tables where elders or infants sit in the cold or cool. */
  chilly?: Set<number>
  /** Heaters to draw and edit on the floor (Warmth view, 2D only). */
  heating?: { layout: Layout; controls: HeaterControls; readOnly?: boolean }
  /** Late arrivals: a note per table with late guests, such as "6 of 10 guests arriving about 7:40 PM". */
  late?: Map<number, string>
  onSelect: (table: number) => void
}

function Garland() {
  return <svg className="garland" viewBox="0 0 240 45" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 2 Q60 54 120 8 Q180 54 240 2" fill="none" stroke="currentColor"/>
    {[0, 1].map(side => <g key={side} transform={side ? 'translate(240 0) scale(-1 1)' : undefined}>
      {[.09,.25,.42,.59,.76,.92].map((f, i) => {
        const y = 2 + 104 * f - 98 * f * f
        return <g key={f} transform={'translate(' + 120 * f + ' ' + y + ')'}>
          <path d="M0 0V5" stroke="currentColor"/>
          <circle cy="6" r="3.4" fill={i % 2 ? '#ffa585' : '#ffc451'}/>
          <circle cx="-.7" cy="5" r="1.35" fill="#fff4d5"/>
        </g>
      })}
    </g>)}
  </svg>
}

export function HallMap({ tables, guests, assignment, selected, highlighted, matches, ages, onSelect, relay, warmth, chilly, heating, late }: MapProps) {
  const { row: rows, col: cols } = tables[tables.length - 1]
  const entrance = sideOf(tables, 'near_entrance') ?? 'left'
  const food = sideOf(tables, 'near_food') ?? 'right'
  const dance = tables.filter(t => t.near_dance_floor)
  return <div className="board-frame">
    <div className="mandap">
      <Garland/>
      <div><img src="/mandap.webp" alt=""/>Mandap</div>
      <Garland/>
    </div>
    {!!dance.length && <div className="dance-floor" style={{ width: dance.length / cols * 100 + '%' }}>
      <Music2/> Dance floor
    </div>}
    <div className="board-floor">
      <span className={'way ' + entrance}><LogIn/>Entrance</span>
      <div className="hall-map board" role="group" aria-label="Seating plan, choose a table"
        style={{ aspectRatio: cols + ' / ' + rows, gridTemplateColumns: 'repeat(' + cols + ',1fr)', gridTemplateRows: 'repeat(' + rows + ',1fr)' }}>
        {tables.map(t => {
          const seated = seatedAt(guests, assignment, t.id)
          const lit = highlighted.has(t.id)
          const w = warmth?.get(t.id)
          const band = w === undefined ? undefined : bandOf(w)
          const description = describeTable(t, seated) + (band ? ', ' + BAND_WORDS[band] + ', warmth ' + Math.round(w!) +
            (chilly?.has(t.id) ? ', elders or infants in the cold' : '') : '') +
            (late?.has(t.id) ? ', late: ' + late.get(t.id) : '')
          return <button key={t.id} aria-pressed={selected === t.id} data-table={t.id}
            title={description} aria-label={description + (lit ? relay ? ', photo relay' : ', filter match' : '')}
            className={['hall-table', lit ? 'lit' : highlighted.size ? 'dim' : '', band ? 'band-' + band : '', late?.has(t.id) ? 'is-late' : ''].join(' ')}
            onClick={() => onSelect(t.id)}
            onKeyDown={e => {
              const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]
              if (!step || (e.key === 'ArrowRight' && t.col === cols) || (e.key === 'ArrowLeft' && t.col === 1)) return
              e.preventDefault()
              const next = e.currentTarget.parentElement?.children[t.id - 1 + step] as HTMLButtonElement | undefined
              next?.focus()
            }}>
            <span className="place" aria-hidden="true">
              <span className="tabletop">{t.id}</span>
              {band && chilly?.has(t.id) && <span className="chill-mark"><Snowflake/></span>}
              {late?.has(t.id) && <span className="late-mark">Late</span>}
              {Array.from({ length: t.capacity }, (_, i) => {
                const g = seated[i]
                const angle = i * Math.PI * 2 / t.capacity
                return <i key={i} className={g ? 'occupied ' + g.age_group : 'vacant'} title={g ? g.name + ' · ' + g.age_group : 'Free seat'}
                  style={{
                    left: 50 + Math.sin(angle) * 41 + '%', top: 50 - Math.cos(angle) * 41 + '%',
                    backgroundColor: g && seatColor(g, ages),
                    opacity: lit && matches.size && !matches.has(g?.id) ? .24 : 1,
                  }}/>
              })}
            </span>
          </button>
        })}
        {heating && <HeaterLayer layout={heating.layout} controls={heating.controls} readOnly={heating.readOnly}/>}
      </div>
      <span className={'way ' + food}><Utensils/>Buffet</span>
    </div>
  </div>
}
