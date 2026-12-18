import type { AgeGroup } from '../types'

export type SeatKind = AgeGroup | 'free'

export const SEAT_WORDS: Record<SeatKind, string> = {
  elder: 'Elder',
  adult: 'Adult',
  child: 'Child',
  infant: 'Infant',
  free: 'Free seat',
}

/** One seat. Kinds differ by lightness and by an inner mark, never by colour alone. */
export function Seat({ kind, cx, cy, r, moved = false }: {
  kind: SeatKind; cx: number; cy: number; r: number; moved?: boolean
}) {
  const inner = r * 0.42
  return (
    <g>
      {moved && (
        <circle cx={cx} cy={cy} r={r + 4} fill="none" stroke="var(--sindoor)" strokeWidth={3} />
      )}
      {kind === 'elder' && <circle cx={cx} cy={cy} r={r} fill="var(--maroon)" />}
      {kind === 'adult' && (
        <circle cx={cx} cy={cy} r={r - 0.5} fill="var(--petal)" stroke="var(--line-strong)" strokeWidth={1} />
      )}
      {kind === 'child' && (
        <>
          <circle cx={cx} cy={cy} r={r} fill="var(--sindoor)" />
          <circle cx={cx} cy={cy} r={inner} fill="var(--white)" />
        </>
      )}
      {kind === 'infant' && (
        <>
          <circle cx={cx} cy={cy} r={r} fill="var(--rose)" />
          <circle cx={cx} cy={cy} r={inner} fill="var(--ink)" />
        </>
      )}
      {kind === 'free' && (
        <circle cx={cx} cy={cy} r={r - 1} fill="var(--white)" stroke="var(--line-strong)"
          strokeWidth={1.5} strokeDasharray="3 2.5" />
      )}
    </g>
  )
}

export function SeatKey() {
  const kinds: SeatKind[] = ['elder', 'adult', 'child', 'infant', 'free']
  return (
    <ul className="seat-key" aria-label="Seat key">
      {kinds.map((k) => (
        <li key={k}>
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
            <Seat kind={k} cx={12} cy={12} r={10} />
          </svg>
          <span>{SEAT_WORDS[k]}</span>
        </li>
      ))}
    </ul>
  )
}
