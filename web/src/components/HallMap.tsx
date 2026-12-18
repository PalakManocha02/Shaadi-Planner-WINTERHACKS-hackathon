import { useEffect, useState } from 'react'
import type { Guest, Table } from '../types'
import { Seat, SEAT_WORDS, type SeatKind } from './Seat'

const TABLE_R = 34
const ORBIT = 57
const SEAT_R = 11
const STEP = 150

const AGE_ORDER = { elder: 0, adult: 1, child: 2, infant: 3 } as const

type Layout = 'wide' | 'tall'

interface Box { x: number; y: number; w: number; h: number; label: string[] }

/** Wide: stage on top, entrance left, food right (the PRD sketch).
 *  Tall (phones): the same hall turned so it fits 360px without sideways scroll:
 *  entrance on top, food at the bottom, stage down the left. */
function geometry(layout: Layout) {
  if (layout === 'wide') {
    return {
      width: 1000,
      height: 560,
      center: (t: Table) => ({ x: 200 + (t.col - 1) * STEP, y: 150 + (t.row - 1) * 160 }),
      boxes: [
        { x: 380, y: 16, w: 240, h: 44, label: ['Stage'] },
        { x: 8, y: 280, w: 96, h: 60, label: ['Entrance'] },
        { x: 896, y: 240, w: 96, h: 140, label: ['Food and', 'desserts'] },
      ] as Box[],
    }
  }
  return {
    width: 520,
    height: 900,
    center: (t: Table) => ({ x: 140 + (t.row - 1) * STEP, y: 150 + (t.col - 1) * STEP }),
    boxes: [
      { x: 8, y: 90, w: 44, h: 720, label: ['Stage'] },
      { x: 90, y: 12, w: 420, h: 44, label: ['Entrance'] },
      { x: 90, y: 844, w: 420, h: 44, label: ['Food and desserts'] },
    ] as Box[],
  }
}

function useLayout(): Layout {
  const query = '(min-width: 720px)'
  const [wide, setWide] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide ? 'wide' : 'tall'
}

export function seatedAt(guests: Guest[], assignment: Record<string, number>, table: number) {
  return guests
    .filter((g) => g.status === 'coming' && assignment[g.id] === table)
    .sort((a, b) =>
      a.family.localeCompare(b.family) || AGE_ORDER[a.age_group] - AGE_ORDER[b.age_group] ||
      a.name.localeCompare(b.name))
}

function describeTable(t: Table, seated: Guest[]) {
  const n = (k: SeatKind) => seated.filter((g) => g.age_group === k).length
  const parts = (['elder', 'adult', 'child', 'infant'] as const)
    .filter((k) => n(k) > 0)
    .map((k) => `${n(k)} ${SEAT_WORDS[k].toLowerCase()}${n(k) > 1 ? (k === 'child' ? 'ren' : 's') : ''}`)
  const free = t.capacity - seated.length
  return `Table ${t.id}: ${parts.join(', ') || 'no guests'}, ${free} free seat${free === 1 ? '' : 's'}`
}

export function HallMap({
  tables, guests, assignment, selected, highlighted, moved, onSelect,
}: {
  tables: Table[]
  guests: Guest[]
  assignment: Record<string, number>
  selected: number | null
  highlighted: Set<number>
  moved?: Set<string>
  onSelect: (table: number) => void
}) {
  const layout = useLayout()
  const geo = geometry(layout)

  return (
    <svg
      className="hall-map"
      viewBox={`0 0 ${geo.width} ${geo.height}`}
      role="group"
      aria-label="Hall map. Choose a table to see its guests."
    >
      <rect x={1} y={1} width={geo.width - 2} height={geo.height - 2} rx={14}
        fill="var(--white)" stroke="var(--line)" strokeWidth={2} />

      {geo.boxes.map((b) => {
        const vertical = b.h > b.w * 3
        return (
          <g key={b.label.join()} aria-hidden="true">
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={10}
              fill="var(--blush)" stroke="var(--line-strong)" strokeWidth={1} />
            <text
              x={b.x + b.w / 2} y={b.y + b.h / 2}
              textAnchor="middle" dominantBaseline="central"
              className="hall-zone-label"
              transform={vertical ? `rotate(-90 ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined}
            >
              {b.label.map((line, i) => (
                <tspan key={line} x={b.x + b.w / 2}
                  dy={i === 0 ? `${-(b.label.length - 1) * 0.6}em` : '1.2em'}>{line}</tspan>
              ))}
            </text>
          </g>
        )
      })}

      {tables.map((t) => {
        const { x, y } = geo.center(t)
        const seated = seatedAt(guests, assignment, t.id)
        const isSel = selected === t.id
        const isHi = highlighted.has(t.id)
        return (
          <g
            key={t.id}
            className="hall-table"
            role="button"
            tabIndex={0}
            aria-pressed={isSel}
            aria-label={describeTable(t, seated) + (isHi ? '. Matches your search' : '')}
            onClick={() => onSelect(t.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelect(t.id)
              }
            }}
          >
            {/* generous hit area for fingers */}
            <circle cx={x} cy={y} r={ORBIT + SEAT_R + 4} fill="transparent" />
            {isHi && (
              <circle cx={x} cy={y} r={ORBIT + SEAT_R + 6} fill="none"
                stroke="var(--sindoor)" strokeWidth={4} />
            )}
            <circle cx={x} cy={y} r={TABLE_R}
              fill={isSel ? 'var(--blush)' : 'var(--white)'}
              stroke={isSel ? 'var(--maroon)' : 'var(--line-strong)'}
              strokeWidth={isSel ? 3 : 1.5} />
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central"
              className="hall-table-number">{t.id}</text>
            {Array.from({ length: t.capacity }, (_, i) => {
              const a = -Math.PI / 2 + (i * 2 * Math.PI) / t.capacity
              const g = seated[i]
              return (
                <Seat key={i} kind={g ? g.age_group : 'free'}
                  cx={x + ORBIT * Math.cos(a)} cy={y + ORBIT * Math.sin(a)} r={SEAT_R}
                  moved={!!g && !!moved?.has(g.id)} />
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}
