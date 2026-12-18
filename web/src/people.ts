import type { Guest } from './types'

export const circles = ["Bride's family", "Groom's family", "Friends", "Family friends", "Colleagues"]
const colors = ['#fa83b4', '#6ca8ff', '#ae8bff', '#50dec0', '#ffb665', '#f57b76', '#a7d97c', '#74d4fb']

export function groupOf(g: Guest) {
  return g.group || (g.side === 'bride' ? circles[0] : g.side === 'groom' ? circles[1] : 'Other')
}

export function colorOf(group: string) {
  const i = circles.indexOf(group)
  if (i >= 0) return colors[i]
  let n = 0
  for (const c of group) n = (n * 31 + c.charCodeAt(0)) >>> 0
  return colors[n % colors.length]
}

export function tagName(value: string) {
  return value === 'vip' ? 'VIP' : value.charAt(0).toUpperCase() + value.slice(1)
}

// The photo sheet belongs exclusively to invented sample profiles. Slot zero is the couple.
const portraits: Record<string, number> = {
  'Riya Sharma': 1, 'Prem Khanna': 2, 'Nikhil Malhotra': 3, 'Kamla Sharma': 4,
  'Priya Malhotra': 5, 'Kabir Sethi': 6, 'Deepak Chopra': 7, 'Ananya Rao': 8,
  'Gurpreet Singh': 9, 'Sudha Joshi': 10, 'Arjun Menon': 11, 'Padma Iyer': 12,
  'Bhavesh Patel': 13, 'Krupa Patel': 14, 'Kunal Mehra': 15,
}

export function portrait(guest: Guest, sample: boolean) {
  return sample && Object.hasOwn(portraits, guest.name) ? portraits[guest.name] : undefined
}

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase()
}

export function matches(guest: Guest, query: string) {
  return [guest.name, guest.family, guest.known_as, groupOf(guest), ...guest.tags]
    .some(s => s.toLowerCase().includes(query.trim().toLowerCase()))
}
