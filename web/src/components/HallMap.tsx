import { ChessKing, ChessQueen } from 'lucide-react'
import { file, seatedAt, square } from '../seating'
import { pieces, seatColor } from './board'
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
  onSelect: (table: number) => void
}

export function HallMap({ tables, guests, assignment, selected, highlighted, matches, ages, onSelect, relay }: MapProps) {
  const { row: rows, col: cols } = tables[tables.length - 1]
  return <div className="board-frame">
    <div className="mandap">
      <svg className="skyline" viewBox="0 0 130 34" aria-hidden="true">
        <path d="M0 32H130M6 31V23H17L22 17L27 23H40V31M14 23V31M30 23V31M18 31V27Q22 22 26 27V31
          M45 31V25L48 23V20L51 18V15L54 13V10L57 8V6Q65 2 73 6V8L76 10V13L79 15V18L82 20V23L85 25V31
          M43 25H87M47 20H83M50 15H80M53 10H77M60 31V27H70V31M61 7V3M65 7V1M69 7V3
          M52 28H56M74 28H78M57 22H59M64 22H66M71 22H73M60 17H62M68 17H70M63 12H67
          M90 31V23H103L108 17L113 23H124V31M100 23V31M116 23V31M104 31V27Q108 22 112 27V31"/>
      </svg>
      <i/><ChessQueen />Mandap<ChessKing /><i/>
      <svg className="skyline" viewBox="0 0 130 34" aria-hidden="true">
        <path d="M0 32H130M6 31V22H17L20 11L23 22H35L39 8L43 22H51L55 17Q56 9 65 6Q74 9 75 17L79 22H87L91 8L95 22H107L110 11L113 22H124V31
          M65 1V6M55 17H75M60 17Q60 10 65 6Q70 10 70 17M54 22H76M51 31V22M79 31V22M57 31V26L60 23L63 26V31M67 31V26L70 23L73 26V31
          M17 22V31M23 22V31M35 22V31M43 22V31M87 22V31M95 22V31M107 22V31M113 22V31M6 25H51M79 25H124
          M12 27V30M29 27V30M39 20V30M91 20V30M101 27V30M118 27V30"/>
      </svg>
    </div>
    <div className="board-files" style={{ gridTemplateColumns: 'repeat(' + cols + ',1fr)' }}>
      {pieces.slice(0, cols).map((Icon, i) => <span key={i}><Icon/>{file(i+1)}</span>)}
    </div>
    <div className="board-floor">
      <span className="way entry">Entrance</span>
      <div className="hall-map board" role="group" aria-label="Seating board, choose a table"
        style={{ gridTemplateColumns: 'repeat(' + cols + ',1fr)', aspectRatio: cols + '/' + rows }}>
        {tables.map(t => {
          const at = square(t, tables)
          const seated = seatedAt(guests, assignment, t.id)
          const lit = highlighted.has(t.id)
          const description = at + ' · Table ' + t.id + ', ' + seated.length + ' guests, ' +
            (t.capacity - seated.length) + ' free seats' + (t.step_free ? ', step-free' : '')
          return <button key={t.id} aria-pressed={selected === t.id} data-square={at}
            title={description} aria-label={description + (lit ? relay ? ', photo relay' : ', filter match' : '')}
            className={['hall-table', (t.row + t.col) % 2 ? 'light' : '', lit ? 'lit' : highlighted.size ? 'dim' : ''].join(' ')}
            onClick={() => onSelect(t.id)}
            onKeyDown={e => {
              const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]
              if (!step || (step === 1 && t.col === cols) || (step === -1 && t.col === 1)) return
              e.preventDefault()
              const next = e.currentTarget.parentElement?.children[t.id - 1 + step] as HTMLButtonElement | undefined
              next?.focus()
            }}>
            {t.col === 1 && <span className="rank">{rows - t.row + 1}</span>}
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle className="tabletop" cx="50" cy="50" r="28"/>
              <text x="50" y="51" dominantBaseline="central" textAnchor="middle">{at}</text>
              {Array.from({ length: t.capacity }, (_, i) => {
                const g = seated[i]
                const angle = i * Math.PI * 2 / t.capacity
                return <circle key={i} cx={50 + Math.sin(angle) * 39} cy={50 - Math.cos(angle) * 39}
                  r={g ? 5.8 : 5} fill={seatColor(g, ages)} className={g ? 'occupied' : 'vacant'}
                  opacity={lit && matches.size && !matches.has(g?.id) ? .24 : 1}>
                  <title>{g?.name ?? 'Free seat'}</title>
                </circle>
              })}
            </svg>
          </button>
        })}
      </div>
      <span className="way food">Buffet</span>
    </div>
  </div>
}
