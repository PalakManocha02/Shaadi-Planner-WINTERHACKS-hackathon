import { colorOf, groupOf, initials, portrait } from '../people'
import type { Guest } from '../types'

export function Avatar({ guest, sample }: { guest?: Guest; sample: boolean }) {
  const slot = guest ? portrait(guest, sample) : sample ? 0 : undefined
  const color = guest ? colorOf(groupOf(guest)) : '#bd9eff'
  if (slot === undefined) return (
    <span aria-hidden="true" className="avatar" style={{ backgroundColor: color + '21', color }}>
      {guest ? initials(guest.name) : '♥'}
    </span>
  )
  return <span aria-hidden="true" className="avatar photo" style={{
    backgroundPosition: `${(slot % 4) * 100 / 3}% ${Math.floor(slot / 4) * 100 / 3}%`,
  }}/>
}
