import type { Guest } from './types'

export const circles = ["Bride's family", "Groom's family", "Friends", "Family friends", "Colleagues"]
const colors = ['#f48298', '#79aef4', '#f6b450', '#67c4ab', '#af93e8', '#ed8673', '#a7d97c', '#74d4fb']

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

export const sampleTitle = 'Aanya & Vihaan'

export function monogram(title: string) {
  return title.split('&').slice(0, 2).map(name => name.trim().charAt(0)).join('').toUpperCase()
}

// Each sheet has 16 tiles. Slot zero is reserved for the couple on the graph.
const portraits: Record<string, number> = {
  'Riya Sharma': 1, 'Prem Khanna': 2, 'Nikhil Malhotra': 3, 'Kamla Sharma': 4,
  'Priya Malhotra': 5, 'Kabir Sethi': 6, 'Deepak Chopra': 7, 'Ananya Rao': 8,
  'Gurpreet Singh': 9, 'Sudha Joshi': 10, 'Arjun Menon': 11, 'Padma Iyer': 12,
  'Bhavesh Patel': 13, 'Krupa Patel': 14, 'Kunal Mehra': 15,
  'Neeta Sharma': 16, 'Suresh Sharma': 17, 'Aarav Sharma': 18, 'Ishaan Verma': 19,
  'Shanti Verma': 20, 'Rajiv Verma': 21, 'Pooja Verma': 22, 'Myra Verma': 23,
  'Harish Malhotra': 24, 'Kusum Malhotra': 25, 'Sanjay Malhotra': 26, 'Meena Malhotra': 27,
  'Aditi Malhotra': 28, 'Varun Malhotra': 29, 'Kabir Malhotra': 30, 'Anaya Malhotra': 31,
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
