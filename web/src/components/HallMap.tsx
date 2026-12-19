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
    <div className="mandap"><ChessQueen />Mandap<ChessKing /></div>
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
