import { colorOf, groupOf, initials, portrait } from '../people'
import type { Guest } from '../types'

export function Avatar({ guest, sample }: { guest: Guest; sample: boolean }) {
  const slot = portrait(guest, sample)
  const color = colorOf(groupOf(guest))
  if (slot === undefined) return (
    <span aria-hidden="true" className="avatar" style={{ backgroundColor: color + '21', color }}>
      {initials(guest.name)}
    </span>
  )
  return <span aria-hidden="true" className="avatar photo" style={{
    backgroundPosition: `${(slot % 4) * 100 / 3}% ${Math.floor(slot / 4) * 100 / 3}%`,
  }}/>
}
