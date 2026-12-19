import { SEAT_WORDS, type SeatKind } from '../seating'

/** One seat. By age, kinds differ by lightness and an inner mark. By group,
 *  the fill is the group colour and age stays readable from the mark alone:
 *  a light dot for elders, a hole for children, a smaller seat for infants. */
export function Seat({ kind, cx, cy, r, moved = false, color }: {
  kind: SeatKind; cx: number; cy: number; r: number; moved?: boolean; color?: string
}) {
  const inner = r * 0.42
  const ring = moved && <circle cx={cx} cy={cy} r={r + 4} fill="none" stroke="var(--sindoor)" strokeWidth={3} />
  if (color && kind !== 'free') return (
    <g>
      {ring}
      <circle cx={cx} cy={cy} r={kind === 'infant' ? r * 0.78 : r} fill={color} stroke="var(--ink)" strokeWidth={1} />
      {kind === 'elder' && <circle cx={cx} cy={cy} r={r * 0.34} fill="#fff" />}
      {(kind === 'child' || kind === 'infant') && <circle cx={cx} cy={cy} r={inner * (kind === 'infant' ? 0.8 : 1)} fill="var(--ink)" />}
    </g>
  )
  return (
    <g>
      {ring}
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

const NEUTRAL = '#9a96ad'

/** Legend. By group: one swatch per group, then the age marks in a neutral colour. */
export function SeatKey({ groups }: { groups?: [string, string][] }) {
  const kinds: SeatKind[] = ['elder', 'adult', 'child', 'infant', 'free']
  const swatch = (k: SeatKind, color?: string) => (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <Seat kind={k} cx={12} cy={12} r={10} color={color} />
    </svg>
  )
  return (
    <ul className="seat-key" aria-label="Seat key">
      {groups?.map(([name, color]) => <li key={name}>{swatch('adult', color)}<span>{name}</span></li>)}
      {groups && <li className="key-gap" aria-hidden="true" />}
      {kinds.filter(k => !groups || k !== 'adult').map((k) => (
        <li key={k}>{swatch(k, groups ? NEUTRAL : undefined)}<span>{SEAT_WORDS[k]}</span></li>
      ))}
    </ul>
  )
}
