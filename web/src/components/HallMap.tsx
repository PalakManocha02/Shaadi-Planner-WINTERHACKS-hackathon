import { useEffect, useState } from 'react'
import type { Guest, Table } from '../types'
import { colorOf, groupOf } from '../people'
import { describeTable, seatedAt, sideOf } from '../seating'
import { Seat } from './Seat'

const TABLE_R = 34
const ORBIT = 57
const SEAT_R = 11
const STEP = 150
const ROW_STEP = 160
const REACH = ORBIT + SEAT_R + 4

type Layout = 'wide' | 'tall'

interface Box { x: number; y: number; w: number; h: number; label: string[]; dance?: boolean }

export interface MapProps {
  tables: Table[]
  guests: Guest[]
  assignment: Record<string, number>
  selected: number | null
  highlighted: Set<number>
  relay?: boolean
  moved?: Set<string>
  byGroup?: boolean
  onSelect: (table: number) => void
}

/** Wide: stage on top with the dance floor in front of it. Tall (phones): the
 *  same hall turned so it fits 360px without sideways scroll, stage and dance
 *  floor down the left. The entrance and food sit on whichever wall the hall
 *  puts them: left, right or back. */
function geometry(layout: Layout, tables: Table[]) {
  const rows = Math.max(...tables.map(t => t.row)), cols = Math.max(...tables.map(t => t.col))
  const dance = tables.filter(t => t.near_dance_floor).map(t => t.col)
  const [first, last] = dance.length ? [Math.min(...dance), Math.max(...dance)] : [0, 0]
  const entrance = sideOf(tables, 'near_entrance') ?? 'left', food = sideOf(tables, 'near_food') ?? 'right'
  const walls: [string, string[]][] = [[entrance, ['Entrance']], [food, ['Food and', 'desserts']]]
  const back = walls.some(([side]) => side === 'back') ? 70 : 0
  if (layout === 'wide') {
    const width = 400 + (cols - 1) * STEP
    const x = (col: number) => 200 + (col - 1) * STEP
    const y = (row: number) => 220 + (row - 1) * ROW_STEP
    const middle = (y(1) + y(rows)) / 2
    const height = y(rows) + 90 + back
    const wall = (side: string, label: string[]): Box => side === 'left'
      ? { x: 8, y: middle - 70, w: 114, h: 140, label }
      : side === 'right' ? { x: width - 122, y: middle - 70, w: 114, h: 140, label }
        : { x: width / 2 - 200, y: height - 60, w: 400, h: 48, label: [label.join(' ')] }
    return {
      width, height,
      center: (t: Table) => ({ x: x(t.col), y: y(t.row) }),
      boxes: [
        { x: width / 2 - 160, y: 16, w: 320, h: 44, label: ['Stage'] },
        ...first ? [{ x: x(first) - 60, y: 72, w: x(last) - x(first) + 120, h: 62, label: ['Dance floor'], dance: true }] : [],
        ...walls.map(([side, label]) => wall(side, label)),
      ] as Box[],
    }
  }
  // Tall: rows run left to right, columns top to bottom. Left wall -> top, right wall -> bottom, back -> far right.
  const x = (row: number) => 212 + (row - 1) * STEP
  const y = (col: number) => 150 + (col - 1) * STEP
  const width = x(rows) + 90 + back
  const height = y(cols) + 150
  const wall = (side: string, label: string[]): Box => side === 'left'
    ? { x: 90, y: 12, w: width - 100, h: 44, label: [label.join(' ')] }
    : side === 'right' ? { x: 90, y: y(cols) + 94, w: width - 100, h: 44, label: [label.join(' ')] }
      : { x: width - 56, y: 90, w: 44, h: y(cols) - 30, label: [label.join(' ')] }
  return {
    width, height,
    center: (t: Table) => ({ x: x(t.row), y: y(t.col) }),
    boxes: [
      { x: 8, y: 90, w: 44, h: y(cols) - 30, label: ['Stage'] },
      ...first ? [{ x: 64, y: y(first) - 60, w: 64, h: y(last) - y(first) + 120, label: ['Dance floor'], dance: true }] : [],
      ...walls.map(([side, label]) => wall(side, label)),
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

export function HallMap({ tables, guests, assignment, selected, highlighted, moved, onSelect, relay, byGroup }: MapProps) {
  const layout = useLayout()
  const geo = geometry(relay ? 'wide' : layout, tables)

  return (
    <svg
      className={'hall-map ' + (relay ? 'wide' : layout)}
      viewBox={`0 0 ${geo.width} ${geo.height}`}
      role="group"
      aria-label="Hall map. Choose a table to see its guests."
    >
      <defs>
        <pattern id="parquet" width="20" height="20" patternUnits="userSpaceOnUse">
          <rect width="20" height="20" fill="var(--blush)" />
          <rect width="10" height="10" fill="var(--petal)" fillOpacity={0.35} />
          <rect x="10" y="10" width="10" height="10" fill="var(--petal)" fillOpacity={0.35} />
        </pattern>
      </defs>
      <rect x={1} y={1} width={geo.width - 2} height={geo.height - 2} rx={14}
        fill="var(--white)" stroke="var(--line)" strokeWidth={2} />

      {geo.boxes.map((b) => {
        const vertical = b.h > b.w * 3
        return (
          <g key={b.label.join()} aria-hidden="true">
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={10}
              fill={b.dance ? 'url(#parquet)' : 'var(--blush)'} stroke="var(--line-strong)" strokeWidth={1}
              strokeDasharray={b.dance ? '6 4' : undefined} />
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
            data-table={t.id}
            aria-label={describeTable(t, seated) + (isHi ? relay ? '. Photo relay' : '. Highlighted' : '')}
            onClick={() => onSelect(t.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelect(t.id)
              }
            }}
          >
            {/* generous hit area for fingers */}
            <circle cx={x} cy={y} r={REACH} fill="transparent" />
            {isHi && (
              <circle cx={x} cy={y} r={REACH + 2} fill="none"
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
                  moved={!!g && !!moved?.has(g.id)} color={byGroup && g ? colorOf(groupOf(g)) : undefined} />
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}
