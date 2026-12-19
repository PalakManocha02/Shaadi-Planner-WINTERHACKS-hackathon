import { colorOf, groupOf, initials, portrait } from '../people'
import type { Guest } from '../types'

export function Avatar({ guest, sample }: { guest: Guest; sample: boolean }) {
  const slot = portrait(guest, sample)
  const color = colorOf(groupOf(guest))
  if (slot === undefined) return (
    <span aria-hidden="true" className="avatar" style={{ backgroundColor: color + '36', color: `color-mix(in srgb, ${color} 35%, var(--text))` }}>
      {initials(guest.name)}
    </span>
  )
  return <span aria-hidden="true" className="avatar photo" style={{
    backgroundImage: slot < 16 ? 'url(/people.webp)' : 'url(/family.webp)',
    backgroundPosition: `${(slot % 4) * 100 / 3}% ${Math.floor(slot % 16 / 4) * 100 / 3}%`,
  }}/>
}
